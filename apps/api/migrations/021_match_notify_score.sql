-- Match notifications (both directions) only go out for strong matches; staff can change this number.
INSERT INTO platform_settings(key, value, description) VALUES ('transport.match_notify_score','80','Minimum match score (0-100) to notify a driver or sender about a match')
ON CONFLICT (key) DO NOTHING;
