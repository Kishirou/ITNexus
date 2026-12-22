import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import request from 'supertest';
import { H, makeApp, pool, resetDb, staffAgent } from './helpers.js';
import { PNG, TELEGRAM, fakeNet, settle } from './fakes.js';
import { cleanUpFiles, readCode } from '../src/reports/service.js';

let app, admin, staff, net, clock, gitea, hidden;
beforeEach(async () => {
  await resetDb();
  clock = new Date('2026-12-22T03:05:00Z'); net = fakeNet();
  app = makeApp({ now: () => clock, fetchFn: net.fetch, log: { error() {} }, config: { telegram: TELEGRAM } });
  admin = await staffAgent('admin', app); staff = await staffAgent('staff', app);
  const add = async o => (await admin.post('/api/admin/services').set(H).send(o)).body.items.at(-1).id;
  gitea = await add({ name: 'Gitea' }); hidden = await add({ name: 'Portainer', isPublic: false });
});
afterEach(() => settle(app));
const send = (o = {}) => request(app).post('/api/public/reports').set(H).send({ serviceId: gitea, category: 'Tidak bisa masuk', text: 'Kata sandi saya ditolak sejak kemarin.', name: 'Dina', ...o });
const url = code => `/api/public/reports/${code}`;
const reply = (code, text) => request(app).post(`${url(code)}/messages`).set(H).send({ text });
const view = async code => (await request(app).get(url(code))).body.report;
const first = async () => (await staff.get('/api/staff/reports')).body.items[0];
const answer = (id, b) => staff.post(`/api/staff/reports/${id}/messages`).set(H).send(b);

describe('sending a report', () => {
  it('gives a code that opens the report, also when typed loosely', async () => {
    const { code } = (await send()).body;
    expect(code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(await view(code)).toMatchObject({ code, service: 'Gitea', status: 'received', name: 'Dina', messages: [{ kind: 'visitor', body: 'Kata sandi saya ditolak sejak kemarin.' }] });
    expect((await request(app).get(url(encodeURIComponent(code.toLowerCase().replace('-', ' '))))).status).toBe(200);
    expect(readCode('K7QM-42XO')).toBe(null);
    await settle(app);
    expect(net.sent[0]).toContain('Laporan baru'); expect(net.sent[0]).toContain('/staff/reports/1'); expect(net.sent[0]).not.toContain(code);
  });
  it('works without a service or a name', async () => {
    const { code } = (await send({ serviceId: null, name: '' })).body;
    expect(await view(code)).toMatchObject({ service: null, name: null });
  });
  it('explains what is missing', async () => {
    expect((await send({ text: '' })).body.fields.text).toBeTruthy();
    expect((await send({ category: 'Hacked' })).body.fields.category).toBeTruthy();
    expect((await send({ serviceId: hidden })).body.fields.serviceId).toBeTruthy();
    expect((await request(app).post('/api/public/reports').send({})).body.error).toBe('csrf');
  });
  it('quietly drops bots', async () => {
    expect((await send({ website: 'http://spam' })).status).toBe(200);
    expect((await pool.query('SELECT COUNT(*) n FROM reports'))[0][0].n).toBe(0);
  });
  it('limits one address', async () => {
    let last; for (let i = 0; i < 11; i++) last = await send();
    expect(last.status).toBe(429);
  });
  it('limits guessing codes, but not reading your own', async () => {
    const { code } = (await send()).body;
    for (let i = 0; i < 40; i++) expect((await request(app).get(url(code))).status).toBe(200);
    let last; for (let i = 0; i < 31; i++) last = await request(app).get(url('AAAA-AAAA'));
    expect(last.status).toBe(429);
  });
});

describe('screenshots', () => {
  const up = (code, data, type = 'image/png') => request(app).post(`${url(code)}/files`).set(H).set('Content-Type', type).send(data);
  it('takes three pictures and nothing else', async () => {
    const { code } = (await send()).body;
    expect((await up(code, Buffer.from('<svg onload=alert(1)></svg>'))).body.error).toBe('bad_type');
    const all = await Promise.all([1, 2, 3, 4].map(() => up(code, PNG)));
    expect(all.map(r => r.status).sort()).toEqual([200, 200, 200, 409]);
    expect((await up(code, Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)]))).status).toBe(413);
  });
  it('opens only for staff and for the holder of that code', async () => {
    const a = (await send()).body.code, b = (await send()).body.code;
    await up(a, PNG); const id = (await view(a)).files[0].id;
    const ok = await request(app).get(`${url(a)}/files/${id}`);
    expect(ok.headers['content-type']).toBe('image/png'); expect(ok.headers['cache-control']).toContain('no-store');
    expect((await request(app).get(`${url(b)}/files/${id}`)).status).toBe(404);
    expect((await request(app).get(`/api/staff/reports/1/files/${id}`)).status).toBe(401);
    expect((await staff.get(`/api/staff/reports/1/files/${id}`)).status).toBe(200);
  });
  it('are deleted 90 days after the report is solved', async () => {
    const { code } = (await send()).body; await up(code, PNG);
    expect(await cleanUpFiles(pool, new Date('2027-12-22'))).toBe(0); // still open
    await answer(1, { text: 'Beres', solve: true });
    expect(await cleanUpFiles(pool, new Date(clock.getTime() + 89 * 86400e3))).toBe(0);
    expect(await cleanUpFiles(pool, new Date(clock.getTime() + 91 * 86400e3))).toBe(1);
  });
});

describe('the conversation', () => {
  it('moves to being fixed on the first answer and keeps notes private', async () => {
    const { code } = (await send()).body; const { id } = await first();
    const note = await answer(id, { text: 'RAHASIA', note: true });
    expect(note.body.report).toMatchObject({ status: 'received', waiting: true });
    expect((await answer(id, { text: 'Coba lagi ya' })).body.report).toMatchObject({ status: 'fixing', waiting: false });
    const v = await view(code);
    expect(v.status).toBe('fixing'); expect(v.messages.map(m => m.kind)).toEqual(['visitor', 'staff']);
    expect(JSON.stringify(v)).not.toContain('RAHASIA');
    await reply(code, 'Masih gagal di HP'); expect(await first()).toMatchObject({ waiting: true, answered: true });
    await settle(app); expect(net.sent.some(t => t.includes('Balasan baru'))).toBe(true);
  });
  it('can be reopened for a week', async () => {
    const { code } = (await send()).body;
    await answer(1, { text: 'Beres', solve: true });
    expect(await view(code)).toMatchObject({ status: 'solved', canReopen: true });
    clock = new Date(clock.getTime() + 6 * 86400e3);
    expect((await reply(code, 'Rusak lagi')).body.report).toMatchObject({ status: 'received', solvedAt: null });
    staff = await staffAgent('staff', app); // the login ended overnight
    expect((await staff.patch('/api/staff/reports/1').set(H).send({ status: 'solved' })).body.report.status).toBe('solved');
    clock = new Date(clock.getTime() + 8 * 86400e3);
    expect(await view(code)).toMatchObject({ canReopen: false });
    expect((await reply(code, 'Halo')).body.error).toBe('closed');
  });
});

describe('the staff list', () => {
  it('filters, searches and puts the longest wait first', async () => {
    const a = (await send({ text: 'Laporan satu 100%' })).body.code; clock = new Date(clock.getTime() + 60e3);
    await send({ text: 'Laporan dua', name: 'Rafi' }); clock = new Date(clock.getTime() + 60e3);
    await send({ text: 'Laporan tiga' });
    const list = async q => (await staff.get('/api/staff/reports').query(q)).body;
    expect((await list({})).items.map(r => r.title)).toEqual(['Laporan satu 100%', 'Laporan dua', 'Laporan tiga']);
    expect((await list({ q: 'rafi' })).total).toBe(1); expect((await list({ q: '100%' })).total).toBe(1); expect((await list({ q: '%' })).total).toBe(1);
    expect((await list({ q: a.toLowerCase() })).total).toBe(1);
    clock = new Date(clock.getTime() + 60e3);
    await answer(2, { text: 'ok', solve: true });
    expect((await list({})).total).toBe(2); expect((await list({ status: 'solved' })).items[0].title).toBe('Laporan dua');
    const o = (await staff.get('/api/staff/overview')).body;
    expect(o).toMatchObject({ openReports: 2 }); expect(o.today.map(t => t.kind)).toEqual(['solved', 'report', 'report', 'report']);
    expect((await staff.get('/api/staff/pulse')).body).toEqual({ waiting: 2, problems: 0, state: 'working' });
  });
  it('exports to Excel without live formulas', async () => {
    await send({ text: '=HYPERLINK("http://x")', name: '+Dina' });
    const res = await staff.get('/api/staff/reports/export').buffer().parse((r, cb) => { const c = []; r.on('data', d => c.push(d)); r.on('end', () => cb(null, Buffer.concat(c))); });
    const wb = new ExcelJS.Workbook(); await wb.xlsx.load(res.body);
    const row = wb.worksheets[0].getRow(2).values;
    expect(row[4]).toBe('\'=HYPERLINK("http://x")'); expect(row[5]).toBe("'+Dina"); expect(row[1]).toBe('2026-12-22 10:05');
  });
  it('lets only an admin delete, and nobody in without a login', async () => {
    const { code } = (await send()).body;
    expect((await staff.delete('/api/staff/reports/1').set(H)).status).toBe(403);
    expect((await request(app).get('/api/staff/reports')).status).toBe(401);
    expect((await admin.delete('/api/staff/reports/1').set(H)).status).toBe(200);
    expect((await request(app).get(url(code))).status).toBe(404);
  });
  it('keeps reports when their service is deleted', async () => {
    const { code } = (await send()).body; await admin.delete(`/api/admin/services/${gitea}`).set(H);
    expect((await view(code)).service).toBe('Gitea');
  });
});
