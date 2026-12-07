import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api';
import { useAuth } from '../auth';
import { Icon } from './Icon';
import { Avatar } from './ui';

export type Mode = 'sending' | 'driving';
const KEY = 'twiqo.mode';
const Ctx = createContext<{ mode: Mode; setMode: (m: Mode) => void }>({ mode: 'sending', setMode: () => {} });
export const useMode = () => useContext(Ctx);
export function ModeProvider({ children }: { children: React.ReactNode }) {
  const [mode, set] = useState<Mode>(() => { try { return localStorage.getItem(KEY) === 'driving' ? 'driving' : 'sending'; } catch { return 'sending'; } });
  const setMode = (m: Mode) => { set(m); try { localStorage.setItem(KEY, m); } catch { /* storage unavailable */ } };
  return <Ctx.Provider value={{ mode, setMode }}>{children}</Ctx.Provider>;
}

/** The slide-out menu. Sending and Driving only change which links come first; everything stays reachable. */
export function Drawer({ onClose }: { onClose: () => void }) {
  const { me, logout } = useAuth(); const ref = useRef<HTMLDivElement>(null);
  const biz = useQuery({ queryKey: ['mybiz'], queryFn: () => api('/me/businesses'), enabled: !!me });
  useEffect(() => { const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', h); ref.current?.querySelector<HTMLElement>('button,a')?.focus(); return () => window.removeEventListener('keydown', h); }, [onClose]);
  const unread = useQuery({ queryKey: ['unread'], queryFn: () => api('/me/unread'), enabled: !!me, staleTime: 30_000 });
  const L = ({ to, icon, label, badge }: { to: string; icon: string; label: string; badge?: number }) => <Link to={to} onClick={onClose} className="dl"><Icon name={icon} /><span>{label}</span>{!!badge && <b className="dbg">{badge}</b>}</Link>;
  return (
    <div className="scrim dscrim" onClick={onClose} role="dialog" aria-modal="true" aria-label="Menu">
      <div className="drawer" ref={ref} onClick={(e) => e.stopPropagation()}>
        <div className="dh"><span className="brandmini">twiqo</span><span className="sp" /><button className="iconbtn" onClick={onClose} aria-label="Close menu"><Icon name="x" /></button></div>
        <div className="ey mut dgl">My activity</div>
        <L to="/bookings" icon="box" label="My deliveries & orders" />
        <L to="/saved" icon="save" label="Saved" />
        <L to="/offers" icon="list" label="Offers" />
        <div className="ey mut dgl">Driving</div>
        <L to="/move?tab=matches" icon="compass" label="Requests for my trips" />
        <L to="/create/journey" icon="route" label="Post a trip" />
        <L to="/driver/go-live" icon="shield" label="Driver verification" />
        <div className="ey mut dgl">Community</div>
        <L to="/explore" icon="compass" label="Explore" />
        <L to="/clips" icon="film" label="Clips" />
        <L to="/circles" icon="users" label="Communities" />
        <L to={biz.data?.items?.[0] ? `/b/${biz.data.items[0].slug}/manage` : '/for-business'} icon="bag" label="Business tools" />
        <L to="/growth" icon="bolt" label="Growth & ads" />
        <div className="ey mut dgl">Account</div>
        <L to="/messages" icon="chat" label="Messages" badge={unread.data?.messages} />
        <L to="/notifications" icon="bell" label="Notifications" badge={unread.data?.notifications} />
        <L to="/settings/payments" icon="shield" label="Payments" />
        <L to="/settings" icon="gear" label="Settings" />
        <L to="/help" icon="help" label="Help" />
        <L to="/about" icon="help" label="What is twiqo" />
        {!!me?.permissions.length && <L to="/admin" icon="gear" label="Admin" />}
        {me && <div className="dfoot"><Avatar user={me} size={40} /><div className="sp" style={{ minWidth: 0 }}><b>{me.display_name}</b><small>@{me.username}</small></div><button className="iconbtn" aria-label="Sign out" onClick={async () => { await logout(); onClose(); }}><Icon name="out" /></button></div>}
      </div>
    </div>
  );
}
