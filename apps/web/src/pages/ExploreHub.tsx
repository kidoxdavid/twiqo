import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api';
import { useAuth } from '../auth';
import { Icon } from '../components/Icon';
import { useToast } from '../components/Toast';
import { useRequireAuth } from '../components/cards';
import { useState } from 'react';
import { Avatar, State, Verified, errMsg } from '../components/ui';

const GRAD = ['linear-gradient(160deg,#246BFD,#14213D)', 'linear-gradient(160deg,#13B9B0,#14213D)', 'linear-gradient(160deg,#F5A623,#14213D)', 'linear-gradient(160deg,#8C5CFF,#14213D)', 'linear-gradient(160deg,#FF6B6B,#14213D)', 'linear-gradient(160deg,#246BFD,#13B9B0)', 'linear-gradient(160deg,#13B9B0,#246BFD)'];

/** One home for the social side: clips, communities (circles) and local businesses. */
export function ExploreHub() {
  const { me } = useAuth(); const guard = useRequireAuth(); const toast = useToast(); const [joined, setJoined] = useState<Record<string, boolean>>({});
  const clips = useQuery({ queryKey: ['x-clips'], queryFn: () => api('/clips', { query: { limit: 7 } }), staleTime: 60_000 });
  const circles = useQuery({ queryKey: ['x-circles'], queryFn: () => api('/circles', { query: { limit: 5 } }), staleTime: 60_000 });
  const biz = useQuery({ queryKey: ['x-biz'], queryFn: () => api('/businesses', { query: { limit: 5 } }), staleTime: 60_000 });
  const join = (slug: string) => guard(async () => { try { await api(`/circles/${slug}/join`, { method: 'POST', body: {} }); setJoined((j) => ({ ...j, [slug]: true })); } catch (e) { toast(errMsg(e), 'err'); } });
  const follow = (id: string) => guard(async () => { try { await api(`/follows/business/${id}`, { method: 'POST' }); setJoined((j) => ({ ...j, [id]: true })); } catch (e) { toast(errMsg(e), 'err'); } });
  const ci: any[] = circles.data?.items ?? []; const bi: any[] = biz.data?.items ?? []; const cl: any[] = clips.data?.items ?? [];
  return (
    <main className="main wide b1explore">
      <div className="b1greet"><h1 className="page" style={{ padding: 0 }}>Explore</h1><p>Videos, communities and local businesses near you</p></div>
      <section>
        <div className="sec b1sech"><h2>Clips</h2><Link to="/clips" className="more">Watch all</Link></div>
        {clips.isLoading ? <State kind="loading" /> : cl.length === 0 ? <div className="card pad muted">No clips yet. <Link to="/create/clip" className="link">Post the first one</Link></div>
          : <div className="b1clipsrow">{cl.map((p: any, i: number) => <Link key={p.id} to="/clips" className="b1clip" style={{ background: p.video?.poster ? `linear-gradient(0deg,rgba(20,33,61,.7),transparent 55%),url(${p.video.poster}) center/cover` : GRAD[i % GRAD.length] }}><Icon name="film" /><span>{(p.body || p.author?.display_name || 'Clip').slice(0, 40)}</span></Link>)}</div>}
      </section>
      <div className="b1two">
        <section>
          <div className="sec b1sech"><h2>Communities near you</h2><Link to="/circles" className="more">See all</Link></div>
          {circles.isLoading ? <State kind="loading" /> : ci.length === 0 ? <div className="card pad muted">No communities yet. <Link to="/create/circle" className="link">Start one</Link></div>
            : <div className="col" style={{ gap: 10 }}>{ci.map((c: any) => <div key={c.id} className="card b1row"><Link to={`/c/${c.slug}`} className="row" style={{ flex: 1, minWidth: 0 }}><Avatar user={{ display_name: c.name, avatar_url: c.cover_url ?? c.avatar_url }} size={48} /><div style={{ minWidth: 0 }}><b>{c.name}</b><div className="muted sm">{c.member_count} members{c.category ? ` · ${c.category}` : ''}</div></div></Link>
              {c.viewer?.member || joined[c.slug] ? <span className="btn sm ghost" aria-disabled>Joined ✓</span> : <button className="btn sm" onClick={() => join(c.slug)}>Join</button>}</div>)}</div>}
        </section>
        <section>
          <div className="sec b1sech"><h2>Local businesses</h2><Link to="/for-business" className="more">For business</Link></div>
          {biz.isLoading ? <State kind="loading" /> : bi.length === 0 ? <div className="card pad muted">No businesses yet. <Link to="/business/new" className="link">Add yours</Link></div>
            : <div className="col" style={{ gap: 10 }}>{bi.map((b: any) => <div key={b.id} className="card b1row"><Link to={`/b/${b.slug}`} className="row" style={{ flex: 1, minWidth: 0 }}><Avatar user={{ display_name: b.name, avatar_url: b.logo_url }} size={48} /><div style={{ minWidth: 0 }}><b>{b.name}</b> {b.verified && <Verified />}<div className="muted sm">{[b.category, b.city, `${b.listing_count} items`].filter(Boolean).join(' · ')}</div></div></Link>
              {me ? (joined[b.id] ? <span className="btn sm ghost" aria-disabled>Following ✓</span> : <button className="btn sm ghost" onClick={() => follow(b.id)}>Follow</button>) : <Link className="btn sm ghost" to="/login">Follow</Link>}</div>)}</div>}
        </section>
      </div>
      <section className="card pad b1more"><b>Looking for something that needs moving?</b><span className="muted sm">Drivers' open requests now live under Move.</span><Link to="/move?tab=matches" className="btn sm soft">Requests for my trips</Link></section>
    </main>
  );
}
