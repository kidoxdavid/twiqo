import { describe, expect, it } from 'vitest';
import crypto from 'node:crypto';
import { api, auth, makeUser, makeService } from './helpers.js';
import { pool } from '../src/db/pool.js';

const clip = async (author: string, businessId: string | null) => {
  const v = (await pool.query(`INSERT INTO videos(id, owner_id, provider, provider_video_id, title, status) VALUES (gen_random_uuid(), $1, 'local', gen_random_uuid()::text, 'Clip', 'ready') RETURNING id`, [author])).rows[0].id;
  return (await pool.query(`INSERT INTO posts(author_id, business_id, kind, body, video_id) VALUES ($1, $2, 'video', 'Storefront clip', $3) RETURNING id`, [author, businessId, v])).rows[0].id as string;
};

describe('storefront: shoppable video and an honest delivery promise', () => {
  it('only shows a delivery promise when the business really runs a delivery service', async () => {
    const owner = await makeUser('sf'); const slug = `sf-${crypto.randomBytes(3).toString('hex')}`;
    const biz = (await api().post('/api/businesses').set(auth(owner)).send({ name: 'Delivery Store', slug, city: 'Calgary' })).body;
    expect((await api().get(`/api/businesses/${slug}`)).body.delivery).toBeNull();
    const svc = await makeService(owner, { business_id: biz.id, service_city: 'Calgary', service_radius_km: 35 });
    expect(svc.id).toBeTruthy();
    const d = (await api().get(`/api/businesses/${slug}`)).body.delivery;
    expect(d).toMatchObject({ services: 1, city: 'Calgary', radius_km: 35 });
    await pool.query(`UPDATE transport_services SET status='paused' WHERE id=$1`, [svc.id]);
    expect((await api().get(`/api/businesses/${slug}`)).body.delivery).toBeNull();   // a paused service is no promise
  });

  it('lists a business\'s own clips and nobody else\'s', async () => {
    const owner = await makeUser('sfc'); const other = await makeUser('sfo');
    const biz = (await api().post('/api/businesses').set(auth(owner)).send({ name: 'Clip Store', slug: `cs-${crypto.randomBytes(3).toString('hex')}` })).body;
    const mine = await clip(owner.id, biz.id); const notMine = await clip(other.id, null);
    const r = await api().get('/api/clips').query({ business: biz.id, limit: 20 });
    expect(r.status).toBe(200);
    const ids = r.body.items.map((i: any) => i.id); expect(ids).toContain(mine); expect(ids).not.toContain(notMine);
    expect((await api().get('/api/clips').query({ business: 'not-a-uuid' })).status).toBe(400);
  });
});
