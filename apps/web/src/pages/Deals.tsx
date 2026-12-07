import { useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { useToast } from '../components/Toast';
import { OfferCard, RouteLine, fmtDate, fmtDateTime, windowText } from '../components/transport';
import { Icon, Ticks } from '../components/Icon';
import { t, useLocale } from '../i18n';
import { SafetyPanel, tryPosition } from '../components/safety';
import { RealMap } from '../components/realmap';
import { PaymentPanel, ReportProblem, PayDialog } from '../components/payments';
import { Avatar, ImageUploader, Modal, State, ago, errMsg, money, type Uploaded } from '../components/ui';

// ------------------------------------------------------------------------------------------------ offers inbox
/** Offers now live inside Inbox. Old /offers links land there. */
export function Offers() { return <Navigate to="/messages?tab=offers" replace />; }

export function OffersList() {
  useLocale();
  const [sp] = useSearchParams(); const [tab, setTab] = useState<'received' | 'sent' | 'closed'>(sp.get('sub') === 'sent' ? 'sent' : 'received');
  const q = useQuery({ queryKey: ['offers', tab], queryFn: () => api('/offers', { query: tab === 'closed' ? { state: 'closed' } : { role: tab, state: 'active' } }) });
  return (
    <div className="offerslist">
      <div className="tabs" role="tablist">{([['received', t('deals.waiting')], ['sent', t('deals.sent')], ['closed', t('deals.closed')]] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={`tab ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{l}</button>)}</div>
      <div className="col" style={{ padding: '0 16px' }}>
        {q.isLoading ? <State kind="loading" /> : q.isError ? <State kind="error" /> : q.data.items.length === 0
          ? <State kind="empty" title={tab === 'received' ? 'No offers waiting' : tab === 'sent' ? "You haven't sent any open offers" : 'Nothing closed yet'} text={tab === 'sent' ? 'Make an offer on a listing or book space on a journey.' : undefined} action={tab === 'sent' && <div className="row" style={{ justifyContent: 'center' }}><Link className="btn" to="/market">Browse the market</Link><Link className="btn ghost" to="/move">Find a driver</Link></div>} />
          : q.data.items.map((o: any) => <OfferCard key={o.id} o={o} />)}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------------------------------------ bookings
const STEPS: [string, string][] = [['confirmed', 'Confirmed'], ['pickup_confirmed', 'Pickup'], ['in_transit', 'In transit'], ['delivered', 'Delivered']];
const ORDER = ['confirmed', 'pickup_confirmed', 'in_transit', 'delivered', 'completed'];

export function Bookings() {
  useLocale();
  const [tab, setTab] = useState<'active' | 'done'>('active');
  const b = useQuery({ queryKey: ['bookings', tab], queryFn: () => api('/bookings', { query: { state: tab } }) });
  const o = useQuery({ queryKey: ['orders'], queryFn: () => api('/orders') });
  return (
    <main className="main"><h1 className="page">{t('deals.moves_orders')}</h1>
      <div className="tabs">{([['active', t('deals.active')], ['done', t('deals.past')]] as const).map(([k, l]) => <button key={k} className={`tab ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{l}</button>)}</div>
      <div className="col" style={{ padding: '0 16px' }}>
        <h2 className="sec">{t('deals.transport')}</h2>
        {b.isLoading ? <State kind="loading" /> : b.data.items.length === 0 ? <State kind="empty" title="No bookings here" action={<Link className="btn" to="/move">Find a driver</Link>} />
          : b.data.items.map((x: any) => <Link key={x.id} to={`/bookings/${x.id}`} className="card pad col" style={{ gap: 8 }}>
            <div className="row"><b>{x.shipment.title}</b><span className="sp" /><span className={`pill ${x.status === 'completed' ? 't' : x.status === 'cancelled' ? 'r' : 'b'}`}>{x.status.replace('_', ' ')}</span></div>
            <RouteLine from={x.shipment.from.city} to={x.shipment.to.city} />
            <div className="row sm muted"><span>{x.my_role === 'shipper' ? 'Carried by' : 'Shipping for'} {x.counterparty.display_name}</span><span className="sp" /><b style={{ color: 'var(--navy)' }}>{money(x.agreed_cents)}</b></div></Link>)}
        <h2 className="sec">{t('deals.purchases')}</h2>
        {o.isLoading ? <State kind="loading" /> : o.data.items.length === 0 ? <div className="muted">No orders yet.</div>
          : o.data.items.map((x: any) => <Link key={x.id} to={`/orders/${x.id}`} className="attach"><div className="th">{x.listing.image_url && <img src={x.listing.image_url} alt="" />}</div><div className="tx"><b>{x.listing.title}</b><span className="muted sm">{x.my_role === 'buyer' ? 'Bought from' : 'Sold to'} {x.counterparty.display_name} · {money(x.total_cents)}</span></div><span className={`pill ${x.status === 'completed' ? 't' : x.status === 'cancelled' ? 'r' : 'b'}`}>{x.status}</span></Link>)}
      </div>
    </main>
  );
}

function Stepper({ status, funds, five }: { status: string; funds?: string | null; five?: boolean }) {
  const idx = ORDER.indexOf(status);
  return (
    <div className="row" style={{ alignItems: 'flex-start', gap: 0 }} role="list" aria-label="Delivery progress">
      {(five ? [...STEPS, ['paid', 'Driver paid'] as [string, string]] : STEPS).map(([k, l], i) => { const paidStep = i === 4; const reached = paidStep ? status === 'delivered' || status === 'completed' : idx >= i;
        const done = paidStep ? funds === 'released' : idx > i || status === 'completed' || (idx === i && i === 3); const cur = paidStep ? reached && !done : idx === i && !done;
        return <div key={k} role="listitem" style={{ flex: 1, textAlign: 'center', fontSize: 11, fontWeight: 600, color: done || cur ? 'var(--navy)' : '#5B6784' }}>
          <div style={{ position: 'relative', height: 34 }}>{i > 0 && <span style={{ position: 'absolute', left: '-50%', right: '50%', top: 16, height: 2, background: reached ? 'var(--teal)' : 'var(--line)' }} />}
            <span style={{ position: 'relative', width: 34, height: 34, borderRadius: '50%', margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'center', background: done ? 'var(--teal)' : cur ? 'var(--blue)' : '#E4EAF6', color: '#fff', boxShadow: cur ? '0 0 0 6px rgba(36,107,253,.18)' : undefined }}>{i === 3 ? <Ticks w={18} white /> : i === 4 ? <b style={{ fontSize: 16 }}>$</b> : <Icon name={['shield', 'box', 'truck'][i]} className="" />}</span></div>
          <div style={{ marginTop: 6 }}>{l}</div></div>; })}
    </div>
  );
}

function PinBox({ label, pin, hint }: { label: string; pin: string; hint: string }) {
  return <div style={{ textAlign: 'center' }}><div className="muted" style={{ fontWeight: 700, letterSpacing: 0.8, fontSize: 12 }}>{label}</div>
    <div className="row" style={{ justifyContent: 'center', gap: 8, margin: '8px 0 4px' }} aria-label={`${label}: ${pin.split('').join(' ')}`}>{pin.split('').map((d, i) => <span key={i} style={{ width: 50, height: 60, borderRadius: 14, background: 'var(--cloud)', border: '1.5px solid var(--line)', fontSize: 26, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{d}</span>)}</div>
    <div className="muted sm">{hint}</div></div>;
}

function PinForm({ id, kind, onDone }: { id: string; kind: 'pickup' | 'deliver'; onDone: () => void }) {
  const toast = useToast(); const [pin, setPin] = useState(''); const [photo, setPhoto] = useState<Uploaded[]>([]); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  return (
    <form className="col" onSubmit={async (e) => { e.preventDefault(); setBusy(true); setErr(null); try { const gps = await tryPosition(); await api(`/bookings/${id}/${kind}`, { body: { pin, photo_media_id: photo[0]?.id, ...(gps ?? {}) } }); toast(kind === 'pickup' ? 'Pickup confirmed' : 'Delivery confirmed'); setPin(''); onDone(); } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); } }}>
      <div className="field"><label htmlFor={`pin-${kind}`}>{kind === 'pickup' ? 'Ask the shipper for the pickup PIN' : 'Ask the receiver for the delivery PIN'}</label>
        <input id={`pin-${kind}`} className="input" inputMode="numeric" autoComplete="one-time-code" maxLength={4} pattern="\d{4}" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} style={{ fontSize: 22, letterSpacing: 12, textAlign: 'center', fontWeight: 800 }} placeholder="••••" /></div>
      <div className="field"><label>Photo evidence (optional)</label><ImageUploader value={photo} onChange={setPhoto} max={1} /></div>
      <div className="muted sm">If you allow it, your phone's location is saved with this confirmation. Only you and the other person can see it.</div>
      {err && <div className="err" role="alert">{err}</div>}
      <button className="btn teal" disabled={busy || pin.length !== 4}>{kind === 'pickup' ? 'Confirm pickup' : 'Confirm delivery'}</button>
    </form>
  );
}

function PayNow({ b, onChanged }: { b: any; onChanged: () => void }) {
  const [open, setOpen] = useState(false); const fee = b.fees?.fee_cents ?? 0;
  return <div className="card pad col" aria-label="Pay for this move">
    <div className="row"><h2 className="sec" style={{ margin: 0 }}>Pay for this move</h2><span className="sp" /><span className="pill a">Not paid</span></div>
    <div className="row sm"><span>Driver's price</span><span className="sp" /><span>{money(b.agreed_cents)}</span></div>
    <div className="row sm"><span>twiqo fee</span><span className="sp" /><span>{money(fee)}</span></div>
    <div className="row" style={{ borderTop: '1px solid var(--line)', paddingTop: 8, fontWeight: 800 }}><span>You pay</span><span className="sp" /><span>{money(b.agreed_cents + fee)}</span></div>
    <div className="muted sm">You pay twiqo now. The driver is paid after delivery is confirmed.</div>
    <button className="btn teal" onClick={() => setOpen(true)}>Pay by card</button>
    {open && <PayDialog subject={{ booking_id: b.id }} onClose={() => setOpen(false)} onDone={() => { setOpen(false); onChanged(); }} />}
  </div>;
}
function PayoutCard({ b }: { b: any }) {
  const fee = b.fees?.fee_cents ?? 0;
  return <div className="card pad col" aria-label="Your payout">
    <div className="row"><h2 className="sec" style={{ margin: 0 }}>Your payout</h2><span className="sp" /><span className="pill t">Sender has paid</span></div>
    <div className="row sm"><span>Price</span><span className="sp" /><span>{money(b.agreed_cents)}</span></div>
    <div className="row sm"><span>twiqo fee</span><span className="sp" /><span>−{money(fee)}</span></div>
    <div className="row" style={{ borderTop: '1px solid var(--line)', paddingTop: 8, fontWeight: 800 }}><span>You receive</span><span className="sp" /><span>{money(b.agreed_cents - fee)}</span></div>
    <div className="muted sm">Paid out after the sender confirms delivery, or automatically 48 hours after.</div></div>;
}

const HEAD: Record<string, string> = { confirmed: 'is booked, waiting for pickup', pickup_confirmed: 'has been picked up', in_transit: 'is on its way', delivered: 'has been delivered' };
/** The sender's "where is my stuff?" card: plain status, an approximate position when the driver shares it, and the latest driver notes. */
function TrackingCard({ b }: { b: any }) {
  const live = useQuery({ queryKey: ['bkloc', b.id], queryFn: () => api(`/bookings/${b.id}/location`), refetchInterval: 20_000, enabled: ['pickup_confirmed', 'in_transit'].includes(b.status) });
  const pos = live.data?.latest ? { lat: Math.round(live.data.latest.lat * 100) / 100, lng: Math.round(live.data.latest.lng * 100) / 100 } : null;   // rounded to ~1 km: an area, not a doorstep
  const notes: any[] = (b.timeline ?? []).filter((e: any) => e.note).slice(-2).reverse();
  return <div className="card pad col b7track" aria-label="Tracking" style={{ gap: 10 }}>
    <div className="row"><b style={{ fontSize: 17, flex: 1 }}>{b.shipment.title} {HEAD[b.status] ?? ''}</b></div>
    <RouteLine from={b.shipment.from.city} to={b.shipment.to.city} />
    {pos ? <><RealMap points={[pos]} circle height={170} showKm={false} /><div className="muted sm"><span className="pill">Approximate</span> Last shared {ago(live.data.latest.recorded_at)} ago. Exact addresses stay private.</div></>
      : ['pickup_confirmed', 'in_transit'].includes(b.status) ? <div className="muted sm">{b.counterparty.display_name.split(' ')[0]} has not shared a location. Updates they post appear here.</div> : null}
    {notes.length > 0 && <div className="col" style={{ gap: 4 }}>{notes.map((e: any) => <div key={e.id} className="sm"><b>{fmtDateTime(e.created_at)}</b> · {e.note}</div>)}</div>}
  </div>;
}

export function BookingPage() {
  const { id } = useParams(); const nav = useNavigate(); const toast = useToast(); const qc = useQueryClient();
  const q = useQuery({ queryKey: ['booking', id], queryFn: () => api(`/bookings/${id}`), refetchInterval: 20_000 });
  const refresh = () => { qc.invalidateQueries({ queryKey: ['booking', id] }); qc.invalidateQueries({ queryKey: ['bookings'] }); };
  const [cancel, setCancel] = useState(false); const [reason, setReason] = useState(''); const [stars, setStars] = useState(5); const [comment, setComment] = useState(''); const [kept, setKept] = useState<'yes' | 'some' | 'no' | ''>('');
  const recent = useQuery({ queryKey: ['recent-addr'], queryFn: () => api('/me/recent-addresses'), staleTime: 60_000 });
  const [upd, setUpd] = useState({ note: '', loc: '' }); const [updPhoto, setUpdPhoto] = useState<Uploaded[]>([]); const [addr, setAddr] = useState<any>(null); const [busy, setBusy] = useState(false);
  if (q.isLoading) return <main className="main"><State kind="loading" /></main>;
  if (q.isError) return <main className="main"><State h1 kind="empty" title="Booking not found" action={<Link className="btn" to="/bookings">My moves</Link>} /></main>;
  const b = q.data; const ship = b.my_role === 'shipper'; const has = (a: string) => b.actions.includes(a); const a = addr ?? b.address;
  const call = async (path: string, body: unknown = {}, ok = 'Updated') => { setBusy(true); try { await api(`/bookings/${id}/${path}`, { body }); toast(ok); refresh(); return true; } catch (e) { toast(errMsg(e), 'err'); return false; } finally { setBusy(false); } };
  return (
    <main className="main"><div className="row" style={{ padding: '0 16px 8px' }}><button onClick={() => nav('/bookings')} aria-label="Back"><Icon name="back" /></button><h1 style={{ fontSize: 22, fontWeight: 800 }}>Your move</h1><span className="sp" /><span className={`pill ${b.status === 'completed' ? 't' : b.status === 'cancelled' ? 'r' : 'b'}`}>{b.status.replace('_', ' ')}</span></div>
      <div className="col b1bk" style={{ padding: "0 16px" }}>
        <div className="card pad col" style={{ gap: 8 }}>
          <div className="row"><Link to={`/r/${b.shipment.request_id}`} style={{ fontWeight: 800, fontSize: 18, flex: 1 }}>{b.shipment.title}</Link><b style={{ fontSize: 18 }}>{money(b.agreed_cents)}</b></div>
          <RouteLine from={b.shipment.from.city} to={b.shipment.to.city} />
          <div className="muted sm">{b.shipment.quantity > 1 ? `${b.shipment.quantity} × ` : ''}{b.shipment.weight_kg} kg · pickup {windowText(b.shipment.pickup_from, b.shipment.pickup_to)}{b.carrier?.departure_at ? ` · departs ${fmtDateTime(b.carrier.departure_at)}` : ''}</div>
          <div className="row"><Link to={`/u/${b.counterparty.username}`} className="row" style={{ flex: 1 }}><Avatar user={b.counterparty} size={36} /><div><b className="sm">{b.counterparty.display_name}</b><div className="muted sm">{ship ? 'Your transporter' : 'Shipper'}</div></div></Link><Link className="btn sm soft" to={`/messages/new?to=${b.counterparty.id}&subject_type=${b.carrier?.type ?? 'transport_request'}&subject_id=${b.carrier?.id ?? b.shipment.request_id}`}><Icon name="chat" />Message</Link></div>
        </div>
        {ship && ['confirmed', 'pickup_confirmed', 'in_transit', 'delivered'].includes(b.status) && <TrackingCard b={b} />}
        {b.status !== 'cancelled' && <div className="card pad"><Stepper status={b.status} funds={b.funds} five={!!b.funds || b.pay_required} /></div>}
        {ship && ['completed', 'cancelled'].includes(b.status) && <Link className="btn mv-btn" to={`/create/request?again=${b.id}`}><Icon name="box" />Book again</Link>}
        {b.cancel && <div className="card pad" style={{ background: '#FFE9EC' }}><b>Cancelled by {b.cancel.by}</b><div className="sm">{b.cancel.reason}</div></div>}

        {ship && b.pay_required && <PayNow b={b} onChanged={refresh} />}
        {ship && b.pay_required && b.status === 'confirmed' && <div className="card pad col"><div className="muted" style={{ textAlign: 'center', fontWeight: 700, letterSpacing: 0.8, fontSize: 12 }}>YOUR PICKUP PIN</div>
          <div className="row" style={{ justifyContent: 'center', gap: 8 }} aria-hidden="true">{[0, 1, 2, 3].map((i) => <span key={i} style={{ width: 50, height: 60, borderRadius: 14, background: 'var(--cloud)', border: '1.5px solid var(--line)', fontSize: 26, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#B9C3D8' }}>•</span>)}</div>
          <div className="muted sm" style={{ textAlign: 'center' }}>🔒 Your PIN appears as soon as your payment goes through.</div></div>}
        {!ship && b.status === 'confirmed' && b.funds === 'held' && <PayoutCard b={b} />}
        {!ship && b.status === 'confirmed' && !b.funds && b.payment_status === 'unpaid' && b.fees?.fee_cents !== null && <div className="card pad col nudge" role="status"><b>Waiting for the sender to pay</b><div className="muted sm">Once they pay, they get the pickup PIN and you'll see "Sender has paid" here. You'll receive {money(b.agreed_cents - (b.fees?.fee_cents ?? 0))} after delivery is confirmed. Make sure your <Link to="/settings/payments" style={{ color: 'var(--blue)' }}>payout account</Link> is set up.</div></div>}
        {ship && b.pins && ['confirmed', 'pickup_confirmed', 'in_transit'].includes(b.status) && <div className="card pad col">
          {b.status === 'confirmed' ? <PinBox label="YOUR PICKUP PIN" pin={b.pins.pickup} hint="Read this to the driver when they collect your item." /> : <PinBox label="YOUR DELIVERY PIN" pin={b.pins.delivery} hint="Give this to the driver only when your item arrives." />}
          <div className="muted sm" style={{ textAlign: 'center' }}>Never share a PIN before the handover happens.</div></div>}
        {!ship && b.status === 'confirmed' && has('confirm_pickup') && <div className="card pad"><h2 className="sec">Confirm pickup</h2><PinForm id={b.id} kind="pickup" onDone={refresh} />{b.pin_locked_until && <div className="err" style={{ marginTop: 8 }}>PIN entry is locked until {fmtDateTime(b.pin_locked_until)}.</div>}</div>}
        {!ship && has('post_update') && b.status === 'in_transit' && b.updates?.stale && <div className="card pad col nudge" role="status"><b>Keep {b.counterparty.display_name.split(' ')[0]} posted</b>
          <div className="muted sm">{b.updates.last_at ? `Last update ${ago(b.updates.last_at) === 'now' ? 'just now' : `${ago(b.updates.last_at)} ago`}.` : 'No updates yet.'} A short note or photo helps them relax.</div>
          <div className="quick">{['On my way', 'Taking a break', 'Running late', 'Almost there'].map((t) => <button key={t} type="button" className={upd.note === t ? 'on' : ''} onClick={() => setUpd({ ...upd, note: upd.note === t ? '' : t })}>{t}</button>)}</div>
          <button className="btn" disabled={busy} onClick={async () => { if (await call('transit', { note: upd.note || undefined, location_label: upd.loc || undefined, photo_media_id: updPhoto[0]?.id }, 'Update shared')) { setUpd({ note: '', loc: '' }); setUpdPhoto([]); } }}>Post update</button></div>}
        {!ship && has('post_update') && <div className="card pad col"><h2 className="sec" style={{ margin: 0 }}>Share an update</h2>
          {b.status === 'in_transit' && b.updates && <div className="muted sm">{b.updates.count} update{b.updates.count === 1 ? '' : 's'} posted so far.</div>}
          <input className="input" aria-label="Where are you?" placeholder="Where are you? e.g. Winnipeg, MB" value={upd.loc} onChange={(e) => setUpd({ ...upd, loc: e.target.value })} />
          <input className="input" aria-label="Note" placeholder="Note for the shipper (optional)" value={upd.note} onChange={(e) => setUpd({ ...upd, note: e.target.value })} />
          <ImageUploader value={updPhoto} onChange={setUpdPhoto} max={1} />
          <button className="btn" disabled={busy} onClick={async () => { if (await call('transit', { note: upd.note || undefined, location_label: upd.loc || undefined, photo_media_id: updPhoto[0]?.id }, b.status === 'pickup_confirmed' ? "You're on the way" : 'Update shared')) { setUpd({ note: '', loc: '' }); setUpdPhoto([]); } }}>{b.status === 'pickup_confirmed' ? 'Start the journey' : 'Post update'}</button></div>}
        {!ship && has('confirm_delivery') && <div className="card pad"><h2 className="sec">Confirm delivery</h2><PinForm id={b.id} kind="deliver" onDone={refresh} />{b.pin_locked_until && <div className="err" style={{ marginTop: 8 }}>PIN entry is locked until {fmtDateTime(b.pin_locked_until)}.</div>}</div>}
        {ship && has('confirm_receipt') && <div className="card pad col"><b>Your item was delivered</b><div className="muted sm">{b.funds === 'held' ? <>Confirm you received it and the driver is paid {money(b.agreed_cents - (b.fees?.fee_cents ?? 0))}. If you don't, the driver is paid automatically{b.release_at ? <> on <b>{fmtDateTime(b.release_at)}</b></> : ' after a short wait'}.</> : "Confirm you received it to complete the move. If you don't, it completes automatically after a few days."}</div><button className="btn teal" disabled={busy} onClick={() => call('complete', {}, 'Move completed')}>Confirm I received it</button>{b.funds === 'held' && <div className="muted sm">Something wrong? Use “Report a problem” below. It pauses the payout until twiqo's team has looked at it.</div>}</div>}

        <SafetyPanel booking={b} onChanged={refresh} />
        {b.status !== 'cancelled' && <PaymentPanel kind="booking" id={b.id} funds={b.funds} status={b.payment_status} buyerSide={ship} canPay={has('pay')} disputeId={b.dispute_id} onChanged={refresh} />}
        {['pickup_confirmed', 'in_transit', 'delivered', 'completed'].includes(b.status) && !b.dispute_id && <ReportProblem subject={{ booking_id: b.id }} onDone={(d) => nav(`/disputes/${d}`)} />}

        {b.status !== 'cancelled' && <div className="card pad col"><h2 className="sec" style={{ margin: 0 }}>Addresses <span className="pill" style={{ verticalAlign: 'middle' }}>private</span></h2>
          {ship && has('set_address') ? <>
            {recent.data?.items.length > 0 && !a.pickup_address && !a.delivery_address && <div className="col" style={{ gap: 6 }} role="group" aria-label="Use addresses from an earlier move">{recent.data.items.map((r: any, i: number) => <button key={i} type="button" className="btn soft sm recent" onClick={() => setAddr({ pickup_address: r.pickup_address, pickup_notes: r.pickup_notes, delivery_address: r.delivery_address, delivery_notes: r.delivery_notes, contact_phone: r.contact_phone })}><span>Use: {r.pickup_address ?? r.origin_city} → {r.delivery_address ?? r.dest_city}</span></button>)}</div>}
            <div className="field"><label htmlFor="pa">Pickup address</label><input id="pa" className="input" value={a.pickup_address ?? ''} onChange={(e) => setAddr({ ...a, pickup_address: e.target.value })} /></div>
            <div className="field"><label htmlFor="pn">Pickup notes</label><input id="pn" className="input" value={a.pickup_notes ?? ''} onChange={(e) => setAddr({ ...a, pickup_notes: e.target.value })} placeholder="Buzzer, parking, who to ask for" /></div>
            <div className="field"><label htmlFor="da">Delivery address</label><input id="da" className="input" value={a.delivery_address ?? ''} onChange={(e) => setAddr({ ...a, delivery_address: e.target.value })} /></div>
            <div className="field"><label htmlFor="dn">Delivery notes</label><input id="dn" className="input" value={a.delivery_notes ?? ''} onChange={(e) => setAddr({ ...a, delivery_notes: e.target.value })} /></div>
            <div className="field"><label htmlFor="cp">Phone for the driver</label><input id="cp" className="input" value={a.contact_phone ?? ''} onChange={(e) => setAddr({ ...a, contact_phone: e.target.value })} /></div>
            <div className="muted sm">Only you and your transporter can see these. They are never shown on listings, requests or feeds.</div>
            <button className="btn" disabled={busy || !addr} onClick={async () => { setBusy(true); try { await api(`/bookings/${id}/address`, { method: 'PUT', body: Object.fromEntries(Object.entries(a).filter(([, v]) => v)) }); toast('Addresses saved'); setAddr(null); refresh(); } catch (e) { toast(errMsg(e), 'err'); } finally { setBusy(false); } }}>Save addresses</button></>
            : <div className="col sm" style={{ gap: 6 }}>{a.pickup_address || a.delivery_address ? <>
              <div><b>Pickup:</b> {a.pickup_address ?? '—'}{a.pickup_notes ? ` (${a.pickup_notes})` : ''}</div><div><b>Delivery:</b> {a.delivery_address ?? '—'}{a.delivery_notes ? ` (${a.delivery_notes})` : ''}</div>{a.contact_phone && <div><b>Phone:</b> <a href={`tel:${a.contact_phone}`} style={{ color: 'var(--blue)' }}>{a.contact_phone}</a></div>}</> : <span className="muted">{ship ? 'Add them so your driver can find you.' : 'The shipper has not shared addresses yet.'}</span>}</div>}
        </div>}

        {has('review') && <div className="card pad col"><h2 className="sec" style={{ margin: 0 }}>How was {b.counterparty.display_name}?</h2><div className="muted sm">Reviews are revealed together: yours is shown once they review you too, or after 7 days.</div>
          <div className="row" role="radiogroup" aria-label="Rating">{[1, 2, 3, 4, 5].map((n) => <button key={n} role="radio" aria-checked={stars === n} aria-label={`${n} star${n > 1 ? 's' : ''}`} onClick={() => setStars(n)} style={{ fontSize: 32, color: n <= stars ? 'var(--amber)' : '#D5DCEC' }}>★</button>)}</div>
          {ship && <div className="col" style={{ gap: 6 }} role="radiogroup" aria-label={`Did ${b.counterparty.display_name.split(' ')[0]} keep you updated?`}><b className="sm">Did {b.counterparty.display_name.split(' ')[0]} keep you updated?</b>
            <div className="quick">{([['yes', 'Yes'], ['some', 'Some'], ['no', 'No']] as const).map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={kept === k} className={kept === k ? 'on' : ''} onClick={() => setKept(kept === k ? '' : k)}>{l}</button>)}</div></div>}
          <textarea className="input" aria-label="Review" placeholder="Share a few words (optional)" value={comment} onChange={(e) => setComment(e.target.value)} style={{ minHeight: 70 }} />
          <button className="btn" disabled={busy} onClick={() => call('reviews', { rating: stars, comment: comment || undefined, kept_updated: ship && kept ? kept : undefined }, 'Thanks for your review')}>Submit review</button></div>}
        {b.review.mine && <div className="card pad sm"><b>Your review:</b> {'★'.repeat(b.review.mine.rating)} {b.review.mine.comment}{b.review.theirs && <div style={{ marginTop: 6 }}><b>Their review of you:</b> {'★'.repeat(b.review.theirs.rating)} {b.review.theirs.comment}</div>}</div>}

        <h2 className="sec" style={{ margin: '6px 0 0' }}>Timeline</h2>
        <div className="card pad col" style={{ gap: 14 }}>{[...b.timeline].reverse().map((e: any) => <div key={e.id} className="row" style={{ alignItems: 'flex-start', gap: 12 }}>
          <span style={{ width: 10, height: 10, borderRadius: '50%', background: e.kind === 'cancelled' || e.kind === 'pin_locked' ? 'var(--red)' : 'var(--teal)', marginTop: 6, flex: 'none' }} />
          <div style={{ flex: 1 }}><b className="sm" style={{ textTransform: 'capitalize' }}>{e.kind.replace('_', ' ')}</b>{e.location_label && <span className="muted sm"> · {e.location_label}</span>}<div className="sm">{e.note}</div>{e.photo_url && <img src={e.photo_url} alt="Evidence" style={{ width: 120, borderRadius: 12, marginTop: 6 }} />}<div className="muted sm">{e.actor ? `@${e.actor} · ` : ''}{fmtDateTime(e.created_at)}</div></div></div>)}</div>

        {has('cancel') && <button className="btn ghost" style={{ color: 'var(--red-text)', borderColor: 'var(--red-text)' }} onClick={() => setCancel(true)}>Cancel this booking</button>}
        <div className="muted sm">Pickup and delivery are verified with PINs and photos. Insurance depends on the transporter's own coverage; twiqo doesn't insure items, and card payments are not held in escrow.</div>
      </div>
      {cancel && <Modal onClose={() => setCancel(false)} title="Cancel this booking?"><div className="col"><div className="muted sm">Cancelling is only possible before pickup. {ship ? 'Your shipment goes back to open.' : 'The space on your journey is released.'}</div>
        <textarea className="input" aria-label="Reason" placeholder="Reason (the other person will see it)" value={reason} onChange={(e) => setReason(e.target.value)} /><button className="btn danger" disabled={reason.trim().length < 3 || busy} onClick={async () => { if (await call('cancel', { reason }, 'Booking cancelled')) setCancel(false); }}>Cancel booking</button></div></Modal>}
    </main>
  );
}

// ------------------------------------------------------------------------------------------------ orders
export function OrderPage() {
  const { id } = useParams(); const toast = useToast(); const qc = useQueryClient(); const nav = useNavigate();
  const q = useQuery({ queryKey: ['order', id], queryFn: () => api(`/orders/${id}`) }); const [stars, setStars] = useState(5); const [comment, setComment] = useState(''); const [busy, setBusy] = useState(false);
  if (q.isLoading) return <main className="main"><State kind="loading" /></main>;
  if (q.isError) return <main className="main"><State h1 kind="empty" title="Order not found" action={<Link className="btn" to="/bookings">My orders</Link>} /></main>;
  const o = q.data; const has = (a: string) => o.actions.includes(a);
  const call = async (path: string, body: unknown = {}, ok = 'Updated') => { setBusy(true); try { await api(`/orders/${id}/${path}`, { body }); toast(ok); qc.invalidateQueries(); q.refetch(); } catch (e) { toast(errMsg(e), 'err'); } finally { setBusy(false); } };
  return (
    <main className="main"><div className="row" style={{ padding: '0 16px 8px' }}><button onClick={() => nav('/bookings')} aria-label="Back"><Icon name="back" /></button><h1 style={{ fontSize: 22, fontWeight: 800 }}>{o.my_role === 'buyer' ? 'Your purchase' : 'Your sale'}</h1><span className="sp" /><span className={`pill ${o.status === 'completed' ? 't' : o.status === 'cancelled' ? 'r' : 'b'}`}>{o.status}</span></div>
      <div className="col" style={{ padding: '0 16px' }}>
        <Link to={`/l/${o.listing.id}`} className="attach"><div className="th">{o.listing.image_url && <img src={o.listing.image_url} alt="" />}</div><div className="tx"><b>{o.listing.title}</b><span className="muted sm">{o.quantity > 1 ? `${o.quantity} × ` : ''}agreed {money(o.total_cents)}</span></div></Link>
        <div className="card pad row"><Link to={`/u/${o.counterparty.username}`} className="row" style={{ flex: 1 }}><Avatar user={o.counterparty} size={42} /><div><b>{o.counterparty.display_name}</b><div className="muted sm">{o.my_role === 'buyer' ? 'Seller' : 'Buyer'}</div></div></Link>{o.my_role === 'buyer' && <Link className="btn sm soft" to={`/messages/new?to=${o.counterparty.id}&listing=${o.listing.id}`}><Icon name="chat" />Message</Link>}</div>
        {o.status !== 'cancelled' && (() => { const paid = o.payment_status !== 'unpaid'; const done = o.status === 'completed'; const steps: [string, string, boolean][] = [['Offer accepted', `Agreed ${fmtDate(o.created_at)}`, true], ['Pay securely in twiqo', 'Optional — you can also settle directly', paid || done], ['Pickup or delivery', 'Agree a time in Messages', done], ['Confirm & review', 'Mark it completed, then leave a review', done]]; const cur = steps.findIndex((x) => !x[2]);
          return <ol className="b1tl" aria-label="Order progress">{steps.map(([a, d, ok], i) => <li key={a} className={ok ? 'done' : i === cur ? 'now' : ''}><span className="c" aria-hidden="true">{ok ? '✓' : ''}</span><div><b>{a}</b><small>{d}</small></div></li>)}</ol>; })()}
        <div className="card pad sm">Agreed on {fmtDate(o.created_at)}. Arrange pickup or delivery with {o.counterparty.display_name}. You can pay by card here or settle directly. twiqo doesn't hold funds in escrow.</div>
        {o.status !== 'cancelled' && <PaymentPanel kind="order" id={o.id} status={o.payment_status} buyerSide={o.my_role === 'buyer'} canPay={has('pay')} disputeId={o.dispute_id} onChanged={() => q.refetch()} />}
        {['agreed', 'completed'].includes(o.status) && !o.dispute_id && <ReportProblem subject={{ order_id: o.id }} onDone={(d) => nav(`/disputes/${d}`)} />}
        {has('arrange_transport') && <Link className="btn teal" to={`/create/request?listing=${o.listing.id}`}><Icon name="truck" />Arrange transport for this item</Link>}
        {o.transport_request && <Link className="btn ghost" to={`/r/${o.transport_request.id}`}>Transport request: {o.transport_request.status}</Link>}
        {has('complete') && <button className="btn" disabled={busy} onClick={() => call('complete', {}, 'Order completed')}>Mark as completed</button>}
        {has('cancel') && <button className="btn ghost" disabled={busy} onClick={() => confirm('Cancel this order? The item goes back on sale.') && call('cancel', {}, 'Order cancelled')}>Cancel order</button>}
        {has('review') && <div className="card pad col"><h2 className="sec" style={{ margin: 0 }}>Review {o.counterparty.display_name}</h2>
          <div className="row" role="radiogroup" aria-label="Rating">{[1, 2, 3, 4, 5].map((n) => <button key={n} role="radio" aria-checked={stars === n} aria-label={`${n} stars`} onClick={() => setStars(n)} style={{ fontSize: 32, color: n <= stars ? 'var(--amber)' : '#D5DCEC' }}>★</button>)}</div>
          <textarea className="input" aria-label="Review" value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Optional" style={{ minHeight: 70 }} /><button className="btn" disabled={busy} onClick={() => call('reviews', { rating: stars, comment: comment || undefined }, 'Thanks for your review')}>Submit review</button></div>}
        {o.review.mine && <div className="card pad sm"><b>Your review:</b> {'★'.repeat(o.review.mine.rating)} {o.review.mine.comment}</div>}
      </div>
    </main>
  );
}
void ago;
