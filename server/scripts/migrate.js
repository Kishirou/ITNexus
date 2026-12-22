import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'migrations');

export async function migrate(pool) {
  await pool.query('CREATE TABLE IF NOT EXISTS schema_version (version INT PRIMARY KEY, applied_at DATETIME(3) NOT NULL) ENGINE=InnoDB');
  const [rows] = await pool.query('SELECT COALESCE(MAX(version),0) AS v FROM schema_version');
  const current = rows[0].v;
  const files = fs.readdirSync(dir).filter(f => /^\d+_.*\.sql$/.test(f)).sort();
  for (const f of files) {
    const version = parseInt(f, 10);
    if (version <= current) continue;
    const sql = fs.readFileSync(path.join(dir, f), 'utf8');
    for (const stmt of sql.split(/^--\s*$/m).map(s => s.trim()).filter(Boolean)) await pool.query(stmt);
    await pool.query('INSERT INTO schema_version (version, applied_at) VALUES (?, UTC_TIMESTAMP(3))', [version]);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  await import('dotenv/config');
  const { loadConfig } = await import('../src/config.js');
  const { createPool } = await import('../src/db.js');
  const pool = createPool(loadConfig().db);
  await migrate(pool);
  console.log('Database is up to date.');
  await pool.end();
}
