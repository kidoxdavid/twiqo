-- Drivers who keep senders posted: sender's "kept you updated?" answer, reminder bookkeeping, thresholds as editable settings.
ALTER TABLE reviews ADD COLUMN kept_updated text CHECK (kept_updated IN ('yes','some','no'));
ALTER TABLE bookings ADD COLUMN update_nudges int NOT NULL DEFAULT 0;
ALTER TABLE bookings ADD COLUMN last_nudge_at timestamptz;

INSERT INTO platform_settings(key, value, description) VALUES
 ('updates.badge_min_deliveries', '3', 'Completed deliveries in the window needed for the "Keeps you posted" badge'),
 ('updates.badge_window_days', '90', 'Look-back window in days for the badge'),
 ('updates.badge_min_share', '0.8', 'Share of those deliveries that must have enough updates (0 to 1)'),
 ('updates.min_per_delivery', '2', 'Driver posts (start, note or photo) that count as a kept-posted delivery'),
 ('updates.nudge_after_minutes', '45', 'Minutes without a driver update before the first reminder'),
 ('updates.nudge_gap_minutes', '90', 'Minutes between later reminders'),
 ('updates.nudge_max', '2', 'Most reminders per delivery'),
 ('updates.quiet_start_hour', '22', 'No reminders from this local hour (24h)'),
 ('updates.quiet_end_hour', '7', 'Reminders resume at this local hour (24h)'),
 ('updates.timezone', '"America/Toronto"', 'Time zone used for quiet hours'),
 ('updates.comm_min_answers', '3', 'Sender answers needed before a communication score is shown')
ON CONFLICT DO NOTHING;
