-- Road line for map display only (matching still uses the straight route). Filled once per trip by a free routing service when a key is configured.
ALTER TABLE journeys ADD COLUMN road_route jsonb, ADD COLUMN road_tried_at timestamptz;
ALTER TABLE transport_requests ADD COLUMN road_route jsonb, ADD COLUMN road_tried_at timestamptz;
