import { useQuery } from '@tanstack/react-query';
import { api } from '../api';
import { Icon } from './Icon';
import { t, useLocale } from '../i18n';

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-CA', { month: 'short', year: 'numeric' }) : '');
const replyText = (m: number) => (m < 2 ? t('trust.replies_min', { n: 1 }) : m < 60 ? t('trust.replies_min', { n: m }) : m < 1440 ? t('trust.replies_hours', { n: Math.max(1, Math.round(m / 60)) }) : t('trust.replies_days', { n: Math.round(m / 1440) }));

/** Each check on its own line, only when twiqo holds a record for it. Nothing is self-reported and nothing is decorative. */
export function TrustCard({ username }: { username: string }) {
  useLocale();
  const q = useQuery({ queryKey: ['trust', username], queryFn: () => api(`/users/${username}/trust`), staleTime: 60_000 });
  if (q.isLoading) return <div className="card pad trustcard" aria-busy="true"><div className="skel" style={{ height: 160 }} /></div>;
  if (q.isError || !q.data) return null;
  const d = q.data; const c = d.completed_deals;
  const rows: { ok: boolean; icon: string; title: string; sub: string }[] = [
    { ok: d.identity.checked, icon: 'shield', title: d.identity.checked ? t('trust.id_yes') : t('trust.id_no'), sub: d.identity.checked ? t('trust.id_yes_d', { by: d.identity.by ?? '', when: when(d.identity.at) }) : t('trust.id_no_d') },
    { ok: d.email.verified, icon: 'check', title: d.email.verified ? t('trust.email_yes') : t('trust.email_no'), sub: d.email.verified ? t('trust.email_yes_d') : t('trust.email_no_d') },
    { ok: c.total > 0, icon: 'truck', title: c.total > 0 ? t('trust.deals', { n: c.total }) : t('trust.deals_none'),
      sub: c.total > 0 ? [c.sales ? t('trust.sales', { n: c.sales }) : '', c.purchases ? t('trust.purchases', { n: c.purchases }) : '', (c.moves_carried ?? 0) + (c.moves_sent ?? 0) ? t('trust.moves', { n: (c.moves_carried ?? 0) + (c.moves_sent ?? 0) }) : ''].filter(Boolean).join(', ') + '. ' + t('trust.deals_d') : t('trust.deals_none_d') },
  ];
  if (d.replies) rows.push({ ok: true, icon: 'chat', title: t('trust.replies', { time: replyText(d.replies.median_minutes) }), sub: t('trust.replies_d') });
  if (d.on_time) rows.push({ ok: d.on_time.on_time === d.on_time.picked_up, icon: 'cal', title: t('trust.on_time', { a: d.on_time.on_time, b: d.on_time.picked_up }), sub: t('trust.on_time_d') });
  rows.sort((a, b) => Number(b.ok) - Number(a.ok));   // what is checked first, what is missing last
  return (
    <section className="card pad trustcard" aria-labelledby="trust-h">
      <div className="row"><h2 className="sec" id="trust-h" style={{ margin: 0, flex: 1 }}>{t('trust.title')}</h2><span className="muted sm">{t('trust.only')}</span></div>
      <ul>{rows.map((r, i) => <li key={i} className="chk"><span className={r.ok ? 'ok' : 'no'} aria-hidden="true"><Icon name={r.ok ? r.icon : 'x'} /></span><div><b>{r.title}</b><small>{r.sub}</small></div></li>)}</ul>
      <p className="muted sm" style={{ marginTop: 10 }}>{t('trust.foot')}</p>
    </section>
  );
}
