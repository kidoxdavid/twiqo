import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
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

const PICKS: [string, string, string, string][] = [
  ['bolt', 'Same-day', 'A box from across town today', 'one box across town today'],
  ['box', 'Furniture', 'A sofa from … to …', 'A sofa from  to  this week'],
  ['truck', 'Tires & parts', 'Four tires from … to …', 'Four tires from  to  this week'],
  ['route', 'Across Canada', 'Boxes from … to …', 'Boxes from  to  next week'],
];

/** One friendly box: describe the move in a sentence. The next screen shows what we understood so it can be corrected. */
export function HomeComposer(_p: { guest?: boolean }) {
  const nav = useNavigate(); const { me } = useAuth();
  const [text, setText] = useState(() => { try { return sessionStorage.getItem('twiqo.pendingText') ?? ''; } catch { return ''; } });
  useEffect(() => { if (me) try { sessionStorage.removeItem('twiqo.pendingText'); } catch { /* ignore */ } }, [me]);
  const v = useVoice((t) => setText((p) => (p ? `${p} ${t}` : t)));
  const go = (e?: React.FormEvent, value = text) => { e?.preventDefault(); const t = value.trim(); if (!me) { try { sessionStorage.setItem('twiqo.pendingText', t); } catch { /* ignore */ } nav('/login'); return; } nav(t.length >= 3 ? `/new?text=${encodeURIComponent(t)}` : '/create/request'); };
  return (
    <section className="cmp" aria-labelledby="cmph">
      <form className="comp" onSubmit={go}>
        <label id="cmph" htmlFor="cmpt" className="sr-only">Describe what you need moved</label>
        <textarea id="cmpt" value={text} onChange={(e) => setText(e.target.value)} placeholder="Move my sofa from Calgary to Edmonton…" rows={3} maxLength={600}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) go(e as any); }} />
        <div className="crow">
          {v.supported && <button type="button" className={`ibt ${v.on ? 'live' : ''}`} onClick={v.toggle} aria-pressed={v.on} aria-label={v.on ? 'Stop listening' : 'Speak your request'}><Icon name="mic" /></button>}
          <span className="sp" />
          <button className="postbtn">Post<Icon name="back" className="flip" /></button>
        </div>
      </form>
      <div className="qps">
        {PICKS.map(([ic, l, d, seed]) => <button key={l} type="button" className="qp" aria-label={`${l}: ${d}`} onClick={() => { setText(seed); document.getElementById('cmpt')?.focus(); }}><span className="c"><Icon name={ic} /></span><b>{l}</b></button>)}
      </div>
      <div className="cmpnote">Free to post. Drivers send offers with their own price, and you choose. <Link to="/about">How it works</Link></div>
    </section>
  );
}
