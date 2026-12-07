import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api, track } from '../api';
import { useAuth } from '../auth';
import { ListingCard, useRequireAuth } from '../components/cards';
import { useToast } from '../components/Toast';
import { Icon } from '../components/Icon';
import { JourneyCard, RequestCard } from '../components/transport';
import { Avatar, State, Verified, errMsg } from '../components/ui';

type Tab = 'all' | 'items' | 'trips' | 'requests' | 'people' | 'businesses';

/** One search for everything on twiqo. Each kind is fetched on its own so one slow source never blocks the others. */
export function SearchAll() {
  const [sp, setSp] = useSearchParams(); const q = (sp.get('q') ?? '').trim(); const tab = (sp.get('tab') as Tab) || 'all';
  const [text, setText] = useState(q); useEffect(() => setText(q), [q]);
  const { me } = useAuth(); const toast = useToast(); const guard = useRequireAuth(); const [done, setDone] = useState<Record<string, boolean>>({});
  const on = q.length > 0;
  const items = useQuery({ queryKey: ['s-items', q], queryFn: () => api('/listings', { query: { q, limit: 12 } }), enabled: on });
  const trips = useQuery({ queryKey: ['s-trips', q], queryFn: () => api('/transport/journeys', { query: { q, limit: 12 } }), enabled: on });
  const reqs = useQuery({ queryKey: ['s-reqs', q], queryFn: () => api('/transport/requests', { query: { q, limit: 12 } }), enabled: on });
  const ppl = useQuery({ queryKey: ['s-people', q], queryFn: () => api('/search/people', { query: { q } }), enabled: on });
  useEffect(() => { if (on) track('search', undefined, { q_len: q.length, scope: 'all' }); }, [q]);   // eslint-disable-line react-hooks/exhaustive-deps
  const n = { items: items.data?.items.length, trips: trips.data?.items.length, requests: reqs.data?.items.length, people: ppl.data?.people.length, businesses: ppl.data?.businesses.length } as Record<string, number | undefined>;
  const more = { items: !!items.data?.next_cursor, trips: !!trips.data?.next_cursor, requests: !!reqs.data?.next_cursor } as Record<string, boolean>;
  const total = Object.values(n).reduce<number>((a, b) => a + (b ?? 0), 0);
  const loading = [items, trips, reqs, ppl].some((x) => x.isLoading);
  const setTab = (t: Tab) => { const p = new URLSearchParams(sp); t === 'all' ? p.delete('tab') : p.set('tab', t); setSp(p, { replace: true }); };
  const tabs: [Tab, string][] = [['all', 'All'], ['items', 'Items'], ['trips', 'Trips'], ['requests', 'Requests'], ['people', 'People'], ['businesses', 'Businesses']];
  const show = (k: Tab) => tab === 'all' || tab === k;
  const cap = (k: Tab, rows: any[]) => (tab === 'all' ? rows.slice(0, 4) : rows);
  const Head = ({ k, label }: { k: Tab; label: string }) => <div className="sec b1sech"><h2>{label}</h2>{tab === 'all' && (n[k] ?? 0) > 4 && <button type="button" className="more" onClick={() => setTab(k)}>See all</button>}</div>;
  const follow = (id: string) => guard(async () => { try { await api(`/follows/user/${id}`, { method: 'POST' }); setDone((d) => ({ ...d, [id]: true })); } catch (e) { toast(errMsg(e), 'err'); } });
  return (
    <main className="main wide b1search">
      <form className="b1sbox" role="search" onSubmit={(e) => { e.preventDefault(); const p = new URLSearchParams(); if (text.trim()) p.set('q', text.trim()); setSp(p); }}>
        <Icon name="search" /><input autoFocus aria-label="Search twiqo" placeholder="Search items, trips, people, businesses…" value={text} onChange={(e) => setText(e.target.value)} enterKeyHint="search" />
        <button className="btn sm">Search</button>
      </form>
      {!on ? <State kind="empty" title="Search twiqo" text="Find items for sale, drivers going your way, delivery requests, neighbours and local businesses." action={<div className="row" style={{ justifyContent: 'center' }}><Link className="btn ghost" to="/market">Browse Market</Link><Link className="btn ghost" to="/move">Find a driver</Link></div>} />
      : <>
        <p className="muted sm" style={{ padding: '0 16px 8px' }}>{loading ? 'Searching…' : `${total}${Object.values(more).some(Boolean) ? '+' : ''} result${total === 1 ? '' : 's'} for “${q}”`}</p>
        <div className="b1tabs" role="tablist" aria-label="Result type">{tabs.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}{k !== 'all' && n[k] !== undefined ? <i>{n[k]}{more[k] ? '+' : ''}</i> : null}</button>)}</div>
        {!loading && total === 0 ? <State kind="empty" title={`Nothing found for “${q}”`} text="Try a shorter word, or ask the community: post what you need and people will respond." action={<div className="row" style={{ justifyContent: 'center' }}><Link className="btn" to="/create/request">Post a request</Link><Link className="btn ghost" to="/create/listing">Sell an item</Link></div>} /> : <>
          {show('items') && !!n.items && <section><Head k="items" label="Items" /><div className="grid b1grid">{cap('items', items.data.items).map((l: any) => <ListingCard key={l.id} l={l} />)}</div></section>}
          {show('trips') && !!n.trips && <section><Head k="trips" label="Trips" /><div className="b1list">{cap('trips', trips.data.items).map((j: any) => <JourneyCard key={j.id} j={j} />)}</div></section>}
          {show('requests') && !!n.requests && <section><Head k="requests" label="Requests" /><div className="b1list">{cap('requests', reqs.data.items).map((r: any) => <RequestCard key={r.id} r={r} />)}</div></section>}
          {show('people') && !!n.people && <section><Head k="people" label="People" /><div className="card b1people">{cap('people', ppl.data.people).map((u: any) => <div key={u.id} className="row pad"><Link to={`/u/${u.username}`} className="row" style={{ flex: 1 }}><Avatar user={u} /><div><b>{u.display_name}</b><div className="muted sm">@{u.username} · {u.followers} followers</div></div></Link>{me?.id !== u.id && <button className="btn sm" disabled={done[u.id]} onClick={() => follow(u.id)}>{done[u.id] ? 'Following' : 'Follow'}</button>}</div>)}</div></section>}
          {show('businesses') && !!n.businesses && <section><Head k="businesses" label="Businesses" /><div className="card b1people">{cap('businesses', ppl.data.businesses).map((b: any) => <Link key={b.id} to={`/b/${b.slug}`} className="row pad"><Avatar user={{ display_name: b.name }} /><div><b>{b.name}</b> {b.verification_status === 'verified' && <Verified />}<div className="muted sm">Business{b.city ? ` · ${b.city}` : ''}</div></div></Link>)}</div></section>}
        </>}
      </>}
    </main>
  );
}
