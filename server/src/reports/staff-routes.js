import { Router } from 'express';
import { z } from 'zod';
import { httpError, parse, wrap } from '../errors.js';
import { tx } from '../db.js';
import { requireRole } from '../auth/middleware.js';
import { audit } from '../admin/audit.js';
import { likeEscape } from '../util/sql.js';
import { localDate } from '../util/time.js';
import { exportReports } from './export.js';
import { readCode, reportById, reportDetail, sendReportFile, setStatus, showCode } from './service.js';

const PAGE = 50;
const filter = z.object({
  status: z.enum(['open', 'solved', 'all']).default('open'),
  q: z.string().trim().max(100).default(''),
  page: z.coerce.number().int().min(1).max(10000).default(1),
});

function where({ status, q }) {
  const w = [], v = [];
  if (status !== 'all') w.push(status === 'open' ? "r.status <> 'solved'" : "r.status = 'solved'");
  if (q) {
    const like = `%${likeEscape(q)}%`;
    w.push('(r.name LIKE ? OR r.service_name LIKE ? OR r.title LIKE ? OR r.code = ? OR EXISTS (SELECT 1 FROM report_messages m WHERE m.report_id = r.id AND m.body LIKE ?))');
    v.push(like, like, like, readCode(q) || '', like);
  }
  return [w.length ? `WHERE ${w.join(' AND ')}` : '', v];
}
const toRow = r => ({ id: r.id, code: showCode(r.code), title: r.title, service: r.service_name, category: { id: r.category_id, en: r.category_en }, name: r.name,
  status: r.status, waiting: Boolean(r.waiting), answered: Boolean(r.answered), createdAt: r.created_at.toISOString(), updatedAt: r.updated_at.toISOString(), solvedAt: r.solved_at?.toISOString() ?? null });
const SELECT = "SELECT r.*, EXISTS (SELECT 1 FROM report_messages m WHERE m.report_id = r.id AND m.kind = 'staff') AS answered FROM reports r";
// People waiting for an answer first, the longest wait on top; then the newest.
const ORDER = "ORDER BY (r.waiting AND r.status <> 'solved') DESC, IF(r.waiting AND r.status <> 'solved', r.updated_at, NULL), r.updated_at DESC, r.id DESC";

export async function listReports(pool, f, limit = PAGE) {
  const [w, v] = where(f);
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM reports r ${w}`, v);
  const [rows] = await pool.query(`${SELECT} ${w} ${ORDER} LIMIT ? OFFSET ?`, [...v, limit, ((f.page || 1) - 1) * PAGE]);
  return { items: rows.map(toRow), total: Number(total), pageSize: PAGE };
}

// Mounted at /api/staff/reports.
export function staffReportRoutes() {
  const r = Router();
  r.get('/', wrap(async (req, res) => res.json(await listReports(req.app.locals.pool, parse(filter, req.query)))));

  r.get('/export', wrap(async (req, res) => {
    const { pool, config, now } = req.app.locals;
    const { items } = await listReports(pool, { ...parse(filter, req.query), page: 1 }, 20000);
    res.set({ 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="laporan-${localDate(now(), config.appTz)}.xlsx"` }).send(await exportReports(items, config.appTz));
  }));

  const send = async (req, res, id) => {
    const { pool, now } = req.app.locals;
    res.json({ report: await reportDetail(pool, await reportById(pool, id), now(), { staff: true }) });
  };
  r.get('/:id', wrap((req, res) => send(req, res, req.params.id)));
  r.get('/:id/files/:file', wrap(async (req, res) => sendReportFile(res, req.app.locals.pool, (await reportById(req.app.locals.pool, req.params.id)).id, req.params.file)));

  r.post('/:id/messages', wrap(async (req, res) => {
    const { pool, now } = req.app.locals;
    const b = parse(z.object({ text: z.string().trim().min(1, 'Write something first').max(4000, 'Use at most 4000 characters'), note: z.boolean().default(false), solve: z.boolean().default(false) }), req.body);
    const at = now();
    await tx(pool, async conn => {
      const [[row]] = await conn.query('SELECT * FROM reports WHERE id = ? FOR UPDATE', [(await reportById(conn, req.params.id)).id]);
      await conn.query('INSERT INTO report_messages (report_id, kind, user_id, author, body, created_at) VALUES (?,?,?,?,?,?)', [row.id, b.note ? 'note' : 'staff', req.user.id, req.user.name, b.text, at]);
      if (b.note) return; // a note answers nobody
      if (b.solve) await setStatus(conn, row, 'solved', at);
      else if (row.status === 'received') await setStatus(conn, row, 'fixing', at);
      await conn.query('UPDATE reports SET waiting = 0, updated_at = ? WHERE id = ?', [at, row.id]);
    });
    await send(req, res, req.params.id);
  }));

  r.patch('/:id', wrap(async (req, res) => {
    const { pool, now } = req.app.locals;
    const { status } = parse(z.object({ status: z.enum(['received', 'fixing', 'solved']) }), req.body);
    await tx(pool, async conn => {
      const [[row]] = await conn.query('SELECT * FROM reports WHERE id = ? FOR UPDATE', [(await reportById(conn, req.params.id)).id]);
      // Reopened: the problem of that incident is solved, so this is something else.
      if (row.status === 'solved' && status !== 'solved') await conn.query("UPDATE reports SET incident_id = NULL WHERE id = ? AND incident_id IN (SELECT id FROM incidents WHERE status = 'solved')", [row.id]);
      await setStatus(conn, row, status, now());
      if (status === 'solved') await conn.query('UPDATE reports SET waiting = 0 WHERE id = ?', [row.id]);
    });
    await send(req, res, req.params.id);
  }));

  r.delete('/:id', requireRole('admin'), wrap(async (req, res) => {
    const { pool, now } = req.app.locals;
    const row = await reportById(pool, req.params.id);
    await pool.query('DELETE FROM reports WHERE id = ?', [row.id]);
    await audit(pool, req.user.id, 'delete_report', `report:${row.id}`, { service: row.service_name, title: row.title }, null, now());
    res.json({ ok: true });
  }));
  return r;
}
