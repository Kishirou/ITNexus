import { httpError } from '../errors.js';
import { toId } from '../util/ids.js';
import { setStatus } from '../reports/service.js';

export const MAX_CANDIDATES = 50;
export const LAST_SOLVED = 20;
const NEWEST = 'ORDER BY started_at DESC, id DESC';
const iso = d => (d ? d.toISOString() : null);

/** Rows of a table that belong to these incidents, by incident id. */
async function byIncident(conn, incidents, sql) {
  const map = new Map(incidents.map(i => [i.id, []]));
  if (!incidents.length) return map;
  const [rows] = await conn.query(sql, [incidents.map(i => i.id)]);
  for (const r of rows) map.get(r.incident_id).push(r);
  return map;
}
const servicesOf = (conn, incidents, onlyPublic) => byIncident(conn, incidents, `SELECT x.incident_id, s.id, s.name FROM incident_services x JOIN services s ON s.id = x.service_id
  WHERE x.incident_id IN (?) ${onlyPublic ? 'AND s.is_public = 1' : ''} ORDER BY s.sort, s.id`);
const affectedOf = (conn, incidents) => byIncident(conn, incidents, 'SELECT incident_id, COUNT(*) AS n FROM incident_affected WHERE incident_id IN (?) GROUP BY incident_id');
const updatesOf = (conn, incidents) => byIncident(conn, incidents, 'SELECT * FROM incident_updates WHERE incident_id IN (?) ORDER BY id DESC');

const count = rows => Number(rows[0]?.n ?? 0);
const base = i => ({ id: i.id, title: i.title, status: i.status, startedAt: iso(i.started_at), updatedAt: iso(i.updated_at), solvedAt: iso(i.solved_at) });
const toUpdate = u => ({ id: u.id, status: u.status, body: u.body, at: iso(u.created_at) });

/** PublicIncident[]: names only public services, and nobody from the staff. */
async function publicView(conn, incidents) {
  const services = await servicesOf(conn, incidents, true), affected = await affectedOf(conn, incidents), updates = await updatesOf(conn, incidents);
  return incidents.map(i => ({ ...base(i), services: services.get(i.id).map(s => s.name), serviceIds: services.get(i.id).map(s => s.id), affected: count(affected.get(i.id)), updates: updates.get(i.id).map(toUpdate) }));
}

/** IncidentRow[] for staff. */
async function staffView(conn, incidents) {
  const services = await servicesOf(conn, incidents, false), affected = await affectedOf(conn, incidents);
  const reports = await byIncident(conn, incidents, 'SELECT incident_id, COUNT(*) AS n FROM reports WHERE incident_id IN (?) GROUP BY incident_id');
  return incidents.map(i => ({ ...base(i), services: services.get(i.id).map(s => s.name), serviceIds: services.get(i.id).map(s => s.id), isPublic: Boolean(i.is_public),
    affected: count(affected.get(i.id)), reports: count(reports.get(i.id)) }));
}

/** Open incidents for the status page: PublicIncident[] (newest first). */
export async function publicIncidents(pool) {
  const [rows] = await pool.query(`SELECT * FROM incidents WHERE status <> 'solved' AND is_public = 1 ${NEWEST}`);
  return publicView(pool, rows);
}

/** The incident a report belongs to, as PublicIncident, or null. Also when it is not public: staff connected this reporter to it. */
export async function incidentForReport(conn, incidentId) {
  const [rows] = await conn.query('SELECT * FROM incidents WHERE id = ?', [incidentId]);
  return (await publicView(conn, rows))[0] ?? null;
}

/** Map of service id → id of the open incident about it (the newest one). */
export async function openIncidentByService(pool) {
  const [rows] = await pool.query("SELECT x.service_id, i.id FROM incidents i JOIN incident_services x ON x.incident_id = i.id WHERE i.status <> 'solved' ORDER BY i.started_at, i.id");
  return new Map(rows.map(r => [r.service_id, r.id]));
}

export async function getIncident(conn, id, { lock = false } = {}) {
  const [[i]] = await conn.query(`SELECT * FROM incidents WHERE id = ? ${lock ? 'FOR UPDATE' : ''}`, [toId(id)]);
  if (!i) throw httpError(404, 'not_found', 'Incident not found');
  return i;
}

export async function getPublicIncident(conn, id) {
  const i = await getIncident(conn, id);
  if (!i.is_public) throw httpError(404, 'not_found', 'Incident not found');
  return i;
}
export const publicDetail = async (conn, i) => (await publicView(conn, [i]))[0];

export async function listIncidents(pool) {
  const [open] = await pool.query(`SELECT * FROM incidents WHERE status <> 'solved' ${NEWEST}`);
  const [solved] = await pool.query("SELECT * FROM incidents WHERE status = 'solved' ORDER BY solved_at DESC, id DESC LIMIT ?", [LAST_SOLVED]);
  return { open: await staffView(pool, open), solved: await staffView(pool, solved) };
}

/** IncidentDetail, with the reports that can be connected to it. */
export async function incidentDetail(conn, id) {
  const i = await getIncident(conn, id);
  const [row] = await staffView(conn, [i]);
  const updates = (await updatesOf(conn, [i])).get(i.id).map(u => ({ ...toUpdate(u), author: u.author }));
  // An attached report is never left out, however many there are.
  const [reports] = await conn.query(`SELECT r.id, r.title, r.name, r.service_name, r.created_at, r.status = 'solved' AS solved, r.incident_id <=> ? AS attached,
      EXISTS (SELECT 1 FROM incident_services x WHERE x.incident_id = ? AND x.service_id = r.service_id) AS related
    FROM reports r LEFT JOIN incidents other ON other.id = r.incident_id
    WHERE r.incident_id = ? OR (r.status <> 'solved' AND (other.id IS NULL OR other.status = 'solved'))
    ORDER BY attached DESC, related DESC, r.created_at DESC, r.id DESC LIMIT ?`, [i.id, i.id, i.id, Math.max(MAX_CANDIDATES, row.reports)]);
  return { ...row, updates, candidates: reports.map(r => ({ id: r.id, title: r.title, name: r.name, service: r.service_name, createdAt: iso(r.created_at), attached: Boolean(r.attached), solved: Boolean(r.solved), related: Boolean(r.related) })) };
}

export async function addUpdate(conn, incidentId, user, { status, text }, now) {
  await conn.query('INSERT INTO incident_updates (incident_id, status, body, user_id, author, created_at) VALUES (?,?,?,?,?,?)', [incidentId, status, text, user.id, user.name, now]);
}

export async function addServices(conn, incidentId, serviceIds) {
  await conn.query('INSERT INTO incident_services (incident_id, service_id) VALUES ?', [serviceIds.map(id => [incidentId, id])]);
}

const attachedIds = async (conn, incidentId) => (await conn.query('SELECT id FROM reports WHERE incident_id = ?', [incidentId]))[0].map(r => r.id);
// Always by id and in the same order, so this never deadlocks with a visitor who replies at that moment.
const lockReports = async (conn, ids) => (ids.length ? (await conn.query('SELECT * FROM reports WHERE id IN (?) ORDER BY id FOR UPDATE', [ids]))[0] : []);

/** Takes a report off its incident and puts back what connecting it changed, unless somebody answered meanwhile. */
async function detach(conn, r, now) {
  const [[last]] = await conn.query("SELECT kind FROM report_messages WHERE report_id = ? AND kind <> 'note' ORDER BY id DESC LIMIT 1", [r.id]);
  const unanswered = r.status !== 'solved' && last?.kind === 'visitor';
  if (unanswered && r.incident_moved && r.status === 'fixing') await setStatus(conn, r, 'received', now);
  await conn.query('UPDATE reports SET incident_id = NULL, incident_moved = 0, waiting = ? WHERE id = ?', [unanswered ? 1 : r.waiting, r.id]);
}

/** Connects and disconnects reports. Those that cannot be connected are skipped. The incident must be locked. */
export async function changeReports(conn, incidentId, { add = [], remove = [] }, now) {
  const wanted = new Set(add), unwanted = new Set(remove);
  const rows = await lockReports(conn, [...new Set([...wanted, ...unwanted])]);
  const linked = rows.map(r => r.incident_id).filter(Boolean);
  // Asks for solved ones, not open ones: an incident made a moment ago may not be visible here yet, and then its reports are left alone.
  const [over] = linked.length ? await conn.query("SELECT id FROM incidents WHERE id IN (?) AND status = 'solved'", [linked]) : [[]];
  const free = new Set([null, ...over.map(i => i.id)]);
  for (const r of rows) {
    if (r.incident_id === incidentId) {
      if (unwanted.has(r.id)) await detach(conn, r, now);
    } else if (wanted.has(r.id) && r.status !== 'solved' && free.has(r.incident_id)) {
      const moved = r.status === 'received';
      if (moved) await setStatus(conn, r, 'fixing', now);
      await conn.query('UPDATE reports SET incident_id = ?, incident_moved = ?, waiting = 0, updated_at = ? WHERE id = ?', [incidentId, moved ? 1 : 0, now, r.id]);
    }
  }
}

/** Deletes the incident; its reports stay. The incident must be locked. */
export async function deleteIncident(conn, incidentId, now) {
  for (const r of await lockReports(conn, await attachedIds(conn, incidentId))) if (r.incident_id === incidentId) await detach(conn, r, now);
  await conn.query('DELETE FROM incidents WHERE id = ?', [incidentId]);
}

/** Solves every report of the incident that is still open. The incident must be locked. */
export async function solveReports(conn, incidentId, now) {
  for (const r of await lockReports(conn, await attachedIds(conn, incidentId))) {
    if (r.incident_id !== incidentId || r.status === 'solved') continue;
    await setStatus(conn, r, 'solved', now);
    await conn.query('UPDATE reports SET waiting = 0 WHERE id = ?', [r.id]);
  }
}
