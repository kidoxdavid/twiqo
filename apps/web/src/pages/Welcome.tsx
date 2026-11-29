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
    await leave({ intents, step: 2, completed: true });
  }
  const follow = async (key: string, path: string, body?: unknown) => { try { await api(path, { method: 'POST', body: body ?? {} }); setJoined((j) => ({ ...j, [key]: true })); } catch (e) { setErr(errMsg(e)); } };
  return (
    <main className="welcome">
      <div className="row"><span className="brand"><Ticks /><span className="wm">twiqo</span></span><span className="sp" />
        <button className="skip" onClick={() => leave({ skipped: true })}>{t('welcome.skip')}</button></div>
      <div className="dots" role="progressbar" aria-valuemin={1} aria-valuemax={2} aria-valuenow={step} aria-label={t('welcome.progress')}><i className={step >= 1 ? 'on' : ''} /><i className={step >= 2 ? 'on' : ''} /></div>
      {step === 1 ? <>
        <h1>{t('welcome.title')}</h1><p className="muted">{t('welcome.sub')}</p>
        <div className="col" role="group" aria-label={t('welcome.title')} style={{ gap: 10 }}>
          {INTENTS.map(([k, ic, a, b, bg]) => { const on = intents.includes(k); return (
            <button key={k} type="button" className={`opt ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => toggle(k)}>
              <span className="ico" style={{ background: bg }}><Icon name={ic} /></span><span className="tx"><b>{t(a)}</b><small>{t(b)}</small></span>{on && <Icon name="check" />}
            </button>); })}
        </div>
      </> : <>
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
      </>}
      {err && <div className="err" role="alert" style={{ marginTop: 10 }}>{err}</div>}
      <button className="btn block" style={{ marginTop: 18 }} disabled={save.isPending} onClick={next}>{step === 1 ? t('welcome.continue') : t('welcome.finish')}</button>
    </main>
  );
}
