import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import express from 'express';
import { resetDb, makeApp, createUser, staffAgent, pool, H } from './helpers.js';

const login = (app, username, password) => request(app).post('/api/auth/login').set(H).send({ username, password });

describe('staff auth', () => {
  let app;
  beforeEach(async () => { await resetDb(); app = makeApp(); await createUser({ username: 'oki', role: 'staff' }); });

  it('logs in and sets an HttpOnly strict session cookie', async () => {
    const res = await login(app, 'oki', 'password123');
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ username: 'oki', role: 'staff', active: true });
    const c = res.headers['set-cookie'].find(c => c.startsWith('itnexus_session='));
    expect(c).toMatch(/HttpOnly/); expect(c).toMatch(/SameSite=Strict/);
  });

  it('rejects a wrong password', async () => {
    const res = await login(app, 'oki', 'nope');
    expect(res.status).toBe(401); expect(res.body.error).toBe('bad_credentials');
  });

  it('locks after 5 wrong tries, then unlocks when the time passes', async () => {
    for (let i = 0; i < 5; i++) await login(app, 'oki', 'nope');
    const locked = await login(app, 'oki', 'password123');
    expect(locked.status).toBe(423); expect(locked.body.error).toBe('locked'); expect(locked.body.lockedUntil).toBeTruthy();
    await pool.query("UPDATE users SET locked_until = UTC_TIMESTAMP(3) - INTERVAL 1 MINUTE WHERE username='oki'");
    expect((await login(app, 'oki', 'password123')).status).toBe(200);
    const [[u]] = await pool.query("SELECT failed_logins FROM users WHERE username='oki'");
    expect(u.failed_logins).toBe(0);
  });

  it('me needs a valid cookie', async () => {
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
    const res = await request(app).get('/api/auth/me').set('Cookie', 'itnexus_session=abc.def');
    expect(res.status).toBe(401); expect(res.body.error).toBe('not_logged_in');
    const agent = await staffAgent('staff', app, 'oki');
    expect((await agent.get('/api/auth/me')).body.user.username).toBe('oki');
  });

  it('refuses staff changes without the X-Requested-With header', async () => {
    const res = await request(app).post('/api/auth/login').send({ username: 'oki', password: 'password123' });
    expect(res.status).toBe(403); expect(res.body.error).toBe('csrf');
  });

  it('blocks an staff from admin routes and a deactivated user entirely', async () => {
    const agent = await staffAgent('staff', app, 'oki');
    expect((await agent.get('/api/admin/ping')).status).toBe(403);
    await pool.query("UPDATE users SET active = 0 WHERE username='oki'");
    expect((await agent.get('/api/auth/me')).status).toBe(401);
  });

  it('changes the password', async () => {
    const agent = await staffAgent('staff', app, 'oki');
    expect((await agent.post('/api/auth/password').set(H).send({ currentPassword: 'x', newPassword: 'newpassword1' })).status).toBe(401);
    expect((await agent.post('/api/auth/password').set(H).send({ currentPassword: 'password123', newPassword: 'short' })).status).toBe(400);
    expect((await agent.post('/api/auth/password').set(H).send({ currentPassword: 'password123', newPassword: 'newpassword1' })).status).toBe(200);
    expect((await login(app, 'oki', 'newpassword1')).status).toBe(200);
  });

  it('logs out', async () => {
    const agent = await staffAgent('staff', app, 'oki');
    await agent.post('/api/auth/logout').set(H).send({});
    expect((await agent.get('/api/auth/me')).status).toBe(401);
  });
});
