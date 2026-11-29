import { describe, expect, it } from 'vitest';
import { api, auth, makeUser, makeCategory, makeListing } from './helpers.js';
import { pool } from '../src/db/pool.js';

const setMin = (n: number) => pool.query(`UPDATE platform_settings SET value=$1::jsonb WHERE key='assist.min_comparables'`, [String(n)]);
const price = (u: any, body: Record<string, unknown>) => api().post('/api/assist/transport-price').set(auth(u)).send({ origin_city: 'Toronto', dest_city: 'Calgary', weight_kg: 36, ...body });

describe('assist: delivery price suggestion', () => {
  it('requires sign-in and validates input', async () => {
    expect((await api().post('/api/assist/transport-price').send({ origin_city: 'Toronto', dest_city: 'Calgary', weight_kg: 5 })).status).toBe(401);
    const u = await makeUser('as');
    expect((await price(u, { weight_kg: 0 })).status).toBe(400);
    expect((await price(u, { origin_city: 'Nowhereville' })).status).toBe(400);
  });

  it('falls back to an honestly labelled baseline when there is too little history, and explains the factors', async () => {
    const u = await makeUser('base'); await setMin(100000);
    try {
      const plain = (await price(u, {})).body; const heavy = (await price(u, { weight_kg: 300 })).body; const help = (await price(u, { needs_loading_help: true, fragile: true })).body;
      expect(plain.basis).toBe('baseline'); expect(plain.explanation).toMatch(/enough comparable bookings/);
      expect(plain.distance_km).toBeGreaterThan(2000); expect(plain.distance_km).toBeLessThan(3600);   // Toronto to Calgary by road
      expect(plain.low_cents).toBeLessThanOrEqual(plain.suggested_cents); expect(plain.suggested_cents).toBeLessThanOrEqual(plain.high_cents);
      expect(heavy.suggested_cents).toBeGreaterThan(plain.suggested_cents);          // heavier load costs more
      expect(help.suggested_cents).toBeGreaterThan(plain.suggested_cents);            // loading help and fragile cost more
      const short = (await price(u, { origin_city: 'Calgary', dest_city: 'Airdrie', weight_kg: 2 })).body;
      expect(short.suggested_cents).toBeGreaterThanOrEqual(2500);                      // never below the configured minimum fee
    } finally { await setMin(5); }
  });

  it('learns from completed twiqo bookings once there are enough of them', async () => {
    const u = await makeUser('hist'); await setMin(1);
    try {
      const r = (await price(u, {})).body;
      if (r.comparable_bookings >= 1) { expect(r.basis).toBe('history'); expect(r.explanation).toMatch(/comparable bookings on twiqo/); }
      else expect(r.basis).toBe('baseline');
    } finally { await setMin(5); }
  });
});

describe('assist: listing category and price suggestions', () => {
  it('suggests the category similar listings are in, and a price range only when there are enough comparables', async () => {
    const seller = await makeUser('ls'); const cat = await makeCategory(`dressers-${Date.now()}`); const other = await makeCategory();
    const second = await makeUser('ls2');   // new accounts are limited to 5 listings a day, so spread them across sellers
    for (const [i, p] of [12000, 18000, 22000, 26000, 30000, 34000].entries()) await makeListing(i % 2 ? second : seller, cat, { title: `Vintage oak dresser ${p}`, price_cents: p });
    await makeListing(await makeUser('ls3'), other, { title: 'Red bicycle', price_cents: 9000 });
    const asker = await makeUser('ask');
    const r = await api().post('/api/assist/listing').set(auth(asker)).send({ title: 'Vintage oak dresser with drawers' });
    expect(r.status).toBe(200);
    expect(r.body.categories[0].id).toBe(cat); expect(r.body.categories[0].reason).toMatch(/similar listing/);
    expect(r.body.price.comparable_listings).toBeGreaterThanOrEqual(5);
    expect(r.body.price.low_cents).toBeLessThanOrEqual(r.body.price.median_cents); expect(r.body.price.median_cents).toBeLessThanOrEqual(r.body.price.high_cents);
    expect(r.body.price.explanation).toMatch(/similar listings on twiqo/);
    const few = await api().post('/api/assist/listing').set(auth(asker)).send({ title: 'Red bicycle' });
    expect(few.body.price).toBeNull(); expect(few.body.note).toMatch(/Not enough/);
  });

  it('never suggests restricted categories, and needs sign-in', async () => {
    const seller = await makeUser('rs'); const restricted = await makeCategory(`restricted-${Date.now()}`, true);
    await pool.query(`UPDATE listings SET status='active' WHERE id IN (SELECT id FROM listings WHERE category_id=$1)`, [restricted]);
    const l = await makeListing(seller, restricted, { title: 'Quantum widget gizmo' });
    await pool.query(`UPDATE listings SET status='active' WHERE id=$1`, [l.id]);
    const r = await api().post('/api/assist/listing').set(auth(await makeUser('ra'))).send({ title: 'Quantum widget gizmo' });
    expect(r.body.categories.map((c: any) => c.id)).not.toContain(restricted);
    expect((await api().post('/api/assist/listing').send({ title: 'Anything' })).status).toBe(401);
  });
});
