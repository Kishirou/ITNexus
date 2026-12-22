import express, { Router } from 'express';
import { z } from 'zod';
import { httpError, parse, wrap } from '../errors.js';
import { tx } from '../db.js';
import { audit } from '../admin/audit.js';
import { getSettings } from '../settings/service.js';
import { sniffImage } from '../settings/logo.js';
import { toId } from '../util/ids.js';
import { visitorBody, visitorHash } from '../util/visitor.js';
import { MAX_PICTURES, MAX_UPLOADS, MAX_STEPS, PICTURE_MAX_BYTES, guideDetail, publicGuides, sendGuidePicture, staffGuides } from './service.js';

// Mounted at /api/public/guides.
export function publicGuideRoutes() {
  const r = Router();
  r.get('/', wrap(async (req, res) => res.set('Cache-Control', 'no-store').json({ items: await publicGuides(req.app.locals.pool) })));
  r.get('/:id', wrap(async (req, res) => res.set('Cache-Control', 'no-store').json({ guide: await guideDetail(req.app.locals.pool, req.params.id) })));
  r.get('/:id/pictures/:pid', wrap((req, res) => sendGuidePicture(res, req.app.locals.pool, req.params.id, req.params.pid)));
  r.post('/:id/helped', wrap(async (req, res) => {
    const { pool, now } = req.app.locals;
    const { visitor } = parse(visitorBody, req.body);
    const { id } = await guideDetail(pool, req.params.id);
    await pool.query('INSERT IGNORE INTO guide_helped (guide_id, visitor, created_at) VALUES (?,?,?)', [id, visitorHash(visitor), now()]);
    res.json({ helped: (await guideDetail(pool, id)).helped });
  }));
  return r;
}

const text = max => z.object({
  id: z.string().trim().min(1, 'Write the Indonesian text').max(max, `Use at most ${max} characters`),
  en: z.string().trim().max(max, `Use at most ${max} characters`).default(''),
});
const schema = z.object({
  title: text(90),
  serviceId: z.number().int().positive().nullable(),
  category: z.string().max(60).nullable(),
  isPublic: z.boolean(),
  // The updatedAt of the guide that was edited. Left out: replace it whatever it is.
  seen: z.iso.datetime().optional(),
  steps: z.array(z.object({ text: text(1000), pictureId: z.number().int().positive().nullable().default(null) })).max(MAX_STEPS, `At most ${MAX_STEPS} steps`),
}).refine(b => !b.isPublic || b.steps.length, { path: ['steps'], message: 'Add at least one step first' });
const invalid = fields => httpError(400, 'invalid', 'Please check the highlighted fields', { fields });

/** Locks the guide until the change is done, so two people cannot mix their steps or pass the picture limit. */
async function lock(conn, id) {
  const [[g]] = await conn.query('SELECT * FROM guides WHERE id = ? FOR UPDATE', [toId(id)]);
  if (!g) throw httpError(404, 'not_found', 'Guide not found');
  return g;
}

/** Writes a new guide, or replaces one with all its steps. Returns its id. */
async function saveGuide(req, id) {
  const { pool, now } = req.app.locals;
  const b = parse(schema, req.body), at = now();
  const { categories } = await getSettings(pool);
  return tx(pool, async conn => {
    // The service before the guide, in the same order as deleting a service does.
    if (b.serviceId) {
      const [[s]] = await conn.query('SELECT id FROM services WHERE id = ? FOR SHARE', [b.serviceId]);
      if (!s) throw invalid({ serviceId: 'Choose a service' });
    }
    const before = id === undefined ? null : await lock(conn, id);
    if (before && b.seen && b.seen !== before.updated_at.toISOString()) throw httpError(409, 'changed', 'Someone else changed this guide meanwhile.', { reason: before.updated_at.toISOString() });
    if (new Set(b.steps.map(s => s.pictureId).filter(Boolean)).size > MAX_PICTURES) throw httpError(409, 'too_many', `At most ${MAX_PICTURES} pictures.`);
    if (b.category !== null && b.category !== before?.category && !categories.some(c => c.id === b.category)) throw invalid({ category: 'Choose what kind of problem it is' });
    const row = { title_id: b.title.id, title_en: b.title.en || null, service_id: b.serviceId, category: b.category, is_public: b.isPublic ? 1 : 0, updated_at: at };
    const guideId = before?.id ?? (await conn.query('INSERT INTO guides SET ?', [{ ...row, created_by: req.user.id, created_at: at }]))[0].insertId;
    if (before) await conn.query('UPDATE guides SET ? WHERE id = ?', [row, guideId]);

    const [mine] = await conn.query('SELECT id FROM guide_pictures WHERE guide_id = ?', [guideId]);
    const wrong = b.steps.findIndex(s => s.pictureId && !mine.some(p => p.id === s.pictureId));
    if (wrong >= 0) throw invalid({ [`steps.${wrong}.pictureId`]: 'Upload this picture again' });
    await conn.query('DELETE FROM guide_steps WHERE guide_id = ?', [guideId]);
    if (b.steps.length) await conn.query('INSERT INTO guide_steps (guide_id, pos, text_id, text_en, picture_id) VALUES ?', [b.steps.map((s, i) => [guideId, i + 1, s.text.id, s.text.en || null, s.pictureId])]);
    const unused = mine.map(p => p.id).filter(p => !b.steps.some(s => s.pictureId === p));
    if (unused.length) await conn.query('DELETE FROM guide_pictures WHERE id IN (?)', [unused]);

    const short = g => ({ title: g.title_id, serviceId: g.service_id, isPublic: Boolean(g.is_public) });
    await audit(conn, req.user.id, before ? 'guide_edit' : 'guide_add', `guide:${guideId}`, before && short(before), { ...short(row), steps: b.steps.length }, at);
    return guideId;
  });
}

// Mounted at /api/staff/guides.
export function staffGuideRoutes() {
  const r = Router();
  const send = async (req, res, id) => res.json({ guide: await guideDetail(req.app.locals.pool, id, { staff: true }) });
  r.get('/', wrap(async (req, res) => res.json({ items: await staffGuides(req.app.locals.pool) })));
  r.get('/:id', wrap((req, res) => send(req, res, req.params.id)));
  r.get('/:id/pictures/:pid', wrap((req, res) => sendGuidePicture(res, req.app.locals.pool, req.params.id, req.params.pid, { staff: true })));
  r.post('/', wrap(async (req, res) => send(req, res, await saveGuide(req))));
  r.put('/:id', wrap(async (req, res) => send(req, res, await saveGuide(req, req.params.id))));

  r.delete('/:id', wrap(async (req, res) => {
    const { pool, now } = req.app.locals;
    await tx(pool, async conn => {
      const g = await lock(conn, req.params.id);
      await conn.query('DELETE FROM guides WHERE id = ?', [g.id]);
      await audit(conn, req.user.id, 'guide_delete', `guide:${g.id}`, { title: g.title_id }, null, now());
    });
    res.json({ ok: true });
  }));

  r.post('/:id/pictures', express.raw({ type: () => true, limit: PICTURE_MAX_BYTES }), wrap(async (req, res) => {
    const { pool, now } = req.app.locals;
    const mime = sniffImage(req.body);
    if (mime !== 'image/png' && mime !== 'image/jpeg') throw httpError(400, 'bad_type', 'Use a PNG or JPG picture.');
    const pictureId = await tx(pool, async conn => {
      const g = await lock(conn, req.params.id);
      const [[{ n }]] = await conn.query('SELECT COUNT(*) AS n FROM guide_pictures WHERE guide_id = ?', [g.id]);
      if (Number(n) >= MAX_UPLOADS) throw httpError(409, 'too_many', `At most ${MAX_PICTURES} pictures.`);
      return (await conn.query('INSERT INTO guide_pictures (guide_id, mime, bytes, data, created_at) VALUES (?,?,?,?,?)', [g.id, mime, req.body.length, req.body, now()]))[0].insertId;
    });
    res.json({ pictureId });
  }));
  return r;
}
