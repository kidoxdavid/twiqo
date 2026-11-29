import { describe, expect, it } from 'vitest';
import { api, auth, makeUser, makeStaff, makeCategory, makeListing, makeRequest, makeJourney, bookJourney } from './helpers.js';
import { pool } from '../src/db/pool.js';

const health = async (admin: any, days = 30) => (await api().get('/api/admin/marketplace-health').query({ days }).set(auth(admin))).body;
const total = (h: any, k = 'completed_connections') => h.north_star.series.reduce((a: number, w: any) => a + w[k], 0);

describe('marketplace health: North Star and liquidity', () => {
  it('is staff-only', async () => {
    const u = await makeUser('hl');
    expect((await api().get('/api/admin/marketplace-health')).status).toBe(401);
    expect((await api().get('/api/admin/marketplace-health').set(auth(u))).status).toBe(403);
  });

  it('counts completed goods orders and transport bookings, and flags the linked purchase-plus-delivery loop', async () => {
    const admin = await makeStaff('admin'); const before = await health(admin);
    const seller = await makeUser('hs'); const buyer = await makeUser('hb'); const driver = await makeUser('hd'); const cat = await makeCategory();
    const listing = await makeListing(seller, cat, { title: 'Health desk', price_cents: 20000 });
    const o = await api().post('/api/offers').set(auth(buyer)).send({ kind: 'goods', listing_id: listing.id, amount_cents: 18000 });
    const acc = await api().post(`/api/offers/${o.body.id}/accept`).set(auth(seller)); expect(acc.status).toBe(200);
    await pool.query(`UPDATE orders SET status='completed', completed_at=now() WHERE id=$1`, [acc.body.order_id]);
    const request = await makeRequest(buyer, { title: 'Move the health desk', linked_listing_id: listing.id }); const journey = await makeJourney(driver);
    const booking = await bookJourney(buyer, driver, request, journey);
    await pool.query(`UPDATE bookings SET status='completed', completed_at=now() WHERE id=$1`, [booking]);
    const after = await health(admin);
    expect(total(after) - total(before)).toBe(2);
    expect(total(after, 'goods_orders') - total(before, 'goods_orders')).toBe(1);
    expect(total(after, 'transport_bookings') - total(before, 'transport_bookings')).toBe(1);
    expect(total(after, 'linked_deals') - total(before, 'linked_deals')).toBe(1);
    expect(after.north_star.name).toMatch(/Completed connections/);
  });

  it('measures how quickly transport requests get offers, and whether journeys fill', async () => {
    const admin = await makeStaff('admin'); const before = await health(admin);
    const shipper = await makeUser('rq'); const driver = await makeUser('dr');
    const request = await makeRequest(shipper, { title: 'Health tires' }); const journey = await makeJourney(driver);
    const o = await api().post('/api/offers').set(auth(driver)).send({ kind: 'transport', request_id: request.id, journey_id: journey.id, amount_cents: 9000 });
    expect(o.status).toBe(201);
    const after = await health(admin);
    expect(after.transport_requests.requests - before.transport_requests.requests).toBe(1);
    expect(after.transport_requests.with_offer - before.transport_requests.with_offer).toBe(1);
    expect(after.transport_requests.offer_24h).toBeGreaterThanOrEqual(before.transport_requests.offer_24h + 1);
    expect(after.transport_requests.share_with_offer).toBeGreaterThan(0); expect(after.transport_requests.share_with_offer).toBeLessThanOrEqual(1);
    expect(after.transport_requests.median_hours_to_first_offer).toBeLessThan(1);
    expect(Array.isArray(after.corridors)).toBe(true);
    for (const c of after.corridors) expect(['needs_drivers', 'needs_senders', 'both_sides']).toContain(c.balance);
    expect(after.notes.join(' ')).toMatch(/null when there is no data/);
  });

});
