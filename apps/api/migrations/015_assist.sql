-- Assist: price and category suggestions. Additive only: configurable rules, no schema change.
INSERT INTO platform_settings(key, value, description) VALUES
 ('transport.baseline_cents_per_km', '18', 'Starting rate per km used to suggest a delivery price when there are too few completed bookings to learn from'),
 ('transport.min_fee_cents', '2500', 'Lowest delivery price the suggestion will propose'),
 ('transport.road_factor', '1.2', 'Multiplier from straight-line distance to a likely driving distance'),
 ('assist.min_comparables', '5', 'Fewest comparable bookings or listings needed before a suggestion is based on twiqo history instead of a baseline')
ON CONFLICT (key) DO NOTHING;
