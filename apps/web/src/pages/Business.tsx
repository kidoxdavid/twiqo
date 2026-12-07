import { Icon } from '../components/Icon';
import { ClipStrip } from '../components/discover';
import { t } from '../i18n';
import { BulkUpload } from '../components/tools';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { ListingCard, useRequireAuth } from '../components/cards';
import { useToast } from '../components/Toast';
import { Avatar, State, Verified, cash, errMsg } from '../components/ui';

const ROLES: [string, string][] = [['manager', 'Manager'], ['listing_manager', 'Listing manager'], ['customer_support', 'Customer support'], ['delivery_coordinator', 'Delivery coordinator']];

const stars = (n: number | null) => n === null ? null : `★ ${n.toFixed(1)}`;

export function BusinessPage() {
  const { slug } = useParams(); const qc = useQueryClient(); const toast = useToast(); const guard = useRequireAuth(); const nav = useNavigate();
  const [tab, setTab] = useState<'products' | 'about' | 'reviews' | 'posts'>('products');
  const b = useQuery({ queryKey: ['biz', slug], queryFn: () => api(`/businesses/${slug}`) });
  const listings = useQuery({ queryKey: ['bizlist', b.data?.id], enabled: !!b.data, queryFn: async () => (await api('/listings', { query: { business: slug, limit: 50 } })).items });
  const team = useQuery({ queryKey: ['team', b.data?.id], enabled: !!b.data?.viewer.role && tab === 'about', queryFn: () => api(`/businesses/${b.data.id}/members`) });
  const [member, setMember] = useState(''); const [role, setRole] = useState('listing_manager');
  if (b.isLoading) return <main className="main"><State kind="loading" /></main>;
  if (b.isError) return <main className="main"><State h1 kind="empty" title="Business not found" action={<Link className="btn" to="/">Back home</Link>} /></main>;
  const x = b.data; const canTeam = ['owner', 'manager'].includes(x.viewer.role); const st = x.stats ?? { rating: null, review_count: 0, sales: 0 };
  const follow = () => guard(async () => { try { await api(`/follows/business/${x.id}`, { method: x.viewer.following ? 'DELETE' : 'POST' }); qc.invalidateQueries({ queryKey: ['biz'] }); } catch (e) { toast(errMsg(e), 'err'); } });
  const place = [x.city && `${x.city}${x.province ? `, ${x.province}` : ''}`, x.service_radius_km ? `serves ${x.service_radius_km} km` : null].filter(Boolean).join(' · ');
  const aside = <aside className="b6why card pad col"><b>Why shop here</b>
    <ul>{x.verification_status === 'verified' && <li><Icon name="shield" className="xs" /> Business checked by twiqo</li>}{st.rating !== null && <li><Icon name="heart" className="xs" /> {st.rating.toFixed(1)} from {st.review_count} review{st.review_count === 1 ? '' : 's'}</li>}{st.sales > 0 && <li><Icon name="bag" className="xs" /> {st.sales} completed sale{st.sales === 1 ? '' : 's'} on twiqo</li>}{x.delivery && <li><Icon name="truck" className="xs" /> {t('store.delivers', { km: x.delivery.radius_km, city: x.delivery.city })}</li>}<li><Icon name="chat" className="xs" /> Chat before you buy</li></ul>
    {place && <div className="muted sm">{place}</div>}</aside>;
  return (
    <main className="main b6bp">
      <div className="cover" style={x.cover_url ? { backgroundImage: `url(${x.cover_url})` } : undefined} />
      <div className="phead">
        <div style={{ border: '4px solid #fff', borderRadius: '50%', width: 92, height: 92, background: '#fff' }}><Avatar user={{ display_name: x.name, avatar_url: x.logo_url }} size={84} /></div>
        <h1 style={{ fontSize: 22, fontWeight: 800, letterSpacing: -0.4, marginTop: 8 }}>{x.name} {x.verification_status === 'verified' && <Verified />}</h1>
        <div className="muted sm">{x.category ?? 'Business'}{place ? ` · ${place}` : ''}</div>
        <div className="row wrap" style={{ gap: 6, margin: '8px 0 2px' }}>
          {x.verification_status === 'verified' && <span className="pill b"><Icon name="shield" className="xs" />{t('store.checked')}</span>}
          {st.rating !== null && <span className="pill a">{stars(st.rating)} ({st.review_count})</span>}
          {st.sales > 0 && <span className="pill">{st.sales} sale{st.sales === 1 ? '' : 's'}</span>}
          {x.delivery && <span className="pill t"><Icon name="truck" className="xs" />{t('store.delivers', { km: x.delivery.radius_km, city: x.delivery.city })}</span>}</div>
        <div className="stats"><div className="stat"><b>{x.follower_count}</b><span>Followers</span></div><div className="stat"><b>{x.listing_count}</b><span>Products</span></div></div>
        <div className="row wrap">{x.viewer.role ? <><Link className="btn" to={`/b/${x.slug}/manage`}>Manage business</Link><Link className="btn soft" to="/create/listing">Add a product</Link>{['owner', 'manager', 'listing_manager'].includes(x.viewer.role) && <BulkUpload businessId={x.id} />}</> :
          <><button className={`btn ${x.viewer.following ? 'soft' : ''}`} style={{ flex: 1 }} onClick={follow}>{x.viewer.following ? 'Following' : 'Follow'}</button>
            <button className="btn ghost" style={{ flex: 1 }} onClick={() => guard(() => x.owner_username ? nav(`/messages/new?to=${x.owner_id}`) : x.contact_email && (window.location.href = `mailto:${x.contact_email}`))}>Message</button></>}</div>
      </div>
      <div className="b6cols">
        <div className="b6main">
          <div className="chips b1cchips" role="tablist" style={{ marginTop: 14 }}>{([['products', 'Products'], ['about', 'About'], ['reviews', 'Reviews'], ['posts', 'Posts']] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={`chip ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{l}</button>)}</div>
          {tab === 'products' && <>
            <ClipStrip title={t('discover.watch_shop')} query={{ business: x.id }} />
            {listings.isLoading ? <State kind="loading" /> : listings.data?.length ? <div className="grid">{listings.data.map((l: any) => <ListingCard key={l.id} l={l} />)}</div> : <State kind="empty" title="No products yet" />}</>}
          {tab === 'about' && <div className="col" style={{ padding: '12px 16px' }}>
            {x.description ? <p style={{ lineHeight: 1.55 }}>{x.description}</p> : <div className="muted">This business has not added a description yet.</div>}
            {place && <div className="card pad sm"><b>Where</b><div className="muted">{place}</div></div>}
            {x.viewer.role && <>
              <h2 className="sec" style={{ margin: '10px 0 0' }}>Team</h2>
              <div className="card">
                {team.data?.items.map((m: any) => <div key={m.id} className="row pad"><Avatar user={m} size={34} /><div><b>{m.display_name}</b><div className="muted sm">@{m.username}</div></div><span className="sp" /><span className="pill">{m.role.replace('_', ' ')}</span>
                  {canTeam && m.role !== 'owner' && <button className="btn sm soft" onClick={async () => { try { await api(`/businesses/${x.id}/members/${m.username}`, { method: 'DELETE' }); team.refetch(); } catch (e) { toast(errMsg(e), 'err'); } }}>Remove</button>}</div>)}
                {canTeam && <form className="row pad wrap" onSubmit={async (e) => { e.preventDefault(); try { await api(`/businesses/${x.id}/members/${member.replace(/^@/, '')}`, { method: 'PUT', body: { role } }); setMember(''); team.refetch(); toast('Team updated'); } catch (er) { toast(errMsg(er), 'err'); } }}>
                  <input className="input" style={{ flex: 1, minWidth: 140 }} aria-label="Username" placeholder="Username to add" value={member} onChange={(e) => setMember(e.target.value)} required />
                  <select className="input" style={{ width: 'auto' }} aria-label="Role" value={role} onChange={(e) => setRole(e.target.value)}>{ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select><button className="btn">Add</button></form>}
              </div></>}</div>}
          {tab === 'reviews' && <div style={{ padding: '12px 16px' }}>{st.rating !== null ? <div className="card pad row"><b style={{ fontSize: 28 }}>{st.rating.toFixed(1)}</b><div><div>★★★★★</div><div className="muted sm">{st.review_count} review{st.review_count === 1 ? '' : 's'} from buyers after completed orders. Open the owner's profile to read them.</div></div></div> : <State kind="empty" title="No reviews yet" text="Buyers can review after a completed order." />}</div>}
          {tab === 'posts' && <BizPosts ownerId={x.owner_username} />}
        </div>
        {aside}
      </div>
    </main>
  );
}

function BizPosts({ ownerId }: { ownerId?: string }) {
  const q = useQuery({ queryKey: ['bizposts', ownerId], enabled: !!ownerId, queryFn: () => api(`/users/${ownerId}/posts`).catch(() => ({ items: [] })) });
  if (!ownerId || q.isLoading) return <State kind="loading" />;
  if (!q.data?.items?.length) return <State kind="empty" title="No posts yet" text="Follow to see updates from this business." />;
  return <div className="col" style={{ padding: '12px 16px' }}>{q.data.items.map((p: any) => <div key={p.id} className="card pad">{p.body}</div>)}</div>;
}

const dlt = (a: number, b: number) => b === 0 ? (a > 0 ? 'new' : '–') : `${a >= b ? '▲' : '▼'} ${Math.abs(Math.round(((a - b) / b) * 100))}%`;

export function BusinessHub() {
  const { slug } = useParams(); const qc = useQueryClient(); const toast = useToast(); const [days, setDays] = useState(30);
  const b = useQuery({ queryKey: ['biz', slug], queryFn: () => api(`/businesses/${slug}`) });
  const h = useQuery({ queryKey: ['bizhub', b.data?.id, days], enabled: !!b.data?.viewer.role, queryFn: () => api(`/businesses/${b.data.id}/hub`, { query: { days } }) });
  if (b.isLoading) return <main className="main"><State kind="loading" /></main>;
  if (b.isError || !b.data.viewer.role) return <main className="main"><State kind="empty" title="Only the business team can see this" action={<Link className="btn" to={`/b/${slug}`}>View the public page</Link>} /></main>;
  const x = b.data; const d = h.data; const a = d?.attention; const k = d?.kpi;
  const max = Math.max(1, ...((d?.daily ?? []) as any[]).map((r) => r.views));
  const items: [string, string, string][] = a ? ([
    [a.offers_waiting, `${a.offers_waiting} offer${a.offers_waiting === 1 ? '' : 's'} waiting for your reply`, '/offers'],
    [a.orders_open, `${a.orders_open} order${a.orders_open === 1 ? '' : 's'} to complete`, '/bookings'],
    [a.expiring, `${a.expiring} listing${a.expiring === 1 ? '' : 's'} expiring or expired`, '#listings'],
    [a.in_review, `${a.in_review} listing${a.in_review === 1 ? '' : 's'} in review`, '#listings']] as any[]).filter((r) => r[0] > 0).map((r) => [r[0], r[1], r[2]]) : [];
  const renew = async (id: string) => { try { await api(`/listings/${id}/renew`, { method: 'POST', body: {} }); toast('Listing renewed'); qc.invalidateQueries({ queryKey: ['bizhub'] }); } catch (e) { toast(errMsg(e), 'err'); } };
  const kp: [string, number, string][] = k ? [['Views', k.views, dlt(k.views, k.views_prev)], ['Offers', k.offers, dlt(k.offers, k.offers_prev)], ['Sales', k.sales, dlt(k.sales, k.sales_prev)], ['Followers', k.followers, k.new_followers ? `+${k.new_followers} new` : '–']] : [];
  return <main className="main wide b6hub">
    <div className="row wrap" style={{ padding: '0 16px 4px' }}><Avatar user={{ display_name: x.name, avatar_url: x.logo_url }} size={44} /><div style={{ flex: 1, minWidth: 0 }}><h1 style={{ fontSize: 22, fontWeight: 800 }}>{x.name}</h1><div className="muted sm">Business hub · <Link to={`/b/${x.slug}`} style={{ textDecoration: 'underline' }}>View public page</Link></div></div>
      <div className="row">{[7, 30, 90].map((n) => <button key={n} className={`pill ${days === n ? 'b' : ''}`} onClick={() => setDays(n)}>{n} days</button>)}</div></div>
    {h.isLoading ? <State kind="loading" /> : h.isError ? <State kind="error" /> : <div className="col" style={{ padding: '0 16px' }}>
      {items.length > 0 ? <div className="b6need card pad col"><b>{items.length === 1 ? '1 thing needs you' : `${items.length} things need you`}</b>{items.map(([, l, to]) => to.startsWith('#') ? <a key={l} href={to} className="b6needrow">{l}<Icon name="chev" className="xs" /></a> : <Link key={l} to={to} className="b6needrow">{l}<Icon name="chev" className="xs" /></Link>)}</div>
        : <div className="b6need ok card pad"><b>You're all caught up</b><span className="muted sm"> No offers, orders or listings need you right now.</span></div>}
      <div className="b6kpis">{kp.map(([l, v, c]) => <div key={l} className="kpi"><span>{l}</span><b>{v.toLocaleString()}</b><small className={c.startsWith('▼') ? 'dn' : c.startsWith('▲') || c.startsWith('+') ? 'up' : ''}>{c === '–' ? 'no change' : `${c} vs last ${days} days`}</small></div>)}</div>
      <div className="b6row">
        <div className="card pad col" style={{ flex: 2 }}><b>Views per day</b>
          <div className="row" style={{ alignItems: 'flex-end', gap: 3, height: 110 }} role="img" aria-label="Views per day">{d.daily.map((r: any) => <div key={r.day} title={`${String(r.day).slice(0, 10)}: ${r.views}`} style={{ flex: 1, minWidth: 2, background: 'var(--blue)', borderRadius: 3, height: `${Math.max(4, (r.views / max) * 100)}%` }} />)}</div>
          <div className="muted sm">Views are counted from when analytics were switched on and exclude your own visits.</div></div>
        <div className="card pad col b6qa" style={{ flex: 1 }}><b>Do next</b>
          <Link className="btn" to="/ads/new"><Icon name="bolt" />Promote a listing</Link>
          <Link className="btn soft" to="/create/post">Post to followers</Link>
          <Link className="btn soft" to="/settings/profile">Edit storefront</Link>
          <Link className="btn ghost" to="/settings/pro">Business Pro</Link></div></div>
      <h2 className="sec" id="listings" style={{ margin: '6px 0 0' }}>Your listings</h2>
      {d.listings.length === 0 ? <State kind="empty" title="No listings yet" action={<Link className="btn" to="/create/listing">Add a product</Link>} /> :
        <div className="card b6tbl">{d.listings.map((l: any) => { const exp = l.expires_at ? Math.ceil((+new Date(l.expires_at) - Date.now()) / 864e5) : null; const late = l.status === 'expired' || (exp !== null && exp <= 7);
          return <div key={l.id} className="b6trow"><Link to={`/l/${l.id}`} className="b6tt"><b>{l.title}</b><span className="muted sm">{cash(l.price_cents)}{l.status === 'pending_review' ? ' · in review' : l.status === 'rejected' ? ' · rejected' : ''}</span></Link>
            <span className="sm b6num"><b>{l.views}</b> views</span><span className="sm b6num"><b>{l.offers}</b> offers</span>
            {late ? <button className="btn sm" onClick={() => renew(l.id)}>Renew{l.status === 'expired' ? ' (expired)' : ` · ${Math.max(exp ?? 0, 0)}d left`}</button> : <span className="muted sm b6num">{exp !== null ? `${exp}d left` : ''}</span>}</div>; })}</div>}
    </div>}
  </main>;
}

export function CreateBusiness() {
  const nav = useNavigate(); const toast = useToast(); const qc = useQueryClient();
  const [f, setF] = useState({ name: '', slug: '', category: '', city: '', description: '', contact_email: '' }); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value, ...(k === 'name' && !f.slug ? { slug: e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) } : {}) });
  return (
    <main className="main"><h1 className="page">Create a business page</h1>
      <form className="card pad col" style={{ margin: '0 16px' }} onSubmit={async (e) => { e.preventDefault(); setBusy(true); setErr(null); try { const b = await api('/businesses', { body: { name: f.name, slug: f.slug, category: f.category || undefined, city: f.city || undefined, description: f.description || undefined, contact_email: f.contact_email || undefined } }); qc.invalidateQueries({ queryKey: ['mybiz'] }); toast('Business created'); nav(`/b/${b.slug}`); } catch (x) { setErr(errMsg(x)); setBusy(false); } }}>
        <div className="field"><label htmlFor="n">Business name</label><input id="n" className="input" value={f.name} onChange={set('name')} required minLength={2} /></div>
        <div className="field"><label htmlFor="s">Page URL</label><input id="s" className="input" value={f.slug} onChange={set('slug')} required pattern="[a-z0-9-]{3,40}" /><span className="muted sm">twiqo.com/b/{f.slug || 'your-business'}</span></div>
        <div className="field"><label htmlFor="c">Category</label><input id="c" className="input" value={f.category} onChange={set('category')} placeholder="e.g. Furniture store" /></div>
        <div className="field"><label htmlFor="ci">City</label><input id="ci" className="input" value={f.city} onChange={set('city')} /></div>
        <div className="field"><label htmlFor="e">Contact email</label><input id="e" type="email" className="input" value={f.contact_email} onChange={set('contact_email')} /></div>
        <div className="field"><label htmlFor="d">About</label><textarea id="d" className="input" value={f.description} onChange={set('description')} /></div>
        <div className="muted sm">Verification badges are granted by twiqo after review.</div>
        {err && <div className="err" role="alert">{err}</div>}
        <button className="btn" disabled={busy}>{busy ? 'Creating…' : 'Create page'}</button>
      </form>
    </main>
  );
}
