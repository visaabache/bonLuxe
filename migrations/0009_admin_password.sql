-- Admin password changed from the admin's Réglages page. Only a salted PBKDF2 hash is kept.
-- env_fp is a fingerprint of the ADMIN_PASSWORD secret at the time of the change: if that secret is later
-- changed in Cloudflare (the "forgot password" way back in), this row is ignored and the secret works again.
CREATE TABLE admin_auth (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  hash TEXT NOT NULL,
  env_fp TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
