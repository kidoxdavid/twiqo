import { describe, expect, it, vi } from 'vitest';
import { pool } from '../src/db/pool.js';
import { waitForDatabase } from '../src/db/wait.js';

describe('waiting for the database at startup', () => {
  it('retries until the database answers instead of crashing', async () => {
    const q = vi.spyOn(pool, 'query'); const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    q.mockRejectedValueOnce(new Error('connect ECONNREFUSED')).mockRejectedValueOnce(new Error('connect ECONNREFUSED')).mockResolvedValueOnce({ rows: [{ '?column?': 1 }] } as never);
    await expect(waitForDatabase(5, 5)).resolves.toBeUndefined();
    expect(q).toHaveBeenCalledTimes(3); expect(log.mock.calls.flat().join(' ')).toMatch(/waiting for the database/); expect(log.mock.calls.flat().join(' ')).toMatch(/after 2 retries/);
    q.mockRestore(); log.mockRestore();
  });
  it('gives up with a clear message if the database never comes up', async () => {
    const q = vi.spyOn(pool, 'query').mockRejectedValue(new Error('connect ECONNREFUSED')); const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    await expect(waitForDatabase(0.05, 10)).rejects.toThrow(/did not become ready within/);
    q.mockRestore(); log.mockRestore();
  });
});
