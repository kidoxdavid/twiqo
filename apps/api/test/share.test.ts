import { describe, expect, it } from 'vitest';
import crypto from 'node:crypto';
import { api, auth, makeUser, makeCategory, makeListing } from './helpers.js';
import { pool } from '../src/db/pool.js';

const meta = (html: string, prop: string) => (html.match(new RegExp(`<meta (?:property|name)="${prop}" content="([^"]*)"`)) ?? [])[1];

describe('share previews and discovery', () => {
  it('describes a public listing for link unfurlers: title, price, canonical URL, schema.org data, coarse location only', async () => {
    const u = await makeUser('shr'); const cat = await makeCategory();
    const l = await makeListing(u, cat, { title: 'Walnut sideboard', price_cents: 45000, city: 'Calgary', description: 'Solid walnut sideboard with three drawers, a few light scratches on the top.' });
    const r = await api().get(`/api/share/l/${l.id}`);
    expect(r.status).toBe(200); expect(r.type).toMatch(/html/);
    expect(meta(r.text, 'og:title')).toContain('Walnut sideboard'); expect(meta(r.text, 'og:title')).toContain('$450');
    expect(meta(r.text, 'og:url')).toMatch(new RegExp(`/l/${l.id}$`));
    expect(r.text).toContain('<link rel="canonical"'); expect(meta(r.text, 'twitter:card')).toBeTruthy();
    const ld = JSON.parse(r.text.match(/<script type="application\/ld\+json">(.*?)<\/script>/)![1]);
    expect(ld['@type']).toBe('Product'); expect(ld.offers.price).toBe('450.00'); expect(ld.offers.priceCurrency).toBe('CAD');
    expect(r.text).not.toMatch(/coordinates|"lat"|"lng"|@t\.test/i);
    expect(r.headers['cache-control']).toMatch(/public/);
  });

  it('escapes user text so a hostile title cannot inject markup', async () => {
    const u = await makeUser('xss'); const cat = await makeCategory();
    const l = await makeListing(u, cat, { title: 'Lamp <script>alert(1)</script> "quoted"', description: 'Nice lamp. <img src=x onerror=alert(1)> works well in a living room or bedroom.' });
    const r = await api().get(`/api/share/l/${l.id}`);
    expect(r.status).toBe(200);
    expect(r.text).not.toContain('<script>alert(1)</script>'); expect(r.text).not.toContain('<img src=x');
    expect(r.text).toContain('&lt;script&gt;');
  });

  it('never describes sold, pending-review or suspended-seller listings, and tells crawlers not to index the 404', async () => {
    const u = await makeUser('own'); const cat = await makeCategory(); const restricted = await makeCategory(undefined, true);
    const sold = await makeListing(u, cat, { title: 'Sold chair' });
    expect((await api().patch(`/api/listings/${sold.id}`).set(auth(u)).send({ status: 'sold' })).status).toBe(200);
    const sr = await api().get(`/api/share/l/${sold.id}`);
    expect(sr.status).toBe(404); expect(sr.headers['x-robots-tag']).toMatch(/noindex/);
    const pend = await makeListing(u, restricted, { title: 'Restricted thing' });
    expect(pend.status).toBe('pending_review'); expect((await api().get(`/api/share/l/${pend.id}`)).status).toBe(404);
    const s2 = await makeUser('sus'); const live = await makeListing(s2, cat, { title: 'Live table' });
    expect((await api().get(`/api/share/l/${live.id}`)).status).toBe(200);
    await pool.query(`UPDATE users SET status='suspended' WHERE id=$1`, [s2.id]);
    expect((await api().get(`/api/share/l/${live.id}`)).status).toBe(404);
  });

  it('handles profiles, circles and bad input safely', async () => {
    const u = await makeUser('pro');
    const p = await api().get(`/api/share/u/${u.username}`);
    expect(p.status).toBe(200); expect(meta(p.text, 'og:type')).toBe('profile'); expect(p.text).not.toMatch(/@t\.test/);
    const slug = `pub-${crypto.randomBytes(3).toString('hex')}`; const priv = `prv-${crypto.randomBytes(3).toString('hex')}`;
    for (const [s, v] of [[slug, 'public'], [priv, 'private']] as const)
      await pool.query(`INSERT INTO groups(slug,name,description,category,visibility,join_policy,created_by,member_count) VALUES ($1,$2,'A friendly local circle for neighbours.','Local',$3,'open',$4,3)`, [s, `Circle ${s}`, v, u.id]);
    expect((await api().get(`/api/share/c/${slug}`)).status).toBe(200);
    expect((await api().get(`/api/share/c/${priv}`)).status).toBe(404);
    for (const bad of ['/api/share/l/not-a-uuid', '/api/share/zzz/123', `/api/share/u/${encodeURIComponent("x';drop table users;--")}`, '/api/share/c/..%2F..%2Fetc']) expect((await api().get(bad)).status).toBe(404);
  });

  it('serves robots.txt and a sitemap with only public, active content', async () => {
    const u = await makeUser('map'); const cat = await makeCategory();
    const live = await makeListing(u, cat, { title: 'Mapped lamp' }); const gone = await makeListing(u, cat, { title: 'Mapped sold lamp' });
    await api().patch(`/api/listings/${gone.id}`).set(auth(u)).send({ status: 'sold' });
    const robots = await api().get('/robots.txt');
    expect(robots.status).toBe(200); expect(robots.text).toMatch(/Sitemap: .*\/sitemap\.xml/); expect(robots.text).toMatch(/Disallow: \/messages/); expect(robots.text).toMatch(/Disallow: \/api\//);
    const sm = await api().get('/sitemap.xml');
    expect(sm.status).toBe(200); expect(sm.type).toMatch(/xml/);
    expect(sm.text).toContain(`/l/${live.id}`); expect(sm.text).not.toContain(`/l/${gone.id}`);
  });
});
