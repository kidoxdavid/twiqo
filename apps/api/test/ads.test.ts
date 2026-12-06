import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { api, auth, makeJourney, makeStaff, makeUser, ymd } from './helpers.js';
import { pool } from '../src/db/pool.js';
import { settleEndedAds } from '../src/modules/ads.js';

const body = (over: Record<string, unknown> = {}) => ({ kind: 'availability', headline: 'Pickup truck free this Saturday', body: 'Furniture and small moves.', city: 'Regina', radius_km: 40, budget_cents: 2500, starts_on: ymd(0), ends_on: ymd(2), ...over });
async function paidAd(owner: any, over: Record<string, unknown> = {}) {
  const r = await api().post('/api/ads').set(auth(owner)).send(body(over)); expect(r.status).toBe(201);
  const pay = await api().post('/api/payments/fake/pay').set(auth(owner)).send({ payment_id: r.body.payment.id }); expect(pay.body.status).toBe('succeeded');
  return r.body.ad_id as string;
}
const mineOf = async (u: any, id: string) => (await api().get('/api/ads').set(auth(u))).body.items.find((x: any) => x.id === id);

describe('movers ads', () => {
  it('publishes rates and an estimate, and checks the form', async () => {
    const u = await makeUser('adr', 'Regina');
    const rates = await api().get('/api/ads/rates'); expect(rates.body.cpm_cents).toBe(600); expect(rates.body.min_budget_cents).toBe(500);
    const est = await api().get('/api/ads/estimate').set(auth(u)).query({ city: 'Regina', radius_km: 40, budget_cents: 3000 });
    expect(est.body.est_views).toBe(5000); expect(est.body.est_taps_high).toBeGreaterThan(est.body.est_taps_low); expect(est.body.people_in_area).toBeGreaterThanOrEqual(1);
    expect((await api().post('/api/ads').send(body())).status).toBe(401);
    expect((await api().post('/api/ads').set(auth(u)).send(body({ budget_cents: 300 }))).status).toBe(400);          // below the minimum
    expect((await api().post('/api/ads').set(auth(u)).send(body({ budget_cents: 9_000_000 }))).status).toBe(400);    // above the maximum
    expect((await api().post('/api/ads').set(auth(u)).send(body({ starts_on: ymd(-1) }))).status).toBe(400);         // in the past
    expect((await api().post('/api/ads').set(auth(u)).send(body({ ends_on: ymd(60) }))).status).toBe(400);           // too long
    expect((await api().post('/api/ads').set(auth(u)).send(body({ kind: 'trip' }))).status).toBe(400);               // no trip chosen
  });

  it('only promotes your own trip', async () => {
    const d = await makeUser('adt', 'Regina'); const other = await makeUser('ado', 'Regina');
    const j = await makeJourney(d, { origin_city: 'Regina', dest_city: 'Saskatoon', waypoints: [], departure_at: new Date(Date.now() + 3 * 864e5).toISOString() });
    expect((await api().post('/api/ads').set(auth(other)).send(body({ kind: 'trip', journey_id: j.id }))).status).toBe(404);
    expect((await api().post('/api/ads').set(auth(d)).send(body({ kind: 'trip', journey_id: j.id }))).status).toBe(201);
  });

  it('goes live only after payment and staff approval, charges views and taps, and refunds the unspent budget', async () => {
    const owner = await makeUser('adm', 'Regina'); const viewer = await makeUser('adv', 'Regina'); const staff = await makeStaff('admin');
    const id = await paidAd(owner);
    expect((await mineOf(owner, id)).status).toBe('in_review');
    expect((await api().get('/api/ads/serve').set(auth(viewer)).query({ slot: 'feed' })).body.ad?.id).not.toBe(id);   // not shown before approval
    expect((await api().post(`/api/admin/ads/${id}/review`).set(auth(viewer)).send({ decision: 'approve' })).status).toBe(403);
    expect((await api().post(`/api/admin/ads/${id}/review`).set(auth(staff)).send({ decision: 'approve' })).status).toBe(200);
    const s1 = await api().get('/api/ads/serve').set(auth(viewer)).query({ slot: 'feed' });
    expect(s1.body.ad.id).toBe(id); expect(s1.body.ad.to).toBe(`/u/${owner.username}`); expect(s1.body.ad.advertiser.id).toBe(owner.id);
    expect(JSON.stringify(s1.body)).not.toMatch(/email/);
    expect((await api().get('/api/ads/serve').set(auth(viewer)).query({ slot: 'feed' })).body.ad?.id).not.toBe(id);     // not repeated within half an hour
    expect((await api().get('/api/ads/serve').set(auth(owner)).query({ slot: 'feed' })).body.ad?.id).not.toBe(id);      // never to the advertiser
    expect((await api().post(`/api/ads/${id}/click`)).status).toBe(401);                                                  // taps are counted for signed-in members only
    expect((await api().post(`/api/ads/${id}/click`).set(auth(viewer))).body.counted).toBe(true);
    expect((await api().post(`/api/ads/${id}/click`).set(auth(viewer))).body.counted).toBe(false);                      // once per ten minutes
    expect((await api().post(`/api/ads/${id}/click`).set(auth(owner))).body.counted).toBe(false);                       // never the advertiser
    const m = await mineOf(owner, id); expect(m.impressions).toBe(1); expect(m.clicks).toBe(1); expect(m.spent_cents).toBe(61);   // 0.6c view + 60c tap, rounded up
    expect((await api().patch(`/api/ads/${id}`).set(auth(viewer)).send({ action: 'pause' })).status).toBe(404);
    expect((await api().patch(`/api/ads/${id}`).set(auth(owner)).send({ action: 'pause' })).body.status).toBe('paused');
    expect((await api().get('/api/ads/serve').set(auth(await makeUser('adw', 'Regina'))).query({ slot: 'feed' })).body.ad?.id).not.toBe(id);   // paused ads are not shown
    await api().patch(`/api/ads/${id}`).set(auth(owner)).send({ action: 'resume' });
    const stop = await api().patch(`/api/ads/${id}`).set(auth(owner)).send({ action: 'stop' });
    expect(stop.body.status).toBe('ended'); expect(stop.body.ended_reason).toBe('stopped');
    const done = await mineOf(owner, id); expect(done.refunded_cents).toBe(2500 - 61);
    const pay = (await pool.query(`SELECT status, refunded_cents FROM payments WHERE ad_id=$1`, [id])).rows[0]; expect(pay.refunded_cents).toBe(2439); expect(pay.status).toBe('partially_refunded');
    expect(await settleEndedAds()).toBeGreaterThanOrEqual(0);   // running again changes nothing
    expect((await pool.query(`SELECT refunded_cents FROM payments WHERE ad_id=$1`, [id])).rows[0].refunded_cents).toBe(2439);
  });

  it('refunds everything when staff reject an ad, and ends an ad when its budget is used up', async () => {
    const owner = await makeUser('adj', 'Regina'); const staff = await makeStaff('admin'); const v = await makeUser('adk', 'Regina');
    const id = await paidAd(owner);
    expect((await api().post(`/api/admin/ads/${id}/review`).set(auth(staff)).send({ decision: 'reject' })).status).toBe(400);   // needs a reason
    const rej = await api().post(`/api/admin/ads/${id}/review`).set(auth(staff)).send({ decision: 'reject', reason: 'Not about moving things' });
    expect(rej.body.status).toBe('rejected');
    expect((await pool.query(`SELECT status, refunded_cents FROM payments WHERE ad_id=$1`, [id])).rows[0]).toMatchObject({ status: 'refunded', refunded_cents: 2500 });
    const small = await paidAd(owner, { budget_cents: 500 });
    await api().post(`/api/admin/ads/${small}/review`).set(auth(staff)).send({ decision: 'approve' });
    await pool.query(`UPDATE ad_campaigns SET spent_cents = 499.7 WHERE id=$1`, [small]);
    expect((await api().get('/api/ads/serve').set(auth(v)).query({ slot: 'move' })).body.ad?.id).toBe(small);   // the last view uses up the budget
    const after = await mineOf(owner, small); expect(after.status).toBe('ended'); expect(after.ended_reason).toBe('budget'); expect(after.spent_cents).toBe(500);
  });

  it('lets an unpaid ad be removed, and ends ads whose dates have passed', async () => {
    const owner = await makeUser('adu', 'Regina');
    const r = await api().post('/api/ads').set(auth(owner)).send(body());
    expect((await api().delete(`/api/ads/${r.body.ad_id}`).set(auth(owner))).status).toBe(204);
    const id = await paidAd(owner); const staff = await makeStaff('admin');
    await api().post(`/api/admin/ads/${id}/review`).set(auth(staff)).send({ decision: 'approve' });
    expect((await api().delete(`/api/ads/${id}`).set(auth(owner))).status).toBe(409);   // paid ads are stopped, not deleted
    await pool.query(`UPDATE ad_campaigns SET starts_on = current_date - 5, ends_on = current_date - 1 WHERE id=$1`, [id]);
    await settleEndedAds();
    const m = await mineOf(owner, id); expect(m.status).toBe('ended'); expect(m.ended_reason).toBe('dates'); expect(m.refunded_cents).toBe(2500);
  });

  it('carries one short ready video, and refuses long, unfinished, foreign or double-media ones', async () => {
    const owner = await makeUser('adv1', 'Regina'); const other = await makeUser('adv2', 'Regina'); const viewer = await makeUser('adv3', 'Regina'); const staff = await makeStaff('admin');
    const mk = async (uid: string, status: string, dur: number | null) => (await pool.query(`INSERT INTO videos(owner_id,provider,provider_video_id,status,duration_s) VALUES ($1,'local',NULL,$2,$3) RETURNING id`, [uid, status, dur])).rows[0].id as string;
    const ok = await mk(owner.id, 'ready', 18); const long = await mk(owner.id, 'ready', 45); const wait = await mk(owner.id, 'processing', null); const theirs = await mk(other.id, 'ready', 10);
    const post = (v: string, extra: Record<string, unknown> = {}) => api().post('/api/ads').set(auth(owner)).send(body({ video_id: v, ...extra }));
    expect((await post(long)).status).toBe(400); expect((await post(wait)).status).toBe(400); expect((await post(theirs)).status).toBe(404);
    expect((await post(ok, { media_id: crypto.randomUUID() })).status).toBe(400);
    const r = await post(ok); expect(r.status).toBe(201);
    await api().post('/api/payments/fake/pay').set(auth(owner)).send({ payment_id: r.body.payment.id });
    const mine1 = await mineOf(owner, r.body.ad_id); expect(mine1.video.duration_s).toBe(18);
    await api().post(`/api/admin/ads/${r.body.ad_id}/review`).set(auth(staff)).send({ decision: 'approve' });
    const s = await api().get('/api/ads/serve').set(auth(viewer)).query({ slot: 'feed' });
    expect(s.body.ad.id).toBe(r.body.ad_id); expect(s.body.ad.video.duration_s).toBe(18); expect(s.body.ad.image_url).toBeNull();
    const adm = await api().get('/api/admin/ads').set(auth(staff)).query({ status: 'active' }); expect(adm.body.items.find((x: any) => x.id === r.body.ad_id).video.duration_s).toBe(18);
  });
});
