import { createApp } from './app.js';
import { config } from './config.js';
import { startWorker } from './lib/jobs.js';
import { runMigrations } from './db/migrate.js';
import { waitForDatabase } from './db/wait.js';

// A database container takes a few seconds to accept connections after it starts (and restarts once while it first initialises).
// Wait for it instead of crashing, so `docker compose up` works on the first try.
await waitForDatabase();
await runMigrations();
const app = createApp();
app.listen(config.PORT, () => console.log(`twiqo API listening on :${config.PORT}`));

// Background work (emails, notifications, expiry, auto-completion) runs through the Postgres job queue
await startWorker();
