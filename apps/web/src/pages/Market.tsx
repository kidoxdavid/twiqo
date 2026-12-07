import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { api, track } from '../api';
import { useAuth } from '../auth';
import { Comments, ListingCard, shareLink, useRequireAuth, useToggle } from '../components/cards';
import { Icon } from '../components/Icon';
import { useToast } from '../components/Toast';
import { OfferDialog } from '../components/transport';
import { DeliveryCard } from '../components/movehome';
import { BoostButton } from '../components/payments';
import { SaveSearchButton } from '../components/tools';
import { DiscoverStrip, RecommendedListings, SimilarListings } from '../components/growth';
import { t, useLocale } from '../i18n';
import { Avatar, CONDITIONS, Menu, ReportDialog, State, Verified, ago, errMsg, money } from '../components/ui';

export function Market() {
  useLocale();
  const [sp, setSp] = useSearchParams();
  const get = (k: string) => sp.get(k) ?? '';
  const set = (k: string, v: string) => { const n = new URLSearchParams(sp); v ? n.set(k, v) : n.delete(k); setSp(n, { replace: true }); };
  const [showFilters, setShowFilters] = useState(false); const [allCats, setAllCats] = useState(false); const { me } = useAuth();
  const cats = useQuery({ queryKey: ['cats'], queryFn: () => api('/categories'), staleTime: 300_000 });
  const params = { q: get('q'), category: get('category'), min_price: get('min') ? Math.round(Number(get('min')) * 100) : undefined, max_price: get('max') ? Math.round(Number(get('max')) * 100) : undefined, condition: get('condition'), city: get('city'), radius_km: get('city') ? get('radius') || 25 : undefined, sort: get('sort') || 'newest', delivery: get('delivery') ? '1' : undefined };
  const q = useInfiniteQuery({ queryKey: ['listings', params], initialPageParam: undefined as string | undefined, queryFn: ({ pageParam }) => api('/listings', { query: { ...params, cursor: pageParam, limit: 24 } }), getNextPageParam: (l) => l.next_cursor ?? undefined });
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  const parents: any[] = (cats.data?.items ?? []).filter((c: any) => !c.parent_id && !c.is_restricted);
  const ICON: Record<string, string> = { furniture: 'box', electronics: 'img', 'vehicles-parts': 'truck', vehicles: 'truck', 'sports-recreation': 'heart', 'clothing-fashion': 'user', 'baby-kids': 'users', 'books-education': 'list' };
  const city = get('city') || me?.city || '';
  return (
    <main className="main wide">
      <div className="b1mhead"><div><h1 className="page" style={{ padding: 0 }}>{t('market.title')}</h1><p className="muted" style={{ fontSize: 13 }}>{t('market.sub')}</p></div><Link to="/create/listing" className="btn"><Icon name="plus" />Sell an item</Link></div>
      <form className="row b1msearch" style={{ padding: '0 16px 12px' }} role="search" aria-label="Search the market" onSubmit={(e) => { e.preventDefault(); const v = (new FormData(e.currentTarget).get('q') as string).trim(); if (v) track('search', undefined, { q_len: v.length }); set('q', v); }}>
        <div className="searchbox" style={{ display: 'flex', maxWidth: 'none' }}><Icon name="search" /><input name="q" aria-label="Search listings" placeholder={t('market.search')} defaultValue={get('q')} key={get('q')} autoFocus={!!get('focus')} /></div>
        <button type="button" className="btn soft" aria-expanded={showFilters} aria-label="Filters" onClick={() => setShowFilters(!showFilters)}><Icon name="filter" /><span className="b1flt">{t('market.filters')}</span></button>
      </form>
      <div className="chips b1catchips" role="group" aria-label="Categories">
        <button className={`chip ${!get('category') ? 'on' : ''}`} onClick={() => set('category', '')}>{t('common.all')}</button>
        {cats.data?.items.map((c: any) => <button key={c.id} className={`chip ${get('category') === c.slug ? 'on' : ''}`} onClick={() => set('category', c.slug)}>{c.name}</button>)}
      </div>
      <div className="b1cats" role="group" aria-label="Categories">
        {(allCats ? parents : parents.slice(0, 5)).map((c: any) => <button key={c.id} className={`b1cat ${get('category') === c.slug ? 'on' : ''}`} onClick={() => set('category', get('category') === c.slug ? '' : c.slug)}><span className="b1ci"><Icon name={ICON[c.slug] ?? 'bag'} /></span>{c.name}</button>)}
        {parents.length > 5 && <button className="b1cat" onClick={() => setAllCats(!allCats)} aria-expanded={allCats}><span className="b1ci"><Icon name="list" /></span>{allCats ? 'Show fewer' : `All ${parents.length} categories`}</button>}
      </div>
      {!get('q') && !get('category') && <Link to="/move" className="card mv-banner"><span className="trust"><Icon name="truck" /></span><span className="sp"><b>{t('market.banner')}</b><small>{t('market.banner_d')}</small></span><span className="link">{t('market.banner_cta')}<Icon name="chev" className="xs" /></span></Link>}
      {showFilters && (
        <div className="filters">
          <div className="field"><label htmlFor="mn">Min $</label><input id="mn" className="input" inputMode="numeric" value={get('min')} onChange={(e) => set('min', e.target.value.replace(/\D/g, ''))} /></div>
          <div className="field"><label htmlFor="mx">Max $</label><input id="mx" className="input" inputMode="numeric" value={get('max')} onChange={(e) => set('max', e.target.value.replace(/\D/g, ''))} /></div>
          <div className="field"><label htmlFor="cd">Condition</label><select id="cd" className="input" value={get('condition')} onChange={(e) => set('condition', e.target.value)}><option value="">Any</option>{Object.entries(CONDITIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
          <div className="field"><label htmlFor="ci">Near city</label><input id="ci" className="input" placeholder="e.g. Calgary" defaultValue={get('city')} onBlur={(e) => set('city', e.target.value.trim())} /></div>
          <div className="field"><label htmlFor="rd">Radius</label><select id="rd" className="input" value={get('radius') || '25'} onChange={(e) => set('radius', e.target.value)}>{[10, 25, 50, 100, 250, 1000].map((r) => <option key={r} value={r}>{r} km</option>)}</select></div>
          <div className="field"><label htmlFor="so">Sort</label><select id="so" className="input" value={get('sort') || 'newest'} onChange={(e) => set('sort', e.target.value)}><option value="newest">Newest</option><option value="price_asc">Price: low to high</option><option value="price_desc">Price: high to low</option><option value="distance" disabled={!get('city')}>Nearest{!get('city') ? ' (pick a city)' : ''}</option></select></div>
        </div>
      )}
      {(get('q') || get('category') || get('city') || get('min') || get('max') || get('condition') || get('delivery')) && <div className="row" style={{ padding: '0 16px 8px' }}><SaveSearchButton kind="listing" suggestedName={get('q') || cats.data?.items.find((c: any) => c.slug === get('category'))?.name || 'My search'} params={{ ...(get('q') ? { q: get('q') } : {}), ...(get('category') ? { category: get('category') } : {}), ...(params.min_price !== undefined ? { min_price: params.min_price } : {}), ...(params.max_price !== undefined ? { max_price: params.max_price } : {}), ...(get('condition') ? { condition: get('condition') } : {}), ...(get('city') ? { city: get('city'), radius_km: Number(get('radius') || 25) } : {}) }} /></div>}
      <div className="b1sort"><h2 className="sec">{get('q') ? `Results for “${get('q')}”` : 'Fresh near you'}</h2><div className="chips" role="group" aria-label="Sort and quick filters">
        <button className={`chip ${(get('sort') || 'newest') === 'newest' ? 'on' : ''}`} onClick={() => set('sort', '')}>Newest</button>
        {!!city && <button className={`chip ${get('sort') === 'distance' ? 'on' : ''}`} onClick={() => { const n = new URLSearchParams(sp); if (!get('city')) n.set('city', city); n.set('sort', 'distance'); setSp(n, { replace: true }); }}>Closest</button>}
        <button className={`chip ${get('sort') === 'price_asc' ? 'on' : ''}`} onClick={() => set('sort', 'price_asc')}>Price: low</button>
        <button className={`chip ${get('delivery') ? 'on' : ''}`} aria-pressed={!!get('delivery')} onClick={() => set('delivery', get('delivery') ? '' : '1')}>Can be delivered</button>
      </div></div>
      {q.isLoading ? <State kind="loading" /> : q.isError ? <State kind="error" text={(q.error as Error).message} /> : items.length === 0
        ? <State kind="empty" title={t('market.none')} text={t('market.none_text')} action={<div className="row" style={{ justifyContent: 'center' }}><button className="btn ghost" onClick={() => setSp({}, { replace: true })}>{t('market.clear')}</button><Link className="btn" to="/create/listing">{t('market.sell')}</Link></div>} />
        : <><div className="grid">{items.map((l: any) => <ListingCard key={l.id} l={l} />)}</div>
          {q.hasNextPage && <div style={{ textAlign: 'center', padding: 20 }}><button className="btn ghost" disabled={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>{q.isFetchingNextPage ? 'Loading…' : 'Load more'}</button></div>}</>}
    </main>
  );
}

/** Plain words about how the buyer gets the item, and when the address is shared. */
function HowGet({ l }: { l: any }) {
  const f = l.fulfillment ?? {};
  return (
    <div className="card pad col b1howget" style={{ gap: 10 }}><h3 style={{ fontSize: 15 }}>How you get it</h3>
      {f.pickup && <div className="row" style={{ alignItems: 'flex-start' }}><Icon name="pin" /><span className="sm"><b>Pickup</b> — exact address is shared only after the seller accepts</span></div>}
      {f.delivery && <div className="row" style={{ alignItems: 'flex-start' }}><Icon name="truck" /><span className="sm"><b>Delivery available</b> — a driver can bring it. Pay in twiqo; the driver is paid after you confirm</span></div>}
      {f.shipping && <div className="row" style={{ alignItems: 'flex-start' }}><Icon name="box" /><span className="sm"><b>Shipping</b> — the seller posts it</span></div>}
    </div>
  );
}

export function ListingDetail() {
  const { id } = useParams(); const nav = useNavigate(); const { me } = useAuth(); const toast = useToast(); const guard = useRequireAuth();
  const [img, setImg] = useState(0); const [report, setReport] = useState(false); const [offer, setOffer] = useState(false);
  const q = useQuery({ queryKey: ['listing', id], queryFn: () => api(`/listings/${id}`) });
  const l = q.data;
  const like = useToggle('reactions', 'listing', id!, l?.viewer.liked ?? false, l?.counts.likes ?? 0);
  const save = useToggle('saves', 'listing', id!, l?.viewer.saved ?? false);
  if (q.isLoading) return <main className="main wide"><State kind="loading" /></main>;
  if (q.isError) return <main className="main wide"><State h1 kind="empty" title="This listing isn't available" text="It may have been sold, removed, or is private." action={<Link className="btn" to="/market">Browse the market</Link>} /></main>;
  const mine = l.viewer.is_owner;
  async function setStatus(status: string) { try { await api(`/listings/${id}`, { method: 'PATCH', body: { status } }); toast('Updated'); q.refetch(); } catch (e) { toast(errMsg(e), 'err'); } }
  return (
    <main className="main wide">
      <div style={{ padding: '0 16px 8px' }}><button className="row muted" onClick={() => nav(-1)}><Icon name="back" />Back</button></div>
      <div className="detail">
        <div>
          <div className="hero">{l.images[img] ? <img src={l.images[img].url} alt={l.title} /> : <div className="noimg"><Icon name="bag" /></div>}</div>
          {l.images.length > 1 && <div className="thumbs">{l.images.map((m: any, i: number) => <img key={m.id} src={m.thumb_url} alt={`Photo ${i + 1}`} className={i === img ? 'on' : ''} onClick={() => setImg(i)} />)}</div>}
        </div>
        <div className="col">
          <div className="row wrap"><span className="pill b">{l.category.name}</span>{l.featured && <span className="pill a">Featured</span>}{l.status !== 'active' && <span className="pill a">{l.status === 'pending_review' ? 'Under review' : l.status}</span>}</div>
          <h1 style={{ fontSize: 22, letterSpacing: -0.5, fontWeight: 800 }}>{l.title}</h1>
          <div className="price">{money(l.price_cents, l.price_type)} {l.price_type === 'negotiable' && <span className="pill t" style={{ verticalAlign: 'middle' }}>Negotiable</span>}</div>
          <div className="muted sm">{CONDITIONS[l.condition]} · {l.location.city}, {l.location.province} · Listed {ago(l.created_at)} ago · Quantity {l.quantity}</div>
                    {!mine && <div className="buybar">
            <button className="btn ghost" onClick={() => guard(() => nav(`/messages/new?to=${l.seller.id}&listing=${l.id}`))}><Icon name="chat" />Message</button>
            {l.status === 'active' && <button className="btn" style={{ flex: 1 }} onClick={() => guard(() => setOffer(true))}>{l.price_type === 'fixed' ? 'Buy at listed price' : l.price_type === 'free' ? 'Ask for it' : 'Make an offer'}</button>}
          </div>}
          {!mine && l.fulfillment.delivery && l.status === 'active' && <DeliveryCard l={l} />}
          <HowGet l={l} />
          <Link to={l.business ? `/b/${l.business.slug}` : `/u/${l.seller.username}`} className="card pad row b1seller"><Avatar user={l.seller} size={52} /><div style={{ minWidth: 0 }}><b>{l.business?.name ?? l.seller.display_name} {(l.business?.verified || l.seller.verification_level === 'identity') && <span className="badge b-green">✓ ID verified</span>}</b>
            <div className="muted sm">{l.business ? 'Business' : [l.seller_stats?.rating_count ? `★ ${l.seller_stats.rating_avg} (${l.seller_stats.rating_count})` : 'New seller', `${l.seller_stats?.sales ?? 0} sale${l.seller_stats?.sales === 1 ? '' : 's'}`, l.seller_stats?.reply_hours != null ? `replies in ~${l.seller_stats.reply_hours < 1 ? 'under an hour' : `${Math.round(l.seller_stats.reply_hours)} hour${Math.round(l.seller_stats.reply_hours) === 1 ? '' : 's'}`}` : null].filter(Boolean).join(' · ')}</div></div><span className="sp" /><span className="btn sm ghost">View shop</span></Link>
          {l.description && <p style={{ whiteSpace: 'pre-wrap', lineHeight: 1.55 }}>{l.description}</p>}
          {l.tags.length > 0 && <div className="row wrap">{l.tags.map((t: string) => <Link key={t} className="pill" to={`/market?q=${t}`}>#{t}</Link>)}</div>}
          <div className="row wrap">
            {mine ? <>
              {l.status === 'active' && <><button className="btn teal" onClick={() => setStatus('sold')}>Mark as sold</button><button className="btn soft" onClick={() => setStatus('reserved')}>Reserve</button></>}
              {['reserved', 'sold'].includes(l.status) && <button className="btn" onClick={() => setStatus('active')}>Relist</button>}
              <button className="btn ghost" onClick={async () => { if (confirm('Remove this listing?')) { try { await api(`/listings/${id}`, { method: 'DELETE' }); nav('/market'); } catch (e) { toast(errMsg(e), 'err'); } } }}>Remove</button>
              <Link className="btn soft" to="/offers">View offers</Link>
              {l.status === 'active' && !l.featured && <BoostButton targetType="listing" targetId={l.id} />}
              {['active', 'expired'].includes(l.status) && <button className="btn soft" onClick={async () => { try { await api(`/listings/${id}/renew`, { body: {} }); toast('Renewed for another 30 days'); q.refetch(); } catch (e) { toast(errMsg(e), 'err'); } }}>{l.status === 'expired' ? 'Relist' : 'Renew'}</button>}
            </> : <>
              {l.status === 'active' && <button className="btn teal" onClick={() => guard(() => nav(`/create/request?listing=${l.id}`))}><Icon name="truck" />Get it moved</button>}</>}
            <button className={`btn soft ${like.on ? '' : ''}`} onClick={like.toggle} aria-pressed={like.on} aria-label="Like"><Icon name="heart" fill={like.on} />{like.count}</button>
            <button className="btn soft" onClick={save.toggle} aria-pressed={save.on} aria-label="Save"><Icon name="save" fill={save.on} /></button>
            <button className="btn soft" onClick={() => shareLink(`/l/${l.id}`, l.title, toast)} aria-label="Share"><Icon name="share" /></button>
            {!mine && <Menu items={[{ label: 'Report listing', onClick: () => guard(() => setReport(true)) }]} />}
          </div>
          <div className="muted sm">Meet in a public place and never send money before you've seen the item.</div>
          <h2 className="sec" style={{ marginTop: 14 }}>Questions &amp; comments</h2>
          <Comments target={{ type: 'listing', id: l.id }} />
        </div>
      </div>
      {offer && <OfferDialog target={{ kind: 'goods', listing: l }} onClose={() => setOffer(false)} />}
      {report && <ReportDialog target={{ type: 'listing', id: l.id }} onClose={() => setReport(false)} />}
      <SimilarListings id={l.id} />
    </main>
  );
}
