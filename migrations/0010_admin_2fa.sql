-- Two-step verification for the admin (an authenticator app code after the password), switched on from Réglages.
-- secret: the shared TOTP key (base32). last_step: the 30-second step of the last code accepted, so a code
-- can't be used twice. env_fp: fingerprint of the ADMIN_PASSWORD secret when it was switched on; changing that
-- secret in Cloudflare turns two-step verification off (the way back in after losing the phone).
CREATE TABLE admin_2fa (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  secret TEXT NOT NULL,
  env_fp TEXT NOT NULL,
  last_step INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
