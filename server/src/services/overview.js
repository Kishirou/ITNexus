import { wrap } from '../errors.js';
import { getSettings } from '../settings/service.js';
import { dayRange } from '../util/time.js';
import { listReports } from '../reports/staff-routes.js';
import { listServices } from './service.js';
import { openIncidentByService, publicIncidents } from '../incidents/service.js';
import { publicMaintenance } from '../maintenance/service.js';
import { publicGuides } from '../guides/service.js';

const pick = ({ id, name, state, since }) => ({ id, name, state, since });

/** GET /api/staff/overview */
export const overviewRoute = () => wrap(async (req, res) => {
  const { pool, now, config } = req.app.locals;
  const at = now(), { start } = dayRange(at, config.appTz);
  const services = await listServices(pool, { now: at, tz: config.appTz });
  const open = await listReports(pool, { status: 'open', q: '', page: 1 }, 6);
  const [events] = await pool.query(`SELECT e.state, e.previous, e.at, s.name FROM service_events e JOIN services s ON s.id = e.service_id
    WHERE e.at >= ? AND (e.state IN ('problem','maintenance') OR (e.state = 'working' AND e.previous IN ('problem','maintenance'))) ORDER BY e.id DESC LIMIT 12`, [start]);
  const [fresh] = await pool.query('SELECT id, title, service_name, created_at FROM reports WHERE created_at >= ? ORDER BY id DESC LIMIT 12', [start]);
  const [solved] = await pool.query("SELECT id, title, service_name, solved_at FROM reports WHERE status = 'solved' AND solved_at >= ? ORDER BY solved_at DESC LIMIT 12", [start]);
  const today = [
    ...events.map(e => ({ kind: e.state, at: e.at, text: e.name })),
    ...fresh.map(r => ({ kind: 'report', at: r.created_at, text: r.title, reportId: r.id })),
    ...solved.map(r => ({ kind: 'solved', at: r.solved_at, text: r.title, reportId: r.id })),
  ].sort((a, b) => b.at - a.at).slice(0, 12).map(x => ({ ...x, at: x.at.toISOString() }));
  const incidents = await openIncidentByService(pool);
  res.json({ services: services.map(s => ({ ...pick(s), openReports: s.openReports, incidentId: incidents.get(s.id) ?? null })), reports: open.items, openReports: open.total, today });
});

/** GET /api/staff/pulse: the little numbers in the sidebar, asked every minute. */
export const pulseRoute = () => wrap(async (req, res) => {
  const { pool, now, config } = req.app.locals;
  const states = (await listServices(pool, { now: now(), tz: config.appTz })).map(s => s.state);
  const [[{ n }]] = await pool.query("SELECT COUNT(*) AS n FROM reports WHERE waiting = 1 AND status <> 'solved'");
  res.json({ waiting: Number(n), problems: states.filter(s => s === 'problem').length, state: states.includes('problem') ? 'problem' : states.length && states.every(s => s === 'unknown') ? 'unknown' : 'working' });
});

/** GET /api/public/status: all a visitor needs, and nothing about hidden services. */
export const publicStatusRoute = () => wrap(async (req, res) => {
  const { pool, now, config, poller } = req.app.locals;
  const [services, s] = [await listServices(pool, { now: now(), tz: config.appTz, onlyPublic: true }), await getSettings(pool)];
  res.set('Cache-Control', 'no-store').json({ services, categories: s.categories, checkedAt: poller.status.lastOkAt,
    incidents: await publicIncidents(pool), maintenance: await publicMaintenance(pool, now()), guides: await publicGuides(pool, { limit: 3 }) });
});
