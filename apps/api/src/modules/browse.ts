import { Router } from 'express';
import { updateHabits } from '../lib/updates.js';
import { z } from 'zod';
import { pool } from '../db/pool.js';
import { optionalAuth, requireAuth } from '../lib/auth.js';
import { wrap } from '../lib/errors.js';
import { setting } from '../lib/policy.js';
import { hydrateRequests } from '../lib/hydrate.js';
import { requirePlace } from '../lib/geo.js';
import { driverTrust, missingDriverRequirements } from './trust.js';

/** The screens built around "open requests" and "drivers": a browse list with tabs, a driver directory, and a driver go-live checklist. */
export const browse = Router();
const off = (c?: string) => (c ? Math.max(0, parseInt(Buffer.from(c, 'base64url').toString(), 10) || 0) : 0);
const cursorOf = (n: number) => Buffer.from(String(n)).toString('base64url');

const LIVE = `r.status='open' AND r.visibility='public' AND r.pickup_to >= current_date
  AND EXISTS (SELECT 1 FROM users ou WHERE ou.id=r.requester_id AND ou.status='active')
  AND ($1::uuid IS NULL OR (r.requester_id <> $1::uuid AND NOT EXISTS (SELECT 1 FROM blocks bl WHERE (bl.blocker_id=$1::uuid AND bl.blocked_id=r.requester_id) OR (bl.blocker_id=r.requester_id AND bl.blocked_id=$1::uuid))))`;

browse.get('/browse/requests', optionalAuth, wrap(async (req, res) => {
  const q = z.object({
    tab: z.enum(['for_you', 'near', 'all', 'intercity']).default('all'), city: z.string().max(80).optional(), radius_km: z.coerce.number().min(5).max(500).default(80),
    sort: z.enum(['soonest', 'newest', 'budget', 'fewest_offers']).default('soonest'), limit: z.coerce.number().int().min(1).max(50).default(20), cursor: z.string().optional(),
  }).parse(req.query);
  const viewer = req.user?.id ?? null; const p: unknown[] = [viewer]; const add = (v: unknown) => { p.push(v); return `$${p.length}`; };
  const where = [LIVE];
  let showing = 'All open requests';
  if (q.tab === 'intercity') { where.push(`lower(r.origin_city) <> lower(r.dest_city)`); showing = 'Between cities'; }
  if (q.tab === 'near' || q.tab === 'for_you') {
    // "Near me" uses the chosen city, else the member's own; "For you" also uses the cities of trips they have posted.
    let city = q.city ?? null;
    if (!city && viewer) city = (await pool.query('SELECT city FROM user_profiles WHERE user_id=$1', [viewer])).rows[0]?.city ?? null;
    const pts: { lng: number; lat: number }[] = [];
    if (city) { try { pts.push(await requirePlace(city)); } catch { /* unknown city: treated as no location */ } }
    if (q.tab === 'for_you' && viewer) {
      const js = (await pool.query(`SELECT DISTINCT origin_city, dest_city FROM journeys WHERE driver_id=$1 AND status IN ('open','full') AND departure_at >= now()`, [viewer])).rows;
      for (const j of js) for (const c of [j.origin_city, j.dest_city]) { try { pts.push(await requirePlace(c)); } catch { /* skip */ } }
    }
    if (!pts.length) showing = q.tab === 'near' ? 'All open requests (choose a city to see ones near you)' : 'All open requests';
    else {
      const radius = add(q.radius_km * 1000);
      where.push(`(${pts.map((pt) => { const g = `ST_SetSRID(ST_MakePoint(${add(pt.lng)}::float8,${add(pt.lat)}::float8),4326)::geography`; return `ST_DWithin(r.origin, ${g}, ${radius}) OR ST_DWithin(r.dest, ${g}, ${radius})`; }).join(' OR ')})`);
      showing = q.tab === 'near' ? `Within ${q.radius_km} km of ${city ?? 'you'}` : 'On or near your routes';
    }
  }
  const order = { soonest: 'r.pickup_from, r.id', newest: 'r.created_at DESC, r.id', budget: 'r.budget_cents DESC NULLS LAST, r.id', fewest_offers: 'offer_count, r.pickup_from, r.id' }[q.sort]; const o = off(q.cursor);
  const { rows } = await pool.query(
    `SELECT r.id, (SELECT count(*) FROM offers x WHERE x.request_id=r.id AND x.status IN ('pending','countered'))::int AS offer_count, (r.pickup_from <= current_date + 3) AS soon
     FROM transport_requests r WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT ${q.limit + 1} OFFSET ${o}`, p);
  const page = rows.slice(0, q.limit); const map = await hydrateRequests(page.map((r) => r.id), viewer);
  res.json({ showing, items: page.map((r) => ({ ...map.get(r.id), offer_count: r.offer_count, soon: r.soon })), next_cursor: rows.length > q.limit ? cursorOf(o + q.limit) : null });
}));

/** Drivers with a trip coming up. Only public facts: name, badges, rating, completed deliveries, next trip. Never documents or contact details. */
browse.get('/drivers', optionalAuth, wrap(async (req, res) => {
  const q = z.object({ from: z.string().max(80).optional(), to: z.string().max(80).optional(), verified: z.enum(['1', 'true']).optional(), limit: z.coerce.number().int().min(1).max(50).default(20), cursor: z.string().optional() }).parse(req.query);
  const viewer = req.user?.id ?? null; const p: unknown[] = [viewer]; const add = (v: unknown) => { p.push(v); return `$${p.length}`; };
  const where = [`j.status IN ('open','full') AND j.departure_at >= now()`, `u.status='active'`,
    `($1::uuid IS NULL OR NOT EXISTS (SELECT 1 FROM blocks bl WHERE (bl.blocker_id=$1::uuid AND bl.blocked_id=j.driver_id) OR (bl.blocker_id=j.driver_id AND bl.blocked_id=$1::uuid)))`];
  if (q.from) { const pl = await requirePlace(q.from); where.push(`ST_DWithin(j.route, ST_SetSRID(ST_MakePoint(${add(pl.lng)}::float8,${add(pl.lat)}::float8),4326)::geography, 60000)`); }
  if (q.to) { const pl = await requirePlace(q.to); where.push(`ST_DWithin(j.route, ST_SetSRID(ST_MakePoint(${add(pl.lng)}::float8,${add(pl.lat)}::float8),4326)::geography, 60000)`); }
  if (q.verified) where.push(`pr.identity_verified_at IS NOT NULL`);
  const o = off(q.cursor);
  const { rows } = await pool.query(
    `SELECT DISTINCT ON (j.driver_id) j.driver_id, u.username, pr.display_name, pr.city, pr.province,
       j.id AS journey_id, j.origin_city, j.dest_city, j.departure_at, j.price_cents, j.price_type, j.vehicle_type,
       (SELECT round(avg(rv.rating)::numeric,2) FROM reviews rv WHERE rv.reviewee_id=j.driver_id AND rv.status='active' AND rv.revealed_at IS NOT NULL AND rv.role='transporter') AS rating_avg,
       (SELECT count(*) FROM reviews rv WHERE rv.reviewee_id=j.driver_id AND rv.status='active' AND rv.revealed_at IS NOT NULL AND rv.role='transporter')::int AS rating_count,
       (SELECT count(*) FROM bookings b WHERE b.transporter_id=j.driver_id AND b.status='completed')::int AS completed
     FROM journeys j JOIN users u ON u.id=j.driver_id JOIN user_profiles pr ON pr.user_id=j.driver_id
     WHERE ${where.join(' AND ')} ORDER BY j.driver_id, j.departure_at`, p);
  rows.sort((a, b) => (b.completed - a.completed) || (+a.departure_at - +b.departure_at));
  const habits = await updateHabits(rows.map((r) => r.driver_id));
  rows.sort((a, b) => (b.completed - a.completed) || (Number(!!habits.get(b.driver_id)?.keeps_posted) - Number(!!habits.get(a.driver_id)?.keeps_posted)) || (+a.departure_at - +b.departure_at));
  const page = rows.slice(o, o + q.limit);
  const items = await Promise.all(page.map(async (r) => {
    const t = await driverTrust(r.driver_id);
    return {
      id: r.driver_id, username: r.username, display_name: r.display_name, city: r.city, province: r.province, rating_avg: r.rating_avg === null ? null : Number(r.rating_avg), rating_count: r.rating_count, completed: r.completed, keeps_posted: !!habits.get(r.driver_id)?.keeps_posted,
      trust: { identity: t.identity, licence: t.licence, registration: t.registration, insurance: t.insurance },
      next_trip: { id: r.journey_id, origin_city: r.origin_city, dest_city: r.dest_city, departure_at: r.departure_at, price_cents: r.price_cents, price_type: r.price_type, vehicle_type: r.vehicle_type },
    };
  }));
  res.json({ items, next_cursor: rows.length > o + q.limit ? cursorOf(o + q.limit) : null });
}));

/** The go-live checklist for someone who wants to carry things: what is done, what is waiting for review, what is left. */
browse.get('/me/driver-readiness', requireAuth, wrap(async (req, res) => {
  const me = req.user!.id;
  const required = ['identity', ...(await setting<string[]>('transport.required_documents', ['drivers_licence'])), ...((await setting('transport.require_payout_account', true)) === true ? ['payout_account'] : [])];
  const enforced = (await setting('transport.require_verified_driver', false)) === true;
  const missing = await missingDriverRequirements(me);
  const pending = new Set((await pool.query(`SELECT DISTINCT kind FROM driver_documents WHERE user_id=$1 AND status='pending'`, [me])).rows.map((r) => r.kind as string));
  const rejected = new Set((await pool.query(`SELECT DISTINCT d.kind FROM driver_documents d WHERE d.user_id=$1 AND d.status='rejected' AND NOT EXISTS (SELECT 1 FROM driver_documents d2 WHERE d2.user_id=$1 AND d2.kind=d.kind AND d2.status IN ('pending','approved'))`, [me])).rows.map((r) => r.kind as string));
  const label: Record<string, string> = { identity: 'Verify your identity', drivers_licence: "Upload your driver's licence", vehicle_registration: 'Upload your vehicle registration', insurance: 'Upload your insurance', payout_account: 'Set up your payout account' };
  const steps: { key: string; label: string; state: string }[] = required.map((k) => ({ key: k, label: label[k] ?? k, state: !missing.includes(k) ? 'done' : pending.has(k) ? 'in_review' : rejected.has(k) ? 'needs_attention' : 'todo' }));
  const hasTrip = Number((await pool.query(`SELECT count(*)::int n FROM journeys WHERE driver_id=$1 AND status IN ('open','full') AND departure_at >= now()`, [me])).rows[0].n) > 0;
  steps.push({ key: 'trip', label: 'Post your first trip', state: hasTrip ? 'done' : 'todo' });
  const ready = steps.filter((s) => s.key !== 'trip').every((s) => s.state === 'done');
  const awaiting = Number((await pool.query(`SELECT (SELECT count(*) FROM journeys WHERE driver_id=$1 AND status='awaiting_verification') + (SELECT count(*) FROM transport_services WHERE provider_id=$1 AND status='awaiting_verification') AS n`, [me])).rows[0].n);
  res.json({ steps, ready, enforced, done: steps.filter((s) => s.state === 'done').length, total: steps.length, can_post_trip: true, goes_live: !enforced || ready, awaiting_trips: awaiting, verified_driver: ready });
}));
