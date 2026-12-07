import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { api, ApiError } from '../api';
import { useAuth } from '../auth';
import { Icon, Ticks } from '../components/Icon';
import { CityInput } from '../components/transport';
import { errMsg } from '../components/ui';
import { t, useLocale } from '../i18n';

const INTENTS: [string, string, string, string, string][] = [
  ['buy_sell', 'bag', 'welcome.buy_sell', 'welcome.buy_sell_d', 'var(--amber)'],
  ['move', 'box', 'welcome.move', 'welcome.move_d', 'var(--mv)'],
  ['drive', 'truck', 'welcome.drive', 'welcome.drive_d', '#0E2A52'],
  ['business', 'users', 'welcome.business', 'welcome.business_d', '#7B5AE0'],
];

const FIRST: Record<string, { ic: string; bg: string; title: string; sub: string; cta: string; to: string }[]> = {
  buy_sell: [{ ic: 'bag', bg: 'var(--amber)', title: 'List your first item', sub: 'Takes about 2 minutes', cta: 'Start', to: '/create/listing' }],
  move: [{ ic: 'box', bg: 'var(--mv)', title: 'Send your first item', sub: 'Describe it once, drivers make offers', cta: 'Start', to: '/create/request' }],
  drive: [{ ic: 'truck', bg: '#0E2A52', title: 'Post your first trip', sub: "Share where you're going", cta: 'Start', to: '/create/journey' }, { ic: 'check', bg: '#5B6784', title: 'Verify your identity', sub: 'Needed before paid trips go live', cta: 'Verify', to: '/settings/verification' }],
  business: [{ ic: 'users', bg: '#7B5AE0', title: 'Create your storefront', sub: 'Add your name, logo and first products', cta: 'Start', to: '/business/new' }],
};
const HOW: [string, string][] = [['Post or browse', 'Items for sale, trips with space, or things to move'], ['Agree a price', 'Message, make offers, pick a driver'], ['Meet or deliver', 'Pay by card or direct. Confirm with a PIN']];

/** First run: what brings you here, then where you are and a few things to follow. Every step can be skipped. */
export function Welcome() {
  useLocale(); const { me } = useAuth(); const nav = useNavigate();
  const [step, setStep] = useState(1); const [intents, setIntents] = useState<string[]>([]); const [city, setCity] = useState(me?.city ?? ''); const [err, setErr] = useState<string | null>(null);
  const [joined, setJoined] = useState<Record<string, boolean>>({});
  const save = useMutation({ mutationFn: (b: Record<string, unknown>) => api('/me/onboarding', { method: 'PUT', body: b }) });
  const sug = useQuery({ queryKey: ['onb-sug'], queryFn: () => api('/me/onboarding/suggestions'), enabled: step === 2 });
  const toggle = (k: string) => setIntents((x) => (x.includes(k) ? x.filter((y) => y !== k) : [...x, k]));
  const leave = async (b: Record<string, unknown>) => {
    try { const r = await save.mutateAsync(b); nav(r.next ?? '/', { replace: true }); }
    catch (e) { setErr(errMsg(e)); }
  };
  async function next() {
    setErr(null);
    if (step === 1) { try { await save.mutateAsync({ intents, step: 1 }); setStep(2); } catch (e) { setErr(errMsg(e)); } return; }
    try {
      if (city.trim() && city.trim() !== me?.city) await api('/me/profile', { method: 'PATCH', body: { city: city.trim() } });
    } catch (e) { setErr(e instanceof ApiError ? e.message : errMsg(e)); return; }
    try { await save.mutateAsync({ intents, step: 2 }); setStep(3); } catch (e) { setErr(errMsg(e)); }
  }
  const follow = async (key: string, path: string, body?: unknown) => { try { await api(path, { method: 'POST', body: body ?? {} }); setJoined((j) => ({ ...j, [key]: true })); } catch (e) { setErr(errMsg(e)); } };
  return (
    <main className="welcome">
      <div className="row"><span className="brand"><Ticks /><span className="wm">twiqo</span></span><span className="sp" />
        <button className="skip" onClick={() => leave({ skipped: true })}>{t('welcome.skip')}</button></div>
      <div className="dots" role="progressbar" aria-valuemin={1} aria-valuemax={3} aria-valuenow={step} aria-label={t('welcome.progress')}><i className={step >= 1 ? 'on' : ''} /><i className={step >= 2 ? 'on' : ''} /><i className={step >= 3 ? 'on' : ''} /></div>
      {step === 1 ? <>
        <h1>{t('welcome.title')}</h1><p className="muted">{t('welcome.sub')}</p>
        <div className="w3how">{HOW.map(([a, b], i) => <div key={a}><i>{i + 1}</i><b>{a}</b>{b}</div>)}</div>
        <div className="col" role="group" aria-label={t('welcome.title')} style={{ gap: 10 }}>
          {INTENTS.map(([k, ic, a, b, bg]) => { const on = intents.includes(k); return (
            <button key={k} type="button" className={`opt ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => toggle(k)}>
              <span className="ico" style={{ background: bg }}><Icon name={ic} /></span><span className="tx"><b>{t(a)}</b><small>{t(b)}</small></span>{on && <Icon name="check" />}
            </button>); })}
        </div>
      </> : step === 2 ? <>
        <h1>{t('welcome.where')}</h1><p className="muted">{t('welcome.where_d')}</p>
        <CityInput id="wc" value={city} onChange={setCity} placeholder="Calgary" label={t('welcome.city')} />
        {(sug.data?.circles.length || sug.data?.businesses.length) ? <h2 className="sec" style={{ margin: '22px 0 10px' }}>{t('welcome.follow')}</h2> : null}
        <div className="col" style={{ gap: 8 }}>
          {sug.data?.circles.map((c: any) => <div key={c.slug} className="card pad row"><span className="av" style={{ width: 42, height: 42, background: '#F76B6B' }}>{c.name[0]}</span>
            <div className="sp"><b>{c.name}</b><div className="muted sm">{t('welcome.circle')} · {c.member_count} {c.member_count === 1 ? 'member' : 'members'}</div></div>
            <button className={`btn sm ${joined['c' + c.slug] ? 'ghost' : ''}`} disabled={joined['c' + c.slug]} onClick={() => follow('c' + c.slug, `/circles/${c.slug}/join`)}>{joined['c' + c.slug] ? t('welcome.joined') : t('welcome.join')}</button></div>)}
          {sug.data?.businesses.map((b: any) => <div key={b.id} className="card pad row"><span className="av" style={{ width: 42, height: 42, background: '#7B5AE0' }}>{b.name[0]}</span>
            <div className="sp"><b>{b.name}</b><div className="muted sm">{t('welcome.business_label')}{b.city ? ` · ${b.city}` : ''}</div></div>
            <button className={`btn sm ${joined['b' + b.id] ? 'ghost' : ''}`} disabled={joined['b' + b.id]} onClick={() => follow('b' + b.id, `/follows/business/${b.id}`)}>{joined['b' + b.id] ? t('welcome.following') : t('welcome.follow_btn')}</button></div>)}
        </div>
      </> : <>
        <h1>You're in{me?.display_name ? `, ${me.display_name.split(' ')[0]}` : ''}</h1><p className="muted">Here's the quickest way to get going.</p>
        {intents.length === 0 && <div className="w3lab">Pick a first step</div>}
        {(intents.length ? intents : ['buy_sell', 'move', 'drive']).map((k) => <div key={k}>
          {intents.length > 0 && <div className="w3lab">Because you picked "{({ buy_sell: 'Buy or sell things', move: 'Get something moved', drive: 'Earn on my trips', business: 'Run a business or community' } as Record<string, string>)[k]}"</div>}
          {FIRST[k].map((c) => <div key={c.title} className="w3step"><span className="ico" style={{ background: c.bg }}><Icon name={c.ic} /></span><span className="tx"><b>{c.title}</b><small>{c.sub}</small></span>
            <button type="button" className={`btn sm ${c.cta === 'Verify' ? 'soft' : ''}`} onClick={async () => { try { await save.mutateAsync({ intents, step: 3, completed: true }); nav(c.to, { replace: true }); } catch (e) { setErr(errMsg(e)); } }}>{c.cta}</button></div>)}
        </div>)}
        <div className="w3lab">Or just look around</div>
        <div className="w3step"><span className="tx"><b>Browse Market and Move</b><small>You can set up anything later</small></span><button type="button" className="btn sm soft" onClick={() => leave({ intents, step: 3, completed: true })}>Explore</button></div>
      </>}
      {err && <div className="err" role="alert" style={{ marginTop: 10 }}>{err}</div>}
      <button className="btn block" style={{ marginTop: 18 }} disabled={save.isPending} onClick={step === 3 ? () => leave({ intents, step: 3, completed: true }) : next}>{step === 3 ? 'Go to Home' : t('welcome.continue')}</button>
    </main>
  );
}
