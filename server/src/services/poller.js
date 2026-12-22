import { getSettings } from '../settings/service.js';
import { localDate } from '../util/time.js';
import { readStates } from './kuma.js';
import { leftOver, loadServices, refreshState } from './service.js';

/** Once a minute: read Kuma, update every service, count the day, and tell Telegram about changes. */
export function createPoller({ pool, config, notifier, now = () => new Date(), fetchFn = fetch, log = console }) {
  const status = { lastOkAt: null, error: null }; // shown on the Services page
  let running = null, timer = null;

  async function run() {
    const { kuma } = await getSettings(pool);
    let states = null;
    if (kuma.url && kuma.slug) {
      try {
        states = await readStates(kuma, now(), fetchFn);
        Object.assign(status, { lastOkAt: now().toISOString(), error: null });
      } catch (e) {
        if (status.error !== e.reason) log.error(`Uptime Kuma: ${e.message}`);
        status.error = e.reason || 'unreachable';
      }
    } else Object.assign(status, { lastOkAt: null, error: null });

    // Read the clock after Kuma's answer: maintenance may have started while waiting for it.
    // The same for every service, because sending a message for the one before can take seconds.
    const [ids] = await pool.query('SELECT id FROM services ORDER BY sort, id');
    for (const { id } of ids) {
      const at = now(), day = localDate(at, config.appTz);
      const [s] = await loadServices(pool, at, [id]);
      if (!s) continue; // deleted meanwhile
      let auto = s.monitor_id && states?.get(s.monitor_id);
      if (auto) {
        // Checks that failed during maintenance say nothing about now. Unknown until Kuma has new ones.
        if (auto === 'problem' && leftOver(s, states.failingFrom.get(s.monitor_id))) auto = null;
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

  // `alerted`: 1 after "down" was sent; 2 when maintenance followed, so that still being down afterwards is news again.
  // "Down" is sent once, and tried again next minute if Telegram did not take it. States set by hand send nothing.
  async function alert(s, state) {
    if (s.manual_state) { if (s.alerted && state !== 'problem') await setAlerted(s, 0); return; }
    if (state === 'maintenance' && s.alerted === 1) await setAlerted(s, 2);
    else if (state === 'problem' && s.alerted !== 1) {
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
