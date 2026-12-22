import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { resetDb, makeApp, pool, staffAgent, H } from './helpers.js';

let app, admin;
beforeEach(async () => { await resetDb(); app = makeApp(); admin = await staffAgent('admin', app); });
const addUser = (o = {}) => admin.post('/api/admin/users').set(H).send({ name: 'Rudi', username: 'rudi', role: 'staff', password: 'password123', ...o });

describe('users', () => {
  it('creates, refuses duplicates, lists', async () => {
    expect((await addUser()).body.user).toMatchObject({ username: 'rudi', role: 'staff', active: true });
    expect((await addUser()).body.error).toBe('username_taken');
    expect((await admin.get('/api/admin/users')).body.items.map(u => u.username)).toEqual(['admin1', 'rudi']);
  });
  it('protects the last active admin', async () => {
    const [[me]] = await pool.query("SELECT id FROM users WHERE username='admin1'");
    const res = await admin.patch(`/api/admin/users/${me.id}`).set(H).send({ role: 'staff' });
    expect(res.status).toBe(400); expect(res.body.error).toBe('last_admin');
    expect((await admin.patch(`/api/admin/users/${me.id}`).set(H).send({ active: false })).body.error).toBe('last_admin');
  });
  it('resets a password', async () => {
    const id = (await addUser()).body.user.id;
    await admin.patch(`/api/admin/users/${id}`).set(H).send({ password: 'brandnew123' });
    expect((await request(app).post('/api/auth/login').set(H).send({ username: 'rudi', password: 'brandnew123' })).status).toBe(200);
  });
});

