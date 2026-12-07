import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { useToast } from '../components/Toast';
import { Icon } from '../components/Icon';
import { AdCard } from '../components/ads';
import { CityInput, fmtDate } from '../components/transport';
import { UploadVideo } from '../components/media';
import { ImageUploader, Modal, State, cash, errMsg, type Uploaded } from '../components/ui';
import { useAuth } from '../auth';

const StripeCheckout = lazy(() => import('../components/StripeCheckout'));
const ymd = (d: number) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);
const STATUS: Record<string, [string, string]> = { pending_payment: ['Awaiting payment', 'a'], in_review: ['In review', 'a'], active: ['Active', 't'], paused: ['Paused', 'b'], ended: ['Ended', ''], rejected: ['Rejected', 'a'] };
const ENDED: Record<string, string> = { budget: 'budget used up', dates: 'dates passed', stopped: 'stopped by you' };

// ------------------------------------------------------------------------------------------------ your ads
export function AdsManager() { return <AdsBody page />; }
export function AdsBody({ page = false }: { page?: boolean }) {
  const q = useQuery({ queryKey: ['myads'], queryFn: () => api('/ads') }); const toast = useToast(); const qc = useQueryClient(); const nav = useNavigate(); const [f, setF] = useState('all');
  const act = async (id: string, action: 'pause' | 'resume' | 'stop') => {
    if (action === 'stop' && !confirm('Stop this ad? Whatever is unspent goes back to your card.')) return;
    try { await api(`/ads/${id}`, { method: 'PATCH', body: { action } }); toast(action === 'stop' ? 'Ad stopped. Unspent budget is on its way back to you.' : action === 'pause' ? 'Ad paused' : 'Ad running again'); qc.invalidateQueries({ queryKey: ['myads'] }); } catch (e) { toast(errMsg(e), 'err'); }
  };
  const remove = async (id: string) => { try { await api(`/ads/${id}`, { method: 'DELETE' }); qc.invalidateQueries({ queryKey: ['myads'] }); } catch (e) { toast(errMsg(e), 'err'); } };
  if (q.isLoading) return <main className="main"><State kind="loading" /></main>;
  if (q.isError) return <main className="main"><State kind="error" text={(q.error as Error).message} /></main>;
  const t = q.data.totals; const items = (q.data.items as any[]).filter((i) => f === 'all' || i.status === f);
  const Wrap: any = page ? 'main' : 'div';
  return <Wrap className={page ? 'main adspage' : 'adspage'}>
    <div className="row" style={{ padding: '0 16px' }}>{page ? <h1 className="page" style={{ flex: 1 }}>Your ads</h1> : <span style={{ flex: 1 }} />}<Link className="btn ghost sm" to="/ads/library">Public ads library</Link><Link className="btn mv-btn" to="/ads/new">+ New ad</Link></div>
    <div className="adkpi"><div><span>Spent</span><b>{cash(t.spent_cents)}</b><small>of {cash(t.budget_cents)} budgeted</small></div><div><span>Views</span><b>{t.impressions.toLocaleString()}</b></div><div><span>Taps</span><b>{t.clicks.toLocaleString()}</b><small>{t.impressions ? `${((t.clicks / t.impressions) * 100).toFixed(1)}% of views` : 'no views yet'}</small></div></div>
    <div className="feedtabs" style={{ padding: "4px 16px" }} role="tablist" aria-label="Filter ads">{[['all', 'All'], ['active', 'Active'], ['in_review', 'In review'], ['paused', 'Paused'], ['ended', 'Ended']].map(([k, l]) => <button key={k} role="tab" aria-selected={f === k} className={`chip ${f === k ? 'on' : ''}`} onClick={() => setF(k)}>{l}</button>)}</div>
    {items.length === 0 ? <State kind="empty" title={q.data.items.length ? 'Nothing here' : 'No ads yet'} text="Have a truck free this weekend, or a trip coming up? Put it in front of people nearby from $5." action={<Link className="btn mv-btn" to="/ads/new">Create your first ad</Link>} />
      : <div className="adlist">{items.map((a) => { const [label, tone] = STATUS[a.status] ?? [a.status, '']; const pct = Math.min(100, Math.round((a.spent_cents / a.budget_cents) * 100));
        return <div key={a.id} className="adrow"><div className="adinfo"><Link to={`/ads/${a.id}`}><b>{a.headline}</b></Link><span>{a.kind === 'trip' ? 'Trip' : a.kind === 'service' ? 'Service' : 'Availability'} · {a.city}, {a.radius_km} km · {fmtDate(a.starts_on)}{a.ends_on !== a.starts_on ? ` to ${fmtDate(a.ends_on)}` : ''}</span></div>
          <div><span className={`pill ${tone}`}>{label}</span>{a.status === 'ended' && a.ended_reason && <div className="muted sm">{ENDED[a.ended_reason]}</div>}{a.status === 'rejected' && a.rejection_reason && <div className="muted sm">{a.rejection_reason}</div>}</div>
          <div className="adbud"><div className="sm"><b>{cash(a.spent_cents)}</b> of {cash(a.budget_cents)}</div><div className="meter" aria-hidden="true"><b style={{ width: `${Math.max(3, pct)}%` }} /></div>{a.refunded_cents > 0 && <div className="muted sm">{cash(a.refunded_cents)} refunded</div>}</div>
          <div className="sm"><b>{a.impressions.toLocaleString()}</b> views<br /><b>{a.clicks.toLocaleString()}</b> taps</div>
          <div className="adacts"><Link className="btn sm ghost" to={`/ads/${a.id}`}>Results</Link>{a.status === 'active' && <button className="btn sm soft" onClick={() => act(a.id, 'pause')}>Pause</button>}{a.status === 'paused' && <button className="btn sm soft" onClick={() => act(a.id, 'resume')}>Resume</button>}
            {['active', 'paused', 'in_review'].includes(a.status) && <button className="btn sm ghost" onClick={() => act(a.id, 'stop')}>Stop</button>}{a.status === 'pending_payment' && <button className="btn sm ghost" onClick={() => remove(a.id)}>Remove</button>}
            {['ended', 'rejected'].includes(a.status) && <button className="btn sm soft" onClick={() => nav('/ads/new', { state: { copy: a } })}>Duplicate</button>}</div></div>; })}</div>}
    <p className="muted sm" style={{ padding: '0 16px' }}>You pay for views and taps only. Whatever is unspent goes back to your card when an ad ends or you stop it. Every ad is reviewed by our team before it shows, and is always labelled "Sponsored".</p>
  </Wrap>;
}

// ------------------------------------------------------------------------------------------------ create an ad
function AdPay({ r, onClose, onDone }: { r: any; onClose: () => void; onDone: () => void }) {
  const toast = useToast(); const [busy, setBusy] = useState(false);
  return <Modal onClose={onClose} title="Pay for your ad"><div className="col">
    <div className="card pad row"><span>{r.payment.subject.title}</span><span className="sp" /><b>{cash(r.payment.amount_cents)}</b></div>
    {r.provider === 'fake'
      ? <div className="card pad col" style={{ background: '#FFF6E0' }}><b>Test mode</b><div className="sm">No real card is charged.</div><button className="btn teal" disabled={busy} onClick={async () => { setBusy(true); try { await api('/payments/fake/pay', { body: { payment_id: r.payment.id } }); toast('Submitted for review'); onDone(); } catch (e) { toast(errMsg(e), 'err'); } finally { setBusy(false); } }}>Pay with test card</button></div>
      : <Suspense fallback={<State kind="loading" />}><StripeCheckout publishableKey={r.publishable_key} clientSecret={r.client_secret} amount={cash(r.payment.amount_cents)} onPaid={() => { toast('Submitted for review'); onDone(); }} /></Suspense>}
    <div className="muted sm">Your ad goes to our team for a quick review, then starts on your start date. Unspent budget is refunded when the ad ends or you stop it.</div>
  </div></Modal>;
}

export function NewAd() {
  const { me } = useAuth(); const toast = useToast(); const nav = useNavigate(); const qc = useQueryClient(); const loc = useLocation(); const [sp] = useSearchParams();
  const copy = (loc.state as any)?.copy;
  const [kind, setKind] = useState<'trip' | 'service' | 'availability'>(copy?.kind ?? (sp.get('trip') ? 'trip' : sp.get('service') ? 'service' : 'availability'));
  const [journeyId, setJourneyId] = useState(sp.get('trip') ?? copy?.journey_id ?? ''); const [serviceId, setServiceId] = useState(sp.get('service') ?? copy?.service_id ?? '');
  const [headline, setHeadline] = useState(copy?.headline ?? ''); const [body, setBody] = useState(copy?.body ?? ''); const [photo, setPhoto] = useState<Uploaded[]>([]); const [mt, setMt] = useState<'photo' | 'video'>('photo'); const [vid, setVid] = useState<{ id: string; phase: string; info?: any } | null>(null); const [cta, setCta] = useState<'message' | 'view'>(copy?.cta ?? 'message');
  const [city, setCity] = useState(copy?.city ?? me?.city ?? ''); const [radius, setRadius] = useState(copy?.radius_km ?? 40); const [audience, setAudience] = useState<'nearby' | 'requesters'>(copy?.audience ?? 'nearby');
  const [budget, setBudget] = useState(copy ? String(copy.budget_cents / 100) : '25'); const [from, setFrom] = useState(ymd(0)); const [to, setTo] = useState(ymd(2));
  const [busy, setBusy] = useState(false); const [pay, setPay] = useState<any>(null); const [step, setStep] = useState(1);
  const rates = useQuery({ queryKey: ['adrates'], queryFn: () => api('/ads/rates'), staleTime: 300_000 });
  const trips = useQuery({ queryKey: ['mytrips'], queryFn: () => api('/transport/journeys', { query: { mine: 1, limit: 50 } }), enabled: kind === 'trip' });
  const services = useQuery({ queryKey: ['myservices'], queryFn: () => api('/transport/services', { query: { mine: 1, limit: 50 } }), enabled: kind === 'service' });
  const cents = Math.round((parseFloat(budget) || 0) * 100);
  const okCity = city.trim().length >= 2;
  const est = useQuery({ queryKey: ['adest', city, radius, cents], queryFn: () => api('/ads/estimate', { query: { city, radius_km: radius, budget_cents: Math.max(100, cents) } }), enabled: okCity && cents >= 100, retry: false, placeholderData: (p) => p });
  const r = rates.data;
  const tripList: any[] = (trips.data?.items ?? []).filter((j: any) => ['open', 'full'].includes(j.status));
  const svcList: any[] = (services.data?.items ?? []).filter((s: any) => s.status === 'active');
  useEffect(() => { if (kind === 'trip' && !journeyId && tripList[0]) setJourneyId(tripList[0].id); }, [kind, tripList.length]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (kind === 'service' && !serviceId && svcList[0]) setServiceId(svcList[0].id); }, [kind, svcList.length]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (kind === 'trip' && !headline) { const j = tripList.find((x) => x.id === journeyId); if (j) setHeadline(`${j.origin.city} to ${j.destination.city}`.slice(0, 60)); } }, [journeyId, tripList.length]);   // eslint-disable-line react-hooks/exhaustive-deps
  const preview = useMemo(() => ({ id: 'preview', kind, headline: headline || 'Your headline appears here', body, cta, city: city || 'Your city', radius_km: radius, image_url: mt === 'photo' ? photo[0]?.url ?? null : null, video: mt === 'video' && vid?.phase === 'ready' && vid.info?.urls ? { urls: vid.info.urls, duration_s: vid.info.duration_s } : null, to: '#', message_to: '#',
    advertiser: { display_name: me?.display_name ?? 'You', avatar_url: (me as any)?.avatar_url ?? null, verified: (me as any)?.verification_level === 'identity', rating_avg: null, completed: 0 } }), [kind, headline, body, cta, city, radius, photo, mt, vid, me]);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (mt === 'video' && vid && vid.phase !== 'ready') { toast('Wait until your video has finished processing', 'err'); return; }
    setBusy(true);
    try {
      const res = await api('/ads', { body: { kind, journey_id: kind === 'trip' ? journeyId : undefined, service_id: kind === 'service' ? serviceId : undefined, headline: headline.trim(), body: body.trim(), media_id: mt === 'photo' ? photo[0]?.id : undefined, video_id: mt === 'video' && vid?.phase === 'ready' ? vid.id : undefined, cta, city: city.trim(), radius_km: radius, audience, budget_cents: cents, starts_on: from, ends_on: to } });
      qc.invalidateQueries({ queryKey: ['myads'] }); setPay(res);
    } catch (er) { toast(errMsg(er), 'err'); } finally { setBusy(false); }
  }
  const choice = (k: typeof kind, icon: string, t: string, s: string) => <button type="button" role="radio" aria-checked={kind === k} className={`adchoice ${kind === k ? 'on' : ''}`} onClick={() => setKind(k)}><Icon name={icon as any} /><b>{t}</b><span>{s}</span></button>;
  return <main className="main adnew"><div className="dtlback"><button className="row muted" onClick={() => nav(-1)}><Icon name="back" />Back</button></div>
    <div className="adcols"><form onSubmit={submit} className="adform">
      <div className="row"><h1 className="page" style={{ padding: 0, flex: 1 }}>New ad</h1><span className="muted sm">Step {step} of 4</span></div>
      <div className="b1steps" style={{ padding: '0 0 8px' }} aria-hidden="true">{[1, 2, 3, 4].map((i) => <i key={i} className={i <= step ? 'd' : ''} />)}</div>
      {step === 1 && <>
      <h2 className="adstep"><i>1</i>What do you want to promote?</h2>
      <div className="adchoices" role="radiogroup" aria-label="What to promote">{choice('trip', 'route', "A trip I'm making", 'Shows your route, price and space left.')}{choice('service', 'truck', 'My delivery service', 'Your service listing, always available.')}{choice('availability', 'bolt', "I'm free this weekend", 'A quick ad for open time, like "truck free Saturday".')}</div>
      {kind === 'trip' && (trips.isLoading ? <State kind="loading" /> : tripList.length === 0 ? <div className="card pad">You have no upcoming trips. <Link to="/create/journey">Post a trip</Link> first, or promote your availability instead.</div>
        : <div className="field"><label htmlFor="adt">Which trip?</label><select id="adt" className="input" value={journeyId} onChange={(e) => setJourneyId(e.target.value)}>{tripList.map((j: any) => <option key={j.id} value={j.id}>{j.origin.city} to {j.destination.city}, {fmtDate(j.departure_at)}</option>)}</select></div>)}
      {kind === 'service' && (services.isLoading ? <State kind="loading" /> : svcList.length === 0 ? <div className="card pad">You have no active services. <Link to="/create/service">Offer a service</Link> first, or promote your availability instead.</div>
        : <div className="field"><label htmlFor="ads">Which service?</label><select id="ads" className="input" value={serviceId} onChange={(e) => setServiceId(e.target.value)}>{svcList.map((s: any) => <option key={s.id} value={s.id}>{s.title}</option>)}</select></div>)}
      </>}
      {step === 2 && <>
      <h2 className="adstep"><i>2</i>Your ad</h2>
      <div className="field"><label htmlFor="adh">Headline</label><input id="adh" className="input" value={headline} onChange={(e) => setHeadline(e.target.value)} maxLength={60} minLength={3} required placeholder="Pickup truck free this Saturday" /></div>
      <div className="field"><label htmlFor="adb">Text</label><textarea id="adb" className="input" value={body} onChange={(e) => setBody(e.target.value)} maxLength={300} rows={3} placeholder="What you can carry, where, and your price." /></div>
      <div className="row wrap" style={{ alignItems: 'flex-start' }}><div className="field" style={{ flex: 1, minWidth: 200 }}><label>Picture or video (optional)</label>
          <div className="admedia" role="radiogroup" aria-label="Picture or video">{(['photo', 'video'] as const).map((k) => <button type="button" key={k} role="radio" aria-checked={mt === k} className={`chip ${mt === k ? 'on' : ''}`} onClick={() => setMt(k)}>{k === 'photo' ? 'Photo' : 'Video'}</button>)}</div>
          {mt === 'photo' ? <ImageUploader value={photo} onChange={setPhoto} max={1} /> : <><UploadVideo record maxSeconds={30} onChange={setVid} /><div className="muted sm">Up to 30 seconds and 100 MB. Plays muted in the feed.</div></>}</div>
        <div className="field" style={{ flex: 1, minWidth: 160 }}><label htmlFor="adc">Button</label><select id="adc" className="input" value={cta} onChange={(e) => setCta(e.target.value as any)}><option value="message">Message me</option><option value="view">See details</option></select></div></div>
      </>}
      {step === 3 && <>
      <h2 className="adstep"><i>3</i>Who should see it?</h2>
      <div className="row wrap"><div style={{ flex: 1, minWidth: 180 }}><CityInput id="adcity" label="Around" value={city} onChange={setCity} required /></div>
        <div className="field" style={{ flex: 1, minWidth: 180 }}><label htmlFor="adr">Radius: <b>{radius} km</b></label><input id="adr" type="range" min={10} max={100} step={5} value={radius} onChange={(e) => setRadius(Number(e.target.value))} /></div></div>
      <div className="row wrap" role="radiogroup" aria-label="Audience">{([['nearby', 'Everyone nearby'], ['requesters', 'People who posted a request']] as const).map(([k, l]) => <button type="button" key={k} role="radio" aria-checked={audience === k} className={`chip ${audience === k ? 'on' : ''}`} onClick={() => setAudience(k)}>{l}</button>)}</div>
      </>}
      {step === 4 && <>
      <h2 className="adstep"><i>4</i>Budget and dates</h2>
      <div className="row wrap"><div className="field" style={{ flex: 1, minWidth: 150 }}><label htmlFor="adm">Total budget ($)</label><input id="adm" className="input" inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value.replace(/[^\d.]/g, ''))} required /></div>
        <div className="field" style={{ flex: 1, minWidth: 140 }}><label htmlFor="adf">Starts</label><input id="adf" type="date" className="input" min={ymd(0)} value={from} onChange={(e) => { setFrom(e.target.value); if (e.target.value > to) setTo(e.target.value); }} required /></div>
        <div className="field" style={{ flex: 1, minWidth: 140 }}><label htmlFor="adtd">Ends</label><input id="adtd" type="date" className="input" min={from} value={to} onChange={(e) => setTo(e.target.value)} required /></div></div>
      {r && <input aria-label="Budget slider" type="range" min={r.min_budget_cents / 100} max={Math.min(500, r.max_budget_cents / 100)} step={1} value={Math.min(Math.max(cents / 100, r.min_budget_cents / 100), 500)} onChange={(e) => setBudget(e.target.value)} />}
      {r && <div className="card pad sm" style={{ lineHeight: 1.55 }}>You pay only for views and taps: about {cash(r.cpm_cents)} per 1,000 views and {cash(r.cpc_cents)} per tap. Budget from {cash(r.min_budget_cents)} to {cash(r.max_budget_cents)}. Unspent budget is refunded when the ad ends or you stop it.</div>}
      </>}
      <div className="row wrap b7steprow">{step > 1 ? <button type="button" className="btn ghost" onClick={() => setStep(step - 1)}>Back</button> : <Link className="btn ghost" to="/growth?tab=ads">Cancel</Link>}
        {step < 4 ? <button type="button" className="btn mv-btn" disabled={(step === 1 && ((kind === 'trip' && !journeyId) || (kind === 'service' && !serviceId))) || (step === 2 && headline.trim().length < 3) || (step === 3 && !okCity)} onClick={() => setStep(step + 1)}>Continue</button>
          : <button className="btn mv-btn" disabled={busy || !okCity || (r && cents < r.min_budget_cents) || (kind === 'trip' && !journeyId) || (kind === 'service' && !serviceId)}>{busy ? 'One moment…' : 'Submit for review'}</button>}</div>
    </form>
    <aside className="adaside"><div className="adprev"><div className="ey mut">Preview: in the feed</div><AdCard ad={preview} preview /></div>
      <div className="adest" aria-live="polite"><div className="ey">Estimated results</div>{est.data ? <div className="adestg"><div><b>{est.data.people_in_area.toLocaleString()}</b><span>people within {radius} km of {city}</span></div><div><b>{est.data.est_views.toLocaleString()}</b><span>views your budget buys</span></div><div><b>{est.data.est_taps_low} to {est.data.est_taps_high}</b><span>taps, roughly</span></div></div> : <div className="muted sm">Enter a city and a budget to see estimates.</div>}<div className="muted sm">Estimates only. Real results depend on who is on twiqo while your ad runs.</div></div></aside></div>
    {pay && <AdPay r={pay} onClose={() => { setPay(null); nav('/growth?tab=ads'); }} onDone={() => { qc.invalidateQueries({ queryKey: ['myads'] }); setPay(null); nav('/growth?tab=ads'); }} />}
  </main>;
}


// ------------------------------------------------------------------------------------------------ results for one ad
export function AdResults() {
  const { id } = useParams(); const q = useQuery({ queryKey: ['adstats', id], queryFn: () => api(`/ads/${id}/stats`) }); const nav = useNavigate(); const qc = useQueryClient(); const toast = useToast();
  if (q.isLoading) return <main className="main"><State kind="loading" /></main>;
  if (q.isError) return <main className="main"><State kind="empty" title="Ad not found" action={<Link className="btn" to="/growth?tab=ads">Your ads</Link>} /></main>;
  const { ad, daily, slots, tap_rate } = q.data; const [label, tone] = STATUS[ad.status] ?? [ad.status, ''];
  const max = Math.max(1, ...daily.map((d: any) => d.views)); const totalSlot = slots.reduce((n: number, x: any) => n + x.views, 0) || 1;
  const SLOT: Record<string, string> = { feed: 'Feed', move: 'Move', home: 'Home' };
  const act = async (action: 'pause' | 'resume' | 'stop') => { if (action === 'stop' && !confirm('Stop this ad? Whatever is unspent goes back to your card.')) return; try { await api(`/ads/${ad.id}`, { method: 'PATCH', body: { action } }); toast(action === 'stop' ? 'Ad stopped' : action === 'pause' ? 'Ad paused' : 'Ad running again'); qc.invalidateQueries({ queryKey: ['adstats', id] }); qc.invalidateQueries({ queryKey: ['myads'] }); } catch (e) { toast(errMsg(e), 'err'); } };
  return <main className="main adspage b7res">
    <div className="row" style={{ padding: '0 16px' }}><button onClick={() => nav(-1)} aria-label="Back"><Icon name="back" /></button><h1 className="page" style={{ flex: 1, padding: 0 }}>{ad.headline}</h1><span className={`pill ${tone}`}>{label}</span></div>
    <div className="muted sm" style={{ padding: '0 16px' }}>{ad.city}, {ad.radius_km} km · {fmtDate(ad.starts_on)}{ad.ends_on !== ad.starts_on ? ` to ${fmtDate(ad.ends_on)}` : ''}{ad.video ? ' · video ad' : ''}</div>
    <div className="b7kpis"><div className="kpi"><span>Views</span><b>{ad.impressions.toLocaleString()}</b></div><div className="kpi"><span>Taps</span><b>{ad.clicks.toLocaleString()}</b></div><div className="kpi"><span>Tap rate</span><b>{tap_rate === null ? '–' : `${tap_rate}%`}</b></div><div className="kpi"><span>Spent</span><b>{cash(ad.spent_cents)}</b><small className="muted">of {cash(ad.budget_cents)} · {Math.round((ad.spent_cents / ad.budget_cents) * 100)}% used</small></div></div>
    <div className="card pad col" style={{ margin: '0 16px' }}><b>Views per day</b>
      <div className="row" style={{ alignItems: 'flex-end', gap: 4, height: 110 }} role="img" aria-label="Views per day">{daily.map((d: any) => <div key={String(d.day)} title={`${String(d.day).slice(0, 10)}: ${d.views} views, ${d.taps} taps`} style={{ flex: 1, minWidth: 3, background: 'var(--teal, #13B9B0)', borderRadius: 3, height: `${Math.max(4, (d.views / max) * 100)}%` }} />)}</div></div>
    <div className="card pad col" style={{ margin: '12px 16px' }}><b>Where it showed</b>{slots.length === 0 ? <div className="muted sm">No views yet.</div> : slots.map((x: any) => { const pct = Math.round((x.views / totalSlot) * 100); return <div key={x.slot}><div className="row sm"><span style={{ flex: 1 }}>{SLOT[x.slot] ?? x.slot}</span><b>{pct}%</b></div><div className="meter" aria-hidden="true"><b style={{ width: `${Math.max(3, pct)}%` }} /></div></div>; })}</div>
    <div className="row wrap" style={{ padding: '0 16px' }}>{ad.status === 'active' && <button className="btn ghost" onClick={() => act('pause')}>Pause</button>}{ad.status === 'paused' && <button className="btn" onClick={() => act('resume')}>Resume</button>}
      {['active', 'paused', 'in_review'].includes(ad.status) && <button className="btn ghost" onClick={() => act('stop')}>Stop</button>}<button className="btn ghost" onClick={() => nav('/ads/new', { state: { copy: ad } })}>Copy</button></div>
    <p className="muted sm" style={{ padding: '12px 16px' }}>You pay for views and taps only. Whatever is unspent goes back to your card when an ad ends or you stop it.</p>
  </main>;
}

// ------------------------------------------------------------------------------------------------ public ads library
export function AdsLibrary() {
  const [city, setCity] = useState(''); const [text, setText] = useState('');
  const q = useQuery({ queryKey: ['adlib', city, text], queryFn: () => api('/ads/library', { query: { city: city || undefined, q: text || undefined } }) });
  const KIND: Record<string, string> = { trip: 'Trip', service: 'Service', availability: 'Availability' };
  return <main className="main wide b7lib"><div style={{ padding: '0 16px' }}><h1 className="page" style={{ padding: 0 }}>Ads on twiqo</h1>
    <p className="muted">Every ad that is running now, who pays for it and where it shows. No sign-in needed. Ads stay here for {q.data?.retention_days ?? 90} days after they end.</p>
    <div className="row wrap"><input className="input" style={{ flex: 1, minWidth: 200 }} aria-label="Search advertiser or city" placeholder="Search advertiser or city" value={text} onChange={(e) => setText(e.target.value)} />
      {['', 'Calgary', 'Toronto', 'Vancouver'].map((c) => <button key={c || 'all'} className={`chip ${city === c ? 'on' : ''}`} onClick={() => setCity(c)}>{c || 'All'}</button>)}</div></div>
    {q.isLoading ? <State kind="loading" /> : !q.data.items.length ? <State kind="empty" title="No ads to show" /> : <div className="col" style={{ padding: '12px 16px' }}>{q.data.items.map((a: any) => <div key={a.id} className="card pad col" style={{ gap: 4 }}>
      <div className="ey mut">{a.advertiser.display_name}{a.advertiser.verified ? ' · ✓ VERIFIED' : ''}</div><b>{a.headline}</b>{a.body && <div className="muted sm">{a.body}</div>}
      <div className="row wrap" style={{ gap: 6 }}><span className="pill b">{KIND[a.kind]}</span><span className="pill">{a.format === 'video' ? 'Video' : a.format === 'image' ? 'Image' : 'Text'}</span>{!a.running && <span className="pill a">Ended</span>}<span className="muted sm">{a.running ? `Running since ${fmtDate(a.starts_on)}` : `Ended ${fmtDate(a.ends_on)}`} · {a.city} {a.radius_km} km</span></div></div>)}</div>}
    <p className="muted sm" style={{ padding: '0 16px' }}>Only verified drivers and businesses can advertise. Every ad is reviewed before it shows and is always labelled "Sponsored".</p></main>;
}
