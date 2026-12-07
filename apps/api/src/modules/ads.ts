import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { pool, tx } from '../db/pool.js';
import { HttpError, badRequest, conflict, notFound, wrap } from '../lib/errors.js';
import { optionalAuth, requireAuth } from '../lib/auth.js';
import { audit } from '../lib/audit.js';
import { checkText, setting } from '../lib/policy.js';
import { requirePlace } from '../lib/geo.js';
import { paymentProvider } from '../lib/payments.js';
import { thumbUrl, mediaUrl } from '../lib/views.js';
import { notify } from '../lib/notify.js';
import { assertDriverAllowed } from './trust.js';
import { assertOwnsMedia } from './content.js';
import { paymentView, refundPayment } from './payments.js';
import { requireAuthStaff } from './disputes.js';
import { videoUrls } from '../lib/video.js';

/**
 * Movers' ads. A mover (driver, delivery company or individual with a truck) prepays a budget, picks an area and dates, staff review the ad,
 * and it is shown with a "Sponsored" label to people near that area. Views and taps are charged at fixed rates; whatever is unspent is refunded.
 */
export const ads = Router();
const uuid = z.string().uuid();
const num = async (key: string, d: number) => Number(await setting(key, d));

async function rates() {
  return { cpm_cents: await num('ads.cpm_cents', 600), cpc_cents: await num('ads.cpc_cents', 60), min_budget_cents: await num('ads.min_budget_cents', 500), max_budget_cents: await num('ads.max_budget_cents', 100000), max_days: await num('ads.max_days', 31) };
}
const today = () => new Date().toISOString().slice(0, 10);
const viewerKey = (uid: string | null, ip: string | undefined) => (uid ? `u:${uid}` : `g:${crypto.createHash('sha256').update(ip ?? 'unknown').digest('hex').slice(0, 24)}`);

ads.get('/ads/rates', wrap(async (_req, res) => { res.json({ ...(await rates()), currency: 'CAD' }); }));

/** Rough size of the audience, so the advertiser can see what a budget buys before paying. Estimates only, and labelled as such. */
ads.get('/ads/estimate', requireAuth, wrap(async (req, res) => {
  const q = z.object({ city: z.string().min(2).max(80), radius_km: z.coerce.number().int().min(10).max(100).default(40), budget_cents: z.coerce.number().int().min(100).max(10_000_000).default(2500) }).parse(req.query);
  const r = await rates(); const pl = await requirePlace(q.city);
  const people = (await pool.query(`SELECT count(*)::int n FROM user_profiles up JOIN users u ON u.id=up.user_id WHERE u.status='active' AND up.location IS NOT NULL AND ST_DWithin(up.location, ST_SetSRID(ST_MakePoint($1,$2),4326)::geography, $3)`, [pl.lng, pl.lat, q.radius_km * 1000])).rows[0].n as number;
  const views = Math.round((q.budget_cents / r.cpm_cents) * 1000);
  res.json({ people_in_area: people, est_views: views, est_taps_low: Math.round(views * 0.01), est_taps_high: Math.round(views * 0.025), ...r });
}));

const createSchema = z.object({
  kind: z.enum(['trip', 'service', 'availability']), journey_id: uuid.optional(), service_id: uuid.optional(),
  headline: z.string().trim().min(3).max(60), body: z.string().trim().max(300).default(''), media_id: uuid.optional(), video_id: uuid.optional(), cta: z.enum(['message', 'view']).default('message'),
  city: z.string().trim().min(2).max(80), radius_km: z.number().int().min(10).max(100).default(40), audience: z.enum(['nearby', 'requesters']).default('nearby'),
  budget_cents: z.number().int().min(100), starts_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), ends_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

ads.post('/ads', requireAuth, wrap(async (req, res) => {
  const b = createSchema.parse(req.body); const me = req.user!.id; const prov = paymentProvider();
  if ((await setting('ads.enabled', true)) !== true) throw new HttpError(503, 'Ads are switched off right now', 'ads_disabled');
  if ((await setting('payments.enabled', true)) !== true) throw new HttpError(503, 'Card payments are switched off right now', 'payments_disabled');
  const r = await rates();
  if (b.budget_cents < r.min_budget_cents) throw badRequest(`The smallest budget is $${(r.min_budget_cents / 100).toFixed(2)}`);
  if (b.budget_cents > r.max_budget_cents) throw badRequest(`The largest budget is $${(r.max_budget_cents / 100).toFixed(2)}`);
  if (b.starts_on < today()) throw badRequest('The ad cannot start in the past');
  const days = Math.round((Date.parse(b.ends_on) - Date.parse(b.starts_on)) / 864e5) + 1;
  if (days < 1) throw badRequest('The end date must be on or after the start date');
  if (days > r.max_days) throw badRequest(`An ad can run for at most ${r.max_days} days`);
  if (b.kind === 'trip' && !b.journey_id) throw badRequest('Choose the trip to promote');
  if (b.kind === 'service' && !b.service_id) throw badRequest('Choose the service to promote');
  if (b.media_id && b.video_id) throw badRequest('An ad can have a photo or a video, not both');
  await checkText(b.headline); await checkText(b.body);
  await assertDriverAllowed(me);   // the same checks as posting a trip
  const place = await requirePlace(b.city);
  const made = await tx(async (c) => {
    if (b.kind === 'trip') { const j = (await c.query(`SELECT driver_id, status FROM journeys WHERE id=$1`, [b.journey_id])).rows[0]; if (!j || j.driver_id !== me) throw notFound('Trip'); if (!['open', 'full'].includes(j.status)) throw conflict('Only trips that have not left can be advertised'); }
    if (b.kind === 'service') { const s = (await c.query(`SELECT provider_id, status FROM transport_services WHERE id=$1`, [b.service_id])).rows[0]; if (!s || s.provider_id !== me) throw notFound('Service'); if (s.status !== 'active') throw conflict('Only active services can be advertised'); }
    if (b.media_id) await assertOwnsMedia(c, me, [b.media_id]);
    if (b.video_id) {
      const v = (await c.query(`SELECT owner_id, status, duration_s, bytes FROM videos WHERE id=$1`, [b.video_id])).rows[0];
      if (!v || v.owner_id !== me) throw notFound('Video');
      if (v.status !== 'ready') throw badRequest('Wait until your video has finished processing');
      const maxS = await num('ads.video_max_seconds', 30); const maxMb = await num('ads.video_max_mb', 100);
      if (v.duration_s === null || Number(v.duration_s) > maxS + 0.5) throw badRequest(`Ad videos can be at most ${maxS} seconds long`);
      if (v.bytes && Number(v.bytes) > maxMb * 1024 * 1024) throw badRequest(`Ad videos must be under ${maxMb} MB`);
    }
    const ad = (await c.query(
      `INSERT INTO ad_campaigns(owner_id,kind,journey_id,service_id,headline,body,image_media_id,video_id,cta,city,province,area,radius_km,audience,budget_cents,starts_on,ends_on)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$18,$8,$9,$10,ST_SetSRID(ST_MakePoint($11,$12),4326)::geography,$13,$14,$15,$16,$17) RETURNING id`,
      [me, b.kind, b.journey_id ?? null, b.service_id ?? null, b.headline, b.body, b.media_id ?? null, b.cta, place.city, place.province, place.lng, place.lat, b.radius_km, b.audience, b.budget_cents, b.starts_on, b.ends_on, b.video_id ?? null])).rows[0];
    const p = (await c.query(`INSERT INTO payments(kind,ad_id,payer_id,amount_cents,fee_cents,fee_scope,provider,description) VALUES ('ad',$1,$2,$3,$3,'ad',$4,$5) RETURNING *`, [ad.id, me, b.budget_cents, prov.name, `twiqo ad budget (${days} day${days === 1 ? '' : 's'})`])).rows[0];
    return { adId: ad.id as string, payment: p };
  });
  let payment = made.payment; let clientSecret: string | null;
  try {
    const pi = await prov.createPayment({ amountCents: payment.amount_cents, currency: payment.currency, feeCents: 0, destinationAccountId: null, idempotencyKey: `pay:${payment.id}`, description: payment.description, metadata: { twiqo_payment_id: payment.id, twiqo_ad_id: made.adId } });
    payment = (await pool.query('UPDATE payments SET provider_payment_id=$2 WHERE id=$1 RETURNING *', [payment.id, pi.id])).rows[0]; clientSecret = pi.clientSecret;
  } catch (e) {
    await pool.query(`UPDATE payments SET status='failed', failure_reason='Could not start the payment' WHERE id=$1 AND provider_payment_id IS NULL`, [payment.id]);
    await pool.query(`UPDATE ad_campaigns SET status='canceled', updated_at=now() WHERE id=$1 AND status='pending_payment'`, [made.adId]);
    console.error('ad payment failed', (e as Error).message); throw new HttpError(502, 'We could not start the payment. Please try again.', 'provider_error');
  }
  res.status(201).json({ ad_id: made.adId, payment: await paymentView(payment.id, me), client_secret: clientSecret, publishable_key: prov.publishableKey(), provider: prov.name });
}));

/** The playable video of ads, keyed by ad id (only videos that are ready). */
async function adVideos(rows: any[]): Promise<Map<string, { urls: any; duration_s: number | null }>> {
  const ids = rows.filter((r) => r.video_id).map((r) => r.video_id);
  const out = new Map<string, { urls: any; duration_s: number | null }>(); if (!ids.length) return out;
  const vs = (await pool.query(`SELECT id, provider, provider_video_id, duration_s FROM videos WHERE id = ANY($1::uuid[]) AND status='ready'`, [ids])).rows;
  for (const r of rows) { const v = vs.find((x) => x.id === r.video_id); if (v) out.set(r.id, { urls: videoUrls({ id: v.id, provider: v.provider, provider_video_id: v.provider_video_id }), duration_s: v.duration_s === null ? null : Number(v.duration_s) }); }
  return out;
}

// ---------------------------------------------------------------------------------------------- the advertiser's own ads
const mine = (r: any) => ({
  id: r.id, kind: r.kind, headline: r.headline, body: r.body, cta: r.cta, status: r.status, city: r.city, radius_km: r.radius_km, audience: r.audience, starts_on: r.starts_on, ends_on: r.ends_on,
  budget_cents: r.budget_cents, spent_cents: Math.min(r.budget_cents, Math.ceil(Number(r.spent_cents))), impressions: r.impressions, clicks: r.clicks, ended_reason: r.ended_reason, rejection_reason: r.rejection_reason,
  refunded_cents: r.refunded_cents, journey_id: r.journey_id, service_id: r.service_id, created_at: r.created_at, payment_id: r.payment_id ?? null,
});

ads.get('/ads', requireAuth, wrap(async (req, res) => {
  await settleEndedAds();
  const { rows } = await pool.query(`SELECT a.*, (SELECT id FROM payments p WHERE p.ad_id=a.id ORDER BY p.created_at DESC LIMIT 1) AS payment_id FROM ad_campaigns a WHERE a.owner_id=$1 AND a.status <> 'canceled' ORDER BY a.created_at DESC LIMIT 100`, [req.user!.id]);
  const vids = await adVideos(rows);
  const items = rows.map((r) => ({ ...mine(r), video: vids.get(r.id) ?? null }));
  const live = items.filter((i) => ['active', 'paused', 'ended', 'in_review'].includes(i.status));
  res.json({ items, totals: { spent_cents: live.reduce((n, i) => n + i.spent_cents, 0), budget_cents: live.reduce((n, i) => n + i.budget_cents, 0), impressions: live.reduce((n, i) => n + i.impressions, 0), clicks: live.reduce((n, i) => n + i.clicks, 0) } });
}));

ads.patch('/ads/:id', requireAuth, wrap(async (req, res) => {
  const id = uuid.parse(req.params.id); const me = req.user!.id;
  const b = z.object({ action: z.enum(['pause', 'resume', 'stop']) }).parse(req.body);
  await tx(async (c) => {
    const a = (await c.query('SELECT * FROM ad_campaigns WHERE id=$1 FOR NO KEY UPDATE', [id])).rows[0];
    if (!a || a.owner_id !== me) throw notFound('Ad');
    if (b.action === 'pause') { if (a.status !== 'active') throw conflict('Only a running ad can be paused'); await c.query(`UPDATE ad_campaigns SET status='paused', updated_at=now() WHERE id=$1`, [id]); }
    else if (b.action === 'resume') { if (a.status !== 'paused') throw conflict('Only a paused ad can be resumed'); await c.query(`UPDATE ad_campaigns SET status='active', updated_at=now() WHERE id=$1`, [id]); }
    else { if (!['active', 'paused', 'in_review'].includes(a.status)) throw conflict('This ad has already finished'); await c.query(`UPDATE ad_campaigns SET status='ended', ended_reason='stopped', updated_at=now() WHERE id=$1`, [id]); }
  });
  if (b.action === 'stop') await settleEndedAds();
  const row = (await pool.query('SELECT * FROM ad_campaigns WHERE id=$1', [id])).rows[0];
  res.json(mine(row));
}));

/** An ad that was never paid for can be dropped; one that is paid is stopped instead, which refunds what is unspent. */
ads.delete('/ads/:id', requireAuth, wrap(async (req, res) => {
  const id = uuid.parse(req.params.id); const me = req.user!.id;
  await tx(async (c) => {
    const a = (await c.query('SELECT * FROM ad_campaigns WHERE id=$1 FOR NO KEY UPDATE', [id])).rows[0];
    if (!a || a.owner_id !== me) throw notFound('Ad');
    if (a.status !== 'pending_payment') throw conflict('Only unpaid ads can be removed. Stop a running ad to get the unspent budget back.');
    await c.query(`UPDATE ad_campaigns SET status='canceled', updated_at=now() WHERE id=$1`, [id]);
    const p = (await c.query(`UPDATE payments SET status='canceled' WHERE ad_id=$1 AND status='requires_payment' RETURNING provider_payment_id`, [id])).rows[0];
    if (p?.provider_payment_id) await paymentProvider().cancelPayment(p.provider_payment_id).catch(() => undefined);
  });
  res.status(204).end();
}));

// ---------------------------------------------------------------------------------------------- showing ads
const SLOTS = ['feed', 'move', 'home'] as const;

/** One eligible ad for a place on screen, or null. Never the viewer's own, never blocked, never repeated within half an hour. */
ads.get('/ads/serve', optionalAuth, wrap(async (req, res) => {
  const q = z.object({ slot: z.enum(SLOTS).default('feed'), city: z.string().max(80).optional() }).parse(req.query);
  const viewer = req.user?.id ?? null; const key = viewerKey(viewer, req.ip);
  let pt: { lng: number; lat: number } | null = null;
  if (viewer) { const r = (await pool.query(`SELECT ST_X(location::geometry) AS lng, ST_Y(location::geometry) AS lat FROM user_profiles WHERE user_id=$1 AND location IS NOT NULL`, [viewer])).rows[0]; if (r) pt = { lng: r.lng, lat: r.lat }; }
  if (q.city) { try { pt = await requirePlace(q.city); } catch { /* unknown city: fall back to the member's own place */ } }
  if (!pt) return void res.json({ ad: null });
  const { rows } = await pool.query(
    `SELECT a.* FROM ad_campaigns a JOIN users ou ON ou.id=a.owner_id AND ou.status='active'
     WHERE a.status='active' AND a.starts_on <= current_date AND a.ends_on >= current_date AND a.spent_cents < a.budget_cents
       AND (a.video_id IS NULL OR EXISTS (SELECT 1 FROM videos vv WHERE vv.id=a.video_id AND vv.status='ready'))
       AND a.owner_id <> coalesce($1::uuid, '00000000-0000-0000-0000-000000000000')
       AND NOT EXISTS (SELECT 1 FROM blocks bl WHERE (bl.blocker_id=$1::uuid AND bl.blocked_id=a.owner_id) OR (bl.blocker_id=a.owner_id AND bl.blocked_id=$1::uuid))
       AND ST_DWithin(a.area, ST_SetSRID(ST_MakePoint($2,$3),4326)::geography, a.radius_km * 1000)
       AND (a.audience='nearby' OR ($1::uuid IS NOT NULL AND EXISTS (SELECT 1 FROM transport_requests r WHERE r.requester_id=$1::uuid AND r.created_at > now() - interval '30 days')))
       AND (a.kind <> 'trip' OR EXISTS (SELECT 1 FROM journeys j WHERE j.id=a.journey_id AND j.status='open' AND j.departure_at > now()))
       AND (a.kind <> 'service' OR EXISTS (SELECT 1 FROM transport_services s WHERE s.id=a.service_id AND s.status='active'))
       AND NOT EXISTS (SELECT 1 FROM ad_events e WHERE e.ad_id=a.id AND e.kind='impression' AND e.viewer_key=$4 AND e.created_at > now() - interval '30 minutes')
     ORDER BY random() LIMIT 1`, [viewer, pt.lng, pt.lat, key]);
  const a = rows[0]; if (!a) return void res.json({ ad: null });
  const cpm = await num('ads.cpm_cents', 600);
  await tx(async (c) => {
    await c.query(`INSERT INTO ad_events(ad_id,kind,viewer_key,slot) VALUES ($1,'impression',$2,$3)`, [a.id, key, q.slot]);
    await c.query(`UPDATE ad_campaigns SET impressions = impressions + 1, spent_cents = spent_cents + $2 WHERE id=$1`, [a.id, cpm / 1000]);
    await c.query(`UPDATE ad_campaigns SET status='ended', ended_reason='budget', updated_at=now() WHERE id=$1 AND status='active' AND spent_cents >= budget_cents`, [a.id]);
  });
  const o = (await pool.query(
    `SELECT u.id, u.username, pr.display_name, pr.verification_level, (SELECT storage_key FROM media_assets WHERE id = pr.avatar_media_id) AS avatar_key,
       (SELECT round(avg(rv.rating)::numeric,1) FROM reviews rv WHERE rv.reviewee_id=u.id AND rv.status='active' AND rv.revealed_at IS NOT NULL AND rv.role='transporter') AS rating_avg,
       (SELECT count(*) FROM bookings bk WHERE bk.transporter_id=u.id AND bk.status='completed')::int AS completed
     FROM users u JOIN user_profiles pr ON pr.user_id=u.id WHERE u.id=$1`, [a.owner_id])).rows[0];
  const img = a.image_media_id ? (await pool.query(`SELECT storage_key AS key FROM media_assets WHERE id=$1`, [a.image_media_id])).rows[0] : null;
  const vid = (await adVideos([a])).get(a.id) ?? null;
  const to = a.kind === 'trip' ? `/j/${a.journey_id}` : a.kind === 'service' ? `/s/${a.service_id}` : `/u/${o.username}`;
  res.json({ ad: {
    id: a.id, slot: q.slot, kind: a.kind, headline: a.headline, body: a.body, cta: a.cta, city: a.city, radius_km: a.radius_km,
    image_url: img ? mediaUrl(img.key) : null, video: vid, to, message_to: `/messages/new?to=${o.id}${a.kind === 'trip' ? `&subject_type=journey&subject_id=${a.journey_id}` : a.kind === 'service' ? `&subject_type=service&subject_id=${a.service_id}` : ''}`,
    advertiser: { id: o.id, username: o.username, display_name: o.display_name, avatar_url: o.avatar_key ? thumbUrl(o.avatar_key) : null, verified: o.verification_level === 'identity', rating_avg: o.rating_avg === null ? null : Number(o.rating_avg), completed: o.completed },
  } });
}));

/** Public ads library: every ad that is running now, plus those that ended in the last 90 days. No sign-in needed, for transparency. */
const LIBRARY_DAYS = 90;
ads.get('/ads/library', wrap(async (req, res) => {
  const q = z.object({ city: z.string().trim().max(80).optional(), q: z.string().trim().max(80).optional(), limit: z.coerce.number().int().min(1).max(100).default(40) }).parse(req.query);
  const like = q.q ? `%${q.q.replace(/[%_\\]/g, '')}%` : null;
  const { rows } = await pool.query(
    `SELECT a.*, pr.display_name, pr.verification_level, u.username,
            (a.status='active' AND a.starts_on <= current_date AND a.ends_on >= current_date AND a.spent_cents < a.budget_cents) AS running
     FROM ad_campaigns a JOIN users u ON u.id=a.owner_id AND u.status='active' JOIN user_profiles pr ON pr.user_id=u.id
     WHERE a.status IN ('active','ended') AND a.starts_on <= current_date
       AND (a.status='active' OR a.updated_at > now() - ($1 || ' days')::interval)
       AND ($2::text IS NULL OR lower(a.city) = lower($2))
       AND ($3::text IS NULL OR a.headline ILIKE $3 OR pr.display_name ILIKE $3 OR a.city ILIKE $3)
     ORDER BY running DESC, a.starts_on DESC LIMIT $4`, [String(LIBRARY_DAYS), q.city ?? null, like, q.limit]);
  const vids = await adVideos(rows);
  res.json({ retention_days: LIBRARY_DAYS, items: rows.map((r) => ({ id: r.id, kind: r.kind, headline: r.headline, body: r.body, city: r.city, radius_km: r.radius_km, starts_on: r.starts_on, ends_on: r.ends_on, running: r.running,
    format: vids.has(r.id) ? 'video' : r.image_media_id ? 'image' : 'text', advertiser: { username: r.username, display_name: r.display_name, verified: r.verification_level === 'identity' } })) });
}));

/** Results for one ad, for its owner: totals, per-day views and taps, and where it showed. */
ads.get('/ads/:id/stats', requireAuth, wrap(async (req, res) => {
  const id = uuid.parse(req.params.id); await settleEndedAds();
  const a = (await pool.query(`SELECT * FROM ad_campaigns WHERE id=$1 AND owner_id=$2 AND status <> 'canceled'`, [id, req.user!.id])).rows[0];
  if (!a) throw notFound('Ad');
  const daily = (await pool.query(
    `SELECT d::date AS day, count(e.id) FILTER (WHERE e.kind='impression')::int AS views, count(e.id) FILTER (WHERE e.kind='click')::int AS taps
     FROM generate_series($2::date, LEAST($3::date, current_date), '1 day') d
     LEFT JOIN ad_events e ON e.ad_id=$1 AND e.created_at::date = d::date GROUP BY d ORDER BY d`, [id, a.starts_on, a.ends_on])).rows;
  const slots = (await pool.query(`SELECT coalesce(slot,'feed') AS slot, count(*)::int AS views FROM ad_events WHERE ad_id=$1 AND kind='impression' GROUP BY 1 ORDER BY 2 DESC`, [id])).rows;
  const m = mine(a); const vids = await adVideos([a]);
  res.json({ ad: { ...m, video: vids.get(a.id) ?? null }, daily, slots, tap_rate: m.impressions ? Math.round((m.clicks / m.impressions) * 1000) / 10 : null });
}));

/** A tap on an ad. Only signed-in members are counted, once per ten minutes each, never for the advertiser, and charged at the per-tap rate. */
ads.post('/ads/:id/click', requireAuth, wrap(async (req, res) => {
  const id = uuid.parse(req.params.id); const viewer = req.user?.id ?? null; const key = viewerKey(viewer, req.ip);
  const cpc = await num('ads.cpc_cents', 60);
  const counted = await tx(async (c) => {
    const a = (await c.query(`SELECT * FROM ad_campaigns WHERE id=$1 FOR NO KEY UPDATE`, [id])).rows[0];
    if (!a || a.status !== 'active' || a.owner_id === viewer) return false;
    if ((await c.query(`SELECT 1 FROM ad_events WHERE ad_id=$1 AND kind='click' AND viewer_key=$2 AND created_at > now() - interval '10 minutes'`, [id, key])).rowCount) return false;
    await c.query(`INSERT INTO ad_events(ad_id,kind,viewer_key) VALUES ($1,'click',$2)`, [id, key]);
    await c.query(`UPDATE ad_campaigns SET clicks = clicks + 1, spent_cents = spent_cents + $2 WHERE id=$1`, [id, cpc]);
    await c.query(`UPDATE ad_campaigns SET status='ended', ended_reason='budget', updated_at=now() WHERE id=$1 AND status='active' AND spent_cents >= budget_cents`, [id]);
    return true;
  });
  res.json({ counted });
}));

// ---------------------------------------------------------------------------------------------- ending ads and refunding what is unspent
/** Close ads whose dates have passed, then refund the unspent part of every finished ad exactly once. Safe to run often and from several servers. */
export async function settleEndedAds(): Promise<number> {
  await pool.query(`UPDATE ad_campaigns SET status='ended', ended_reason='dates', updated_at=now() WHERE status IN ('active','paused') AND ends_on < current_date`);
  const { rows } = await pool.query(`SELECT id, owner_id, budget_cents, spent_cents, headline FROM ad_campaigns WHERE status IN ('ended','rejected') AND settled_at IS NULL ORDER BY updated_at LIMIT 50`);
  let n = 0;
  for (const a of rows) {
    const claimed = await tx(async (c) => (await c.query(`UPDATE ad_campaigns SET settled_at=now() WHERE id=$1 AND settled_at IS NULL RETURNING id`, [a.id])).rowCount === 1);
    if (!claimed) continue;
    const unspent = a.budget_cents - Math.min(a.budget_cents, Math.ceil(Number(a.spent_cents)));
    try {
      const p = (await pool.query(`SELECT id FROM payments WHERE ad_id=$1 AND status IN ('succeeded','partially_refunded')`, [a.id])).rows[0];
      if (p && unspent > 0) {
        await refundPayment(p.id, { amountCents: unspent, reason: 'Unspent ad budget', source: 'cancellation', initiatedBy: null });
        await pool.query('UPDATE ad_campaigns SET refunded_cents=$2 WHERE id=$1', [a.id, unspent]);
        await notify(pool, { userId: a.owner_id, type: 'payment_update', targetType: 'ad', targetId: a.id, data: { event: 'ad_refund', amount_cents: unspent } }).catch(() => undefined);
      }
      n++;
    } catch (e) {
      await pool.query(`UPDATE ad_campaigns SET settled_at=NULL WHERE id=$1`, [a.id]);   // try again next time
      console.error('ad refund failed', a.id, (e as Error).message);
    }
  }
  return n;
}

// ---------------------------------------------------------------------------------------------- staff review
ads.get('/admin/ads', requireAuthStaff(), wrap(async (req, res) => {
  const status = z.enum(['in_review', 'active', 'paused', 'ended', 'rejected']).optional().parse(req.query.status);
  const { rows } = await pool.query(
    `SELECT a.*, u.username, pr.display_name, (SELECT count(*)::int FROM bookings bk WHERE bk.transporter_id=a.owner_id AND bk.status='completed') AS completed
     FROM ad_campaigns a JOIN users u ON u.id=a.owner_id JOIN user_profiles pr ON pr.user_id=a.owner_id WHERE a.status NOT IN ('pending_payment','canceled') AND ($1::text IS NULL OR a.status=$1)
     ORDER BY (a.status='in_review') DESC, a.created_at DESC LIMIT 100`, [status ?? null]);
  const vids = await adVideos(rows);
  res.json({ items: rows.map((r) => ({ ...mine(r), video: vids.get(r.id) ?? null, username: r.username, display_name: r.display_name, advertiser_completed: r.completed })) });
}));
ads.post('/admin/ads/:id/review', requireAuthStaff(), wrap(async (req, res) => {
  const id = uuid.parse(req.params.id); const b = z.object({ decision: z.enum(['approve', 'reject', 'pause']), reason: z.string().trim().min(3).max(300).optional() }).parse(req.body);
  if (b.decision !== 'approve' && !b.reason) throw badRequest('Give a reason');
  const owner = await tx(async (c) => {
    const a = (await c.query('SELECT * FROM ad_campaigns WHERE id=$1 FOR NO KEY UPDATE', [id])).rows[0]; if (!a) throw notFound('Ad');
    if (b.decision === 'approve') { if (a.status !== 'in_review') throw conflict('Only ads in review can be approved'); await c.query(`UPDATE ad_campaigns SET status='active', reviewed_by=$2, reviewed_at=now(), updated_at=now() WHERE id=$1`, [id, req.user!.id]); }
    else if (b.decision === 'reject') { if (!['in_review', 'active', 'paused'].includes(a.status)) throw conflict('This ad cannot be rejected now'); await c.query(`UPDATE ad_campaigns SET status='rejected', rejection_reason=$3, reviewed_by=$2, reviewed_at=now(), updated_at=now() WHERE id=$1`, [id, req.user!.id, b.reason]); }
    else { if (a.status !== 'active') throw conflict('Only running ads can be paused'); await c.query(`UPDATE ad_campaigns SET status='paused', rejection_reason=$3, updated_at=now() WHERE id=$1`, [id, req.user!.id, b.reason]); }
    await audit(c, req.user!.id, `ad.${b.decision}`, 'ad', id, null, { reason: b.reason ?? null }, req.ip ?? null);
    await notify(c, { userId: a.owner_id, type: 'payment_update', targetType: 'ad', targetId: id, data: { event: `ad_${b.decision}`, reason: b.reason ?? null } });
    return a.owner_id as string;
  });
  void owner;
  if (b.decision === 'reject') await settleEndedAds();   // a rejected ad gets the whole budget back
  res.json(mine((await pool.query('SELECT * FROM ad_campaigns WHERE id=$1', [id])).rows[0]));
}));
