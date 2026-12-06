import { pool, type Db } from '../db/pool.js';
import { notify } from './notify.js';
import { setting } from './policy.js';

/** What counts as the driver keeping the sender posted: the start of the journey, notes and photos they posted. */
const UPDATE_KINDS = `('in_transit','note','photo')`;

export type Habit = { delivered: number; with_updates: number; keeps_posted: boolean; comm_score: number | null; comm_count: number };

async function cfg(db: Db) {
  return {
    minDeliveries: Math.max(1, Math.floor(Number(await setting('updates.badge_min_deliveries', 3, db)))),
    days: Math.max(1, Math.floor(Number(await setting('updates.badge_window_days', 90, db)))),
    share: Math.min(1, Math.max(0, Number(await setting('updates.badge_min_share', 0.8, db)))),
    perDelivery: Math.max(1, Math.floor(Number(await setting('updates.min_per_delivery', 2, db)))),
    commMin: Math.max(1, Math.floor(Number(await setting('updates.comm_min_answers', 3, db)))),
  };
}

/** Per-driver numbers from real activity only. Computed on demand so a lapsed habit loses the badge by itself. */
export async function updateHabits(ids: string[], db: Db = pool): Promise<Map<string, Habit>> {
  const out = new Map<string, Habit>(); const uniq = [...new Set(ids.filter(Boolean))];
  if (!uniq.length) return out;
  const c = await cfg(db);
  const rows = (await db.query(
    `SELECT d.transporter_id, count(*)::int AS delivered, count(*) FILTER (WHERE d.n >= $3)::int AS with_updates FROM (
       SELECT b.id, b.transporter_id, (SELECT count(*) FROM delivery_events e WHERE e.booking_id=b.id AND e.actor_id=b.transporter_id AND e.kind IN ${UPDATE_KINDS}) AS n
       FROM bookings b WHERE b.transporter_id = ANY($1::uuid[]) AND b.status='completed' AND coalesce(b.completed_at, b.created_at) > now() - ($2 || ' days')::interval) d
     GROUP BY d.transporter_id`, [uniq, String(c.days), c.perDelivery])).rows;
  const comm = (await db.query(
    `SELECT reviewee_id, count(*)::int AS n, avg(CASE kept_updated WHEN 'yes' THEN 5 WHEN 'some' THEN 3 ELSE 1 END)::float AS score
     FROM reviews WHERE reviewee_id = ANY($1::uuid[]) AND role='transporter' AND status='active' AND kept_updated IS NOT NULL GROUP BY reviewee_id`, [uniq])).rows;
  for (const id of uniq) {
    const r = rows.find((x) => x.transporter_id === id); const m = comm.find((x) => x.reviewee_id === id);
    const delivered = r?.delivered ?? 0; const withU = r?.with_updates ?? 0;
    out.set(id, { delivered, with_updates: withU, keeps_posted: delivered >= c.minDeliveries && withU >= c.share * delivered,
      comm_score: m && m.n >= c.commMin ? Math.round(m.score * 10) / 10 : null, comm_count: m?.n ?? 0 });
  }
  return out;
}

/** SQL (numbers only, safe to inline) selecting every driver id that currently has the badge. Used as a ranking tie-breaker. */
export async function keepsPostedIdsSql(db: Db = pool) {
  const c = await cfg(db);
  return `SELECT d.transporter_id FROM (
    SELECT b.transporter_id, (SELECT count(*) FROM delivery_events e WHERE e.booking_id=b.id AND e.actor_id=b.transporter_id AND e.kind IN ${UPDATE_KINDS}) AS n
    FROM bookings b WHERE b.status='completed' AND coalesce(b.completed_at, b.created_at) > now() - interval '${c.days} days') d
    GROUP BY d.transporter_id HAVING count(*) >= ${c.minDeliveries} AND count(*) FILTER (WHERE d.n >= ${c.perDelivery}) >= ${c.share} * count(*)`;
}

/** Progress of this delivery's updates, for the driver's booking page. */
export async function bookingUpdateState(bookingId: string, transporterId: string, db: Db = pool) {
  const r = (await db.query(`SELECT count(*)::int AS n, max(created_at) AS last_at FROM delivery_events WHERE booking_id=$1 AND actor_id=$2 AND kind IN ${UPDATE_KINDS}`, [bookingId, transporterId])).rows[0];
  const after = Number(await setting('updates.nudge_after_minutes', 45, db));
  const last = r.last_at ? new Date(r.last_at) : null;
  return { count: r.n as number, last_at: last, stale: !last || Date.now() - +last > after * 60_000 };
}

/** Housekeeping: remind drivers on a live delivery who have gone quiet. Capped, spaced out, never during quiet hours. */
export async function sendUpdateNudges(db: Db = pool): Promise<number> {
  const after = Number(await setting('updates.nudge_after_minutes', 45, db)); const gap = Number(await setting('updates.nudge_gap_minutes', 90, db));
  const max = Number(await setting('updates.nudge_max', 2, db)); const tz = String(await setting('updates.timezone', 'America/Toronto', db));
  const qs = Number(await setting('updates.quiet_start_hour', 22, db)); const qe = Number(await setting('updates.quiet_end_hour', 7, db));
  let hour: number; try { hour = Number(new Intl.DateTimeFormat('en-CA', { hour: 'numeric', hourCycle: 'h23', timeZone: tz }).format(new Date())); } catch { return 0; }
  const quiet = qs > qe ? hour >= qs || hour < qe : hour >= qs && hour < qe;
  if (quiet) return 0;
  const due = (await db.query(
    `SELECT b.id, b.transporter_id, b.update_nudges, r.title, sp.display_name AS shipper_name FROM bookings b
       JOIN transport_requests r ON r.id=b.request_id JOIN user_profiles sp ON sp.user_id=b.shipper_id
     WHERE b.status IN ('pickup_confirmed','in_transit') AND b.update_nudges < $1
       AND now() - greatest(coalesce((SELECT max(e.created_at) FROM delivery_events e WHERE e.booking_id=b.id AND e.actor_id=b.transporter_id AND e.kind IN ${UPDATE_KINDS}), b.pickup_confirmed_at, b.created_at),
                            coalesce(b.last_nudge_at, 'epoch'::timestamptz), coalesce(b.pickup_confirmed_at, 'epoch'::timestamptz))
           > (CASE WHEN b.update_nudges = 0 THEN $2 ELSE $3 END || ' minutes')::interval
     LIMIT 200`, [max, String(after), String(gap)])).rows;
  let sent = 0;
  for (const d of due) {
    const claim = await db.query(`UPDATE bookings SET update_nudges=update_nudges+1, last_nudge_at=now() WHERE id=$1 AND update_nudges=$2 RETURNING id`, [d.id, d.update_nudges]);
    if (!claim.rowCount) continue;
    if (await notify(db, { userId: d.transporter_id, type: 'update_reminder', targetType: 'booking', targetId: d.id, data: { title: d.title, shipper: String(d.shipper_name ?? '').split(' ')[0] || null } })) sent++;
  }
  return sent;
}
