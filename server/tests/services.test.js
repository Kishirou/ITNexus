import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { H, makeApp, pool, resetDb, staffAgent } from './helpers.js';
import { TELEGRAM, fakeNet, settle } from './fakes.js';
import { stateFromBeats } from '../src/services/kuma.js';

let app, admin, net, clock;
const tick = async (minutes = 1) => { clock = new Date(clock.getTime() + minutes * 60e3); };
const poll = () => app.locals.poller.tick();
const pub = async () => (await request(app).get('/api/public/status')).body.services;
const add = async o => (await admin.post('/api/admin/services').set(H).send(o)).body.items.at(-1);

beforeEach(async () => {
  await resetDb();
  clock = new Date('2026-12-22T05:00:00Z');
  net = fakeNet();
  app = makeApp({ now: () => clock, fetchFn: net.fetch, log: { error() {} }, config: { telegram: TELEGRAM } });
  admin = await staffAgent('admin', app);
  await admin.put('/api/admin/settings').set(H).send({ kuma: { url: 'http://kuma.test/', slug: 'http://kuma.test/status/home' } });
  await poll();
});
afterEach(() => settle(app));

describe('reading Uptime Kuma', () => {
  const beats = (...s) => s.map((status, i) => ({ status, time: new Date(clock.getTime() - (s.length - 1 - i) * 60e3).toISOString().replace('T', ' ').replace('Z', '') }));
  it('needs two failed checks in a row for a problem', () => {
    expect(stateFromBeats(beats(1, 1), clock)).toBe('working');
    expect(stateFromBeats(beats(1, 0), clock)).toBe('working');
    expect(stateFromBeats(beats(0, 0), clock)).toBe('problem');
    expect(stateFromBeats(beats(2, 0), clock)).toBe('problem');
    expect(stateFromBeats(beats(0, 1), clock)).toBe('working');
    expect(stateFromBeats(beats(1, 3), clock)).toBe('maintenance');
    expect(stateFromBeats([], clock)).toBe(null);
  });
  it('ignores a paused monitor whose last check is old', () => {
    const old = new Date(clock.getTime() + 3 * 3600e3);
    expect(stateFromBeats(beats(1, 1), old)).toBe(null);
  });
});

describe('service status', () => {
  it('follows Kuma and shows since when', async () => {
    net.set(1, clock, 1, 1); net.set(2, clock, 1, 1);
    await add({ name: 'SignFlow', description: 'Tanda tangan', monitorId: 1 }); await add({ name: 'Gitea', monitorId: 2 });
    await poll();
    expect((await pub()).map(s => [s.name, s.state])).toEqual([['SignFlow', 'working'], ['Gitea', 'working']]);
    await tick(2); net.set(1, clock, 0, 0); net.set(2, clock, 1, 1); await poll();
    const [s, g] = await pub();
    expect(s).toMatchObject({ state: 'problem', since: clock.toISOString() });
    expect(g.state).toBe('working');
    expect(s.days).toHaveLength(30);
    expect(s.days.at(-1)).toEqual({ day: '2026-12-22', state: 'problem' });
    expect(s.days[0].state).toBe('none');
    expect(s.uptime).toBeLessThan(100);
  });
  it('turns unknown, never green, when Kuma stops answering', async () => {
    net.set(1, clock, 1, 1); await add({ name: 'SignFlow', monitorId: 1 }); await poll();
    net.kuma = 'down';
    await tick(4); await poll(); expect((await pub())[0].state).toBe('working');
    await tick(2); await poll(); expect((await pub())[0].state).toBe('unknown');
    const [[before]] = await pool.query('SELECT ok_checks FROM service_days');
    await tick(1); await poll();
    const [[after]] = await pool.query('SELECT ok_checks FROM service_days');
    expect(after.ok_checks).toBe(before.ok_checks);
    expect((await admin.get('/api/staff/services')).body.kuma).toMatchObject({ configured: true, error: 'unreachable' });
    net.kuma = 'ok'; net.set(1, clock, 1, 1); await poll(); expect((await pub())[0].state).toBe('working');
  });
  it('says so when the status page has no monitors', async () => {
    net.beats = {}; await poll();
    expect((await admin.get('/api/staff/services')).body.kuma.error).toBe('empty');
  });
  it('is set by hand until switched back, and always by hand without Kuma', async () => {
    net.set(1, clock, 1, 1);
    const a = await add({ name: 'SignFlow', monitorId: 1 }); const b = await add({ name: 'Printer' });
    expect(b.state).toBe('working');
    const staff = await staffAgent('staff', app);
    const put = (id, state) => staff.put(`/api/staff/services/${id}/state`).set(H).send({ state });
    await put(a.id, 'maintenance'); await poll(); expect((await pub())[0].state).toBe('maintenance');
    await put(a.id, null); await poll(); expect((await pub())[0].state).toBe('working');
    expect((await put(b.id, 'problem')).body.items[1].state).toBe('problem');
    expect((await put(b.id, null)).body.error).toBe('no_monitor');
  });
  it('keeps hidden services away from visitors', async () => {
    await add({ name: 'Portainer', isPublic: false }); await add({ name: 'Gitea' });
    const res = await request(app).get('/api/public/status');
    expect(res.body.services.map(s => s.name)).toEqual(['Gitea']);
    expect(JSON.stringify(res.body)).not.toMatch(/Portainer|kuma|monitorId/i);
    expect((await admin.get('/api/staff/services')).body.items).toHaveLength(2);
  });
  it('only lets an admin change the list', async () => {
    const s = await add({ name: 'Gitea' }); const staff = await staffAgent('staff', app);
    expect((await staff.post('/api/admin/services').set(H).send({ name: 'X' })).status).toBe(403);
    expect((await staff.delete(`/api/admin/services/${s.id}`).set(H)).status).toBe(403);
    expect((await request(app).get('/api/staff/services')).status).toBe(401);
  });
  it('sorts, edits and deletes', async () => {
    const a = await add({ name: 'A' }), b = await add({ name: 'B', monitorId: 1 });
    const o = await admin.put('/api/admin/services/order').set(H).send({ ids: [b.id, a.id] });
    expect(o.body.items.map(s => s.name)).toEqual(['B', 'A']);
    expect((await admin.put('/api/admin/services/order').set(H).send({ ids: [b.id] })).body.error).toBe('changed');
    const off = await admin.patch(`/api/admin/services/${b.id}`).set(H).send({ monitorId: null, name: 'B2' });
    expect(off.body.items[0]).toMatchObject({ name: 'B2', monitorId: null, manualState: 'working' });
    expect((await admin.delete(`/api/admin/services/${a.id}`).set(H)).body.items).toHaveLength(1);
  });
});

describe('Telegram about services', () => {
  beforeEach(async () => { net.set(1, clock, 1, 1); await add({ name: 'SignFlow', monitorId: 1 }); await poll(); });
  it('says once that it is down and once that it is back', async () => {
    net.set(1, clock, 0, 0); await poll(); await tick(); net.set(1, clock, 0, 0); await poll();
    expect(net.sent.filter(t => t.includes('bermasalah'))).toHaveLength(1);
    await tick(); net.set(1, clock, 1, 1); await poll(); await poll();
    expect(net.sent.filter(t => t.includes('normal lagi'))).toHaveLength(1);
  });
  it('tries again when Telegram could not be reached', async () => {
    net.telegram = 'down'; net.set(1, clock, 0, 0); await poll(); expect(net.sent).toHaveLength(0);
    net.telegram = 'ok'; await poll(); expect(net.sent).toHaveLength(1);
  });
  it('can be turned off, and says nothing about states set by hand', async () => {
    const id = (await admin.get('/api/staff/services')).body.items[0].id;
    await admin.put(`/api/staff/services/${id}/state`).set(H).send({ state: 'problem' }); await poll();
    expect(net.sent).toHaveLength(0);
    await admin.put(`/api/staff/services/${id}/state`).set(H).send({ state: null });
    await admin.put('/api/admin/settings').set(H).send({ notify: { report: true, reply: true, service: false } });
    net.set(1, clock, 0, 0); await poll(); expect(net.sent).toHaveLength(0);
  });
});

describe('settings', () => {
  it('tests Kuma and explains what is wrong', async () => {
    const t = b => admin.post('/api/admin/settings/test-kuma').set(H).send(b);
    expect((await t({ url: 'http://kuma.test', slug: 'home' })).body.monitors).toEqual(net.monitors);
    expect((await t({ url: 'http://kuma.test', slug: 'nope' })).body.reason).toBe('no_page');
    net.kuma = 'html'; expect((await t({ url: 'http://kuma.test', slug: 'home' })).body.reason).toBe('not_kuma');
    net.kuma = 'hang'; expect((await t({ url: 'http://kuma.test', slug: 'home' })).body.reason).toBe('timeout'); // Kuma 1.23 with a wrong page name
    net.kuma = 'down'; expect((await t({ url: 'http://kuma.test', slug: 'home' })).body.reason).toBe('unreachable');
    expect((await t({ url: 'file:///etc/passwd', slug: 'home' })).status).toBe(400);
  });
  it('refuses a colour that white text cannot be read on', async () => {
    expect((await admin.put('/api/admin/settings').set(H).send({ color: '#ffd35c' })).body.fields.color).toBe('too_light');
    expect((await admin.put('/api/admin/settings').set(H).send({ color: '#1d56a8', siteName: 'IT USC' })).status).toBe(200);
    expect((await request(app).get('/api/public/site')).body).toEqual({ siteName: 'IT USC', logoUrl: null, color: '#1d56a8' });
  });
  it('tests Telegram without ever showing the token', async () => {
    expect((await admin.post('/api/admin/settings/test-telegram').set(H)).status).toBe(200);
    net.telegram = 'token';
    const bad = await admin.post('/api/admin/settings/test-telegram').set(H);
    expect(bad.body.reason).toBe('bad_token');
    net.telegram = 'down';
    const down = await admin.post('/api/admin/settings/test-telegram').set(H);
    for (const r of [bad, down, await admin.get('/api/admin/settings')]) expect(JSON.stringify(r.body)).not.toContain('SECRET');
  });
  it('is for admins only', async () => {
    const staff = await staffAgent('staff', app);
    expect((await staff.get('/api/admin/settings')).status).toBe(403);
  });
});
