import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { httpError } from './errors.js';

// Changes must carry a header that a form on another site cannot send.
export function requireCsrf(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.get('X-Requested-With') !== 'itnexus') return next(httpError(403, 'csrf', 'Missing request header'));
  next();
}

const limiter = (limit, extra = {}) => rateLimit({ windowMs: 10 * 60 * 1000, limit, standardHeaders: 'draft-7', legacyHeaders: false, ...extra,
  handler: (req, res) => res.status(429).json({ error: 'rate_limited', message: 'Too many tries. Please wait a few minutes.' }) });

export function applySecurity(app, config) {
  app.set('trust proxy', 1); // behind Nginx Proxy Manager / one reverse proxy
  app.use(helmet({
    contentSecurityPolicy: { useDefaults: true, directives: {
      'default-src': ["'self'"], 'img-src': ["'self'", 'data:', 'blob:'], 'style-src': ["'self'", "'unsafe-inline'"],
      'script-src': ["'self'"], 'connect-src': ["'self'"], 'font-src': ["'self'", 'data:'],
      'upgrade-insecure-requests': config.isHttps ? [] : null } },
    strictTransportSecurity: config.isHttps,
    // The code of a report is in its address, so never pass the address on.
    referrerPolicy: { policy: 'no-referrer' },
  }));
  app.use('/api/auth/login', limiter(20));
  app.post('/api/public/reports', limiter(10));
  app.post('/api/public/reports/:code/:what', limiter(40));
  // A whole office can sit behind one address, and each browser counts only once anyway.
  app.post('/api/public/incidents/:id/affected', limiter(600));
  app.post('/api/public/guides/:id/helped', limiter(600));
  // Only wrong codes count, so following your own report never runs into this.
  app.use('/api/public/reports/:code', limiter(30, { skipSuccessfulRequests: true }));
}
