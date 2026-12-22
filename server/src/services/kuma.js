// Reads a public Uptime Kuma status page. No Kuma login is needed.
const TIMEOUT = 8000;

export class KumaError extends Error {
  constructor(reason, message) { super(message); this.reason = reason; }
}

async function getJson(url, fetchFn) {
  let res;
  try {
    res = await fetchFn(url, { signal: AbortSignal.timeout(TIMEOUT), headers: { Accept: 'application/json' } });
  } catch (e) {
    // Kuma 1.23 never answers when the status page does not exist, so a timeout can mean a wrong name too.
    if (e.name === 'TimeoutError') throw new KumaError('timeout', 'Uptime Kuma did not answer in time');
    throw new KumaError('unreachable', `Uptime Kuma did not answer (${e.cause?.code || e.name})`);
  }
  if (res.status === 404) throw new KumaError('no_page', 'Uptime Kuma has no status page with that name');
  if (!res.ok) throw new KumaError('unreachable', `Uptime Kuma answered with ${res.status}`);
  try { return await res.json(); } catch { throw new KumaError('not_kuma', 'That address did not answer like Uptime Kuma'); }
}

const base = kuma => kuma.url.replace(/\/+$/, '');

/** The monitors on the status page: [{ id, name }]. */
export async function listMonitors(kuma, fetchFn = fetch) {
  const data = await getJson(`${base(kuma)}/api/status-page/${encodeURIComponent(kuma.slug)}`, fetchFn);
  if (!Array.isArray(data?.publicGroupList)) throw new KumaError('not_kuma', 'That address did not answer like Uptime Kuma');
  return data.publicGroupList.flatMap(g => g.monitorList || []).map(m => ({ id: Number(m.id), name: String(m.name) }));
}

/** Map of monitor id → 'working' | 'problem' | 'maintenance'. Monitors without a usable check are left out. */
export async function readStates(kuma, now, fetchFn = fetch) {
  const data = await getJson(`${base(kuma)}/api/status-page/heartbeat/${encodeURIComponent(kuma.slug)}`, fetchFn);
  if (!data?.heartbeatList || typeof data.heartbeatList !== 'object') throw new KumaError('not_kuma', 'That address did not answer like Uptime Kuma');
  // A wrong page name also looks like this.
  if (!Object.keys(data.heartbeatList).length) throw new KumaError('empty', 'The Uptime Kuma status page has no monitors');
  const out = new Map();
  out.failingFrom = new Map(); // monitor id → time of the first of the two failed checks that make a problem
  for (const [id, beats] of Object.entries(data.heartbeatList)) {
    const s = stateFromBeats(beats, now);
    if (s) out.set(Number(id), s);
    if (s === 'problem') out.failingFrom.set(Number(id), beats.map(beatTime).sort((a, b) => a - b).at(-2));
  }
  return out;
}

const beatTime = b => Date.parse(`${String(b.time).replace(' ', 'T').replace(/Z$/, '')}Z`);
// Kuma's codes: 0 down, 1 up, 2 pending (failed, trying again), 3 maintenance. Newest last.
export function stateFromBeats(beats, now) {
  if (!Array.isArray(beats) || !beats.length) return null;
  const time = beatTime;
  const sorted = [...beats].sort((a, b) => time(a) - time(b));
  const last = sorted.at(-1), prev = sorted.at(-2);
  // A paused monitor keeps its old checks for ever; do not show them as today's state.
  const gap = prev ? time(last) - time(prev) : 0;
  if (now.getTime() - time(last) > Math.max(10 * 60e3, gap * 3)) return null;
  if (last.status === 1) return 'working';
  if (last.status === 3) return 'maintenance';
  const failed = b => b && (b.status === 0 || b.status === 2);
  return failed(last) && failed(prev) ? 'problem' : 'working';
}
