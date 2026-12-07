-- Stories can link to a trip or a delivery request as well as an item or business.
ALTER TABLE stories DROP CONSTRAINT IF EXISTS stories_link_type_check;
ALTER TABLE stories ADD CONSTRAINT stories_link_type_check CHECK (link_type IN ('listing','business','journey','transport_request'));
