import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { Avatar } from './ui';
import { Icon } from './Icon';
import { useRequireAuth } from './cards';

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
      <button type="button" className="adbody" onClick={open}><b>{ad.headline}</b>{ad.body && <span>{ad.body}</span>}
        <div className="adimg">{ad.image_url ? <img src={ad.image_url} alt="" loading="lazy" /> : <Icon name="truck" />}</div></button>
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
