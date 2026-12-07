import { useState } from 'react';
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api';
import { Icon } from './Icon';

/** One search for everything: items, trips, requests, people, businesses. Desktop header only; phones get the search icon. */
export function GlobalSearch() {
  const nav = useNavigate(); const [sp] = useSearchParams(); const loc = useLocation(); const [v, setV] = useState(loc.pathname === '/search' ? sp.get('q') ?? '' : '');
  return (
    <form className="gs dskonly" role="search" aria-label="Search twiqo" onSubmit={(e) => { e.preventDefault(); const q = v.trim(); nav(q ? `/search?q=${encodeURIComponent(q)}` : '/search'); }}>
      <Icon name="search" /><input value={v} onChange={(e) => setV(e.target.value)} placeholder="Search items, trips, people, businesses…" aria-label="Search twiqo" />
    </form>
  );
}

/** From / To / When in the header (laptop) or one tap-through pill (phone). Goes to Move with the route filled in. */
export function RouteSearch() {
  const nav = useNavigate(); const loc = useLocation(); const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [when, setWhen] = useState('');
  const go = (e: React.FormEvent) => { e.preventDefault(); const p = new URLSearchParams(); if (from.trim()) p.set('from', from.trim()); if (to.trim()) p.set('to', to.trim()); if (when) p.set('date', when); nav(`/move${p.toString() ? `?${p}` : ''}`); };
  return (
    <>
      <form className="rs" role="search" aria-label="Find a driver" onSubmit={go}>
        <label><span>From</span><input value={from} onChange={(e) => setFrom(e.target.value)} placeholder="City" autoComplete="off" /></label>
        <label><span>To</span><input value={to} onChange={(e) => setTo(e.target.value)} placeholder="City" autoComplete="off" /></label>
        <label><span>When</span><input type="date" value={when} onChange={(e) => setWhen(e.target.value)} /></label>
        <button aria-label="Search drivers"><Icon name="search" /></button>
      </form>
      {['/', '/market', '/move'].includes(loc.pathname) && <Link to="/move" className="rspill" aria-label="Find a driver: choose where you are sending"><span><b>Where are you sending?</b><small>Any city · Any week</small></span><i><Icon name="search" /></i></Link>}
    </>
  );
}

const ICONS: Record<string, string> = { furniture: 'box', electronics: 'img', vehicles: 'truck', 'vehicles-parts': 'truck' };
/** Move first, then Market's top categories, then the social corners. */
export function CategoryRow() {
  const q = useQuery({ queryKey: ['cats-row'], queryFn: () => api('/categories'), staleTime: 600_000 });
  const cats: any[] = (q.data?.items ?? []).filter((c: any) => !c.parent_id && !c.is_restricted).slice(0, 3);
  return (
    <nav className="catrow" aria-label="Browse by kind">
      <NavLink to="/move" className="cat on"><Icon name="truck" />Move</NavLink>
      {cats.map((c) => <Link key={c.id} to={`/market?category=${c.slug}`} className="cat"><Icon name={ICONS[c.slug] ?? 'bag'} />{c.name}</Link>)}
      <Link to="/clips" className="cat"><Icon name="film" />Clips</Link>
      <Link to="/circles" className="cat"><Icon name="users" />Communities</Link>
    </nav>
  );
}

