import { describe, expect, it } from 'vitest';
import crypto from 'node:crypto';
import { api, auth, makeUser, makeCircle } from './helpers.js';
import { pool } from '../src/db/pool.js';

const put = (u: any, body: Record<string, unknown>) => api().put('/api/me/onboarding').set(auth(u)).send(body);
const me = async (u: any) => (await api().get('/api/me').set(auth(u))).body.user;

describe('onboarding', () => {
  it('starts incomplete, stores intent and progress, and sends people to what they came for', async () => {
    const u = await makeUser('ob');
    const m0 = await me(u); expect(m0.onboarding_completed).toBe(false); expect(m0.intents).toEqual([]);
    const s1 = await put(u, { intents: ['buy_sell', 'move'], step: 1 });
    expect(s1.status).toBe(200); expect(s1.body.completed).toBe(false); expect(s1.body.next).toBeNull(); expect(s1.body.intents).toEqual(['buy_sell', 'move']);
    expect((await me(u)).intents).toEqual(['buy_sell', 'move']);
    const done = await put(u, { step: 2, completed: true });
    expect(done.body.completed).toBe(true); expect(done.body.next).toBe('/move');   // move outranks buy_sell
    expect((await me(u)).onboarding_completed).toBe(true);
    const ev = await pool.query(`SELECT props FROM analytics_events WHERE user_id=$1 AND name='onboarding_step' ORDER BY id`, [u.id]);
    expect(ev.rowCount).toBe(2); expect(ev.rows[1].props.completed).toBe(true);
  });

  it('routes drivers to publishing a journey, businesses to their page, and everyone else home', async () => {
    const d = await makeUser('obd'); expect((await put(d, { intents: ['drive', 'buy_sell'], completed: true })).body.next).toBe('/create/journey');
    const b = await makeUser('obb'); expect((await put(b, { intents: ['business'], completed: true })).body.next).toBe('/business/new');
    const n = await makeUser('obn'); expect((await put(n, { completed: true })).body.next).toBe('/');
  });

  it('skipping is allowed, recorded as skipped, and never overwrites an earlier completion', async () => {
    const u = await makeUser('obs'); const r = await put(u, { skipped: true });
    expect(r.body.completed).toBe(true);
    const first = (await pool.query(`SELECT onboarding FROM users WHERE id=$1`, [u.id])).rows[0].onboarding;
    expect(first.skipped).toBe(true);
    await put(u, { completed: true });
    const after = (await pool.query(`SELECT onboarding FROM users WHERE id=$1`, [u.id])).rows[0].onboarding;
    expect(after.completed_at).toBe(first.completed_at); expect(after.skipped).toBe(true);
  });

  it('validates input and needs sign-in', async () => {
    const u = await makeUser('obv');
    expect((await put(u, { intents: ['hack'] })).status).toBe(400);
    expect((await put(u, { step: 9 })).status).toBe(400);
    expect((await put(u, { intents: ['move', 'move', 'move', 'move', 'move'] })).status).toBe(400);
    expect((await api().put('/api/me/onboarding').send({ completed: true })).status).toBe(401);
    expect((await api().get('/api/me/onboarding/suggestions')).status).toBe(401);
  });

  it('suggests only real public circles and businesses the person has not already joined or followed, never their own', async () => {
    const owner = await makeUser('obo', 'Brooks'); const u = await makeUser('obs2', 'Brooks');   // a city no other test uses, so ranking by place is deterministic in a shared database
    const open = await makeCircle(owner, { name: `Open circle ${crypto.randomBytes(2).toString('hex')}`, city: 'Brooks' });
    const joined = await makeCircle(owner, { name: `Joined circle ${crypto.randomBytes(2).toString('hex')}`, city: 'Brooks' });
    await api().post(`/api/circles/${joined.slug}/join`).set(auth(u)).send({});
    const biz = (await api().post('/api/businesses').set(auth(owner)).send({ name: `Suggest shop ${crypto.randomBytes(2).toString('hex')}`, slug: `sug-${crypto.randomBytes(3).toString('hex')}`, category: 'Furniture', city: 'Brooks', contact_email: 'shop@t.test' }));
    const r = await api().get('/api/me/onboarding/suggestions').set(auth(u));
    expect(r.status).toBe(200);
    const slugs = r.body.circles.map((c: any) => c.slug);
    expect(slugs).toContain(open.slug); expect(slugs).not.toContain(joined.slug);
    expect(r.body.circles.length).toBeLessThanOrEqual(3); expect(r.body.businesses.length).toBeLessThanOrEqual(3);
    expect(biz.status).toBe(201);
    {
      expect(r.body.businesses.map((b: any) => b.id)).toContain(biz.body.id);
      await api().post(`/api/follows/business/${biz.body.id}`).set(auth(u));
      expect((await api().get('/api/me/onboarding/suggestions').set(auth(u))).body.businesses.map((b: any) => b.id)).not.toContain(biz.body.id);
      expect((await api().get('/api/me/onboarding/suggestions').set(auth(owner))).body.businesses.map((b: any) => b.id)).not.toContain(biz.body.id);
    }
    expect(JSON.stringify(r.body)).not.toMatch(/@t\.test|coordinates/);
  });
});
