/** Stands in for Uptime Kuma and Telegram. */
export function fakeNet() {
  const net = { monitors: [{ id: 1, name: 'SignFlow' }, { id: 2, name: 'Gitea' }], beats: {}, kuma: 'ok', telegram: 'ok', sent: [] };
  const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  net.fetch = async (url, init) => {
    if (url.includes('/sendMessage')) {
      if (net.telegram === 'ok') { net.sent.push(JSON.parse(init.body).text); return json(200, { ok: true }); }
      if (net.telegram === 'token') return json(401, { ok: false, description: 'Unauthorized' });
      throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } });
    }
    if (net.kuma === 'down') throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } });
    if (net.kuma === 'hang') throw new DOMException('The operation was aborted due to timeout', 'TimeoutError');
    if (net.kuma === 'html') return new Response('<html>', { status: 200 });
    if (!url.endsWith('/home')) return json(404, {});
    return url.includes('/heartbeat/') ? json(200, { heartbeatList: net.beats, uptimeList: {} }) : json(200, { publicGroupList: [{ monitorList: net.monitors }] });
  };
  /** The last checks of a monitor, one a minute, newest last. 1 up, 0 down, 2 pending, 3 maintenance. */
  net.set = (id, now, ...statuses) => {
    net.beats[id] = statuses.map((status, i) => ({ status, time: new Date(now.getTime() - (statuses.length - 1 - i) * 60e3).toISOString().replace('T', ' ').replace('Z', '') }));
  };
  return net;
}
export const TELEGRAM = { token: '123:SECRET', chatId: '42', apiUrl: 'http://telegram.test' };
export const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
/** Lets messages that are sent after the answer finish. */
export const settle = async app => { await new Promise(r => setTimeout(r, 40)); await app.locals.poller.tick(); };
