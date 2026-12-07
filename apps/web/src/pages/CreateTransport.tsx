import { PriceHint } from '../components/tools';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '../api';
import { useAuth } from '../auth';
import { useToast } from '../components/Toast';
import { CATEGORIES, CityInput, DeliveryPriceHint, VEHICLES } from '../components/transport';
import { Avatar, ImageUploader, errMsg, type Uploaded } from '../components/ui';

const ymd = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const num = (s: string) => (s.trim() === '' ? undefined : Number(s));
const cents = (s: string) => (s.trim() === '' ? undefined : Math.round(parseFloat(s) * 100));

function Check({ label, v, on }: { label: string; v: boolean; on: (b: boolean) => void }) {
  return <label className="chip" style={{ cursor: 'pointer', ...(v ? { background: 'var(--navy)', color: '#fff' } : {}) }}><input type="checkbox" hidden checked={v} onChange={(e) => on(e.target.checked)} />{label}</label>;
}
function useSubmit(path: string, onDone: (r: any) => string) {
  const nav = useNavigate(); const toast = useToast(); const qc = useQueryClient();
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null); const [fe, setFe] = useState<Record<string, string>>({});
  return { busy, err, fe, run: async (body: unknown, ok: string) => {
    setBusy(true); setErr(null); setFe({});
    try { const r = await api(path, { body }); qc.invalidateQueries(); toast(ok); nav(onDone(r)); }
    catch (x) { if (x instanceof ApiError && x.details) setFe(Object.fromEntries(x.details.map((d) => [d.path, d.message]))); setErr(errMsg(x)); setBusy(false); }
  } };
}

function StepBar({ step, names, title }: { step: number; names: string[]; title: string }) {
  return <><div className="b1selltop"><h1 className="page" style={{ padding: 0 }}>{title}</h1><span className="muted sm">Step {step + 1} of {names.length} · {names[step]}</span></div>
    <div className="b1steps" aria-hidden="true">{names.map((_, i) => <i key={i} className={i <= step ? 'd' : ''} />)}</div></>;
}
function Pick({ value, onChange, options, label }: { value: string; onChange: (v: string) => void; options: [string, string][]; label: string }) {
  return <div className="chips" style={{ padding: 0, flexWrap: 'wrap' }} role="group" aria-label={label}>{options.map(([k, l]) => <button type="button" key={k} className={`chip ${value === k ? 'on' : ''}`} aria-pressed={value === k} onClick={() => onChange(k)}>{l}</button>)}</div>;
}
function useWizard(max: number, check: (i: number) => boolean) {
  const [step, setStep] = useState(0);
  const top = () => window.scrollTo({ top: 0, behavior: 'smooth' });
  return { step, setStep, top, next: () => { if (check(step)) { setStep(step + 1); top(); } }, back: () => { setStep(step - 1); top(); }, last: step === max - 1 };
}
const RSTEPS = ['What', 'Size', 'Where & when', 'Budget']; const JSTEPS = ['Route', 'Space', 'Price', 'Review'];

/** Live "who is already going that way" panel for the request flow. */
function DriversPanel({ from, to }: { from: string; to: string }) {
  const q = useQuery({ queryKey: ['drivers-panel', from, to], queryFn: () => api('/transport/journeys', { query: { from, to, radius_km: 80, limit: 20 } }), enabled: !!from && !!to, staleTime: 60_000 });
  const items: any[] = q.data?.items ?? [];
  return <aside className="b1preview" aria-label="Drivers going your way"><div className="cap">Live match</div>
    <div className="card pad col" style={{ gap: 6, borderColor: 'var(--teal)' }}>
      {!from || !to ? <span className="muted sm">Add where it is going and we will show drivers already heading that way.</span>
        : q.isLoading ? <span className="muted sm">Checking drivers…</span>
        : <><b style={{ fontSize: 26, color: '#0B7F78' }}>{items.length}{q.data?.next_cursor ? '+' : ''} driver{items.length === 1 && !q.data?.next_cursor ? '' : 's'}</b>
          <span className="muted sm">{items.length ? `already going ${from} → ${to}` : `No trips on ${from} → ${to} yet. Post your request anyway and drivers can offer to make it.`}</span>
          {items.length > 0 && <div className="row" style={{ gap: 6 }}>{items.slice(0, 4).map((j) => <Avatar key={j.id} user={j.driver} size={28} />)}</div>}</>}
    </div>
    <div className="card pad tiny muted" style={{ lineHeight: 1.6 }}><b style={{ color: 'var(--navy)' }}>Privacy</b><br />Drivers see your neighbourhood, never your address. Exact addresses are shared after you agree on a booking.</div></aside>;
}

export function CreateRequest() {
  const { me } = useAuth(); const [sp] = useSearchParams(); const listingId = sp.get('listing');
  const listing = useQuery({ queryKey: ['listing', listingId], queryFn: () => api(`/listings/${listingId}`), enabled: !!listingId });
  const [f, setF] = useState({ title: '', description: '', category: 'furniture', quantity: '1', weight: '', length: '', width: '', height: '', fragile: false, help: false, unhelp: false, special: '', from: me?.city ?? '', fromArea: '', to: '', toArea: '', pf: ymd(2), pt: ymd(5), by: '', budget: '', ptype: 'negotiable', vis: 'public' });
  const again = sp.get('again');
  const prior = useQuery({ queryKey: ['rebook', again], queryFn: () => api(`/bookings/${again}/rebook`), enabled: !!again, retry: false });
  const [vehicles, setVehicles] = useState<string[]>([]); const [media, setMedia] = useState<Uploaded[]>([]);
  const set = (k: string, v: unknown) => setF((p) => ({ ...p, [k]: v }));
  useEffect(() => { if (listing.data) setF((p) => ({ ...p, title: p.title || `Move: ${listing.data.title}`, from: listing.data.location.city ?? p.from, to: p.to || me?.city || '' })); }, [listing.data]); // eslint-disable-line
  useEffect(() => {
    const t = prior.data?.template; if (!t) return;
    setF((p) => ({ ...p, title: t.title, description: t.description ?? '', category: t.item_category, quantity: String(t.quantity), weight: String(t.weight_kg), length: t.length_cm ? String(t.length_cm) : '', width: t.width_cm ? String(t.width_cm) : '', height: t.height_cm ? String(t.height_cm) : '',
      fragile: !!t.fragile, help: !!t.needs_loading_help, unhelp: !!t.needs_unloading_help, special: t.special_handling ?? '', from: t.origin_city, fromArea: t.pickup_area ?? '', to: t.dest_city, toArea: t.delivery_area ?? '', budget: t.budget_cents ? String(t.budget_cents / 100) : '' }));
    setVehicles(t.preferred_vehicles ?? []);
  }, [prior.data]);   // eslint-disable-line
  useEffect(() => {   // "Edit all details" from the quick request page hands its draft over here
    try {
      const raw = sessionStorage.getItem('twiqo.draft'); if (!raw || sp.get('draft') !== '1') return; sessionStorage.removeItem('twiqo.draft');
      const d = JSON.parse(raw);
      setF((p) => ({ ...p, title: d.title ?? p.title, category: d.item_category ?? p.category, quantity: String(d.quantity ?? 1), weight: d.weight_kg ? String(d.weight_kg) : p.weight, length: d.length_cm ? String(d.length_cm) : '', width: d.width_cm ? String(d.width_cm) : '', height: d.height_cm ? String(d.height_cm) : '',
        fragile: !!d.fragile, help: !!d.needs_loading_help, unhelp: !!d.needs_unloading_help, special: d.special_handling ?? '', from: d.origin_city ?? p.from, to: d.dest_city ?? p.to, pf: d.pickup_from ?? p.pf, pt: d.pickup_to ?? p.pt, budget: d.budget_cents ? String(d.budget_cents / 100) : '' }));
    } catch { /* storage unavailable: the form simply starts empty */ }
  }, []);   // eslint-disable-line
  const s = useSubmit('/transport/requests', (r) => `/r/${r.id}`);
  const [fe2, setFe2] = useState<Record<string, string>>({});
  const E = (k: string) => (fe2[k] || s.fe[k] ? <span className="err b1err" role="alert">{fe2[k] || s.fe[k]}</span> : null);
  const w = useWizard(4, (i) => {
    const e: Record<string, string> = {};
    if (i === 0) { if (f.title.trim().length < 3) e.title = 'Say what needs moving, for example “Four winter tires”.'; if (!(Number(f.weight) > 0)) e.weight_kg = 'Add the weight in kg. A rough guess is fine.'; }
    if (i === 2) { if (!f.from.trim()) e.origin_city = 'Choose the pickup city.'; if (!f.to.trim()) e.dest_city = 'Choose the delivery city.'; if (f.pt < f.pf) e.pt = 'The last pickup day cannot be before the first.'; }
    setFe2(e);
    if (Object.keys(e).length) { setTimeout(() => document.querySelector('.b1err')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 30); return false; }
    return true;
  });
  const post = () => s.run({
    title: f.title.trim(), description: f.description, item_category: f.category, quantity: Math.max(1, parseInt(f.quantity) || 1), weight_kg: num(f.weight), length_cm: num(f.length), width_cm: num(f.width), height_cm: num(f.height),
    fragile: f.fragile, special_handling: f.special || undefined, needs_loading_help: f.help, needs_unloading_help: f.unhelp,
    origin_city: f.from, pickup_area: f.fromArea || undefined, dest_city: f.to, delivery_area: f.toArea || undefined, pickup_from: f.pf, pickup_to: f.pt, deliver_by: f.by || undefined,
    budget_cents: cents(f.budget), price_type: f.ptype, preferred_vehicles: vehicles, visibility: f.vis, media_ids: media.map((m) => m.id), linked_listing_id: listingId || undefined }, 'Request posted');
  return (
    <main className="main b1sell"><StepBar step={w.step} names={RSTEPS} title="Send an item" />
      {again && prior.data && <div className="attach" style={{ margin: '0 16px 12px' }}><div className="tx"><b>Booking again</b><span className="muted sm">{prior.data.template.title}. Check the dates, then post it.{prior.data.carrier ? <> You moved this with <Link to={`/u/${prior.data.carrier.username}`} style={{ color: 'var(--blue)' }}>{prior.data.carrier.display_name}</Link>; if they are driving this route again they will show in your matches.</> : null}</span></div></div>}
      {listing.data && <div className="attach" style={{ margin: '0 16px 12px' }}><div className="tx"><b>Moving a purchase</b><span className="muted sm">{listing.data.title}</span></div></div>}
      <div className="b1sellgrid">
      <form className="card pad col b1sellform" noValidate onSubmit={(e) => { e.preventDefault(); w.last ? post() : w.next(); }}>
        {w.step === 0 && <>
          <div className="field"><label htmlFor="t">What needs moving?</label><input id="t" className="input" value={f.title} onChange={(e) => set('title', e.target.value)} maxLength={120} placeholder="e.g. Four winter tires" aria-invalid={!!E('title')} />{E('title')}</div>
          <div className="field"><label>Type</label><Pick label="Type" value={f.category} onChange={(v) => set('category', v)} options={Object.entries(CATEGORIES) as [string, string][]} /></div>
          <div className="row wrap"><div className="field" style={{ width: 110 }}><label htmlFor="q">Quantity</label><input id="q" className="input" inputMode="numeric" value={f.quantity} onChange={(e) => set('quantity', e.target.value.replace(/\D/g, ''))} /></div>
            <div className="field" style={{ width: 160 }}><label htmlFor="w">Weight each (kg)</label><input id="w" className="input" inputMode="decimal" value={f.weight} onChange={(e) => set('weight', e.target.value.replace(/[^\d.]/g, ''))} />{E('weight_kg')}</div></div>
          <div className="row wrap"><Check label="Fragile" v={f.fragile} on={(b) => set('fragile', b)} /><Check label="Need help loading" v={f.help} on={(b) => set('help', b)} /><Check label="Need help unloading" v={f.unhelp} on={(b) => set('unhelp', b)} /></div>
        </>}
        {w.step === 1 && <>
          <div className="field"><label>Size in cm (length × width × height)</label><div className="row">{(['length', 'width', 'height'] as const).map((k) => <input key={k} className="input" aria-label={k} placeholder={k} inputMode="numeric" value={f[k]} onChange={(e) => set(k, e.target.value.replace(/\D/g, ''))} />)}</div><span className="muted sm">Optional, but drivers can only say yes if they know it fits.</span></div>
          <div className="field"><label>Photos <span className="muted">(optional)</span></label><ImageUploader value={media} onChange={setMedia} max={6} /></div>
          <div className="field"><label htmlFor="sp">Special handling</label><input id="sp" className="input" value={f.special} onChange={(e) => set('special', e.target.value)} placeholder="Keep upright, stairs, etc." /></div>
          <div className="field"><label htmlFor="d">Details <span className="muted">(optional)</span></label><textarea id="d" className="input" value={f.description} onChange={(e) => set('description', e.target.value)} /></div>
        </>}
        {w.step === 2 && <>
          <div className="row wrap"><div style={{ flex: 1, minWidth: 150 }}><CityInput id="from" label="Pickup city" value={f.from} onChange={(v) => set('from', v)} />{E('origin_city')}</div><div style={{ flex: 1, minWidth: 150 }}><CityInput id="to" label="Delivery city" value={f.to} onChange={(v) => set('to', v)} />{E('dest_city')}</div></div>
          <div className="row wrap"><div className="field" style={{ flex: 1, minWidth: 150 }}><label htmlFor="fa">Pickup area (public)</label><input id="fa" className="input" value={f.fromArea} onChange={(e) => set('fromArea', e.target.value)} placeholder="Neighbourhood, not address" /></div><div className="field" style={{ flex: 1, minWidth: 150 }}><label htmlFor="ta">Delivery area (public)</label><input id="ta" className="input" value={f.toArea} onChange={(e) => set('toArea', e.target.value)} placeholder="Neighbourhood, not address" /></div></div>
          <div className="muted sm">Exact addresses are shared privately with your driver after you agree on a booking.</div>
          <div className="row wrap"><div className="field" style={{ flex: 1, minWidth: 140 }}><label htmlFor="pf">Pickup from</label><input id="pf" type="date" className="input" value={f.pf} min={ymd(0)} onChange={(e) => set('pf', e.target.value)} /></div>
            <div className="field" style={{ flex: 1, minWidth: 140 }}><label htmlFor="pt">Pickup until</label><input id="pt" type="date" className="input" value={f.pt} min={f.pf} onChange={(e) => set('pt', e.target.value)} />{E('pt')}</div>
            <div className="field" style={{ flex: 1, minWidth: 140 }}><label htmlFor="by">Deliver by (optional)</label><input id="by" type="date" className="input" value={f.by} min={f.pf} onChange={(e) => set('by', e.target.value)} /></div></div>
        </>}
        {w.step === 3 && <>
          <DeliveryPriceHint from={f.from} to={f.to} weightKg={num(f.weight) ?? 0} quantity={Math.max(1, parseInt(f.quantity) || 1)} fragile={f.fragile} help={f.help} onUse={(c) => set('budget', String(Math.round(c) / 100))} />
          <div className="field" style={{ maxWidth: 220 }}><label htmlFor="bg">Your budget (CAD, optional)</label><input id="bg" className="input" inputMode="decimal" value={f.budget} onChange={(e) => set('budget', e.target.value.replace(/[^\d.]/g, ''))} placeholder="e.g. 120" /></div>
          <div className="field"><label>Pricing</label><Pick label="Pricing" value={f.ptype} onChange={(v) => (v === 'fixed' && !f.budget ? null : set('ptype', v))} options={[['negotiable', 'Open to offers'], ['fixed', 'Fixed budget']]} /><span className="muted sm">Drivers can offer less or more. Nothing is charged until you accept.</span></div>
          <div className="field"><label>Preferred vehicles (optional)</label><div className="row wrap">{Object.entries(VEHICLES).map(([k, v]) => <Check key={k} label={v} v={vehicles.includes(k)} on={(b) => setVehicles(b ? [...vehicles, k] : vehicles.filter((x) => x !== k))} />)}</div></div>
          <div className="field"><label htmlFor="v">Who can see this?</label><select id="v" className="input" value={f.vis} onChange={(e) => set('vis', e.target.value)}><option value="public">Everyone — drivers can find and offer</option><option value="private">Only me — I'll pick drivers myself</option></select></div>
          <div className="card pad col" style={{ gap: 4, background: 'var(--cloud)' }}><b className="sm">Check the details</b><span className="sm">{f.title || '—'} · {f.quantity} × {f.weight || '?'} kg</span><span className="sm">{f.from || '?'} → {f.to || '?'} · {f.pf} to {f.pt}</span></div>
        </>}
        {s.err && <div className="err" role="alert">{s.err}</div>}
        <div className="b1sellnav">{w.step > 0 && <button type="button" className="btn ghost" onClick={w.back}>Back</button>}<button className="btn teal" style={{ flex: 1 }} disabled={s.busy}>{w.last ? (s.busy ? 'Posting…' : 'Post request') : `Continue to ${RSTEPS[w.step + 1].toLowerCase()}`}</button></div>
      </form>
      <DriversPanel from={f.from} to={f.to} />
      </div>
    </main>
  );
}

export function CreateJourney() {
  const { me } = useAuth(); const [jsp] = useSearchParams();
  const [f, setF] = useState({ from: jsp.get('from') ?? me?.city ?? '', to: jsp.get('to') ?? '', depart: '', arrive: '', vehicle: 'pickup_truck', kg: '', m3: '', len: '', wid: '', hei: '', price: '', ptype: 'negotiable', instant: false, detour: '20', loading: false, pref: '', dpref: '', desc: '' });
  const [via, setVia] = useState<string[]>([]); const [restr, setRestr] = useState<string[]>([]);
  const set = (k: string, v: unknown) => setF((p) => ({ ...p, [k]: v }));
  const s = useSubmit('/transport/journeys', (r) => (r.awaiting_verification ? '/driver/go-live?saved=1' : `/j/${r.id}`));
  const local = (v: string) => (v ? new Date(v).toISOString() : undefined);
  const ready = useQuery({ queryKey: ['driver-readiness'], queryFn: () => api('/me/driver-readiness'), staleTime: 60_000 });
  const rd = ready.data; const gate = rd && rd.enforced && !rd.ready;
  const [fe2, setFe2] = useState<Record<string, string>>({});
  const E = (k: string) => (fe2[k] || s.fe[k] ? <span className="err b1err" role="alert">{fe2[k] || s.fe[k]}</span> : null);
  const w = useWizard(4, (i) => {
    const e: Record<string, string> = {};
    if (i === 0) { if (!f.from.trim()) e.origin_city = 'Choose where you are leaving from.'; if (!f.to.trim()) e.dest_city = 'Choose where you are going.'; if (!f.depart) e.departure_at = 'Choose the day and time you leave.'; }
    if (i === 1 && !(Number(f.kg) > 0)) e.capacity_kg = 'Enter how many kg of space you can spare.';
    if (i === 2 && !(Number(f.price) > 0)) e.price = 'Enter your asking price in dollars.';
    setFe2(e);
    if (Object.keys(e).length) { setTimeout(() => document.querySelector('.b1err')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 30); return false; }
    return true;
  });
  const publish = () => s.run({
    origin_city: f.from, dest_city: f.to, waypoints: via.filter(Boolean).map((city) => ({ city })), max_detour_km: parseInt(f.detour) || 0, departure_at: local(f.depart), arrival_at: local(f.arrive),
    vehicle_type: f.vehicle, capacity_kg: num(f.kg), capacity_m3: num(f.m3), max_length_cm: num(f.len), max_width_cm: num(f.wid), max_height_cm: num(f.hei), item_restrictions: restr,
    price_cents: cents(f.price), price_type: f.ptype, pickup_preferences: f.pref || undefined, delivery_preferences: f.dpref || undefined, helps_loading: f.loading, description: f.desc, instant_book: f.instant && f.ptype === 'fixed' }, 'Journey published');
  return (
    <main className="main b1sell"><StepBar step={w.step} names={JSTEPS} title="Post a trip" />
      <div className="b1sellgrid">
      <form className="card pad col b1sellform" noValidate onSubmit={(e) => { e.preventDefault(); w.last ? publish() : w.next(); }}>
        <div className="muted sm" style={{ marginTop: -4 }}>Senders will send offers. You accept, counter or decline.</div>
        {w.step === 0 && <>
          <div className="row wrap"><div style={{ flex: 1, minWidth: 150 }}><CityInput id="jf" label="Leaving from" value={f.from} onChange={(v) => set('from', v)} />{E('origin_city')}</div><div style={{ flex: 1, minWidth: 150 }}><CityInput id="jt" label="Going to" value={f.to} onChange={(v) => set('to', v)} />{E('dest_city')}</div></div>
          <div className="row wrap"><div className="field" style={{ flex: 1, minWidth: 180 }}><label htmlFor="dp">Departing</label><input id="dp" type="datetime-local" className="input" value={f.depart} onChange={(e) => set('depart', e.target.value)} />{E('departure_at')}</div><div className="field" style={{ flex: 1, minWidth: 180 }}><label htmlFor="ar">Arriving (optional)</label><input id="ar" type="datetime-local" className="input" value={f.arrive} onChange={(e) => set('arrive', e.target.value)} /></div></div>
          <div className="field"><label>Stops on the way <span className="muted">(optional, more stops means more matches)</span></label>
            {via.map((v, i) => <div key={i} className="row" style={{ marginBottom: 6 }}><div style={{ flex: 1 }}><CityInput id={`via${i}`} value={v} onChange={(x) => setVia(via.map((y, k) => (k === i ? x : y)))} placeholder={`Stop ${i + 1}`} /></div><button type="button" className="btn soft sm" onClick={() => setVia(via.filter((_, k) => k !== i))} aria-label="Remove stop">✕</button></div>)}
            {via.length < 8 && <button type="button" className="btn soft sm" style={{ alignSelf: 'flex-start' }} onClick={() => setVia([...via, ''])}>+ Add a stop</button>}</div>
        </>}
        {w.step === 1 && <>
          <div className="field"><label>Vehicle</label><Pick label="Vehicle" value={f.vehicle} onChange={(v) => set('vehicle', v)} options={Object.entries(VEHICLES) as [string, string][]} /></div>
          <div className="row wrap"><div className="field" style={{ width: 170 }}><label htmlFor="kg">Space you can spare (kg)</label><input id="kg" className="input" inputMode="numeric" value={f.kg} onChange={(e) => set('kg', e.target.value.replace(/\D/g, ''))} />{E('capacity_kg')}</div>
            <div className="field" style={{ width: 130 }}><label htmlFor="m3">Volume (m³)</label><input id="m3" className="input" inputMode="decimal" value={f.m3} onChange={(e) => set('m3', e.target.value.replace(/[^\d.]/g, ''))} /></div></div>
          <div className="field"><label>Largest item that fits, cm (optional)</label><div className="row">{[['len', 'length'], ['wid', 'width'], ['hei', 'height']].map(([k, l]) => <input key={k} className="input" aria-label={l} placeholder={l} inputMode="numeric" value={(f as any)[k]} onChange={(e) => set(k, e.target.value.replace(/\D/g, ''))} />)}</div></div>
          <Check label="I can help load & unload" v={f.loading} on={(b) => set('loading', b)} />
        </>}
        {w.step === 2 && <>
          <div className="field" style={{ maxWidth: 220 }}><label htmlFor="pr">Your asking price (CAD)</label><input id="pr" className="input" inputMode="decimal" value={f.price} onChange={(e) => set('price', e.target.value.replace(/[^\d.]/g, ''))} placeholder="120" />{E('price')}</div>
          <PriceHint path="/transport/price-guidance" query={{ from: f.from, to: f.to, weight_kg: f.kg || undefined }} />
          <div className="field"><label>Pricing</label><Pick label="Pricing" value={f.ptype} onChange={(v) => set('ptype', v)} options={[['negotiable', 'Open to offers'], ['fixed', 'Fixed price']]} /><span className="muted sm">{f.ptype === 'negotiable' ? 'Senders can offer less. You accept, counter or decline. Nothing is charged until you agree.' : 'Senders book at your price.'}</span></div>
          {f.ptype === 'fixed' && <label className="row sm" style={{ alignItems: 'flex-start', gap: 8 }}><input type="checkbox" checked={f.instant} onChange={(e) => set('instant', e.target.checked)} style={{ marginTop: 3 }} /><span><b>Instant book</b> — confirm bookings automatically at your fixed price for shippers with a verified email. Available once your identity is verified or after a few successful deliveries.{s.fe.instant_book && <span className="err"> {s.fe.instant_book}</span>}</span></label>}
          <div className="field" style={{ maxWidth: 200 }}><label htmlFor="dt">Max detour (km)</label><input id="dt" className="input" inputMode="numeric" value={f.detour} onChange={(e) => set('detour', e.target.value.replace(/\D/g, ''))} /></div>
        </>}
        {w.step === 3 && <>
          <div className="card pad col" style={{ gap: 4, background: 'var(--cloud)' }}><b>{f.from} → {f.to}</b><span className="sm">{f.depart ? new Date(f.depart).toLocaleString() : ''}{via.filter(Boolean).length ? ` · via ${via.filter(Boolean).join(', ')}` : ''}</span><span className="sm">{VEHICLES[f.vehicle]} · {f.kg} kg free · ${f.price} · {f.ptype === 'negotiable' ? 'open to offers' : 'fixed price'}</span></div>
          <div className="field"><label>Not allowed on this trip</label><div className="row wrap">{[['fragile', 'Fragile items'], ['appliances', 'Appliances'], ['furniture', 'Furniture'], ['tires', 'Tires'], ['bikes', 'Bikes'], ['building_materials', 'Building materials']].map(([k, l]) => <Check key={k} label={l} v={restr.includes(k)} on={(b) => setRestr(b ? [...restr, k] : restr.filter((x) => x !== k))} />)}</div></div>
          <div className="field"><label htmlFor="pp">Pickup preferences</label><input id="pp" className="input" value={f.pref} onChange={(e) => set('pref', e.target.value)} placeholder="Evenings, weekends…" /></div>
          <div className="field"><label htmlFor="ds">About this trip (optional)</label><textarea id="ds" className="input" value={f.desc} onChange={(e) => set('desc', e.target.value)} /></div>
          {gate && <div className="card pad" style={{ background: '#FFF4DC', borderColor: '#F5D58A' }}><b className="sm">Saved now, live after verification</b><div className="sm">Your trip publishes automatically as soon as your checklist is done.</div></div>}
        </>}
        {s.err && <div className="err" role="alert">{s.err}</div>}
        <div className="b1sellnav">{w.step > 0 && <button type="button" className="btn ghost" onClick={w.back}>Back</button>}<button className="btn" style={{ flex: 1 }} disabled={s.busy}>{w.last ? (s.busy ? 'Saving…' : gate ? 'Save trip' : 'Publish trip') : `Continue to ${JSTEPS[w.step + 1].toLowerCase()}`}</button></div>
      </form>
      <aside className="b1preview" aria-label="Your trip so far"><div className="cap">Your trip so far</div>
        <div className="card pad col" style={{ gap: 4 }}><div className="route"><b>{f.from || 'From'}</b><i /><b>{f.to || 'To'}</b></div><span className="small muted">{f.depart ? new Date(f.depart).toLocaleDateString() : 'Pick a date'}{via.filter(Boolean).length ? ` · via ${via.filter(Boolean).join(', ')}` : ''}</span></div>
        {gate && <div className="card pad col" style={{ gap: 6, background: '#FFF4DC', borderColor: '#F5D58A' }}><b className="sm">Before this goes live</b><span className="sm">Verify ID, licence, registration, insurance and your payout account. Your trip is saved now and publishes automatically when you finish.</span><div style={{ height: 8, borderRadius: 4, background: 'var(--line)', overflow: 'hidden' }}><div style={{ width: `${Math.round((rd.done / rd.total) * 100)}%`, height: '100%', background: 'var(--teal)' }} /></div><b className="sm">{rd.done} of {rd.total} done</b><Link to="/driver/go-live" style={{ color: 'var(--blue)', fontWeight: 800 }}>Continue verification</Link></div>}
        <div className="card pad tiny muted" style={{ lineHeight: 1.6 }}><b style={{ color: 'var(--navy)' }}>How getting paid works</b><br />The sender pays twiqo when you agree. You are paid after delivery is confirmed. You set a price; senders can offer less and you decide.</div></aside>
      </div>
    </main>
  );
}

export function CreateService() {
  const { me } = useAuth();
  const [f, setF] = useState({ title: '', city: me?.city ?? '', radius: '30', intercity: false, vehicle: 'pickup_truck', kg: '', len: '', wid: '', hei: '', loading: false, model: 'flat', price: '', ptype: 'negotiable', desc: '' });
  const set = (k: string, v: unknown) => setF((p) => ({ ...p, [k]: v }));
  const s = useSubmit('/transport/services', (r) => (r.awaiting_verification ? '/driver/go-live?saved=1' : `/s/${r.id}`));
  const [fe2, setFe2] = useState<Record<string, string>>({});
  const E = (k: string) => (fe2[k] ? <span className="err b1err" role="alert">{fe2[k]}</span> : null);
  const SS = ['Service', 'Vehicle & load', 'Price', 'Review'];
  const w = useWizard(4, (i) => {
    const e: Record<string, string> = {};
    if (i === 0) { if (f.title.trim().length < 3) e.title = 'Give your service a name, for example “Pickup truck furniture delivery”.'; if (!f.city.trim()) e.city = 'Choose the city you are based in.'; }
    if (i === 1 && !(Number(f.kg) > 0)) e.kg = 'Enter the most you can carry, in kg.';
    if (i === 2 && !(Number(f.price) > 0)) e.price = 'Enter your price in dollars.';
    setFe2(e);
    if (Object.keys(e).length) { setTimeout(() => document.querySelector('.b1err')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 30); return false; }
    return true;
  });
  const publish = () => s.run({ title: f.title.trim(), description: f.desc, vehicle_type: f.vehicle, service_city: f.city, service_radius_km: parseInt(f.radius) || 1, intercity: f.intercity, capacity_kg: num(f.kg),
    max_length_cm: num(f.len), max_width_cm: num(f.wid), max_height_cm: num(f.hei), helps_loading: f.loading, pricing_model: f.model, price_cents: cents(f.price), price_type: f.ptype }, 'Service published');
  return (
    <main className="main b1sell"><StepBar step={w.step} names={SS} title="Offer a delivery service" />
      <div className="b1sellgrid">
      <form className="card pad col b1sellform" noValidate onSubmit={(e) => { e.preventDefault(); w.last ? publish() : w.next(); }}>
        {w.step === 0 && <>
          <div className="field"><label htmlFor="t">Service name</label><input id="t" className="input" value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Pickup truck furniture delivery" />{E('title')}</div>
          <div className="row wrap"><div style={{ flex: 1, minWidth: 150 }}><CityInput id="sc" label="Based in" value={f.city} onChange={(v) => set('city', v)} />{E('city')}</div><div className="field" style={{ width: 170 }}><label htmlFor="rd">Service radius (km)</label><input id="rd" className="input" inputMode="numeric" value={f.radius} onChange={(e) => set('radius', e.target.value.replace(/\D/g, ''))} /></div></div>
          <Check label="I also deliver beyond this area" v={f.intercity} on={(b) => set('intercity', b)} />
        </>}
        {w.step === 1 && <>
          <div className="field"><label>Vehicle</label><Pick label="Vehicle" value={f.vehicle} onChange={(v) => set('vehicle', v)} options={Object.entries(VEHICLES) as [string, string][]} /></div>
          <div className="field" style={{ maxWidth: 200 }}><label htmlFor="kg">Max load (kg)</label><input id="kg" className="input" inputMode="numeric" value={f.kg} onChange={(e) => set('kg', e.target.value.replace(/\D/g, ''))} />{E('kg')}</div>
          <div className="field"><label>Largest item, cm (optional)</label><div className="row">{[['len', 'length'], ['wid', 'width'], ['hei', 'height']].map(([k, l]) => <input key={k} className="input" aria-label={l} placeholder={l} inputMode="numeric" value={(f as any)[k]} onChange={(e) => set(k, e.target.value.replace(/\D/g, ''))} />)}</div></div>
          <Check label="I help load and unload" v={f.loading} on={(b) => set('loading', b)} />
        </>}
        {w.step === 2 && <>
          <div className="field"><label>Pricing</label><Pick label="Pricing model" value={f.model} onChange={(v) => set('model', v)} options={[['flat', 'Flat price'], ['hourly', 'Per hour'], ['per_km', 'Per km']]} /></div>
          <div className="field" style={{ maxWidth: 220 }}><label htmlFor="pr">Price (CAD)</label><input id="pr" className="input" inputMode="decimal" value={f.price} onChange={(e) => set('price', e.target.value.replace(/[^\d.]/g, ''))} />{E('price')}</div>
          <div className="field"><label>Price type</label><Pick label="Price type" value={f.ptype} onChange={(v) => set('ptype', v)} options={[['negotiable', 'Open to offers'], ['fixed', 'Fixed']]} /></div>
        </>}
        {w.step === 3 && <>
          <div className="card pad col" style={{ gap: 4, background: 'var(--cloud)' }}><b>{f.title}</b><span className="sm">{f.city} · {f.radius} km{f.intercity ? ' + beyond' : ''}</span><span className="sm">{VEHICLES[f.vehicle]} · up to {f.kg} kg · ${f.price} {f.model === 'flat' ? 'flat' : f.model === 'hourly' ? 'per hour' : 'per km'} · {f.ptype === 'negotiable' ? 'open to offers' : 'fixed'}</span></div>
          <div className="field"><label htmlFor="ds">About your service (optional)</label><textarea id="ds" className="input" value={f.desc} onChange={(e) => set('desc', e.target.value)} /></div>
        </>}
        {s.err && <div className="err" role="alert">{s.err}</div>}
        <div className="b1sellnav">{w.step > 0 && <button type="button" className="btn ghost" onClick={w.back}>Back</button>}<button className="btn" style={{ flex: 1 }} disabled={s.busy}>{w.last ? (s.busy ? 'Publishing…' : 'Publish service') : `Continue to ${SS[w.step + 1].toLowerCase()}`}</button></div>
      </form>
      <aside className="b1preview" aria-label="Your service so far"><div className="cap">Your service so far</div><div className="card pad col" style={{ gap: 4 }}><b>{f.title || 'Service name'}</b><span className="small muted">{f.city || 'City'} · {f.radius} km</span></div>
        <div className="card pad tiny muted" style={{ lineHeight: 1.6 }}><b style={{ color: 'var(--navy)' }}>How getting paid works</b><br />The customer pays twiqo when you agree. You are paid after delivery is confirmed.</div></aside>
      </div>
    </main>
  );
}

/** Change an open request. Cities stay fixed (post a new request to change them); saving re-checks which drivers now fit. */
export function EditRequest() {
  const { id } = useParams(); const nav = useNavigate(); const toast = useToast(); const qc = useQueryClient();
  const q = useQuery({ queryKey: ['request-edit', id], queryFn: () => api(`/transport/requests/${id}`) });
  const [f, setF] = useState<{ title: string; description: string; pf: string; pt: string; by: string; budget: string; vehicles: string[]; help: boolean; unhelp: boolean } | null>(null);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    const r = q.data; if (!r || f) return;
    setF({ title: r.title, description: r.description ?? '', pf: r.pickup_from, pt: r.pickup_to, by: r.deliver_by ?? '', budget: r.budget_cents != null ? String(r.budget_cents / 100) : '', vehicles: r.preferred_vehicles ?? [], help: !!r.needs_loading_help, unhelp: !!r.needs_unloading_help });
  }, [q.data]);   // eslint-disable-line
  if (q.isLoading || !f) return <main className="main">{q.isError ? <p className="muted" style={{ padding: 16 }}>This request isn't available.</p> : <p className="muted" style={{ padding: 16 }}>Loading…</p>}</main>;
  const r = q.data;
  if (!r.viewer?.is_owner || r.status !== 'open') return <main className="main"><div className="card pad" style={{ margin: 16 }}><b>This request can no longer be edited</b><div className="muted sm" style={{ margin: '4px 0 12px' }}>Only open requests can be changed, by the person who posted them.</div><Link className="btn" to={`/r/${id}`}>Back to the request</Link></div></main>;
  const set = (k: string, v: unknown) => setF((p) => (p ? { ...p, [k]: v } : p));
  async function save(e: React.FormEvent) {
    e.preventDefault(); if (!f) return; setBusy(true); setErr(null);
    try {
      await api(`/transport/requests/${id}`, { method: 'PATCH', body: { title: f.title.trim(), description: f.description, pickup_from: f.pf, pickup_to: f.pt, ...(f.by ? { deliver_by: f.by } : {}), ...(f.budget.trim() ? { budget_cents: cents(f.budget) } : {}), preferred_vehicles: f.vehicles, needs_loading_help: f.help, needs_unloading_help: f.unhelp } });
      qc.invalidateQueries(); toast('Request updated. Drivers whose trips fit have been told.'); nav(`/r/${id}`);
    } catch (x) { setErr(errMsg(x)); setBusy(false); }
  }
  return (
    <main className="main"><h1 className="page">Edit request</h1>
      <form className="card pad col editreq" style={{ margin: '0 16px' }} onSubmit={save}>
        <div className="field"><label htmlFor="et">What are you sending?</label><input id="et" className="input" value={f.title} onChange={(e) => set('title', e.target.value)} required minLength={3} maxLength={120} /></div>
        <div className="field"><label htmlFor="ed">Details</label><textarea id="ed" className="input" rows={3} value={f.description} onChange={(e) => set('description', e.target.value)} maxLength={4000} /></div>
        <div className="row" style={{ gap: 10 }}><div className="field" style={{ flex: 1 }}><label htmlFor="epf">Pickup from</label><input id="epf" type="date" className="input" value={f.pf} onChange={(e) => set('pf', e.target.value)} required /></div><div className="field" style={{ flex: 1 }}><label htmlFor="ept">Pickup until</label><input id="ept" type="date" className="input" value={f.pt} onChange={(e) => set('pt', e.target.value)} required /></div></div>
        <div className="field"><label htmlFor="eby">Deliver by (optional)</label><input id="eby" type="date" className="input" value={f.by} onChange={(e) => set('by', e.target.value)} /></div>
        <div className="field"><label htmlFor="eb">Budget ($)</label><input id="eb" className="input" inputMode="decimal" value={f.budget} onChange={(e) => set('budget', e.target.value.replace(/[^\d.]/g, ''))} placeholder="Open to offers" /></div>
        <div className="field"><label>Vehicles that work</label><div className="row wrap" style={{ gap: 8 }}>{Object.entries(VEHICLES).map(([k, v]) => <button key={k} type="button" className={`chip ${f.vehicles.includes(k) ? 'on' : ''}`} aria-pressed={f.vehicles.includes(k)} onClick={() => set('vehicles', f.vehicles.includes(k) ? f.vehicles.filter((x) => x !== k) : [...f.vehicles, k])}>{v}</button>)}</div></div>
        <div className="row wrap"><Check label="Need help loading" v={f.help} on={(b) => set('help', b)} /><Check label="Need help unloading" v={f.unhelp} on={(b) => set('unhelp', b)} /></div>
        <div className="field"><label>From → To</label><div className="input" style={{ background: '#F4F7FB', color: 'var(--ink2)' }}>{r.origin.city} → {r.destination.city} · to change cities, post a new request</div></div>
        <div className="note-ok" style={{ background: '#EAF8F7', borderRadius: 14, padding: '10px 12px', fontSize: 13, color: '#0b5b54' }}>When you save, drivers whose trips now fit are told about your request.</div>
        {err && <div role="alert" className="muted sm" style={{ color: 'var(--red-text)' }}>{err}</div>}
        <div className="row" style={{ gap: 10 }}><Link className="btn ghost" style={{ flex: 1 }} to={`/r/${id}`}>Cancel</Link><button className="btn mv-btn" style={{ flex: 2 }} disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button></div>
      </form>
    </main>
  );
}
