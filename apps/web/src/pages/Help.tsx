import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../components/Icon';

export const SUPPORT_EMAIL = 'support@twiqo.ca';
export const PRIVACY_EMAIL = 'privacy@twiqo.ca';

type QA = { q: string; a: string; common?: boolean };
type Topic = { key: string; title: string; icon: string; items: QA[] };

/** Plain-language answers. They describe what the app does today; the Terms of Service prevail if the two ever differ. */
const TOPICS: Topic[] = [
  { key: 'sending', title: 'Sending something', icon: 'truck', items: [
    { q: 'How does pricing work?', common: true, a: 'Describe what you are sending and twiqo suggests a price from real trips on that route, or from the network average if the route is new. You can post that price or your own. Drivers can accept it or counter. You see every fee before you pay or accept.' },
    { q: 'How do I post a request?', a: 'Type a sentence on the home page, for example "a sofa from Calgary to Edmonton this week", and press Post. twiqo fills in the details for you to check. Estimates it made up, like weight, are labelled so you can correct them.' },
    { q: 'How do I choose a driver?', a: 'Compare offers by price, rating, completed deliveries and ID checks. You can message a driver before accepting. Nothing is booked until you accept an offer.' },
    { q: 'What are the pickup and delivery PINs?', a: 'When a booking is confirmed, you get a 4-digit PIN. You give it to the driver only when they collect your item, and again the delivery is confirmed with a PIN. Never share a PIN before the handover.' },
    { q: 'Can I cancel a booking?', common: true, a: 'Yes, before pickup. Card payments are refunded automatically. After pickup, use a problem report instead.' },
  ] },
  { key: 'driving', title: 'Driving & earning', icon: 'route', items: [
    { q: 'How do I start driving?', a: 'Open the menu and choose Drive & earn. A short checklist shows what is done and what is left: identity check, driver\'s licence, and any other documents the platform currently requires. Then post your first trip.' },
    { q: 'Do I need insurance to drive?', common: true, a: 'twiqo does not insure items in transit. Your own vehicle and cargo coverage is your responsibility. If you upload your insurance, senders can see an "Insured" badge once it is approved.' },
    { q: 'When do drivers get paid?', common: true, a: 'Payments go through Stripe to the bank account you connect in Settings, Payments. Payouts are delayed where possible so a refund or dispute can be handled first. Your earnings page shows what is pending and what has been paid.' },
    { q: 'Can I decline a request?', a: 'Yes. Drivers may refuse any item, and should refuse anything illegal, hazardous, or that cannot be described.' },
  ] },
  { key: 'market', title: 'Buying & selling', icon: 'bag', items: [
    { q: 'How do I sell something?', a: 'Choose Create, then Listing. Add photos, a price and whether you offer pickup, delivery or shipping. Listings that need a check are held for review before they appear.' },
    { q: 'How do I get a purchase moved?', a: 'On a listing, press "Get it moved". That starts a delivery request with the item and route already filled in.' },
    { q: 'Is it safe to pay outside twiqo?', a: 'We strongly advise against it. Payments made outside twiqo are not covered by problem reports. Be wary of anyone who asks you to pay by e-transfer, gift card or crypto, or to move the chat elsewhere.' },
  ] },
  { key: 'payments', title: 'Payments & fees', icon: 'bolt', items: [
    { q: 'What does twiqo charge?', a: 'A fee on card sales and bookings, shown before you pay or accept, plus optional promotions or subscriptions. Taxes on what you sell are your responsibility.' },
    { q: 'Does twiqo hold my money until delivery?', common: true, a: 'No. twiqo does not hold payments in escrow. The payment goes to the other person through Stripe, and payouts are delayed where possible so problems can be handled. If something goes wrong, open a problem report and our team reviews it.' },
    { q: 'What if something is damaged or goes wrong?', common: true, a: 'Open a problem report from the booking or order within 14 days of completion. Both sides can reply, and twiqo staff decide on a full, partial or no refund and explain why. This is a review service, not insurance.' },
    { q: 'How do refunds work?', a: 'Before pickup, cancelling refunds the card automatically. After that, refunds come from a problem report decision and go back to your original card.' },
  ] },
  { key: 'safety', title: 'Safety & trust', icon: 'pin', items: [
    { q: 'What do the badges mean?', a: 'ID checked means the person passed an identity check. Insured means they uploaded insurance that staff approved and that has not expired. Ratings come only from completed deliveries.' },
    { q: 'Who can see where I live?', a: 'Public pages show cities, not addresses. Exact pickup and drop-off addresses are shared only between the two people in a booking. Your transport history is private unless you choose otherwise.' },
    { q: 'How do I report a problem or a person?', a: 'Use the menu on any listing, trip, request or profile, and choose Report. Our team reviews every report. In an emergency, call 911 first.' },
    { q: 'What can\'t be sent?', a: 'Illegal goods, weapons, drugs, stolen or counterfeit goods, hazardous materials, live animals and more. See the Prohibited items page for the full list.' },
  ] },
  { key: 'account', title: 'Your account', icon: 'user', items: [
    { q: 'How do I turn on two-step verification?', a: 'Settings, then Account security. You will need an authenticator app on your phone. Save the backup codes it shows you.' },
    { q: 'How do I get notifications on my phone?', a: 'Settings, then Notifications. On iPhone, first add twiqo to your Home Screen (Share, then Add to Home Screen), then turn push on.' },
    { q: 'How do I download or delete my data?', a: 'Settings, then Account security, then Your data. Some records, like payments and disputes, must be kept for legal reasons and are kept without your name.' },
  ] },
];

function Item({ qa, open, onToggle }: { qa: QA; open: boolean; onToggle: () => void }) {
  return <div className={`faq ${open ? 'open' : ''}`}>
    <button type="button" aria-expanded={open} onClick={onToggle}><span>{qa.q}</span><b aria-hidden="true">{open ? '−' : '+'}</b></button>
    {open && <p>{qa.a}</p>}
  </div>;
}

export function HelpPage() {
  const [text, setText] = useState(''); const [topic, setTopic] = useState<string | null>(null); const [openQ, setOpenQ] = useState<string | null>('How does pricing work?');
  const term = text.trim().toLowerCase();
  const list = useMemo<{ title: string; items: QA[] }>(() => {
    if (term.length >= 2) return { title: 'Results', items: TOPICS.flatMap((t) => t.items).filter((x) => (x.q + ' ' + x.a).toLowerCase().includes(term)) };
    const t = TOPICS.find((x) => x.key === topic);
    return t ? { title: t.title, items: t.items } : { title: 'Common questions', items: TOPICS.flatMap((x) => x.items).filter((x) => x.common) };
  }, [term, topic]);
  return <main className="main helppage">
    <section className="helphero"><h1>How can we help?</h1>
      <label className="helpsearch"><Icon name="search" /><span className="sr-only">Search help</span><input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search help, like refund or insurance" autoComplete="off" /></label></section>
    <div className="helpcols"><div>
      {term.length < 2 && <><h2 className="hsec">Browse by topic</h2>
        <div className="topics">{TOPICS.map((t) => <button key={t.key} type="button" aria-pressed={topic === t.key} className={`topic ${topic === t.key ? 'on' : ''}`} onClick={() => { setTopic(topic === t.key ? null : t.key); setOpenQ(null); }}><Icon name={t.icon as any} /><b>{t.title}</b><span>{t.items.length} short answers</span></button>)}</div></>}
      <h2 className="hsec">{list.title}{term.length >= 2 && <span className="muted sm"> ({list.items.length})</span>}</h2>
      <div className="faqs">{list.items.length === 0 ? <div className="card pad">Nothing matches "{text}". Try a simpler word, or email us and a person will answer.</div>
        : list.items.map((qa) => <Item key={qa.q} qa={qa} open={openQ === qa.q} onToggle={() => setOpenQ(openQ === qa.q ? null : qa.q)} />)}</div>
    </div>
    <aside className="helpside">
      <div className="card pad col"><b style={{ fontSize: 17 }}>Still stuck?</b><p className="muted sm" style={{ margin: 0 }}>A real person reads every message. We aim to reply within one business day.</p><a className="btn mv-btn" href={`mailto:${SUPPORT_EMAIL}`}>Email support</a><div className="muted sm" style={{ textAlign: 'center' }}>{SUPPORT_EMAIL}</div></div>
      <div className="card pad helpwarn"><b>In an emergency</b><p>Call 911. Then use Report on the booking so our team can act.</p></div>
      <div className="card pad col"><b>Policies</b>{[['terms', 'Terms of service'], ['privacy', 'Privacy policy'], ['prohibited', 'Prohibited items'], ['guidelines', 'Community guidelines'], ['refunds', 'Refunds & disputes']].map(([k, l]) => <Link key={k} to={`/legal/${k}`} className="hlink">{l}</Link>)}<div className="muted sm">Privacy questions: {PRIVACY_EMAIL}</div></div>
    </aside></div>
  </main>;
}
