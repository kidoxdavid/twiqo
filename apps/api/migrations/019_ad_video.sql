-- An ad can carry one short video instead of a photo.
ALTER TABLE ad_campaigns ADD COLUMN video_id uuid REFERENCES videos(id);
ALTER TABLE ad_campaigns ADD CONSTRAINT ad_one_media CHECK (video_id IS NULL OR image_media_id IS NULL);
INSERT INTO platform_settings(key, value, description) VALUES ('ads.video_max_seconds', '30', 'Longest ad video, in seconds'), ('ads.video_max_mb', '100', 'Largest ad video, in MB') ON CONFLICT (key) DO NOTHING;
