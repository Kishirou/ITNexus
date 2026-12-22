// Usage: node scripts/create-admin.js --username admin --name "Admin"
import 'dotenv/config';
import readline from 'node:readline/promises';
import { loadConfig } from '../src/config.js';
import { createPool } from '../src/db.js';
import { hashPassword } from '../src/auth/password.js';
import { migrate } from './migrate.js';

const arg = n => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : undefined; };
const username = arg('username') || 'admin';
const name = arg('name') || 'Administrator';
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const password = process.env.ADMIN_PASSWORD || await rl.question(`Password for ${username} (min 8 chars): `);
rl.close();
if (password.length < 8) { console.error('Password too short.'); process.exit(1); }

const pool = createPool(loadConfig().db);
await migrate(pool);
const [exists] = await pool.query('SELECT id FROM users WHERE username = ?', [username]);
if (exists.length) { console.error(`User "${username}" already exists.`); await pool.end(); process.exit(1); }
await pool.query("INSERT INTO users (name, username, password_hash, role) VALUES (?, ?, ?, 'admin')", [name, username, await hashPassword(password)]);
console.log(`Admin "${username}" created.`);
await pool.end();
