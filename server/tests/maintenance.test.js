import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { H, makeApp, pool, resetDb, staffAgent } from './helpers.js';
import { TELEGRAM, fakeNet, settle } from './fakes.js';
import { publicMaintenance, staffMaintenance } from '../src/maintenance/service.js';

const START = new Date('2026-12-22T05:00:00Z');
let app, admin, staff, net, clock, sign, gitea;
const at = min => new Date(START.getTime() + min * 60e3);
const iso = min => at(min).toISOString();
const poll = () => app.locals.poller.tick();
/** Moves the clock and gives both monitors fresh checks. */
const go = (min, one = 1, two = 1) => { clock = at(min); net.set(1, clock, one, one); net.set(2, clock, two, two); };
const status = async () => (await request(app).get('/api/public/status')).body;
const state = async (i = 0) => (await status()).services[i].state;
const add = async o => (await admin.post('/api/admin/services').set(H).send(o)).body.items.at(-1);
const body = (o = {}) => ({ title: 'Ganti disk', body: 'Mungkin mati sebentar', serviceIds: [sign.id], startsAt: iso(10), endsAt: iso(70), isPublic: true, ...o });
/** Waits for the check that every change starts, so that the next poll() is a new one. */
const quiet = async res => { await settle(app); return res; };
const plan = async o => quiet(await staff.post('/api/staff/maintenance').set(H).send(body(o)));
const edit = (id, o) => staff.put(`/api/staff/maintenance/${id}`).set(H).send(body(o));
const down = () => net.sent.filter(t => t.includes('bermasalah')).length;
const events = async id => (await pool.query('SELECT state, previous FROM service_events WHERE service_id = ? ORDER BY id', [id]))[0].map(e => e.state);

beforeEach(async () => {
  await resetDb();
  net = fakeNet(); go(0);
  app = makeApp({ now: () => clock, fetchFn: net.fetch, log: { error() {} }, config: { telegram: TELEGRAM } });
  admin = await staffAgent('admin', app); staff = await staffAgent('staff', app);
  await admin.put('/api/admin/settings').set(H).send({ kuma: { url: 'http://kuma.test', slug: 'home' } });
  sign = await add({ name: 'SignFlow', monitorId: 1 }); gitea = await add({ name: 'Gitea', monitorId: 2 });
  await poll();
});
afterEach(() => settle(app));

describe('services during maintenance', () => {
  it('without a monitor switch too, unless staff marked a problem', async () => {
    const printer = await add({ name: 'Printer' }), broken = await add({ name: 'Scanner' });
    await staff.put(`/api/staff/services/${broken.id}/state`).set(H).send({ state: 'problem' });
    await plan({ serviceIds: [printer.id, broken.id] });
    clock = at(20); expect([await state(2), await state(3)]).toEqual(['maintenance', 'problem']);
    clock = at(70); expect([await state(2), await state(3)]).toEqual(['working', 'problem']);
  });
  it('show it exactly from the start until the end, also between two checks', async () => {
    expect((await plan()).status).toBe(200);
    expect(await state()).toBe('working');
    go(9); await poll();
    clock = new Date(at(10) - 1); expect(await state()).toBe('working');
    clock = at(10); expect(await state()).toBe('maintenance'); expect(await state(1)).toBe('working');
    await poll();
    expect((await status()).services[0]).toMatchObject({ state: 'maintenance', since: iso(10) });
    go(69); await poll();
    clock = new Date(at(70) - 1); expect(await state()).toBe('maintenance');
    clock = at(70); expect(await state()).toBe('working');
    go(70); await poll();
    expect((await status()).services[0]).toMatchObject({ state: 'working', since: iso(70) });
    expect((await events(sign.id)).slice(-2)).toEqual(['maintenance', 'working']);
  });
  it('show it while Kuma gives no answer', async () => {
    await plan(); net.kuma = 'down'; clock = at(30); await poll();
    expect(await state()).toBe('maintenance'); expect(await state(1)).toBe('unknown');
  });
  it('keep a status that was set by hand', async () => {
    await plan(); go(20); await poll();
    const put = async s => quiet(await staff.put(`/api/staff/services/${sign.id}/state`).set(H).send({ state: s }));
    await put('problem'); await poll(); expect(await state()).toBe('problem');
    expect((await put(null)).body.items[0].state).toBe('maintenance');
  });
  it('are not reported as down, only after it when still down', async () => {
    await plan();
    go(15, 0); await poll(); go(40, 0); await poll();
    expect(await state()).toBe('maintenance'); expect(down()).toBe(0);
    go(70, 0); await poll(); go(72, 0); await poll(); // two failed checks after the end
    expect(await state()).toBe('problem'); expect(down()).toBe(1);
  });
  it('are still reported when they are not part of it', async () => {
    await plan(); go(15, 0, 0); await poll();
    expect(net.sent.filter(t => t.includes('Gitea bermasalah'))).toHaveLength(1); expect(down()).toBe(1);
  });
  it('say nothing when all is fine after it', async () => {
    await plan(); go(15, 0); await poll(); go(71); await poll();
    expect(net.sent).toEqual([]);
  });
  it('count the day as maintenance and do not lose uptime', async () => {
    await pool.query('DELETE FROM service_days');
    await plan({ startsAt: iso(-5) });
    await pool.query('DELETE FROM service_days'); // checks from before it was planned
    go(20, 0); await poll();
    const s = (await status()).services[0];
    expect(s.days.at(-1)).toEqual({ day: '2026-12-22', state: 'maintenance' });
    expect(s.uptime).toBe(null);
    const [[d]] = await pool.query('SELECT ok_checks, bad_checks, maint_checks FROM service_days WHERE service_id = ?', [sign.id]);
    expect(d).toEqual({ ok_checks: 0, bad_checks: 0, maint_checks: 1 });
  });
  it('do not alert when maintenance starts while Kuma is still being asked', async () => {
    await plan();
    go(5, 0); const real = net.fetch;
    app = makeApp({ now: () => clock, log: { error() {} }, config: { telegram: TELEGRAM }, fetchFn: async (u, i) => {
      const r = await real(u, i); if (u.includes('/heartbeat/')) clock = at(10); return r; } });
    await poll(); expect(down()).toBe(0); expect(await state()).toBe('maintenance');
  });
});

describe('changes work at once', () => {
  const stored = async s => (await pool.query('SELECT state FROM services WHERE id = ?', [s.id]))[0][0].state;
  it('when it is planned, edited and deleted', async () => {
    const m = (await plan({ startsAt: iso(-1) })).body.maintenance;
    expect(m).toMatchObject({ active: true, services: ['SignFlow'], serviceIds: [sign.id], isPublic: true });
    expect(await stored(sign)).toBe('maintenance');
    const moved = await edit(m.id, { startsAt: iso(-1), serviceIds: [gitea.id] });
    expect(moved.body.maintenance.services).toEqual(['Gitea']);
    expect([await stored(sign), await stored(gitea)]).toEqual(['working', 'maintenance']);
    expect((await staff.delete(`/api/staff/maintenance/${m.id}`).set(H)).status).toBe(200);
    expect(await stored(gitea)).toBe('working');
    expect((await staff.delete(`/api/staff/maintenance/${m.id}`).set(H)).status).toBe(404);
  });
  it('when it is ended early', async () => {
    const m = (await plan({ startsAt: iso(-1) })).body.maintenance;
    const end = () => staff.post(`/api/staff/maintenance/${m.id}/end`).set(H).send({});
    expect((await end()).status).toBe(200);
    expect(await stored(sign)).toBe('working');
    expect((await status()).maintenance).toEqual([]);
    const [[row]] = await pool.query('SELECT ends_at FROM maintenance'); expect(row.ends_at).toEqual(clock);
    expect((await end()).body.error).toBe('closed');
    const e = await edit(m.id); expect(e.status).toBe(409); expect(e.body.error).toBe('closed');
  });
  it('but one that has not started cannot be ended', async () => {
    const m = (await plan()).body.maintenance;
    expect((await staff.post(`/api/staff/maintenance/${m.id}/end`).set(H).send({})).body.error).toBe('not_running');
    expect((await status()).maintenance).toHaveLength(1);
  });
  it('and are written down', async () => {
    const m = (await plan({ startsAt: iso(-1) })).body.maintenance;
    await edit(m.id, { startsAt: iso(-1) }); await staff.post(`/api/staff/maintenance/${m.id}/end`).set(H).send({}); await staff.delete(`/api/staff/maintenance/${m.id}`).set(H);
    const [rows] = await pool.query('SELECT action FROM audit_log WHERE target = ? ORDER BY id', [`maintenance:${m.id}`]);
    expect(rows.map(r => r.action)).toEqual(['maintenance_add', 'maintenance_edit', 'maintenance_end', 'maintenance_delete']);
  });
});

describe('what is checked', () => {
  it('the times', async () => {
    const field = async o => { const r = await plan(o); expect(r.status).toBe(400); return Object.keys(r.body.fields); };
    expect(await field({ endsAt: iso(10) })).toEqual(['endsAt']);
    expect(await field({ endsAt: iso(5) })).toEqual(['endsAt']);
    expect(await field({ startsAt: iso(-60), endsAt: iso(0) })).toEqual(['endsAt']);
    expect(await field({ endsAt: iso(10 + 14 * 1440 + 1) })).toEqual(['endsAt']);
    expect(await field({ startsAt: '2026-12-22T12:00:00' })).toEqual(['startsAt']);
    expect(await field({ endsAt: 'besok' })).toEqual(['endsAt']);
    expect((await plan({ endsAt: iso(10 + 14 * 1440) })).status).toBe(200);
    const zone = await plan({ startsAt: '2026-12-22T12:10:00+07:00', endsAt: '2026-12-22T13:00:00+07:00' });
    expect(zone.body.maintenance).toMatchObject({ startsAt: iso(10), endsAt: iso(60) });
  });
  it('the title and the services', async () => {
    expect((await plan({ title: ' ' })).body.fields.title).toBeTruthy();
    expect((await plan({ title: 'x'.repeat(91) })).body.fields.title).toBeTruthy();
    expect((await plan({ body: 'x'.repeat(1001) })).body.fields.body).toBeTruthy();
    expect((await plan({ serviceIds: [] })).body.fields.serviceIds).toBeTruthy();
    expect((await plan({ serviceIds: [sign.id, 999] })).body.fields.serviceIds).toBeTruthy();
    expect((await plan({ serviceIds: [sign.id, sign.id], body: '' })).body.maintenance).toMatchObject({ serviceIds: [sign.id], body: null });
    expect((await pool.query('SELECT COUNT(*) AS n FROM maintenance'))[0][0].n).toBe(1);
  });
  it('and that someone is logged in', async () => {
    expect((await request(app).post('/api/staff/maintenance').set(H).send(body())).status).toBe(401);
    expect((await edit(999)).status).toBe(404);
  });
});

describe('the lists', () => {
  it('leave out hidden names, private ones and ended ones for visitors', async () => {
    const secret = await add({ name: 'Portainer', isPublic: false });
    await plan({ title: 'Nanti', startsAt: iso(100), endsAt: iso(160), serviceIds: [secret.id, gitea.id, sign.id] });
    await plan({ title: 'Sekarang', startsAt: iso(-1) });
    await plan({ title: 'Rahasia', isPublic: false });
    const res = await status();
    expect(res.maintenance).toEqual([
      { id: expect.any(Number), title: 'Sekarang', body: 'Mungkin mati sebentar', services: ['SignFlow'], serviceIds: [sign.id], startsAt: iso(-1), endsAt: iso(70), active: true },
      { id: expect.any(Number), title: 'Nanti', body: 'Mungkin mati sebentar', services: ['SignFlow', 'Gitea'], serviceIds: [sign.id, gitea.id], startsAt: iso(100), endsAt: iso(160), active: false },
    ]);
    expect(JSON.stringify(res)).not.toMatch(/Portainer|Rahasia/);
    const all = await staffMaintenance(pool, clock);
    expect(all.map(m => m.title)).toEqual(['Sekarang', 'Rahasia', 'Nanti']);
    expect(all[2]).toMatchObject({ services: ['SignFlow', 'Gitea', 'Portainer'], serviceIds: [sign.id, gitea.id, secret.id], isPublic: true });
    expect((await publicMaintenance(pool, at(70))).map(m => m.title)).toEqual(['Nanti']);
  });
});
