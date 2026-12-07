import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { useAuth } from '../auth';
import { FeedListing, PostCard } from '../components/cards';
import { State } from '../components/ui';
import { t, useLocale } from '../i18n';
import { JourneyCard, RequestCard, ServiceCard } from '../components/transport';
import { StoryTray } from '../components/stories';
import { AdSlot } from '../components/ads';
import { PeopleToFollow } from '../components/growth';
import { DriverTicket, HomeComposer, SenderLetter } from '../components/composer';
import { CategoryRow } from '../components/shell2';
import { ActiveMoves, NeedsAttention, DriversNearYou, HomeMapCard, HowStrip, NewMemberCard, RequestsNearYou, ShopStrip } from '../components/movehome';
import { useMedia } from '../components/realmap';
import { Icon } from '../components/Icon';
import { ClipStrip, ThisWeek } from '../components/discover';

const CHIPS: [string, string][] = [['for_you', 'For you'], ['items', 'Items'], ['trips', 'Trips'], ['requests', 'Requests'], ['following', 'Following']];
const KIND: Record<string, string[]> = { items: ['listing'], trips: ['journey', 'transport_service'], requests: ['transport_request'] };

export function Home() {
  const { me } = useAuth(); const qc = useQueryClient(); useLocale();
  const [tab, setTab] = useState('for_you');
  const api_tab = tab === 'following' ? 'following' : 'for_you';
  const q = useInfiniteQuery({
    queryKey: ['feed', api_tab, me?.id], initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => api('/feed', { query: { tab: api_tab, cursor: pageParam } }),
    getNextPageParam: (l) => l.next_cursor ?? undefined, enabled: !(tab === 'following' && !me),
  });
  const all = q.data?.pages.flatMap((p) => p.items) ?? [];
  const items = KIND[tab] ? all.filter((it: any) => KIND[tab].includes(it.type)) : all;
  const pages = q.data?.pages.length ?? 0;
  useEffect(() => { if (KIND[tab] && items.length < 6 && q.hasNextPage && !q.isFetchingNextPage && pages < 6) q.fetchNextPage(); }, [tab, items.length, q.hasNextPage, q.isFetchingNextPage, pages]);   // eslint-disable-line react-hooks/exhaustive-deps
  const desk = useMedia('(min-width:900px)');
  const first = me?.display_name?.split(' ')[0];
  const hour = new Date().getHours(); const hi = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  return (
    <main className="main homewide b1home">
      <h1 className="sr-only">twiqo: connect, discover, move</h1>
      <div className="b1greet"><h2>{me ? `${hi}, ${first}` : 'Welcome to twiqo'}</h2><p>{me ? 'What would you like to do today?' : 'Connect. Discover. Move. Buy and sell nearby, and get anything moved by people already going that way.'}</p></div>
      <div className="b1intents">
        <Link to="/create/journey" className="b1int blue"><Icon name="truck" /><b>Earn on a trip</b><small>Driving somewhere? Name your price, carry things on the way and get paid.</small><span className="b1go">Post a trip</span></Link>
        <Link to="/create/request" className="b1int teal"><Icon name="box" /><b>Get something moved</b><small>Post what you need moved and drivers already going that way will offer.</small><span className="b1go">Send an item</span></Link>
        <Link to="/market" className="b1int navy"><Icon name="bag" /><b>Buy or sell nearby</b><small>Furniture, electronics, bikes and more from people near you.</small><span className="b1go">Browse Market</span></Link>
      </div>
      <div className="b1cols">
        <div className="b1main">
          {me ? <ActiveMoves /> : <HowStrip />}
          {me && <StoryTray />}
          <div className="b1feedhead"><h2 className="sec">Near you</h2><div className="chips b1chips" role="tablist" aria-label="Feed">{CHIPS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={`chip ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{l}</button>)}</div></div>
          {!me && <div className="card pad" style={{ marginBottom: 12 }}><b>{t('home.join_title')}</b><div className="muted sm" style={{ margin: '4px 0 10px' }}>{t('home.join_text')}</div><Link to="/login" className="btn sm">{t('home.join_cta')}</Link></div>}
          {tab === 'following' && !me ? <State kind="empty" title="Sign in to see people you follow" action={<Link className="btn" to="/login">Sign in</Link>} />
            : q.isLoading ? <State kind="loading" />
            : q.isError ? <State kind="error" text={(q.error as Error).message} />
            : items.length === 0 && !q.hasNextPage ? <State kind="empty" title={tab === 'following' ? 'Your feed is quiet' : 'Nothing here yet'} text={tab === 'following' ? 'Follow people and businesses to see their posts and listings here.' : tab === 'items' ? 'No items yet. Be the first to sell something nearby.' : tab === 'trips' ? 'No trips posted yet.' : tab === 'requests' ? 'No open requests right now.' : 'Be the first to post something.'} action={<div className="row" style={{ justifyContent: 'center' }}>{tab === 'items' ? <Link className="btn" to="/create/listing">Sell an item</Link> : tab === 'trips' ? <Link className="btn" to="/create/journey">Post a trip</Link> : <><Link className="btn" to="/create/post">Create a post</Link><Link className="btn ghost" to="/explore">Explore</Link></>}</div>} />
            : <><div className="feedcols"><AdSlot slot="feed" />{items.map((it: any) => it.type === 'post' ? <PostCard key={`p${it.id}`} p={it} onRemoved={() => qc.invalidateQueries({ queryKey: ['feed'] })} /> : it.type === 'journey' ? <div key={`j${it.id}`} style={{ margin: '0 0 12px' }}><JourneyCard j={it} /></div> : it.type === 'transport_request' ? <div key={`r${it.id}`}><RequestCard r={it} /></div> : it.type === 'transport_service' ? <div key={`s${it.id}`}><ServiceCard s={it} /></div> : <FeedListing key={`l${it.id}`} l={it} />)}</div>
              {q.hasNextPage && <div style={{ textAlign: 'center', padding: 16 }}><button className="btn ghost" disabled={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>{q.isFetchingNextPage ? 'Loading…' : 'Load more'}</button></div>}</>}
        </div>
        {desk && <aside className="b1side" aria-label="Near you"><NeedsAttention /><RequestsNearYou /><div className="card pad b1clips"><b>Stories &amp; clips</b><span className="muted sm">Short videos from people near you.</span><Link to="/clips" className="btn sm teal">Watch clips</Link></div></aside>}
      </div>
      {!desk && me && <RequestsNearYou />}
    </main>
  );
}

export function PostPage() {
  const { id } = useParams(); const nav = useNavigate();
  const q = useQuery({ queryKey: ['post', id], queryFn: () => api(`/posts/${id}`) });
  return <main className="main"><h1 className="sr-only">Post</h1>{q.isLoading ? <State kind="loading" /> : q.isError ? <State kind="empty" title="This post isn't available" text="It may have been removed or is private." action={<Link className="btn" to="/">Back home</Link>} /> : <PostCard p={q.data} onRemoved={() => nav('/')} />}</main>;
}
