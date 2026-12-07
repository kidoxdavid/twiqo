import { pool } from '../db/pool.js';

/** Trust facts shown on a listing and on a seller's shop. Reply time needs 3+ examples from the last 90 days. */
export async function sellerStats(userId: string) {
  const st = (await pool.query(
    `SELECT (SELECT round(avg(rv.rating)::numeric,1) FROM reviews rv WHERE rv.reviewee_id=$1 AND rv.status='active' AND rv.revealed_at IS NOT NULL AND rv.role='seller') AS rating_avg,
            (SELECT count(*) FROM reviews rv WHERE rv.reviewee_id=$1 AND rv.status='active' AND rv.revealed_at IS NOT NULL AND rv.role='seller')::int AS rating_count,
            (SELECT count(*) FROM orders o WHERE o.seller_id=$1 AND o.status='completed')::int AS sales,
            (SELECT created_at FROM users WHERE id=$1) AS member_since`, [userId])).rows[0];
  // How fast this seller usually answers: median gap between a message they received and their next reply (last 90 days; shown only with 3+ examples).
  const rp = (await pool.query(
    `WITH inb AS (SELECT m.conversation_id, m.created_at FROM messages m JOIN conversation_members cm ON cm.conversation_id=m.conversation_id AND cm.user_id=$1
                  WHERE m.sender_id<>$1 AND m.kind='text' AND m.status='active' AND m.created_at > now() - interval '90 days'),
          gaps AS (SELECT extract(epoch FROM (SELECT min(r.created_at) FROM messages r WHERE r.conversation_id=i.conversation_id AND r.sender_id=$1 AND r.created_at > i.created_at) - i.created_at)/3600 AS h FROM inb i)
     SELECT count(h)::int AS n, percentile_cont(0.5) WITHIN GROUP (ORDER BY h) AS med FROM gaps WHERE h IS NOT NULL`, [userId])).rows[0];
  const seller_stats = { rating_avg: st.rating_avg === null ? null : Number(st.rating_avg), rating_count: st.rating_count, sales: st.sales, member_since: st.member_since, reply_hours: rp.n >= 3 && rp.med !== null ? Math.round(Number(rp.med) * 10) / 10 : null };
  return seller_stats;
}
