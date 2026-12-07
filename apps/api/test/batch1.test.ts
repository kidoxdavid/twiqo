import { describe, expect, it } from 'vitest';
import { api, auth, makeJourney, makeListing, makeUser } from './helpers.js';
import { pool } from '../src/db/pool.js';

describe('Batch 1 discovery APIs', () => {
  it('journeys can be searched by a city word', async () => {
    const d = await makeUser('srch'); const j = await makeJourney(d, { origin_city: 'Toronto', dest_city: 'Calgary' });
    const hit = await api().get('/api/transport/journeys').query({ q: 'calga' });
    expect(hit.status).toBe(200); expect(hit.body.items.some((x: any) => x.id === j.id)).toBe(true);
    const miss = await api().get('/api/transport/journeys').query({ q: 'zzzznowhere' });
    expect(miss.body.items).toHaveLength(0);
    expect((await api().get('/api/transport/journeys').query({ q: '%' })).body.items.length).toBeGreaterThanOrEqual(0);   // wildcard characters are stripped, not an error
  });
  it('listings can be filtered to those a driver can deliver', async () => {
    const u = await makeUser('dlv'); const cat = (await pool.query(`SELECT id FROM categories WHERE parent_id IS NOT NULL LIMIT 1`)).rows[0].id;
    const a = await makeListing(u, cat, { title: 'Deliverable thing', fulfillment: { pickup: true, delivery: true, shipping: false } });
    const b = await makeListing(u, cat, { title: 'Pickup only thing', fulfillment: { pickup: true, delivery: false, shipping: false } });
    const r = await api().get('/api/listings').query({ delivery: '1', limit: 50 });
    const ids = r.body.items.map((x: any) => x.id);
    expect(ids).toContain(a.id); expect(ids).not.toContain(b.id);
  });
  it('lists businesses for Explore, most followed first', async () => {
    const u = await makeUser('biz');
    const c = await api().post('/api/businesses').set(auth(u)).send({ name: 'Explore Test Co', slug: `explore-${Date.now()}`, category: 'Furniture', city: 'Calgary', province: 'AB' });
    expect(c.status).toBe(201);
    const r = await api().get('/api/businesses').query({ limit: 30 });
    expect(r.status).toBe(200);
    expect(r.body.items.some((x: any) => x.slug === c.body.slug && typeof x.listing_count === 'number')).toBe(true);
  });
});

describe('Batch 2: seller trust on the listing page', () => {
  it('returns seller stats, and reply time only with enough examples', async () => {
    const u = await makeUser('sst'); const cat = (await pool.query(`SELECT id FROM categories WHERE parent_id IS NOT NULL LIMIT 1`)).rows[0].id;
    const l = await makeListing(u, cat, { title: 'Stat thing' });
    const r = await api().get(`/api/listings/${l.id}`);
    expect(r.status).toBe(200);
    expect(r.body.seller_stats).toMatchObject({ sales: 0, rating_count: 0, rating_avg: null, reply_hours: null });
    expect(r.body.seller_stats.member_since).toBeTruthy();
  });
});

describe('Batch 4 leftovers: story links and community activity', () => {
  it('a story can link to a trip, and shows its label', async () => {
    const d = await makeUser('stj'); const j = await makeJourney(d, { origin_city: 'Calgary', dest_city: 'Vancouver' });
    const s = await api().post('/api/stories').set(auth(d)).send({ kind: 'text', text_body: 'Going west', link_type: 'journey', link_id: j.id });
    expect(s.status).toBe(201);
    const got = await api().get(`/api/stories/user/${d.username}`).set(auth(d));
    expect(got.status).toBe(200);
    expect(JSON.stringify(got.body)).toContain('Calgary → Vancouver');
  });
  it('a story cannot link to a trip that does not exist', async () => {
    const d = await makeUser('stx');
    const s = await api().post('/api/stories').set(auth(d)).send({ kind: 'text', text_body: 'x', link_type: 'journey', link_id: '00000000-0000-4000-8000-000000000000' });
    expect(s.status).toBe(400);
  });
  it('communities list reports posts this week', async () => {
    const u = await makeUser('cmw');
    const c = await api().post('/api/circles').set(auth(u)).send({ name: `Weekly ${Date.now()}`, description: 'x', visibility: 'public', join_policy: 'open', who_can_post: 'members', allow_commerce: true });
    expect(c.status).toBe(201);
    await api().post('/api/posts').set(auth(u)).send({ kind: 'text', body: 'hello', group_id: c.body.id });
    const r = await api().get('/api/circles').query({ q: 'Weekly' });
    const row = r.body.items.find((x: any) => x.id === c.body.id);
    expect(row.posts_this_week).toBe(1);
  });
});
