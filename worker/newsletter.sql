-- This schema belongs in hpd-newsletter only. No public read route.
CREATE TABLE IF NOT EXISTS subscribers (
  email TEXT PRIMARY KEY NOT NULL,
  token TEXT NOT NULL UNIQUE,
  requested_at INTEGER NOT NULL DEFAULT (unixepoch()),
  consent_version TEXT NOT NULL DEFAULT 'hpd-v1',
  sent_at INTEGER,
  confirmed_at INTEGER,
  welcomed_at INTEGER,
  notified_at INTEGER,
  retry_at INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS signup_queue ON subscribers(confirmed_at,sent_at,retry_at);
CREATE TABLE IF NOT EXISTS campaigns (
  id INTEGER PRIMARY KEY,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  scheduled_at INTEGER NOT NULL,
  approved_at INTEGER NOT NULL DEFAULT (unixepoch()),
  closed_at INTEGER
);
CREATE TABLE IF NOT EXISTS deliveries (
  campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  email TEXT NOT NULL REFERENCES subscribers(email) ON DELETE CASCADE,
  sent_at INTEGER,
  retry_at INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(campaign_id,email)
);
CREATE TABLE IF NOT EXISTS quota (
  day TEXT PRIMARY KEY,
  used INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sender (
  id INTEGER PRIMARY KEY CHECK(id=1),
  name TEXT NOT NULL,
  email TEXT NOT NULL
);
INSERT OR IGNORE INTO sender(id,name,email) VALUES(1,'Andreas Boehler Studio','support@andreasboehler.com');
