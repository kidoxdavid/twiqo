-- Progressive onboarding: what brought the person here, and whether they finished or skipped the first-run steps.
-- Additive. Existing members are marked complete so nobody is pushed through a first run they already passed.
ALTER TABLE users ADD COLUMN onboarding jsonb NOT NULL DEFAULT '{}'::jsonb;
UPDATE users SET onboarding = jsonb_build_object('completed_at', to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'legacy', true);

-- first-party events for the activation funnel
ALTER TABLE analytics_events DROP CONSTRAINT analytics_events_name_check;
ALTER TABLE analytics_events ADD CONSTRAINT analytics_events_name_check
  CHECK (name IN ('view','search','share','contact_click','signup','listing_created','offer_made','order_created','onboarding_step','quote_requested','match_viewed'));
