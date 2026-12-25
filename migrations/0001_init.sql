-- 0001_init — the site's own D1 schema (.shipsite/plan/backend-contract.md):
-- users, sessions, plans, orders, shipsite_contact_messages, plus the
-- measurement table shipsite_events. No audio or uploaded file ever lands here
-- (no R2, KV or Durable Object: audio never uploads).
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  google_sub TEXT UNIQUE,
  email TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  plan_id TEXT NOT NULL,
  provider_ref TEXT,
  status TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS plans (
  plan_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  price_cents INTEGER NOT NULL,
  billing_period TEXT NOT NULL,
  entitlements_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS shipsite_contact_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  message TEXT NOT NULL,
  email TEXT,
  ip_hash TEXT,
  created_at INTEGER NOT NULL
);

-- The measurement kit's endpoint stores anonymous counts here. sid exists
-- exactly once for a session-measuring site; this site measures aggregate
-- only, so it stays NULL.
CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT,
  props TEXT,
  occurred_at TEXT NOT NULL,
  sid TEXT
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_user_id ON orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_provider_ref ON orders(provider_ref);
CREATE INDEX IF NOT EXISTS idx_shipsite_events_occurred_at ON shipsite_events(occurred_at);

-- Plan catalog for GET /api/pay/plan. Prices are the pricing contract's
-- ($3.99 monthly, $39 yearly, $49 lifetime); nothing charges against them
-- until selling is enabled.
INSERT OR IGNORE INTO plans (plan_id, name, price_cents, billing_period, entitlements_json) VALUES
  ('free', 'Free', 0, 'forever', '{"batch":1,"dj_exports":0,"wav_export":false,"mp3_cap_minutes":10}'),
  ('pro_monthly', 'Pro Monthly', 599, 'month', '{"batch":50,"dj_exports":1,"wav_export":true,"mp3_cap_minutes":null}'),
  ('pro_yearly', 'Pro Yearly', 3900, 'year', '{"batch":50,"dj_exports":1,"wav_export":true,"mp3_cap_minutes":null}'),
  ('pro_lifetime', 'Pro Lifetime', 4900, 'once', '{"batch":50,"dj_exports":1,"wav_export":true,"mp3_cap_minutes":null}');
