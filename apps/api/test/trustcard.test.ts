import { describe, expect, it } from 'vitest';
import { api, auth, makeUser, makeCategory, makeListing, makeRequest, makeJourney, bookJourney } from './helpers.js';
import { pool } from '../src/db/pool.js';

const trust = (username: string, viewer?: any) => { const r = api().get(`/api/users/${username}/trust`); return viewer ? r.set(auth(viewer)) : r; };

describe('trust card', () => {
  it('shows only what is backed by a record, and says nothing for a brand-new member', async () => {
    const u = await makeUser('tc'); const r = await trust(u.username);
    expect(r.status).toBe(200);
    expect(r.body.identity.checked).toBe(false); expect(r.body.identity.by).toBeNull();
    expect(r.body.completed_deals.total).toBe(0); expect(r.body.replies).toBeNull(); expect(r.body.on_time).toBeNull();
    await pool.query(`UPDATE user_profiles SET verification_level='identity', identity_verified_at=now() WHERE user_id=$1`, [u.id]);
    await pool.query(`UPDATE users SET email_verified_at=now() WHERE id=$1`, [u.id]);
    const v = (await trust(u.username)).body;
    expect(v.identity.checked).toBe(true); expect(v.identity.by).toBe('Stripe Identity'); expect(v.email.verified).toBe(true);
    expect(JSON.stringify(v)).not.toMatch(/@t\.test|password|coordinates/);
  });

  it('counts completed sales, purchases and moves, and honours the hide-move-history privacy setting', async () => {
    const seller = await makeUser('tcs'); const buyer = await makeUser('tcb'); const driver = await makeUser('tcd'); const cat = await makeCategory();
    const l = await makeListing(seller, cat, { title: 'Trust chair', price_cents: 9000 });
    const o = await api().post('/api/offers').set(auth(buyer)).send({ kind: 'goods', listing_id: l.id, amount_cents: 8000 });
    const acc = await api().post(`/api/offers/${o.body.id}/accept`).set(auth(seller));
    await pool.query(`UPDATE orders SET status='completed', completed_at=now() WHERE id=$1`, [acc.body.order_id]);
    const request = await makeRequest(buyer); const journey = await makeJourney(driver);
    const booking = await bookJourney(buyer, driver, request, journey);
    await pool.query(`UPDATE bookings SET status='completed', completed_at=now() WHERE id=$1`, [booking]);
    const hiddenByDefault = (await trust(driver.username)).body; expect(hiddenByDefault.completed_deals.moves_carried).toBeNull();   // move history is opt-in
    for (const x of [driver, buyer]) await api().patch('/api/me/profile').set(auth(x)).send({ privacy: { show_transport_history: true } });
    const s = (await trust(seller.username)).body.completed_deals; expect(s.sales).toBe(1); expect(s.total).toBe(1);
    const d = (await trust(driver.username)).body.completed_deals; expect(d.moves_carried).toBe(1); expect(d.total).toBe(1);
    const b = (await trust(buyer.username)).body.completed_deals; expect(b.purchases).toBe(1); expect(b.moves_sent).toBe(1); expect(b.total).toBe(2);
    await api().patch('/api/me/profile').set(auth(driver)).send({ privacy: { show_transport_history: false } });
    const hidden = (await trust(driver.username)).body; expect(hidden.completed_deals.moves_carried).toBeNull(); expect(hidden.completed_deals.total).toBe(0); expect(hidden.on_time).toBeNull();
    expect((await trust(driver.username, driver)).body.completed_deals.moves_carried).toBe(1);   // the owner still sees their own
  });

  it('reports the median reply time only once there are enough answered messages', async () => {
    const seller = await makeUser('tcr'); const cat = await makeCategory(); const l = await makeListing(seller, cat, { title: 'Reply table' });
    const ask = async (i: number) => {
      const buyer = await makeUser(`tcq${i}`);
      const c = await api().post('/api/conversations').set(auth(buyer)).send({ recipient_id: seller.id, subject_type: 'listing', subject_id: l.id, message: 'Still available?' });
      expect(c.status).toBe(201); return { buyer, id: c.body.id as string };
    };
    for (let i = 0; i < 4; i++) { const c = await ask(i); await api().post(`/api/conversations/${c.id}/messages`).set(auth(seller)).send({ body: 'Yes!' }); }
    expect((await trust(seller.username)).body.replies).toBeNull();                 // four is not enough
    const c5 = await ask(4); await api().post(`/api/conversations/${c5.id}/messages`).set(auth(seller)).send({ body: 'Yes!' });
    await pool.query(`UPDATE messages m SET created_at = CASE WHEN m.sender_id = $1 THEN now() - interval '50 minutes' ELSE now() - interval '60 minutes' END
                       WHERE m.conversation_id IN (SELECT conversation_id FROM conversation_members WHERE user_id = $1)`, [seller.id]);
    const r = (await trust(seller.username)).body.replies;
    expect(r.sample).toBe(5); expect(r.median_minutes).toBe(10);
  });

  it('counts on-time pickups only with at least three pickups, and a late one lowers it', async () => {
    const driver = await makeUser('tcp'); const ids: string[] = [];
    await api().patch('/api/me/profile').set(auth(driver)).send({ privacy: { show_transport_history: true } });
    for (let i = 0; i < 4; i++) { const shipper = await makeUser(`tcsh${i}`); const request = await makeRequest(shipper, { title: `On time ${i}` }); const journey = await makeJourney(driver); ids.push(await bookJourney(shipper, driver, request, journey)); }
    await pool.query(`UPDATE bookings SET pickup_confirmed_at = now() WHERE id = ANY($1::uuid[])`, [ids.slice(0, 2)]);
    expect((await trust(driver.username)).body.on_time).toBeNull();                 // two pickups is not enough
    await pool.query(`UPDATE bookings SET pickup_confirmed_at = now() WHERE id = $1`, [ids[2]]);
    await pool.query(`UPDATE bookings SET pickup_confirmed_at = now() + interval '30 days' WHERE id = $1`, [ids[3]]);
    expect((await trust(driver.username)).body.on_time).toEqual({ on_time: 3, picked_up: 4 });
  });

  it('is not available for unknown or blocking accounts', async () => {
    expect((await trust('nobody-here-xyz')).status).toBe(404);
    const a = await makeUser('tcl'); const b = await makeUser('tcm');
    await api().post(`/api/blocks/${b.id}`).set(auth(a)).send({});
    expect((await trust(a.username, b)).status).toBe(404);
  });
});
