# Plan: pay at confirmation, release to the driver after delivery

Status: BUILT (backend, tests and booking page). Admin "Funds held" screen in the web app still to do. Mockups: `docs/mockups/pay_hold.png`.

## What changes for people

| Moment | Today | Proposed |
|---|---|---|
| Booking confirmed | Sender may pay by card any time (optional). Driver is paid instantly, minus twiqo's fee. | Sender pays by card now. The money goes to twiqo. The driver sees "Paid by sender" and knows it is real. |
| Pickup | Pickup code works regardless of payment. | Pickup code is shown to the sender once the card payment succeeds (paying outside twiqo stays possible, but then twiqo does not handle the money at all). |
| Delivery | Driver enters the delivery code. | Same. |
| After delivery | Nothing about money. | Sender taps "All good" and the driver is paid. If the sender does nothing, the driver is paid automatically 48 hours after delivery. |
| Problem | Refund pulls money back from the driver. | "Report a problem" before release stops the payout and opens a dispute. Staff decide: refund the sender, or release to the driver, or split. |

## How it works with Stripe (technical)

Today: Stripe "destination charges". Money is split at payment time. twiqo never holds it.

Proposed: Stripe "separate charges and transfers" (a standard Connect marketplace pattern).

1. Sender pays. A PaymentIntent is created on twiqo's account, tagged with a `transfer_group` for the booking. No `transfer_data`.
2. Money sits in twiqo's Stripe balance. The row in `payments` gets `funds_flow = 'held'`.
3. Release: `transfers.create` to the driver's connected account for (amount - twiqo fee), using `source_transaction` (the charge) and the same `transfer_group`. The fee stays with twiqo. `released_at` and `transfer_id` are saved.
4. Refund before release: plain refund of the charge. No transfer to reverse. Simple.
5. Refund after release: refund with `reverse_transfer` (the existing path).
6. Chargebacks while held: twiqo's balance takes the hit and the booking payout is blocked. After release the existing dispute path applies.

## Database changes (migration 022)

- `payments.funds_flow text NOT NULL DEFAULT 'direct' CHECK (funds_flow IN ('direct','held'))`. Old payments and Market orders stay `direct`.
- `payments.transfer_id text`, `payments.released_at timestamptz`, `payments.release_due_at timestamptz`, `payments.hold_reason text`.
- Booking: `payment_status` gets new values `held` and `released` (existing: unpaid, paid, partially_refunded, refunded). UI label for `held`: "Paid to twiqo, driver is paid after delivery".

## Code changes (backend)

1. `lib/payments.ts`: provider interface gets `createHeldPayment` (no transfer_data, with transfer_group) and `releaseToPayee` (transfer). Stripe adapter and the fake provider both implement it. The fake provider is used by all tests.
2. `modules/payments.ts`: paying a booking uses the held flow. Webhook `payment_intent.succeeded` marks the booking `held` and reveals the pickup code.
3. `modules/bookings.ts`:
   - `confirm_receipt` (shipper) calls release.
   - A housekeeping job releases held payments where `release_due_at` (delivery time + 48 h) has passed and there is no open dispute or hold.
   - Cancel before pickup: full refund (automatic). Cancel after pickup: goes to staff.
   - Opening a dispute sets `hold_reason` and blocks release.
4. `modules/adminPayments.ts`: a "Funds held" list (amount, booking, due date, hold reason) with buttons Release now and Refund. Staff-only.
5. Settings: `payments.auto_release_hours` (default 48), `payments.require_card_for_pickup_code` (default on).
6. Tests (all against the fake provider): pay then held; pickup code gated; release on receipt; auto release after the due time; dispute blocks release; refund before release; refund after release; transfer uses net amount; double release is impossible (idempotency key per booking).

## Code changes (web)

Mockups only until approved. Screens: Pay now card with price breakdown, shipper timeline (Paid, Picked up, Delivered, Paid out), driver view, delivery confirmation with "All good" and "Report a problem".

## Rules we keep

- No claim of escrow, guarantee, insurance or "protection" anywhere in the app. Wording: "Paid to twiqo. The driver is paid after delivery is confirmed."
- Exact addresses stay private until booking. Unchanged.
- The driver must have finished payout setup before a card payment can start (already enforced).

## Open questions to settle before building

1. Legal: holding a customer's money for a few days before paying the driver. Ask your lawyer and Stripe whether twiqo needs anything extra (for example registration for handling funds in Canada). Add to the lawyer-review list. The Stripe model above is the one Stripe documents for marketplaces, but it is your decision to take on.
2. Market item orders (sofa, tires): keep them as they are now (instant split), or move them to the same hold-then-release flow later. Recommendation: transport first, then decide.
3. Auto-release time: 48 hours proposed.
4. Pickup code gating: proposed on, so the driver never carries something unpaid. A sender who pays outside twiqo can still use the app, but twiqo takes no fee and does no money handling.

## Build order and size

1. Migration + provider (fake first, Stripe adapter) + tests. About one working session.
2. Booking hooks, job, refunds, disputes + tests.
3. Web screens (after mockup approval).
4. Admin "Funds held" screen.
5. Run `stripe:check` with the test keys on the droplet, then one full test delivery in Stripe test mode, then update the terms and the checklist.
