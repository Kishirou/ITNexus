import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { H, makeApp, pool, resetDb, staffAgent } from './helpers.js';
import { TELEGRAM, fakeNet, settle } from './fakes.js';

let app, admin, staff, net, clock, gitea, signflow, hidden;
beforeEach(async () => {
  await resetDb();
  clock = new Date('2026-12-22T03:05:00Z'); net = fakeNet();
  app = makeApp({ now: () => clock, fetchFn: net.fetch, log: { error() {} }, config: { telegram: TELEGRAM } });
  admin = await staffAgent('admin', app); staff = await staffAgent('staff', app);
  const add = async o => (await admin.post('/api/admin/services').set(H).send(o)).body.items.at(-1).id;
  gitea = await add({ name: 'Gitea' }); signflow = await add({ name: 'SignFlow' }); hidden = await add({ name: 'Portainer', isPublic: false });
});
afterEach(() => settle(app));

const base = '/api/staff/incidents';
const later = (minutes = 1) => { clock = new Date(clock.getTime() + minutes * 60e3); };
const create = (o = {}) => staff.post(base).set(H).send({ title: 'Gitea tidak bisa dibuka', serviceIds: [gitea], status: 'looking', text: 'Kami sedang memeriksa.', isPublic: true, reportIds: [], ...o });
const make = async o => (await create(o)).body.incident;
const update = (id, status, text = 'Kabar baru.') => staff.post(`${base}/${id}/updates`).set(H).send({ text, status });
const attach = (id, reportIds) => staff.put(`${base}/${id}/reports`).set(H).send({ add: reportIds, remove: [] });
const patch = (id, b) => staff.patch(`${base}/${id}`).set(H).send(b);
const detail = async id => (await staff.get(`${base}/${id}`)).body.incident;
const pub = id => request(app).get(`/api/public/incidents/${id}`);
const shown = async () => (await request(app).get('/api/public/status')).body.incidents;
const visitor = n => String(n).padStart(32, '0');
const affected = (id, v) => request(app).post(`/api/public/incidents/${id}/affected`).set(H).send({ visitor: v });

// Reports: id and code.
let sent = 0;
const report = async (o = {}) => {
  const { code } = (await request(app).post('/api/public/reports').set(H).send({ serviceId: gitea, category: 'Tidak bisa masuk', text: `Laporan ${++sent}`, name: 'Dina', ...o })).body;
  const [[{ id }]] = await pool.query('SELECT id FROM reports WHERE code = ?', [code.replace('-', '')]);
  return { id, code };
};
const mine = async code => (await request(app).get(`/api/public/reports/${code}`)).body.report;
const reply = (code, text = 'Masih rusak') => request(app).post(`/api/public/reports/${code}/messages`).set(H).send({ text });
const row = async id => (await pool.query('SELECT * FROM reports WHERE id = ?', [id]))[0][0];

describe('creating an incident', () => {
  it('starts with its first update and is shown to visitors', async () => {
    const res = await create({ serviceIds: [gitea, signflow, gitea] });
    expect(res.status).toBe(200);
    expect(res.body.incident).toMatchObject({ title: 'Gitea tidak bisa dibuka', status: 'looking', services: ['Gitea', 'SignFlow'], serviceIds: [gitea, signflow], isPublic: true,
      startedAt: clock.toISOString(), updatedAt: clock.toISOString(), solvedAt: null, affected: 0, reports: 0, candidates: [], updates: [{ status: 'looking', body: 'Kami sedang memeriksa.', author: 'Oki Staff' }] });
    expect(await shown()).toMatchObject([{ id: res.body.incident.id, services: ['Gitea', 'SignFlow'], updates: [{ body: 'Kami sedang memeriksa.' }] }]);
    const [[log]] = await pool.query("SELECT action, target FROM audit_log WHERE action LIKE '%incident%'");
    expect(log.target).toBe(`incident:${res.body.incident.id}`);
  });
  it('explains what is missing', async () => {
    const f = async o => { const r = await create(o); expect(r.status).toBe(400); return r.body.fields; };
    expect((await f({ title: ' ' })).title).toBeTruthy(); expect((await f({ title: 'x'.repeat(91) })).title).toBeTruthy();
    expect((await f({ text: '' })).text).toBeTruthy(); expect((await f({ status: 'solved' })).status).toBeTruthy();
    expect((await f({ serviceIds: [] })).serviceIds).toBeTruthy(); expect((await f({ serviceIds: [gitea, 999] })).serviceIds).toBeTruthy();
    expect((await staff.get(base)).body.open).toEqual([]);
  });
  it('needs a login, the header, and an admin to delete', async () => {
    const { id } = await make(); const anyone = request(app);
    for (const r of [anyone.get(base), anyone.post(base).set(H).send({}), anyone.get(`${base}/${id}`), anyone.patch(`${base}/${id}`).set(H).send({}),
      anyone.post(`${base}/${id}/updates`).set(H).send({}), anyone.put(`${base}/${id}/reports`).set(H).send({}), anyone.delete(`${base}/${id}`).set(H)]) expect((await r).status).toBe(401);
    expect((await staff.post(base).send({})).body.error).toBe('csrf');
    expect((await anyone.post(`/api/public/incidents/${id}/affected`).send({ visitor: visitor(1) })).body.error).toBe('csrf');
    expect((await staff.delete(`${base}/${id}`).set(H)).status).toBe(403);
    const r = await report(); await attach(id, [r.id]);
    expect((await admin.delete(`${base}/${id}`).set(H)).status).toBe(200);
    expect((await staff.get(`${base}/${id}`)).status).toBe(404); expect((await admin.delete(`${base}/${id}`).set(H)).status).toBe(404);
    expect(await mine(r.code)).toMatchObject({ status: 'received', incident: null });
  });
});

describe('the staff list', () => {
  it('has the open ones newest first and the last 20 solved', async () => {
    const a = await make({ title: 'A' }); later(); const b = await make({ title: 'B', isPublic: false }); later();
    expect((await staff.get(base)).body).toMatchObject({ open: [{ title: 'B', isPublic: false }, { title: 'A' }], solved: [], maintenance: [] });
    await update(b.id, 'solved'); later(); await update(a.id, 'solved');
    expect((await staff.get(base)).body).toMatchObject({ open: [], solved: [{ title: 'A' }, { title: 'B' }] });
    for (let i = 0; i < 21; i++) await pool.query("INSERT INTO incidents (title, status, started_at, updated_at, solved_at) VALUES (?, 'solved', ?, ?, ?)", [`old ${i}`, new Date(0), new Date(0), new Date(i * 1000)]);
    const { solved } = (await staff.get(base)).body;
    expect(solved).toHaveLength(20); expect(solved.slice(0, 3).map(i => i.title)).toEqual(['A', 'B', 'old 20']);
  });
  it('tells the overview the newest open incident of a service, hidden ones too', async () => {
    const ids = async () => (await staff.get('/api/staff/overview')).body.services.map(s => s.incidentId);
    await make(); later(); const b = await make({ serviceIds: [gitea, hidden], isPublic: false });
    expect(await ids()).toEqual([b.id, null, b.id]);
    await update(b.id, 'solved'); expect(await ids()).toEqual([1, null, null]);
  });
});

describe('what visitors see', () => {
  it('never names a hidden service', async () => {
    const both = await make({ serviceIds: [gitea, hidden] }); const only = await make({ serviceIds: [hidden] });
    const r = await report(); await attach(only.id, [r.id]);
    expect((await pub(both.id)).body.incident.services).toEqual(['Gitea']); expect((await pub(only.id)).body.incident.services).toEqual([]);
    const status = await shown(); expect(status.map(i => i.services)).toEqual([[], ['Gitea']]);
    const report1 = await mine(r.code); expect(report1.incident).toMatchObject({ id: only.id, services: [] });
    expect(JSON.stringify([status, report1, (await pub(both.id)).body])).not.toContain('Portainer');
    expect((await detail(both.id)).services).toEqual(['Gitea', 'Portainer']);
  });
  it('never sees an incident that is not public, except the reporter staff connected to it', async () => {
    const { id } = await make({ isPublic: false, title: 'RAHASIA' }); const r = await report(), other = await report(); await attach(id, [r.id]);
    expect((await pub(id)).status).toBe(404); expect((await affected(id, visitor(1))).status).toBe(404);
    expect(await shown()).toEqual([]); expect(await mine(other.code)).toMatchObject({ incident: null });
    expect((await mine(r.code)).incident.title).toBe('RAHASIA');
    await update(id, 'solved'); expect((await pub(id)).status).toBe(404); expect((await affected(id, visitor(1))).status).toBe(404);
    await patch(id, { isPublic: true }); expect((await pub(id)).body.incident.status).toBe('solved'); expect(await shown()).toEqual([]);
    await patch(id, { isPublic: false }); expect((await pub(id)).status).toBe(404);
  });
  it('gets no staff names, private notes or staff-only fields', async () => {
    const r = await report(); const { id } = await make({ reportIds: [r.id] });
    await staff.post(`/api/staff/reports/${r.id}/messages`).set(H).send({ text: 'CATATAN', note: true });
    const all = [(await pub(id)).body.incident, (await shown())[0], (await mine(r.code)).incident];
    for (const i of all) {
      expect(Object.keys(i).sort()).toEqual(['affected', 'id', 'serviceIds', 'services', 'solvedAt', 'startedAt', 'status', 'title', 'updatedAt', 'updates']);
      expect(Object.keys(i.updates[0]).sort()).toEqual(['at', 'body', 'id', 'status']);
    }
    const text = JSON.stringify([all, await mine(r.code)]);
    for (const secret of ['CATATAN', 'Oki Staff', 'staff1']) expect(text).not.toContain(secret);
    expect((await staff.get(`/api/staff/reports/${r.id}`)).body.report.incident).toEqual(all[0]);
  });
  it('counts a browser once', async () => {
    const { id } = await make();
    const all = await Promise.all([1, 1, 1].map(n => affected(id, visitor(n)))); expect(all.map(r => r.status)).toEqual([200, 200, 200]);
    expect((await affected(id, visitor(1))).body).toEqual({ affected: 1 }); expect((await affected(id, visitor(2))).body).toEqual({ affected: 2 });
    expect((await affected(id, 'me')).status).toBe(400); expect((await affected(999, visitor(1))).status).toBe(404); expect((await affected(`${id}abc`, visitor(3))).status).toBe(404);
    expect((await pool.query('SELECT visitor FROM incident_affected'))[0].map(x => x.visitor)).not.toContain(visitor(1));
    await update(id, 'solved'); const late = await affected(id, visitor(3)); expect([late.status, late.body.error]).toEqual([409, 'closed']);
    expect((await pub(id)).body.incident.affected).toBe(2);
  });
});

describe('updates and closing', () => {
  it('shows the newest update first', async () => {
    const { id } = await make(); later();
    expect((await update(id, 'fixing', 'Sedang diganti.')).body.incident).toMatchObject({ status: 'fixing', updatedAt: clock.toISOString(), updates: [{ status: 'fixing', body: 'Sedang diganti.' }, { status: 'looking' }] });
    expect((await update(id, 'fixing', ' ')).body.fields.text).toBeTruthy(); expect((await update(999, 'fixing')).status).toBe(404);
  });
  it('solves the attached reports', async () => {
    const a = await report(), b = await report(), other = await report(); const { id } = await make({ reportIds: [a.id, b.id] });
    await staff.patch(`/api/staff/reports/${b.id}`).set(H).send({ status: 'solved' }); const before = (await row(b.id)).solved_at;
    await reply(a.code); later();
    expect((await update(id, 'solved', 'Sudah normal.')).body.incident).toMatchObject({ status: 'solved', solvedAt: clock.toISOString(), reports: 2 });
    expect(await row(a.id)).toMatchObject({ status: 'solved', waiting: 0, solved_at: clock, incident_id: id });
    expect((await row(b.id)).solved_at).toEqual(before); expect(await row(other.id)).toMatchObject({ status: 'received', waiting: 1, incident_id: null });
    expect(await mine(a.code)).toMatchObject({ canReopen: true, incident: { status: 'solved', updates: [{ body: 'Sudah normal.' }, {}] } });
    expect(await shown()).toEqual([]);
  });
  it('then takes no more changes, except title and visibility', async () => {
    const a = await report(), b = await report(); const { id } = await make({ reportIds: [a.id] }); await update(id, 'solved');
    for (const r of [await update(id, 'fixing'), await attach(id, [b.id]), await attach(id, []), await patch(id, { serviceIds: [signflow] })]) expect([r.status, r.body.error]).toEqual([409, 'closed']);
    expect((await row(a.id)).incident_id).toBe(id);
    expect((await patch(id, { title: 'Judul baru', serviceIds: [gitea], isPublic: false })).body.incident).toMatchObject({ title: 'Judul baru', isPublic: false, status: 'solved' });
  });
  it('closes only once when two people press it together', async () => {
    const a = await report(); const { id } = await make({ reportIds: [a.id] });
    const both = await Promise.all([update(id, 'solved'), update(id, 'solved')]);
    expect(both.map(r => r.status).sort()).toEqual([200, 409]); expect((await detail(id)).updates).toHaveLength(2);
  });
  it('edits title, services and visibility', async () => {
    const { id } = await make();
    expect((await patch(id, { title: 'Baru' })).body.incident).toMatchObject({ title: 'Baru', serviceIds: [gitea], isPublic: true });
    expect((await patch(id, { serviceIds: [signflow, hidden] })).body.incident.services).toEqual(['SignFlow', 'Portainer']);
    expect((await patch(id, { serviceIds: [] })).body.fields.serviceIds).toBeTruthy(); expect((await patch(id, { serviceIds: [999] })).body.fields.serviceIds).toBeTruthy();
    expect((await patch(999, { title: 'x' })).status).toBe(404);
  });
});

describe('attached reports', () => {
  it('stop waiting and are being fixed; letting go puts that back', async () => {
    const a = await report(), b = await report(); const { id } = await make({ reportIds: [a.id] });
    expect(await row(a.id)).toMatchObject({ status: 'fixing', waiting: 0, incident_id: id, fixing_at: clock });
    expect((await staff.put(`${base}/${id}/reports`).set(H).send({ add: [b.id], remove: [a.id] })).body.incident.reports).toBe(1);
    expect(await row(a.id)).toMatchObject({ status: 'received', waiting: 1, incident_id: null, fixing_at: null }); expect(await row(b.id)).toMatchObject({ status: 'fixing', incident_id: id });
  });
  it('skips solved ones, unknown ones and those of another open incident', async () => {
    const solved = await report(), taken = await report(), free = await report();
    await staff.patch(`/api/staff/reports/${solved.id}`).set(H).send({ status: 'solved' });
    const one = await make({ reportIds: [taken.id] }); const two = await make({ reportIds: [solved.id, taken.id, free.id, 999] });
    expect(two.reports).toBe(1); expect((await attach(two.id, [solved.id, taken.id, free.id])).body.incident.reports).toBe(1);
    expect((await row(solved.id)).incident_id).toBe(null); expect((await row(taken.id)).incident_id).toBe(one.id);
  });
  it('goes to only one of the incidents made at the same moment', async () => {
    const r = await report(); const made = await Promise.all(Array.from({ length: 8 }, () => create({ reportIds: [r.id] })));
    expect(made.map(x => x.status)).toEqual(Array(8).fill(200)); const ids = made.map(x => x.body.incident.id);
    expect((await Promise.all(ids.map(detail))).reduce((n, i) => n + i.reports, 0)).toBe(1);
  });
  it('survives visitors replying while the incident is closed', async () => {
    const all = []; for (let i = 0; i < 6; i++) all.push(await report());
    const { id } = await make({ reportIds: all.map(r => r.id) });
    const res = await Promise.all([...all.slice(0, 3).map(r => reply(r.code)), update(id, 'solved'), ...all.slice(3).map(r => reply(r.code))]);
    expect(res.map(r => r.status)).toEqual(Array(7).fill(200));
    // Each reply came either before (solved with the rest) or after (opened again and let go).
    for (const r of all) expect(['solved/' + id, 'received/null']).toContain((x => `${x.status}/${x.incident_id}`)(await row(r.id)));
  });
  it('a reply on an open one waits for an answer and stays, also when the list is saved again', async () => {
    const r = await report(); const { id } = await make({ reportIds: [r.id] });
    expect((await reply(r.code)).body.report.incident.id).toBe(id); expect(await row(r.id)).toMatchObject({ waiting: 1, incident_id: id });
    await attach(id, [r.id]); expect(await row(r.id)).toMatchObject({ waiting: 1, incident_id: id });
  });
  it('a reply that reopens a solved one lets go of the incident', async () => {
    const r = await report(); const { id } = await make({ reportIds: [r.id] }); await update(id, 'solved');
    expect((await reply(r.code)).body.report).toMatchObject({ status: 'received', incident: null }); expect(await row(r.id)).toMatchObject({ waiting: 1, incident_id: null });
    const next = await make({ reportIds: [r.id] }); expect(next.reports).toBe(1);
  });
  it('one that staff reopened can move from the solved incident to a new one', async () => {
    const r = await report(); const { id } = await make({ reportIds: [r.id] }); await update(id, 'solved');
    await staff.patch(`/api/staff/reports/${r.id}`).set(H).send({ status: 'received' });
    const next = await make(); expect(next.candidates.map(c => c.id)).toEqual([r.id]);
    expect((await attach(next.id, [r.id])).body.incident.reports).toBe(1); expect((await row(r.id)).incident_id).toBe(next.id);
  });
  it('offers attached, then related, then the rest, newest first', async () => {
    const add = async o => { later(); return (await report(o)).id; };
    const a = await add({ serviceId: null }), rel1 = await add(), rest1 = await add({ serviceId: signflow }), rel2 = await add(), rest2 = await add({ serviceId: null }), taken = await add(), solved = await add();
    await make({ reportIds: [taken] }); await staff.patch(`/api/staff/reports/${solved}`).set(H).send({ status: 'solved' });
    const { candidates } = await make({ reportIds: [a] });
    expect(candidates.map(c => c.id)).toEqual([a, rel2, rel1, rest2, rest1]);
    expect(candidates[0]).toMatchObject({ attached: true, related: false, service: null, name: 'Dina' }); expect(candidates[1]).toMatchObject({ attached: false, related: true, service: 'Gitea' });
  });
  it('offers at most 50, but never leaves out an attached one', async () => {
    const values = n => Array.from({ length: n }, (_, i) => [`C${String(i).padStart(7, '0')}`, gitea, 'x', 'x', 'x', clock, clock]);
    await pool.query('INSERT INTO reports (code, service_id, category_id, category_en, title, created_at, updated_at) VALUES ?', [values(60)]);
    const { id, candidates } = await make(); expect(candidates).toHaveLength(50);
    const [all] = await pool.query('SELECT id FROM reports');
    // The screen sends back the full set, so a missing attached report would be let go by accident.
    expect((await attach(id, all.slice(0, 55).map(r => r.id))).body.incident.candidates.filter(c => c.attached)).toHaveLength(55);
  });
});
