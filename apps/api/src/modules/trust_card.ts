import { Router } from 'express';
import { pool } from '../db/pool.js';
import { optionalAuth } from '../lib/auth.js';
import { notFound, wrap } from '../lib/errors.js';

/**
 * The trust card: each check shown separately and only when it is backed by a record.
 * Nothing here is self-reported and nothing is a decorative badge. A measure with too little behind it is null, and the screen says so
 * ("not enough yet") rather than showing a flattering number built on one or two events.
 */
export const trustCard = Router();

const MIN_REPLIES = 5, MIN_PICKUPS = 3;

trustCard.get('/users/:username/trust', optionalAuth, wrap(async (req, res) => {
  const viewer = req.user?.id ?? null;
  const u = (await pool.query(
    `SELECT u.id, u.status, u.created_at, u.email_verified_at, p.verification_level, p.identity_verified_at, p.privacy
       FROM users u JOIN user_profiles p ON p.user_id = u.id WHERE u.username = $1 AND u.status <> 'deleted'`, [req.params.username])).rows[0];
  if (!u || u.status === 'banned') throw notFound('Profile');
  if (viewer && (await pool.query(`SELECT 1 FROM blocks WHERE blocker_id=$1 AND blocked_id=$2`, [u.id, viewer])).rowCount) throw notFound('Profile');
  const own = viewer === u.id; const showMoves = own || u.privacy?.show_transport_history === true;
  const id = u.id as string;

  const deals = (await pool.query(
    `SELECT (SELECT count(*) FROM orders WHERE seller_id=$1 AND status='completed')::int AS sales,
            (SELECT count(*) FROM orders WHERE buyer_id=$1 AND status='completed')::int AS purchases,
            (SELECT count(*) FROM bookings WHERE transporter_id=$1 AND status='completed')::int AS moves_carried,
            (SELECT count(*) FROM bookings WHERE shipper_id=$1 AND status='completed')::int AS moves_sent`, [id])).rows[0];

  // Median time to answer, counting only the first unanswered message of each exchange, over the last 30 days, and only answers that came within 3 days.
  const replies = (await pool.query(
    `WITH inbound AS (
       SELECT m.conversation_id, m.created_at FROM messages m JOIN conversation_members cm ON cm.conversation_id = m.conversation_id AND cm.user_id = $1
        WHERE m.sender_id <> $1 AND m.created_at > now() - interval '30 days'
          AND coalesce((SELECT p.sender_id = $1 FROM messages p WHERE p.conversation_id = m.conversation_id AND p.created_at < m.created_at ORDER BY p.created_at DESC LIMIT 1), true)),
     answered AS (
       SELECT extract(epoch FROM ((SELECT min(r.created_at) FROM messages r WHERE r.conversation_id = i.conversation_id AND r.sender_id = $1 AND r.created_at > i.created_at AND r.created_at < i.created_at + interval '3 days') - i.created_at)) / 60 AS minutes
         FROM inbound i)
     SELECT count(minutes)::int AS n, percentile_cont(0.5) WITHIN GROUP (ORDER BY minutes) AS median FROM answered WHERE minutes IS NOT NULL`, [id])).rows[0];

  // On time = pickup confirmed by the end of the sender's pickup window.
  const pick = (await pool.query(
    `SELECT count(*)::int AS picked_up, count(*) FILTER (WHERE b.pickup_confirmed_at <= (r.pickup_to + 1)::timestamptz)::int AS on_time
       FROM bookings b JOIN transport_requests r ON r.id = b.request_id WHERE b.transporter_id = $1 AND b.pickup_confirmed_at IS NOT NULL`, [id])).rows[0];

  const completed = deals.sales + deals.purchases + (showMoves ? deals.moves_carried + deals.moves_sent : 0);
  res.json({
    identity: { checked: u.verification_level === 'identity', at: u.verification_level === 'identity' ? u.identity_verified_at : null, by: u.verification_level === 'identity' ? 'Stripe Identity' : null },
    email: { verified: !!u.email_verified_at },
    completed_deals: { total: completed, sales: deals.sales, purchases: deals.purchases, moves_carried: showMoves ? deals.moves_carried : null, moves_sent: showMoves ? deals.moves_sent : null },
    replies: replies.n >= MIN_REPLIES ? { median_minutes: Math.round(replies.median), sample: replies.n } : null,
    on_time: showMoves && pick.picked_up >= MIN_PICKUPS ? { on_time: pick.on_time, picked_up: pick.picked_up } : null,
    member_since: u.created_at,
    notes: ['Each line comes from a record twiqo holds. Nothing is self-reported.', 'A measure appears only when enough has happened to mean something.'],
  });
}));
