-- Webhook dedup table for Waffo entitlement grants (idempotent per store+mode+order).
CREATE TABLE IF NOT EXISTS webhook_events (
  id TEXT PRIMARY KEY,
  processed_at TEXT NOT NULL
);
