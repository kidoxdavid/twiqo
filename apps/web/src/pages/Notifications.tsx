import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { State, ago } from '../components/ui';
import { Icon } from '../components/Icon';

const text = (n: any) => {
  const who = n.actor_name ?? 'A twiqo member';
  switch (n.type) {
    case 'follow': return <><b>{who}</b> started following you</>;
    case 'comment': return <><b>{who}</b> commented on your {n.target_type}</>;
    case 'reply': return <><b>{who}</b> replied to a comment</>;
    case 'offer_received': return <><b>{who}</b> sent you an offer</>;
    case 'offer_countered': return <><b>{who}</b> made a counteroffer</>;
    case 'offer_accepted': return <><b>{who}</b> accepted — connection confirmed</>;
    case 'offer_rejected': return <>Your offer was {n.data?.reason === 'expired' ? 'not answered in time' : 'declined or closed'}</>;
    case 'booking_update': return <><b>{who}</b> updated your {n.target_type === 'order' ? 'order' : 'move'}: {({ confirmed: 'move confirmed', pickup_confirmed: 'pickup confirmed', in_transit: 'on the way', transit: 'on the way', delivered: 'delivered', completed: 'completed', update: 'new update' } as Record<string, string>)[String(n.data?.event ?? 'update')] ?? String(n.data?.event ?? 'new update').replace(/_/g, ' ')}</>;
    case 'match': return <>New match ({n.data?.score}%): <b>{n.data?.title}</b></>;
    case 'journey_posted': return <><b>{who}</b> posted a journey: {n.data?.title}</>;
    case 'review_received': return <><b>{who}</b> left you a {n.data?.rating}★ review</>;
    case 'group_invite': return <><b>{who}</b> invited you to join <b>{n.data?.name}</b></>;
    case 'group_activity': return <>{({ join_request: <><b>{who}</b> asked to join <b>{n.data?.name}</b></>, approved: <>You're in! <b>{n.data?.name}</b> approved your request</>, role: <>You are now {n.data?.role} of <b>{n.data?.name}</b></>, new_event: <>New event in <b>{n.data?.name}</b>: {n.data?.title}</>, cancelled: <>Event cancelled: {n.data?.title}</> } as Record<string, import('react').ReactNode>)[n.data?.event] ?? <>Activity in a circle</>}</>;
    case 'payment_update': return <>Payment update on your {n.target_type === 'order' ? 'order' : n.target_type === 'ad' ? 'ad' : 'move'}</>;
    case 'event_reminder': return <>Coming up: <b>{n.data?.title}</b></>;
    default: return <>New activity on twiqo</>;
  }
};
const href = (n: any) => (n.target_type === 'group' ? `/c/${n.data?.slug ?? ''}` : n.target_type === 'event' ? '/circles' : ['offer_received', 'offer_countered', 'offer_rejected'].includes(n.type) ? '/offers' : n.target_type === 'booking' ? `/bookings/${n.target_id}` : n.target_type === 'order' ? `/orders/${n.target_id}` : n.type === 'match' || n.target_type === 'journey' ? (n.data?.request_id ? `/j/${n.target_id}` : `/r/${n.target_id}`) : n.target_type === 'transport_request' ? `/r/${n.target_id}` : n.type === 'review_received' ? '/bookings' : n.type === 'follow' ? `/u/${n.actor_username}` : n.target_type === 'post' ? `/post/${n.target_id}` : n.target_type === 'listing' ? `/l/${n.target_id}` : '/');

const GROUP = (n: any): 'moves' | 'market' | 'community' | 'account' => (['booking_update', 'match', 'journey_posted'].includes(n.type) || n.target_type === 'booking' ? 'moves' : ['offer_received', 'offer_countered', 'offer_accepted', 'offer_rejected'].includes(n.type) || n.target_type === 'order' ? 'market' : ['group_invite', 'group_activity', 'event_reminder', 'follow', 'comment', 'reply'].includes(n.type) ? 'community' : 'account');
const ICON: Record<string, [string, string]> = { moves: ['truck', '#13B9B0'], market: ['bag', '#246BFD'], community: ['users', '#8E6CF5'], account: ['shield', '#0E8F66'] };
const ACTION = (n: any): string | null => (n.type === 'offer_received' || n.type === 'offer_countered' ? 'Review offer' : n.type === 'offer_accepted' ? 'View booking' : n.type === 'payment_update' ? 'View payment' : n.type === 'booking_update' ? (n.target_type === 'order' ? 'View order' : 'Track move') : null);
const FILTERS: [string, string][] = [['all', 'All'], ['moves', 'Moves'], ['market', 'Market'], ['community', 'Community'], ['account', 'Account']];

export function Notifications() {
  const qc = useQueryClient(); const [f, setF] = useState('all');
  const q = useQuery({ queryKey: ['notifications'], queryFn: () => api('/notifications') });
  useEffect(() => { if (q.data?.items.some((n: any) => !n.read_at)) { const t = setTimeout(() => api('/notifications/read', { method: 'POST' }).then(() => qc.invalidateQueries({ queryKey: ['unread'] })), 4000); return () => clearTimeout(t); } }, [q.data, qc]);
  const items: any[] = (q.data?.items ?? []).filter((n: any) => f === 'all' || GROUP(n) === f);
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const today = items.filter((n) => new Date(n.created_at) >= start); const earlier = items.filter((n) => new Date(n.created_at) < start);
  const Row = ({ n }: { n: any }) => { const [ic, col] = ICON[GROUP(n)]; const act = ACTION(n); return <div className="b1nrow b7nrow" style={{ background: n.read_at ? undefined : '#EEF4FF' }}>
    <Link to={href(n)} className="b7nmain"><span className="b1nic" style={{ background: `${col}22`, color: col }}><Icon name={ic as any} /></span>
    <div style={{ flex: 1, minWidth: 0 }}><div>{text(n)}</div><div className="muted sm">{ago(n.created_at)}</div></div>{!n.read_at && <span className="b1ndot" aria-label="Unread" />}</Link>
    {act && <Link to={href(n)} className="btn sm b7nbtn">{act}</Link>}</div>; };
  return (
    <main className="main b1alerts"><div className="row" style={{ padding: '0 16px' }}><h1 className="page" style={{ padding: '6px 0 12px', flex: 1 }}>Alerts</h1>{q.data?.items.some((n: any) => !n.read_at) && <button className="btn sm ghost" onClick={() => api('/notifications/read', { method: 'POST' }).then(() => { qc.invalidateQueries({ queryKey: ['notifications'] }); qc.invalidateQueries({ queryKey: ['unread'] }); })}>Mark all read</button>}</div>
      <div className="chips b1cchips" role="group" aria-label="Alert type">{FILTERS.map(([k, l]) => <button key={k} className={`chip ${f === k ? 'on' : ''}`} aria-pressed={f === k} onClick={() => setF(k)}>{l}</button>)}</div>
      {q.isLoading ? <State kind="loading" /> : items.length === 0 ? <State kind="empty" title="You're all caught up" text="Offers, move updates and community news will show up here." />
        : <>{today.length > 0 && <><div className="b1gl" style={{ padding: '0 18px' }}>TODAY</div><div className="b1setg" style={{ margin: '6px 16px 12px' }}>{today.map((n) => <Row key={n.id} n={n} />)}</div></>}
          {earlier.length > 0 && <><div className="b1gl" style={{ padding: '0 18px' }}>EARLIER</div><div className="b1setg" style={{ margin: '6px 16px 12px' }}>{earlier.map((n) => <Row key={n.id} n={n} />)}</div></>}</>}
    </main>
  );
}
