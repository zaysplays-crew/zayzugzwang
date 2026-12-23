-- A row here means the member proved they own the account.
CREATE TABLE links (
  discord_user_id TEXT PRIMARY KEY,
  chess_username  TEXT NOT NULL UNIQUE,
  verified_at     INTEGER NOT NULL
);

-- Links waiting for proof. Several members may try the same username.
CREATE TABLE pending (
  discord_user_id TEXT PRIMARY KEY,
  chess_username  TEXT NOT NULL,
  code            TEXT NOT NULL,
  expires_at      INTEGER NOT NULL,
  last_checked_at INTEGER NOT NULL DEFAULT 0
);

-- Trimmed Chess.com answers, for linked accounts only.
CREATE TABLE cache (
  chess_username TEXT NOT NULL,
  endpoint       TEXT NOT NULL,
  body           TEXT NOT NULL,
  etag           TEXT,
  fetched_at     INTEGER NOT NULL,
  PRIMARY KEY (chess_username, endpoint)
);

-- One row that makes all Worker invocations take turns calling Chess.com.
CREATE TABLE api_gate (
  id            INTEGER PRIMARY KEY CHECK (id = 1),
  lease_token   TEXT NOT NULL DEFAULT '',
  lease_until   INTEGER NOT NULL DEFAULT 0,
  blocked_until INTEGER NOT NULL DEFAULT 0
);
INSERT INTO api_gate (id) VALUES (1);
