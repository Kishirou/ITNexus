import { loadConfig } from '../src/config.js';
import { createPool } from '../src/db.js';
import { migrate } from '../scripts/migrate.js';
import { buildApp } from '../src/app.js';

export const config = loadConfig(process.env);
export const pool = createPool(config.db);

export async function resetDb() {
  const [tables] = await pool.query('SELECT table_name AS t FROM information_schema.tables WHERE table_schema = ?', [config.db.database]);
  await pool.query('SET FOREIGN_KEY_CHECKS = 0');
  for (const { t } of tables) await pool.query(`DROP TABLE \`${t}\``);
  await pool.query('SET FOREIGN_KEY_CHECKS = 1');
  await migrate(pool);
}

export function makeApp(overrides = {}) {
  return buildApp({ pool, ...overrides, config: { ...config, ...(overrides.config || {}) } });
}

import request from 'supertest';
import { hashPassword } from '../src/auth/password.js';

export const H = { 'X-Requested-With': 'itnexus' };

export async function createUser({ username, name = username, role = 'staff', password = 'password123', active = 1 }) {
  const [r] = await pool.query('INSERT INTO users (name, username, password_hash, role, active) VALUES (?,?,?,?,?)',
    [name, username, await hashPassword(password), role, active]);
  return r.insertId;
}

// Logged-in supertest agent. Creates the user when missing.
export async function staffAgent(role = 'admin', app = makeApp(), username = `${role}1`) {
  const [u] = await pool.query('SELECT id FROM users WHERE username = ?', [username]);
  if (!u.length) await createUser({ username, name: role === 'admin' ? 'Ana Admin' : 'Oki Staff', role });
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').set(H).send({ username, password: 'password123' });
  if (res.status !== 200) throw new Error('login failed ' + JSON.stringify(res.body));
  return agent;
}
