// Stands in for Uptime Kuma and Telegram during the browser tests. Kuma's address: http://localhost:8091, status page "home".
import http from 'node:http';
const monitors = ['SignFlow', 'Gitea', 'Stirling-PDF', 'Homarr', 'IT-Tools', 'n8n'].map((name, i) => ({ id: i + 1, name }));
let down = [], silent = false;
const sent = [];
const beat = (status, min) => ({ status, time: new Date(Date.now() - min * 60e3).toISOString().replace('T', ' ').replace('Z', '') });
http.createServer(async (req, res) => {
  let body = ''; for await (const c of req) body += c;
  const send = (s, d) => { res.writeHead(s, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(d)); };
  if (req.url === '/control') { ({ down = [], silent = false } = JSON.parse(body)); return send(200, {}); }
  if (req.url === '/sent') return send(200, sent);
  if (req.url.endsWith('/sendMessage')) { sent.push(JSON.parse(body).text); return send(200, { ok: true }); }
  if (silent) return req.socket.destroy();
  if (req.url === '/api/status-page/home') return send(200, { publicGroupList: [{ monitorList: monitors }] });
  if (req.url === '/api/status-page/heartbeat/home') return send(200, { heartbeatList: Object.fromEntries(monitors.map(m => [m.id, down.includes(m.name) ? [beat(0, 1), beat(0, 0)] : [beat(1, 1), beat(1, 0)]])) });
  send(404, {});
}).listen(8091, () => console.log('fakes ready'));
