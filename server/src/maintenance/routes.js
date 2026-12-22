import { Router } from 'express';
import { z } from 'zod';
import { httpError, parse, wrap } from '../errors.js';
import { tx } from '../db.js';
import { audit } from '../admin/audit.js';
import { settle } from '../services/routes.js';
import { toId } from '../util/ids.js';
import { maintenanceById } from './service.js';

const MAX_DAYS = 14;
const time = z.iso.datetime({ offset: true, error: 'Choose a date and time' }).transform(v => new Date(v));
const schema = z.object({
  title: z.string().trim().min(1, 'Enter a title').max(90, 'Use at most 90 characters'),
  body: z.string().trim().max(1000, 'Use at most 1000 characters').nullable(),
  serviceIds: z.array(z.number().int().positive()).min(1, 'Choose at least one service').max(500).transform(ids => [...new Set(ids)]),
  startsAt: time, endsAt: time, isPublic: z.boolean(),
  // The updatedAt of the one that was edited. Left out: replace it whatever it is.
  seen: z.iso.datetime().optional(),
});

function read(req) {
  const b = parse(schema, req.body);
  const wrong = b.endsAt <= b.startsAt ? 'The end must be after the start'
    : b.endsAt <= req.app.locals.now() ? 'The end must be in the future'
    : b.endsAt - b.startsAt > MAX_DAYS * 86400e3 ? `At most ${MAX_DAYS} days` : null;
  if (wrong) throw httpError(400, 'invalid', 'Please check the highlighted fields', { fields: { endsAt: wrong } });
  return b;
}
const columns = b => ({ title: b.title, body: b.body || null, is_public: b.isPublic ? 1 : 0, starts_at: b.startsAt, ends_at: b.endsAt });

async function setServices(conn, id, ids) {
  const [found] = await conn.query('SELECT id FROM services WHERE id IN (?) FOR SHARE', [ids]);
  if (found.length !== ids.length) throw httpError(400, 'invalid', 'Please check the highlighted fields', { fields: { serviceIds: 'A service no longer exists. Choose again.' } });
  await conn.query('DELETE FROM maintenance_services WHERE maintenance_id = ?', [id]);
  await conn.query('INSERT INTO maintenance_services (maintenance_id, service_id) VALUES ?', [ids.map(s => [id, s])]);
}

/** The maintenance, locked until the change is done. */
async function lock(conn, id, now) {
  await conn.query('SELECT id FROM maintenance WHERE id = ? FOR UPDATE', [toId(id)]);
  const m = await maintenanceById(conn, toId(id), now);
  if (!m) throw httpError(404, 'not_found', 'Maintenance not found');
  return m;
}
const notEnded = (m, now) => { if (new Date(m.endsAt) <= now) throw httpError(409, 'closed', 'This maintenance has already ended.'); };

// Mounted at /api/staff/maintenance.
export function staffMaintenanceRoutes() {
  const r = Router();
  r.post('/', wrap(async (req, res) => {
    const { pool, now } = req.app.locals;
    const b = read(req), at = now();
    const id = await tx(pool, async conn => {
      const [ins] = await conn.query('INSERT INTO maintenance SET ?', [{ ...columns(b), created_by: req.user.id, created_at: at }]);
      await setServices(conn, ins.insertId, b.serviceIds);
      return ins.insertId;
    });
    await audit(pool, req.user.id, 'maintenance_add', `maintenance:${id}`, null, b, at);
    await settle(req, ...b.serviceIds);
    res.json({ maintenance: await maintenanceById(pool, id, now()) });
  }));

  r.put('/:id', wrap(async (req, res) => {
    const { pool, now } = req.app.locals;
    const at = now();
    const { before, b } = await tx(pool, async conn => {
      const before = await lock(conn, req.params.id, at);
      notEnded(before, at);
      const b = read(req);
      if (b.seen && b.seen !== before.updatedAt) throw httpError(409, 'changed', 'Someone else changed this maintenance meanwhile.', { reason: before.updatedAt });
      await conn.query('UPDATE maintenance SET ? WHERE id = ?', [{ ...columns(b), updated_at: at }, before.id]);
      await setServices(conn, before.id, b.serviceIds);
      return { before, b };
    });
    await audit(pool, req.user.id, 'maintenance_edit', `maintenance:${before.id}`, before, b, at);
    await settle(req, ...before.serviceIds, ...b.serviceIds);
    res.json({ maintenance: await maintenanceById(pool, before.id, now()) });
  }));

  r.post('/:id/end', wrap(async (req, res) => {
    const { pool, now } = req.app.locals;
    const at = now();
    const before = await tx(pool, async conn => {
      const m = await lock(conn, req.params.id, at);
      notEnded(m, at);
      if (!m.active) throw httpError(409, 'not_running', 'This maintenance has not started yet. Delete it instead.');
      await conn.query('UPDATE maintenance SET ends_at = ? WHERE id = ?', [at, m.id]);
      return m;
    });
    await audit(pool, req.user.id, 'maintenance_end', `maintenance:${before.id}`, { endsAt: before.endsAt }, { endsAt: at }, at);
    await settle(req, ...before.serviceIds);
    res.json({ ok: true });
  }));

  r.delete('/:id', wrap(async (req, res) => {
    const { pool, now } = req.app.locals;
    const at = now();
    const before = await tx(pool, async conn => {
      const m = await lock(conn, req.params.id, at);
      await conn.query('DELETE FROM maintenance WHERE id = ?', [m.id]);
      return m;
    });
    await audit(pool, req.user.id, 'maintenance_delete', `maintenance:${before.id}`, before, null, at);
    await settle(req, ...before.serviceIds);
    res.json({ ok: true });
  }));
  return r;
}
