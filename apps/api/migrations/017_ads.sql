-- Movers' ads: prepaid campaigns for trips, delivery services and "I'm free this weekend" posts.
CREATE TABLE ad_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES users(id),
  kind text NOT NULL CHECK (kind IN ('trip','service','availability')),
  journey_id uuid REFERENCES journeys(id),
  service_id uuid REFERENCES transport_services(id),
  headline text NOT NULL CHECK (char_length(headline) BETWEEN 3 AND 60),
  body text NOT NULL DEFAULT '' CHECK (char_length(body) <= 300),
  image_media_id uuid REFERENCES media_assets(id),
  cta text NOT NULL DEFAULT 'message' CHECK (cta IN ('message','view')),
  city text NOT NULL, province char(2),
  area geography(Point,4326) NOT NULL,
  radius_km int NOT NULL CHECK (radius_km BETWEEN 10 AND 100),
  audience text NOT NULL DEFAULT 'nearby' CHECK (audience IN ('nearby','requesters')),
  budget_cents int NOT NULL CHECK (budget_cents >= 100),
  starts_on date NOT NULL, ends_on date NOT NULL CHECK (ends_on >= starts_on),
  status text NOT NULL DEFAULT 'pending_payment' CHECK (status IN ('pending_payment','in_review','active','paused','ended','rejected','canceled')),
  spent_cents numeric(14,4) NOT NULL DEFAULT 0 CHECK (spent_cents >= 0),
  impressions int NOT NULL DEFAULT 0, clicks int NOT NULL DEFAULT 0,
  ended_reason text, rejection_reason text,
  reviewed_by uuid REFERENCES users(id), reviewed_at timestamptz,
  settled_at timestamptz, refunded_cents int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((kind = 'trip' AND journey_id IS NOT NULL) OR (kind = 'service' AND service_id IS NOT NULL) OR kind = 'availability')
);
CREATE INDEX ad_campaigns_owner_idx ON ad_campaigns(owner_id, created_at DESC);
CREATE INDEX ad_campaigns_live_idx ON ad_campaigns(status, starts_on, ends_on);
CREATE INDEX ad_campaigns_area_idx ON ad_campaigns USING gist(area);

CREATE TABLE ad_events (
  id bigserial PRIMARY KEY,
  ad_id uuid NOT NULL REFERENCES ad_campaigns(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('impression','click')),
  viewer_key text NOT NULL,           -- the member's id, or a hash of the visitor's address for guests
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ad_events_dedupe_idx ON ad_events(ad_id, kind, viewer_key, created_at DESC);

-- ads are paid by card like boosts: the platform is the payee
ALTER TABLE payments ADD COLUMN ad_id uuid REFERENCES ad_campaigns(id);
ALTER TABLE payments DROP CONSTRAINT payments_kind_check;
ALTER TABLE payments ADD CONSTRAINT payments_kind_check CHECK (kind IN ('order','booking','boost','ad'));
-- (payments_check is the fee check; the "what is being paid for" check is the auto-named payments_check2)
ALTER TABLE payments DROP CONSTRAINT payments_check2;
ALTER TABLE payments ADD CONSTRAINT payments_subject_check CHECK (
     (kind = 'order' AND order_id IS NOT NULL AND booking_id IS NULL AND boost_id IS NULL AND ad_id IS NULL AND payee_id IS NOT NULL)
  OR (kind = 'booking' AND booking_id IS NOT NULL AND order_id IS NULL AND boost_id IS NULL AND ad_id IS NULL AND payee_id IS NOT NULL)
  OR (kind = 'boost' AND boost_id IS NOT NULL AND order_id IS NULL AND booking_id IS NULL AND ad_id IS NULL AND payee_id IS NULL)
  OR (kind = 'ad' AND ad_id IS NOT NULL AND order_id IS NULL AND booking_id IS NULL AND boost_id IS NULL AND payee_id IS NULL));
CREATE UNIQUE INDEX payments_one_live_ad ON payments(ad_id) WHERE ad_id IS NOT NULL AND status IN ('requires_payment','processing','succeeded','partially_refunded');

INSERT INTO platform_settings(key, value, description) VALUES
 ('ads.enabled', 'true', 'Allow movers to buy ads'),
 ('ads.cpm_cents', '600', 'Price in cents per 1,000 views of a mover ad'),
 ('ads.cpc_cents', '60', 'Price in cents per tap on a mover ad'),
 ('ads.min_budget_cents', '500', 'Smallest ad budget in cents'),
 ('ads.max_budget_cents', '100000', 'Largest ad budget in cents'),
 ('ads.max_days', '31', 'Longest an ad can run')
ON CONFLICT DO NOTHING;
