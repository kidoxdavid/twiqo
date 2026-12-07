import { describe, expect, it } from 'vitest';
import { pool } from '../src/db/pool.js';
import { api, auth, makeJourney, makeRequest, makeUser, ymd } from './helpers.js';

const matches = async (u: any) => (await api().get('/api/notifications').set(auth(u))).body.items.filter((n: any) => n.type === 'match');
async function until(fn: () => Promise<boolean>) { for (let i = 0; i < 40; i++) { if (await fn()) return true; await new Promise((r) => setTimeout(r, 150)); } return false; }

describe('match notifications and editing requests', () => {
  it('editing a request so it fits a trip tells that driver, once', async () => {
    await pool.query(`UPDATE journeys SET status='removed' WHERE status IN ('open','full')`);   // alerts go to the 10 best trips: start from a clean field
    const driver = await makeUser('mn-d', 'Toronto'), shipper = await makeUser('mn-s', 'Toronto');
    await makeJourney(driver);                                           // leaves in ~4 days
    const r = await makeRequest(shipper, { pickup_from: ymd(40), pickup_to: ymd(45) });   // far too late: no match yet
    await new Promise((x) => setTimeout(x, 800));
    expect((await matches(driver)).length).toBe(0);
    const p = await api().patch(`/api/transport/requests/${r.id}`).set(auth(shipper)).send({ pickup_from: ymd(3), pickup_to: ymd(6) });
    expect(p.status).toBe(200);
    expect(await until(async () => (await matches(driver)).length >= 1)).toBe(true);
    await api().patch(`/api/transport/requests/${r.id}`).set(auth(shipper)).send({ budget_cents: 15000 });     // unrelated edit
    await api().patch(`/api/transport/requests/${r.id}`).set(auth(shipper)).send({ pickup_to: ymd(7) });      // matching edit again: still one notification per pair
    await new Promise((x) => setTimeout(x, 800));
    expect((await matches(driver)).length).toBe(1);
  });
});
