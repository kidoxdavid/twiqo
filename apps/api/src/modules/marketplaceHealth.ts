import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool.js';
import { requirePermission } from '../lib/auth.js';
import { wrap } from '../lib/errors.js';

/**
 * Marketplace health: the North Star and the liquidity measures that tell us whether the two-sided marketplace is actually working.
 * Everything is computed from authoritative records (orders, bookings, offers, journeys, requests), never from view counts or time spent.
 * Small samples are reported with their counts, and a measure with no data is null, so nobody reads a number that is not there.
 *
 * North Star: COMPLETED CONNECTIONS per week = goods orders + transport bookings that both sides carried through to completion.
 * Flagship sub-measure: LINKED DEALS = a completed purchase whose delivery was booked through twiqo Move by the same buyer (the whole loop).
 */
export const marketplaceHealth = Router();

const ratio = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 1000 : null);

marketplaceHealth.get('/admin/marketplace-health', requirePermission('view.growth'), wrap(async (req, res) => {
  const days = z.coerce.number().int().min(14).max(180).default(30).parse(req.query.days ?? 30); const d = String(days);
  const weeks = Math.min(26, Math.max(4, Math.ceil(days / 7)));

  const weekly = (await pool.query(
    `WITH deals AS (
       SELECT completed_at AS at, 'order'::text AS kind, buyer_id AS a, seller_id AS b FROM orders WHERE status='completed' AND completed_at IS NOT NULL
       UNION ALL SELECT completed_at, 'booking', shipper_id, transporter_id FROM bookings WHERE status='completed' AND completed_at IS NOT NULL),
     w AS (SELECT date_trunc('week', at)::date AS week, kind, a, b FROM deals WHERE at > date_trunc('week', now()) - ($1 || ' weeks')::interval)
     SELECT week, count(*)::int AS completed_connections, count(*) FILTER (WHERE kind='order')::int AS goods_orders, count(*) FILTER (WHERE kind='booking')::int AS transport_bookings,
            (SELECT count(DISTINCT p) FROM (SELECT a AS p FROM w w2 WHERE w2.week = w.week UNION SELECT b FROM w w3 WHERE w3.week = w.week) q)::int AS people
       FROM w GROUP BY week ORDER BY week`, [String(weeks)])).rows;
  const linked = (await pool.query(
    `SELECT date_trunc('week', b.completed_at)::date AS week, count(DISTINCT b.id)::int AS linked_deals
       FROM bookings b JOIN transport_requests r ON r.id = b.request_id
       JOIN orders o ON o.listing_id = r.linked_listing_id AND o.buyer_id = b.shipper_id AND o.status='completed'
      WHERE b.status='completed' AND b.completed_at > date_trunc('week', now()) - ($1 || ' weeks')::interval GROUP BY 1 ORDER BY 1`, [String(weeks)])).rows;
  const linkedBy = new Map(linked.map((r: any) => [String(r.week.toISOString?.().slice(0, 10) ?? r.week), r.linked_deals]));
  const series = weekly.map((r: any) => { const k = String(r.week.toISOString?.().slice(0, 10) ?? r.week); return { ...r, week: k, linked_deals: linkedBy.get(k) ?? 0 }; });

  const reqs = (await pool.query(
    `WITH r AS (SELECT id, requester_id, created_at FROM transport_requests WHERE created_at > now() - ($1 || ' days')::interval AND visibility='public'),
          first_offer AS (SELECT r.id, min(o.created_at) AS at FROM r JOIN offers o ON o.request_id = r.id AND o.proposer_id <> r.requester_id GROUP BY r.id)
     SELECT count(*)::int AS requests,
            count(*) FILTER (WHERE fo.at IS NOT NULL)::int AS with_offer,
            count(*) FILTER (WHERE fo.at <= r.created_at + interval '24 hours')::int AS offer_24h,
            count(*) FILTER (WHERE fo.at <= r.created_at + interval '72 hours')::int AS offer_72h,
            percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM (fo.at - r.created_at)) / 3600) AS median_hours_to_first_offer,
            count(*) FILTER (WHERE EXISTS (SELECT 1 FROM bookings b WHERE b.request_id = r.id AND b.status <> 'cancelled'))::int AS booked
       FROM r LEFT JOIN first_offer fo ON fo.id = r.id`, [d])).rows[0];
  const journeys = (await pool.query(
    `SELECT count(*)::int AS departed, count(*) FILTER (WHERE remaining_kg < capacity_kg)::int AS with_booking,
            avg(((capacity_kg - remaining_kg)::float / NULLIF(capacity_kg, 0))) AS avg_utilisation
       FROM journeys WHERE departure_at < now() AND departure_at > now() - ($1 || ' days')::interval AND status <> 'cancelled'`, [d])).rows[0];
  const offers = (await pool.query(`SELECT status, count(*)::int AS n FROM offers WHERE kind='goods' AND created_at > now() - ($1 || ' days')::interval GROUP BY status`, [d])).rows;
  const by = (s: string[]) => offers.filter((o: any) => s.includes(o.status)).reduce((a: number, o: any) => a + o.n, 0);
  const accepted = by(['accepted', 'completed', 'agreed', 'confirmed']); const closedOut = accepted + by(['rejected', 'expired', 'withdrawn', 'declined']);
  const listings = (await pool.query(
    `WITH l AS (SELECT id, created_at FROM listings WHERE created_at > now() - ($1 || ' days')::interval AND created_at < now() - interval '7 days'),
          fe AS (SELECT l.id, least(
                   (SELECT min(o.created_at) FROM offers o WHERE o.listing_id = l.id),
                   (SELECT min(c.created_at) FROM conversations c WHERE c.subject_type='listing' AND c.subject_id = l.id)) AS at FROM l)
     SELECT count(*)::int AS listings_aged_7d, count(*) FILTER (WHERE fe.at <= l.created_at + interval '7 days')::int AS with_enquiry_7d,
            percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM (fe.at - l.created_at)) / 3600) AS median_hours_to_first_enquiry
       FROM l JOIN fe ON fe.id = l.id`, [d])).rows[0];
  const corridors = (await pool.query(
    `WITH rq AS (SELECT origin_city AS o, dest_city AS d, count(*)::int AS open_requests FROM transport_requests WHERE status='open' AND visibility='public' GROUP BY 1,2),
          jn AS (SELECT origin_city AS o, dest_city AS d, count(*)::int AS open_journeys FROM journeys WHERE status='open' AND departure_at > now() GROUP BY 1,2)
     SELECT coalesce(rq.o, jn.o) AS origin, coalesce(rq.d, jn.d) AS destination, coalesce(open_requests,0) AS open_requests, coalesce(open_journeys,0) AS open_journeys,
            CASE WHEN coalesce(open_journeys,0) = 0 AND coalesce(open_requests,0) > 0 THEN 'needs_drivers' WHEN coalesce(open_requests,0) = 0 AND coalesce(open_journeys,0) > 0 THEN 'needs_senders' ELSE 'both_sides' END AS balance
       FROM rq FULL JOIN jn ON rq.o = jn.o AND rq.d = jn.d ORDER BY (coalesce(open_requests,0) + coalesce(open_journeys,0)) DESC LIMIT 15`)).rows;
  const repeat = (await pool.query(
    `WITH d AS (SELECT buyer_id AS p FROM orders WHERE status='completed' AND completed_at > now() - interval '90 days' UNION ALL SELECT seller_id FROM orders WHERE status='completed' AND completed_at > now() - interval '90 days'
                UNION ALL SELECT shipper_id FROM bookings WHERE status='completed' AND completed_at > now() - interval '90 days' UNION ALL SELECT transporter_id FROM bookings WHERE status='completed' AND completed_at > now() - interval '90 days'),
          c AS (SELECT p, count(*) AS n FROM d GROUP BY p)
     SELECT count(*)::int AS people_with_a_completed_deal, count(*) FILTER (WHERE n >= 2)::int AS people_with_two_or_more FROM c`)).rows[0];

  res.json({
    days, weeks,
    north_star: { name: 'Completed connections per week', definition: 'Goods orders plus transport bookings completed by both sides. Linked deals are purchases whose delivery was booked through Move by the same buyer.', series },
    transport_requests: { ...reqs, median_hours_to_first_offer: reqs.median_hours_to_first_offer === null ? null : Math.round(reqs.median_hours_to_first_offer * 10) / 10,
      share_with_offer: ratio(reqs.with_offer, reqs.requests), share_offer_within_24h: ratio(reqs.offer_24h, reqs.requests), share_offer_within_72h: ratio(reqs.offer_72h, reqs.requests), share_booked: ratio(reqs.booked, reqs.requests) },
    journeys: { departed: journeys.departed, with_booking: journeys.with_booking, share_with_booking: ratio(journeys.with_booking, journeys.departed), average_capacity_used: journeys.avg_utilisation === null ? null : Math.round(journeys.avg_utilisation * 1000) / 1000 },
    goods_offers: { by_status: offers, accepted, decided: closedOut, acceptance_rate: ratio(accepted, closedOut) },
    listings: { ...listings, share_with_enquiry_7d: ratio(listings.with_enquiry_7d, listings.listings_aged_7d), median_hours_to_first_enquiry: listings.median_hours_to_first_enquiry === null ? null : Math.round(listings.median_hours_to_first_enquiry * 10) / 10 },
    corridors,
    repeat: { ...repeat, repeat_rate_90d: ratio(repeat.people_with_two_or_more, repeat.people_with_a_completed_deal) },
    notes: ['Computed from orders, bookings, offers, journeys and requests, not from views or time spent.',
      'Ratios are null when there is no data in the window. Read them together with the counts beside them: small samples are noisy.',
      'Listing enquiry timing only covers listings at least 7 days old, so a fresh listing is never counted as ignored.'],
  });
}));
