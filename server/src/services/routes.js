import { Router } from 'express';
import { z } from 'zod';
import { httpError, parse, wrap } from '../errors.js';
import { tx } from '../db.js';
import { audit } from '../admin/audit.js';
import { getSettings } from '../settings/service.js';
import { KumaError, listMonitors } from './kuma.js';
import { effectiveState, getService, listServices, loadServices, refreshState } from './service.js';

const opts = req => ({ now: req.app.locals.now(), tz: req.app.locals.config.appTz });
const list = async (req, res) => res.json({ items: await listServices(req.app.locals.pool, opts(req)), kuma: await kumaStatus(req) });
async function kumaStatus(req) {
  const { kuma } = await getSettings(req.app.locals.pool);
  return { configured: Boolean(kuma.url && kuma.slug), ...req.app.locals.poller.status };
}
/** Applies a change to these services at once instead of at the next check. */
export async function settle(req, ...ids) {
  const { pool, now, poller } = req.app.locals;
  const at = now();
  for (const s of await loadServices(pool, at, ids)) {
    // Maintenance was just taken away: what failed until now was part of it.
    if (s.state === 'maintenance' && effectiveState(s, at) !== 'maintenance') {
      await pool.query('UPDATE services SET trust_from = ? WHERE id = ?', [at, s.id]);
      s.trust_from = at;
    }
    await refreshState(pool, s, at);
  }
  void poller.tick().catch(() => {});
}
export const kumaHttpError = e => (e instanceof KumaError ? httpError(502, 'kuma', e.message, { reason: e.reason }) : e);

// Mounted at /api/staff/services.
export function staffServiceRoutes() {
  const r = Router();
  r.get('/', wrap(list));
  r.put('/:id/state', wrap(async (req, res) => {
    const { pool, now } = req.app.locals;
    const { state } = parse(z.object({ state: z.enum(['working', 'problem', 'maintenance']).nullable() }), req.body);
    const s = await getService(pool, req.params.id, now());
    if (!state && !s.monitor_id) throw httpError(400, 'no_monitor', 'This service is not connected to Uptime Kuma, so its status is always set by hand.');
    await pool.query('UPDATE services SET manual_state = ? WHERE id = ?', [state, s.id]);
    await audit(pool, req.user.id, 'service_state', `service:${s.id}`, { state: s.manual_state }, { state }, now());
    await settle(req, s.id);
    await list(req, res);
  }));
  return r;
}

const fields = {
  name: z.string().trim().min(1, 'Enter a name').max(60, 'Use at most 60 characters'),
  description: z.string().trim().max(120, 'Use at most 120 characters').nullable(),
  isPublic: z.boolean(),
  monitorId: z.number().int().positive().nullable(),
};

// Mounted at /api/admin/services.
export function adminServiceRoutes() {
  const r = Router();
  r.get('/monitors', wrap(async (req, res) => {
    const { pool, fetchFn } = req.app.locals;
    const { kuma } = await getSettings(pool);
    if (!kuma.url || !kuma.slug) return res.json({ items: [] });
    try { res.json({ items: await listMonitors(kuma, fetchFn) }); } catch (e) { throw kumaHttpError(e); }
  }));

  r.post('/', wrap(async (req, res) => {
    const { pool, now } = req.app.locals;
    const b = parse(z.object({ ...fields, description: fields.description.optional(), isPublic: fields.isPublic.default(true), monitorId: fields.monitorId.default(null) }), req.body);
    const [[{ m }]] = await pool.query('SELECT COALESCE(MAX(sort), 0) + 1 AS m FROM services');
    const [ins] = await pool.query('INSERT INTO services SET ?', [{ name: b.name, description: b.description || null, is_public: b.isPublic ? 1 : 0, monitor_id: b.monitorId,
      manual_state: b.monitorId ? null : 'working', sort: m, created_at: now() }]);
    await audit(pool, req.user.id, 'service_add', `service:${ins.insertId}`, null, b, now());
    await settle(req, ins.insertId);
    await list(req, res);
  }));

  r.put('/order', wrap(async (req, res) => {
    const { pool } = req.app.locals;
    const { ids } = parse(z.object({ ids: z.array(z.number().int().positive()).max(500) }), req.body);
    const [rows] = await pool.query('SELECT id FROM services');
    if (rows.length !== ids.length || new Set(ids).size !== ids.length || !rows.every(x => ids.includes(x.id))) throw httpError(409, 'changed', 'The list has changed. Reload the page and try again.');
    for (const [i, id] of ids.entries()) await pool.query('UPDATE services SET sort = ? WHERE id = ?', [i + 1, id]);
    await list(req, res);
  }));

  r.patch('/:id', wrap(async (req, res) => {
    const { pool, now } = req.app.locals;
    const s = await getService(pool, req.params.id, now());
    const b = parse(z.object(fields).partial(), req.body);
    const set = {};
    if (b.name !== undefined) set.name = b.name;
    if (b.description !== undefined) set.description = b.description || null;
    if (b.isPublic !== undefined) set.is_public = b.isPublic ? 1 : 0;
    if (b.monitorId !== undefined && b.monitorId !== s.monitor_id) {
      // Another monitor: forget what the old one said. No monitor: the state shown stays, now set by hand. During planned maintenance that is
      // "working", which shows as maintenance until the end.
      Object.assign(set, { monitor_id: b.monitorId, auto_state: null, auto_checked_at: null });
      if (b.monitorId) { if (!s.monitor_id) set.manual_state = null; } else if (!s.manual_state) {
        const shown = s.in_maintenance ? 'working' : effectiveState(s, now());
        set.manual_state = shown === 'unknown' ? 'working' : shown;
      }
    }
    if (Object.keys(set).length) await pool.query('UPDATE services SET ? WHERE id = ?', [set, s.id]);
    await audit(pool, req.user.id, 'service_edit', `service:${s.id}`, { name: s.name, monitorId: s.monitor_id, isPublic: Boolean(s.is_public) }, b, now());
    await settle(req, s.id);
    await list(req, res);
  }));

  r.delete('/:id', wrap(async (req, res) => {
    const { pool, now } = req.app.locals;
    const s = await getService(pool, req.params.id, now());
    await tx(pool, async conn => {
      await conn.query('SELECT id FROM services WHERE id = ? FOR UPDATE', [s.id]); // no guide can be connected to it meanwhile
      // Without their service these guides would be about all services, so staff must look at them first.
      await conn.query('UPDATE guides SET is_public = 0 WHERE service_id = ?', [s.id]);
      await conn.query('DELETE FROM services WHERE id = ?', [s.id]);
    });
    await audit(pool, req.user.id, 'service_delete', `service:${s.id}`, { name: s.name }, null, now());
    await list(req, res);
  }));
  return r;
}
