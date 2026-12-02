CREATE TABLE links (
  code TEXT PRIMARY KEY,
  url TEXT NOT NULL,
  user_id TEXT REFERENCES user(id) ON DELETE CASCADE, -- NULL = link público
  password_hash TEXT,
  expires_at INTEGER,            -- unix seconds
  clicks INTEGER NOT NULL DEFAULT 0,
  last_click_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX links_user ON links(user_id, created_at DESC);
CREATE TABLE clicks (
  id INTEGER PRIMARY KEY,
  code TEXT NOT NULL REFERENCES links(code) ON DELETE CASCADE,
  at INTEGER NOT NULL DEFAULT (unixepoch()),
  ip_hash TEXT, country TEXT, region TEXT, city TEXT,
  device TEXT, browser TEXT, os TEXT, referer TEXT,
  utm_source TEXT, utm_medium TEXT, utm_campaign TEXT
);
CREATE INDEX clicks_code_at ON clicks(code, at);
CREATE TABLE newsletter (
  email TEXT PRIMARY KEY, source TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
