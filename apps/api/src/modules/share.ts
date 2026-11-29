import { Router } from 'express';
import { pool } from '../db/pool.js';
import { config } from '../config.js';
import { wrap } from '../lib/errors.js';
import { mediaUrl } from '../lib/views.js';

/**
 * Public link previews and search-engine discovery.
 *
 * The web app is a single-page app, so a link pasted into WhatsApp, iMessage, Facebook or Google shows nothing useful. These routes return a small
 * server-rendered page (Open Graph + Twitter card + JSON-LD) for content that is public, and are used by the web server for crawlers and link
 * unfurlers only. People always get the app. Only content any signed-out visitor may already see is described, only coarse location (city) is
 * included, and anything private, pending review, sold, expired, blocked or owned by a suspended account answers 404 with noindex.
 */
export const share = Router();           // mounted under /api
export const shareRoot = Router();       // robots.txt and sitemap.xml at the site root

const SITE = () => config.WEB_ORIGIN.split(',')[0].replace(/\/$/, '');
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const clip = (s: string | null | undefined, n: number) => { const t = (s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t; };
const money = (cents: number, type?: string) => (type === 'free' ? 'Free' : `$${(cents / 100).toLocaleString('en-CA', { minimumFractionDigits: cents % 100 ? 2 : 0 })}`);
const dateText = (d: Date) => d.toLocaleDateString('en-CA', { month: 'short', day: 'numeric', timeZone: 'America/Toronto' });
const imgKey = async (sql: string, id: string) => { const r = await pool.query(sql, [id]); return r.rows[0]?.storage_key ? mediaUrl(r.rows[0].storage_key) : null; };

interface Page { title: string; description: string; image: string | null; path: string; type: string; jsonld?: object; body?: string }

function render(p: Page) {
  const url = `${SITE()}${p.path}`; const title = `${p.title} | twiqo`;
  const ld = p.jsonld ? `<script type="application/ld+json">${JSON.stringify(p.jsonld).replace(/</g, '\\u003c')}</script>` : '';
  return `<!doctype html><html lang="en-CA"><head><meta charset="utf-8"><title>${esc(title)}</title>
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="description" content="${esc(p.description)}"><link rel="canonical" href="${esc(url)}">
<meta property="og:site_name" content="twiqo"><meta property="og:type" content="${esc(p.type)}"><meta property="og:title" content="${esc(p.title)}"><meta property="og:description" content="${esc(p.description)}"><meta property="og:url" content="${esc(url)}">
${p.image ? `<meta property="og:image" content="${esc(p.image)}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${esc(p.image)}">` : '<meta name="twitter:card" content="summary">'}
<meta name="twitter:title" content="${esc(p.title)}"><meta name="twitter:description" content="${esc(p.description)}">${ld}</head>
<body><main><h1>${esc(p.title)}</h1><p>${esc(p.description)}</p>${p.body ?? ''}<p><a href="${esc(url)}">Open in twiqo</a> · twiqo: Connect. Discover. Move.</p></main></body></html>`;
}

const notFound = (res: any) => res.status(404).set('X-Robots-Tag', 'noindex').type('html').send(`<!doctype html><html lang="en-CA"><head><meta charset="utf-8"><title>Not available | twiqo</title><meta name="robots" content="noindex"></head><body><h1>This page isn't available</h1><p><a href="${esc(SITE())}">Go to twiqo</a></p></body></html>`);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG = /^[a-z0-9][a-z0-9_-]{0,60}$/i;
const ACTIVE_USER = (col: string) => `EXISTS (SELECT 1 FROM users su WHERE su.id = ${col} AND su.status = 'active')`;

const builders: Record<string, (id: string) => Promise<Page | null>> = {
  async l(id) {
    if (!UUID.test(id)) return null;
    const r = (await pool.query(
      `SELECT l.* FROM listings l WHERE l.id=$1 AND l.status='active' AND l.visibility='public' AND l.expires_at > now() AND ${ACTIVE_USER('l.seller_id')}`, [id])).rows[0];
    if (!r) return null;
    const image = await imgKey(`SELECT m.storage_key FROM listing_media lm JOIN media_assets m ON m.id=lm.media_id WHERE lm.listing_id=$1 ORDER BY lm.position LIMIT 1`, id);
    const price = money(r.price_cents, r.price_type); const where = [r.city, r.province].filter(Boolean).join(', ');
    const delivery = r.fulfillment?.delivery ? ' Delivery available through twiqo Move.' : '';
    return { title: `${r.title} - ${price}${where ? ` in ${r.city}` : ''}`, description: clip(`${r.description} ${where ? `Listed in ${where}.` : ''}${delivery}`, 200), image, path: `/l/${id}`, type: 'product',
      jsonld: { '@context': 'https://schema.org', '@type': 'Product', name: r.title, description: clip(r.description, 500), ...(image ? { image: [image] } : {}),
        offers: { '@type': 'Offer', price: (r.price_type === 'free' ? 0 : r.price_cents / 100).toFixed(2), priceCurrency: r.currency || 'CAD', availability: 'https://schema.org/InStock', url: `${SITE()}/l/${id}`, itemCondition: r.condition === 'new' ? 'https://schema.org/NewCondition' : 'https://schema.org/UsedCondition' } } };
  },
  async u(username) {
    if (!SLUG.test(username)) return null;
    const r = (await pool.query(
      `SELECT u.id, u.username, p.display_name, p.bio, p.avatar_media_id, p.privacy, p.city, p.province, p.verification_level FROM users u JOIN user_profiles p ON p.user_id=u.id WHERE u.username=$1 AND u.status='active'`, [username])).rows[0];
    if (!r) return null;
    const showCity = r.privacy?.show_location !== false && r.city;
    const image = r.avatar_media_id ? await imgKey(`SELECT storage_key FROM media_assets WHERE id=$1`, r.avatar_media_id) : null;
    return { title: `${r.display_name} (@${r.username})`, description: clip(r.bio || `${r.display_name} on twiqo${showCity ? ` · ${r.city}, ${r.province}` : ''}. Connect, discover and move.`, 200), image, path: `/u/${r.username}`, type: 'profile' };
  },
  async b(slug) {
    if (!SLUG.test(slug)) return null;
    const r = (await pool.query(`SELECT * FROM businesses WHERE slug=$1 AND status='active'`, [slug])).rows[0];
    if (!r) return null;
    const image = r.logo_media_id ? await imgKey(`SELECT storage_key FROM media_assets WHERE id=$1`, r.logo_media_id) : null;
    const where = [r.city, r.province].filter(Boolean).join(', ');
    return { title: `${r.name}${where ? ` in ${r.city}` : ''}`, description: clip(r.description || `${r.name}${where ? `, ${where}` : ''}. Shop and arrange delivery on twiqo.`, 200), image, path: `/b/${r.slug}`, type: 'website',
      jsonld: { '@context': 'https://schema.org', '@type': 'LocalBusiness', name: r.name, description: clip(r.description, 300), ...(image ? { image } : {}), ...(r.city ? { address: { '@type': 'PostalAddress', addressLocality: r.city, addressRegion: r.province, addressCountry: 'CA' } } : {}) } };
  },
  async c(slug) {
    if (!SLUG.test(slug)) return null;
    const r = (await pool.query(`SELECT * FROM groups WHERE slug=$1 AND status='active' AND visibility='public'`, [slug])).rows[0];
    if (!r) return null;
    const image = r.cover_media_id ? await imgKey(`SELECT storage_key FROM media_assets WHERE id=$1`, r.cover_media_id) : null;
    return { title: `${r.name} (circle)`, description: clip(`${r.description} ${r.member_count} member${r.member_count === 1 ? '' : 's'}${r.city ? ` · ${r.city}` : ''}.`, 200), image, path: `/c/${r.slug}`, type: 'website' };
  },
  async j(id) {
    if (!UUID.test(id)) return null;
    const r = (await pool.query(`SELECT j.* FROM journeys j WHERE j.id=$1 AND j.status IN ('open','full') AND j.departure_at > now() - interval '1 day' AND ${ACTIVE_USER('j.driver_id')}`, [id])).rows[0];
    if (!r) return null;
    return { title: `${r.origin_city} to ${r.dest_city} on ${dateText(r.departure_at)} - ${r.price_type === 'fixed' ? '' : 'from '}${money(r.price_cents)}`, description: clip(`A driver is travelling ${r.origin_city} to ${r.dest_city} with ${r.remaining_kg} kg of space left. ${r.description ?? ''}`, 200), image: null, path: `/j/${id}`, type: 'website' };
  },
  async r(id) {
    if (!UUID.test(id)) return null;
    const r = (await pool.query(`SELECT r.* FROM transport_requests r WHERE r.id=$1 AND r.visibility='public' AND r.status='open' AND ${ACTIVE_USER('r.requester_id')}`, [id])).rows[0];
    if (!r) return null;
    return { title: `${r.title}: ${r.origin_city} to ${r.dest_city}`, description: clip(`Someone needs this moved from ${r.origin_city} to ${r.dest_city}. ${r.description ?? ''}`, 200), image: null, path: `/r/${id}`, type: 'website' };
  },
  async s(id) {
    if (!UUID.test(id)) return null;
    const r = (await pool.query(`SELECT s.* FROM transport_services s WHERE s.id=$1 AND s.status='active' AND ${ACTIVE_USER('s.provider_id')}`, [id])).rows[0];
    if (!r) return null;
    return { title: `${r.title} in ${r.service_city}`, description: clip(`Delivery service around ${r.service_city} (${r.service_radius_km} km). ${r.description ?? ''}`, 200), image: null, path: `/s/${id}`, type: 'website' };
  },
  async post(id) {
    if (!UUID.test(id)) return null;
    const r = (await pool.query(
      `SELECT p.*, pr.display_name FROM posts p JOIN user_profiles pr ON pr.user_id=p.author_id
        WHERE p.id=$1 AND p.status='active' AND p.visibility='public' AND p.group_id IS NULL AND ${ACTIVE_USER('p.author_id')}`, [id])).rows[0];
    if (!r || !r.body) return null;
    const image = await imgKey(`SELECT m.storage_key FROM post_media pm JOIN media_assets m ON m.id=pm.media_id WHERE pm.post_id=$1 ORDER BY pm.position LIMIT 1`, id);
    return { title: `${r.display_name} on twiqo`, description: clip(r.body, 200), image, path: `/post/${id}`, type: 'article' };
  },
};

share.get('/share/:kind/:id', wrap(async (req, res) => {
  const build = builders[String(req.params.kind)];
  const page = build ? await build(String(req.params.id)) : null;
  if (!page) return notFound(res);
  res.set('Cache-Control', 'public, max-age=300').type('html').send(render(page));
}));

shareRoot.get('/robots.txt', (_req, res) => {
  res.type('text/plain').send(
    `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /messages\nDisallow: /settings\nDisallow: /admin\nDisallow: /bookings\nDisallow: /offers\nDisallow: /notifications\nDisallow: /saved\nSitemap: ${SITE()}/sitemap.xml\n`);
});

shareRoot.get('/sitemap.xml', wrap(async (_req, res) => {
  const [l, b, c, j, u] = await Promise.all([
    pool.query(`SELECT id, updated_at FROM listings l WHERE status='active' AND visibility='public' AND expires_at > now() AND ${ACTIVE_USER('l.seller_id')} ORDER BY updated_at DESC LIMIT 20000`),
    pool.query(`SELECT slug, created_at FROM businesses WHERE status='active' ORDER BY created_at DESC LIMIT 5000`),
    pool.query(`SELECT slug, created_at FROM groups WHERE status='active' AND visibility='public' ORDER BY member_count DESC LIMIT 5000`),
    pool.query(`SELECT j.id, j.created_at FROM journeys j WHERE j.status='open' AND j.departure_at > now() AND ${ACTIVE_USER('j.driver_id')} ORDER BY j.departure_at LIMIT 5000`),
    pool.query(`SELECT u.username, u.created_at FROM users u WHERE u.status='active' AND EXISTS (SELECT 1 FROM listings l WHERE l.seller_id=u.id AND l.status='active') LIMIT 5000`),
  ]);
  const url = (path: string, d?: Date) => `<url><loc>${esc(SITE() + path)}</loc>${d ? `<lastmod>${new Date(d).toISOString().slice(0, 10)}</lastmod>` : ''}</url>`;
  const out = [url('/'), url('/market'), url('/move'), url('/circles'),
    ...l.rows.map((r) => url(`/l/${r.id}`, r.updated_at)), ...b.rows.map((r) => url(`/b/${r.slug}`, r.created_at)), ...c.rows.map((r) => url(`/c/${r.slug}`, r.created_at)),
    ...j.rows.map((r) => url(`/j/${r.id}`, r.created_at)), ...u.rows.map((r) => url(`/u/${r.username}`, r.created_at))];
  res.set('Cache-Control', 'public, max-age=3600').type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${out.join('')}</urlset>`);
}));
