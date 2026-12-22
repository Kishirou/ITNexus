import { getSettings } from '../settings/service.js';

/** Sends one plain text message. Throws with a short reason; the token never appears in it. */
export async function sendTelegram({ token, chatId, apiUrl }, text, fetchFn = fetch) {
  let res;
  try {
    res = await fetchFn(`${apiUrl}/bot${token}/sendMessage`, { method: 'POST', signal: AbortSignal.timeout(8000),
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: chatId, text, link_preview_options: { is_disabled: true } }) });
  } catch (e) {
    throw Object.assign(new Error(`no connection (${e.cause?.code || e.name})`), { reason: 'unreachable' });
  }
  if (res.ok) return;
  const body = await res.json().catch(() => ({}));
  const reason = res.status === 401 || res.status === 404 ? 'bad_token' : res.status === 400 || res.status === 403 ? 'bad_chat' : 'refused';
  throw Object.assign(new Error(`${res.status} ${body.description || ''}`.trim()), { reason });
}

const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** The messages ITNexus sends. Each returns true when there is nothing left to do (sent, or that kind is turned off). */
export function createNotifier({ pool, config, fetchFn = fetch, log = console }) {
  const ready = Boolean(config.telegram.token && config.telegram.chatId);
  async function send(kind, text) {
    if (!ready || !(await getSettings(pool)).notify[kind]) return true;
    try { await sendTelegram(config.telegram, text, fetchFn); return true; } catch (e) { log.error('Telegram:', e.message); return false; }
  }
  const link = id => `${config.publicUrl}/staff/reports/${id}`;
  const who = r => `${r.service_name || 'Belum tahu layanannya'} · ${r.name || 'Tanpa nama'}`;
  return {
    ready,
    report: r => send('report', `📩 Laporan baru\n${who(r)}\n${r.category_id}: ${cut(r.title, 90)}\n${link(r.id)}`),
    reply: (r, body) => send('reply', `💬 Balasan baru\n${who(r)}\n${cut(body.replace(/\s+/g, ' '), 90)}\n${link(r.id)}`),
    service: (name, what) => send('service', what === 'down' ? `🔴 ${name} bermasalah\n${config.publicUrl}/staff` : `🟢 ${name} sudah normal lagi`),
    test: () => sendTelegram(config.telegram, '✅ Pesan percobaan dari ITNexus', fetchFn),
  };
}
