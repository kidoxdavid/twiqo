import { describe, expect, it } from 'vitest';
import { api, auth, bookJourney, makeJourney, makeRequest, makeUser } from './helpers.js';
import { pool } from '../src/db/pool.js';
import { sendUpdateNudges } from '../src/lib/updates.js';

/** One finished delivery for `driver`, with `updates` transit posts, reviewed by the sender with `kept`. */
async function delivery(driver: any, updates: number, kept?: 'yes' | 'some' | 'no', journey?: any) {
  const shipper = await makeUser('ush', 'Toronto'); const request = await makeRequest(shipper);
  const jr = journey ?? await makeJourney(driver);
  const id = await bookJourney(shipper, driver, request, jr);
  const b = (await api().get(`/api/bookings/${id}`).set(auth(shipper))).body;
  await api().post(`/api/bookings/${id}/pickup`).set(auth(driver)).send({ pin: b.pins.pickup });
  for (let i = 0; i < updates; i++) await api().post(`/api/bookings/${id}/transit`).set(auth(driver)).send({ note: `Update ${i + 1}` });
  await api().post(`/api/bookings/${id}/deliver`).set(auth(driver)).send({ pin: b.pins.delivery });
  await api().post(`/api/bookings/${id}/complete`).set(auth(shipper));
  if (kept) expect((await api().post(`/api/bookings/${id}/reviews`).set(auth(shipper)).send({ rating: 5, kept_updated: kept })).status).toBe(201);
  return { id, shipper };
}
const profile = async (u: any) => (await api().get(`/api/users/${u.username}`)).body.driver_updates;

describe('drivers who keep senders posted', () => {
  it('earns the badge from real activity, not before, and a sender answer builds a communication score', async () => {
    const d = await makeUser('kpd', 'Toronto');
    await delivery(d, 2, 'yes'); await delivery(d, 3, 'yes');
    expect((await profile(d)).keeps_posted).toBe(false);            // two deliveries is not enough yet
    await delivery(d, 2, 'yes');
    const p = await profile(d);
    expect(p).toMatchObject({ keeps_posted: true, delivered: 3, with_updates: 3, comm_score: 5 });
    const j = await makeJourney(d);
    const list = (await api().get('/api/transport/journeys')).body.items;
    expect(list.find((x: any) => x.id === j.id).driver.keeps_posted).toBe(true);
  });

  it('does not give the badge to a driver who delivers but stays quiet', async () => {
    const d = await makeUser('qtd', 'Toronto');
    await delivery(d, 0, 'no'); await delivery(d, 0, 'some'); await delivery(d, 1, 'no');
    const p = await profile(d);
    expect(p.keeps_posted).toBe(false); expect(p.with_updates).toBe(0); expect(p.comm_score).toBe(1.7);
  });

  it('only counts "kept you updated" when the sender reviews the driver, and the answer must be valid', async () => {
    const d = await makeUser('kvd', 'Toronto'); const { id, shipper } = await delivery(d, 1);
    expect((await api().post(`/api/bookings/${id}/reviews`).set(auth(shipper)).send({ rating: 5, kept_updated: 'maybe' })).status).toBe(400);
    expect((await api().post(`/api/bookings/${id}/reviews`).set(auth(d)).send({ rating: 5, kept_updated: 'yes' })).status).toBe(201);
    expect((await pool.query(`SELECT kept_updated FROM reviews WHERE booking_id=$1 AND reviewer_id=$2`, [id, d.id])).rows[0].kept_updated).toBeNull();
  });

  it('lists a badge holder first when price is the same, but never ahead of a cheaper trip', async () => {
    const good = await makeUser('rkg', 'Toronto'); await delivery(good, 2); await delivery(good, 2); await delivery(good, 2);
    const plain = await makeUser('rkp', 'Toronto');
    const jp = await makeJourney(plain, { price_cents: 4100 }); const jg = await makeJourney(good, { price_cents: 4100 }); const cheap = await makeJourney(plain, { price_cents: 4000 });
    const ids = (await api().get('/api/transport/journeys?sort=price&limit=50')).body.items.map((x: any) => x.id) as string[];
    expect(ids.indexOf(cheap.id)).toBeLessThan(ids.indexOf(jg.id));
    expect(ids.indexOf(jg.id)).toBeLessThan(ids.indexOf(jp.id));
  });
});

describe('reminders to post an update', () => {
  async function live() {
    const driver = await makeUser('nud', 'Toronto'); const shipper = await makeUser('nsh', 'Toronto');
    const id = await bookJourney(shipper, driver, await makeRequest(shipper), await makeJourney(driver));
    const b = (await api().get(`/api/bookings/${id}`).set(auth(shipper))).body;
    await api().post(`/api/bookings/${id}/pickup`).set(auth(driver)).send({ pin: b.pins.pickup });
    return { driver, shipper, id };
  }
  const open = async () => { await pool.query(`INSERT INTO platform_settings(key,value,description) VALUES ('updates.quiet_start_hour','0','x'),('updates.quiet_end_hour','0','x') ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value`); };
  const reminders = async (u: any) => (await pool.query(`SELECT count(*)::int n FROM notifications WHERE user_id=$1 AND type='update_reminder'`, [u.id])).rows[0].n;

  it('waits, nudges once the driver goes quiet, spaces them out and stops at the cap', async () => {
    await open(); const { driver, id } = await live();
    await sendUpdateNudges(); expect(await reminders(driver)).toBe(0);                          // just picked up: too soon
    await pool.query(`UPDATE bookings SET pickup_confirmed_at = now() - interval '60 minutes' WHERE id=$1`, [id]);
    await sendUpdateNudges(); expect(await reminders(driver)).toBe(1);
    await sendUpdateNudges(); expect(await reminders(driver)).toBe(1);                          // not again straight away
    await pool.query(`UPDATE bookings SET last_nudge_at = now() - interval '100 minutes', pickup_confirmed_at = now() - interval '3 hours' WHERE id=$1`, [id]);
    await sendUpdateNudges(); expect(await reminders(driver)).toBe(2);
    await pool.query(`UPDATE bookings SET last_nudge_at = now() - interval '300 minutes' WHERE id=$1`, [id]);
    await sendUpdateNudges(); expect(await reminders(driver)).toBe(2);                          // capped at two
  });

  it('does not nudge a driver who just posted, and shows the sender-facing progress on the booking', async () => {
    await open(); const { driver, shipper, id } = await live();
    await pool.query(`UPDATE bookings SET pickup_confirmed_at = now() - interval '60 minutes' WHERE id=$1`, [id]);
    await api().post(`/api/bookings/${id}/transit`).set(auth(driver)).send({ note: 'On the highway' });
    await sendUpdateNudges(); expect(await reminders(driver)).toBe(0);
    const b = (await api().get(`/api/bookings/${id}`).set(auth(shipper))).body;
    expect(b.updates).toMatchObject({ count: 1, stale: false });
  });

  it('stays quiet during quiet hours and when the driver turned the reminders off', async () => {
    const hour = Number(new Intl.DateTimeFormat('en-CA', { hour: 'numeric', hourCycle: 'h23', timeZone: 'America/Toronto' }).format(new Date()));
    await pool.query(`INSERT INTO platform_settings(key,value,description) VALUES ('updates.quiet_start_hour',$1,'x'),('updates.quiet_end_hour',$2,'x') ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value`, [JSON.stringify(hour), JSON.stringify((hour + 1) % 24)]);
    const a = await live(); await pool.query(`UPDATE bookings SET pickup_confirmed_at = now() - interval '2 hours' WHERE id=$1`, [a.id]);
    await sendUpdateNudges(); expect(await reminders(a.driver)).toBe(0);                      // inside the quiet window
    await open(); const b = await live();
    await pool.query(`UPDATE bookings SET pickup_confirmed_at = now() - interval '2 hours' WHERE id=$1`, [b.id]);
    await api().put('/api/me/notification-preferences').set(auth(b.driver)).send({ type: 'update_reminder', enabled: false });
    await sendUpdateNudges(); expect(await reminders(b.driver)).toBe(0);
  });
});
