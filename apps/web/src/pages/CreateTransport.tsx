import { PriceHint } from '../components/tools';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '../api';
import { useAuth } from '../auth';
import { useToast } from '../components/Toast';
import { CATEGORIES, CityInput, DeliveryPriceHint, VEHICLES } from '../components/transport';
import { ImageUploader, errMsg, type Uploaded } from '../components/ui';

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
  return (
    <main className="main"><h1 className="page">Find someone to move it</h1>
      {again && prior.data && <div className="attach" style={{ margin: '0 16px 12px' }}><div className="tx"><b>Booking again</b><span className="muted sm">{prior.data.template.title}. Check the dates, then post it.{prior.data.carrier ? <> You moved this with <Link to={`/u/${prior.data.carrier.username}`} style={{ color: 'var(--blue)' }}>{prior.data.carrier.display_name}</Link>; if they are driving this route again they will show in your matches.</> : null}</span></div></div>}
      {listing.data && <div className="attach" style={{ margin: '0 16px 12px' }}><div className="tx"><b>Moving a purchase</b><span className="muted sm">{listing.data.title}</span></div></div>}
      <form className="card pad col" style={{ margin: '0 16px' }} onSubmit={(e) => { e.preventDefault(); s.run({
        title: f.title.trim(), description: f.description, item_category: f.category, quantity: Math.max(1, parseInt(f.quantity) || 1), weight_kg: num(f.weight), length_cm: num(f.length), width_cm: num(f.width), height_cm: num(f.height),
        fragile: f.fragile, special_handling: f.special || undefined, needs_loading_help: f.help, needs_unloading_help: f.unhelp,
        origin_city: f.from, pickup_area: f.fromArea || undefined, dest_city: f.to, delivery_area: f.toArea || undefined, pickup_from: f.pf, pickup_to: f.pt, deliver_by: f.by || undefined,
        budget_cents: cents(f.budget), price_type: f.ptype, preferred_vehicles: vehicles, visibility: f.vis, media_ids: media.map((m) => m.id), linked_listing_id: listingId || undefined }, 'Request posted'); }}>
        <div className="field"><label htmlFor="t">What needs moving?</label><input id="t" className="input" value={f.title} onChange={(e) => set('title', e.target.value)} required minLength={3} placeholder="e.g. Four winter tires" />{s.fe.title && <span className="err">{s.fe.title}</span>}</div>
        <div className="row wrap"><div className="field" style={{ flex: 1, minWidth: 150 }}><label htmlFor="c">Category</label><select id="c" className="input" value={f.category} onChange={(e) => set('category', e.target.value)}>{Object.entries(CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
          <div className="field" style={{ width: 90 }}><label htmlFor="q">Quantity</label><input id="q" className="input" inputMode="numeric" value={f.quantity} onChange={(e) => set('quantity', e.target.value.replace(/\D/g, ''))} /></div>
          <div className="field" style={{ width: 130 }}><label htmlFor="w">Weight each (kg)</label><input id="w" className="input" inputMode="decimal" value={f.weight} onChange={(e) => set('weight', e.target.value.replace(/[^\d.]/g, ''))} required />{s.fe.weight_kg && <span className="err">{s.fe.weight_kg}</span>}</div></div>
        <div className="field"><label>Size in cm (length × width × height)</label><div className="row">{(['length', 'width', 'height'] as const).map((k) => <input key={k} className="input" aria-label={k} placeholder={k} inputMode="numeric" value={f[k]} onChange={(e) => set(k, e.target.value.replace(/\D/g, ''))} />)}</div><span className="muted sm">Optional, but drivers can only match you confidently if they know it fits.</span></div>
        <div className="row wrap"><Check label="Fragile" v={f.fragile} on={(b) => set('fragile', b)} /><Check label="Need help loading" v={f.help} on={(b) => set('help', b)} /><Check label="Need help unloading" v={f.unhelp} on={(b) => set('unhelp', b)} /></div>
        <div className="field"><label htmlFor="sp">Special handling</label><input id="sp" className="input" value={f.special} onChange={(e) => set('special', e.target.value)} placeholder="Keep upright, stairs, etc." /></div>
        <div className="row wrap"><div style={{ flex: 1, minWidth: 150 }}><CityInput id="from" label="Pickup city" value={f.from} onChange={(v) => set('from', v)} required /></div><div style={{ flex: 1, minWidth: 150 }}><CityInput id="to" label="Delivery city" value={f.to} onChange={(v) => set('to', v)} required /></div></div>
        {s.fe.origin_city && <span className="err">{s.fe.origin_city}</span>}
        <div className="row wrap"><div className="field" style={{ flex: 1, minWidth: 150 }}><label htmlFor="fa">Pickup area (public)</label><input id="fa" className="input" value={f.fromArea} onChange={(e) => set('fromArea', e.target.value)} placeholder="Neighbourhood, not address" /></div><div className="field" style={{ flex: 1, minWidth: 150 }}><label htmlFor="ta">Delivery area (public)</label><input id="ta" className="input" value={f.toArea} onChange={(e) => set('toArea', e.target.value)} placeholder="Neighbourhood, not address" /></div></div>
        <div className="muted sm">Exact addresses are shared privately with your transporter after you agree on a booking.</div>
        <div className="row wrap"><div className="field" style={{ flex: 1, minWidth: 140 }}><label htmlFor="pf">Pickup from</label><input id="pf" type="date" className="input" value={f.pf} min={ymd(0)} onChange={(e) => set('pf', e.target.value)} required /></div>
          <div className="field" style={{ flex: 1, minWidth: 140 }}><label htmlFor="pt">Pickup until</label><input id="pt" type="date" className="input" value={f.pt} min={f.pf} onChange={(e) => set('pt', e.target.value)} required /></div>
          <div className="field" style={{ flex: 1, minWidth: 140 }}><label htmlFor="by">Deliver by (optional)</label><input id="by" type="date" className="input" value={f.by} min={f.pf} onChange={(e) => set('by', e.target.value)} /></div></div>
        <DeliveryPriceHint from={f.from} to={f.to} weightKg={num(f.weight) ?? 0} quantity={Math.max(1, parseInt(f.quantity) || 1)} fragile={f.fragile} help={f.help} onUse={(c) => set('budget', String(Math.round(c) / 100))} />
        <div className="row wrap"><div className="field" style={{ flex: 1, minWidth: 140 }}><label htmlFor="bg">Budget (CAD)</label><input id="bg" className="input" inputMode="decimal" value={f.budget} onChange={(e) => set('budget', e.target.value.replace(/[^\d.]/g, ''))} placeholder="Optional" /></div>
          <div className="field" style={{ flex: 1, minWidth: 140 }}><label htmlFor="pt2">Price</label><select id="pt2" className="input" value={f.ptype} onChange={(e) => set('ptype', e.target.value)}><option value="negotiable">Negotiable</option><option value="fixed" disabled={!f.budget}>Fixed budget</option></select></div></div>
        <div className="field"><label>Preferred vehicles (optional)</label><div className="row wrap">{Object.entries(VEHICLES).map(([k, v]) => <Check key={k} label={v} v={vehicles.includes(k)} on={(b) => setVehicles(b ? [...vehicles, k] : vehicles.filter((x) => x !== k))} />)}</div></div>
        <div className="field"><label htmlFor="d">Details</label><textarea id="d" className="input" value={f.description} onChange={(e) => set('description', e.target.value)} /></div>
        <div className="field"><label>Photos</label><ImageUploader value={media} onChange={setMedia} max={6} /></div>
        <div className="field"><label htmlFor="v">Who can see this?</label><select id="v" className="input" value={f.vis} onChange={(e) => set('vis', e.target.value)}><option value="public">Everyone — drivers can find and offer</option><option value="private">Only me — I'll pick drivers myself</option></select></div>
        {s.err && <div className="err" role="alert">{s.err}</div>}
        <button className="btn teal" disabled={s.busy}>{s.busy ? 'Posting…' : 'Post request'}</button>
      </form>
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
  return (
    <main className="main"><h1 className="page">Offer a journey</h1>
      <form className="card pad col" style={{ margin: '0 16px' }} onSubmit={(e) => { e.preventDefault(); s.run({
        origin_city: f.from, dest_city: f.to, waypoints: via.filter(Boolean).map((city) => ({ city })), max_detour_km: parseInt(f.detour) || 0, departure_at: local(f.depart), arrival_at: local(f.arrive),
        vehicle_type: f.vehicle, capacity_kg: num(f.kg), capacity_m3: num(f.m3), max_length_cm: num(f.len), max_width_cm: num(f.wid), max_height_cm: num(f.hei), item_restrictions: restr,
        price_cents: cents(f.price), price_type: f.ptype, pickup_preferences: f.pref || undefined, delivery_preferences: f.dpref || undefined, helps_loading: f.loading, description: f.desc, instant_book: f.instant && f.ptype === 'fixed' }, 'Journey published'); }}>
        <div className="row wrap"><div style={{ flex: 1, minWidth: 150 }}><CityInput id="jf" label="Leaving from" value={f.from} onChange={(v) => set('from', v)} required /></div><div style={{ flex: 1, minWidth: 150 }}><CityInput id="jt" label="Going to" value={f.to} onChange={(v) => set('to', v)} required /></div></div>
        <div className="field"><label>Stops along the way (so people on your route can find you)</label>
          {via.map((v, i) => <div key={i} className="row" style={{ marginBottom: 6 }}><div style={{ flex: 1 }}><CityInput id={`via${i}`} value={v} onChange={(x) => setVia(via.map((y, k) => (k === i ? x : y)))} placeholder={`Stop ${i + 1}`} /></div><button type="button" className="btn soft sm" onClick={() => setVia(via.filter((_, k) => k !== i))} aria-label="Remove stop">✕</button></div>)}
          {via.length < 8 && <button type="button" className="btn soft sm" style={{ alignSelf: 'flex-start' }} onClick={() => setVia([...via, ''])}>+ Add a stop</button>}</div>
        {s.fe.origin_city && <span className="err">{s.fe.origin_city}</span>}
        <div className="row wrap"><div className="field" style={{ flex: 1, minWidth: 180 }}><label htmlFor="dp">Departure</label><input id="dp" type="datetime-local" className="input" value={f.depart} onChange={(e) => set('depart', e.target.value)} required /></div><div className="field" style={{ flex: 1, minWidth: 180 }}><label htmlFor="ar">Estimated arrival (optional)</label><input id="ar" type="datetime-local" className="input" value={f.arrive} onChange={(e) => set('arrive', e.target.value)} /></div></div>
        <div className="row wrap"><div className="field" style={{ flex: 1, minWidth: 150 }}><label htmlFor="vh">Vehicle</label><select id="vh" className="input" value={f.vehicle} onChange={(e) => set('vehicle', e.target.value)}>{Object.entries(VEHICLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
          <div className="field" style={{ width: 130 }}><label htmlFor="kg">Capacity (kg)</label><input id="kg" className="input" inputMode="numeric" value={f.kg} onChange={(e) => set('kg', e.target.value.replace(/\D/g, ''))} required /></div>
          <div className="field" style={{ width: 130 }}><label htmlFor="m3">Volume (m³)</label><input id="m3" className="input" inputMode="decimal" value={f.m3} onChange={(e) => set('m3', e.target.value.replace(/[^\d.]/g, ''))} /></div></div>
        <div className="field"><label>Largest item that fits, cm (optional)</label><div className="row">{[['len', 'length'], ['wid', 'width'], ['hei', 'height']].map(([k, l]) => <input key={k} className="input" aria-label={l} placeholder={l} inputMode="numeric" value={(f as any)[k]} onChange={(e) => set(k, e.target.value.replace(/\D/g, ''))} />)}</div></div>
        <div className="row wrap"><div className="field" style={{ flex: 1, minWidth: 140 }}><label htmlFor="pr">Starting price (CAD)</label><input id="pr" className="input" inputMode="decimal" value={f.price} onChange={(e) => set('price', e.target.value.replace(/[^\d.]/g, ''))} required /></div>
          <div className="field" style={{ flex: 1, minWidth: 140 }}><label htmlFor="pt">Price type</label><select id="pt" className="input" value={f.ptype} onChange={(e) => set('ptype', e.target.value)}><option value="negotiable">Negotiable</option><option value="fixed">Fixed</option></select></div>
          <div className="field" style={{ width: 150 }}><label htmlFor="dt">Max detour (km)</label><input id="dt" className="input" inputMode="numeric" value={f.detour} onChange={(e) => set('detour', e.target.value.replace(/\D/g, ''))} /></div></div>
        <PriceHint path="/transport/price-guidance" query={{ from: f.from, to: f.to, weight_kg: f.kg || undefined }} />
        {f.ptype === 'fixed' && <label className="row sm" style={{ alignItems: 'flex-start', gap: 8 }}><input type="checkbox" checked={f.instant} onChange={(e) => set('instant', e.target.checked)} style={{ marginTop: 3 }} /><span><b>Instant book</b> — confirm bookings automatically at your fixed price for shippers with a verified email. Available once your identity is verified or after a few successful deliveries.{s.fe.instant_book && <span className="err"> {s.fe.instant_book}</span>}</span></label>}
        <div className="field"><label>I can't carry…</label><div className="row wrap">{[['fragile', 'Fragile items'], ['appliances', 'Appliances'], ['furniture', 'Furniture'], ['tires', 'Tires'], ['bikes', 'Bikes'], ['building_materials', 'Building materials']].map(([k, l]) => <label key={k} className="chip" style={{ cursor: 'pointer', ...(restr.includes(k) ? { background: 'var(--navy)', color: '#fff' } : {}) }}><input type="checkbox" hidden checked={restr.includes(k)} onChange={(e) => setRestr(e.target.checked ? [...restr, k] : restr.filter((x) => x !== k))} />{l}</label>)}</div></div>
        <Check label="I can help load and unload" v={f.loading} on={(b) => set('loading', b)} />
        <div className="field"><label htmlFor="pp">Pickup preferences</label><input id="pp" className="input" value={f.pref} onChange={(e) => set('pref', e.target.value)} placeholder="Evenings, weekends…" /></div>
        <div className="field"><label htmlFor="dpf">Delivery preferences</label><input id="dpf" className="input" value={f.dpref} onChange={(e) => set('dpref', e.target.value)} /></div>
        <div className="field"><label htmlFor="ds">About this trip</label><textarea id="ds" className="input" value={f.desc} onChange={(e) => set('desc', e.target.value)} /></div>
        {s.err && <div className="err" role="alert">{s.err}</div>}
        <button className="btn" disabled={s.busy}>{s.busy ? 'Publishing…' : 'Publish journey'}</button>
      </form>
    </main>
  );
}

export function CreateService() {
  const { me } = useAuth();
  const [f, setF] = useState({ title: '', city: me?.city ?? '', radius: '30', intercity: false, vehicle: 'pickup_truck', kg: '', len: '', wid: '', hei: '', loading: false, model: 'flat', price: '', ptype: 'negotiable', desc: '' });
  const set = (k: string, v: unknown) => setF((p) => ({ ...p, [k]: v }));
  const s = useSubmit('/transport/services', (r) => (r.awaiting_verification ? '/driver/go-live?saved=1' : `/s/${r.id}`));
  return (
    <main className="main"><h1 className="page">Offer a delivery service</h1>
      <form className="card pad col" style={{ margin: '0 16px' }} onSubmit={(e) => { e.preventDefault(); s.run({ title: f.title.trim(), description: f.desc, vehicle_type: f.vehicle, service_city: f.city, service_radius_km: parseInt(f.radius) || 1, intercity: f.intercity, capacity_kg: num(f.kg),
        max_length_cm: num(f.len), max_width_cm: num(f.wid), max_height_cm: num(f.hei), helps_loading: f.loading, pricing_model: f.model, price_cents: cents(f.price), price_type: f.ptype }, 'Service published'); }}>
        <div className="field"><label htmlFor="t">Service name</label><input id="t" className="input" value={f.title} onChange={(e) => set('title', e.target.value)} required minLength={3} placeholder="e.g. Pickup truck furniture delivery" /></div>
        <div className="row wrap"><div style={{ flex: 1, minWidth: 150 }}><CityInput id="sc" label="Based in" value={f.city} onChange={(v) => set('city', v)} required /></div><div className="field" style={{ width: 150 }}><label htmlFor="rd">Service radius (km)</label><input id="rd" className="input" inputMode="numeric" value={f.radius} onChange={(e) => set('radius', e.target.value.replace(/\D/g, ''))} required /></div></div>
        <Check label="I also deliver beyond this area" v={f.intercity} on={(b) => set('intercity', b)} />
        <div className="row wrap"><div className="field" style={{ flex: 1, minWidth: 150 }}><label htmlFor="vh">Vehicle</label><select id="vh" className="input" value={f.vehicle} onChange={(e) => set('vehicle', e.target.value)}>{Object.entries(VEHICLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div><div className="field" style={{ width: 140 }}><label htmlFor="kg">Max load (kg)</label><input id="kg" className="input" inputMode="numeric" value={f.kg} onChange={(e) => set('kg', e.target.value.replace(/\D/g, ''))} required /></div></div>
        <div className="field"><label>Largest item, cm (optional)</label><div className="row">{[['len', 'length'], ['wid', 'width'], ['hei', 'height']].map(([k, l]) => <input key={k} className="input" aria-label={l} placeholder={l} inputMode="numeric" value={(f as any)[k]} onChange={(e) => set(k, e.target.value.replace(/\D/g, ''))} />)}</div></div>
        <Check label="I help load and unload" v={f.loading} on={(b) => set('loading', b)} />
        <div className="row wrap"><div className="field" style={{ flex: 1, minWidth: 130 }}><label htmlFor="pm">Pricing</label><select id="pm" className="input" value={f.model} onChange={(e) => set('model', e.target.value)}><option value="flat">Flat price</option><option value="hourly">Per hour</option><option value="per_km">Per km</option></select></div>
          <div className="field" style={{ flex: 1, minWidth: 130 }}><label htmlFor="pr">Price (CAD)</label><input id="pr" className="input" inputMode="decimal" value={f.price} onChange={(e) => set('price', e.target.value.replace(/[^\d.]/g, ''))} required /></div>
          <div className="field" style={{ flex: 1, minWidth: 130 }}><label htmlFor="pt">Type</label><select id="pt" className="input" value={f.ptype} onChange={(e) => set('ptype', e.target.value)}><option value="negotiable">Negotiable</option><option value="fixed">Fixed</option></select></div></div>
        <div className="field"><label htmlFor="ds">About your service</label><textarea id="ds" className="input" value={f.desc} onChange={(e) => set('desc', e.target.value)} /></div>
        {s.err && <div className="err" role="alert">{s.err}</div>}
        <button className="btn" disabled={s.busy}>{s.busy ? 'Publishing…' : 'Publish service'}</button>
      </form>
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
