import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { useAuth } from '../auth';
import { RequestCard } from './transport';
import { useToast } from './Toast';
import { Modal, errMsg, money } from './ui';

/** "Similar moves usually cost $80–$120": shown only when there are enough real completed deals to say so. */
export function PriceHint({ query, path }: { query: Record<string, string | undefined>; path: '/transport/price-guidance' | '/listings/price-guidance' }) {
  const ready = Object.values(query).every((v) => v !== undefined && v !== '');
  const q = useQuery({ queryKey: ['guidance', path, query], queryFn: () => api(path, { query }), enabled: ready, staleTime: 120_000 });
  if (!ready || !q.data) return null;
  if (!q.data.enough_data) return <div className="muted sm">{q.data.message}</div>;
  return <div className="card pad sm" style={{ background: '#E6FAF3' }} role="note">Similar {path === '/transport/price-guidance' ? 'moves' : 'listings'} usually go for <b>{money(q.data.low_cents)}–{money(q.data.high_cents)}</b> (typical {money(q.data.typical_cents)}). <span className="muted">Based on {q.data.samples} recent ones. {q.data.basis}.</span></div>;
}

/** Get an alert when something new matches. Appears next to filters that are actually set. */
export function SaveSearchButton({ kind, params, suggestedName }: { kind: 'listing' | 'journey' | 'request'; params: Record<string, unknown>; suggestedName: string }) {
  const { me } = useAuth(); const toast = useToast(); const qc = useQueryClient(); const [open, setOpen] = useState(false); const [name, setName] = useState(suggestedName); const [busy, setBusy] = useState(false);
  if (!me) return null;
  async function save() { setBusy(true); try { await api('/saved-searches', { body: { kind, name: name.trim(), params } }); toast('Saved. We\'ll alert you when something new matches.'); qc.invalidateQueries({ queryKey: ['saved-searches'] }); setOpen(false); } catch (e) { toast(errMsg(e), 'err'); } finally { setBusy(false); } }
  return <>
    <button type="button" className="btn sm soft" onClick={() => { setName(suggestedName); setOpen(true); }}>🔔 Alert me</button>
    {open && <Modal onClose={() => setOpen(false)} title="Save this search"><div className="col"><div className="field"><label htmlFor="ssn">Name</label><input id="ssn" className="input" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} /></div>
      <div className="muted sm">You'll get a notification (and an email or push if you've turned those on) when a new match is posted. Manage alerts in <Link to="/settings/notifications" style={{ color: 'var(--blue)' }}>Settings</Link>.</div>
      <button className="btn" disabled={busy || !name.trim()} onClick={save}>Save search</button></div></Modal>}
  </>;
}

export function ReturnSuggestions({ journeyId }: { journeyId: string }) {
  const q = useQuery({ queryKey: ['return', journeyId], queryFn: () => api(`/transport/journeys/${journeyId}/return-suggestions`), staleTime: 120_000 });
  if (!q.data) return null;
  return <section className="col"><h2 className="sec">Heading back? Shipments going your way home</h2>
    {q.data.requests.length === 0 ? <div className="muted sm">No open shipments match the return trip yet. <Link to={`/create/journey?from=${encodeURIComponent(q.data.suggested_journey.origin_city)}&to=${encodeURIComponent(q.data.suggested_journey.dest_city)}`} style={{ color: 'var(--blue)' }}>Post your return journey</Link> so people can find you.</div>
      : q.data.requests.map((r: any) => <RequestCard key={r.id} r={r} />)}</section>;
}

// ------------------------------------------------------------------------------------------------ bulk upload (businesses)
const COLS = ['title', 'description', 'price', 'category_slug', 'condition', 'quantity', 'city', 'tags'];
/** Small RFC-4180-ish CSV reader (quotes, commas and newlines inside quotes). */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = []; let cur: string[] = []; let cell = ''; let q = false;
  for (let i = 0; i < text.length; i++) { const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true; else if (c === ',') { cur.push(cell); cell = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; cur.push(cell); cell = ''; if (cur.some((x) => x.trim())) rows.push(cur); cur = []; } else cell += c; }
  cur.push(cell); if (cur.some((x) => x.trim())) rows.push(cur);
  const head = (rows.shift() ?? []).map((h) => h.trim().toLowerCase());
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()]).filter(([, v]) => v !== '')));
}
export function BulkUpload({ businessId }: { businessId: string }) {
  const toast = useToast(); const qc = useQueryClient(); const [open, setOpen] = useState(false); const [rows, setRows] = useState<Record<string, string>[]>([]); const [res, setRes] = useState<any>(null); const [busy, setBusy] = useState(false);
  async function pick(f: File | null) { if (!f) return; const parsed = parseCsv(await f.text()); setRows(parsed); setRes(null); if (parsed.length) try { setRes(await api(`/businesses/${businessId}/listings/bulk`, { body: { rows: parsed, dry_run: true } })); } catch (e) { toast(errMsg(e), 'err'); } }
  async function commit() { setBusy(true); try { const r = await api(`/businesses/${businessId}/listings/bulk`, { body: { rows } }); setRes(r); toast(`${r.created} listing${r.created === 1 ? '' : 's'} created`); qc.invalidateQueries(); } catch (e) { toast(errMsg(e), 'err'); } finally { setBusy(false); } }
  const template = `data:text/csv;charset=utf-8,${encodeURIComponent(`${COLS.join(',')}\nOak dining table,Solid oak seats six,450,furniture,good,1,Calgary,"oak;table"\n`)}`;
  return <>
    <button className="btn soft" onClick={() => setOpen(true)}>Bulk upload (CSV)</button>
    {open && <Modal onClose={() => setOpen(false)} title="Bulk upload listings"><div className="col">
      <div className="sm">Upload a CSV with these columns: <code>{COLS.join(', ')}</code>. Up to 200 rows at a time. Prices are in dollars; separate tags with ;. <a href={template} download="twiqo-listings-template.csv" style={{ color: 'var(--blue)' }}>Download a template</a></div>
      <input type="file" accept=".csv,text/csv" aria-label="CSV file" onChange={(e) => pick(e.target.files?.[0] ?? null)} />
      {res && <><div className="card pad sm"><b>{res.dry_run ? 'Preview' : 'Done'}:</b> {res.dry_run ? `${res.valid} ready, ${res.invalid} with problems` : `${res.created} created, ${res.invalid} skipped`}</div>
        <div style={{ maxHeight: 220, overflow: 'auto' }}>{res.results.map((r: any) => <div key={r.row} className="row sm" style={{ borderTop: '1px solid var(--line)', padding: '6px 0' }}><span style={{ width: 40 }}>#{r.row}</span><span style={{ flex: 1 }}>{r.title ?? '(no title)'}{r.errors.length > 0 && <div className="err">{r.errors.join('; ')}</div>}</span><span className={`pill ${r.ok ? (r.status === 'pending_review' ? 'a' : 't') : 'r'}`}>{r.ok ? (r.status === 'pending_review' ? 'needs review' : 'ok') : 'error'}</span></div>)}</div>
        {res.dry_run && res.valid > 0 && <button className="btn" disabled={busy} onClick={commit}>Create {res.valid} listing{res.valid === 1 ? '' : 's'}</button>}</>}
    </div></Modal>}
  </>;
}


/** Suggestions for the sell form, from similar listings on twiqo. Advice only: the seller decides, and every hint says how many listings it came from. */
export function useListingAssist(title: string) {
  const [key, setKey] = useState('');
  useEffect(() => { const t = title.trim(); if (t.length < 4) { setKey(''); return; } const id = window.setTimeout(() => setKey(t), 700); return () => window.clearTimeout(id); }, [title]);
  return useQuery({ queryKey: ['listing-assist', key], queryFn: () => api('/assist/listing', { body: { title: key } }), enabled: !!key, retry: false, staleTime: 120_000 });
}
export function CategoryAssist({ data, current, onUse }: { data: any; current: string; onUse: (id: string) => void }) {
  const picks = (data?.categories ?? []).filter((c: any) => c.id !== current).slice(0, 2);
  if (!picks.length) return null;
  return <div className="sug" role="status">{picks.map((c: any) => <div key={c.id} className="row" style={{ gap: 10 }}><div className="sp"><b>Category: {c.name}</b><small>{c.reason}</small></div><button type="button" className="btn mv-ghost sm" onClick={() => onUse(c.id)}>Use</button></div>)}</div>;
}
export function PriceAssist({ price, onUse }: { price: { low_cents: number; median_cents: number; high_cents: number; explanation: string }; onUse: (cents: number) => void }) {
  return <div className="sug" role="status"><div className="row" style={{ gap: 10 }}><div className="sp"><b>Similar items listed for {money(price.low_cents)} – {money(price.high_cents)}</b><small>{price.explanation}</small></div>
    <button type="button" className="btn mv-ghost sm" onClick={() => onUse(price.median_cents)}>Use {money(price.median_cents)}</button></div></div>;
}


/** One tap to hear about a route: drivers who post it, requests that need it, or both. Turning an alert back on never makes a duplicate. */
export function RouteAlert({ from, to, tab }: { from: string; to: string; tab: 'journeys' | 'requests' }) {
  const { me } = useAuth(); const toast = useToast(); const qc = useQueryClient(); const [open, setOpen] = useState(false); const [busy, setBusy] = useState(false);
  const q = useQuery({ queryKey: ['saved-searches'], queryFn: () => api('/saved-searches'), enabled: !!me });
  const same = (x: any, kind: string) => x.kind === kind && String(x.params?.from ?? '').toLowerCase() === from.toLowerCase() && String(x.params?.to ?? '').toLowerCase() === to.toLowerCase();
  const items: any[] = q.data?.items ?? [];
  const cur = { journey: items.find((x) => same(x, 'journey') && x.active), request: items.find((x) => same(x, 'request') && x.active) };
  const [want, setWant] = useState({ journey: false, request: false });
  if (!me) return null;
  const on = !!cur.journey || !!cur.request;
  const openIt = () => { setWant({ journey: !!cur.journey || (!cur.request && tab === 'journeys'), request: !!cur.request || (!cur.journey && tab === 'requests') }); setOpen(true); };
  async function save() {
    setBusy(true);
    try {
      for (const kind of ['journey', 'request'] as const) {
        const have = items.find((x) => same(x, kind) && x.active);
        if (want[kind] && !have) await api('/saved-searches', { body: { kind, name: `${from} → ${to}: ${kind === 'journey' ? 'drivers' : 'requests'}`, params: { from, to } } });
        if (!want[kind] && have) await api(`/saved-searches/${have.id}`, { method: 'PATCH', body: { active: false } });
      }
      qc.invalidateQueries({ queryKey: ['saved-searches'] }); toast(want.journey || want.request ? "Saved. We'll tell you when something new matches this route." : 'Route alerts turned off'); setOpen(false);
    } catch (e) { toast(errMsg(e), 'err'); } finally { setBusy(false); }
  }
  return <>
    <button type="button" className="btn sm soft" onClick={openIt} aria-haspopup="dialog">{on ? '🔔 Alerts on' : '🔔 Alert me'}</button>
    {open && <Modal onClose={() => setOpen(false)} title={`Alerts for ${from} → ${to}`}><div className="col">
      <label className="alertopt"><input type="checkbox" checked={want.journey} onChange={(e) => setWant({ ...want, journey: e.target.checked })} /><span><b>A driver posts this route</b><small>For when you need something moved</small></span></label>
      <label className="alertopt"><input type="checkbox" checked={want.request} onChange={(e) => setWant({ ...want, request: e.target.checked })} /><span><b>Someone needs this route moved</b><small>For when you are driving it</small></span></label>
      <div className="muted sm">Matches within 60 km of both ends. We tell you once per new match, never more than a few a day. Change this any time in <Link to="/settings/notifications" style={{ color: 'var(--blue)' }}>Settings</Link>.</div>
      <button className="btn" disabled={busy} onClick={save}>Save</button></div></Modal>}
  </>;
}
