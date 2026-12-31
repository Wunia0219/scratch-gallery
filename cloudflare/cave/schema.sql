CREATE TABLE IF NOT EXISTS cave_players(
  id TEXT PRIMARY KEY, name TEXT UNIQUE NOT NULL, salt TEXT NOT NULL, verifier TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0, saved TEXT, updated INTEGER
);
CREATE TABLE IF NOT EXISTS cave_sessions(
  digest TEXT PRIMARY KEY, player TEXT NOT NULL REFERENCES cave_players(id) ON DELETE CASCADE,
  expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS cave_expiry ON cave_sessions(expires);
CREATE TABLE IF NOT EXISTS cave_limits(
  scope TEXT PRIMARY KEY, hits INTEGER NOT NULL, until_ts INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS cave_limit_expiry ON cave_limits(until_ts);
