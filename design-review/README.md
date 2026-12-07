# twiqo UX redesign — review pack (NOTHING here is implemented in the app)

Status: **Batch 1 awaiting your approval.** No production page, style, route or database was changed.

## 1. Page & route inventory (summary — 33 routes captured in `current/`, mobile `_m` and desktop `_d`)
| Area | Routes | Intended user | Purpose | Main problems |
|---|---|---|---|---|
| Home | `/` | everyone | start | 4,600px tall, 74 buttons; Move-only hero; two forms |
| Market | `/market`, `/l/:id`, `/create/listing`, `/saved`, `/orders/:id` | buyer/seller | buy & sell | 12 wrapping pills push products down; lone "Trending" card; no Sell button |
| Move | `/move`, `/new`, `/create/request|journey|service`, `/j/:id`, `/r/:id`, `/s/:id`, `/offers`, `/bookings(/:id)`, `/browse`, `/drivers`, `/driver/go-live` | sender/driver | transport | 3 intents blurred; request form 31 inputs; "Explore" name used for open requests |
| Social | `/clips`, `/circles`, `/c/:slug`, `/post/:id`, `/create/post|clip|story|circle` | everyone | community | hidden behind small header icons |
| Messaging | `/messages(/:id)`, `/notifications` | everyone | talk | header icon only on phone; no bottom-bar badge |
| Profile/settings | `/u/:username`, `/settings/*` (8 pages) | everyone | account | edit-profile page 36 inputs, no sections/progress |
| Business | `/for-business`, `/business/new`, `/b/:slug`, `/ads*`, `/insights` | sellers/movers | grow | scattered entry points |
| Admin | `/admin/*` (21 tabs) | staff | operate | tab overflow; non-admin silently falls to Home |
| Info/other | `/about`, `/help`, `/legal/:doc`, `/search`, `/login`, `/welcome` … | everyone | trust | `/search` finds only people/businesses |

## 2–4. Navigation assessment, audit, top problems
1. Too many entry points (9+ header items on phone, 5 tabs, drawer, desktop From/To/When search).
2. Home does not answer "what can I do here?" (buying is invisible).
3. Search cannot find items or trips.
4. Inconsistent naming (Explore/Browse/Open requests; Circles/Communities).
5. Very long forms with no progressive disclosure (request, edit profile).
6. Social surfaces (Clips, Circles, Businesses) have no home.
7. Phone: Messages not in bottom bar; Me/avatar/drawer overlap.
8. Cards differ per feature (listing, trip, request, delivery).

## 5–6. Proposed navigation & design-system adjustments
See `batch1/00_shell_nav.png`. Bottom bar Home · Market · ＋ · Move · Inbox; top bar logo/search/bell/avatar; Explore on desktop top bar.
Design system: brand brief blue **#246BFD** (app uses #1D5FE6 today — proposal: move to brief), teal #13B9B0, navy #14213D, cloud #F5F8FF, amber #F5A623; one card family with type badge (Item/Trip/Request/Business); chips 36px, buttons 44–46px, inputs 16px; single icon set (outline 1.8px); tagline "Connect. Discover. Move." in header of Welcome/About.

## 7. Production plan
Batch 1 core navigation & discovery (this pack) → 2 Market workflows → 3 Move (landing, request, offer journey, booking) → 4 Social/communities → 5 Messages/profile/settings → 6 Business & admin. Each batch: mockups, before/after, decisions, wait for approval.

## 8. Batch 1 mockups (`batch1/*.png`, source `.html`)
00 shell & navigation · 01 Home · 02 Market landing · 03 Search results · 04 Explore hub.
