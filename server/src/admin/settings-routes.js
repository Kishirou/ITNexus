import { Router } from 'express';
import { z } from 'zod';
import { httpError, parse, wrap } from '../errors.js';
import { getSettings, saveSettings, whiteContrast } from '../settings/service.js';
import { listMonitors } from '../services/kuma.js';
import { kumaHttpError } from '../services/routes.js';
import { audit } from './audit.js';

const label = z.string().trim().max(60, 'Use at most 60 characters');
const kuma = z.object({
  url: z.string().trim().max(300).refine(v => !v || /^https?:\/\/[^\s/]+/i.test(v), 'Enter an address that starts with http:// or https://').transform(v => v.replace(/\/+$/, '')),
  // People also paste the whole address of the status page.
  slug: z.string().trim().max(200).transform(v => v.replace(/\/+$/, '').split('/').pop()).refine(v => /^[\w-]*$/.test(v), 'Only letters, numbers, - and _'),
});
const schema = z.object({
  siteName: z.string().trim().min(1, 'Enter a name').max(60, 'Use at most 60 characters'),
  color: z.string().regex(/^#[0-9a-f]{6}$/i, 'Choose a colour').refine(c => whiteContrast(c) >= 4.5, 'too_light'),
  categories: z.array(z.object({ id: label.min(1, 'Enter a name'), en: label })).min(1, 'Keep at least one').max(20)
    .refine(a => new Set(a.map(c => c.id.toLowerCase())).size === a.length, 'Two are the same'),
  kuma, notify: z.object({ report: z.boolean(), reply: z.boolean(), service: z.boolean() }),
}).partial();

export function settingsRoutes() {
  const r = Router();
  const view = (req, s) => ({ ...s, telegramReady: req.app.locals.notifier.ready });
  r.get('/', wrap(async (req, res) => res.json(view(req, await getSettings(req.app.locals.pool)))));
  r.put('/', wrap(async (req, res) => {
    const { pool, now, poller } = req.app.locals;
    const b = parse(schema, req.body);
    const before = await getSettings(pool);
    const after = await saveSettings(pool, b);
    await audit(pool, req.user.id, 'change_setting', 'settings', before, after, now());
    if (b.kuma) void poller.tick().catch(() => {});
    res.json(view(req, after));
  }));
  r.post('/test-kuma', wrap(async (req, res) => {
    const b = parse(kuma.refine(k => k.url && k.slug, { path: ['url'], message: 'Fill in both' }), req.body);
    try { res.json({ monitors: await listMonitors(b, req.app.locals.fetchFn) }); } catch (e) { throw kumaHttpError(e); }
  }));
  r.post('/test-telegram', wrap(async (req, res) => {
    const { notifier } = req.app.locals;
    if (!notifier.ready) throw httpError(400, 'not_set_up', 'Telegram is not set up on the server yet.');
    try { await notifier.test(); } catch (e) { throw httpError(502, 'telegram', e.message, { reason: e.reason }); }
    res.json({ ok: true });
  }));
  return r;
}
