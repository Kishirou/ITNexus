import crypto from 'node:crypto';

const IDLE_MS = 8 * 60 * 60 * 1000;
const sign = (data, secret) => crypto.createHmac('sha256', secret).update(data).digest('base64url');

export function makeSession(uid, secret, now = new Date()) {
  const data = Buffer.from(JSON.stringify({ uid, exp: now.getTime() + IDLE_MS })).toString('base64url');
  return `${data}.${sign(data, secret)}`;
}

export function readSession(token, secret, now = new Date()) {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  const [data, mac] = token.split('.');
  const good = sign(data, secret);
  if (mac.length !== good.length || !crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(good))) return null;
  try {
    const p = JSON.parse(Buffer.from(data, 'base64url').toString());
    return p.exp > now.getTime() ? p : null;
  } catch { return null; }
}

export function setSessionCookie(res, config, uid, now) {
  res.cookie('itnexus_session', makeSession(uid, config.appSecret, now), {
    httpOnly: true, sameSite: 'strict', secure: config.isHttps, path: '/', maxAge: IDLE_MS,
  });
}
