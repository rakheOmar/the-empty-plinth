CREATE TABLE IF NOT EXISTS tracker_events (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  timestamp TEXT NOT NULL,
  referrer_host TEXT NOT NULL DEFAULT '',
  landing_path TEXT NOT NULL DEFAULT '/',
  query_flags TEXT NOT NULL DEFAULT '[]',
  locale TEXT NOT NULL DEFAULT '',
  timezone TEXT NOT NULL DEFAULT '',
  viewport_w INTEGER,
  viewport_h INTEGER,
  country TEXT NOT NULL DEFAULT '',
  region TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  payload_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_tracker_session ON tracker_events(session_id);
CREATE INDEX IF NOT EXISTS idx_tracker_type ON tracker_events(event_type);
CREATE INDEX IF NOT EXISTS idx_tracker_country ON tracker_events(country);
CREATE INDEX IF NOT EXISTS idx_tracker_created ON tracker_events(created_at DESC);
