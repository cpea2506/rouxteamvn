-- What a password is checked against. The password itself never gets here, and nobody can sign in while it is empty.
ALTER TABLE people ADD COLUMN password TEXT NOT NULL DEFAULT '';

-- When the password was set, in milliseconds. Whoever signed in before that has to sign in again.
ALTER TABLE people ADD COLUMN password_set INTEGER NOT NULL DEFAULT 0;

-- Browsers that are signed in, each by a fingerprint of the key in its cookie.
CREATE TABLE sessions (
  key TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  made INTEGER NOT NULL,
  expires INTEGER NOT NULL
);

-- How often somebody tried to sign in lately, by fingerprints of the address and the network.
CREATE TABLE tries (
  who TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  since INTEGER NOT NULL
);
