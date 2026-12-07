import { CategoryAssist, PriceAssist, PriceHint, useListingAssist } from '../components/tools';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { useAuth } from '../auth';
import { useToast } from '../components/Toast';
import { useTaggables } from './CreateMedia';
import { ImageUploader, errMsg, type Uploaded } from '../components/ui';
import { Icon } from '../components/Icon';
import { ApiError } from '../api';

function useBusinesses() { return useQuery({ queryKey: ['mybiz'], queryFn: () => api('/me/businesses') }); }

export function CreatePost() {
  const nav = useNavigate(); const toast = useToast(); const qc = useQueryClient(); const { me } = useAuth(); const [sp] = useSearchParams();
  const biz = useBusinesses(); const tags = useTaggables(); const [tag, setTag] = useState(''); const [more, setMore] = useState<'photo' | 'item' | null>(null);
  const circles = useQuery({ queryKey: ['mycircles'], queryFn: () => api('/circles', { query: { mine: 1, limit: 50 } }) });
  const joined = (circles.data?.items ?? []).filter((c: any) => c.viewer?.status === 'active');
  const [poll, setPoll] = useState(sp.get('poll') === '1'); const [options, setOptions] = useState(['', '']); const [hours, setHours] = useState(24);
  const [body, setBody] = useState(''); const [media, setMedia] = useState<Uploaded[]>([]); const [vis, setVis] = useState('public'); const [asBiz, setAsBiz] = useState(''); const [circle, setCircle] = useState(sp.get('circle') ?? '');
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const opts = options.map((o) => o.trim()).filter(Boolean);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null);
    try {
      await api('/posts', { body: poll
        ? { kind: 'poll', body: body.trim(), poll: { options: opts, closes_in_hours: hours }, visibility: vis, business_id: asBiz || undefined, group_id: circle || undefined }
        : { kind: media.length ? 'photo' : 'text', body: body.trim() || undefined, media_ids: media.map((m) => m.id), visibility: vis, business_id: asBiz || undefined, group_id: circle || undefined, ...(tag ? { attachment_type: tag.split(':')[0], attachment_id: tag.split(':')[1] } : {}) } });
      qc.invalidateQueries({ queryKey: ['feed'] }); qc.invalidateQueries({ queryKey: ['cposts'] }); toast('Posted!'); nav(circle ? `/c/${joined.find((c: any) => c.id === circle)?.slug ?? ''}` : '/');
    } catch (x) { setErr(errMsg(x)); setBusy(false); }
  }
  return (
    <main className="main"><h1 className="page">{poll ? 'New poll' : 'New post'}</h1>
      <form className="card pad col" style={{ margin: '0 16px' }} onSubmit={submit}>
        <div className="field"><label htmlFor="b">{poll ? 'Your question' : `What's happening${me ? `, ${me.display_name.split(' ')[0]}` : ''}?`}</label><textarea id="b" className="input" maxLength={poll ? 280 : 5000} value={body} onChange={(e) => setBody(e.target.value)} placeholder={poll ? 'Ask your community something…' : 'Share something with your community…'} /></div>
        {poll ? <div className="col" style={{ gap: 8 }}>
          {options.map((o, i) => <div key={i} className="row"><input className="input" aria-label={`Option ${i + 1}`} placeholder={`Option ${i + 1}`} maxLength={80} value={o} onChange={(e) => setOptions(options.map((x, k) => (k === i ? e.target.value : x)))} />{options.length > 2 && <button type="button" className="btn soft sm" aria-label={`Remove option ${i + 1}`} onClick={() => setOptions(options.filter((_, k) => k !== i))}>✕</button>}</div>)}
          {options.length < 6 && <button type="button" className="btn soft sm" style={{ alignSelf: 'flex-start' }} onClick={() => setOptions([...options, ''])}>+ Add option</button>}
          <div className="field"><label htmlFor="ph">Poll closes after</label><select id="ph" className="input" value={hours} onChange={(e) => setHours(+e.target.value)}>{[[1, '1 hour'], [24, '1 day'], [72, '3 days'], [168, '1 week'], [720, '30 days']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div></div>
          : <>
            <div className="field"><label>Add to your post</label><div className="chips" style={{ padding: 0, flexWrap: 'wrap' }} role="group" aria-label="Add to your post"><button type="button" className={`chip ${more === 'photo' || media.length ? 'on' : ''}`} aria-pressed={more === 'photo' || media.length > 0} onClick={() => setMore(more === 'photo' ? null : 'photo')}>Photo</button>{tags.length > 0 && <button type="button" className={`chip ${more === 'item' || tag ? 'on' : ''}`} aria-pressed={more === 'item' || !!tag} onClick={() => setMore(more === 'item' ? null : 'item')}>Item, trip or service</button>}</div></div>
            {(more === 'photo' || media.length > 0) && <div className="field"><label>Photos</label><ImageUploader value={media} onChange={setMedia} max={10} /></div>}
            {(more === 'item' || tag) && <div className="field"><label htmlFor="tg">Attach</label><select id="tg" className="input" value={tag} onChange={(e) => setTag(e.target.value)}><option value="">Nothing</option>{tags.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</select><span className="muted sm">Readers can open it straight from your post. Your address is never shown.</span></div>}
          </>}
        <div className="row wrap">
          {joined.length > 0 && <div className="field" style={{ flex: 1, minWidth: 160 }}><label htmlFor="ci">Post in</label><select id="ci" className="input" value={circle} onChange={(e) => setCircle(e.target.value)}><option value="">My profile</option>{joined.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>}
          {!circle && <div className="field" style={{ flex: 1, minWidth: 160 }}><label htmlFor="v">Who can see this?</label><select id="v" className="input" value={vis} onChange={(e) => setVis(e.target.value)}><option value="public">Everyone</option><option value="followers">Followers</option><option value="private">Only me</option></select></div>}
          {!circle && biz.data?.items.length > 0 && <div className="field" style={{ flex: 1, minWidth: 160 }}><label htmlFor="as">Post as</label><select id="as" className="input" value={asBiz} onChange={(e) => setAsBiz(e.target.value)}><option value="">Me</option>{biz.data.items.map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></div>}
        </div>
        <label className="row sm"><input type="checkbox" checked={poll} onChange={(e) => setPoll(e.target.checked)} /> Make this a poll</label>
        {err && <div className="err" role="alert">{err}</div>}
        <button className="btn" disabled={busy || (poll ? !body.trim() || opts.length < 2 : !body.trim() && !media.length)}>{busy ? 'Posting…' : 'Post'}</button>
      </form>
    </main>
  );
}

const STEPS = ['Photos', 'Details', 'Price', 'Delivery'] as const;
const CONDS: [string, string][] = [['new', 'New'], ['like_new', 'Like new'], ['good', 'Good'], ['fair', 'Fair'], ['for_parts', 'For parts']];

/** Four short steps. Every step checks itself, shows its error under the field in words, and never fails silently. */
export function CreateListing() {
  const nav = useNavigate(); const toast = useToast(); const qc = useQueryClient(); const { me } = useAuth();
  const cats = useQuery({ queryKey: ['cats'], queryFn: () => api('/categories'), staleTime: 300_000 });
  const biz = useBusinesses();
  const [step, setStep] = useState(0); const [more, setMore] = useState(false);
  const [f, setF] = useState({ title: '', description: '', category_id: '', price: '', price_type: 'negotiable', condition: 'good', quantity: '1', city: me?.city ?? '', tags: '', pickup: true, delivery: false, shipping: false, business_id: '' });
  const [media, setMedia] = useState<Uploaded[]>([]); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null); const [fe, setFe] = useState<Record<string, string>>({});
  const set = (k: string, v: unknown) => { setF((p) => ({ ...p, [k]: v })); setFe((e) => { const n = { ...e }; delete n[k]; return n; }); };
  const assist = useListingAssist(f.title);
  const cat = cats.data?.items.flatMap((c: any) => [c, ...c.children]).find((c: any) => c.id === f.category_id);
  const top = () => window.scrollTo({ top: 0, behavior: 'smooth' });
  function check(i: number) {
    const e: Record<string, string> = {};
    if (i === 1) { if (f.title.trim().length < 3) e.title = 'Add a title of at least 3 letters, for example “Grey sofa, 3 seats”.'; if (!f.category_id) e.category_id = 'Please choose a category to continue.'; }
    if (i === 2 && f.price_type !== 'free' && !(Number(f.price) > 0)) e.price = 'Enter the price in dollars, or choose Free.';
    if (i === 3 && !f.pickup && !f.delivery && !f.shipping) e.fulfil = 'Choose at least one way buyers can get it.';
    setFe(e);
    if (Object.keys(e).length) { setTimeout(() => document.querySelector('.b1err')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 30); return false; }
    return true;
  }
  const next = () => { if (check(step)) { setStep(step + 1); top(); } };
  async function publish() {
    for (const i of [1, 2, 3]) if (!check(i)) { setStep(i); return; }
    setBusy(true); setErr(null);
    try {
      const l = await api('/listings', { body: {
        title: f.title.trim(), description: f.description, category_id: f.category_id, price_type: f.price_type, price_cents: f.price_type === 'free' ? 0 : Math.round(Number(f.price) * 100) || 0,
        condition: f.condition, quantity: Math.max(1, parseInt(f.quantity) || 1), city: f.city || undefined, tags: f.tags.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 10),
        fulfillment: { pickup: f.pickup, delivery: f.delivery, shipping: f.shipping }, media_ids: media.map((m) => m.id), business_id: f.business_id || undefined } });
      qc.invalidateQueries({ queryKey: ['listings'] }); qc.invalidateQueries({ queryKey: ['feed'] });
      toast(l.status === 'pending_review' ? 'Submitted — it will go live after a quick review.' : 'Your listing is live!'); nav(`/l/${l.id}`);
    } catch (x) { if (x instanceof ApiError && x.details) setFe(Object.fromEntries(x.details.map((d) => [d.path, d.message]))); setErr(errMsg(x)); setBusy(false); }
  }
  const Err = ({ k }: { k: string }) => (fe[k] ? <span className="err b1err" role="alert">{fe[k]}</span> : null);
  return (
    <main className="main b1sell"><div className="b1selltop"><h1 className="page" style={{ padding: 0 }}>Sell an item</h1><span className="muted sm">Step {step + 1} of 4 · {STEPS[step]}</span></div>
      <div className="b1steps" aria-hidden="true">{STEPS.map((_, i) => <i key={i} className={i <= step ? 'd' : ''} />)}</div>
      <div className="b1sellgrid">
      <form className="card pad col b1sellform" onSubmit={(e) => { e.preventDefault(); step < 3 ? next() : publish(); }} noValidate>
        {step === 0 && <><div className="field"><label>Photos</label><ImageUploader value={media} onChange={setMedia} max={10} /><span className="muted sm">Add up to 10. Listings with clear photos sell faster. Location data in photos is removed.</span></div></>}
        {step === 1 && <>
          <div className="field"><label htmlFor="t">Title</label><input id="t" className="input" value={f.title} maxLength={120} onChange={(e) => set('title', e.target.value)} aria-invalid={!!fe.title} /><Err k="title" /><span className="muted sm">Mention brand, size and colour.</span></div>
          <CategoryAssist data={assist.data} current={f.category_id} onUse={(id) => set('category_id', id)} />
          <div className="field"><label htmlFor="c">Category</label><select id="c" className="input" value={f.category_id} onChange={(e) => set('category_id', e.target.value)} aria-invalid={!!fe.category_id}><option value="">{cats.isLoading ? 'Loading…' : cats.data?.items.length ? 'Choose a category' : 'No categories yet'}</option>{cats.data?.items.map((c: any) => <optgroup key={c.id} label={c.name}><option value={c.id}>All {c.name}</option>{c.children.map((k: any) => <option key={k.id} value={k.id}>{k.name}</option>)}</optgroup>)}</select><Err k="category_id" />
            {cat?.is_restricted && <span className="pill a" style={{ alignSelf: 'flex-start' }}>Listings in this category are reviewed before going live</span>}</div>
          <div className="field"><label>Condition</label><div className="chips" style={{ padding: 0, flexWrap: 'wrap' }} role="group" aria-label="Condition">{CONDS.map(([k, l]) => <button type="button" key={k} className={`chip ${f.condition === k ? 'on' : ''}`} aria-pressed={f.condition === k} onClick={() => set('condition', k)}>{l}</button>)}</div></div>
          <div className="field"><label htmlFor="d">Description <span className="muted">(optional)</span></label><textarea id="d" className="input" value={f.description} maxLength={8000} onChange={(e) => set('description', e.target.value)} /></div>
        </>}
        {step === 2 && <>
          <div className="field"><label>How do you want to price it?</label><div className="chips" style={{ padding: 0, flexWrap: 'wrap' }} role="group" aria-label="Price type">{([['negotiable', 'Open to offers'], ['fixed', 'Fixed price'], ['free', 'Free']] as const).map(([k, l]) => <button type="button" key={k} className={`chip ${f.price_type === k ? 'on' : ''}`} aria-pressed={f.price_type === k} onClick={() => set('price_type', k)}>{l}</button>)}</div></div>
          {f.price_type !== 'free' && <div className="field"><label htmlFor="p">Price (CAD)</label><input id="p" className="input" inputMode="decimal" value={f.price} onChange={(e) => set('price', e.target.value.replace(/[^\d.]/g, ''))} placeholder="450" aria-invalid={!!fe.price} /><Err k="price" /></div>}
          {f.price_type !== 'free' && (assist.data?.price ? <PriceAssist price={assist.data.price} onUse={(c) => set('price', String(Math.round(c) / 100))} /> : <PriceHint path="/listings/price-guidance" query={{ category_id: f.category_id, condition: f.condition }} />)}
          <div className="field" style={{ maxWidth: 140 }}><label htmlFor="q">Quantity</label><input id="q" className="input" inputMode="numeric" value={f.quantity} onChange={(e) => set('quantity', e.target.value.replace(/\D/g, ''))} /></div>
        </>}
        {step === 3 && <>
          <fieldset className="col" style={{ border: 'none', gap: 10, padding: 0 }}><legend style={{ fontWeight: 800, fontSize: 14, marginBottom: 8 }}>How can buyers get it?</legend>
            {([['pickup', 'Pickup', 'Buyer collects from your city. Your address is shared only after you accept.', 'pin'], ['delivery', 'Delivery by a driver', 'Buyers can book a twiqo driver to bring it.', 'truck'], ['shipping', 'Shipping', 'You post it yourself.', 'box']] as const).map(([k, l, d, ic]) => <label key={k} className={`b1opt ${f[k] ? 'on' : ''}`}><input type="checkbox" hidden checked={f[k]} onChange={(e) => set(k, e.target.checked)} /><Icon name={ic} /><span><b>{l}</b><small>{d}</small></span><i aria-hidden="true">{f[k] ? '✓' : ''}</i></label>)}
            <Err k="fulfil" /></fieldset>
          <div className="field"><label htmlFor="ci">City</label><input id="ci" className="input" value={f.city} onChange={(e) => set('city', e.target.value)} placeholder="Where is the item?" /><span className="muted sm">Buyers only see your city, never your address.</span></div>
          <button type="button" className="btn ghost sm" style={{ alignSelf: 'flex-start' }} aria-expanded={more} onClick={() => setMore(!more)}>{more ? 'Hide' : 'More'} options</button>
          {more && <><div className="field"><label htmlFor="tg">Tags (comma separated)</label><input id="tg" className="input" value={f.tags} onChange={(e) => set('tags', e.target.value)} placeholder="sofa, grey, living room" /></div>
            {biz.data?.items.length > 0 && <div className="field"><label htmlFor="bz">Sell as</label><select id="bz" className="input" value={f.business_id} onChange={(e) => set('business_id', e.target.value)}><option value="">Me</option>{biz.data.items.map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></div>}</>}
        </>}
        {err && <div className="err" role="alert">{err}</div>}
        <div className="b1sellnav">{step > 0 && <button type="button" className="btn ghost" onClick={() => { setStep(step - 1); top(); }}>Back</button>}<button className="btn" style={{ flex: 1 }} disabled={busy}>{step < 3 ? (step === 0 && !media.length ? 'Skip photos for now' : `Continue to ${STEPS[step + 1].toLowerCase()}`) : busy ? 'Publishing…' : 'Publish listing'}</button></div>
      </form>
      <aside className="b1preview" aria-label="Preview"><div className="cap">Preview</div><div className="card" style={{ padding: 10 }}><div className="thumbbox">{media[0] ? <img src={(media[0] as any).thumb_url ?? (media[0] as any).url} alt="" /> : <Icon name="bag" />}</div><div className="price">{f.price_type === 'free' ? 'Free' : f.price ? `$${f.price}` : '$—'}</div><div className="small">{f.title || 'Your title'}</div><div className="tiny muted">{f.city || 'Your city'} · {CONDS.find(([k]) => k === f.condition)?.[1]}</div></div>
        <div className="card pad tiny muted" style={{ lineHeight: 1.6 }}><b style={{ color: 'var(--navy)' }}>Tip</b><br />Listings with 3+ photos sell about twice as fast.<br /><br /><b style={{ color: 'var(--navy)' }}>Privacy</b><br />Buyers see your city, never your address.</div></aside>
      </div>
    </main>
  );
}
