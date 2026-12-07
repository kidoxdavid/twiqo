import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { api, auth, bookJourney, makeRequest, makeJourney, makeStaff, makeUser, type TestUser } from './helpers.js';
import { pool } from '../src/db/pool.js';
import { FakePaymentProvider, paymentProvider } from '../src/lib/payments.js';
import { runHousekeeping } from '../src/lib/jobs.js';

const fake = () => paymentProvider() as FakePaymentProvider;
beforeAll(async () => { await pool.query(`UPDATE fee_rules SET percent_bps=1000, fixed_cents=0, min_cents=NULL, max_cents=NULL WHERE scope IN ('product_sale','transport_booking')`); });
afterAll(async () => { await pool.query(`UPDATE fee_rules SET percent_bps=0, fixed_cents=0 WHERE scope IN ('product_sale','transport_booking')`); });

async function driverReady(name = 'hdr') {
  const u = await makeUser(name);
  await api().post('/api/payments/account/onboarding').set(auth(u)); await api().post('/api/payments/fake/onboarding/complete').set(auth(u));
  return u;
}
const view = async (u: TestUser, id: string) => (await api().get(`/api/bookings/${id}`).set(auth(u))).body;
async function booked(ready = true) {
  const shipper = await makeUser('hsh', 'Toronto'); const driver = ready ? await driverReady() : await makeUser('hdr');
  const bid = await bookJourney(shipper, driver, await makeRequest(shipper), await makeJourney(driver), 10000);
  return { shipper, driver, bid };
}
async function paid(shipper: TestUser, bid: string) {
  const c = (await api().post('/api/payments/checkout').set(auth(shipper)).send({ booking_id: bid })).body;
  await api().post('/api/payments/fake/pay').set(auth(shipper)).send({ payment_id: c.payment.id });
  return c.payment.id as string;
}
async function deliver(shipper: TestUser, driver: TestUser, bid: string) {
  const pins = (await view(shipper, bid)).pins;
  expect((await api().post(`/api/bookings/${bid}/pickup`).set(auth(driver)).send({ pin: pins.pickup })).status).toBe(200);
  expect((await api().post(`/api/bookings/${bid}/deliver`).set(auth(driver)).send({ pin: pins.delivery })).status).toBe(200);
}
const flow = async (pid: string) => (await pool.query('SELECT funds_flow, released_at, transfer_id FROM payments WHERE id=$1', [pid])).rows[0];

describe('held transport payments', () => {
  it('hides the PIN until the sender pays, then shows it', async () => {
    const { shipper, driver, bid } = await booked();
    const v = await view(shipper, bid);
    expect(v.pins).toBeNull(); expect(v.pay_required).toBe(true);
    const pids = await paid(shipper, bid);
    const after = await view(shipper, bid);
    expect(after.pins.pickup).toMatch(/^\d{4}$/); expect(after.pay_required).toBe(false); expect(after.funds).toBe('held');
    expect((await view(driver, bid)).funds).toBe('held');
    expect((await flow(pids)).funds_flow).toBe('held');
  });

  it('pays are held: no transfer to the driver until the sender confirms receipt', async () => {
    const { shipper, driver, bid } = await booked(); const pid = await paid(shipper, bid);
    expect(fake().created.at(-1)?.held).toBe(true);
    await deliver(shipper, driver, bid);
    const before = fake().transfers.length;
    expect((await flow(pid)).released_at).toBeNull();
    expect((await api().post(`/api/bookings/${bid}/complete`).set(auth(shipper))).status).toBe(200);
    const f = await flow(pid);
    expect(f.released_at).not.toBeNull(); expect(f.transfer_id).toMatch(/^tr_fake_/);
    expect(fake().transfers.length).toBe(before + 1);
    expect(fake().transfers.at(-1)?.amountCents).toBe(9000);      // 10000 minus 10% twiqo fee
    expect((await view(driver, bid)).funds).toBe('released');
    expect((await api().get('/api/payments/earnings').set(auth(driver))).body.net_cents).toBe(9000);
  });

  it('auto-releases after the wait if the sender does nothing, once', async () => {
    const { shipper, driver, bid } = await booked(); const pid = await paid(shipper, bid); await deliver(shipper, driver, bid);
    expect((await view(shipper, bid)).release_at).not.toBeNull();
    expect((await api().get('/api/payments/earnings').set(auth(driver))).body.pending_release_cents).toBe(9000);
    await pool.query(`UPDATE bookings SET delivered_at = now() - interval '3 days' WHERE id=$1`, [bid]);
    await runHousekeeping(); await runHousekeeping();
    expect((await flow(pid)).released_at).not.toBeNull();
    expect(fake().transfers.filter((t) => t.paymentId && t.key === `release:${pid}`).length).toBe(1);
  });

  it('an open dispute blocks the release until staff release it', async () => {
    const { shipper, driver, bid } = await booked(); const pid = await paid(shipper, bid); await deliver(shipper, driver, bid);
    const d = await api().post('/api/disputes').set(auth(shipper)).send({ booking_id: bid, reason: 'damaged', description: 'The tires arrived damaged and scratched.' });
    expect(d.status).toBe(201);
    await pool.query(`UPDATE bookings SET delivered_at = now() - interval '5 days' WHERE id=$1`, [bid]);
    await runHousekeeping();
    expect((await flow(pid)).released_at).toBeNull();
    const admin = await makeStaff('admin');
    const held = await api().get('/api/admin/payments/held').set(auth(admin));
    expect(held.body.items.some((i: any) => i.id === pid && i.disputed)).toBe(true);
    expect((await api().post(`/api/admin/payments/${pid}/release`).set(auth(admin))).status).toBe(409);   // still disputed
  });

  it('cancelling before pickup refunds the held payment with no transfer to reverse', async () => {
    const { shipper, driver, bid } = await booked(); await paid(shipper, bid);
    expect((await api().post(`/api/bookings/${bid}/cancel`).set(auth(driver)).send({ reason: 'Van broke down' })).status).toBe(200);
    const r = fake().refunds.at(-1)!;
    expect(r.hasTransfer).toBe(false); expect(r.amountCents).toBe(10000);
    expect((await view(shipper, bid)).payment_status).toBe('refunded');
  });

  it('a failed transfer is retried by housekeeping', async () => {
    const { shipper, driver, bid } = await booked(); const pid = await paid(shipper, bid); await deliver(shipper, driver, bid);
    fake().failNextTransfer = true;
    await api().post(`/api/bookings/${bid}/complete`).set(auth(shipper));
    expect((await flow(pid)).released_at).toBeNull();
    await runHousekeeping();
    expect((await flow(pid)).released_at).not.toBeNull();
  });

  it('old behaviour when the driver cannot take cards: PIN is shown and no card gate applies', async () => {
    const { shipper, bid } = await booked(false);
    const v = await view(shipper, bid);
    expect(v.pins.pickup).toMatch(/^\d{4}$/); expect(v.pay_required).toBe(false);
  });
});
