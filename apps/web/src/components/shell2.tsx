import { useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api';
import { useAuth } from '../auth';
import { Icon } from './Icon';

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
      <Link to="/circles" className="cat"><Icon name="users" />Circles</Link>
    </nav>
  );
}

/** Left menu on laptops. Phones keep the bottom bar. */
export function SideNav({ onCreate, unread }: { onCreate: () => void; unread?: { messages?: number; notifications?: number } }) {
  const { me } = useAuth(); const nav = useNavigate();
  const L = ({ to, icon, label, badge, end }: { to: string; icon: string; label: string; badge?: number; end?: boolean }) => <NavLink to={to} end={end} className={({ isActive }) => `sl ${isActive ? 'on' : ''}`}><Icon name={icon} /><span>{label}</span>{!!badge && <b className="dbg">{badge}</b>}</NavLink>;
  return (
    <aside className="side" aria-label="Main">
      <L to="/" end icon="home" label="Home" /><L to="/move" icon="truck" label="Move" /><L to="/market" icon="bag" label="Market" /><L to="/clips" icon="film" label="Clips" /><L to="/search" icon="users" label="People" />
      {me && <><L to="/messages" icon="chat" label="Messages" badge={unread?.messages} /><L to="/notifications" icon="bell" label="Alerts" badge={unread?.notifications} /></>}
      <L to={me ? `/u/${me.username}` : '/login'} icon="user" label={me ? 'Profile' : 'Sign in'} />
      <button className="createbtn" onClick={() => (me ? onCreate() : nav('/login'))}><Icon name="plus" />Create</button>
    </aside>
  );
}
