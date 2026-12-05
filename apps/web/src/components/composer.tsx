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
