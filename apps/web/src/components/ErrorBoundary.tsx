import { Component, type ReactNode } from 'react';

const STALE = /dynamically imported module|Loading chunk|Importing a module script failed|Failed to fetch dynamically|error loading dynamically/i;
const FLAG = 'twiqo.reloaded';
/** After a new version is published, a page that is still open can ask for a file that no longer exists. One quiet reload fixes it. */
export function reloadOnceForNewVersion(message: string): boolean {
  if (!STALE.test(message)) return false;
  try { if (sessionStorage.getItem(FLAG)) return false; sessionStorage.setItem(FLAG, '1'); } catch { /* storage blocked: still reload once below */ }
  window.location.reload(); return true;
}

/** Catches a crash on one screen so the app never turns into a blank white page. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { err: Error | null }> {
  state = { err: null as Error | null };
  static getDerivedStateFromError(err: Error) { return { err }; }
  componentDidCatch(err: Error) { console.error('screen crashed', err); reloadOnceForNewVersion(String(err?.message ?? '')); }
  render() {
    const e = this.state.err; if (!e) return this.props.children;
    return <main className="main"><div className="state" role="alert" style={{ paddingTop: 80, gap: 12 }}>
      <b style={{ fontSize: 18 }}>This page didn't load</b>
      <div className="muted">Reload to get the latest version. If it keeps happening, tell us what you tapped and send a screenshot of this screen.</div>
      <button className="btn" onClick={() => { try { sessionStorage.removeItem(FLAG); } catch { /* ignore */ } window.location.reload(); }}>Reload</button>
      <a className="btn ghost" href="/">Go to Home</a>
      <code className="muted sm" style={{ wordBreak: 'break-word', maxWidth: 320 }}>{String(e.message ?? e).slice(0, 160)}</code>
    </div></main>;
  }
}
