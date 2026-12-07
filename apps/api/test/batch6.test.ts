import { describe, expect, it } from 'vitest';
import { api, auth, makeListing, makeStaff, makeUser } from './helpers.js';
import { pool } from '../src/db/pool.js';

describe('Batch 6 business hub and admin queue', () => {
  it('business hub shows numbers and what needs attention, to team members only', async () => {
    const o = await makeUser('bhub'); const other = await makeUser('bhub2');
    const b = (await api().post('/api/businesses').set(auth(o)).send({ name: 'Hub Test Co', slug: `hub-${Date.now()}`, city: 'Calgary', province: 'AB' })).body;
    const cat = (await pool.query(`SELECT id FROM categories WHERE parent_id IS NOT NULL LIMIT 1`)).rows[0].id;
    const l = await makeListing(o, cat, { title: 'Hub chair', business_id: b.id });
    await pool.query(`UPDATE listings SET business_id=$2, expires_at = now() + interval '3 days' WHERE id=$1`, [l.id, b.id]);
    const hub = await api().get(`/api/businesses/${b.id}/hub`).set(auth(o));
    expect(hub.status).toBe(200);
    expect(hub.body.kpi).toHaveProperty('views'); expect(hub.body.daily).toHaveLength(30);
    expect(hub.body.attention.expiring).toBe(1);
    expect(hub.body.listings.map((x: any) => x.id)).toContain(l.id);
    expect((await api().get(`/api/businesses/${b.id}/hub`).set(auth(other))).status).toBe(403);
    expect((await api().get(`/api/businesses/${b.id}/hub`)).status).toBe(401);
  });
  it('public business payload includes trust stats', async () => {
    const o = await makeUser('bst'); const slug = `st-${Date.now()}`;
    await api().post('/api/businesses').set(auth(o)).send({ name: 'Stats Co', slug });
    const r = await api().get(`/api/businesses/${slug}`);
    expect(r.body.stats).toEqual({ rating: null, review_count: 0, sales: 0 });
  });
  it('admin attention queue is staff only and oldest first', async () => {
    const mod = await makeStaff('moderator'); const u = await makeUser('att');
    expect((await api().get('/api/admin/attention').set(auth(u))).status).toBe(403);
    const r = await api().get('/api/admin/attention').set(auth(mod));
    expect(r.status).toBe(200); expect(r.body.counts).toHaveProperty('reports');
    const t = r.body.queue.map((x: any) => +new Date(x.created_at)); expect([...t].sort((a, b) => a - b)).toEqual(t);
  });
});

describe('Batch 7 ads results and library', () => {
  it('library is public; stats are owner-only', async () => {
    const lib = await api().get('/api/ads/library');
    expect(lib.status).toBe(200); expect(lib.body.retention_days).toBe(90); expect(Array.isArray(lib.body.items)).toBe(true);
    const u = await makeUser('adst'); const other = await makeUser('adst2');
    const ad = (await pool.query(`INSERT INTO ad_campaigns(owner_id,kind,headline,body,city,province,area,radius_km,audience,budget_cents,starts_on,ends_on,status,impressions,clicks)
      VALUES ($1,'availability','Stats test ad','', 'Calgary','AB', ST_SetSRID(ST_MakePoint(-114.07,51.05),4326)::geography, 40,'nearby',2500,current_date,current_date + 2,'active',10,1) RETURNING id`, [u.id])).rows[0].id;
    await pool.query(`INSERT INTO ad_events(ad_id,kind,viewer_key,slot) VALUES ($1,'impression','k1','feed'),($1,'impression','k2','move'),($1,'click','k1',NULL)`, [ad]);
    const r = await api().get(`/api/ads/${ad}/stats`).set(auth(u));
    expect(r.status).toBe(200); expect(r.body.daily.length).toBeGreaterThanOrEqual(1);
    expect(r.body.slots.map((x: any) => x.slot).sort()).toEqual(['feed', 'move']); expect(r.body.tap_rate).toBe(10);
    expect((await api().get(`/api/ads/${ad}/stats`).set(auth(other))).status).toBe(404);
    const lib2 = await api().get('/api/ads/library').query({ q: 'Stats test' });
    expect(lib2.body.items.some((x: any) => x.id === ad)).toBe(true);
  });
});

describe('Batch 7 needs-attention for members', () => {
  it('lists offers waiting and signals identity not verified', async () => {
    const u = await makeUser('att7');
    const r = await api().get('/api/me/attention').set(auth(u));
    expect(r.status).toBe(200); expect(Array.isArray(r.body.items)).toBe(true); expect(r.body.needs_identity).toBe(true);
    expect((await api().get('/api/me/attention')).status).toBe(401);
  });
});
