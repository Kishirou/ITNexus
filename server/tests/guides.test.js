import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { H, makeApp, pool, resetDb, staffAgent } from './helpers.js';
import { PNG } from './fakes.js';
import { publicGuides } from '../src/guides/service.js';

const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(20)]);
const WEBP = Buffer.concat([Buffer.from('RIFF0000WEBP'), Buffer.alloc(20)]);
let app, admin, staff, clock, gitea, hidden;
const add = async o => (await admin.post('/api/admin/services').set(H).send(o)).body.items.at(-1);
const step = (id, pictureId = null, en = '') => ({ text: { id, en }, pictureId });
const body = (o = {}) => ({ title: { id: 'Lupa kata sandi', en: '' }, serviceId: null, category: null, isPublic: true, steps: [step('Buka halaman masuk')], ...o });
const make = async o => { const r = await staff.post('/api/staff/guides').set(H).send(body(o)); expect(r.body).toHaveProperty('guide'); return r.body.guide; };
const save = (id, o) => staff.put(`/api/staff/guides/${id}`).set(H).send(body(o));
const upload = (id, data = PNG) => staff.post(`/api/staff/guides/${id}/pictures`).set(H).set('Content-Type', 'image/png').send(data);
const list = async () => (await request(app).get('/api/public/guides')).body.items;
const see = path => request(app).get(`/api/public/guides/${path}`);
const helped = (id, n) => request(app).post(`/api/public/guides/${id}/helped`).set(H).send({ visitor: String(n).padStart(32, '0') });

beforeEach(async () => {
  await resetDb();
  clock = new Date('2026-12-22T05:00:00Z');
  app = makeApp({ now: () => clock });
  admin = await staffAgent('admin', app); staff = await staffAgent('staff', app);
  gitea = await add({ name: 'Gitea' }); hidden = await add({ name: 'Portainer', isPublic: false });
});

describe('what visitors see', () => {
  it('a public guide, with empty English when there is none', async () => {
    const g = await make({ serviceId: gitea.id, category: 'Tidak bisa masuk', steps: [step('Satu', null, 'One'), step('Dua')] });
    const row = { id: g.id, title: { id: 'Lupa kata sandi', en: '' }, serviceId: gitea.id, service: 'Gitea', category: 'Tidak bisa masuk', helped: 0, updatedAt: clock.toISOString() };
    expect(await list()).toEqual([row]);
    expect((await see(g.id)).body.guide).toEqual({ ...row, steps: [{ text: { id: 'Satu', en: 'One' }, pictureId: null }, { text: { id: 'Dua', en: '' }, pictureId: null }] });
    const [[raw]] = await pool.query('SELECT title_en, (SELECT text_en FROM guide_steps WHERE pos = 2) AS text_en FROM guides');
    expect(raw).toEqual({ title_en: null, text_en: null });
    expect(g.isPublic).toBe(true);
  });
  it('never drafts or guides about hidden services, nor their pictures', async () => {
    for (const o of [{ isPublic: false }, { serviceId: hidden.id }]) {
      const g = await make(o); const { pictureId } = (await upload(g.id)).body;
      await save(g.id, { ...o, steps: [step('Lihat', pictureId)] });
      expect((await see(g.id)).status).toBe(404);
      expect((await see(`${g.id}/pictures/${pictureId}`)).status).toBe(404);
      expect((await helped(g.id, 1)).status).toBe(404);
      expect((await staff.get(`/api/staff/guides/${g.id}`)).body.guide.steps[0].pictureId).toBe(pictureId);
      expect((await staff.get(`/api/staff/guides/${g.id}/pictures/${pictureId}`)).status).toBe(200);
    }
    expect(await list()).toEqual([]);
    expect(JSON.stringify((await request(app).get('/api/public/status')).body)).not.toMatch(/Lupa|Portainer/);
    expect((await staff.get('/api/staff/guides')).body.items.map(g => g.isPublic).sort()).toEqual([false, true]);
    expect((await see('abc')).status).toBe(404);
  });
  it('disappear when the service is hidden later', async () => {
    const g = await make({ serviceId: gitea.id }); expect(await list()).toHaveLength(1);
    await admin.patch(`/api/admin/services/${gitea.id}`).set(H).send({ isPublic: false });
    expect(await list()).toEqual([]); expect((await see(g.id)).status).toBe(404);
  });
  it('the most helpful first, then the newest', async () => {
    const ids = [];
    for (const t of ['A', 'B', 'C', 'D']) { ids.push((await make({ title: { id: t, en: '' } })).id); clock = new Date(clock.getTime() + 1000); }
    await helped(ids[1], 1); await helped(ids[1], 2); await helped(ids[0], 1);
    expect((await list()).map(g => g.title.id)).toEqual(['B', 'A', 'D', 'C']);
    expect((await publicGuides(pool, { limit: 3 })).map(g => g.title.id)).toEqual(['B', 'A', 'D']);
    expect((await request(app).get('/api/public/status')).body.guides).toHaveLength(3);
  });
  it('"helped" counts a browser once', async () => {
    const g = await make();
    expect((await helped(g.id, 1)).body).toEqual({ helped: 1 });
    expect((await helped(g.id, 1)).body).toEqual({ helped: 1 });
    expect((await helped(g.id, 2)).body).toEqual({ helped: 2 });
    expect((await see(g.id)).body.guide.helped).toBe(2);
    expect((await request(app).post(`/api/public/guides/${g.id}/helped`).set(H).send({ visitor: 'me' })).status).toBe(400);
  });
});

describe('pictures', () => {
  it('are sent as pictures that may be kept for a day', async () => {
    const g = await make(); const { pictureId } = (await upload(g.id, JPG)).body;
    // Uploaded but not saved in a step yet: not for visitors.
    expect((await see(`${g.id}/pictures/${pictureId}`)).status).toBe(404);
    await save(g.id, { steps: [step('Lihat', pictureId)] });
    const res = await see(`${g.id}/pictures/${pictureId}`);
    expect(res.status).toBe(200); expect(res.body.equals(JPG)).toBe(true);
    expect(res.headers).toMatchObject({ 'content-type': 'image/jpeg', 'x-content-type-options': 'nosniff', 'content-disposition': 'inline' });
    expect(res.headers['cache-control']).toContain('max-age=86400');
    const other = await make(); expect((await see(`${other.id}/pictures/${pictureId}`)).status).toBe(404);
  });
  it('must be PNG or JPG, not too large, and not too many', async () => {
    const g = await make({ isPublic: false });
    for (const bad of [WEBP, Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')]) expect((await upload(g.id, bad)).body.error).toBe('bad_type');
    const max = 5 * 1024 * 1024;
    expect((await upload(g.id, Buffer.concat([PNG, Buffer.alloc(max)]))).status).toBe(413);
    expect((await upload(g.id, Buffer.concat([PNG, Buffer.alloc(max - PNG.length)]))).status).toBe(200);
    await Promise.all(Array.from({ length: 13 }, () => upload(g.id)));
    const last = await Promise.all([upload(g.id), upload(g.id)]);
    expect(last.map(r => r.status).sort()).toEqual([200, 409]);
    expect(last.find(r => r.status === 409).body.error).toBe('too_many');
    expect((await upload(999)).status).toBe(404);
  });
  it('belong to one guide', async () => {
    const [a, b] = [await make(), await make()]; const { pictureId } = (await upload(a.id)).body;
    const res = await save(b.id, { steps: [step('Satu'), step('Dua', pictureId)] });
    expect(res.status).toBe(400); expect(res.body.fields).toHaveProperty(['steps.1.pictureId']);
    expect((await staff.post('/api/staff/guides').set(H).send(body({ steps: [step('Satu', pictureId)] }))).status).toBe(400);
    expect((await see(b.id)).body.guide.steps).toHaveLength(1); // nothing was changed
    expect((await staff.get('/api/staff/guides')).body.items).toHaveLength(2);
    expect((await staff.get(`/api/staff/guides/${b.id}/pictures/${pictureId}`)).status).toBe(404);
  });
  it('that no step uses are removed on save', async () => {
    const g = await make(), other = await make();
    const ids = []; for (let i = 0; i < 3; i++) ids.push((await upload(g.id)).body.pictureId);
    const theirs = (await upload(other.id)).body.pictureId;
    const left = async () => (await pool.query('SELECT id FROM guide_pictures ORDER BY id'))[0].map(p => p.id);
    await save(g.id, { steps: [step('Satu', ids[1]), step('Dua')] }); expect(await left()).toEqual([ids[1], theirs]);
    await save(g.id, {}); expect(await left()).toEqual([theirs]);
  });
});

describe('writing guides', () => {
  it('checks the fields', async () => {
    const bad = async o => { const r = await staff.post('/api/staff/guides').set(H).send(body(o)); expect(r.status).toBe(400); return Object.keys(r.body.fields); };
    expect(await bad({ title: { id: ' ', en: 'Title' } })).toEqual(['title.id']);
    expect(await bad({ steps: [step('Satu'), step(' ', null, 'Two')] })).toEqual(['steps.1.text.id']);
    expect(await bad({ steps: [] })).toEqual(['steps']);
    expect(await bad({ steps: Array.from({ length: 21 }, () => step('x')) })).toEqual(['steps']);
    expect(await bad({ serviceId: 999 })).toEqual(['serviceId']);
    expect(await bad({ category: 'Ngawur' })).toEqual(['category']);
    expect((await make({ isPublic: false, steps: [] })).steps).toEqual([]);
    expect((await make({ steps: Array.from({ length: 20 }, (_, i) => step(`x${i}`)) })).steps.map(s => s.text.id)).toEqual(Array.from({ length: 20 }, (_, i) => `x${i}`));
  });
  it('keeps a category that was removed from the settings, but does not give it to others', async () => {
    const g = await make({ category: 'Sangat lambat' });
    await admin.put('/api/admin/settings').set(H).send({ categories: [{ id: 'Lainnya', en: 'Other' }] });
    expect((await save(g.id, { category: 'Sangat lambat' })).body.guide.category).toBe('Sangat lambat');
    expect((await save(g.id, { category: 'Lainnya' })).status).toBe(200);
    expect((await save(g.id, { category: 'Sangat lambat' })).status).toBe(400);
  });
  it('replaces the steps, keeps "helped", and deletes', async () => {
    const g = await make({ steps: [step('Satu'), step('Dua'), step('Tiga')] }); await helped(g.id, 1);
    clock = new Date(clock.getTime() + 60e3);
    const after = (await save(g.id, { title: { id: 'Baru', en: 'New' }, steps: [step('Tiga'), step('Satu')] })).body.guide;
    expect(after).toMatchObject({ title: { id: 'Baru', en: 'New' }, helped: 1, updatedAt: clock.toISOString() });
    expect(after.steps.map(s => s.text.id)).toEqual(['Tiga', 'Satu']);
    expect((await staff.delete(`/api/staff/guides/${g.id}`).set(H)).status).toBe(200);
    expect((await staff.get(`/api/staff/guides/${g.id}`)).status).toBe(404);
    expect((await save(g.id)).status).toBe(404); expect((await staff.delete(`/api/staff/guides/${g.id}`).set(H)).status).toBe(404);
    const [rows] = await pool.query("SELECT action FROM audit_log WHERE target = ? ORDER BY id", [`guide:${g.id}`]);
    expect(rows.map(r => r.action)).toEqual(['guide_add', 'guide_edit', 'guide_delete']);
  });
  it('needs a login', async () => {
    expect((await request(app).get('/api/staff/guides')).status).toBe(401);
    expect((await request(app).post('/api/staff/guides').set(H).send(body())).status).toBe(401);
  });
  it('hides the guides of a service that is deleted', async () => {
    const g = await make({ serviceId: gitea.id }), all = await make();
    expect((await admin.delete(`/api/admin/services/${gitea.id}`).set(H)).status).toBe(200);
    expect((await list()).map(x => x.id)).toEqual([all.id]);
    expect((await staff.get(`/api/staff/guides/${g.id}`)).body.guide).toMatchObject({ isPublic: false, serviceId: null, service: null });
  });
});
