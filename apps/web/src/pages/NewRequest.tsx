import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { api } from '../api';
import { useAuth } from '../auth';
import { Icon } from '../components/Icon';
import { CityInput, DeliveryPriceHint } from '../components/transport';
import { State } from '../components/ui';
import { useToast } from '../components/Toast';

/** "Check the details": what we understood from the sentence, every part editable, then post. Nothing is posted before this screen. */
export function NewRequest() {
  const [sp] = useSearchParams(); const nav = useNavigate(); const { me } = useAuth(); const toast = useToast();
  const text = sp.get('text') ?? '';
  const [f, setF] = useState<any>(null); const [est, setEst] = useState<string[]>([]); const [err, setErr] = useState<string | null>(null);
  const [budget, setBudget] = useState('');
  const parse = useMutation({
    mutationFn: () => api('/assist/parse-request', { body: { text, home_city: me?.city ?? undefined } }),
    onSuccess: (r) => { setF({ ...r.draft, from: r.draft.origin_city ?? '', to: r.draft.dest_city ?? '' }); setEst(r.estimates); if (r.draft.budget_cents) setBudget(String(r.draft.budget_cents / 100)); },
  });
  useEffect(() => { if (text.length >= 3) parse.mutate(); }, [text]);   // eslint-disable-line
  const set = (k: string, v: unknown) => setF((p: any) => ({ ...p, [k]: v }));
  const post = useMutation({
    mutationFn: () => api('/transport/requests', { body: {
      title: f.title.trim(), item_category: f.item_category, quantity: Number(f.quantity) || 1, weight_kg: Number(f.weight_kg) || 1,
      ...(f.length_cm ? { length_cm: f.length_cm, width_cm: f.width_cm, height_cm: f.height_cm } : {}),
      fragile: !!f.fragile, needs_loading_help: !!f.needs_loading_help, needs_unloading_help: !!f.needs_unloading_help, ...(f.special_handling ? { special_handling: f.special_handling } : {}),
      origin_city: f.from.trim(), dest_city: f.to.trim(), pickup_from: f.pickup_from, pickup_to: f.pickup_to, ...(Number(budget) > 0 ? { budget_cents: Math.round(Number(budget) * 100) } : {}),
    } }),
    onSuccess: (r) => { toast('Posted. Drivers can send offers now.'); nav(`/r/${r.id}`); },
    onError: (e: Error) => setErr(e.message),
  });
  const full = () => { try { sessionStorage.setItem('twiqo.draft', JSON.stringify({ ...f, origin_city: f.from, dest_city: f.to, budget_cents: Number(budget) > 0 ? Math.round(Number(budget) * 100) : undefined })); } catch { /* storage unavailable */ } nav('/create/request?draft=1'); };
  if (text.length < 3) return <main className="main"><State h1 kind="empty" title="Describe what you need moved" action={<Link className="btn" to="/">Back home</Link>} /></main>;
  if (parse.isError) return <main className="main"><State h1 kind="error" text={(parse.error as Error).message} action={<Link className="btn" to="/create/request">Use the full form</Link>} /></main>;
  if (!f) return <main className="main"><State kind="loading" /></main>;
  const ready = f.title.trim().length >= 3 && f.from.trim() && f.to.trim() && Number(f.weight_kg) > 0 && f.pickup_to >= f.pickup_from;
  const ok = (k: string) => !est.includes(k);
  return (
    <main className="main nr">
      <div style={{ padding: '4px 16px 0' }}><div className="ey">Step 2 of 2</div><h1 className="hq">Check the <i>details.</i></h1><p className="lead" style={{ marginTop: 6 }}>Here is what we understood. Change anything that is not right, then post.</p></div>
      <div className="nrq">&ldquo;{text}&rdquo;</div>
      <form className="col" style={{ padding: '0 16px', gap: 12 }} onSubmit={(e) => { e.preventDefault(); setErr(null); if (ready) post.mutate(); }}>
        <div className="card pad col" style={{ gap: 12 }}>
          <div className="field"><label htmlFor="nt">What is it?</label><input id="nt" className="input" value={f.title} onChange={(e) => set('title', e.target.value)} maxLength={120} /></div>
          <CityInput id="nf" label="Pick up in" value={f.from} onChange={(v) => set('from', v)} required />
          <CityInput id="nto" label="Deliver to" value={f.to} onChange={(v) => set('to', v)} required />
          {(!f.from.trim() || !f.to.trim()) && <div className="sm err" role="alert">We could not tell {!f.from.trim() && !f.to.trim() ? 'where it starts or ends' : !f.from.trim() ? 'where it starts' : 'where it is going'}. Please fill it in.</div>}
          <div className="row" style={{ gap: 10 }}>
            <div className="field sp"><label htmlFor="np1">Pickup from</label><input id="np1" type="date" className="input" value={f.pickup_from} onChange={(e) => set('pickup_from', e.target.value)} /></div>
            <div className="field sp"><label htmlFor="np2">Pickup by</label><input id="np2" type="date" className="input" value={f.pickup_to} onChange={(e) => set('pickup_to', e.target.value)} /></div>
          </div>
          <div className="row" style={{ gap: 10 }}>
            <div className="field sp"><label htmlFor="nw">Weight each (kg){!ok('weight') && <span className="estp">Estimate</span>}</label><input id="nw" inputMode="decimal" className="input" value={f.weight_kg} onChange={(e) => set('weight_kg', e.target.value)} /></div>
            <div className="field sp"><label htmlFor="nq">How many</label><input id="nq" inputMode="numeric" className="input" value={f.quantity} onChange={(e) => set('quantity', e.target.value)} /></div>
          </div>
          {!ok('size') && f.length_cm && <div className="sm muted">Size about {f.length_cm} × {f.width_cm} × {f.height_cm} cm is an estimate. Drivers will check with you.</div>}
          <label className="chk"><input type="checkbox" checked={!!f.needs_loading_help} onChange={(e) => set('needs_loading_help', e.target.checked)} />Needs help carrying{f.special_handling ? ` (${f.special_handling})` : ''}</label>
          <label className="chk"><input type="checkbox" checked={!!f.fragile} onChange={(e) => set('fragile', e.target.checked)} />Fragile</label>
        </div>
        <DeliveryPriceHint from={f.from} to={f.to} weightKg={Number(f.weight_kg) || 0} quantity={Number(f.quantity) || 1} fragile={!!f.fragile} help={!!f.needs_loading_help} onUse={(c) => setBudget(String(Math.round(c / 100)))} />
        <div className="card pad"><div className="field"><label htmlFor="nb">Your budget (CAD, optional)</label><input id="nb" inputMode="decimal" className="input" value={budget} onChange={(e) => setBudget(e.target.value.replace(/[^0-9.]/g, ''))} placeholder="Leave empty to let drivers name their price" /></div></div>
        {err && <div className="err" role="alert">{err}</div>}
        <button className="btn block" disabled={!ready || post.isPending} style={{ minHeight: 52 }}>{post.isPending ? 'Posting…' : 'Post and get offers'}<Icon name="back" className="flip" /></button>
        <button type="button" className="btn ghost block" onClick={full}>Edit all details (photos, addresses, vehicle)</button>
        <p className="sm muted" style={{ textAlign: 'center' }}>Free to post. Payment is held until your delivery arrives.</p>
      </form>
    </main>
  );
}
