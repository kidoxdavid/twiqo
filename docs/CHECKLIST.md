# Implementation checklist

Legend: ✅ done and tested · 🟡 partial · ⬜ not started

## Phase 1 — Platform foundation (done)

| Area | Status | Notes |
|---|---|---|
| Repo, monorepo, CI workflow | ✅ | npm workspaces, GitHub Actions with PostGIS service |
| Migrations + seed + reset | ✅ | 5 SQL migrations, realistic seed (10 users, 12 listings, posts, chat) |
| Authentication | ✅ | scrypt, JWT + rotating refresh, lockout, suspension, rate limits |
| RBAC + permissions | ✅ | moderator / admin / super_admin, permission-checked routes |
| User profiles + privacy | ✅ | followers/location visibility, who-can-message, coarse location only |
| Business profiles + team roles | ✅ | owner/manager/listing_manager/support/delivery roles enforced |
| Follow / unfollow / block | ✅ | counters consistent, block hides both ways, removes follows |
| Posts (text, photo) | ✅ | visibility, business posting, banned-word block/flag-for-review |
| Posts (video, poll) | ⬜ | Phase 3 — API returns an explicit "coming soon" error |
| Likes, threaded comments, saves | ✅ | idempotent, counters never negative, notifications |
| Share / repost | 🟡 | share-link + share-a-listing post; repost not built |
| Reports (user/post/comment/listing/message) | ✅ | one-per-target, moderator queue |
| Media upload | ✅ | magic-byte validation, EXIF stripped, re-encoded WebP + thumbnail |
| Marketplace categories | ✅ | admin add / edit / reorder / disable / restrict |
| Listings (create, edit, status, renew, expire) | ✅ | restricted categories → review queue |
| Search + filters | ✅ | FTS + trigram typo tolerance, price, condition, category tree, radius, sort, pagination |
| Feed (For You / Following / Nearby) | ✅ | unified `feed_items`, configurable weights, cursor pagination |
| Feed (Circles) | ⬜ | Phase 3 — tab shows an honest empty state |
| Messaging | ✅ | 1:1 + listing threads, unread, read receipts, images, SSE, privacy, search |
| Notifications | 🟡 | follow / comment / reply; preferences UI not built |
| Admin console | ✅ | stats, reports, listing review, users, appeals, categories, settings, banned words, fees, audit log |
| Audit log | ✅ | every admin mutation, append-only enforced by DB trigger |
| Web app (mobile + desktop) | ✅ | design direction A; loading / empty / error states |
| Automated tests | ✅ | 50 integration tests (auth, social, content, marketplace, feed, messaging, admin) |
| Map visualisation | ⬜ | needs a map provider key |
| Accessibility audit, Playwright suite | ⬜ | manual browser walkthrough done; automated e2e to add |

## Phase 2 — Transport marketplace (done)

| Area | Status | Notes |
|---|---|---|
| Transport requests | ✅ | item, size, weight, fragility, handling, date window, deadline, budget, vehicle preference, photos, public/private, link to a purchased listing |
| Journeys (available transportation) | ✅ | route through waypoints stored as a PostGIS line, detour tolerance, vehicle, capacity (kg / m³ / max size), restrictions, price |
| Transport services (local operators, businesses) | ✅ | service area + radius, intercity flag, flat / hourly / per-km pricing |
| Matching | ✅ | pickup and drop-off distance to the route, travel direction, route coverage, dates, capacity, restrictions, price, reliability; 0–100 score with reasons and warnings; partial matches kept |
| Unified offers (goods and transport) | ✅ | fixed vs negotiable, counter chain, history, expiry, withdraw, multiple simultaneous offers, auto-close |
| Orders for agreed goods | ✅ | quantity locked transactionally, sold-out closes other offers, cancel restores stock |
| Bookings | ✅ | capacity reserved under lock, one live booking per shipment enforced by the database |
| Pickup / delivery confirmation | ✅ | 4-digit PINs held by the shipper, entered by the transporter, 5-attempt lockout, photo evidence, transit updates |
| Private addresses | ✅ | stored only in `booking_addresses`, visible to the two parties only |
| Cancellation | ✅ | before pickup only; frees journey space and reopens the shipment |
| Reviews + reputation | ✅ | both sides after completion, rating and completed-move counts feed matching and profiles |
| Transporter profiles | ✅ | rating, upcoming journeys, services, optional move history |
| Notifications + preferences | ✅ | offers, counteroffers, accepted/declined, booking updates, matches, journeys from people you follow |
| Chat integration | ✅ | offer and booking cards are structured messages, separate from chat text |
| Housekeeping | ✅ | offers, listings, journeys, requests expire; delivered bookings auto-complete |
| Web UI | ✅ | Move hub, journey/request/service pages, create forms, offers inbox, booking page, orders |
| Tests | ✅ | 102 API integration tests incl. concurrency and PIN lockout; full two-user browser walkthrough |
| Map tiles / geocoding | ⬜ | route preview is schematic; needs a map provider key |
| Disputes, refunds, payments | ✅ | Phase 4 — UI states plainly that funds are not held in escrow |

## Phase 3 — Communities and video (done)

| Area | Status | Notes |
|---|---|---|
| Circles (groups) | ✅ | public / private (invisible to outsiders), open / approval / invite, rules, categories, location, cover, discover + search |
| Roles | ✅ | owner > admin > moderator > member, enforced hierarchy, ownership transfer, exactly one owner (database-enforced) |
| Membership flow | ✅ | join, request, approve / decline, invite, accept, leave, remove, ban |
| Circle content | ✅ | posts, photos, polls, clips, shared listings / journeys / requests / services (live records, not copies), pinned posts (max 3), group feed |
| Circle moderation | ✅ | moderators remove posts with a recorded reason, posting rules (members / moderators only), commerce on/off, platform admins can take down circles |
| Events | ✅ | create, RSVP, cancel with notifications, reminders, discover nearby |
| Polls | ✅ | 2–6 options, one vote each, closing time, live results |
| Clips (short video) | ✅ | vertical snap-scroll player, autoplay on screen, sound toggle, like / comment / save / share / follow / report, product / journey / service tags, view counts, For You / Following / Nearby |
| Clip ranking | ✅ | configurable weights; capped engagement; brand-new accounts only reach followers (spam guard) |
| Stories | ✅ | text / photo / video, 24 h (admin-configurable), followers-only option, product / business links, tray with unseen ring, viewers visible to the author only |
| Video pipeline | ✅ | provider interface; FFmpeg provider transcodes to 720p H.264 + poster; size and length limits enforced server-side |
| Bunny Stream adapter | 🟡 | written to Bunny's documented API (TUS upload, status, HLS playback, webhook that re-verifies status), tested against a mocked API. **Not yet run against a live Bunny account** — use `npm run video:check` |
| Audio captions / subtitles | ⬜ | clips have a text caption only |
| Signed / private video URLs | ⬜ | clip URLs are unguessable but public |
| Tests | ✅ | 138 API integration tests (Circles, roles, privacy, polls, stories, real FFmpeg uploads, Bunny adapter with mocked HTTP) + browser walkthrough |

## Phase 4 — Transactions and monetization ✅ (Stripe adapter unverified against live Stripe)
- ✅ Provider interface with `fake` (dev/tests) and `stripe` (Connect Express, destination charges, Canada) implementations
- ✅ Payout onboarding (`/settings/payments`), account sync, earnings summary, payout history from webhooks
- ✅ Checkout for orders and transport bookings, Stripe Elements form (lazy-loaded), fee snapshot per payment from `fee_rules`
- ✅ Idempotent, signature-verified webhooks (`webhook_events`), two secrets (platform + connect)
- ✅ Refunds: partial/full, race-safe against over-refund, provider-outage safe, fee returned proportionally (setting)
- ✅ Auto-refund on cancel (order/booking), late-payment refund, housekeeping retry of failed refunds, abandoned payment cleanup
- ✅ Optional pickup gating on payment (`payments.required_for_pickup`)
- ✅ Disputes: open/reply/withdraw, completion + auto-complete paused while open, staff resolve with full/partial/no refund, audit-logged
- ✅ Boosts: featured listings/services (ranked higher, not labelled as ads), sponsored posts/listings in feeds (always labelled, one per page, never to owner/blocked)
- ✅ Admin: payments, disputes, boosts, revenue (net of returned fees), webhook log; permission `manage.payments`
- ✅ `npm run stripe:check`; tests: fees, checkout, webhooks, refunds, disputes, boosts, admin, mocked Stripe adapter
- ⬜ Not built: sales tax, tax forms, Stripe chargeback evidence, subscriptions/business plans, multi-currency, payout schedule UI beyond Stripe's dashboard

## Phase 5 — Growth ✅ (partly: see gaps)
- ✅ Trending listings / tags / circles, similar listings, personalised listing recommendations, people suggestions
- ✅ Referral codes, attribution at sign-up, qualified-deal rewards, append-only credit ledger, credit applied to boosts, admin reject + audit
- ✅ Business Pro subscription (provider interface, fake + Stripe Billing adapter, webhook sync with out-of-order protection), commission discount, Pro insights
- ✅ First-party analytics (DNT/GPC respected, no IPs, 180-day retention), seller insights, admin growth dashboard (DAU/WAU/MAU, funnel, retention, referrals)
- ✅ Performance: load-check script, For You candidate pool, compression, indexes, route code splitting
- ✅ Internationalisation: English + Canadian French for the main flows, language preference stored per account
- ⬜ Gaps: French for every screen and for API error messages; native review of French; push/email digests; A/B testing; ML ranking; referral fraud detection beyond the basic rules; subscription tiers beyond Business Pro; CDN/edge caching; load testing beyond the single-node check


## Phase 6 — Trust, notifications, compliance and operations ✅ (see launch checklist for what still needs people)
- ✅ Accounts: consent, verification, reset, 2FA + recovery codes, sessions, device alerts, export, deletion
- ✅ Postgres job queue; email provider (fake/SMTP) + outbox; web push + service worker; channel preferences, unsubscribe, digest
- ✅ Saved-search and price-drop alerts
- ✅ Identity verification (Stripe Identity adapter, mock-tested), driver documents (private), driver gate (setting), badges, instant book
- ✅ Risk heuristics + review queue, velocity limits, duplicate detection, chat warnings, blind reviews
- ✅ Safety: emergency contacts, share-trip links, live location, SOS, GPS at PIN, staff queue
- ✅ Price guidance, return-trip suggestions, renew/relist, bulk CSV upload, receipts, tax estimates, chargeback evidence
- ✅ Legal drafts (terms, privacy, guidelines, refunds, prohibited items) — **drafts, need a lawyer**
- ✅ Logging + request ids, /ready, system health page, write rate limit, authorization sweep test, dependency audit in CI, backup + verified restore, Dockerfiles/compose (unrun), PWA
- ✅ Accessibility: axe (WCAG 2.1 A/AA) clean on 20 key pages, contrast fixes; **manual screen-reader and keyboard testing still needed**
- ⬜ Not built / not possible here: virus scanning of uploads, CDN, Redis cache, live Stripe/Identity/SMTP/push verification, penetration test, native apps, French for every screen, SMS (emergency contacts get email only)


## Phase 7 — Voice messages and shipment bundles ✅
- ✅ Voice messages: in-browser recorder (Chrome/Firefox/Safari formats), server-side validation and AAC re-encode, private storage, signed expiring playback links with byte-range support, retention + deletion on account removal
- ✅ Trip manifest: ordered stops, load tracking, ETAs, warnings, privacy-aware addresses
- ✅ Consolidation: best-fit bundle under kg and m³ limits, driver offer-bundle, shipper book-bundle (weight-split or fixed price), instant book applies per shipment, accept/decline/withdraw all
- ⬜ Not built: automatic route re-optimisation with real road distances and traffic (order follows the straight route line), waveform display for voice, speech-to-text, partial-bundle repricing when one shipment drops out


## Phase 8 — Strategy foundations (done; screens await mockup approval)

See [`STRATEGY.md`](STRATEGY.md) for the reasoning, scoring and roadmap.

| Area | Status | Notes |
|---|---|---|
| Share previews and public pages | ✅ | `GET /api/share/:kind/:id` (listings, profiles, businesses, public circles, journeys, requests, services, public posts); `robots.txt`, `sitemap.xml`; nginx routes link unfurlers and crawlers only; private / sold / pending / suspended answer 404 + noindex |
| Marketplace health (North Star + liquidity) | ✅ | `GET /api/admin/marketplace-health` (`view.growth`); no admin screen yet |
| Delivery price suggestion | ✅ | `POST /api/assist/transport-price`; route history, then network history, then a labelled baseline; shown in the request form with "Use"; rules in admin settings (migration 015) |
| Listing assist | ✅ | `POST /api/assist/listing`; category from the title and a price range from similar listings, shown in the sell form |
| Onboarding by intent | ✅ | `/welcome` after sign-up; `PUT /api/me/onboarding`, `GET /api/me/onboarding/suggestions`; migration 016 |
| Trust card | ✅ | `GET /api/users/:username/trust`; each check from a record; shown on profiles |
| Match cards in the request flow | ✅ | ranked drivers with reasons, a price and "Ask" |
| Discover (Watch and shop, This week near you) | ✅ | Clips tagged with a product, trip or service; real upcoming events; each strip hides when there is nothing real to show |
| Storefront: shoppable clips and a delivery promise | ✅ | `GET /api/clips?business=`; `delivery` on the business, shown only while an active delivery service exists |
| Admin: Marketplace health | ✅ | `/admin/health` |
| Onboarding, trust, price and listing assist, match cards: event tracking | ✅ | `onboarding_step`, `quote_requested`, `match_viewed` recorded server-side (migration 016) |
| Route alerts | ✅ | One tap on Move for drivers who post a route, requests that need it, or both; offered on empty results; one alert per route and kind (asking again switches it back on); the underlying saved-search matching already existed |
| Book again | ✅ | `GET /api/bookings/:id/rebook` (shipper only) prefills a new request; `GET /api/me/recent-addresses` offers your own earlier addresses on a new booking; matches flag drivers you have moved with before |
| New look (mockup q_style) | ✅ | Warm paper background, hairline borders, navy pill buttons, underline tabs, eyebrow labels and accent full stops. Light only; no dark mode. |
| Home composer | ✅ | One box: describe the move in a sentence (voice where the browser supports it). `POST /api/assist/parse-request` is rules-based, no outside AI; estimates are labelled. Guests' text is kept through sign-in. |
| Check the details (`/new`) | ✅ | Every parsed field editable, suggested price, post, then offers on the request page (sortable by price or newest). "Edit all details" opens the full form prefilled. |
| Menu drawer, Sending / Driving | ✅ | Opens from the avatar. The mode only reorders links and shows a DRIVER chip; nothing is hidden. |
| Open requests (`/browse`), Drivers (`/drivers`), driver checklist (`/driver/go-live`) | ✅ | `GET /api/browse/requests`, `GET /api/drivers` (public facts only), `GET /api/me/driver-readiness`. 9 tests in `browse.test.ts`. |
| What is twiqo (`/about`), For business (`/for-business`) | ✅ | No invented prices or numbers. Says a service fee applies at booking. |
| Not done from the mockup | ➖ | Photo button in the composer (use "Edit all details"); the tab bar keeps Market instead of "Browse" so Move and Market both stay one tap away; new screens are English only (French not written). |
| Marketplace-first look with a social layer (mockup s_b_social) | ✅ | Header: From/To/When route search, Market, Post a request, Drive & earn, Create, messages, alerts, avatar menu. Category row (Move first). Home: stories + one-line post box, move in progress, drivers going your way, clips, shop with seller and like/comment counts, community feed in 3 columns. White page, teal accent, navy buttons. Checked at 1366, 1024 and 390 px on 8 pages: no accessibility violations, no sideways overflow. Not done: the Circles box beside clips, the route map and the extra driver filters / social-proof lines on Move results. |
| Inner pages restyled to match | ✅ | Move results: cover tile, ringed avatar, route and price (laptop), wider two-column layout, underline tabs. Market cards show seller and like/comment counts. Request cards, headings and tabs match Home. Swept 18 pages at 1366, 1024 and 390 px: no accessibility violations, no sideways overflow. Listing, trip and request detail pages keep their layout (new colours only). |

## Help, filters and detail pages

| Item | Status | Notes |
|---|---|---|
| Help center (`/help`) | ✅ | Search, six topics, plain-language answers that match the Terms (no escrow claim), support and privacy mailboxes, emergency note. Answers are drafts for the owner and a lawyer to review. |
| Move filters | ✅ | Vehicle, highest price, space left, ID checked, insured (`GET /transport/journeys`: `vehicle`, `max_price_cents`, `min_capacity_kg`, `verified`, `insured`). |
| Social proof on trips | ✅ | Real facts only: deliveries completed on the same route, "you follow this driver", insured badge. No invented lines. |
| Detail pages: trip and request | ✅ | Two columns on desktop with a sticky action card; one column on phone. Map shows route line and city pins only. |
| Detail page: listing | 🟡 | Kept its existing two-column layout and buy bar; only rounded corners updated. |
| Installable app + push | 🟡 | Manifest, service worker and push already existed; theme colour updated to teal. Push needs VAPID keys on the server. |
| Not built | ⬜ | Real street map and road distances (needs provider decision), SMS, native apps, install-prompt button, sticky bottom action bar on phone for detail pages |

## Movers' ads

| Item | Status | Notes |
|---|---|---|
| Create an ad (`/ads/new`) | ✅ | Trip, delivery service or "I'm free this weekend"; headline, text, photo, button; city + radius 10–100 km; everyone nearby or people who posted a request in the last 30 days; budget $5–$1,000 and up to 31 days; live preview and estimate. |
| Pay and review | ✅ | Prepaid by card (Stripe; fake provider in dev). Same driver checks as posting a trip. Staff approve in Admin → Mover ads before an ad shows. |
| Serving and charging | ✅ | Always labelled "Sponsored". About $6 per 1,000 views and $0.60 per tap, editable in Admin → Config (`ads.*`). Feed and Move results slots. A person sees the same ad at most once per 30 minutes. |
| Refund of unspent budget | ✅ | On stop, end date or staff rejection; once only, partial refund through the payment provider. |
| Manager (`/ads`) | ✅ | Spent, views, taps, pause, resume, stop, remove, duplicate. |
| Not built | ⬜ | "Messages" metric (only views and taps), Home slot, custom ad notification texts, guests' taps are not counted or charged. |
| Compact phone layout | ✅ | Tighter spacing, smaller headings and cards on screens under 900px; 44px touch targets and 16px inputs kept. |
| Video ads (one clip up to 30 s / 100 MB instead of a photo; muted autoplay on screen, sound button, reduce-motion shows a play button; staff can play it in review) | Done, tested | Same price and counting as photo ads. Limits are settings `ads.video_max_seconds` / `ads.video_max_mb`. |

## Drivers who keep senders posted

| Item | Status | Notes |
|---|---|---|
| "Keeps you posted" badge | ✅ | Computed on demand from real activity: at least 3 completed deliveries in 90 days and at least 2 driver posts (start, note or photo) on 80% of them. Shown on trip cards, service cards, the drivers directory and profiles. Thresholds are editable in Admin → Config (`updates.*`). |
| Ranking tie-breaker | ✅ | Same price (price sort) or same day (departure sort): badge holders first. Never ahead of a cheaper or sooner trip. Drivers directory sorts by completed deliveries, then badge. |
| Sender question | ✅ | "Did X keep you updated?" (Yes / Some / No) on the sender's review of the driver; feeds a 1–5 communication score shown once there are 3 answers. |
| Reminders | ✅ | Push (and in-app) after 45 min without a driver post during a live delivery; at most 2 per delivery, 90 min apart, not between 22:00 and 07:00 (`updates.timezone`, default Toronto). Drivers can turn them off in Settings → Notifications. Email is off by default. |
| Booking page for the driver | ✅ | "Keep <name> posted" box with one-tap notes when updates are stale; update counter. |
| Known limits | 🟡 | Quiet hours use one time zone for everyone (Canada spans several). The score is aggregated only; individual answers are never shown. |

## Payout setup

| Item | Status | Notes |
|---|---|---|
| Choose "Just me" or "A registered business" before Stripe | Done, tested | Sets Stripe's business type at account creation, so individuals skip business questions. Fixed once the account exists; switching later needs a new account. |
| Home driver ticket (replaces the sender box for signed-in people; From/To carry into the trip form) | Done | Guests still see the sender box. Senders post from the button lower on Home and from Move. |
| Home sender airmail letter (item and destination go into the request check screen) and "Requests near you" list | Done | Signed-in people only; guests keep the plain sender box. |
