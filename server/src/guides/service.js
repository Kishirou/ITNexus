import { httpError } from '../errors.js';
import { toId } from '../util/ids.js';

export const MAX_PICTURES = 10;
// A new picture is uploaded before the guide is saved, so replacing one needs some room.
export const MAX_UPLOADS = MAX_PICTURES + 5;
export const MAX_STEPS = 20;
export const PICTURE_MAX_BYTES = 5 * 1024 * 1024;

const SELECT = `SELECT g.*, s.name AS service_name, (SELECT COUNT(*) FROM guide_helped h WHERE h.guide_id = g.id) AS helped
  FROM guides g LEFT JOIN services s ON s.id = g.service_id`;
// A guide about a hidden service would give that service away.
const VISIBLE = 'g.is_public = 1 AND (g.service_id IS NULL OR s.is_public = 1)';

const label = (id, en) => ({ id, en: en || '' });
const toRow = (g, staff) => ({
  id: g.id, title: label(g.title_id, g.title_en), serviceId: g.service_id, service: g.service_name, category: g.category, helped: Number(g.helped), updatedAt: g.updated_at.toISOString(),
  ...(staff ? { isPublic: Boolean(g.is_public) } : {}),
});

/** Public guides: GuideRow[] (most helpful first). */
export async function publicGuides(pool, { limit = 1000 } = {}) {
  const [rows] = await pool.query(`${SELECT} WHERE ${VISIBLE} ORDER BY helped DESC, g.created_at DESC, g.id DESC LIMIT ?`, [limit]);
  return rows.map(g => toRow(g));
}

/** All guides, drafts too: StaffGuideRow[] (last changed first). */
export async function staffGuides(pool) {
  const [rows] = await pool.query(`${SELECT} ORDER BY g.updated_at DESC, g.id DESC`);
  return rows.map(g => toRow(g, true));
}

/** One guide with its steps. Visitors get 404 for what they may not see. */
export async function guideDetail(conn, id, { staff = false } = {}) {
  const [[g]] = await conn.query(`${SELECT} WHERE g.id = ? ${staff ? '' : `AND ${VISIBLE}`}`, [toId(id)]);
  if (!g) throw httpError(404, 'not_found', 'Guide not found');
  const [steps] = await conn.query('SELECT text_id, text_en, picture_id FROM guide_steps WHERE guide_id = ? ORDER BY pos', [g.id]);
  return { ...toRow(g, staff), steps: steps.map(x => ({ text: label(x.text_id, x.text_en), pictureId: x.picture_id })) };
}

/** Sends a picture. Visitors only get those in a saved step of a guide they may see. */
export async function sendGuidePicture(res, conn, guideId, pictureId, { staff = false } = {}) {
  const guide = await guideDetail(conn, guideId, { staff });
  const id = toId(pictureId);
  const [[p]] = staff || guide.steps.some(x => x.pictureId === id) ? await conn.query('SELECT mime, data FROM guide_pictures WHERE id = ? AND guide_id = ?', [id, guide.id]) : [[]];
  if (!p) throw httpError(404, 'not_found', 'Picture not found');
  // "private": only the visitor's own browser keeps it, not a proxy, so a guide that is hidden again is gone for everyone else.
  res.set({ 'Content-Type': p.mime, 'Content-Disposition': 'inline', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': staff ? 'private, no-store' : 'private, max-age=86400' }).send(p.data);
}
