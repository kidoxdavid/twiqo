import { Router } from 'express';
import { z } from 'zod';
import { pool, tx } from '../db/pool.js';
import { forbidden, notFound, wrap, conflict } from '../lib/errors.js';
import { optionalAuth, requireAuth } from '../lib/auth.js';
import { checkText } from '../lib/policy.js';
import { mediaUrl, thumbUrl } from '../lib/views.js';

export const business = Router();

const ROLES = ['owner', 'manager', 'listing_manager', 'customer_support', 'delivery_coordinator'] as const;
/** Which business roles may do what. Keep in one place so it is easy to audit. */
export const BUSINESS_CAPS: Record<string, string[]> = {
  owner: ['manage_team', 'edit_profile', 'manage_listings', 'support', 'delivery'],
  manager: ['manage_team', 'edit_profile', 'manage_listings', 'support', 'delivery'],
  listing_manager: ['manage_listings'],
  customer_support: ['support'],
  delivery_coordinator: ['delivery'],
};

export async function businessRole(businessId: string, userId: string): Promise<string | null> {
  const { rows } = await pool.query('SELECT role FROM business_members WHERE business_id=$1 AND user_id=$2', [businessId, userId]);
  return rows[0]?.role ?? null;
}
export async function can(businessId: string, userId: string, cap: string) {
  const r = await businessRole(businessId, userId);
  return !!r && BUSINESS_CAPS[r].includes(cap);
}

business.post('/businesses', requireAuth, wrap(async (req, res) => {
  const b = z.object({
    name: z.string().trim().min(2).max(80), slug: z.string().toLowerCase().regex(/^[a-z0-9-]{3,40}$/),
    description: z.string().max(2000).optional(), category: z.string().max(60).optional(),
    city: z.string().optional(), province: z.string().length(2).optional(),
    contact_email: z.string().email().optional(), phone: z.string().max(30).optional(), service_radius_km: z.number().int().min(0).max(5000).optional(),
  }).parse(req.body);
  await checkText(b.name); await checkText(b.description);
  const row = await tx(async (c) => {
    const r = await c.query(
      `INSERT INTO businesses(owner_id,name,slug,description,category,city,province,contact_email,phone,service_radius_km) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [req.user!.id, b.name, b.slug, b.description ?? null, b.category ?? null, b.city ?? null, b.province ?? null, b.contact_email ?? null, b.phone ?? null, b.service_radius_km ?? null])
      .catch((e) => { if (e.code === '23505') throw conflict('That business URL is taken'); throw e; });
    await c.query(`INSERT INTO business_members(business_id,user_id,role) VALUES ($1,$2,'owner')`, [r.rows[0].id, req.user!.id]);
    return r.rows[0];
  });
  res.status(201).json(row);
}));

/** Discovery list for the Explore hub: active businesses, most followed first. */
business.get('/businesses', optionalAuth, wrap(async (req, res) => {
  const q = z.object({ limit: z.coerce.number().int().min(1).max(30).default(8), city: z.string().trim().max(60).optional() }).parse(req.query);
  const { rows } = await pool.query(
    `SELECT b.id, b.name, b.slug, b.category, b.city, b.province, b.follower_count, b.verification_status,
       (SELECT storage_key FROM media_assets WHERE id=b.logo_media_id) AS logo_key,
       (SELECT count(*) FROM listings l WHERE l.business_id=b.id AND l.status='active')::int AS listing_count
     FROM businesses b WHERE b.status='active' AND ($2::text IS NULL OR b.city ILIKE $2)
     ORDER BY b.follower_count DESC, b.created_at DESC LIMIT $1`, [q.limit, q.city ?? null]);
  res.json({ items: rows.map((r) => ({ id: r.id, name: r.name, slug: r.slug, category: r.category, city: r.city, province: r.province, followers: r.follower_count, verified: r.verification_status === 'verified', listing_count: r.listing_count, logo_url: r.logo_key ? thumbUrl(r.logo_key) : null })) });
}));

business.get('/businesses/:slug', optionalAuth, wrap(async (req, res) => {
  const { rows } = await pool.query(
    `SELECT b.*, (SELECT storage_key FROM media_assets WHERE id=b.logo_media_id) AS logo_key, (SELECT storage_key FROM media_assets WHERE id=b.cover_media_id) AS cover_key,
       (SELECT count(*) FROM listings l WHERE l.business_id=b.id AND l.status='active')::int AS listing_count,
       EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=$2 AND f.target_type='business' AND f.target_id=b.id) AS i_follow
     FROM businesses b WHERE b.slug=$1 AND b.status='active'`, [req.params.slug, req.user?.id ?? null]);
  const r = rows[0];
  if (!r) throw notFound('Business');
  const myRole = req.user ? await businessRole(r.id, req.user.id) : null;
  // A delivery promise is only shown when the business really has an active delivery service on twiqo.
  const dl = (await pool.query(`SELECT count(*)::int AS n, max(service_radius_km)::int AS radius, (array_agg(service_city ORDER BY service_radius_km DESC))[1] AS city FROM transport_services WHERE business_id=$1 AND status='active'`, [r.id])).rows[0];
  const st = (await pool.query(
    `SELECT (SELECT round(avg(rating)::numeric,1)::float FROM reviews WHERE reviewee_id=$2 AND status='active') AS rating,
            (SELECT count(*)::int FROM reviews WHERE reviewee_id=$2 AND status='active') AS review_count,
            (SELECT count(*)::int FROM orders o JOIN listings l ON l.id=o.listing_id WHERE l.business_id=$1 AND o.status='completed') AS sales`, [r.id, r.owner_id])).rows[0];
  const ow = (await pool.query('SELECT username FROM users WHERE id=$1', [r.owner_id])).rows[0];
  res.json({ owner_id: r.owner_id, owner_username: ow?.username ?? null, stats: { rating: st.rating, review_count: st.review_count, sales: st.sales }, since: r.created_at, delivery: dl.n > 0 ? { services: dl.n, city: dl.city, radius_km: dl.radius } : null, id: r.id, name: r.name, slug: r.slug, description: r.description, category: r.category, city: r.city, province: r.province,
    verification_status: r.verification_status, follower_count: r.follower_count, listing_count: r.listing_count,
    contact_email: r.contact_email, phone: r.phone, service_radius_km: r.service_radius_km,
    logo_url: r.logo_key ? mediaUrl(r.logo_key) : null, cover_url: r.cover_key ? mediaUrl(r.cover_key) : null,
    viewer: { following: r.i_follow, role: myRole } });
}));

business.patch('/businesses/:id', requireAuth, wrap(async (req, res) => {
  const id = z.string().uuid().parse(req.params.id);
  if (!(await can(id, req.user!.id, 'edit_profile'))) throw forbidden();
  const b = z.object({ name: z.string().trim().min(2).max(80), description: z.string().max(2000).nullable(), category: z.string().max(60).nullable(),
    contact_email: z.string().email().nullable(), phone: z.string().max(30).nullable(), service_radius_km: z.number().int().min(0).max(5000).nullable(),
    logo_media_id: z.string().uuid().nullable(), cover_media_id: z.string().uuid().nullable() }).partial().parse(req.body);
  await checkText(b.name); await checkText(b.description);
  const sets: string[] = []; const vals: unknown[] = [id];
  for (const [k, v] of Object.entries(b)) { vals.push(v); sets.push(`${k} = $${vals.length}`); }
  if (!sets.length) return res.json({ ok: true });
  await pool.query(`UPDATE businesses SET ${sets.join(', ')} WHERE id = $1`, vals);
  res.json({ ok: true });
}));

business.get('/businesses/:id/members', requireAuth, wrap(async (req, res) => {
  const id = z.string().uuid().parse(req.params.id);
  if (!(await businessRole(id, req.user!.id))) throw forbidden();
  const { rows } = await pool.query(`SELECT u.id, u.username, p.display_name, m.role FROM business_members m JOIN users u ON u.id=m.user_id JOIN user_profiles p ON p.user_id=u.id WHERE m.business_id=$1 ORDER BY m.created_at`, [id]);
  res.json({ items: rows });
}));

business.put('/businesses/:id/members/:username', requireAuth, wrap(async (req, res) => {
  const id = z.string().uuid().parse(req.params.id);
  const { role } = z.object({ role: z.enum(ROLES) }).parse(req.body);
  if (!(await can(id, req.user!.id, 'manage_team'))) throw forbidden();
  if (role === 'owner') throw forbidden('Ownership cannot be assigned here');
  const u = await pool.query(`SELECT id FROM users WHERE username=$1 AND status='active'`, [req.params.username]);
  if (!u.rows[0]) throw notFound('User');
  const existing = await businessRole(id, u.rows[0].id);
  if (existing === 'owner') throw forbidden('The owner role cannot be changed');
  await pool.query(`INSERT INTO business_members(business_id,user_id,role) VALUES ($1,$2,$3) ON CONFLICT (business_id,user_id) DO UPDATE SET role = EXCLUDED.role`, [id, u.rows[0].id, role]);
  res.status(204).end();
}));

business.delete('/businesses/:id/members/:username', requireAuth, wrap(async (req, res) => {
  const id = z.string().uuid().parse(req.params.id);
  if (!(await can(id, req.user!.id, 'manage_team'))) throw forbidden();
  const u = await pool.query(`SELECT id FROM users WHERE username=$1`, [req.params.username]);
  if (!u.rows[0]) throw notFound('User');
  if ((await businessRole(id, u.rows[0].id)) === 'owner') throw forbidden('The owner cannot be removed');
  await pool.query(`DELETE FROM business_members WHERE business_id=$1 AND user_id=$2`, [id, u.rows[0].id]);
  res.status(204).end();
}));

business.get('/me/businesses', requireAuth, wrap(async (req, res) => {
  const { rows } = await pool.query(`SELECT b.id, b.name, b.slug, m.role FROM business_members m JOIN businesses b ON b.id=m.business_id WHERE m.user_id=$1 AND b.status='active'`, [req.user!.id]);
  res.json({ items: rows });
}));

// ---- the one-page "hub" a business owner lands on: what needs me, how am I doing, what to do next ----------
business.get('/businesses/:id/hub', requireAuth, wrap(async (req, res) => {
  const id = z.string().uuid().parse(req.params.id); const days = z.coerce.number().int().min(7).max(90).default(30).parse(req.query.days ?? 30);
  if (!(await businessRole(id, req.user!.id))) throw forbidden();
  const d = String(days);
  const kpi = (await pool.query(
    `WITH ls AS (SELECT id FROM listings WHERE business_id=$1)
     SELECT
      (SELECT count(*)::int FROM analytics_events a WHERE a.name='view' AND a.target_id IN (SELECT id FROM ls) AND a.created_at > now() - ($2||' days')::interval) AS views,
      (SELECT count(*)::int FROM analytics_events a WHERE a.name='view' AND a.target_id IN (SELECT id FROM ls) AND a.created_at <= now() - ($2||' days')::interval AND a.created_at > now() - ($2||' days')::interval * 2) AS views_prev,
      (SELECT count(*)::int FROM offers o WHERE o.listing_id IN (SELECT id FROM ls) AND o.created_at > now() - ($2||' days')::interval) AS offers,
      (SELECT count(*)::int FROM offers o WHERE o.listing_id IN (SELECT id FROM ls) AND o.created_at <= now() - ($2||' days')::interval AND o.created_at > now() - ($2||' days')::interval * 2) AS offers_prev,
      (SELECT count(*)::int FROM orders o WHERE o.listing_id IN (SELECT id FROM ls) AND o.status='completed' AND o.completed_at > now() - ($2||' days')::interval) AS sales,
      (SELECT count(*)::int FROM orders o WHERE o.listing_id IN (SELECT id FROM ls) AND o.status='completed' AND o.completed_at <= now() - ($2||' days')::interval AND o.completed_at > now() - ($2||' days')::interval * 2) AS sales_prev,
      (SELECT coalesce(sum(total_cents),0)::int FROM orders o WHERE o.listing_id IN (SELECT id FROM ls) AND o.status='completed' AND o.completed_at > now() - ($2||' days')::interval) AS revenue_cents,
      (SELECT count(*)::int FROM follows f WHERE f.target_type='business' AND f.target_id=$1 AND f.created_at > now() - ($2||' days')::interval) AS new_followers,
      (SELECT follower_count FROM businesses WHERE id=$1) AS followers`, [id, d])).rows[0];
  const daily = (await pool.query(
    `SELECT g::date AS day, coalesce(v.n,0)::int AS views FROM generate_series(current_date - ($2::int - 1), current_date, '1 day') g
     LEFT JOIN (SELECT created_at::date AS day, count(*) n FROM analytics_events WHERE name='view' AND target_id IN (SELECT id FROM listings WHERE business_id=$1) AND created_at > now() - ($2||' days')::interval GROUP BY 1) v ON v.day=g::date ORDER BY g`, [id, days])).rows;
  const listings = (await pool.query(
    `SELECT l.id, l.title, l.status, l.price_cents, l.expires_at,
       (SELECT count(*)::int FROM analytics_events a WHERE a.name='view' AND a.target_id=l.id AND a.created_at > now() - ($2||' days')::interval) AS views,
       (SELECT count(*)::int FROM offers o WHERE o.listing_id=l.id AND o.created_at > now() - ($2||' days')::interval) AS offers
     FROM listings l WHERE l.business_id=$1 AND l.status IN ('active','reserved','pending_review','expired','rejected')
     ORDER BY (l.status='expired') DESC, l.expires_at ASC LIMIT 50`, [id, d])).rows;
  const att = (await pool.query(
    `WITH ls AS (SELECT id FROM listings WHERE business_id=$1)
     SELECT (SELECT count(*)::int FROM offers o WHERE o.listing_id IN (SELECT id FROM ls) AND o.status='pending') AS offers_waiting,
            (SELECT count(*)::int FROM orders o WHERE o.listing_id IN (SELECT id FROM ls) AND o.status='agreed') AS orders_open,
            (SELECT count(*)::int FROM listings l WHERE l.business_id=$1 AND (l.status='expired' OR (l.status='active' AND l.expires_at < now() + interval '7 days')))  AS expiring,
            (SELECT count(*)::int FROM listings l WHERE l.business_id=$1 AND l.status='pending_review') AS in_review`, [id])).rows[0];
  res.json({ days, kpi, daily, listings, attention: att });
}));
