import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, track } from '../api';
import { useAuth } from '../auth';
import { Comments, shareLink, useRequireAuth, useToggle } from '../components/cards';
import { Icon } from '../components/Icon';
import { useToast } from '../components/Toast';
import { CATEGORIES, CityInput, JourneyCard, MatchCard, OfferCard, OfferDialog, RequestCard, RouteMap, ServiceCard, Stars, VEHICLES, fmtDate, fmtDateTime, windowText, type Match } from '../components/transport';
import { HomeMap, RealMap, haveTiles, useMedia, type CityCount } from '../components/realmap';
import { BoostButton } from '../components/payments';
import { BookBundleDialog } from '../components/bundles';
import { ReturnSuggestions, RouteAlert } from '../components/tools';
import { t } from '../i18n';
import { HowLink } from '../components/movehome';
import { BrowseRequests } from './Explore';
import { AdSlot } from '../components/ads';
import { Avatar, Menu, Modal, ReportDialog, State, Verified, errMsg, money } from '../components/ui';

const isoDay = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function PlaceLine({ id, dot, value, onChange, placeholder, label }: { id: string; dot: 'a' | 'b'; value: string; onChange: (v: string) => void; placeholder: string; label: string }) {
  const q = useQuery({ queryKey: ['places', value], queryFn: () => api('/places', { query: { q: value } }), enabled: value.trim().length >= 2, staleTime: 300_000 });
  return <div className="mv2ln"><i className={`mv2dot ${dot}`} /><input id={id} aria-label={label} list={`${id}-dl`} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} autoComplete="off" /><datalist id={`${id}-dl`}>{q.data?.items.map((p: any) => <option key={`${p.city}${p.province}`} value={p.city}>{p.city}, {p.province}</option>)}</datalist></div>;
}
type Tab = 'journeys' | 'requests' | 'services' | 'matches';

export function Move() {
  const [sp, setSp] = useSearchParams(); const { me } = useAuth();
  const tab = (sp.get('tab') as Tab) || 'journeys';
  const [from, setFrom] = useState(sp.get('from') ?? ''); const [to, setTo] = useState(sp.get('to') ?? ''); const [date, setDate] = useState(sp.get('date') ?? '');
  const set = (k: string, v: string) => { const n = new URLSearchParams(sp); v ? n.set(k, v) : n.delete(k); setSp(n, { replace: true }); };
  const params = { from: sp.get('from') || undefined, to: sp.get('to') || undefined, city: tab === 'services' ? sp.get('from') || undefined : undefined, date_from: sp.get('date') || undefined, radius_km: 80, limit: 20, vehicle: sp.get('vehicle') || undefined, max_price_cents: sp.get('maxp') ? Number(sp.get('maxp')) * 100 : undefined, min_capacity_kg: sp.get('kg') || undefined, verified: sp.get('id') || undefined, insured: sp.get('ins') || undefined };
  const q = useInfiniteQuery({
    queryKey: ['move', tab, params], initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => api(`/transport/${tab}`, { query: { ...(tab === 'services' ? { city: params.city } : { from: params.from, to: params.to, date_from: params.date_from, radius_km: params.radius_km, ...(tab === 'journeys' ? { vehicle: params.vehicle, max_price_cents: params.max_price_cents, min_capacity_kg: params.min_capacity_kg, verified: params.verified, insured: params.insured } : {}) }), cursor: pageParam, limit: 20 } }),
    getNextPageParam: (l: any) => l.next_cursor ?? undefined, enabled: tab !== 'matches',
  });
  const items = q.data?.pages.flatMap((p: any) => p.items) ?? [];
  const desk = useMedia('(min-width:900px)');
  const cityCounts = (() => { const by = new Map<string, CityCount>(); for (const x of items) { const o = x.origin; if (!o?.city) continue; const c = by.get(o.city) ?? { city: o.city, lat: o.lat, lng: o.lng, drivers: 0, requests: 0 }; c[tab === 'requests' ? 'requests' : 'drivers']++; by.set(o.city, c); } return [...by.values()].slice(0, 12); })();
  const search = (e: React.FormEvent) => { e.preventDefault(); const n = new URLSearchParams(sp); for (const [k, v] of [['from', from], ['to', to], ['date', date]]) v ? n.set(k, v) : n.delete(k); setSp(n, { replace: true }); };
  const [postOpen, setPostOpen] = useState(false); const [tiles, setTiles] = useState(false);
  useEffect(() => { let on = true; haveTiles().then((v) => on && setTiles(v)); return () => { on = false; }; }, []);
  const swap = () => { setFrom(to); setTo(from); };
  const FILTER_KEYS = ['vehicle', 'maxp', 'kg', 'id', 'ins'];
  const noun = tab === 'journeys' ? 'driver' : tab === 'requests' ? 'request' : 'service';
  const [fOpen, setFOpen] = useState(false);
  const PRICES = [50, 100, 200, 500], KGS = [50, 100, 250, 500];
  const activeBits = [sp.get('vehicle') ? (VEHICLES as Record<string, string>)[sp.get('vehicle')!] ?? sp.get('vehicle') : '', sp.get('maxp') ? `Up to $${sp.get('maxp')}` : '', sp.get('kg') ? `${sp.get('kg')}+ kg free` : '', sp.get('id') ? 'Verified' : '', sp.get('ins') ? 'Insured' : ''].filter(Boolean) as string[];
  const clearFilters = () => { const n = new URLSearchParams(sp); FILTER_KEYS.forEach((k) => n.delete(k)); setSp(n, { replace: true }); };
  const Opt = ({ k, v, label }: { k: string; v: string; label: string }) => <button type="button" className={`chip ${(sp.get(k) ?? '') === v ? 'on' : ''}`} aria-pressed={(sp.get(k) ?? '') === v} onClick={() => set(k, v)}>{label}</button>;
  const filters = tab === 'journeys' && <>
    <button type="button" className="mv2sum" aria-haspopup="dialog" onClick={() => setFOpen(true)}><Icon name="filter" /><span className={activeBits.length ? 'on' : ''}>{activeBits.length ? activeBits.join(' · ') : 'Filters: any vehicle, price or space'}</span><i>Edit ⌄</i></button>
    {fOpen && <div className="scrim" onClick={() => setFOpen(false)}><div className="sheet mv2fs" role="dialog" aria-modal="true" aria-label="Filters" onClick={(e) => e.stopPropagation()}>
      <div className="grab" /><div className="row"><h2 className="sp" style={{ fontSize: 16 }}>Filters</h2>{activeBits.length > 0 && <button type="button" className="link" onClick={clearFilters}>Clear all</button>}</div>
      <div className="mv2g">Vehicle</div><div className="mv2ch"><Opt k="vehicle" v="" label="Any" />{Object.entries(VEHICLES).map(([k, v]) => <Opt key={k} k="vehicle" v={k} label={v as string} />)}</div>
      <div className="mv2g">Highest price</div><div className="mv2ch"><Opt k="maxp" v="" label="Any" />{PRICES.map((n) => <Opt key={n} k="maxp" v={String(n)} label={`$${n}`} />)}</div>
      <div className="mv2g">Space left</div><div className="mv2ch"><Opt k="kg" v="" label="Any" />{KGS.map((n) => <Opt key={n} k="kg" v={String(n)} label={`${n}+ kg`} />)}</div>
      <div className="mv2g">Trust</div><div className="mv2ch"><button type="button" className={`chip ${sp.get('id') ? 'on' : ''}`} aria-pressed={!!sp.get('id')} onClick={() => set('id', sp.get('id') ? '' : '1')}>✓ Verified driver</button><button type="button" className={`chip ${sp.get('ins') ? 'on' : ''}`} aria-pressed={!!sp.get('ins')} onClick={() => set('ins', sp.get('ins') ? '' : '1')}>Insured</button></div>
      <button type="button" className="btn block" style={{ marginTop: 14, background: 'var(--navy)' }} onClick={() => setFOpen(false)}>{q.isLoading ? 'Show results' : `Show ${items.length}${q.hasNextPage ? '+' : ''} driver${items.length === 1 && !q.hasNextPage ? '' : 's'}`}</button>
    </div></div>}
  </>;
  return (
    <main className="main mv2">
      <div className="mv2h"><h1>Move</h1><HowLink />{me && <><Link className="mv2chip" to="/bookings">My moves</Link><Link className="mv2chip" to="/offers">Offers</Link></>}{desk && <button className="mv2post" onClick={() => setPostOpen(true)}>＋ Post</button>}</div>
      <div className="b1intents b1moveint">
        <Link to="/create/journey" className="b1int blue"><Icon name="truck" /><b>I have space on a trip</b><small>Post where you're going. Senders send offers; you accept, counter or decline.</small><span className="b1go">Post a trip</span></Link>
        <Link to="/create/request" className="b1int teal"><Icon name="box" /><b>I need something moved</b><small>Describe it once. Drivers already going that way make offers.</small><span className="b1go">Send an item</span></Link>
        <Link to="/create/service" className="b1int navy"><Icon name="truck" /><b>I run a delivery service</b><small>Same-day or local deliveries with your own pricing and area.</small><span className="b1go">Offer a service</span></Link>
      </div>
      <div className="mv2tabs" role="tablist" aria-label="Move">
        {(['journeys', 'requests', 'matches', 'services'] as Tab[]).map((k) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => set('tab', k === 'journeys' ? '' : k)}>{({ journeys: 'Trips', requests: 'Things to move', services: 'Delivery services', matches: 'For my trips' } as Record<string, string>)[k]}</button>)}
      </div>
      {tab === 'matches' ? <BrowseRequests embedded /> : <div className="mv2grid">
        <aside className="mv2side">
          <form className="mv2form" onSubmit={search}>
            <div className="mv2route">
              <PlaceLine id="mf" dot="a" value={from} onChange={setFrom} placeholder={tab === 'services' ? 'Your city' : 'From (city)'} label={tab === 'services' ? 'Your city' : 'From'} />
              {tab !== 'services' && <PlaceLine id="mt" dot="b" value={to} onChange={setTo} placeholder="To where?" label="To" />}
              {tab !== 'services' && <button type="button" className="mv2swap" onClick={swap} aria-label="Swap from and to">⇅</button>}
            </div>
            {tab !== 'services' && <div className="mv2dates" role="group" aria-label={tab === 'journeys' ? 'Leaving after' : 'Pickup after'}>
              {[['Any date', ''], ['Today', isoDay(0)], ['Tomorrow', isoDay(1)]].map(([l, v]) => <button type="button" key={l} className={date === v ? 'on' : ''} aria-pressed={date === v} onClick={() => setDate(v)}>{l}</button>)}
              <label className={`mv2pick ${date && ![isoDay(0), isoDay(1)].includes(date) ? 'on' : ''}`}>{date && ![isoDay(0), isoDay(1)].includes(date) ? date : 'Pick date'}<input type="date" aria-label="Pick a date" value={date} min={isoDay(0)} onChange={(e) => setDate(e.target.value)} /></label>
            </div>}
            <button className="mv2go">{tab === 'services' ? 'Search services' : tab === 'requests' ? 'Search requests' : 'Search trips'}</button>
            {tab !== 'services' && sp.get('from') && sp.get('to') && <div className="mv2alert"><RouteAlert from={sp.get('from')!} to={sp.get('to')!} tab={tab as 'journeys' | 'requests'} /></div>}
            {tab === 'journeys' && <div className="mv2hint">We look for drivers who pass through your pickup and drop-off, not only drivers with the exact same start and end.</div>}
          </form>
          {filters}
        </aside>
        <section className="mv2list">
          {q.isLoading ? <State kind="loading" /> : q.isError ? <State kind="error" text={(q.error as Error).message} /> : items.length === 0
            ? <State kind="empty" title={tab === 'journeys' ? 'No journeys match' : tab === 'requests' ? 'No requests match' : 'No services here yet'} text="Try a wider search, or post what you need and let drivers come to you." action={<div className="col" style={{ alignItems: 'center', gap: 10 }}>{tab !== 'services' && sp.get('from') && sp.get('to') && <RouteAlert from={sp.get('from')!} to={sp.get('to')!} tab={tab as 'journeys' | 'requests'} />}<Link className="btn" to={tab === 'journeys' ? '/create/request' : tab === 'requests' ? '/create/journey' : '/create/service'}>{tab === 'journeys' ? 'Post a request' : tab === 'requests' ? 'Post a journey' : 'Offer a service'}</Link></div>} />
            : <>
              <div className="mv2count"><b>{items.length}{q.hasNextPage ? '+' : ''} {noun}{items.length === 1 && !q.hasNextPage ? '' : 's'} found</b>{tab === 'journeys' && items.some((x: any) => x.driver?.keeps_posted) && <span>Keeps-you-posted drivers first</span>}</div>
              {tab === 'journeys' && <AdSlot slot="move" city={params.from} />}
              {items.map((x: any) => tab === 'journeys' ? <JourneyCard key={x.id} j={x} /> : tab === 'requests' ? <RequestCard key={x.id} r={x} /> : <ServiceCard key={x.id} s={x} />)}
              {q.hasNextPage && <div style={{ textAlign: 'center', padding: 12 }}><button className="btn ghost" disabled={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>Load more</button></div>}</>}
        </section>
        {desk && tiles && tab !== 'services' && cityCounts.length > 0 && <aside className="mv2map" aria-label="Map of results"><HomeMap height={460} cities={cityCounts} onPick={(c) => { const n = new URLSearchParams(sp); n.set('from', c.city); setFrom(c.city); setSp(n, { replace: true }); }} /></aside>}
      </div>}
      {!desk && <button className="mv2fab" onClick={() => setPostOpen(true)}>＋ Post</button>}
      {postOpen && <Modal onClose={() => setPostOpen(false)} title="What do you want to do?"><div className="col" style={{ gap: 10 }}>
        {([['/create/request', 'box', 'Send something', 'Post a request. Drivers on your route offer to carry it.'], ['/create/journey', 'route', 'Offer a trip', "Earn on a trip you're already making."], ['/create/service', 'truck', 'Offer a delivery service', 'Local moves and deliveries, any day.']] as const).map(([to, ic, h, sub]) =>
          <Link key={to} to={to} className="mv2opt" onClick={() => setPostOpen(false)}><span className="ico"><Icon name={ic} /></span><span><b>{h}</b><small>{sub}</small></span></Link>)}</div></Modal>}
    </main>
  );
}

function Actions({ type, id, liked, likes, saved, title, owner, path, onReport }: { type: string; id: string; liked: boolean; likes: number; saved: boolean; title: string; owner: boolean; path: string; onReport: () => void }) {
  const like = useToggle('reactions', type, id, liked, likes); const save = useToggle('saves', type, id, saved); const toast = useToast(); const guard = useRequireAuth();
  return <div className="row wrap">
    <button className="btn soft" onClick={like.toggle} aria-pressed={like.on} aria-label="Like"><Icon name="heart" fill={like.on} />{like.count}</button>
    <button className="btn soft" onClick={save.toggle} aria-pressed={save.on} aria-label="Save"><Icon name="save" fill={save.on} /></button>
    <button className="btn soft" onClick={() => shareLink(path, title, toast)} aria-label="Share"><Icon name="share" /></button>
    {!owner && <Menu items={[{ label: 'Report', onClick: () => guard(onReport) }]} />}
  </div>;
}

function Person({ u, role }: { u: any; role: string }) {
  return <Link to={`/u/${u.username}`} className="card pad row"><Avatar user={u} size={46} /><div><b>{u.display_name} {u.verification_level === 'identity' && <Verified />}</b><div className="row sm muted" style={{ gap: 6 }}>{role} · <Stars avg={u.rating_avg} count={u.rating_count} completed={u.completed} /></div></div></Link>;
}

export function JourneyPage() {
  const { id } = useParams(); const nav = useNavigate(); const { me } = useAuth(); const toast = useToast(); const qc = useQueryClient(); const guard = useRequireAuth();
  const [offer, setOffer] = useState(false); const [report, setReport] = useState(false);
  const [bundle, setBundle] = useState(false);
  const q = useQuery({ queryKey: ['journey', id, me?.id], queryFn: () => api(`/transport/journeys/${id}`) });
  const j = q.data; const owner = j?.viewer.is_owner;
  const matches = useQuery({ queryKey: ['jmatches', id], queryFn: () => api(`/transport/journeys/${id}/matches`), enabled: !!owner && j?.status === 'open' });
  if (q.isLoading) return <main className="main"><State kind="loading" /></main>;
  if (q.isError) return <main className="main"><State h1 kind="empty" title="This journey isn't available" action={<Link className="btn" to="/move">Browse journeys</Link>} /></main>;
  const pts = [j.origin, ...j.waypoints, j.destination].map((p: any) => ({ lat: p.lat, lng: p.lng, label: p.city }));
  const act = async (path: string, method = 'POST') => { try { await api(`/transport/journeys/${id}${path}`, { method }); toast('Updated'); qc.invalidateQueries(); } catch (e) { toast(errMsg(e), 'err'); } };
  const d = j.driver; const proof = j.proof ?? { route_completed: 0 };
  return (
    <main className="main dtlpage"><div className="dtlback"><button className="row muted" onClick={() => nav(-1)}><Icon name="back" />Back</button></div>
      <div className="dtl">
        <div className="dtl-top col">
          <div className="dtlmap"><RealMap points={pts} height={200} km={j.distance_km} road={j.road_route} /><span className="mapnote">Approximate route. Exact addresses are shared after booking.</span></div>
          <div className="row" style={{ gap: 14 }}><span className="ringav"><Avatar user={d} size={50} /></span>
            <div style={{ flex: 1, minWidth: 0 }}><div className="row wrap" style={{ gap: 8 }}><span className={`pill ${j.status === 'open' ? 't' : 'a'}`}>{j.status}</span><span className="pill b">{VEHICLES[j.vehicle_type]}</span>{d.verification_level === 'identity' && <span className="pill t">ID checked</span>}</div>
              <h1 className="dtlh">{j.origin.city} → {j.destination.city}</h1>
              <div className="muted sm">Departs {fmtDateTime(j.departure_at)}{j.arrival_at ? ` · arrives about ${fmtDate(j.arrival_at)}` : ''} · {j.distance_km.toLocaleString()} km{j.waypoints.length ? ` · via ${j.waypoints.map((w: any) => w.city).join(', ')}` : ''}</div></div></div>
          <div className="dstats">
            <div><b>{j.remaining_kg} kg</b><span>space left of {j.capacity_kg}</span></div>
            <div><b>{d.rating_count ? `★ ${d.rating_avg?.toFixed(1)}` : 'New'}</b><span>{d.rating_count ? `${d.rating_count} review${d.rating_count === 1 ? '' : 's'}` : 'no reviews yet'}</span></div>
            <div><b>{d.completed}</b><span>deliveries done</span></div>
            <div><b>{proof.route_completed}</b><span>completed on this route</span></div>
          </div>
          {proof.you_follow && !owner && <div className="proofline"><Icon name="user" />You follow {d.display_name}</div>}
        </div>
        <aside className="dtl-side"><div className="dtlbox col">
          <div className="row" style={{ alignItems: 'baseline', gap: 8 }}><div className="price" style={{ fontSize: 32 }}>{j.price_type === 'fixed' ? '' : 'From '}{money(j.price_cents)}</div><span className={`pill ${j.price_type === 'fixed' ? '' : 't'}`}>{j.price_type === 'fixed' ? 'Fixed price' : 'Negotiable'}</span></div>
          <div className="dtlsum"><div><span>Leaves</span><b>{j.origin.city}</b></div><div><span>Arrives</span><b>{j.destination.city}</b></div></div>
          <div className="col" style={{ gap: 10 }}>
            {!owner && j.status === 'open' && <button className="btn mv-btn" onClick={() => guard(() => setOffer(true))}>Book space / make offer</button>}
            {!owner && j.status === 'open' && <button className="btn soft" onClick={() => guard(() => setBundle(true))}>Book several shipments</button>}
            {owner && <Link className="btn soft" to={`/trip-plan/${j.id}`}>Plan this trip</Link>}
            {owner && ['open'].includes(j.status) && <Link className="btn soft" to={`/ads/new?trip=${j.id}`}><Icon name="bolt" />Promote this trip</Link>}
            {!owner && <button className="btn ghost" onClick={() => guard(() => nav(`/messages/new?to=${j.driver.id}&subject_type=journey&subject_id=${j.id}`))}><Icon name="chat" />Message {d.display_name.split(' ')[0]}</button>}
            {owner && ['open', 'full'].includes(j.status) && <><button className="btn soft" onClick={() => confirm('Mark this journey as departed? New offers will be closed.') && act('/depart')}>Mark departed</button><button className="btn ghost" onClick={() => confirm('Cancel this journey?') && act('', 'DELETE').then(() => nav('/move'))}>Cancel journey</button></>}
          </div>
          <Actions type="journey" id={j.id} liked={j.viewer.liked} likes={j.counts.likes} saved={j.viewer.saved} title="twiqo journey" owner={!!owner} path={`/j/${j.id}`} onReport={() => setReport(true)} />
          {!owner && <div className="muted sm">Agree payment directly with the driver. twiqo doesn't hold funds yet, and insurance depends on the driver's own coverage.</div>}
        </div></aside>
        <div className="dtl-rest col">
          <Person u={j.driver} role={j.business ? j.business.name : 'Driver'} />
          <div className="card pad col" style={{ gap: 6 }}>
            <div className="row"><b>Space available</b><span className="sp" /><span>{j.remaining_kg} of {j.capacity_kg} kg</span></div>
            <div style={{ height: 8, borderRadius: 4, background: 'var(--line)', overflow: 'hidden' }}><i style={{ display: 'block', height: '100%', width: `${(j.remaining_kg / j.capacity_kg) * 100}%`, background: 'var(--teal)' }} /></div>
            <div className="muted sm">{j.max_dimensions_cm.length ? `Largest item ${j.max_dimensions_cm.length}×${j.max_dimensions_cm.width ?? '?'}×${j.max_dimensions_cm.height ?? '?'} cm · ` : ''}Detour up to {j.max_detour_km} km{j.helps_loading ? ' · helps with loading' : ''}</div>
            {j.item_restrictions.length > 0 && <div className="row wrap">{j.item_restrictions.map((r: string) => <span key={r} className="pill a">No {r.replace('_', ' ')}</span>)}</div>}
          </div>
          {j.description && <p style={{ lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>{j.description}</p>}
          {(j.pickup_preferences || j.delivery_preferences) && <div className="card pad sm col" style={{ gap: 4 }}>{j.pickup_preferences && <div><b>Pickup:</b> {j.pickup_preferences}</div>}{j.delivery_preferences && <div><b>Delivery:</b> {j.delivery_preferences}</div>}</div>}
          {owner && ['open', 'full', 'departed'].includes(j.status) && <ReturnSuggestions journeyId={j.id} />}
          {owner && j.status === 'open' && <><h2 className="sec">Requests that could fit this trip</h2>{matches.isLoading ? <State kind="loading" /> : matches.data?.requests.length ? matches.data.requests.map((m: any) => <div key={m.request.id} style={{ margin: '0 -16px' }}><RequestCard r={m.request} match={m.match as Match} /></div>) : <div className="muted">No matching requests yet. We'll notify you when one appears.</div>}</>}
          <h2 className="sec">Questions</h2><Comments target={{ type: 'journey' as any, id: j.id }} />
        </div>
      </div>
      {offer && <OfferDialog target={{ kind: 'journey', journey: j }} onClose={() => setOffer(false)} />}
      {bundle && <BookBundleDialog journey={j} onClose={() => setBundle(false)} />}
      {report && <ReportDialog target={{ type: 'journey', id: j.id }} onClose={() => setReport(false)} />}
    </main>
  );
}

function OfferList({ items }: { items: any[] }) {
  const [sort, setSort] = useState<'low' | 'new'>('low');
  const list = [...items].sort((a, b) => (sort === 'low' ? a.amount_cents - b.amount_cents : +new Date(b.created_at ?? 0) - +new Date(a.created_at ?? 0)));
  return <><div className="row"><h2 className="sec sp">Offers <span className="muted sm">({items.length})</span></h2></div>
    {items.length > 1 && <div className="tabs" role="tablist" aria-label="Sort offers" style={{ margin: 0 }}>{([['low', 'Lowest price'], ['new', 'Newest']] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={sort === k} className={`tab ${sort === k ? 'on' : ''}`} onClick={() => setSort(k)}>{l}</button>)}</div>}
    {list.map((o: any) => <OfferCard key={o.id} o={o} />)}</>;
}

export function RequestPage() {
  const { id } = useParams(); const nav = useNavigate(); const { me } = useAuth(); const toast = useToast(); const qc = useQueryClient(); const guard = useRequireAuth();
  const [offer, setOffer] = useState(false); const [report, setReport] = useState(false);
  const q = useQuery({ queryKey: ['request', id, me?.id], queryFn: () => api(`/transport/requests/${id}`) });
  const r = q.data; const owner = r?.viewer.is_owner;
  const matches = useQuery({ queryKey: ['rmatches', id], queryFn: () => api(`/transport/requests/${id}/matches`), enabled: !!owner && r?.status === 'open' });
  const offers = useQuery({ queryKey: ['offers', 'request', id], queryFn: () => api('/offers', { query: { request_id: id, state: 'active' } }), enabled: !!me && r?.status === 'open' });
  if (q.isLoading) return <main className="main"><State kind="loading" /></main>;
  if (q.isError) return <main className="main"><State h1 kind="empty" title="This request isn't available" text="It may have been booked or cancelled." action={<Link className="btn" to="/move?tab=requests">Browse requests</Link>} /></main>;
  const pts = [r.origin, r.destination].map((p: any) => ({ lat: p.lat, lng: p.lng, label: p.city }));
  const d = r.dimensions_cm;
  const rq = r.requester;
  return (
    <main className="main dtlpage"><div className="dtlback"><button className="row muted" onClick={() => nav(-1)}><Icon name="back" />Back</button></div>
      <div className="dtl">
        <div className="dtl-top col">
          <div className="dtlmap"><RealMap points={pts} height={200} circle={false} road={r.road_route} /><span className="mapnote">Approximate route. Exact addresses are shared after booking.</span></div>
          <div className="row" style={{ gap: 14 }}><span className="ringav"><Avatar user={rq} size={50} /></span>
            <div style={{ flex: 1, minWidth: 0 }}><div className="row wrap" style={{ gap: 8 }}><span className={`pill ${r.status === 'open' ? 't' : 'a'}`}>{r.status}</span><span className="pill b">{CATEGORIES[r.item_category]}</span>{r.visibility === 'private' && <span className="pill">Private</span>}</div>
              <h1 className="dtlh">{r.title}</h1>
              <div className="muted sm">{r.origin.city}{r.origin.area ? ` (${r.origin.area})` : ''} → {r.destination.city}{r.destination.area ? ` (${r.destination.area})` : ''} · {rq.display_name}</div></div></div>
          <div className="dstats">
            <div><b>{windowText(r.pickup_from, r.pickup_to)}</b><span>pickup window</span></div>
            <div><b>{r.quantity > 1 ? `${r.quantity} × ` : ''}{r.weight_kg} kg</b><span>{d.length ? `${d.length}×${d.width}×${d.height} cm` : 'size not given'}</span></div>
            <div><b>{r.budget_cents !== null ? money(r.budget_cents) : 'Open'}</b><span>{r.budget_cents !== null ? (r.price_type === 'fixed' ? 'fixed budget' : 'budget, negotiable') : 'open to offers'}</span></div>
            <div><b>{r.counts?.comments ?? 0}</b><span>questions asked</span></div>
          </div>
        </div>
        <aside className="dtl-side"><div className="dtlbox col">
          <div className="row" style={{ alignItems: 'baseline', gap: 8 }}><div className="price" style={{ fontSize: 32 }}>{r.budget_cents !== null ? money(r.budget_cents) : 'Open to offers'}</div>{r.budget_cents !== null && <span className="muted sm">budget</span>}</div>
          <div className="col" style={{ gap: 10 }}>
            {!owner && r.status === 'open' && <button className="btn mv-btn" onClick={() => guard(() => setOffer(true))}>Offer to carry this</button>}
            {!owner && <button className="btn ghost" onClick={() => guard(() => nav(`/messages/new?to=${r.requester.id}&subject_type=transport_request&subject_id=${r.id}`))}><Icon name="chat" />Message {rq.display_name.split(' ')[0]}</button>}
            {owner && r.status === 'open' && <Link className="btn mv-btn" to={`/r/${r.id}/edit`}>✎ Edit request</Link>}
            {owner && r.status === 'open' && <button className="btn ghost" onClick={async () => { if (confirm('Cancel this request?')) { try { await api(`/transport/requests/${id}`, { method: 'DELETE' }); toast('Request cancelled'); qc.invalidateQueries(); nav('/move'); } catch (e) { toast(errMsg(e), 'err'); } } }}>Cancel request</button>}
          </div>
          <Actions type="transport_request" id={r.id} liked={r.viewer.liked} likes={r.counts.likes} saved={r.viewer.saved} title={r.title} owner={!!owner} path={`/r/${r.id}`} onReport={() => setReport(true)} />
          <div className="muted sm">Offers are only a proposal until the shipper accepts one. Pickup and delivery are confirmed with PINs.</div>
        </div></aside>
        <div className="dtl-rest col">
          <div className="card pad col" style={{ gap: 6 }}>
            {r.deliver_by && <div className="row"><b>Deliver by</b><span className="sp" />{fmtDate(r.deliver_by)}</div>}
            <div className="row wrap">{r.fragile && <span className="pill a">Fragile</span>}{r.needs_loading_help && <span className="pill">Help loading</span>}{r.needs_unloading_help && <span className="pill">Help unloading</span>}{r.preferred_vehicles.map((v: string) => <span key={v} className="pill b">{VEHICLES[v]}</span>)}</div>
            {r.special_handling && <div className="sm"><b>Handling:</b> {r.special_handling}</div>}
          </div>
          {r.description && <p style={{ lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>{r.description}</p>}
          {r.images.length > 0 && <div className="row" style={{ overflowX: 'auto' }}>{r.images.map((m: any) => <img key={m.id} src={m.thumb_url} alt="" style={{ width: 96, height: 96, borderRadius: 14, objectFit: 'cover' }} />)}</div>}
          {r.linked_listing && <Link className="attach" to={`/l/${r.linked_listing.id}`}><div className="tx"><b>Moving a purchase</b><span className="muted sm">{r.linked_listing.title}</span></div><Icon name="chev" /></Link>}
          <Person u={r.requester} role="Shipper" />
          {me && offers.data?.items.length > 0 && <OfferList items={offers.data.items} />}
          {owner && r.status === 'open' && <>
            <h2 className="sec">Best matches for your shipment</h2>
            {matches.isLoading ? <State kind="loading" /> : !matches.data?.journeys.length && !matches.data?.services.length ? <div className="muted">No matching drivers yet. We'll notify you when a matching journey is posted.</div>
              : <>{matches.data.journeys.map((m: any) => <MatchCard key={m.journey.id} j={m.journey} match={m.match} requestId={r.id} movedBefore={!!m.moved_before} />)}
                {matches.data.services.map((m: any) => <div key={m.service.id} style={{ margin: '0 -16px' }}><ServiceCard s={m.service} match={m.match} to={`/s/${m.service.id}?request=${r.id}`} /></div>)}</>}</>}
          <h2 className="sec">Questions</h2><Comments target={{ type: 'transport_request' as any, id: r.id }} />
        </div>
      </div>
      {offer && <OfferDialog target={{ kind: 'request', request: r }} onClose={() => setOffer(false)} />}
      {report && <ReportDialog target={{ type: 'transport_request', id: r.id }} onClose={() => setReport(false)} />}
    </main>
  );
}

export function ServicePage() {
  const { id } = useParams(); const nav = useNavigate(); const { me } = useAuth(); const toast = useToast(); const qc = useQueryClient(); const guard = useRequireAuth();
  const [offer, setOffer] = useState(false); const [report, setReport] = useState(false);
  const q = useQuery({ queryKey: ['service', id, me?.id], queryFn: () => api(`/transport/services/${id}`) });
  const s = q.data; const owner = s?.viewer.is_owner;
  useEffect(() => { if (s && !owner) track('view', { type: 'transport_service', id: s.id }); }, [s?.id, owner]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (q.isLoading) return <main className="main"><State kind="loading" /></main>;
  if (q.isError) return <main className="main"><State h1 kind="empty" title="This service isn't available" action={<Link className="btn" to="/move?tab=services">Browse services</Link>} /></main>;
  const unit = { flat: ' flat', hourly: ' per hour', per_km: ' per km' }[s.pricing_model as string];
  return (
    <main className="main"><div style={{ padding: '0 16px 8px' }}><button className="row muted" onClick={() => nav(-1)}><Icon name="back" />Back</button></div>
      <div className="col" style={{ padding: '0 16px' }}>
        <div><div className="row wrap"><span className={`pill ${s.status === 'active' ? 't' : 'a'}`}>{s.status}</span>{s.featured && <span className="pill a">Featured</span>}<span className="pill b">{VEHICLES[s.vehicle_type]}</span></div><h1 style={{ fontSize: 22, fontWeight: 800, letterSpacing: -0.5, margin: '8px 0 2px' }}>{s.title}</h1>
          <div className="muted sm">Serves {s.area.city} and {s.service_radius_km} km around{s.intercity ? ', and can deliver beyond' : ''}</div></div>
        <div className="row"><div className="price" style={{ fontSize: 26 }}>{s.price_type === 'fixed' ? '' : 'From '}{money(s.price_cents)}</div><span className="muted sm">{unit} · {s.price_type === 'fixed' ? 'fixed' : 'negotiable'}</span></div>
        <Person u={s.provider} role={s.business ? s.business.name : 'Provider'} />
        <div className="card pad row wrap sm"><span className="pill">up to {s.capacity_kg} kg</span>{s.max_dimensions_cm.length && <span className="pill">{s.max_dimensions_cm.length}×{s.max_dimensions_cm.width}×{s.max_dimensions_cm.height} cm</span>}{s.helps_loading && <span className="pill t">Helps load &amp; unload</span>}{s.item_restrictions.map((r: string) => <span key={r} className="pill a">No {r.replace('_', ' ')}</span>)}</div>
        {s.description && <p style={{ lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>{s.description}</p>}
        <div className="row wrap">
          {!owner && s.status === 'active' && <button className="btn" style={{ flex: 1 }} onClick={() => guard(() => setOffer(true))}>Request a booking</button>}
          {!owner && <button className="btn ghost" onClick={() => guard(() => nav(`/messages/new?to=${s.provider.id}&subject_type=service&subject_id=${s.id}`))}><Icon name="chat" />Message</button>}
          {owner && s.status === 'active' && !s.featured && <BoostButton targetType="transport_service" targetId={s.id} />}
          {owner && s.status === 'active' && <Link className="btn soft" to={`/ads/new?service=${s.id}`}><Icon name="bolt" />Promote</Link>}
          {owner && <><button className="btn soft" onClick={async () => { try { await api(`/transport/services/${id}`, { method: 'PATCH', body: { status: s.status === 'active' ? 'paused' : 'active' } }); qc.invalidateQueries(); } catch (e) { toast(errMsg(e), 'err'); } }}>{s.status === 'active' ? 'Pause service' : 'Resume service'}</button>
            <button className="btn ghost" onClick={async () => { if (confirm('Remove this service?')) { try { await api(`/transport/services/${id}`, { method: 'DELETE' }); nav('/move?tab=services'); } catch (e) { toast(errMsg(e), 'err'); } } }}>Remove</button></>}
        </div>
        <Actions type="transport_service" id={s.id} liked={s.viewer.liked} likes={s.counts.likes} saved={s.viewer.saved} title={s.title} owner={!!owner} path={`/s/${s.id}`} onReport={() => setReport(true)} />
        <h2 className="sec">Questions</h2><Comments target={{ type: 'transport_service' as any, id: s.id }} />
      </div>
      {offer && <OfferDialog target={{ kind: 'service', service: s }} onClose={() => setOffer(false)} />}
      {report && <ReportDialog target={{ type: 'transport_service', id: s.id }} onClose={() => setReport(false)} />}
    </main>
  );
}
