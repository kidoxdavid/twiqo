-- Pay at confirmation, release to the driver after delivery is confirmed.
-- 'direct' = old flow (destination charge, driver paid instantly). 'held' = twiqo's Stripe balance holds it until release.
ALTER TABLE payments
  ADD COLUMN funds_flow text NOT NULL DEFAULT 'direct' CHECK (funds_flow IN ('direct','held')),
  ADD COLUMN transfer_id text,
  ADD COLUMN released_at timestamptz,
  ADD COLUMN hold_reason text;
CREATE INDEX payments_held_idx ON payments(booking_id) WHERE funds_flow = 'held' AND released_at IS NULL;

INSERT INTO platform_settings(key,value,description) VALUES
 ('payments.held_transport','true','Card payments for transport bookings are held by twiqo and released to the driver after delivery is confirmed'),
 ('payments.require_card_for_pickup_code','true','The sender sees the pickup PIN only after paying by card (when the driver can take card payments)')
ON CONFLICT DO NOTHING;
UPDATE platform_settings SET value='48' WHERE key='booking.auto_complete_hours' AND value='72';
