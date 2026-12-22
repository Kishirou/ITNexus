import 'dotenv/config';
import { loadConfig } from './config.js';
import { createPool } from './db.js';
import { buildApp } from './app.js';
import { cleanUpFiles } from './reports/service.js';
import { migrate } from '../scripts/migrate.js';

const config = loadConfig();
const pool = createPool(config.db);
await migrate(pool);
const app = buildApp({ config, pool });
const { poller, notifier } = app.locals;
app.listen(config.port, err => {
  if (err) { console.error(err.message); process.exit(1); } // e.g. the port is in use
  console.log(`ITNexus listening on port ${config.port} (${config.publicUrl}). Telegram: ${notifier.ready ? 'on' : 'not set up'}`);
  // Only after the port is ours, so a second copy started by mistake never sends alerts.
  poller.start();
  const clean = () => cleanUpFiles(pool, new Date()).then(n => n && console.log(`Deleted ${n} old screenshots`)).catch(e => console.error('Clean-up failed:', e.message));
  clean();
  setInterval(clean, 6 * 3600e3).unref();
});

let stopping = false;
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, async () => {
  if (stopping) return;
  stopping = true;
  await Promise.race([poller.stop(), new Promise(r => setTimeout(r, 10000))]);
  process.exit(0);
});
