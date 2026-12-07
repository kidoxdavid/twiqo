import { Suspense, lazy, useEffect, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, getAccessToken } from './api';
import { t, useLocale } from './i18n';
import { useAuth } from './auth';
import { Icon, Ticks } from './components/Icon';
import { Modal, State, Avatar } from './components/ui';
import { Drawer, ModeProvider, useMode } from './components/drawer';
import { GlobalSearch } from './components/shell2';
import { AuthPage } from './pages/Auth';
import { Home, PostPage } from './pages/Home';
import { SearchAll } from './pages/SearchAll';
import { ExploreHub } from './pages/ExploreHub';
import { Welcome } from './pages/Welcome';
import { Market, ListingDetail } from './pages/Market';
import { CreateListing, CreatePost } from './pages/Create';
import { Profile, EditProfile, Saved } from './pages/Profile';
import { Inbox, Thread, ThreadRoute, NewThread } from './pages/Chat';
import { Notifications } from './pages/Notifications';
import { Move, JourneyPage, RequestPage, ServicePage } from './pages/Move';
import { CreateRequest, CreateJourney, CreateService, EditRequest } from './pages/CreateTransport';
import { Offers, Bookings, BookingPage, OrderPage } from './pages/Deals';
import { CreateClip, CreateStory } from './pages/CreateMedia';

const Admin = lazy(() => import('./pages/Admin').then((m) => ({ default: m.Admin })));
const Clips = lazy(() => import('./pages/Clips').then((m) => ({ default: m.Clips })));
const Circles = lazy(() => import('./pages/Circles').then((m) => ({ default: m.Circles })));
const CreateCircle = lazy(() => import('./pages/Circles').then((m) => ({ default: m.CreateCircle })));
const CirclePage = lazy(() => import('./pages/Circles').then((m) => ({ default: m.CirclePage })));
const PaymentsSettings = lazy(() => import('./pages/Payments').then((m) => ({ default: m.PaymentsSettings })));
const DisputePage = lazy(() => import('./pages/Payments').then((m) => ({ default: m.DisputePage })));
const BusinessPage = lazy(() => import('./pages/Business').then((m) => ({ default: m.BusinessPage })));
const BusinessHub = lazy(() => import('./pages/Business').then((m) => ({ default: m.BusinessHub })));
const CreateBusiness = lazy(() => import('./pages/Business').then((m) => ({ default: m.CreateBusiness })));
const InvitePage = lazy(() => import('./pages/Growth').then((m) => ({ default: m.InvitePage })));
const ProPage = lazy(() => import('./pages/Growth').then((m) => ({ default: m.ProPage })));
const SecurityPage = lazy(() => import('./pages/Account').then((m) => ({ default: m.SecurityPage })));
const VerifyEmailPage = lazy(() => import('./pages/Account').then((m) => ({ default: m.VerifyEmailPage })));
const ResetPasswordPage = lazy(() => import('./pages/Account').then((m) => ({ default: m.ResetPasswordPage })));
const SettingsHub = lazy(() => import('./pages/Settings').then((m) => ({ default: m.SettingsHub })));
const NotificationSettings = lazy(() => import('./pages/Settings').then((m) => ({ default: m.NotificationSettings })));
const VerificationPage = lazy(() => import('./pages/Settings').then((m) => ({ default: m.VerificationPage })));
const SafetySettings = lazy(() => import('./pages/Settings').then((m) => ({ default: m.SafetySettings })));
const TripPage = lazy(() => import('./pages/Trip').then((m) => ({ default: m.TripPage })));
import { NewRequest } from './pages/NewRequest';
import { DriversPage, About, ForBusiness, GoLive } from './pages/Explore';
const AdsLibrary = lazy(() => import('./pages/Ads').then((m) => ({ default: m.AdsLibrary })));
const AdResults = lazy(() => import('./pages/Ads').then((m) => ({ default: m.AdResults })));
const NewAd = lazy(() => import('./pages/Ads').then((m) => ({ default: m.NewAd })));
const HelpPage = lazy(() => import('./pages/Help').then((m) => ({ default: m.HelpPage })));
const LegalPage = lazy(() => import('./pages/Legal').then((m) => ({ default: m.LegalPage })));
const TripPlanPage = lazy(() => import('./pages/TripPlan').then((m) => ({ default: m.TripPlanPage })));
const GrowthPage = lazy(() => import('./pages/Growth').then((m) => ({ default: m.GrowthPage })));

function CreateSheet({ onClose }: { onClose: () => void }) {
  useLocale();
  const small: [string, string, string, string][] = [
    ['/create/post', t('create.post'), 'img', 'var(--blue)'], ['/create/clip', t('create.clip'), 'film', '#8E6CF5'], ['/create/story', t('create.story'), 'camera', '#5B6784'], ['/create/circle', t('create.circle'), 'users', '#D94A4A'],
    ['/create/post?poll=1', t('create.poll'), 'chat', '#2A8F55'], ['/business/new', t('create.business'), 'users', '#7B5AE0'],
  ];
  return (
    <Modal onClose={onClose} title={t('create.title')}>
      <div className="cs">
        <h3 className="gl">{t('create.group.move')}</h3>
        <Link to="/create/journey" onClick={onClose} className="big mvbg"><span className="ic"><Icon name="route" /></span><span className="tx"><b>{t('create.journey')}</b><small>Going somewhere? Carry things on the way and set your price.</small></span><Icon name="chev" /></Link>
        <div className="two"><Link to="/create/request" onClick={onClose} className="big navybg"><span className="ic"><Icon name="box" /></span><b>{t('create.send')}</b></Link><Link to="/create/service" onClick={onClose} className="big navybg"><span className="ic"><Icon name="truck" /></span><b>{t('create.service')}</b></Link></div>
        <h3 className="gl">{t('create.group.sell')}</h3>
        <Link to="/create/listing" onClick={onClose} className="sellrow"><span className="ic" style={{ background: 'var(--amber)' }}><Icon name="bag" /></span><span className="tx"><b>{t('create.sell')}</b><small>{t('create.sell.d')}</small></span><Icon name="chev" /></Link>
        <h3 className="gl">{t('create.group.share')}</h3>
        <div className="share">{small.map(([to, label, ic, bg]) => <Link key={to} to={to} onClick={onClose}><span style={{ background: bg }}><Icon name={ic} /></span>{label}</Link>)}</div>
      </div>
    </Modal>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  const { me } = useAuth(); const { locale, setLocale } = useLocale();
  useEffect(() => {   // a device's own choice wins; a brand-new device adopts the saved account language
    if (!me) return; let stored: string | null = null; try { stored = localStorage.getItem('twiqo.locale'); } catch { /* storage unavailable */ }
    if (!stored && me.locale && me.locale !== locale) setLocale(me.locale); else if (stored && me.locale !== locale) setLocale(locale, true);
  }, [me?.id]);   // eslint-disable-line react-hooks/exhaustive-deps
 const nav = useNavigate(); const qc = useQueryClient();
  const [create, setCreate] = useState(false); const [menu, setMenu] = useState(false); const [q, setQ] = useState(''); const { mode } = useMode();
  useEffect(() => { const el = document.querySelector('.top') as HTMLElement | null; if (!el) return; const set = () => document.documentElement.style.setProperty('--hdr', `${el.offsetHeight}px`); set(); const ro = new ResizeObserver(set); ro.observe(el); return () => ro.disconnect(); }, []);
  const unread = useQuery({ queryKey: ['unread'], queryFn: () => api('/me/unread'), enabled: !!me, refetchInterval: 30_000 });
  useEffect(() => {
    if (!me) return;
    const t = getAccessToken(); if (!t) return;
    const es = new EventSource(`/api/events?token=${encodeURIComponent(t)}`);
    const bump = () => { qc.invalidateQueries({ queryKey: ['unread'] }); qc.invalidateQueries({ queryKey: ['convs'] }); qc.invalidateQueries({ queryKey: ['thread'] }); };
    es.addEventListener('message', bump); es.addEventListener('read', bump);
    return () => es.close();
  }, [me, qc]);
  return (
    <div className="app">
      <header className="top"><div className="in">
        <Link to="/" className="brand" aria-label="twiqo home"><Ticks /><span className="wm">twiqo</span>{me && mode === 'driving' && <span className="drvchip">DRIVER</span>}</Link>
        <nav className="dnav2 dskonly" aria-label="Main">
          <NavLink to="/" end><Icon name="home" />{t('nav.home')}</NavLink>
          <NavLink to="/move"><Icon name="truck" />{t('nav.move')}</NavLink>
          <NavLink to="/market"><Icon name="bag" />{t('nav.market')}</NavLink>
          <NavLink to="/explore"><Icon name="compass" />Explore</NavLink>
        </nav>
        <GlobalSearch />
        <div className="hr">
          <button type="button" className="hl dskonly plusbtn" onClick={() => (me ? setCreate(true) : nav('/login'))}><Icon name="plus" />Create</button>
          <Link to="/search" className="iconbtn mobonly" aria-label="Search"><Icon name="search" /></Link>
          {me && <><Link to="/messages" className="iconbtn dskonly" aria-label="Messages"><Icon name="chat" />{unread.data?.messages > 0 && <span className="badge">{unread.data.messages}</span>}</Link>
            <Link to="/notifications" className="iconbtn" aria-label="Notifications"><Icon name="bell" />{unread.data?.notifications > 0 && <span className="badge">{unread.data.notifications}</span>}</Link></>}
          {!me && <Link to="/login" className="hl dskonly">{t('nav.signin')}</Link>}
          <button type="button" className="iconbtn menubtn" aria-label="Menu" aria-haspopup="dialog" onClick={() => setMenu(true)}>{me ? <Avatar user={me} size={34} /> : <Icon name="menu" />}</button>
        </div>
      </div></header>
      <nav className="navwrap" aria-label="Main">
        <div className="nav">
          <NavLink to="/" end className={({ isActive }) => (isActive ? 'active' : '')}><Icon name="home" />{t('nav.home')}</NavLink>
          <NavLink to="/move" className={({ isActive }) => (isActive ? 'active' : '')}><Icon name="truck" />{t('nav.move')}</NavLink>
          <a className="plus" href="#create" aria-label={t('nav.create')} onClick={(e) => { e.preventDefault(); me ? setCreate(true) : nav('/login'); }}><span><Icon name="plus" /></span><span className="lbl sr-only">{t('nav.create')}</span></a>
          <NavLink to="/market" className={({ isActive }) => (isActive ? 'active' : '')}><Icon name="bag" />{t('nav.market')}</NavLink>
          <NavLink to={me ? '/messages' : '/login'} className={({ isActive }) => `inb ${isActive ? 'active' : ''}`}><Icon name="chat" />Inbox{unread.data?.messages > 0 && <b className="nbadge">{unread.data.messages}</b>}</NavLink>
        </div>
      </nav>
      {children}
      <footer className="row wrap sm muted" style={{ justifyContent: 'center', gap: 14, padding: '18px 16px 90px' }}><Link to="/legal/terms">Terms</Link><Link to="/legal/privacy">Privacy</Link><Link to="/legal/guidelines">Guidelines</Link><Link to="/legal/refunds">Refunds</Link><Link to="/legal/prohibited">Prohibited items</Link></footer>
      {create && <CreateSheet onClose={() => setCreate(false)} />}
      {menu && <Drawer onClose={() => setMenu(false)} />}
    </div>
  );
}

function Private({ children }: { children: React.ReactNode }) {
  const { me, loading } = useAuth();
  if (loading) return <State kind="loading" />;
  return me ? <>{children}</> : <Navigate to="/login" replace />;
}

export function App() {
  const { loading } = useAuth(); const here = useLocation();
  if (loading) return <div className="state" style={{ paddingTop: 120 }}><Ticks w={64} /></div>;
  return (
    <ErrorBoundary key={here.pathname}><Suspense fallback={<div className="state" style={{ paddingTop: 120 }}><Ticks w={64} /></div>}>
    <Routes>
      <Route path="/login" element={<AuthPage />} />
      <Route path="/welcome" element={<Private><Welcome /></Private>} />
      <Route path="/trip/:token" element={<TripPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/clips" element={<Clips />} />
      <Route path="*" element={
        <ModeProvider><Shell>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/post/:id" element={<PostPage />} />
            <Route path="/market" element={<Market />} />
            <Route path="/l/:id" element={<ListingDetail />} />
            <Route path="/create/post" element={<Private><CreatePost /></Private>} />
            <Route path="/create/listing" element={<Private><CreateListing /></Private>} />
            <Route path="/circles" element={<Circles />} />
            <Route path="/c/:slug" element={<CirclePage />} />
            <Route path="/create/circle" element={<Private><CreateCircle /></Private>} />
            <Route path="/create/clip" element={<Private><CreateClip /></Private>} />
            <Route path="/create/story" element={<Private><CreateStory /></Private>} />
            <Route path="/move" element={<Move />} />
            <Route path="/browse" element={<Navigate to="/move?tab=matches" replace />} />
            <Route path="/drivers" element={<DriversPage />} />
            <Route path="/about" element={<About />} />
            <Route path="/for-business" element={<ForBusiness />} />
            <Route path="/driver/go-live" element={<Private><GoLive /></Private>} />
            <Route path="/new" element={<Private><NewRequest /></Private>} />
            <Route path="/j/:id" element={<JourneyPage />} />
            <Route path="/r/:id" element={<RequestPage />} />
            <Route path="/r/:id/edit" element={<Private><EditRequest /></Private>} />
            <Route path="/s/:id" element={<ServicePage />} />
            <Route path="/create/request" element={<Private><CreateRequest /></Private>} />
            <Route path="/create/journey" element={<Private><CreateJourney /></Private>} />
            <Route path="/create/service" element={<Private><CreateService /></Private>} />
            <Route path="/offers" element={<Private><Offers /></Private>} />
            <Route path="/bookings" element={<Private><Bookings /></Private>} />
            <Route path="/bookings/:id" element={<Private><BookingPage /></Private>} />
            <Route path="/orders/:id" element={<Private><OrderPage /></Private>} />
            <Route path="/u/:username" element={<Profile />} />
            <Route path="/trip-plan/:id" element={<Private><TripPlanPage /></Private>} />
            <Route path="/settings" element={<Private><SettingsHub /></Private>} />
            <Route path="/settings/security" element={<Private><SecurityPage /></Private>} />
            <Route path="/settings/notifications" element={<Private><NotificationSettings /></Private>} />
            <Route path="/settings/verification" element={<Private><VerificationPage /></Private>} />
            <Route path="/settings/safety" element={<Private><SafetySettings /></Private>} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />
            <Route path="/help" element={<HelpPage />} />
            <Route path="/ads" element={<Navigate to="/growth?tab=ads" replace />} />
            <Route path="/ads/new" element={<NewAd />} /><Route path="/ads/library" element={<AdsLibrary />} /><Route path="/ads/:id" element={<Private><AdResults /></Private>} />
            <Route path="/legal/:doc" element={<LegalPage />} />
            <Route path="/settings/invite" element={<Private><InvitePage /></Private>} />
            <Route path="/settings/pro" element={<Private><ProPage /></Private>} />
            <Route path="/insights" element={<Navigate to="/growth" replace />} /><Route path="/growth" element={<Private><GrowthPage /></Private>} />
            <Route path="/settings/payments" element={<Private><PaymentsSettings /></Private>} />
            <Route path="/disputes/:id" element={<Private><DisputePage /></Private>} />
            <Route path="/settings/profile" element={<Private><EditProfile /></Private>} />
            <Route path="/saved" element={<Private><Saved /></Private>} />
            <Route path="/search" element={<SearchAll />} />
            <Route path="/explore" element={<ExploreHub />} />
            <Route path="/b/:slug" element={<BusinessPage />} /><Route path="/b/:slug/manage" element={<Private><BusinessHub /></Private>} />
            <Route path="/business/new" element={<Private><CreateBusiness /></Private>} />
            <Route path="/messages" element={<Private><Inbox /></Private>} />
            <Route path="/messages/new" element={<Private><NewThread /></Private>} />
            <Route path="/messages/:id" element={<Private><ThreadRoute /></Private>} />
            <Route path="/notifications" element={<Private><Notifications /></Private>} />
            <Route path="/admin/*" element={<Private><Admin /></Private>} />
            <Route path="*" element={<main className="main"><State h1 kind="empty" title="Page not found" action={<Link className="btn" to="/">Back home</Link>} /></main>} />
          </Routes>
        </Shell></ModeProvider>
      } />
    </Routes>
    </Suspense></ErrorBoundary>
  );
}
