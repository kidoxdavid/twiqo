import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { api } from '../api';
import { useAuth } from '../auth';
import { Icon } from '../components/Icon';
import { RouteLine, fmtDate } from '../components/transport';
import { Avatar, DriverBadge, KeepsPosted, State, Verified, money } from '../components/ui';
import { CATEGORIES } from '../components/transport';

/** Open requests for drivers: what people need moved, how many offers it already has, and how soon. */
const Wrap = ({ embedded, children }: { embedded?: boolean; children: React.ReactNode }) => (embedded ? <div className="mv2matches">{children}</div> : <main className="main">{children}</main>);
export function BrowseRequests({ embedded }: { embedded?: boolean } = {}) {
  const { me } = useAuth();
  const [tab, setTab] = useState<'for_you' | 'near' | 'all' | 'intercity'>(me ? 'for_you' : 'all'); const [sort, setSort] = useState('soonest');
  const q = useInfiniteQuery({
    queryKey: ['browse-requests', tab, sort, me?.id], initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => api('/browse/requests', { query: { tab, sort, cursor: pageParam } }), getNextPageParam: (l) => l.next_cursor ?? undefined,
  });
  const items: any[] = q.data?.pages.flatMap((p) => p.items) ?? []; const showing = q.data?.pages[0]?.showing;
  return (
    <Wrap embedded={embedded}>
      {!embedded && <div style={{ padding: '4px 16px 0' }}><div className="ey">For drivers</div><h1 className="hq">Open requests<i>.</i></h1></div>}
      <div className="tabs" role="tablist" aria-label="Request filters" style={{ marginTop: 10 }}>
        {([['for_you', 'For you'], ['near', 'Near me'], ['all', 'All'], ['intercity', 'Intercity']] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={`tab ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{l}</button>)}
      </div>
      <div className="dk" style={{ margin: '0 16px 12px' }}>
        <div className="ey" style={{ color: '#7FE3DC' }}>Showing you</div><div style={{ marginTop: 6, fontWeight: 700, lineHeight: 1.35 }}>{showing ?? 'Open requests'}</div>
        <div className="row wrap" style={{ marginTop: 10, gap: 8 }}>
          <label className="sr-only" htmlFor="bs">Sort requests</label>
          <select id="bs" className="dksel" value={sort} onChange={(e) => setSort(e.target.value)}><option value="soonest">Soonest pickup</option><option value="newest">Newest</option><option value="budget">Highest budget</option><option value="fewest_offers">Fewest offers</option></select>
          <Link to="/create/journey" className="dkbtn">Post a trip for matches</Link>
        </div>
      </div>
      <div className="col" style={{ padding: '0 16px' }}>
        {q.isLoading ? <State kind="loading" /> : q.isError ? <State kind="error" text={(q.error as Error).message} />
          : items.length === 0 ? <State kind="empty" title="No open requests here" text="Try All, or post a trip so senders on your route can find you." action={<Link className="btn" to="/create/journey">Post a trip</Link>} />
          : items.map((r) => (
            <Link key={r.id} to={`/r/${r.id}`} className="card pad col bcard" style={{ gap: 8 }}>
              {r.soon && <span className="rib">Soon</span>}
              <div className="row"><span className="ey" style={{ fontSize: 11 }}>{(CATEGORIES as any)[r.item_category] ?? r.item_category}</span><span className="sp" />{r.budget_cents != null && <span className="bud"><small>Budget</small><b>{money(r.budget_cents)}</b></span>}</div>
              <b style={{ fontSize: 18 }}>{r.title}</b>
              <RouteLine from={r.origin.city} to={r.destination.city} />
              <div className="row wrap sm"><span className="pill"><Icon name="users" className="xs" />{r.offer_count === 0 ? 'No offers yet' : `${r.offer_count} offer${r.offer_count === 1 ? '' : 's'} in`}</span>{r.needs_loading_help && <span className="pill">Help loading</span>}<span className="muted">{fmtDate(r.pickup_from)}{r.pickup_to !== r.pickup_from ? ` to ${fmtDate(r.pickup_to)}` : ''}</span></div>
              <div className="row sm muted"><Avatar user={r.requester} size={24} />{r.requester.display_name}</div>
            </Link>))}
        {q.hasNextPage && <button className="btn ghost" disabled={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>{q.isFetchingNextPage ? 'Loading…' : 'Load more'}</button>}
      </div>
    </Wrap>
  );
}

/** People with a trip coming up. Public facts only. */
export function DriversPage() {
  const [verified, setVerified] = useState(false);
  const q = useInfiniteQuery({ queryKey: ['drivers', verified], initialPageParam: undefined as string | undefined, queryFn: ({ pageParam }) => api('/drivers', { query: { cursor: pageParam, verified: verified ? '1' : undefined } }), getNextPageParam: (l) => l.next_cursor ?? undefined });
  const items: any[] = q.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <main className="main">
      <div style={{ padding: '4px 16px 0' }}><div className="ey">Drivers</div><h1 className="hq">Browse drivers<i>.</i></h1><p className="lead" style={{ marginTop: 6 }}>People with a trip coming up. Open one to see the trip and ask to send something.</p></div>
      <div className="tabs" role="group" aria-label="Filter" style={{ marginTop: 10 }}>
        <button className={`tab ${!verified ? 'on' : ''}`} aria-pressed={!verified} onClick={() => setVerified(false)}>All</button>
        <button className={`tab ${verified ? 'on' : ''}`} aria-pressed={verified} onClick={() => setVerified(true)}>ID checked</button>
      </div>
      <div className="col" style={{ padding: '0 16px' }}>
        {q.isLoading ? <State kind="loading" /> : q.isError ? <State kind="error" text={(q.error as Error).message} />
          : items.length === 0 ? <State kind="empty" title="No drivers with a trip coming up" text="Post what you need moved and drivers will find you." action={<Link className="btn" to="/create/request">Post a request</Link>} />
          : items.map((d) => (
            <article key={d.id} className="card pad col dcard2" style={{ gap: 10 }}>
              <div className="row"><Avatar user={d} size={52} /><div style={{ minWidth: 0 }}><b style={{ fontSize: 18 }}>{d.display_name} {d.trust.identity && <Verified />} {d.keeps_posted && <KeepsPosted />}</b><div className="sm muted"><Icon name="pin" className="xs" /> {[d.city, d.province].filter(Boolean).join(', ')}</div></div></div>
              <div><b>{d.next_trip.origin_city} to {d.next_trip.dest_city}</b><div className="sm muted">{fmtDate(d.next_trip.departure_at)} · from {money(d.next_trip.price_cents)}</div></div>
              <div className="row wrap">{d.trust.licence && <span className="pill t">Licence checked</span>}{d.trust.insurance && <span className="pill t">Insurance on file</span>}{d.trust.identity && <span className="pill b">ID checked</span>}</div>
              <div className="dstat"><div><b>{d.completed}</b><small>Moves</small></div><div><b>{d.rating_avg ?? '–'}</b><small>{d.rating_count ? `${d.rating_count} rating${d.rating_count === 1 ? '' : 's'}` : 'No ratings yet'}</small></div></div>
              <Link className="btn mv-btn block" to={`/j/${d.next_trip.id}`}>See trip</Link>
            </article>))}
        {q.hasNextPage && <button className="btn ghost" disabled={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>{q.isFetchingNextPage ? 'Loading…' : 'Load more'}</button>}
      </div>
    </main>
  );
}

export function About() {
  return (
    <main className="main">
      <section className="aboutcard"><div className="ey">What is twiqo?</div>
        <h1 className="hq" style={{ fontSize: 22, letterSpacing: -0.5 }}>twiqo is where people buy, sell and move things<i>.</i> You describe it for free, drivers send offers with their own price, and you choose one.</h1>
        <p className="lead" style={{ marginTop: 12 }}>Your money is held until you confirm it arrived. If something goes wrong you can report a problem, and every driver document is reviewed by a person.</p></section>
      <div className="facts">
        {[['To post', 'Free'], ['Prices', 'Set by each driver'], ['Where', 'Across Canada'], ['Payment', 'Held until it arrives']].map(([a, b]) => <div key={a}><div className="ey mut" style={{ fontSize: 11 }}>{a}</div><b>{b}</b></div>)}
      </div>
      <p className="sm muted" style={{ padding: '0 16px' }}>twiqo charges a service fee when a booking goes ahead. You see the full amount before you confirm anything.</p>
      <div className="col" style={{ padding: '16px' }}><Link to="/" className="btn block">Post what you need moved</Link><Link to="/create/journey" className="btn ghost block">I am driving somewhere</Link></div>
    </main>
  );
}

export function ForBusiness() {
  const nav = useNavigate(); const [t, setT] = useState('');
  return (
    <main className="main wide-dark">
      <section className="bizhero"><div className="ey" style={{ color: '#7FE3DC' }}>twiqo for business</div>
        <h1 className="hq" style={{ color: '#fff' }}>Sell it.<br />We&rsquo;ll move it<i>.</i></h1>
        <p className="lead" style={{ color: 'rgba(255,255,255,.8)' }}>Local drivers can deliver your store&rsquo;s orders. You choose every driver and approve every step.</p>
        <form className="bizin" onSubmit={(e) => { e.preventDefault(); nav(t.trim().length >= 3 ? `/new?text=${encodeURIComponent(t.trim())}` : '/create/request'); }}>
          <label className="sr-only" htmlFor="bz">What do you need delivered</label>
          <input id="bz" value={t} onChange={(e) => setT(e.target.value)} placeholder="Deliver our online orders" />
          <button aria-label="Continue"><Icon name="back" className="flip" /></button>
        </form>
        <div className="row wrap" style={{ marginTop: 16, gap: 10 }}><Link to="/business/new" className="btn mv-white">Open a business page</Link><Link to="/move" className="btn mv-out">See drivers</Link></div>
      </section>
      <section style={{ padding: '18px 16px' }}><div className="ey mut">Good for</div>
        <div className="row wrap" style={{ marginTop: 10, gap: 8 }}>{['Furniture stores', 'Appliance sellers', 'Thrift shops', 'Online sellers'].map((x) => <span key={x} className="pill">{x}</span>)}</div></section>
    </main>
  );
}

/** Steps to approval for someone who wants to carry things, taken from the real requirements. */
export function GoLive() {
  const q = useQuery({ queryKey: ['driver-readiness'], queryFn: () => api('/me/driver-readiness') });
  const d = q.data;
  const to = (k: string) => (k === 'payout_account' ? '/settings/payments' : k === 'trip' ? '/create/journey' : '/settings/verification');
  const [sp] = useSearchParams();
  return (
    <main className="main">
      <div style={{ padding: '4px 16px 0' }}><div className="ey">Driver checklist</div><h1 className="hq">Go live<i>.</i></h1></div>
      {q.isLoading ? <State kind="loading" /> : q.isError ? <State kind="error" text={(q.error as Error).message} /> : (
        <div className="col" style={{ padding: '12px 16px' }}>
          {d.awaiting_trips > 0 && <div className="card pad col" style={{ border: '2px dashed var(--amber)', background: '#FFFAF0' }}><div className="row"><b style={{ flex: 1 }}>{sp.get('saved') ? 'Your trip is saved' : `${d.awaiting_trips} trip${d.awaiting_trips === 1 ? '' : 's'} waiting`}</b><span className="pill a">Not public yet</span></div><div className="sm">It goes live automatically the moment you finish the steps below. Nobody can see or book it until then.</div></div>}
          <div className="card pad col">
            <div className="ey">{d.done} of {d.total} steps done</div><div style={{ height: 8, borderRadius: 4, background: 'var(--line)', overflow: 'hidden' }}><div style={{ width: `${Math.round((d.done / d.total) * 100)}%`, height: '100%', background: 'var(--teal)' }} /></div>
            <ol className="golive">{d.steps.map((s: any) => (
              <li key={s.key} className={s.state}><span className="dot">{s.state === 'done' ? <Icon name="check" /> : s.state === 'in_review' ? <Icon name="cal" /> : null}</span>
                <div className="sp"><b>{s.label}</b><small>{s.state === 'done' ? 'Done' : s.state === 'in_review' ? 'In review. A person checks these, usually within a day.' : s.state === 'needs_attention' ? 'Needs another look. Upload a clearer or current copy.' : 'Not done yet'}</small></div>
                {(s.state === 'todo' || s.state === 'needs_attention') && <Link className="btn sm mv-ghost" to={to(s.key)}>{s.key === 'trip' ? 'Post a trip' : s.key === 'payout_account' ? 'Set up' : 'Upload'}</Link>}</li>))}</ol>
          </div>
          <p className="sm muted">{d.enforced ? (d.ready ? 'You are a verified driver. Your trips go live as soon as you post them.' : 'You can post a trip now. It is saved and goes live automatically when the steps above are done. You will get a notification.') : 'These steps build trust with senders. Drivers with checked ID and documents are chosen more often.'}</p>
          <Link className="btn block" to="/move?tab=matches">Browse open requests</Link>
        </div>)}
    </main>
  );
}
