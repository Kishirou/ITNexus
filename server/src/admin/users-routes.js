import { toId } from '../util/ids.js';
import { Router } from 'express';
import { z } from 'zod';
import { parse, wrap, httpError } from '../errors.js';
import { hashPassword } from '../auth/password.js';
import { userDto } from '../auth/routes.js';
import { audit } from '../admin/audit.js';

const role = z.enum(['staff', 'admin']);
const getUser = async (pool, id) => {
  const [[u]] = await pool.query('SELECT id, name, username, role, active FROM users WHERE id = ?', [id]);
  if (!u) throw httpError(404, 'not_found', 'User not found');
  return u;
};

export function userRoutes() {
  const r = Router();
  r.get('/', wrap(async (req, res) => {
    const [rows] = await req.app.locals.pool.query('SELECT id, name, username, role, active FROM users ORDER BY username');
    res.json({ items: rows.map(userDto) });
  }));

  r.post('/', wrap(async (req, res) => {
    const { pool, now } = req.app.locals;
    const b = parse(z.object({ name: z.string().trim().min(2).max(100), username: z.string().trim().min(3).max(50).regex(/^[A-Za-z0-9._-]+$/, 'Letters, numbers, . _ - only'),
      role, password: z.string().min(8).max(200) }), req.body);
    const [dup] = await pool.query('SELECT id FROM users WHERE username = ?', [b.username]);
    if (dup.length) throw httpError(409, 'username_taken', 'That username is taken');
    const [ins] = await pool.query('INSERT INTO users (name, username, password_hash, role) VALUES (?,?,?,?)', [b.name, b.username, await hashPassword(b.password), b.role]);
    await audit(pool, req.user.id, 'create_user', `user:${ins.insertId}`, null, { username: b.username, role: b.role }, now());
    res.json({ user: userDto(await getUser(pool, ins.insertId)) });
  }));

  r.patch('/:id', wrap(async (req, res) => {
    const { pool, now } = req.app.locals;
    const before = await getUser(pool, toId(req.params.id));
    const b = parse(z.object({ name: z.string().trim().min(2).max(100), role, active: z.boolean(), password: z.string().min(8).max(200) }).partial(), req.body);
    const losesAdmin = before.role === 'admin' && before.active && ((b.role && b.role !== 'admin') || b.active === false);
    if (losesAdmin) {
      const [[{ c }]] = await pool.query("SELECT COUNT(*) AS c FROM users WHERE role = 'admin' AND active = 1");
      if (Number(c) <= 1) throw httpError(400, 'last_admin', 'There must be at least one active admin');
    }
    const sets = [], vals = [];
    if (b.name) { sets.push('name = ?'); vals.push(b.name); }
    if (b.role) { sets.push('role = ?'); vals.push(b.role); }
    if (b.active !== undefined) { sets.push('active = ?'); vals.push(b.active ? 1 : 0); }
    if (b.password) { sets.push('password_hash = ?, failed_logins = 0, locked_until = NULL'); vals.push(await hashPassword(b.password)); }
    if (sets.length) await pool.query(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`, [...vals, before.id]);
    const after = await getUser(pool, before.id);
    await audit(pool, req.user.id, b.password ? 'reset_password' : 'edit_user', `user:${before.id}`, userDto(before), userDto(after), now());
    res.json({ user: userDto(after) });
  }));
  return r;
}
