import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { Avatar } from './ui';
import { Icon } from './Icon';
import { useRequireAuth } from './cards';
import { VideoPlayer } from './media';

/** A short muted video that plays only while it is on screen. With "reduce motion" on, it shows the first frame and a play button instead. */
function AdVideo({ video, onOpen }: { video: { urls: any; duration_s: number | null }; onOpen: () => void }) {
  const box = useRef<HTMLDivElement>(null); const el = useRef<HTMLVideoElement | null>(null); const [muted, setMuted] = useState(true);
  const still = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  useEffect(() => {
    if (still || !box.current) return;
    const io = new IntersectionObserver(([e]) => { const v = el.current; if (!v) return; if (e.isIntersecting && e.intersectionRatio >= 0.5) v.play().catch(() => undefined); else v.pause(); }, { threshold: [0, 0.5, 1] });
    io.observe(box.current); return () => io.disconnect();
  }, [still]);
  const dur = video.duration_s === null ? '' : `${Math.floor(video.duration_s / 60)}:${String(Math.round(video.duration_s % 60)).padStart(2, '0')}`;
  return <div ref={box} className="advid"><VideoPlayer video={{ id: 'ad', status: 'ready', duration_s: video.duration_s, width: null, height: null, urls: video.urls }} muted={muted} loop onRef={(v) => { el.current = v; }} />
    {dur && <span className="advdur">{dur}</span>}
    {still && <button type="button" className="advplay" aria-label="Play video" onClick={onOpen}><Icon name="film" /></button>}
    {!still && <button type="button" className="advsound" onClick={(e) => { e.stopPropagation(); setMuted((m) => !m); }}>{muted ? 'Sound off' : 'Sound on'}</button>}</div>;
}

/** A mover's ad. Always labelled "Sponsored". A tap is counted (once per person per ten minutes) and then opens the trip, service or profile. */
export function AdCard({ ad, preview }: { ad: any; preview?: boolean }) {
  const nav = useNavigate(); const guard = useRequireAuth(); const a = ad.advertiser;
  const count = () => { if (!preview) api(`/ads/${ad.id}/click`, { method: 'POST', body: {} }).catch(() => undefined); };   // guests are not counted
  const open = () => { count(); if (!preview) nav(ad.to); };
  const cta = () => { count(); if (preview) return; if (ad.cta === 'view') nav(ad.to); else guard(() => nav(ad.message_to)); };
  return (
    <article className="adcard" aria-label={`Sponsored: ${ad.headline}`}>
      <div className="adhead"><span className="ringav"><Avatar user={{ display_name: a.display_name, avatar_url: a.avatar_url }} size={38} /></span>
        <div className="adwho"><b>{a.display_name}{a.verified && <span className="adv" title="ID checked"><Icon name="shield" /></span>}</b><span>Sponsored · {ad.city}</span></div></div>
      <div className="adbody"><button type="button" className="adtext" onClick={open}><b>{ad.headline}</b>{ad.body && <span>{ad.body}</span>}</button>
        {ad.video ? <AdVideo video={ad.video} onOpen={open} /> : <button type="button" className="adimg" onClick={open} aria-label={ad.headline}>{ad.image_url ? <img src={ad.image_url} alt="" loading="lazy" /> : <Icon name="truck" />}</button>}</div>
      <div className="adfoot"><span>{a.verified ? 'ID checked · ' : ''}{a.rating_avg ? `★ ${a.rating_avg} · ` : ''}{a.completed} deliver{a.completed === 1 ? 'y' : 'ies'}</span>
        <button type="button" className="btn sm mv-btn" onClick={cta}>{ad.cta === 'view' ? 'See details' : 'Message'}</button></div>
    </article>
  );
}

/** Asks the server for one ad for this place on the screen. Fetched once per visit so a refresh of the list does not count another view. */
export function AdSlot({ slot, city }: { slot: 'feed' | 'move' | 'home'; city?: string }) {
  const q = useQuery({ queryKey: ['ad', slot, city ?? ''], queryFn: () => api('/ads/serve', { query: { slot, city: city || undefined } }), staleTime: Infinity, gcTime: 5 * 60_000, refetchOnWindowFocus: false, refetchOnReconnect: false, retry: false });
  if (!q.data?.ad) return null;
  return <div className="adslot"><AdCard ad={q.data.ad} /></div>;
}

export const PromoteLink = ({ to, label = 'Promote this' }: { to: string; label?: string }) => <Link className="btn soft" to={to}><Icon name="bolt" />{label}</Link>;
