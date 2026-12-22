import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import { requireCsrf, applySecurity } from './security.js';
import { wrap } from './errors.js';
import { authRoutes } from './auth/routes.js';
import { requireUser, requireRole } from './auth/middleware.js';
import { settingsRoutes } from './admin/settings-routes.js';
import { userRoutes } from './admin/users-routes.js';
import { getSettings } from './settings/service.js';
import { serveLogo, logoAdminRoutes } from './settings/logo.js';
import { createNotifier } from './notify/telegram.js';
import { createPoller } from './services/poller.js';
import { adminServiceRoutes, staffServiceRoutes } from './services/routes.js';
import { overviewRoute, publicStatusRoute, pulseRoute } from './services/overview.js';
import { publicReportRoutes } from './reports/public-routes.js';
import { staffReportRoutes } from './reports/staff-routes.js';
import { publicIncidentRoutes, staffIncidentRoutes } from './incidents/routes.js';
import { staffMaintenanceRoutes } from './maintenance/routes.js';
import { publicGuideRoutes, staffGuideRoutes } from './guides/routes.js';

export function buildApp({ config, pool, now = () => new Date(), fetchFn = fetch, log = console }) {
  const app = express();
  const notifier = createNotifier({ pool, config, fetchFn, log });
  const poller = createPoller({ pool, config, notifier, now, fetchFn, log });
  Object.assign(app.locals, { config, pool, now, fetchFn, notifier, poller });
  app.disable('x-powered-by');
  applySecurity(app, config);
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  app.get('/api/health', (req, res) => res.json({ ok: true }));
  app.get('/api/public/logo', wrap(serveLogo));
  app.get('/api/public/site', wrap(async (req, res) => {
    const s = await getSettings(pool);
    res.json({ siteName: s.siteName, logoUrl: s.logoUrl, color: s.color });
  }));
  app.get('/api/public/status', publicStatusRoute());
  app.use('/api/public/reports', requireCsrf, publicReportRoutes());
  app.use('/api/public/incidents', requireCsrf, publicIncidentRoutes());
  app.use('/api/public/guides', requireCsrf, publicGuideRoutes());
  app.use('/api/auth', requireCsrf, authRoutes());

  app.use('/api/staff', requireCsrf, requireUser);
  app.get('/api/staff/overview', overviewRoute());
  app.get('/api/staff/pulse', pulseRoute());
  app.use('/api/staff/reports', staffReportRoutes());
  app.use('/api/staff/services', staffServiceRoutes());
  app.use('/api/staff/incidents', staffIncidentRoutes());
  app.use('/api/staff/maintenance', staffMaintenanceRoutes());
  app.use('/api/staff/guides', staffGuideRoutes());

  app.use('/api/admin', requireCsrf, requireUser, requireRole('admin'));
  app.use('/api/admin/settings/logo', logoAdminRoutes());
  app.use('/api/admin/settings', settingsRoutes());
  app.use('/api/admin/users', userRoutes());
  app.use('/api/admin/services', adminServiceRoutes());

  app.use('/api', (req, res) => res.status(404).json({ error: 'not_found', message: 'Not found' }));

  // The built React app (root → server/public). Any other GET returns index.html so app routes work on reload.
  if (config.publicDir && fs.existsSync(path.join(config.publicDir, 'index.html'))) {
    app.use(express.static(config.publicDir, { index: false, maxAge: '1h' }));
    app.get(/.*/, (req, res) => res.set('Cache-Control', 'no-cache').sendFile(path.join(config.publicDir, 'index.html')));
  }
  app.use((err, req, res, next) => {
    if (err.status && err.code) return res.status(err.status).json({ error: err.code, message: err.message, ...(err.extra || {}) });
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'too_large', message: `The file is too large (${Math.round((err.limit || 0) / 1048576) || 1} MB at most).` });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'invalid', message: 'Invalid JSON' });
    console.error(err);
    res.status(500).json({ error: 'server_error', message: 'Something went wrong' });
  });
  return app;
}
