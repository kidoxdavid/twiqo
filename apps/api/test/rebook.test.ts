import { describe, expect, it } from 'vitest';
import { api, auth, makeUser, makeRequest, makeJourney, bookJourney } from './helpers.js';
import { pool } from '../src/db/pool.js';

describe('book again', () => {
  it('gives the shipper the shipment as it was, who carried it and the addresses, with dates left to choose', async () => {
    const shipper = await makeUser('rb'), driver = await makeUser('rbd'), other = await makeUser('rbo');
    const req = await makeRequest(shipper, { title: 'Oak desk and chair', fragile: true, weight_kg: 48, needs_loading_help: true, special_handling: 'Keep upright' });
    const booking = await bookJourney(shipper, driver, req, await makeJourney(driver));
    await api().put(`/api/bookings/${booking}/address`).set(auth(shipper)).send({ pickup_address: '12 Queen St W', delivery_address: '88 8 Ave SW', contact_phone: '416-555-0100' });
    const r = await api().get(`/api/bookings/${booking}/rebook`).set(auth(shipper));
    expect(r.status).toBe(200);
    expect(r.body.template).toMatchObject({ title: 'Oak desk and chair', weight_kg: 48, fragile: true, needs_loading_help: true, special_handling: 'Keep upright', origin_city: 'Toronto', dest_city: 'Calgary' });
    expect(r.body.template.budget_cents).toBeGreaterThan(0);
    expect(r.body.template.pickup_from).toBeUndefined(); expect(r.body.template.pickup_to).toBeUndefined();   // dates are chosen fresh
    expect(r.body.carrier.id).toBe(driver.id); expect(r.body.addresses).toMatchObject({ pickup_address: '12 Queen St W', delivery_address: '88 8 Ave SW' });
    expect((await api().get(`/api/bookings/${booking}/rebook`).set(auth(driver))).status).toBe(404);   // the carrier cannot read the shipper's template
    expect((await api().get(`/api/bookings/${booking}/rebook`).set(auth(other))).status).toBe(404);
    expect((await api().get(`/api/bookings/${booking}/rebook`)).status).toBe(401);
  });

  it('lists only the person\'s own recent addresses, newest first, at most three', async () => {
    const shipper = await makeUser('ra'), other = await makeUser('rao'); const ids: string[] = [];
    for (let i = 0; i < 4; i++) {
      const driver = await makeUser(`rad${i}`); const req = await makeRequest(shipper, { title: `Address move ${i}` });
      const b = await bookJourney(shipper, driver, req, await makeJourney(driver)); ids.push(b);
      await api().put(`/api/bookings/${b}/address`).set(auth(shipper)).send({ pickup_address: `${i} Pickup Rd`, delivery_address: `${i} Delivery Ave` });
      await pool.query(`UPDATE booking_addresses SET updated_at = now() - ($2 || ' hours')::interval WHERE booking_id=$1`, [b, String((4 - i) * 5)]);
    }
    const r = await api().get('/api/me/recent-addresses').set(auth(shipper));
    expect(r.body.items).toHaveLength(3); expect(r.body.items[0].pickup_address).toBe('3 Pickup Rd'); expect(r.body.items.map((x: any) => x.pickup_address)).not.toContain('0 Pickup Rd');
    expect((await api().get('/api/me/recent-addresses').set(auth(other))).body.items).toEqual([]);   // never someone else's addresses
    expect((await api().get('/api/me/recent-addresses')).status).toBe(401);
  });

  it('marks drivers you have already completed a move with', async () => {
    const route = { origin_city: 'Lethbridge', dest_city: 'Brooks' };   // a route no other test uses, so the match list is not crowded in a shared database
    const shipper = await makeUser('mb'), known = await makeUser('mbk'), stranger = await makeUser('mbs');
    const first = await makeRequest(shipper, { title: 'First move', ...route }); const jKnown = await makeJourney(known, route);
    const booking = await bookJourney(shipper, known, first, jKnown);
    await pool.query(`UPDATE bookings SET status='completed', completed_at=now() WHERE id=$1`, [booking]);
    await makeJourney(stranger, route);
    const again = await makeRequest(shipper, { title: 'Second move', ...route });
    const m = (await api().get(`/api/transport/requests/${again.id}/matches`).set(auth(shipper))).body.journeys;
    const mine = m.find((x: any) => x.journey.driver.id === known.id), theirs = m.find((x: any) => x.journey.driver.id === stranger.id);
    expect(mine?.moved_before).toBe(true); expect(theirs?.moved_before).toBe(false);
  });
});

describe('route alerts', () => {
  const alert = (u: any, kind: string, from: string, to: string) => api().post('/api/saved-searches').set(auth(u)).send({ kind, name: `${from} to ${to}`, params: { from, to } });
  it('keeps one alert per route and kind, switches an old one back on, and still allows both sides of a route', async () => {
    const u = await makeUser('al');
    const a = await alert(u, 'journey', 'Toronto', 'Calgary'); expect(a.status).toBe(201);
    const again = await alert(u, 'journey', 'toronto', 'CALGARY'); expect(again.status).toBe(200); expect(again.body.id).toBe(a.body.id);
    await api().patch(`/api/saved-searches/${a.body.id}`).set(auth(u)).send({ active: false });
    const back = await alert(u, 'journey', 'Toronto', 'Calgary'); expect(back.body.id).toBe(a.body.id); expect(back.body.active).toBe(true);
    const req = await alert(u, 'request', 'Toronto', 'Calgary'); expect(req.status).toBe(201); expect(req.body.id).not.toBe(a.body.id);
    const list = (await api().get('/api/saved-searches').set(auth(u))).body.items; expect(list.filter((x: any) => x.kind !== 'listing')).toHaveLength(2);
    const other = await makeUser('al2'); expect((await alert(other, 'journey', 'Toronto', 'Calgary')).status).toBe(201);   // someone else's alert is separate
  });
});
