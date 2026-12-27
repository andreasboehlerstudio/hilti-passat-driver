CREATE TABLE IF NOT EXISTS scores (
  player TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  score TEXT NOT NULL,
  distance INTEGER NOT NULL,
  speed INTEGER NOT NULL,
  ticks INTEGER
);

CREATE TABLE IF NOT EXISTS replay_checks (
  cursor TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  replay TEXT NOT NULL,
  progress TEXT NOT NULL,
  tick INTEGER NOT NULL,
  expires INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS replay_expiration ON replay_checks(expires);
