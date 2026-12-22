import { Router } from 'express';
import { z } from 'zod';
import { checkPassword, hashPassword } from './password.js';
import { setSessionCookie } from './session.js';
import { requireUser } from './middleware.js';
import { httpError, parse, wrap } from '../errors.js';

const MAX_TRIES = 5, LOCK_MS = 15 * 60 * 1000;
export const userDto = u => ({ id: u.id, name: u.name, username: u.username, role: u.role, active: Boolean(u.active ?? true) });

export function authRoutes() {
  const r = Router();

  r.post('/login', wrap(async (req, res) => {
    const { pool, config, now } = req.app.locals;
    const { username, password } = parse(z.object({ username: z.string().min(1).max(50), password: z.string().min(1).max(200) }), req.body);
    const [rows] = await pool.query('SELECT * FROM users WHERE username = ?', [username]);
    const u = rows[0];
    if (!u || !u.active) throw httpError(401, 'bad_credentials', 'Wrong username or password');
    if (u.locked_until && u.locked_until > now()) {
      throw httpError(423, 'locked', 'Too many wrong tries. Try again later.', { lockedUntil: u.locked_until.toISOString() });
    }
    if (!(await checkPassword(password, u.password_hash))) {
      const tries = (u.locked_until ? 0 : u.failed_logins) + 1;
      const lock = tries >= MAX_TRIES ? new Date(now().getTime() + LOCK_MS) : null;
      await pool.query('UPDATE users SET failed_logins = ?, locked_until = ? WHERE id = ?', [lock ? 0 : tries, lock, u.id]);
      throw httpError(401, 'bad_credentials', 'Wrong username or password');
    }
    await pool.query('UPDATE users SET failed_logins = 0, locked_until = NULL WHERE id = ?', [u.id]);
    setSessionCookie(res, config, u.id, now());
    res.json({ user: userDto(u) });
  }));

  r.post('/logout', (req, res) => { res.clearCookie('itnexus_session', { path: '/' }); res.json({ ok: true }); });

  r.get('/me', requireUser, (req, res) => res.json({ user: userDto(req.user) }));

  r.post('/password', requireUser, wrap(async (req, res) => {
    const { pool } = req.app.locals;
    const b = parse(z.object({ currentPassword: z.string().min(1), newPassword: z.string().min(8).max(200) }), req.body);
    const [[u]] = await pool.query('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
    if (!(await checkPassword(b.currentPassword, u.password_hash))) throw httpError(401, 'bad_credentials', 'Current password is wrong');
    await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [await hashPassword(b.newPassword), req.user.id]);
    res.json({ ok: true });
  }));

  return r;
}
