-- What readers wrote about a page of the site. It asks for no name and no address, and keeps none.
CREATE TABLE reports (
  id INTEGER PRIMARY KEY,
  path TEXT NOT NULL,
  -- The heading or the cube whose link was open, or empty.
  anchor TEXT NOT NULL,
  locale TEXT NOT NULL,
  text TEXT NOT NULL,
  created INTEGER NOT NULL,
  is_done INTEGER NOT NULL DEFAULT 0
);

-- Every open Studio asks again and again how many are left.
CREATE INDEX open_reports ON reports (id) WHERE is_done = 0;
