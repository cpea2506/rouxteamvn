-- What the people in Studio want to get done, which all of them see.
CREATE TABLE tasks (
  id INTEGER PRIMARY KEY,
  -- The lesson it is about, or empty.
  path TEXT NOT NULL,
  text TEXT NOT NULL,
  author TEXT NOT NULL,
  created INTEGER NOT NULL,
  is_done INTEGER NOT NULL DEFAULT 0
);

-- Every open Studio asks again and again how many are left.
CREATE INDEX open_tasks ON tasks (id) WHERE is_done = 0;
