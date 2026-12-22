import { Router } from 'express';
import express from 'express';
import { wrap, httpError } from '../errors.js';
import { getSettings } from './service.js';
import { audit } from '../admin/audit.js';

export const LOGO_MAX_BYTES = 1024 * 1024;
const TYPES = ['image/png', 'image/jpeg', 'image/webp'];

/** The real type from the file's first bytes (the browser's claim is not trusted), or null. */
export function sniffImage(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  return null;
}

/** GET /api/public/logo: the stored logo, or 404. The ?v= in the settings URL changes with every upload, so it can be cached for long. */
export async function serveLogo(req, res) {
  const [rows] = await req.app.locals.pool.query('SELECT mime, data FROM site_logo WHERE id = 1');
  if (!rows[0]) return res.status(404).json({ error: 'not_found', message: 'No logo' });
  res.set({ 'Content-Type': rows[0].mime, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' });
  res.send(rows[0].data);
}

/** PUT and DELETE /api/admin/settings/logo (mounted after the admin checks). */
export function logoAdminRoutes() {
  const r = Router();
  r.put('/', express.raw({ type: () => true, limit: LOGO_MAX_BYTES }), wrap(async (req, res) => {
    const { pool, now } = req.app.locals;
    const mime = sniffImage(req.body);
    if (!mime || !TYPES.includes(mime)) throw httpError(400, 'invalid', 'Upload a PNG, JPG or WebP image (up to 1 MB).');
    const before = await getSettings(pool);
    await pool.query(
      'INSERT INTO site_logo (id, mime, data, updated_at) VALUES (1, ?, ?, ?) ON DUPLICATE KEY UPDATE mime = VALUES(mime), data = VALUES(data), updated_at = VALUES(updated_at)',
      [mime, req.body, now()]);
    const after = await getSettings(pool);
    await audit(pool, req.user.id, 'change_setting', 'settings', before, after, now());
    res.json(after);
  }));
  r.delete('/', wrap(async (req, res) => {
    const { pool, now } = req.app.locals;
    const before = await getSettings(pool);
    await pool.query('DELETE FROM site_logo WHERE id = 1');
    const after = await getSettings(pool);
    await audit(pool, req.user.id, 'change_setting', 'settings', before, after, now());
    res.json(after);
  }));
  return r;
}
