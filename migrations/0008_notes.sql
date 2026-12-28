-- A copy that was on the site is kept for good, while older drafts are cleared away.
ALTER TABLE revisions ADD COLUMN is_kept INTEGER NOT NULL DEFAULT 0;

-- Nothing tells which of the copies so far were on the site, so all of them stay.
UPDATE revisions SET is_kept = 1;

-- What Studio has to remember about itself, such as the day of the last backup.
CREATE TABLE notes (name TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID;

-- Counts as the first day without a backup, or one that never worked would go unseen.
INSERT INTO notes (name, value) VALUES ('watched', date('now'));
