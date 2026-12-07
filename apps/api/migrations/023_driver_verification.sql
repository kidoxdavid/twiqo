-- Drivers must be verified (identity, licence, registration, insurance, payout account) before a trip or service is public.
-- A trip posted early is saved as 'awaiting_verification' and goes live by itself when the last step is done.
ALTER TABLE journeys DROP CONSTRAINT journeys_status_check;
ALTER TABLE journeys ADD CONSTRAINT journeys_status_check CHECK (status IN ('open','full','departed','completed','cancelled','expired','removed','awaiting_verification'));
ALTER TABLE transport_services DROP CONSTRAINT transport_services_status_check;
ALTER TABLE transport_services ADD CONSTRAINT transport_services_status_check CHECK (status IN ('active','paused','removed','awaiting_verification'));

INSERT INTO platform_settings(key,value,description) VALUES ('transport.require_payout_account','true','Drivers need a finished payout account before their trips go live')
ON CONFLICT DO NOTHING;
UPDATE platform_settings SET value='true' WHERE key='transport.require_verified_driver';
UPDATE platform_settings SET value='["drivers_licence","vehicle_registration","insurance"]' WHERE key='transport.required_documents';

-- Trips that are already live stay live (grandfathered); only new postings are held.
