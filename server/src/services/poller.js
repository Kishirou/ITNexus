import { getSettings } from '../settings/service.js';
import { localDate } from '../util/time.js';
import { readStates } from './kuma.js';
import { refreshState } from './service.js';

/** Once a minute: read Kuma, update every service, count the day, and tell Telegram about changes. */
export function createPoller({ pool, config, notifier, now = () => new Date(), fetchFn = fetch, log = console }) {
  const status = { lastOkAt: null, error: null }; // shown on the Services page
  let running = null, timer = null;

  async function run() {
    const at = now();
    const { kuma } = await getSettings(pool);
    let states = null;
    if (kuma.url && kuma.slug) {
      try {
        states = await readStates(kuma, at, fetchFn);
        Object.assign(status, { lastOkAt: at.toISOString(), error: null });
      } catch (e) {
        if (status.error !== e.reason) log.error(`Uptime Kuma: ${e.message}`);
        status.error = e.reason || 'unreachable';
      }
    } else Object.assign(status, { lastOkAt: null, error: null });

    const [services] = await pool.query('SELECT * FROM services ORDER BY sort, id');
    const day = localDate(at, config.appTz);
    for (const s of services) {
      const auto = s.monitor_id && states?.get(s.monitor_id);
      if (auto) {
        await pool.query('UPDATE services SET auto_state = ?, auto_checked_at = ? WHERE id = ? AND monitor_id = ?', [auto, at, s.id, s.monitor_id]);
        Object.assign(s, { auto_state: auto, auto_checked_at: at });
      }
      const state = await refreshState(pool, s, at);
      const col = { working: 'ok_checks', problem: 'bad_checks', maintenance: 'maint_checks' }[state];
      if (col) await pool.query(`INSERT INTO service_days (service_id, day, ${col}) VALUES (?, ?, 1) ON DUPLICATE KEY UPDATE ${col} = ${col} + 1`, [s.id, day]);
      await alert(s, state);
    }
    return status;
  }

  // "Down" is sent once, and tried again next minute if Telegram did not take it. States set by hand send nothing.
  async function alert(s, state) {
    if (s.manual_state) { if (s.alerted && state !== 'problem') await setAlerted(s, 0); return; }
    if (state === 'problem' && !s.alerted) {
      if (await notifier.service(s.name, 'down')) await setAlerted(s, 1);
    } else if (state === 'working' && s.alerted) {
      if (await notifier.service(s.name, 'up')) await setAlerted(s, 0);
    }
  }
  const setAlerted = (s, v) => pool.query('UPDATE services SET alerted = ? WHERE id = ?', [v, s.id]);

  const poller = {
    status,
    /** Runs one round; a call during a round waits for that round. */
    tick() { return (running ||= run().finally(() => { running = null; })); },
    start(ms = 60e3) {
      const go = () => poller.tick().catch(e => log.error('Status check failed:', e.message));
      go();
      timer = setInterval(go, ms);
    },
    async stop() { clearInterval(timer); await running?.catch(() => {}); },
  };
  return poller;
}
