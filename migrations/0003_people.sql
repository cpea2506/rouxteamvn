-- What others call a person. Readers may see it under a lesson, while an address never leaves Studio.
ALTER TABLE people ADD COLUMN name TEXT NOT NULL DEFAULT '';

-- Who has Studio open right now, once for each tab. A row ages out when its browser is not heard from.
CREATE TABLE presence (
  client TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  path TEXT NOT NULL,
  place TEXT NOT NULL,
  activity TEXT NOT NULL CHECK (activity IN ('editing', 'viewing', 'idle')),
  seen INTEGER NOT NULL
);
