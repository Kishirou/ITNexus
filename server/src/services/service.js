import { httpError } from '../errors.js';
import { toId } from '../util/ids.js';
import { localDate } from '../util/time.js';

export const HISTORY_DAYS = 30;
const UNKNOWN_AFTER = 5 * 60e3;

// Planned maintenance is read with every service, so what is shown changes at the exact minute and not at the next check.
const IN_MAINTENANCE = `EXISTS (SELECT 1 FROM maintenance_services ms JOIN maintenance m ON m.id = ms.maintenance_id
  WHERE ms.service_id = s.id AND m.starts_at <= ? AND m.ends_at > ?) AS in_maintenance,
  (SELECT MAX(m.ends_at) FROM maintenance_services ms JOIN maintenance m ON m.id = ms.maintenance_id WHERE ms.service_id = s.id AND m.ends_at <= ?) AS maintenance_ended`;

/** Services as effectiveState() needs them, in order: all, or only these ids. */
export async function loadServices(conn, now, ids) {
  if (ids && !ids.length) return [];
  const [rows] = await conn.query(`SELECT s.*, ${IN_MAINTENANCE} FROM services s ${ids ? 'WHERE s.id IN (?)' : ''} ORDER BY s.sort, s.id`, [now, now, now, ids]);
  return rows;
}

/** Is a problem that Kuma saw at this moment only left over from maintenance? */
export const leftOver = (s, seen) => [s.trust_from, s.maintenance_ended].some(t => t && seen <= t);

/** What to show now: set by hand first, then planned maintenance, then Kuma's last answer, then "unknown" once that is too old. */
export function effectiveState(s, now) {
  // Without a monitor "working" is only the resting state, so planned maintenance still shows.
  const resting = !s.monitor_id && s.manual_state === 'working';
  if (s.manual_state && !(resting && s.in_maintenance)) return s.manual_state;
  if (s.in_maintenance) return 'maintenance';
  if (!s.auto_state || !s.auto_checked_at || now - s.auto_checked_at > UNKNOWN_AFTER) return 'unknown';
  if (s.auto_state === 'problem' && leftOver(s, s.auto_checked_at)) return 'unknown'; // until Kuma has checked again
  return s.auto_state;
}

/** Stores the state shown and since when; keeps a line for the activity list. Returns the new state. */
export async function refreshState(conn, s, now) {
  const state = effectiveState(s, now);
  if (state !== s.state || !s.state_since) {
    await conn.query('UPDATE services SET state = ?, state_since = ? WHERE id = ?', [state, now, s.id]);
    if (state !== s.state) await conn.query('INSERT INTO service_events (service_id, state, previous, at) VALUES (?,?,?,?)', [s.id, state, s.state, now]);
  }
  return state;
}

export async function getService(conn, id, now) {
  const [s] = await loadServices(conn, now, [toId(id)]);
  if (!s) throw httpError(404, 'not_found', 'Service not found');
  return s;
}

const dayBefore = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) - n * 86400e3).toISOString().slice(0, 10);

/** Every service in order, with its state now and the last 30 days (oldest first). */
export async function listServices(pool, { now, tz, onlyPublic = false }) {
  const [rows] = await pool.query(`SELECT s.*, ${IN_MAINTENANCE}, (SELECT COUNT(*) FROM reports r WHERE r.service_id = s.id AND r.status <> 'solved') AS open_reports
    FROM services s ${onlyPublic ? 'WHERE s.is_public = 1' : ''} ORDER BY s.sort, s.id`, [now, now, now]);
  const today = localDate(now, tz);
  const from = dayBefore(today, HISTORY_DAYS - 1);
  const [days] = await pool.query("SELECT service_id, DATE_FORMAT(day, '%Y-%m-%d') AS day, ok_checks, bad_checks, maint_checks FROM service_days WHERE day >= ?", [from]);
  const byKey = new Map(days.map(d => [`${d.service_id}/${d.day}`, d]));
  const keys = Array.from({ length: HISTORY_DAYS }, (_, i) => dayBefore(today, HISTORY_DAYS - 1 - i));
  return rows.map(s => {
    const mine = keys.map(k => byKey.get(`${s.id}/${k}`));
    const ok = mine.reduce((n, d) => n + (d?.ok_checks || 0), 0), bad = mine.reduce((n, d) => n + (d?.bad_checks || 0), 0);
    const state = effectiveState(s, now);
    return {
      id: s.id, name: s.name, description: s.description, state,
      since: state === s.state && s.state_since ? s.state_since.toISOString() : null,
      days: keys.map((day, i) => ({ day, state: dayState(mine[i]) })),
      // Never round a bad month up to 100.
      uptime: ok + bad ? Math.floor((ok / (ok + bad)) * 1000) / 10 : null,
      ...(onlyPublic ? {} : { isPublic: Boolean(s.is_public), monitorId: s.monitor_id, manualState: s.manual_state, openReports: Number(s.open_reports) }),
    };
  });
}
const dayState = d => (!d ? 'none' : d.bad_checks ? 'problem' : d.ok_checks ? 'working' : d.maint_checks ? 'maintenance' : 'none');
