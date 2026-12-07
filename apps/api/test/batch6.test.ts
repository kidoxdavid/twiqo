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
