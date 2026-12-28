-- Cloudflare gives every address in small letters, and one typed in another way would find no way in.
UPDATE OR IGNORE people SET email = lower(email);

-- Only the people of this list can open Studio. Whoever has written so far stays on it.
INSERT OR IGNORE INTO people (email, role)
SELECT DISTINCT author, 'editor' FROM revisions WHERE author LIKE '%_@_%';

-- Somebody who is switched off cannot open Studio, and keeps the name under the lessons.
ALTER TABLE people ADD COLUMN is_off INTEGER NOT NULL DEFAULT 0;

-- When somebody last had Studio open, in milliseconds. It stays empty until they come for the first time.
ALTER TABLE people ADD COLUMN seen INTEGER;

UPDATE people SET seen = (
  SELECT CAST(strftime('%s', max(created)) AS INTEGER) * 1000 FROM revisions WHERE author = people.email
);

-- What somebody chose for their own Studio, which they find again on every computer.
ALTER TABLE people ADD COLUMN preferences TEXT NOT NULL DEFAULT '{}';
