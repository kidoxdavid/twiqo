# TWIQO product strategy

Written after reading the repository, the database schema, the API modules and the test suite, and after walking the running app on phone and desktop sizes. Where this document says something exists, it exists and is tested. Where it says something is a gap, it is a gap. There are no users yet, so nothing here is based on traction; every number below that is not from the code is a target or an assumption and is labelled as one.

---

## 1. Verdict

TWIQO is already much more than a prototype. Marketplace, route-aware transport matching, offers and negotiation, PIN-confirmed handover, payments and payouts through Stripe, disputes, reviews, circles, clips, stories, referrals, saved-search alerts, risk scoring and an admin console all exist, are connected, and are covered by 260 API tests. Feature count is not the problem and adding more would be a mistake.

What is missing is everything that turns a capable product into a *growing* one:

| Gap | Why it matters |
|---|---|
| Nobody measures whether the marketplace works | There was no North Star, no liquidity measure, no way to see which corridor lacks drivers. A two-sided market cannot be steered blind. |
| Shared links are invisible | The app is a single-page app. A listing pasted into WhatsApp or Google shows no title, price or photo, and cannot be found by search. The marketplace's cheapest growth loop was broken. |
| First run is a blank form | Sign-up goes straight to an empty feed. No intent, no place, nothing followed. |
| Sellers and senders start from a cold start | A price guidance feature already existed (for drivers' journeys and listings by category) but only spoke once a route had at least five completed moves, so at launch it would say nothing. Nothing suggested a category from the title. |
| Trust is shown as one badge | The data behind trust exists (identity checks, completed deals, reviews) but is not presented as separate, readable facts. |
| No reason to open the app with nothing to do | Clips, circles, events, businesses and trending exist but are scattered rather than composed into a destination. |
| No supply strategy | Nothing in the product or the plan says how the first drivers and sellers arrive. |

## 2. What TWIQO already has (so we do not rebuild it)

| Pillar | Built and tested | Honest limits |
|---|---|---|
| Social discovery | For You / Following / Nearby / Circles feed with configurable ranking (recency, follows, engagement, proximity), clips with product/journey/service tags, stories, polls, trending, recommendations (rule-based), people to follow | Rules, not learned. Fine until there is data. Discovery is spread across screens. |
| Marketplace | Listings with FTS plus typo-tolerant search, filters, radius search, offers with counters, orders with stock locking, saved searches with price-drop alerts, bundles, boosts, reviews (blind, revealed together) | No price or category help. Not crawlable. |
| Move | Journeys through waypoints (PostGIS), requests, services, 0 to 100 match score with reasons and warnings, return-trip suggestions, shipment consolidation, bookings with capacity locked under a transaction, PIN handover with photo evidence, live tracking share links, cancellations that free capacity | No price suggestion. Matching quality is untested on real traffic. No map provider yet (schematic route drawing). |
| Trust and safety | Identity verification boundary (Stripe Identity), driver documents with admin review, risk events, velocity limits, scam heuristics held for human review, disputes with evidence, card-chargeback handling, SOS and emergency contacts, blocks, reports, appeals, audit log | Badge presentation is coarse. No insurance. |
| Money | Stripe Connect payments, platform fee rules in the database, payouts after a delay, refunds, tax rates, referral credit ledger, boosts, Business Pro subscription | Test mode only. Needs Stripe live keys and legal review. |
| Operations | Modular monolith, Postgres job queue, outbox email, push, observability hooks, backups and restore check, CI | No search engine beyond Postgres, no CDN. Both are fine at launch scale. |

## 3. Competitive position

**Why use TWIQO instead of Facebook Marketplace?** Marketplace sells things. TWIQO sells things *and* gets them to the buyer in the same conversation: the listing, the offer and the ride home are one record. On Marketplace a heavy sofa is a negotiation that ends with "can you pick it up?". Here the buyer sees "delivery from $60" on the listing, and the driver is someone already making that trip.

**Instagram or TikTok?** They are better at attention. TWIQO does not try to win on attention; its clips end in a priced listing, a bookable trip or a local business, so the video is the start of a transaction. The social layer exists to feed the marketplace, not to compete for screen time.

**Why would a driver use TWIQO instead of a courier app?** Couriers dispatch work to people who drive for a living. TWIQO lets someone already driving Calgary to Edmonton on Friday turn spare space into money, with the price, the sender's identity check, the handover PIN and the payout handled. The driver is not taking a job; they are selling capacity they would otherwise waste.

**Why would a small business invest time?** A storefront that delivers is rare among local sellers. A furniture shop that cannot afford a truck can promise same-day delivery by pairing with local drivers. That promise, shown on every listing, is the reason to be here.

**Why would people invite friends?** A seller who sold an item faster, or got it delivered, has a concrete story to tell. Referral credit exists (configurable, abuse-capped); the share-link fix below is what makes sharing actually work.

**Why return daily?** Not notifications. A destination: what is new near me, which clips are worth watching, what my circles are trading, whether a driver matched my request. The Discover proposal is built around that.

**Why trust it?** Each check shown separately and honestly (identity, email, phone, completed deals, replies, on-time pickups), reviews only from completed deals, payment held until delivery is confirmed.

**Why hard to copy?** Three things compound: route-aware capacity data (no marketplace has it), a transaction record that links purchase and delivery, and local density in a few corridors. The first is data, the second is architecture, the third is execution. None is a feature a competitor can bolt on in a quarter.

**Strongest competitive advantage, in one sentence:** *TWIQO is the only place where the thing you buy, the negotiation and the ride home are one connected, trusted transaction.*

## 4. North Star

**Completed connections per week**: goods orders plus transport bookings that both sides carried through to completion.

Flagship sub-measure: **linked deals**, a completed purchase whose delivery was booked through Move by the same buyer. That is the whole loop and the proof of the advantage above.

Why this and not likes, views or time spent: it counts only outcomes where two strangers successfully did something together, it cannot be inflated by engagement tricks, and it moves when any pillar improves (better discovery finds buyers, better matching finds drivers, better trust closes deals).

It is now computed from authoritative records by `GET /api/admin/marketplace-health` (staff with `view.growth`), together with the liquidity measures in section 9.

## 5. User types

| User | Wants | Biggest frustration today | Fix | Reason to return |
|---|---|---|---|---|
| First-time visitor | Understand it in seconds | Generic page, link previews blank | Move-first landing (shipped), rich share previews (shipped) | A friend's link that shows the item |
| Social user | Something worth watching | Discovery scattered | Discover (mockup 1) | Local clips, circles, events |
| Buyer | Find it, get it home | Delivery is a separate hunt | Delivery on the listing (shipped), match cards (mockup 2) | Saved-search and price-drop alerts (exist) |
| Individual seller | Sell quickly, not under-price | Category and price hints only appear once a category has enough history | Listing assist from the title (shipped) | Enquiries, insights |
| Business owner | Customers and repeat sales | A profile is not a shop | Storefront with shoppable video (mockup 7) | Followers, orders, insights |
| Business employee | Do their role only | n/a (roles enforced) | none needed | Role-scoped inbox |
| Person needing transport | A driver they trust, a fair price | No price guidance | Suggested price (API shipped), ranked matches with reasons (mockup 2) | Booking updates and tracking |
| Driver with space | Fill the empty seat | Not knowing what to charge or who needs it | Same suggestion, match alerts (exist) | Matches along a trip, earnings |
| Dedicated operator | Steady work | Cold start | Recurring business bookings (later) | Repeat customers |
| Community owner | A lively circle | Little to do beyond posting | Circle transport board (later) | Member activity |
| Moderator | Clear queues | n/a | exists | n/a |
| Administrator | Know if it is working | No health view | Marketplace health (API shipped, mockup 8) | The dashboard itself |

## 6. Opportunities (20), scored

Value, differentiation and effort are 1 to 5 (effort 5 = hardest). "Now" means it is already shipped or ready to build next; "Later" means after liquidity exists.

| # | Opportunity | Pillar | Value | Diff. | Effort | Primary metric | When |
|---|---|---|---|---|---|---|---|
| 1 | **Rich share previews and crawlable public pages** (shipped) | Growth | 5 | 2 | 2 | Visits from shared links, sign-ups per share | Done |
| 2 | **Marketplace health: North Star and liquidity** (API shipped) | Measure | 5 | 2 | 2 | Used to steer everything else | Done |
| 3 | **Delivery price suggestion that works from day one** (route history, then all history, then a labelled baseline; shown in the request form) | Move | 5 | 4 | 2 | Request-to-offer rate, time to first offer | Done |
| 4 | **Listing assist** (category from the title, price from similar listings; shown in the sell form, falling back to the existing category guidance) | Marketplace | 4 | 3 | 2 | Listing completion, time to publish | Done |
| 5 | **Progressive onboarding by intent** (mockup 5, 6) | Retention | 5 | 2 | 3 | Onboarding completion, first meaningful action in 24h | Now |
| 6 | **Match cards with reasons and "Ask driver"** (matching exists; mockup 2) | Move | 5 | 5 | 3 | Request-to-booking rate | Now |
| 7 | **Trust card** (separate checks, mockup 4) | Trust | 4 | 3 | 2 | Offer-to-accept rate, enquiries to message | Now |
| 8 | **Discover destination** (mockup 1) | Social | 4 | 3 | 3 | Weekly active, clips to listing visits | Now |
| 9 | **Route alerts** (saved searches on a route, with matching, daily caps and block handling, already existed; now one tap, both sides of a route, offered on empty results, and never duplicated) | Move | 4 | 4 | 2 | Match notifications acted on | Done |
| 10 | **Book again and reusable addresses** (prefilled request from an earlier move, your own recent addresses, a flag on drivers you have moved with before) | Retention | 3 | 2 | 2 | Repeat bookings | Done |
| 11 | **Storefront with shoppable video** (mockup 7) | Business | 4 | 3 | 3 | Business retention, follower to order | Next |
| 12 | **Natural-language search** ("oak dresser under 300 near me with delivery") parsed into filters by rules | Marketplace | 3 | 3 | 3 | Search success, zero-result rate | Next |
| 13 | **Business-to-driver network**: preferred drivers, recurring routes | Business, Move | 4 | 5 | 4 | Delivery volume per business | Later |
| 14 | **Community transport board**: a circle's own "who is driving where" | Communities | 3 | 4 | 3 | Circle-originated bookings | Later |
| 15 | **Group buying** for a circle (bulk order, shared delivery) | Communities | 3 | 4 | 4 | Orders per circle | Later |
| 16 | **Creator attribution**: credit for sales that start from a creator's clip | Social, Business | 3 | 4 | 4 | Creator-driven orders | Later |
| 17 | **Safe handover points** (partner locations) | Trust | 3 | 3 | 4 | Dispute rate on local handovers | Later |
| 18 | **Insurance for high-value moves** through a licensed provider | Trust, Revenue | 3 | 4 | 4 | Average order value on moves | Later, needs a partner |
| 19 | **Learned ranking** replacing hand-set feed weights | Social | 3 | 2 | 5 | Feed-to-action rate | Not before real data |
| 20 | **Image understanding** to draft a listing from photos | Marketplace | 3 | 2 | 5 | Time to publish | Not before volume; paid service, needs approval |

## 7. Strategy

### Growth loops (each one measurable)
1. **Share loop**: seller lists → buyer shares the link → friend sees a real preview → visits → joins. *Now works*, because previews exist. Measure: sign-ups whose first page was a shared link.
2. **Corridor loop**: driver publishes a trip → matching senders are alerted → booking → both reviewed → the driver publishes the next trip. Measure: booking-to-next-journey rate.
3. **Purchase-plus-delivery loop**: buyer asks "can it be delivered" → books a driver → driver's profile gains a completed move → more senders trust that driver. Measure: linked deals.
4. **Content loop**: clip tagged with a priced listing → viewer opens the listing → asks for delivery → creator gets sales. Measure: clip-to-listing visit rate.
5. **Circle loop**: owner invites members → members post listings and trips → circle becomes the local marketplace. Measure: transactions with a circle origin.
6. **Business loop**: store posts products and clips → followers become buyers → delivery promise brings repeat orders. Measure: repeat purchase rate.
7. **Referral loop**: exists, configurable, capped; reward only after a referred person completes a deal.

### Retention
Value, not spam. What exists: saved-search and price-drop alerts, match alerts, per-channel notification preferences, weekly digest setting, and now one-tap route alerts (9), book again (10) and the Discover destination (8). Every notification stays configurable and nothing is invented to create urgency. The only "streak-like" mechanic proposed is none.

### Monetization (all rates live in the admin settings, none hardcoded)
| Revenue | Who pays | Receives | When | Early-stage viable? |
|---|---|---|---|---|
| Commission on completed orders and bookings (exists) | Seller and/or sender per fee rules | Payments, protection, tools | At completion | Yes, the core model |
| Boosts / featured listings (exists) | Seller or business | Placement for a period | Up front | Yes, only once there is traffic worth buying |
| Business Pro (exists, $29/month in test) | Businesses | Lower fee, insights | Monthly | Yes after ~dozens of active businesses |
| Insurance referral fee (#18) | The insurer or the customer | Cover on valuable moves | At booking | Only with a licensed partner |
| Sponsored placements for local businesses | Businesses | Clearly labelled slots | Per campaign | Later; must not become an ad board |

Rule: no fee that surprises users at checkout; the price a person sees is the price they pay.

### Trust
Show what has been checked and nothing else. A badge appears only when the underlying check exists in the database (identity checked, business checked, email, phone), and counts like "completed deals" and "on time" are computed from handover PINs and completion records, not self-reported. Reviews come only from completed deals. Humans decide anything involving money, moderation or suspensions; no automated system takes those actions.

### AI, honestly
The assist endpoints use plain SQL over twiqo's own data (similar listings, completed bookings) and say how many records they used. That is deliberate: it is cheap, explainable and correct enough to start, and it creates the labelled data a model would need later. A paid vision or language model is a later step (#20), needs your approval for the recurring cost, and would sit behind the same endpoints. AI never accepts bookings, moves money or suspends accounts.

### Architecture
Keep the modular monolith. Nothing proposed needs a new service. Postgres full-text plus trigram search is adequate into the hundreds of thousands of listings; add a search engine only when query latency says so. PostGIS carries matching. The Postgres-backed job queue carries notifications and digests. Recommended before scale, not now: a CDN in front of media and the share pages, a read replica for the health queries, and a map provider for street-level routes.

### Canadian launch (a plan, not a prediction)
Liquidity beats breadth. Launch one narrow market first, supply before demand.

1. **Wedge**: bulky-item delivery tied to local marketplaces, because it is the most painful problem and the one existing platforms leave unsolved. Two corridors with heavy existing traffic: **Calgary to Edmonton** and **Toronto to Ottawa to Montreal**, plus **Calgary and Toronto local** delivery.
2. **Supply first (weeks 1 to 4)**: recruit drivers who already travel the corridor (couriers with empty backhauls, small movers, tradespeople, students) and 10 to 20 local sellers who ship bulky goods (furniture and appliance resellers, thrift stores). Founding members get fee discounts configured through the admin, not special code.
3. **Demand (weeks 3 to 8)**: seed through the Facebook and Kijiji groups where bulky-item sellers already complain about delivery, local circles on TWIQO itself, and the sellers' own customers.
4. **Gate expansion on measures, not dates**: expand to a corridor only when the previous one shows a healthy share of requests receiving an offer within 24 hours and journeys filling. The corridor table in the health view shows exactly where supply or demand is short. Starter targets to adjust once real data exists: at least 60% of requests with an offer in 24 hours, journey capacity used above 30%.
5. Do not launch every category and every province at once.

## 8. What changed in this pass

Shipped, tested, no change to what people see:

| Item | What it does | Tests |
|---|---|---|
| Share previews and sitemap | `GET /api/share/:kind/:id` returns a server-rendered page with title, price, photo, canonical URL and schema.org data for listings, profiles, businesses, public circles, journeys, requests, services and public posts. `robots.txt` and `sitemap.xml` at the site root. nginx sends only link unfurlers and search crawlers to it; people always get the app. Sold, pending, private, suspended and blocked content answers 404 with noindex; user text is escaped; only city-level location. | `share.test.ts` (5) |
| Marketplace health | `GET /api/admin/marketplace-health`: weekly North Star with goods/transport split and linked deals, request-to-offer rate and median time, journey capacity used, offer acceptance, listing time to first enquiry, repeat rate, and supply-versus-demand per corridor. Null where there is no data. | `marketplaceHealth.test.ts` (3) |
| Assist | `POST /api/assist/transport-price` (this route's completed moves, then all twiqo history per km, else a labelled configurable baseline with a minimum fee; supersedes the transport side of the older price guidance for senders) and `POST /api/assist/listing` (category from similar listings, price range only when there are enough comparables; restricted categories never suggested). Rules in admin settings (migration 015). | `assist.test.ts` (5) |

Needs nothing external. Ready to connect to screens once the mockups are approved.

## 9. Measurement

| Level | Metric | Where it comes from |
|---|---|---|
| North Star | Completed connections per week; linked deals | `orders`, `bookings`, `/admin/marketplace-health` |
| Liquidity (Move) | Share of requests with an offer in 24h and 72h; median hours to first offer; share booked; journey capacity used; corridors needing drivers or senders | same endpoint |
| Liquidity (goods) | Offer acceptance rate; share of listings with an enquiry in 7 days; median time to first enquiry | same endpoint |
| Activation | Sign-up to first meaningful action in 24h; onboarding completion | `/admin/growth` funnel exists; onboarding steps to add |
| Retention | Weekly cohorts | `/admin/growth` exists |
| Growth | Visits from shared links; referral conversion | needs a `landing_source` field when the share URL is used (to add with the onboarding work) |
| Revenue | Revenue per completed connection; business retention | payments and subscriptions tables |

Events still to add when the matching screens ship (the analytics table restricts event names, so this needs a small migration): `onboarding_step`, `match_viewed`, `quote_requested`, `listing_shared`, `clip_to_listing`. Dashboards: the existing admin growth page plus the health view; nothing else is needed yet.

## 10. Roadmap

| Priority | Item | User problem | Solution | Complexity | Depends on | Success metric |
|---|---|---|---|---|---|---|
| **1 Essential** | Share previews, sitemap (done) | Links show nothing | Server-rendered previews | Low | nginx deploy | Share-link sign-ups |
| 1 | Marketplace health (done) | Steering blind | North Star and liquidity | Low | none | Used weekly |
| 1 | Onboarding by intent (mockup 5, 6) | Blank first run | Intent, city, follow a few | Medium | approval | Onboarding completion |
| 1 | Trust card (mockup 4) | One coarse badge | Separate checks | Low | approval | Offer acceptance |
| 1 | Map provider and live deploy | Schematic routes only | Provider key | Low (needs your account) | keys | Booking completion |
| **2 Differentiators** | Match cards plus delivery price in the request flow (mockup 2, API done) | Hard to choose a driver and a price | Ranked matches with reasons, suggested price | Medium | approval | Request-to-booking rate |
| 2 | Listing assist in the sell flow (mockup 3, API done) | Slow, guessed listings | Category and price hints | Low | approval | Time to publish |
| 2 | Discover destination (mockup 1) | No reason to open it idle | Clips, circles, businesses, events | Medium | approval | Weekly actives |
| 2 | Route alerts, book again (done) | Missed trips, repeated forms | One-tap alerts for either side of a route, repeat booking | Low | none | Repeat bookings |
| **3 Growth and money** | Storefront with shoppable video (mockup 7) | A profile is not a shop | Shop tab, delivery promise | Medium | approval | Business retention |
| 3 | Natural-language search | Filters are work | Rule-based parsing | Medium | none | Search success |
| 3 | Sponsored local placements | Reach | Labelled slots | Medium | traffic | Advertiser retention |
| **4 Advanced** | Business-to-driver network, group buying, creator attribution, safe handover points, insurance, learned ranking, image drafting | Scale, trust at high value | See table above | High | data, partners, paid services | Per item |

## 11. Decisions that need you

These cost money, involve a provider, or change obligations, so nothing here has been started:

1. **Map provider** (Mapbox, Google or similar): street-level routes and any city. Recurring usage cost.
2. **Stripe live mode and Connect onboarding**: real money; needs legal and tax review.
3. **Insurance partner** for high-value moves (#18): needs a licensed provider and agreement.
4. **A vision or language model** for photo-to-listing drafting (#20): recurring per-use cost; the rules-based assist ships first.
5. **Email provider** (Postmark or SES) and **push keys**: notifications are recorded, not delivered, until these exist.
6. **The first launch corridor**: the plan proposes Calgary to Edmonton plus local; confirm or choose another.
7. **Whether to approve the mockups** as drawn, so the screens that use the shipped APIs can be built.
