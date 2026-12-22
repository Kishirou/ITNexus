import crypto from 'node:crypto';
import { httpError } from '../errors.js';
import { toId } from '../util/ids.js';
import { incidentForReport } from '../incidents/service.js';

export const MAX_FILES = 3;
export const FILE_MAX_BYTES = 5 * 1024 * 1024;
export const REOPEN_DAYS = 7;
export const FILE_KEEP_DAYS = 90;
export const MAX_PER_DAY = 200;

// No 0/O, 1/I/L: the code is read aloud and typed by hand.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const newCode = () => Array.from({ length: 8 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join('');
export const showCode = c => `${c.slice(0, 4)}-${c.slice(4)}`;
/** Accepts "k7qm 42xd" and "K7QM-42XD"; null when it cannot be a code. */
export function readCode(raw) {
  const c = String(raw).toUpperCase().replace(/[\s-]/g, '');
  return c.length === 8 && [...c].every(x => ALPHABET.includes(x)) ? c : null;
}

export function titleOf(text) {
  const line = text.replace(/\s+/g, ' ').trim();
  return [...line].length > 80 ? `${[...line].slice(0, 79).join('').trimEnd()}…` : line;
}

export async function reportByCode(conn, raw) {
  const code = readCode(raw);
  const [[r]] = code ? await conn.query('SELECT * FROM reports WHERE code = ?', [code]) : [[]];
  if (!r) throw httpError(404, 'not_found', 'No report with that code');
  return r;
}

export async function reportById(conn, id) {
  const [[r]] = await conn.query('SELECT * FROM reports WHERE id = ?', [toId(id)]);
  if (!r) throw httpError(404, 'not_found', 'Report not found');
  return r;
}

const iso = d => (d ? d.toISOString() : null);
export const canReopen = (r, now) => r.status === 'solved' && now - r.solved_at < REOPEN_DAYS * 86400e3;

/** What both sides see. Private notes only when `staff`. */
export async function reportDetail(conn, r, now, { staff = false } = {}) {
  const [messages] = await conn.query(`SELECT id, kind, author, body, created_at FROM report_messages WHERE report_id = ? ${staff ? '' : "AND kind <> 'note'"} ORDER BY id`, [r.id]);
  const [files] = await conn.query('SELECT id, mime, bytes FROM report_files WHERE report_id = ? ORDER BY id', [r.id]);
  return {
    ...(staff ? { id: r.id, waiting: Boolean(r.waiting) } : {}),
    code: showCode(r.code), service: r.service_name, category: { id: r.category_id, en: r.category_en }, name: r.name, title: r.title, status: r.status,
    createdAt: iso(r.created_at), fixingAt: iso(r.fixing_at), solvedAt: iso(r.solved_at), canReopen: canReopen(r, now),
    messages: messages.map(m => ({ id: m.id, kind: m.kind, author: m.kind === 'visitor' ? r.name : m.author, body: m.body, at: iso(m.created_at) })),
    files: files.map(f => ({ id: f.id, mime: f.mime, bytes: f.bytes })),
    incident: r.incident_id ? await incidentForReport(conn, r.incident_id) : null,
  };
}

export async function sendReportFile(res, conn, reportId, fileId) {
  const [[f]] = await conn.query('SELECT mime, data FROM report_files WHERE id = ? AND report_id = ?', [toId(fileId), reportId]);
  if (!f) throw httpError(404, 'not_found', 'File not found');
  res.set({ 'Content-Type': f.mime, 'Content-Disposition': 'inline', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store' }).send(f.data);
}

/** Changes the status, with the times that belong to it. */
export async function setStatus(conn, r, status, now) {
  if (status === r.status) return;
  const fixing = status === 'fixing' ? now : status === 'received' ? null : r.fixing_at;
  await conn.query('UPDATE reports SET status = ?, fixing_at = ?, solved_at = ?, updated_at = ? WHERE id = ?', [status, fixing, status === 'solved' ? now : null, now, r.id]);
  Object.assign(r, { status, fixing_at: fixing, solved_at: status === 'solved' ? now : null });
}

export async function cleanUpFiles(pool, now) {
  const [r] = await pool.query("DELETE f FROM report_files f JOIN reports r ON r.id = f.report_id WHERE r.status = 'solved' AND r.solved_at < ?", [new Date(now.getTime() - FILE_KEEP_DAYS * 86400e3)]);
  return r.affectedRows;
}
