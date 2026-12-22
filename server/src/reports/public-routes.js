import express, { Router } from 'express';
import { z } from 'zod';
import { httpError, parse, wrap } from '../errors.js';
import { tx } from '../db.js';
import { getSettings } from '../settings/service.js';
import { sniffImage } from '../settings/logo.js';
import { dayRange } from '../util/time.js';
import { FILE_MAX_BYTES, MAX_FILES, MAX_PER_DAY, canReopen, newCode, reportByCode, reportDetail, sendReportFile, setStatus, showCode, titleOf } from './service.js';

const body = z.string().trim().min(1, 'Write something first').max(4000, 'Use at most 4000 characters');
const schema = z.object({
  serviceId: z.number().int().positive().nullable(),
  category: z.string().trim().min(1, 'Choose what kind of problem it is').max(60),
  text: body.refine(s => s.length >= 5, 'Tell us a little more'),
  name: z.string().trim().max(60).optional(),
  website: z.string().max(200).optional(), // hidden field: only bots fill it in
});

// Mounted at /api/public/reports. No login: the code is the key.
export function publicReportRoutes() {
  const r = Router();

  r.post('/', wrap(async (req, res) => {
    const { pool, now, config, notifier } = req.app.locals;
    const b = parse(schema, req.body);
    if (b.website) return res.json({ code: showCode(newCode()) });
    const at = now();
    const category = (await getSettings(pool)).categories.find(c => c.id === b.category);
    if (!category) throw httpError(400, 'invalid', 'Please check the highlighted fields', { fields: { category: 'Choose what kind of problem it is' } });
    let service = null;
    if (b.serviceId) {
      [[service]] = await pool.query('SELECT id, name FROM services WHERE id = ? AND is_public = 1', [b.serviceId]);
      if (!service) throw httpError(400, 'invalid', 'Please check the highlighted fields', { fields: { serviceId: 'Choose a service' } });
    }
    const { start, end } = dayRange(at, config.appTz);
    const [[{ n }]] = await pool.query('SELECT COUNT(*) AS n FROM reports WHERE created_at >= ? AND created_at < ?', [start, end]);
    if (Number(n) >= MAX_PER_DAY) throw httpError(429, 'busy', 'Too many reports today. Please try again tomorrow.');
    const row = { code: newCode(), service_id: service?.id ?? null, service_name: service?.name ?? null, category_id: category.id, category_en: category.en || category.id,
      name: b.name || null, title: titleOf(b.text), created_at: at, updated_at: at };
    await tx(pool, async conn => {
      const [ins] = await conn.query('INSERT INTO reports SET ?', [row]);
      row.id = ins.insertId;
      await conn.query("INSERT INTO report_messages (report_id, kind, body, created_at) VALUES (?, 'visitor', ?, ?)", [row.id, b.text, at]);
    });
    res.json({ code: showCode(row.code) });
    void notifier.report(row);
  }));

  r.get('/:code', wrap(async (req, res) => {
    const { pool, now } = req.app.locals;
    res.set('Cache-Control', 'no-store').json({ report: await reportDetail(pool, await reportByCode(pool, req.params.code), now()) });
  }));

  r.get('/:code/files/:id', wrap(async (req, res) => {
    const { pool } = req.app.locals;
    await sendReportFile(res, pool, (await reportByCode(pool, req.params.code)).id, req.params.id);
  }));

  r.post('/:code/files', express.raw({ type: () => true, limit: FILE_MAX_BYTES }), wrap(async (req, res) => {
    const { pool, now } = req.app.locals;
    const report = await reportByCode(pool, req.params.code);
    const mime = sniffImage(req.body);
    if (mime !== 'image/png' && mime !== 'image/jpeg') throw httpError(400, 'bad_type', 'Use a PNG or JPG picture.');
    if (report.status === 'solved') throw httpError(409, 'solved', 'This report is already solved.');
    await tx(pool, async conn => {
      await conn.query('SELECT id FROM reports WHERE id = ? FOR UPDATE', [report.id]); // two uploads at once cannot pass the limit
      const [[{ n }]] = await conn.query('SELECT COUNT(*) AS n FROM report_files WHERE report_id = ?', [report.id]);
      if (Number(n) >= MAX_FILES) throw httpError(409, 'too_many', `At most ${MAX_FILES} pictures.`);
      await conn.query('INSERT INTO report_files (report_id, mime, bytes, data, created_at) VALUES (?,?,?,?,?)', [report.id, mime, req.body.length, req.body, now()]);
    });
    res.json({ report: await reportDetail(pool, report, now()) });
  }));

  // A reply. On a solved report this is "still broken": it opens the report again, for a week.
  r.post('/:code/messages', wrap(async (req, res) => {
    const { pool, now, notifier } = req.app.locals;
    const b = parse(z.object({ text: body }), req.body);
    const at = now();
    const report = await tx(pool, async conn => {
      const found = await reportByCode(conn, req.params.code);
      const [[row]] = await conn.query('SELECT * FROM reports WHERE id = ? FOR UPDATE', [found.id]);
      if (row.status === 'solved') {
        if (!canReopen(row, at)) throw httpError(409, 'closed', 'This report was solved a while ago. Please send a new one.');
        await setStatus(conn, row, 'received', at);
        // Still broken for this person, so it is no longer part of that incident.
        await conn.query('UPDATE reports SET incident_id = NULL WHERE id = ?', [row.id]);
        row.incident_id = null;
      }
      await conn.query("INSERT INTO report_messages (report_id, kind, body, created_at) VALUES (?, 'visitor', ?, ?)", [row.id, b.text, at]);
      await conn.query('UPDATE reports SET waiting = 1, updated_at = ? WHERE id = ?', [at, row.id]);
      return row;
    });
    res.json({ report: await reportDetail(pool, report, at) });
    void notifier.reply(report, b.text);
  }));
  return r;
}
