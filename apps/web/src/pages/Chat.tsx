import { VoiceBubble, VoiceRecorder } from '../components/voice';
import { Fragment, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { useAuth } from '../auth';
import { Icon, Ticks } from '../components/Icon';
import { useToast } from '../components/Toast';
import { OfferCard } from '../components/transport';
import { OffersList } from './Deals';
import { useMedia } from '../components/realmap';
import { Avatar, ImageUploader, ReportDialog, State, ago, errMsg, type Uploaded } from '../components/ui';

export function Inbox({ activeId }: { activeId?: string } = {}) {
  const [sp, setSp] = useSearchParams(); const nav = useNavigate(); const tab = sp.get('tab') === 'offers' ? 'offers' : 'messages';
  const [q, setQ] = useState(''); const [kindF, setKindF] = useState<'all' | 'unread' | 'moves' | 'market'>('all'); const desk = useMedia('(min-width:1000px)');
  const c = useQuery({ queryKey: ['convs', q], queryFn: () => api('/conversations', { query: { q } }) });
  const waiting = useQuery({ queryKey: ['offers', 'received'], queryFn: () => api('/offers', { query: { role: 'received', state: 'active' } }) });
  const nOff = waiting.data?.items?.length ?? 0;
  const listUi = (
    <main className={desk ? 'main b1inlist' : 'main'}><h1 className="page">Inbox</h1>
      <div className="chips b1inbtabs" role="tablist" aria-label="Inbox"><button role="tab" aria-selected={tab === 'messages'} className={`chip ${tab === 'messages' ? 'on' : ''}`} onClick={() => setSp({}, { replace: true })}>Messages</button>
        <button role="tab" aria-selected={tab === 'offers'} className={`chip ${tab === 'offers' ? 'on' : ''}`} onClick={() => setSp({ tab: 'offers' }, { replace: true })}>Offers{nOff > 0 ? ` · ${nOff}` : ''}</button>
        <button role="tab" aria-selected={false} className="chip" onClick={() => nav('/notifications')}>Alerts</button></div>
      {tab === 'offers' ? <OffersList /> : <>
      <div style={{ padding: '0 16px 12px' }}><input className="input" aria-label="Search conversations" placeholder="Search conversations" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <div className="cfilt" role="group" aria-label="Filter conversations">{([['all', 'All'], ['unread', `Unread${c.data ? ` · ${c.data.items.filter((x: any) => x.unread > 0).length}` : ''}`], ['moves', 'Moves'], ['market', 'Market']] as const).map(([k, l]) => <button key={k} className={kindF === k ? 'on' : ''} aria-pressed={kindF === k} onClick={() => setKindF(k)}>{l}</button>)}</div>
      {c.isLoading ? <State kind="loading" /> : c.isError ? <State kind="error" /> : c.data.items.length === 0 ? <State kind="empty" title={q ? 'No matches' : 'No messages yet'} text={q ? undefined : 'Message a seller from any listing to start a conversation.'} action={!q && <Link className="btn" to="/market">Browse the market</Link>} />
        : <div className="convs">{c.data.items.filter((x: any) => kindF === 'all' || (kindF === 'unread' ? x.unread > 0 : kindF === 'market' ? x.subject?.type === 'listing' : !!x.subject && x.subject.type !== 'listing')).map((x: any) => (
          <Link key={x.id} to={`/messages/${x.id}`} className={x.id === activeId ? 'on' : undefined}><Avatar user={x.other} size={48} />
            <div style={{ flex: 1, minWidth: 0 }}><div className="row"><b>{x.other.display_name}</b><span className="sp" /><span className="muted sm">{ago(x.last_message_at)}</span></div>
              {x.subject && <div className="sm" style={{ color: 'var(--blue)', fontWeight: 600 }}>{x.subject.title} · {x.subject.type === 'listing' ? 'Market' : 'Move'}</div>}
              <div className="last">{x.last_message ? (x.last_message.kind === 'image' ? '📷 Photo' : x.last_message.kind === 'voice' ? '🎤 Voice message' : x.last_message.body) : 'No messages yet'}</div></div>
            {x.unread > 0 && <span className="unread" aria-label={`${x.unread} unread`}>{x.unread}</span>}</Link>))}</div>}
      </>}
    </main>
  );
  if (!desk || tab === 'offers') return listUi;
  return <div className="b1inbox2">{listUi}<div className="b1inpane">{activeId ? <Thread key={activeId} embedded /> : <div className="b1inempty"><Icon name="chat" /><b>Choose a conversation</b><span className="muted sm">Your messages about items and moves appear here.</span></div>}</div></div>;
}

export function ThreadRoute() { const desk = useMedia('(min-width:1000px)'); const { id } = useParams(); return desk ? <Inbox activeId={id} /> : <Thread />; }

export function NewThread() {
  const [sp] = useSearchParams(); const nav = useNavigate(); const toast = useToast(); const to = sp.get('to'); const listing = sp.get('listing'); const subjectType = listing ? 'listing' : sp.get('subject_type'); const subjectId = listing ?? sp.get('subject_id');
  const l = useQuery({ queryKey: ['listing', listing], queryFn: () => api(`/listings/${listing}`), enabled: !!listing });
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => { if (l.data && !msg) setMsg(`Hi! Is "${l.data.title}" still available?`); }, [l.data]); // eslint-disable-line
  if (!to) return <main className="main"><State h1 kind="empty" title="Choose someone to message" /></main>;
  async function start() {
    setBusy(true);
    try { const r = await api('/conversations', { body: { recipient_id: to, subject_type: subjectType ?? undefined, subject_id: subjectId ?? undefined, message: msg.trim() || undefined } }); nav(`/messages/${r.id}`, { replace: true }); }
    catch (e) { toast(errMsg(e), 'err'); setBusy(false); }
  }
  return (
    <main className="main"><h1 className="page">New message</h1>
      <div className="card pad col" style={{ margin: '0 16px' }}>
        {l.data && <div className="attach"><div className="th">{l.data.images[0] && <img src={l.data.images[0].thumb_url} alt="" />}</div><div className="tx"><b>{l.data.title}</b><span className="muted sm">{l.data.seller.display_name}</span></div></div>}
        <div className="field"><label htmlFor="m">Message</label><textarea id="m" className="input" value={msg} onChange={(e) => setMsg(e.target.value)} maxLength={4000} /></div>
        <button className="btn" disabled={busy} onClick={start}>{busy ? 'Sending…' : 'Send message'}</button>
      </div>
    </main>
  );
}

export function Thread({ embedded }: { embedded?: boolean } = {}) {
  const { id } = useParams(); const { me } = useAuth(); const toast = useToast(); const qc = useQueryClient(); const nav = useNavigate();
  const convs = useQuery({ queryKey: ['convs', ''], queryFn: () => api('/conversations', { query: {} }) });
  const conv = convs.data?.items.find((c: any) => c.id === id);
  const msgs = useQuery({ queryKey: ['thread', id], queryFn: () => api(`/conversations/${id}/messages`), refetchInterval: 20_000 });
  const [body, setBody] = useState(''); const [photo, setPhoto] = useState<Uploaded[]>([]); const [busy, setBusy] = useState(false); const [report, setReport] = useState<string | null>(null); const [vact, setVact] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [msgs.data]);
  useEffect(() => { if (msgs.data) api(`/conversations/${id}/read`, { method: 'POST' }).then(() => { qc.invalidateQueries({ queryKey: ['unread'] }); qc.invalidateQueries({ queryKey: ['convs'] }); }).catch(() => {}); }, [msgs.data?.items.length, id, qc]); // eslint-disable-line
  async function send() {
    setBusy(true);
    try {
      if (photo[0]) await api(`/conversations/${id}/messages`, { body: { kind: 'image', media_id: photo[0].id } });
      if (body.trim()) await api(`/conversations/${id}/messages`, { body: { kind: 'text', body: body.trim() } });
      setBody(''); setPhoto([]); await qc.invalidateQueries({ queryKey: ['thread', id] });
    } catch (e) { toast(errMsg(e), 'err'); } finally { setBusy(false); }
  }
  if (msgs.isError) return <main className="main"><State h1 kind="empty" title="Conversation not found" action={<Link className="btn" to="/messages">Back to messages</Link>} /></main>;
  return (
    <main className="main" style={{ paddingBottom: 90 }}>
      <div className="chhd">
        {!embedded && <button onClick={() => nav('/messages')} aria-label="Back to messages" className="chback"><Icon name="back" /></button>}
        {conv && <Link to={`/u/${conv.other.username}`} className="chwho"><Avatar user={conv.other} size={40} /><div><h1 className="chnm">{conv.other.display_name}</h1><div className="chsub">{conv.subject ? conv.subject.title : 'twiqo member'}</div></div></Link>}
        <span className="sp" />
        {conv?.subject && conv.subject.type === 'listing' && <Link className="chview" to={`/l/${conv.subject.id}`}>View item</Link>}{conv?.subject && conv.subject.type === 'journey' && <Link className="chview" to={`/j/${conv.subject.id}`}>View trip</Link>}{conv?.subject && conv.subject.type === 'transport_request' && <Link className="chview" to={`/r/${conv.subject.id}`}>View request</Link>}
      </div>
      <div className="thread card" style={{ margin: '0 0 0' }}>
        <div className="msgs" role="log" aria-live="polite">
          {msgs.isLoading ? <State kind="loading" /> : msgs.data.items.length === 0 ? <State kind="empty" title="Say hello" /> : msgs.data.items.map((m: any, idx: number, arr: any[]) => {
            const mine = m.sender_id === me?.id;
            const day = new Date(m.created_at).toDateString(); const sep = idx === 0 || new Date(arr[idx - 1].created_at).toDateString() !== day ? <div key={`d${m.id}`} className="chday">{day === new Date().toDateString() ? 'Today' : new Date(m.created_at).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })}</div> : null;
            if (m.kind === 'offer' && m.offer) return <Fragment key={m.id}>{sep}<div style={{ alignSelf: mine ? 'flex-end' : 'flex-start', width: '100%', maxWidth: 320 }}>{m.payload.event === 'accepted'
              ? <div className="card pad row" style={{ background: 'linear-gradient(135deg,#E1EBFF,#DDF6F4)', boxShadow: 'none' }}><span style={{ width: 44, height: 44, borderRadius: 14, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Ticks w={28} /></span><div><b>Connection confirmed</b><div className="muted sm">{(m.offer.amount_cents / 100).toLocaleString('en-CA', { style: 'currency', currency: 'CAD' })} agreed</div>{m.offer.booking_id ? <Link className="sm" style={{ color: 'var(--blue)', fontWeight: 700 }} to={`/bookings/${m.offer.booking_id}`}>View booking</Link> : m.offer.order_id ? <Link className="sm" style={{ color: 'var(--blue)', fontWeight: 700 }} to={`/orders/${m.offer.order_id}`}>View order</Link> : null}</div></div>
              : <OfferCard o={m.offer} compact />}</div></Fragment>;
            if (m.kind === 'booking') return <Fragment key={m.id}>{sep}<div className="sm muted" style={{ alignSelf: 'center', textAlign: 'center', padding: '4px 10px', background: 'var(--cloud)', borderRadius: 12 }}>{({ pickup_confirmed: 'Pickup confirmed', in_transit: 'On the way', update: 'New update', delivered: 'Delivery confirmed', cancelled: 'Booking cancelled' } as Record<string, string>)[m.payload.event] ?? 'Booking update'} · <Link style={{ color: 'var(--blue)', fontWeight: 700 }} to={`/bookings/${m.payload.booking_id}`}>View</Link></div></Fragment>;
            return (
              <Fragment key={m.id}>{sep}<div className={`msg ${mine ? 'out' : 'in'}`} onContextMenu={(e) => { if (!mine) { e.preventDefault(); setReport(m.id); } }}>
                {m.removed ? <i>Message removed</i> : m.voice ? <VoiceBubble voice={m.voice} /> : m.image_url ? <img src={m.image_url} alt="Shared" /> : m.body}{m.warning && <div role="alert" style={{ marginTop: 6, padding: '8px 10px', borderRadius: 10, background: '#FFF1D6', color: '#6B4300', fontSize: 13, fontWeight: 600 }}>⚠ {m.warning}</div>}
                <div className="tm">{new Date(m.created_at).toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit' })}{mine && <svg width="16" height="12" viewBox="0 0 70 50" fill="none" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" aria-label={m.read ? 'Read' : 'Sent'}><path d="M5 25L17 37L39 9" stroke={m.read ? '#7FF0E8' : 'rgba(255,255,255,.55)'} />{m.read && <path d="M23 27L35 39L61 9" stroke="#7FF0E8" />}</svg>}</div>
                {!mine && !m.removed && <button className="sm" style={{ color: 'var(--ink2)', fontSize: 11, marginTop: 4, textDecoration: 'underline' }} onClick={() => setReport(m.id)}>Report</button>}
              </div></Fragment>);
          })}
          <div ref={end} />
        </div>
        {!vact && !body.trim() && !photo[0] && <div className="quick">{['👍 Sounds good', 'What time?', 'Thank you!'].map((t) => <button key={t} type="button" onClick={() => setBody(t.replace(/^[^A-Za-z]+/, ''))}>{t}</button>)}</div>}
        <div className={`composer${vact ? ' vact' : ''}`}>
          {!vact && <ImageUploader value={photo} onChange={setPhoto} max={1} />}
          {!vact && <input className="input" aria-label="Message" placeholder="Message…" value={body} maxLength={4000} onChange={(e) => setBody(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && (body.trim() || photo[0]) && send()} />}
          {!vact && (body.trim() || photo[0]) && <button className="btn csend" disabled={busy} onClick={send} aria-label="Send"><Icon name="share" /></button>}
          <div className={vact || (!body.trim() && !photo[0]) ? 'vslot' : 'vslot hide'}><VoiceRecorder conversationId={id!} onActive={setVact} onSent={() => qc.invalidateQueries({ queryKey: ['thread', id] })} /></div>
        </div>
      </div>
      {report && <ReportDialog target={{ type: 'message', id: report }} onClose={() => setReport(null)} />}
    </main>
  );
}
