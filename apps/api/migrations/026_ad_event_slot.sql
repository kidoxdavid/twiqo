-- where an ad was shown (feed / move / home), so advertisers can see "where it showed"
ALTER TABLE ad_events ADD COLUMN slot text;
