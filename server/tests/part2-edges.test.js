import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { H, config, makeApp, pool, resetDb, staffAgent } from './helpers.js';
import { PNG, TELEGRAM, fakeNet, settle } from './fakes.js';
import { migrate } from '../scripts/migrate.js';
import { createPool } from '../src/db.js';

const START = new Date('2026-12-22T05:00:00Z');
let app, admin, staff, net, clock, sign, gitea;
const at = min => new Date(START.getTime() + min * 60e3);
const go = (min, one = 1, two = 1) => { clock = at(min); net.set(1, clock, one, one); net.set(2, clock, two, two); };
const poll = () => app.locals.poller.tick();
const state = async (i = 0) => (await request(app).get('/api/public/status')).body.services[i].state;
const add = async o => (await admin.post('/api/admin/services').set(H).send(o)).body.items.at(-1);
const plan = async (from, to, ids = [sign.id]) => { const r = await staff.post('/api/staff/maintenance').set(H).send({ title: 'Kerja', body: null, serviceIds: ids, startsAt: at(from).toISOString(), endsAt: at(to).toISOString(), isPublic: true }); await settle(app); return r.body.maintenance; };
const down = n => net.sent.filter(t => t.includes(`${n} bermasalah`)).length;

beforeEach(async () => {
  await resetDb(); net = fakeNet(); go(0);
  app = makeApp({ now: () => clock, fetchFn: (...a) => net.fetch(...a), log: { error() {} }, config: { telegram: TELEGRAM } });
  admin = await staffAgent('admin', app); staff = await staffAgent('staff', app);
  await admin.put('/api/admin/settings').set(H).send({ kuma: { url: 'http://kuma.test', slug: 'home' } });
  sign = await add({ name: 'SignFlow', monitorId: 1 }); gitea = await add({ name: 'Gitea', monitorId: 2 });
  await settle(app); await poll();
});
afterEach(() => settle(app));

describe('updating the database', () => {
  it('goes on after an update that was cut off, and two copies at once are fine', async () => {
    await pool.query('INSERT INTO reports SET ?', [{ code: 'ABCDEFGH', category_id: 'x', category_en: 'x', title: 'tetap ada', created_at: clock, updated_at: clock }]);
    // As if the second update stopped somewhere in the middle.
    await pool.query('SET FOREIGN_KEY_CHECKS = 0');
    for (const t of ['guide_helped', 'guide_steps', 'maintenance_services']) await pool.query(`DROP TABLE ${t}`);
    await pool.query('SET FOREIGN_KEY_CHECKS = 1'); await pool.query('DELETE FROM schema_version WHERE version = 2');
    const other = createPool(config.db);
    await Promise.all([migrate(pool), migrate(other)]); await other.end();
    await pool.query('SELECT * FROM guide_steps'); await pool.query('SELECT * FROM maintenance_services');
    expect((await pool.query('SELECT title FROM reports'))[0][0].title).toBe('tetap ada');
    expect((await pool.query('SELECT version FROM schema_version ORDER BY version'))[0].map(r => r.version)).toEqual([1, 2]);
  });
});

describe('failed checks from during maintenance', () => {
  for (const [name, stop] of [['ended early', m => staff.post(`/api/staff/maintenance/${m.id}/end`).set(H).send({})], ['deleted', m => staff.delete(`/api/staff/maintenance/${m.id}`).set(H)]]) {
    it(`do not count after it is ${name}`, async () => {
      const m = await plan(-1, 60); go(10, 0); await poll();
      clock = new Date(at(10).getTime() + 40e3); await stop(m); await settle(app); await poll();
      expect(await state()).toBe('unknown'); expect(down('SignFlow')).toBe(0);
      go(13); await poll(); expect(await state()).toBe('working');
      expect((await pool.query('SELECT SUM(bad_checks) n FROM service_days'))[0][0].n).toBe('0');
    });
  }
  it('but a service that keeps failing afterwards is reported, also when it was down before', async () => {
    go(1, 0); await poll(); expect(down('SignFlow')).toBe(1);
    await plan(2, 10); go(5, 0); await poll();
    clock = new Date(at(10).getTime() + 1000); await poll(); expect(down('SignFlow')).toBe(1);
    go(13, 0); await poll(); expect(await state()).toBe('problem'); expect(down('SignFlow')).toBe(2);
  });
  it('maintenance planned while Telegram is slow still keeps the next service quiet', async () => {
    go(1, 0, 0); const real = net.fetch; let planned = false;
    net.fetch = async (url, init) => { if (url.includes('/sendMessage') && !planned) { planned = true; await pool.query("INSERT INTO maintenance (id, title, starts_at, ends_at, created_at) VALUES (99, 'x', ?, ?, ?)", [at(0), at(60), clock]); await pool.query('INSERT INTO maintenance_services VALUES (99, ?)', [gitea.id]); } return real(url, init); };
    await poll(); expect(down('SignFlow')).toBe(1); expect(down('Gitea')).toBe(0);
  });
  it('disconnecting the monitor meanwhile leaves no lasting problem', async () => {
    await plan(-1, 60); go(5, 0); await poll();
    await admin.patch(`/api/admin/services/${sign.id}`).set(H).send({ monitorId: null }); expect(await state()).toBe('maintenance');
    clock = at(61); expect(await state()).toBe('working');
  });
});

describe('reports and incidents', () => {
  const report = async (text = 'Tidak bisa dibuka') => { const { code } = (await request(app).post('/api/public/reports').set(H).send({ serviceId: sign.id, category: 'Lainnya', text })).body; return { code, id: (await pool.query('SELECT MAX(id) id FROM reports'))[0][0].id }; };
  const make = async () => (await staff.post('/api/staff/incidents').set(H).send({ title: 'Mati', serviceIds: [sign.id], status: 'looking', text: 'Dicek', isPublic: true, reportIds: [] })).body.incident;
  const put = (i, b) => staff.put(`/api/staff/incidents/${i.id}/reports`).set(H).send(b);
  const one = async id => (await staff.get(`/api/staff/reports/${id}`)).body.report;

  it('two people ticking different reports keep both', async () => {
    const i = await make(), a = await report('Laporan a'), b = await report('Laporan b');
    await put(i, { add: [a.id], remove: [] }); const r = await put(i, { add: [b.id], remove: [] });
    expect(r.body.incident.candidates.filter(c => c.attached).map(c => c.id).sort()).toEqual([a.id, b.id]);
  });
  it('a wrong tick can be undone completely', async () => {
    const i = await make(), a = await report();
    await put(i, { add: [a.id], remove: [] }); expect(await one(a.id)).toMatchObject({ waiting: false, status: 'fixing' });
    await put(i, { add: [], remove: [a.id] }); expect(await one(a.id)).toMatchObject({ waiting: true, status: 'received', incident: null });
    await put(i, { add: [a.id], remove: [] }); await admin.delete(`/api/staff/incidents/${i.id}`).set(H); expect(await one(a.id)).toMatchObject({ waiting: true, status: 'received' });
    // One that staff did answer stays answered.
    const j = await make(); await staff.post(`/api/staff/reports/${a.id}/messages`).set(H).send({ text: 'Halo' }); await put(j, { add: [a.id], remove: [] }); await put(j, { add: [], remove: [a.id] });
    expect(await one(a.id)).toMatchObject({ waiting: false, status: 'fixing' });
  });
  it('a report staff reopen no longer says its problem is solved', async () => {
    const i = await make(), a = await report(); await put(i, { add: [a.id], remove: [] });
    await staff.post(`/api/staff/incidents/${i.id}/updates`).set(H).send({ text: 'Beres', status: 'solved' });
    expect((await staff.patch(`/api/staff/reports/${a.id}`).set(H).send({ status: 'fixing' })).body.report.incident).toBe(null);
  });
  it('an office behind one address can press "me too" as often as needed', async () => {
    const i = await make(); let last;
    for (let n = 0; n < 60; n++) last = await request(app).post(`/api/public/incidents/${i.id}/affected`).set(H).send({ visitor: n.toString(16).padStart(32, '0') });
    expect(last.body.affected).toBe(60);
  });
  it('tells which public services an incident is about by number too', async () => {
    const hidden = await add({ name: 'Rahasia', isPublic: false });
    await staff.post('/api/staff/incidents').set(H).send({ title: 'Mati', serviceIds: [sign.id, hidden.id], status: 'looking', text: 'Dicek', isPublic: true, reportIds: [] }); await plan(-1, 60, [gitea.id, hidden.id]);
    const s = (await request(app).get('/api/public/status')).body;
    expect(s.incidents[0].serviceIds).toEqual([sign.id]); expect(s.maintenance[0].serviceIds).toEqual([gitea.id]);
  });
});

describe('maintenance', () => {
  it('does not silently replace what somebody else saved', async () => {
    const m = await plan(10, 60), b = { title: 'Baru', body: null, serviceIds: [sign.id], startsAt: m.startsAt, endsAt: m.endsAt, isPublic: true, seen: m.updatedAt }; clock = at(1);
    const put = x => staff.put(`/api/staff/maintenance/${m.id}`).set(H).send(x);
    expect((await put(b)).status).toBe(200); const late = await put(b); expect(late.status).toBe(409); expect(late.body.error).toBe('changed');
    expect((await put({ ...b, seen: late.body.reason })).status).toBe(200);
  });
});

describe('guides', () => {
  const guide = (o = {}) => ({ title: { id: 'Judul', en: '' }, serviceId: null, category: null, isPublic: false, steps: [], ...o });
  it('do not silently replace what somebody else saved', async () => {
    const g = (await staff.post('/api/staff/guides').set(H).send(guide())).body.guide; clock = at(1);
    const mine = (await admin.put(`/api/staff/guides/${g.id}`).set(H).send(guide({ title: { id: 'Baru', en: '' }, seen: g.updatedAt }))).body.guide; expect(mine.title.id).toBe('Baru');
    const late = await staff.put(`/api/staff/guides/${g.id}`).set(H).send(guide({ seen: g.updatedAt })); expect(late.status).toBe(409); expect(late.body).toMatchObject({ error: 'changed', reason: mine.updatedAt });
    expect((await staff.put(`/api/staff/guides/${g.id}`).set(H).send(guide({ seen: late.body.reason }))).status).toBe(200);
  });
  it('with ten pictures can have one replaced', async () => {
    const g = (await staff.post('/api/staff/guides').set(H).send(guide())).body.guide;
    const up = async () => (await staff.post(`/api/staff/guides/${g.id}/pictures`).set(H).set('Content-Type', 'image/png').send(PNG));
    const ids = []; for (let i = 0; i < 11; i++) ids.push((await up()).body.pictureId);
    const steps = x => x.map((pictureId, i) => ({ text: { id: `Langkah ${i}`, en: '' }, pictureId }));
    expect((await staff.put(`/api/staff/guides/${g.id}`).set(H).send(guide({ steps: steps(ids) }))).body.error).toBe('too_many');
    expect((await staff.put(`/api/staff/guides/${g.id}`).set(H).send(guide({ steps: steps(ids.slice(1)) }))).status).toBe(200);
  });
});
