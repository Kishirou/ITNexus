import { Router } from 'express';
import { z } from 'zod';
import { httpError, parse, wrap } from '../errors.js';
import { tx } from '../db.js';
import { requireRole } from '../auth/middleware.js';
import { audit } from '../admin/audit.js';
import { visitorBody, visitorHash } from '../util/visitor.js';
import { staffMaintenance } from '../maintenance/service.js';
import { addServices, addUpdate, getIncident, getPublicIncident, incidentDetail, listIncidents, publicDetail, changeReports, deleteIncident, solveReports } from './service.js';

const closed = () => httpError(409, 'closed', 'This incident is already solved.');

// Mounted at /api/public/incidents.
export function publicIncidentRoutes() {
  const r = Router();
  r.get('/:id', wrap(async (req, res) => {
    const { pool } = req.app.locals;
    res.set('Cache-Control', 'no-store').json({ incident: await publicDetail(pool, await getPublicIncident(pool, req.params.id)) });
  }));

  r.post('/:id/affected', wrap(async (req, res) => {
    const { pool, now } = req.app.locals;
    const { visitor } = parse(visitorBody, req.body);
    const i = await getPublicIncident(pool, req.params.id);
    if (i.status === 'solved') throw closed();
    await pool.query('INSERT IGNORE INTO incident_affected (incident_id, visitor, created_at) VALUES (?,?,?)', [i.id, visitorHash(visitor), now()]);
    const [[{ n }]] = await pool.query('SELECT COUNT(*) AS n FROM incident_affected WHERE incident_id = ?', [i.id]);
    res.json({ affected: Number(n) });
  }));
  return r;
}

const id = z.number().int().positive();
const text = z.string().trim().min(1, 'Write something first').max(4000, 'Use at most 4000 characters');
const reportIds = z.array(id).max(1000);
const fields = {
  title: z.string().trim().min(1, 'Enter a title').max(90, 'Use at most 90 characters'),
  serviceIds: z.array(id).min(1, 'Choose at least one service').max(500).transform(ids => [...new Set(ids)]),
  isPublic: z.boolean(),
};
// Before the incident is locked, in the same order as deleting a service does.
async function checkServices(conn, ids) {
  const [found] = await conn.query('SELECT id FROM services WHERE id IN (?) ORDER BY id FOR SHARE', [ids]);
  if (found.length !== ids.length) throw httpError(400, 'invalid', 'Please check the highlighted fields', { fields: { serviceIds: 'Choose a service' } });
}

// Mounted at /api/staff/incidents.
export function staffIncidentRoutes() {
  const r = Router();
  const send = async (req, res, incidentId) => res.json({ incident: await incidentDetail(req.app.locals.pool, incidentId) });

  r.get('/', wrap(async (req, res) => {
    const { pool, now } = req.app.locals;
    res.json({ ...await listIncidents(pool), maintenance: await staffMaintenance(pool, now()) });
  }));
  r.get('/:id', wrap((req, res) => send(req, res, req.params.id)));

  r.post('/', wrap(async (req, res) => {
    const { pool, now } = req.app.locals;
    const b = parse(z.object({ ...fields, status: z.enum(['looking', 'fixing']), text, reportIds }), req.body);
    const at = now();
    const made = await tx(pool, async conn => {
      await checkServices(conn, b.serviceIds);
      const [ins] = await conn.query('INSERT INTO incidents SET ?', [{ title: b.title, status: b.status, is_public: b.isPublic ? 1 : 0, created_by: req.user.id, started_at: at, updated_at: at }]);
      await addServices(conn, ins.insertId, b.serviceIds);
      await addUpdate(conn, ins.insertId, req.user, b, at);
      await changeReports(conn, ins.insertId, { add: b.reportIds }, at);
      await audit(conn, req.user.id, 'incident_add', `incident:${ins.insertId}`, null, b, at);
      return ins.insertId;
    });
    await send(req, res, made);
  }));

  r.patch('/:id', wrap(async (req, res) => {
    const { pool, now } = req.app.locals;
    const b = parse(z.object(fields).partial(), req.body);
    await tx(pool, async conn => {
      if (b.serviceIds) await checkServices(conn, b.serviceIds);
      const i = await getIncident(conn, req.params.id, { lock: true });
      const before = (await conn.query('SELECT service_id FROM incident_services WHERE incident_id = ?', [i.id]))[0].map(x => x.service_id);
      if (b.serviceIds && (b.serviceIds.length !== before.length || !b.serviceIds.every(x => before.includes(x)))) {
        if (i.status === 'solved') throw closed();
        await conn.query('DELETE FROM incident_services WHERE incident_id = ?', [i.id]);
        await addServices(conn, i.id, b.serviceIds);
      }
      // updated_at stays: visitors read it as the time of the last update.
      await conn.query('UPDATE incidents SET title = ?, is_public = ? WHERE id = ?', [b.title ?? i.title, b.isPublic === undefined ? i.is_public : b.isPublic ? 1 : 0, i.id]);
      await audit(conn, req.user.id, 'incident_edit', `incident:${i.id}`, { title: i.title, serviceIds: before, isPublic: Boolean(i.is_public) }, b, now());
    });
    await send(req, res, req.params.id);
  }));

  /** A change to an incident that is still open. The lock makes a second person who closes it wait, and then see it is closed. */
  const change = (req, fn) => tx(req.app.locals.pool, async conn => {
    const i = await getIncident(conn, req.params.id, { lock: true });
    if (i.status === 'solved') throw closed();
    await fn(conn, i, req.app.locals.now());
  });

  r.post('/:id/updates', wrap(async (req, res) => {
    const b = parse(z.object({ text, status: z.enum(['looking', 'fixing', 'solved']) }), req.body);
    await change(req, async (conn, i, at) => {
      await addUpdate(conn, i.id, req.user, b, at);
      await conn.query('UPDATE incidents SET status = ?, updated_at = ?, solved_at = ? WHERE id = ?', [b.status, at, b.status === 'solved' ? at : null, i.id]);
      if (b.status === 'solved') await solveReports(conn, i.id, at);
      await audit(conn, req.user.id, 'incident_update', `incident:${i.id}`, { status: i.status }, b, at);
    });
    await send(req, res, req.params.id);
  }));

  r.put('/:id/reports', wrap(async (req, res) => {
    const b = parse(z.object({ add: reportIds, remove: reportIds }), req.body);
    await change(req, async (conn, i, at) => {
      await changeReports(conn, i.id, b, at);
      await audit(conn, req.user.id, 'incident_reports', `incident:${i.id}`, null, b, at);
    });
    await send(req, res, req.params.id);
  }));

  r.delete('/:id', requireRole('admin'), wrap(async (req, res) => {
    const { pool, now } = req.app.locals;
    await tx(pool, async conn => {
      const i = await getIncident(conn, req.params.id, { lock: true });
      await deleteIncident(conn, i.id, now());
      await audit(conn, req.user.id, 'incident_delete', `incident:${i.id}`, { title: i.title }, null, now());
    });
    res.json({ ok: true });
  }));
  return r;
}
