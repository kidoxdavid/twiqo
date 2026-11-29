import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api';
import { useAuth } from '../auth';
import { Icon } from './Icon';
import { money } from './ui';
import { t, useLocale } from '../i18n';

/** What a clip is selling, in one line: the product and price, a trip, or a delivery service. Only what the clip is actually tagged with. */
function tagOf(p: any): { main: string; sub: string } | null {
  const a = p.attachment; if (!a) return null;
  if (a.type === 'listing' && a.listing) return { main: `${money(a.listing.price_cents, a.listing.price_type)} · ${a.listing.title}`, sub: a.listing.fulfillment?.delivery ? t('market.delivery') : t('discover.pickup_only') };
  if (a.type === 'journey' && a.journey) return { main: `${a.journey.origin.city} → ${a.journey.destination.city}`, sub: t('discover.trip') };
  if (a.type === 'transport_service' && a.service) return { main: a.service.title, sub: t('discover.delivery_service') };
  return null;
}

/** Clips that end in something you can buy or book. The first frame stands in for a poster. */
export function ClipStrip({ title, query, to = '/clips', heading = 'h2' }: { title: string; query?: Record<string, unknown>; to?: string; heading?: 'h2' | 'h3' }) {
  useLocale();
  const q = useQuery({ queryKey: ['clip-strip', query], queryFn: () => api('/clips', { query: { limit: 8, ...query } }), staleTime: 60_000, retry: false });
  const items: any[] = q.data?.items ?? []; if (!items.length) return null;
  const H = heading;
  return (
    <section aria-label={title}>
      <div className="secrow"><H className="sec">{title}</H><Link to={to} className="more">Clips</Link></div>
      <div className="hscroll">{items.map((p) => { const tag = tagOf(p); const src = p.video?.urls?.mp4; return (
        <Link key={p.id} to={to} className="clipcard" aria-label={`${t('discover.watch')}: ${p.body || tag?.main || ''}`}>
          <div className="v">{src ? <video src={`${src}#t=0.1`} muted playsInline preload="metadata" aria-hidden="true" tabIndex={-1} /> : <div className="noimg"><Icon name="film" /></div>}
            <span className="play" aria-hidden="true"><Icon name="film" /></span>
            {tag && <div className="tag"><b>{tag.main}</b><small>{tag.sub}</small></div>}</div>
          <span className="by">{p.business?.name ?? p.author.display_name}</span>
        </Link>); })}</div>
    </section>
  );
}

/** What is happening in public circles near the person this week. Real events only. */
export function ThisWeek() {
  useLocale(); const { me } = useAuth();
  const q = useQuery({ queryKey: ['events-week', me?.city], queryFn: () => api('/events/upcoming', { query: { city: me?.city || undefined } }), staleTime: 120_000, retry: false });
  const week = Date.now() + 8 * 864e5;
  const items: any[] = (q.data?.items ?? []).filter((e: any) => new Date(e.starts_at).getTime() < week).slice(0, 3); if (!items.length) return null;
  return (
    <section aria-labelledby="tw-h">
      <div className="secrow"><h2 className="sec" id="tw-h">{t('discover.this_week')}</h2><Link to="/circles" className="more">{t('home.circles')}</Link></div>
      <div className="col" style={{ padding: '0 16px', gap: 10 }}>{items.map((e) => { const d = new Date(e.starts_at); return (
        <Link key={e.id} to={`/c/${e.group.slug}`} className="card pad row evt">
          <span className="date"><small>{d.toLocaleDateString('en-CA', { month: 'short' }).toUpperCase()}</small><b>{d.getDate()}</b></span>
          <div className="sp"><b>{e.title}</b><div className="muted sm">{[e.venue, e.group.name].filter(Boolean).join(' · ')}{e.going_count ? ` · ${e.going_count} ${t('discover.going')}` : ''}</div></div><Icon name="chev" />
        </Link>); })}</div>
    </section>
  );
}
