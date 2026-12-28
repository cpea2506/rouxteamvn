-- Each try first takes the old ones away, which would otherwise read the whole table.
CREATE INDEX tries_by_since ON tries (since);
