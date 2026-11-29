import { pool } from './pool.js';

/** Wait until Postgres answers, retrying for up to `seconds`. Throws a clear error if it never does. */
export async function waitForDatabase(seconds = 60, delayMs = 1500): Promise<void> {
  const deadline = Date.now() + seconds * 1000; let attempt = 0; let last = '';
  for (;;) {
    try { await pool.query('SELECT 1'); if (attempt > 0) console.log(`database is ready (after ${attempt} ${attempt === 1 ? 'retry' : 'retries'})`); return; }
    catch (e) {
      last = (e as Error).message; attempt++;
      if (Date.now() > deadline) throw new Error(`The database did not become ready within ${seconds} seconds: ${last}`);
      if (attempt === 1) console.log(`waiting for the database (${last})`);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
}
