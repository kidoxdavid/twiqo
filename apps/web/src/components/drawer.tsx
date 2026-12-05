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
  const { me, logout } = useAuth(); const { mode, setMode } = useMode(); const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', h); ref.current?.querySelector<HTMLElement>('button,a')?.focus(); return () => window.removeEventListener('keydown', h); }, [onClose]);
  const unread = useQuery({ queryKey: ['unread'], queryFn: () => api('/me/unread'), enabled: !!me, staleTime: 30_000 });
  const L = ({ to, icon, label, badge }: { to: string; icon: string; label: string; badge?: number }) => <Link to={to} onClick={onClose} className="dl"><Icon name={icon} /><span>{label}</span>{!!badge && <b className="dbg">{badge}</b>}</Link>;
  const sending = mode === 'sending';
  return (
    <div className="scrim dscrim" onClick={onClose} role="dialog" aria-modal="true" aria-label="Menu">
      <div className="drawer" ref={ref} onClick={(e) => e.stopPropagation()}>
        <div className="dh"><span className="brandmini">twiqo</span><span className="sp" /><button className="iconbtn" onClick={onClose} aria-label="Close menu"><Icon name="x" /></button></div>
        <div className="seg2" role="group" aria-label="What are you doing?">
          <button className={sending ? 'on' : ''} aria-pressed={sending} onClick={() => setMode('sending')}><Icon name="box" />Sending</button>
          <button className={!sending ? 'on' : ''} aria-pressed={!sending} onClick={() => setMode('driving')}><Icon name="truck" />Driving</button>
        </div>
        <div className="ey mut dgl">Manage</div>
        <L to="/" icon="home" label="Home" />
        <L to="/bookings" icon="list" label="My moves" />
        <L to="/messages" icon="chat" label="Messages" badge={unread.data?.messages} />
        <L to="/notifications" icon="bell" label="Notifications" badge={unread.data?.notifications} />
        <L to="/settings/payments" icon="shield" label="Payments" />
        <div className="ey mut dgl">Explore</div>
        {sending ? <><L to="/move" icon="truck" label="Find a driver" /><L to="/drivers" icon="users" label="Browse drivers" /><L to="/market" icon="bag" label="Market" /></>
          : <><L to="/browse" icon="compass" label="Open requests" /><L to="/create/journey" icon="route" label="Post a trip" /><L to="/move" icon="truck" label="Move" /><L to="/market" icon="bag" label="Market" /></>}
        <L to="/saved" icon="save" label="Saved" />
        <div className="ey mut dgl">More</div>
        {sending ? <L to="/create/request" icon="box" label="Send something" /> : <L to="/driver/go-live" icon="shield" label="Driver checklist" />}
        <L to="/ads" icon="bolt" label={sending ? "Advertise your move" : "Promote your trips"} />
        <L to="/for-business" icon="bag" label="twiqo for business" />
        <L to="/about" icon="help" label="What is twiqo" />
        <L to="/help" icon="help" label="Help center" />
        <L to="/settings" icon="gear" label="Settings" />
        {!!me?.permissions.length && <L to="/admin" icon="gear" label="Admin" />}
        {me && <div className="dfoot"><Avatar user={me} size={40} /><div className="sp" style={{ minWidth: 0 }}><b>{me.display_name}</b><small>@{me.username}</small></div><button className="iconbtn" aria-label="Sign out" onClick={async () => { await logout(); onClose(); }}><Icon name="out" /></button></div>}
      </div>
    </div>
  );
}
