import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool.js';
import { requireAuth } from '../lib/auth.js';
import { wrap } from '../lib/errors.js';
import { track } from '../lib/analytics.js';

/**
 * First run, kept short: what brings you here, where you are, a few things to follow. Every step can be skipped and nothing is required.
 * The answers shape the first screen the person lands on and nothing more; they never gate a feature.
 */
export const onboarding = Router();

const INTENTS = ['buy_sell', 'move', 'drive', 'business'] as const;
/** Where "finish" lands: the thing they said they came for, most specific first. */
const nextFor = (intents: string[]) => intents.includes('drive') ? '/create/journey' : intents.includes('move') ? '/move' : intents.includes('buy_sell') ? '/market' : intents.includes('business') ? '/business/new' : '/';

onboarding.put('/me/onboarding', requireAuth, wrap(async (req, res) => {
  const b = z.object({ intents: z.array(z.enum(INTENTS)).max(4).optional(), step: z.number().int().min(1).max(3).optional(), completed: z.boolean().optional(), skipped: z.boolean().optional() }).parse(req.body);
  const me = req.user!.id; const intents = b.intents ? [...new Set(b.intents)] : null;
  const done = b.completed === true || b.skipped === true;
  const { rows } = await pool.query(
    `UPDATE users SET onboarding = onboarding
       || CASE WHEN $2::jsonb IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('intents', $2::jsonb) END
       || CASE WHEN $3::int IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('step', $3::int) END
       || CASE WHEN $4::boolean AND (onboarding->>'completed_at') IS NULL THEN jsonb_build_object('completed_at', to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'skipped', $5::boolean) ELSE '{}'::jsonb END
     WHERE id = $1 RETURNING onboarding`, [me, intents ? JSON.stringify(intents) : null, b.step ?? null, done, b.skipped === true]);
  const o = rows[0].onboarding as { intents?: string[]; completed_at?: string };
  await track(pool, { name: 'onboarding_step', userId: me, props: { step: b.step ?? 0, completed: done, skipped: b.skipped === true, intents: (intents ?? o.intents ?? []).length } });
  res.json({ completed: !!o.completed_at, intents: o.intents ?? [], next: done ? nextFor(o.intents ?? []) : null });
}));

/** A few real, public things near the person to follow or join. Never invented, never private, never ones they already follow. */
onboarding.get('/me/onboarding/suggestions', requireAuth, wrap(async (req, res) => {
  const me = req.user!.id;
  const city = (await pool.query('SELECT city FROM user_profiles WHERE user_id=$1', [me])).rows[0]?.city ?? null;
  const circles = (await pool.query(
    `SELECT g.slug, g.name, g.category, g.city, g.member_count FROM groups g
      WHERE g.status='active' AND g.visibility='public' AND g.join_policy='open'
        AND NOT EXISTS (SELECT 1 FROM group_members m WHERE m.group_id=g.id AND m.user_id=$1)
      ORDER BY (g.city IS NOT DISTINCT FROM $2) DESC, g.member_count DESC LIMIT 3`, [me, city])).rows;
  const businesses = (await pool.query(
    `SELECT b.id, b.name, b.slug, b.city, b.verification_status FROM businesses b
      WHERE b.status='active' AND b.owner_id <> $1
        AND NOT EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=$1 AND f.target_type='business' AND f.target_id=b.id)
      ORDER BY (b.city IS NOT DISTINCT FROM $2) DESC, b.follower_count DESC LIMIT 3`, [me, city])).rows;
  res.json({ city, circles, businesses });
}));
