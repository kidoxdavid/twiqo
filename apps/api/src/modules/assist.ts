import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool.js';
import { requireAuth } from '../lib/auth.js';
import { wrap } from '../lib/errors.js';
import { setting } from '../lib/policy.js';
import { requirePlace } from '../lib/geo.js';
import { trackPool } from '../lib/analytics.js';

/**
 * Suggestions that help people finish a form correctly. They are advice, never decisions: every number says what it is based on and how many
 * real records it came from, and falls back to a plainly labelled, admin-configurable baseline when twiqo has too little history to learn from.
 * No outside AI service is involved; the same endpoints can later be backed by a model without changing the screens that use them.
 */
export const assist = Router();

const km = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const R = 6371, r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
const pct = (sorted: number[], p: number) => { if (!sorted.length) return 0; const i = (sorted.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i); return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo); };
const round50 = (c: number) => Math.round(c / 50) * 50;

const priceBody = z.object({
  origin_city: z.string().min(2).max(80), dest_city: z.string().min(2).max(80),
  weight_kg: z.number().min(0.1).max(30000), quantity: z.number().int().min(1).max(500).default(1),
  fragile: z.boolean().optional(), needs_loading_help: z.boolean().optional(),
});

assist.post('/assist/transport-price', requireAuth, wrap(async (req, res) => {
  const b = priceBody.parse(req.body);
  const [o, d] = await Promise.all([requirePlace(b.origin_city), requirePlace(b.dest_city)]);
  const road = Number(await setting('transport.road_factor', 1.2));
  const distance = Math.max(5, Math.round(km(o, d) * road));
  const need = Number(await setting('assist.min_comparables', 5));
  const totalKg = b.weight_kg * b.quantity;
  // 1. This route: completed moves within 100 km of both ends, in a similar weight band (the most trustworthy signal, and the one the original price guidance used).
  const route = (await pool.query(
    `SELECT b.agreed_cents FROM bookings b JOIN transport_requests r ON r.id = b.request_id
      WHERE b.status = 'completed' AND b.agreed_cents > 0 AND b.completed_at > now() - interval '12 months'
        AND ST_DWithin(r.origin, ST_SetSRID(ST_MakePoint($1::float8,$2::float8),4326)::geography, 100000) AND ST_DWithin(r.dest, ST_SetSRID(ST_MakePoint($3::float8,$4::float8),4326)::geography, 100000)
        AND r.weight_kg * r.quantity BETWEEN $5::float8 * 0.5 AND $5::float8 * 2`, [o.lng, o.lat, d.lng, d.lat, totalKg])).rows.map((x: any) => Number(x.agreed_cents)).sort((a: number, c: number) => a - c);
  if (route.length >= need) {
    const low = Math.round(pct(route, 0.25)), mid = Math.round(pct(route, 0.5)), high = Math.round(pct(route, 0.75));
    void trackPool({ name: 'quote_requested', userId: req.user!.id, props: { basis: 'route_history', comparable: route.length } });
    return void res.json({ suggested_cents: mid, low_cents: low, high_cents: Math.max(high, mid), distance_km: distance, basis: 'route_history', comparable_bookings: route.length,
      explanation: `Based on ${route.length} completed moves on this route in the last 12 months. A starting point, not a rule: you and the driver agree the price.` });
  }
  // 2. All twiqo history: what comparable loads actually cost per km (agreed prices of bookings that were not cancelled, last 180 days)
  const hist = (await pool.query(
    `SELECT bk.agreed_cents::float / GREATEST(5, ST_Distance(r.origin::geography, r.dest::geography) / 1000 * $1) AS per_km
       FROM bookings bk JOIN transport_requests r ON r.id = bk.request_id
      WHERE bk.status <> 'cancelled' AND bk.created_at > now() - interval '180 days' AND r.weight_kg * r.quantity BETWEEN $2 AND $3
        AND ST_Distance(r.origin::geography, r.dest::geography) > 5000`, [road, totalKg / 4, totalKg * 4])).rows.map((x: any) => Number(x.per_km)).sort((a: number, c: number) => a - c);
  const handling = (b.needs_loading_help ? 1.15 : 1) * (b.fragile ? 1.1 : 1);
  let perKm: number, lowKm: number, highKm: number, basis: 'history' | 'baseline';
  if (hist.length >= need) { basis = 'history'; perKm = pct(hist, 0.5); lowKm = pct(hist, 0.25); highKm = pct(hist, 0.75); }
  else { basis = 'baseline'; perKm = Number(await setting('transport.baseline_cents_per_km', 18)); lowKm = perKm * 0.8; highKm = perKm * 1.25;
    const weightFactor = Math.min(3, 1 + Math.max(0, totalKg - 25) / 200); perKm *= weightFactor; lowKm *= weightFactor; highKm *= weightFactor; }
  const floor = Number(await setting('transport.min_fee_cents', 2500));
  const price = (r: number) => Math.max(floor, round50(r * distance * handling));
  void trackPool({ name: 'quote_requested', userId: req.user!.id, props: { basis, comparable: hist.length } });
  res.json({ suggested_cents: price(perKm), low_cents: price(lowKm), high_cents: Math.max(price(highKm), price(perKm)), distance_km: distance, basis, comparable_bookings: hist.length,
    explanation: basis === 'history' ? `Based on ${hist.length} comparable bookings on twiqo. A starting point, not a rule: you and the driver agree the price.`
      : 'An estimate from distance and weight, because twiqo does not have enough comparable bookings yet. A starting point, not a rule: you and the driver agree the price.' });
}));

const listingBody = z.object({ title: z.string().trim().min(3).max(120), description: z.string().max(4000).optional() });

assist.post('/assist/listing', requireAuth, wrap(async (req, res) => {
  const b = listingBody.parse(req.body);
  const need = Number(await setting('assist.min_comparables', 5));
  const words = [...new Set(b.title.toLowerCase().match(/[a-z]{4,}/g) ?? [])].slice(0, 6);
  const sim = (await pool.query(
    `SELECT c.id, c.name, c.slug, count(*)::int AS hits, max(similarity(l.title, $1)) AS best
       FROM listings l JOIN categories c ON c.id = l.category_id
      WHERE c.is_active AND NOT c.is_restricted AND l.status IN ('active','sold','reserved') AND l.title % $1
      GROUP BY c.id HAVING count(*) >= 2 OR max(similarity(l.title, $1)) >= 0.5 ORDER BY hits DESC, best DESC LIMIT 3`, [b.title])).rows;
  const named = words.length ? (await pool.query(
    `SELECT id, name, slug FROM categories WHERE is_active AND NOT is_restricted AND EXISTS (SELECT 1 FROM unnest($1::text[]) w WHERE lower(name) LIKE '%' || w || '%') LIMIT 3`, [words])).rows : [];
  const seen = new Set<string>(); const categories: any[] = [];
  for (const r of sim) if (!seen.has(r.id)) { seen.add(r.id); categories.push({ id: r.id, name: r.name, slug: r.slug, reason: r.hits === 1 ? '1 similar listing is in this category' : `${r.hits} similar listings are in this category` }); }
  for (const r of named) if (!seen.has(r.id)) { seen.add(r.id); categories.push({ id: r.id, name: r.name, slug: r.slug, reason: 'The category name matches your title' }); }
  const prices = (await pool.query(
    `SELECT price_cents FROM listings WHERE title % $1 AND price_type <> 'free' AND price_cents > 0 AND status IN ('active','sold') AND created_at > now() - interval '120 days' AND similarity(title, $1) > 0.3 ORDER BY price_cents`, [b.title])).rows.map((x: any) => Number(x.price_cents));
  const price = prices.length >= need ? { low_cents: Math.round(pct(prices, 0.25)), median_cents: Math.round(pct(prices, 0.5)), high_cents: Math.round(pct(prices, 0.75)), comparable_listings: prices.length,
    explanation: `Based on ${prices.length} similar listings on twiqo in the last 4 months. Price it for the condition you describe.` } : null;
  res.json({ categories: categories.slice(0, 3), price, comparable_listings: prices.length, note: price ? undefined : 'Not enough similar listings yet to suggest a price.' });
}));

// ---- sentence to draft shipment -------------------------------------------------------------------------------------------------------
import { parseRequest } from '../lib/parseRequest.js';
let placeCache: { at: number; rows: { city: string; province: string }[] } | null = null;
const knownPlaces = async () => {
  if (placeCache && Date.now() - placeCache.at < 10 * 60_000) return placeCache.rows;
  const rows = (await pool.query(`SELECT city, province FROM places`)).rows; placeCache = { at: Date.now(), rows }; return rows;
};
assist.post('/assist/parse-request', requireAuth, wrap(async (req, res) => {
  const b = z.object({ text: z.string().trim().min(3).max(600), home_city: z.string().max(80).optional() }).parse(req.body);
  const places = await knownPlaces();
  const home = b.home_city ? places.find((p) => p.city.toLowerCase() === b.home_city!.toLowerCase()) ?? null : null;
  const parsed = parseRequest(b.text, places, { home });
  res.json(parsed);
}));
