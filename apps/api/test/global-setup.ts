import pg from 'pg';

/** Start every run from an empty schema, then apply real migrations (no mocks). */
export default async function setup() {
  const url = process.env.TEST_DATABASE_URL ?? 'postgres://twiqo:twiqo@localhost:5432/twiqo_test';
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  await c.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await c.end();
  process.env.DATABASE_URL = url; process.env.NODE_ENV = 'test';
  const { runMigrations } = await import('../src/db/migrate.js');
  const { pool } = await import('../src/db/pool.js');
  await runMigrations();
  // tests start from the relaxed defaults; the verification tests switch enforcement on themselves
  await pool.query(`UPDATE platform_settings SET value='false' WHERE key IN ('transport.require_verified_driver','transport.require_payout_account')`);
  await pool.query(`UPDATE platform_settings SET value='["drivers_licence"]' WHERE key='transport.required_documents'`);
  await pool.end();
}
