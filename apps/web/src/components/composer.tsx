import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api';
import { useAuth } from '../auth';
import { Icon } from './Icon';

/** Speech input where the browser has it. Nothing is sent anywhere by twiqo until the person presses Post. */
function useVoice(onText: (t: string) => void) {
  const SR = typeof window !== 'undefined' ? ((window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition) : null;
  const [on, setOn] = useState(false); const rec = useRef<any>(null);
  useEffect(() => () => rec.current?.stop?.(), []);
  const toggle = () => {
    if (!SR) return; if (on) { rec.current?.stop(); return; }
    const r = new SR(); r.lang = document.documentElement.lang === 'fr' ? 'fr-CA' : 'en-CA'; r.interimResults = false;
    r.onresult = (e: any) => onText(Array.from(e.results).map((x: any) => x[0].transcript).join(' '));
    r.onend = () => setOn(false); r.onerror = () => setOn(false); rec.current = r; setOn(true); r.start();
  };
  return { supported: !!SR, on, toggle };
}

/** One line: describe the move in a sentence. The next screen shows what we understood so it can be corrected. */
export function HomeComposer({ guest }: { guest?: boolean }) {
  const nav = useNavigate(); const { me } = useAuth();
  const [text, setText] = useState(() => { try { return sessionStorage.getItem('twiqo.pendingText') ?? ''; } catch { return ''; } });
  useEffect(() => { if (me) try { sessionStorage.removeItem('twiqo.pendingText'); } catch { /* ignore */ } }, [me]);
  const v = useVoice((t) => setText((p) => (p ? `${p} ${t}` : t)));
  const go = (e?: React.FormEvent) => {
    e?.preventDefault(); const t = text.trim();
    if (!me) { try { sessionStorage.setItem('twiqo.pendingText', t); } catch { /* ignore */ } nav('/login'); return; }
    nav(t.length >= 3 ? `/new?text=${encodeURIComponent(t)}` : '/create/request');
  };
  return (
    <section className="postcard" aria-labelledby="cmph">
      <div className="pt"><span className="ic"><Icon name="box" /></span><div><b id="cmph">{guest ? 'Send anything across Canada' : 'Need something moved?'}</b><small>Describe it in a sentence. Drivers send offers, you choose.</small></div></div>
      <form className="pf" onSubmit={go}>
        <label htmlFor="cmpt" className="sr-only">Describe what you need moved</label>
        <input id="cmpt" value={text} onChange={(e) => setText(e.target.value)} placeholder="A sofa from Calgary to Edmonton this week" maxLength={600} autoComplete="off" />
        {v.supported && <button type="button" className={`ibt ${v.on ? 'live' : ''}`} onClick={v.toggle} aria-pressed={v.on} aria-label={v.on ? 'Stop listening' : 'Speak your request'}><Icon name="mic" /></button>}
        <button className="postbtn">Post</button>
      </form>
      <div className="pn">Free to post. <Link to="/about">How it works</Link></div>
    </section>
  );
}


/** A city box that suggests places as you type. */
function CityBox({ id, label, value, onChange, placeholder }: { id: string; label: string; value: string; onChange: (v: string) => void; placeholder: string }) {
  const q = useQuery({ queryKey: ['places', value], queryFn: () => api('/places', { query: { q: value } }), enabled: value.trim().length >= 2, staleTime: 300_000 });
  return <div className="tkc"><label htmlFor={id}>{label}</label><input id={id} list={`${id}-dl`} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} autoComplete="off" />
    <datalist id={`${id}-dl`}>{q.data?.items.map((p: any) => <option key={`${p.city}${p.province}`} value={p.city}>{p.city}, {p.province}</option>)}</datalist></div>;
}

/** For drivers: a trip ticket. Cities typed here carry over to the trip form. */
export function DriverTicket() {
  const nav = useNavigate(); const { me } = useAuth();
  const [from, setFrom] = useState(me?.city ?? ''); const [to, setTo] = useState('');
  const go = (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = new URLSearchParams(); if (from.trim()) q.set('from', from.trim()); if (to.trim()) q.set('to', to.trim());
    nav(`/create/journey${q.toString() ? `?${q}` : ''}`);
  };
  return (
    <section className="tkt" aria-labelledby="tkh">
      <span className="tkn l" aria-hidden="true" /><span className="tkn r" aria-hidden="true" />
      <form onSubmit={go}>
        <div className="tkk">TWIQO TRIP · FREE TO POST</div>
        <h2 id="tkh" className="tkq">Where are you headed?</h2>
        <div className="tkcs"><CityBox id="tkf" label="FROM" value={from} onChange={setFrom} placeholder="Your city" /><span className="tkt-ic" aria-hidden="true"><Icon name="truck" /></span><CityBox id="tkt" label="TO" value={to} onChange={setTo} placeholder="Where?" /></div>
        <div className="tkperf" aria-hidden="true" />
        <div className="tkstub"><span>Carry things on your way. <Link to="/about">How it works</Link></span><button className="tkgo">Post a trip</button></div>
      </form>
      <svg className="tkcity" viewBox="0 0 358 56" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
        <g fill="rgba(255,255,255,.14)"><rect x="40" y="18" width="26" height="38" /><rect x="132" y="12" width="22" height="44" /><rect x="214" y="20" width="28" height="36" /><rect x="290" y="14" width="24" height="42" /><path d="M168 56V30l10-8 10 8v26z" /></g>
        <g fill="rgba(255,255,255,.30)"><path d="M4 56V36l11-9 11 9v20z" /><rect x="30" y="22" width="22" height="34" /><rect x="38" y="16" width="6" height="6" /><path d="M58 56V30h10V18h14v12h8v26z" /><rect x="102" y="26" width="20" height="30" /><path d="M98 26h28l-4-6h-20z" /><path d="M130 56V24l10-14 10 14v32z" /><rect x="139" y="2" width="2" height="9" /><rect x="158" y="30" width="26" height="26" /><path d="M158 30l13-9 13 9z" /><rect x="190" y="14" width="24" height="42" /><rect x="198" y="8" width="8" height="6" /><path d="M220 56V34h8l6-10 6 10h8v22z" /><rect x="258" y="20" width="26" height="36" /><rect x="288" y="32" width="30" height="24" /><path d="M286 32h34l-3-5h-28z" /><path d="M322 56V28l9-8 9 8v28z" /><path d="M342 56V34l8-6 8 6v22z" /></g>
        <g fill="rgba(255,255,255,.75)">{[[32,26,3,3,6,8],[62,34,3,2,8,9],[104,30,2,3,8,8],[193,20,3,4,6,8],[260,24,3,4,8,8],[292,38,4,1,7,8]].flatMap(([x,y,c,r,gx,gy]) => Array.from({ length: c * r }, (_, i) => <rect key={`${x}-${i}`} x={x + (i % c) * gx} y={y + Math.floor(i / c) * gy} width="3" height="4" rx=".6" />))}</g>
        <g fill="rgba(11,59,54,.35)"><circle cx="86" cy="50" r="5" /><rect x="85" y="50" width="2" height="6" /><circle cx="246" cy="51" r="4" /><rect x="245" y="51" width="2" height="5" /></g>
      </svg>
    </section>
  );
}
