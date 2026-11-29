/**
 * Create the first administrator on a real deployment. The seed script is for development only (it refuses to run in production and its
 * accounts have well-known passwords), so this is how production gets its first staff account.
 *
 *   docker compose -f deploy/docker-compose.prod.yml exec -e ADMIN_EMAIL=you@twiqo.ca -e ADMIN_USERNAME=yourname -e ADMIN_PASSWORD='a long passphrase' api node dist/db/create-admin.js
 *
 * The password is read from the environment, never from a file in the repository, and must be at least 12 characters. The account is
 * marked email-verified (you are the operator) and can sign in at once. Turn on two-step verification for it in Settings > Account security.
 */
import crypto from 'node:crypto';
import { pool, tx } from './pool.js';
import { hashPassword } from '../lib/auth.js';

const email = (process.env.ADMIN_EMAIL ?? '').trim().toLowerCase(), username = (process.env.ADMIN_USERNAME ?? '').trim().toLowerCase(), password = process.env.ADMIN_PASSWORD ?? '';
const name = (process.env.ADMIN_NAME ?? 'twiqo admin').trim();
const fail = (m: string): never => { console.error(m); process.exit(1); };
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail('Set ADMIN_EMAIL to a real email address.');
if (!/^[a-z0-9_.]{3,30}$/.test(username)) fail('Set ADMIN_USERNAME: 3 to 30 letters, numbers, dots or underscores.');
if (password.length < 12) fail('Set ADMIN_PASSWORD to at least 12 characters.');

const id = await tx(async (c) => {
  const exists = await c.query('SELECT id FROM users WHERE email = $1 OR username = $2', [email, username]);
  if (exists.rowCount) return fail('A user with that email or username already exists. Pick different ones, or grant the role in the database.');
  const u = await c.query(
    `INSERT INTO users(email, username, password_hash, account_type, referral_code, email_verified_at, terms_accepted_at, terms_version, onboarding)
     VALUES ($1,$2,$3,'individual',$4, now(), now(), 'operator', jsonb_build_object('completed_at', to_char(now() AT TIME ZONE 'utc','YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'operator', true)) RETURNING id`,
    [email, username, await hashPassword(password), crypto.randomBytes(4).toString('hex')]);
  await c.query('INSERT INTO user_profiles(user_id, display_name) VALUES ($1,$2)', [u.rows[0].id, name]);
  await c.query(`INSERT INTO user_roles(user_id, role_key) VALUES ($1,'super_admin')`, [u.rows[0].id]);
  return u.rows[0].id as string;
});
console.log(`Created super administrator "${username}" (${id}). Sign in, then turn on two-step verification.`);
await pool.end();
