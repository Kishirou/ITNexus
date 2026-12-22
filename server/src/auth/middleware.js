import { readSession, setSessionCookie } from './session.js';
import { httpError } from '../errors.js';

export async function requireUser(req, res, next) {
  try {
    const { config, pool, now } = req.app.locals;
    const s = readSession(req.cookies?.itnexus_session, config.appSecret, now());
    if (!s) throw httpError(401, 'not_logged_in', 'Please log in');
    const [rows] = await pool.query('SELECT id, name, username, role, active FROM users WHERE id = ?', [s.uid]);
    if (!rows.length || !rows[0].active) throw httpError(401, 'not_logged_in', 'Please log in');
    req.user = { id: rows[0].id, name: rows[0].name, username: rows[0].username, role: rows[0].role };
    setSessionCookie(res, config, s.uid, now()); // sliding 8-hour idle timeout
    next();
  } catch (e) { next(e); }
}

export const requireRole = role => (req, res, next) =>
  next(req.user?.role === role ? undefined : httpError(403, 'forbidden', 'You do not have access to this'));
