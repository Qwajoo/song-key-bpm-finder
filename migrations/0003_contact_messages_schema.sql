-- 0003_contact_messages_schema — shipsite_contact_messages moves to the
-- platform's standard shape so the owner's inbox reader finds its rows:
-- id "msg_" + 16 hex, the page the form sits on, the message as one JSON
-- payload (name, email, message), created_at. Existing rows are carried over.
CREATE TABLE IF NOT EXISTS shipsite_contact_messages_std (
  id TEXT PRIMARY KEY,
  path TEXT,
  payload TEXT,
  created_at INTEGER NOT NULL
);

INSERT INTO shipsite_contact_messages_std (id, path, payload, created_at)
  SELECT 'msg_' || printf('%016x', id), '/contact/',
         json_object('name', NULL, 'email', email, 'message', message),
         created_at
  FROM shipsite_contact_messages
  WHERE id NOT IN (SELECT CAST(substr(id, 5) AS INTEGER) FROM shipsite_contact_messages_std);

DROP TABLE IF EXISTS shipsite_contact_messages;
ALTER TABLE shipsite_contact_messages_std RENAME TO shipsite_contact_messages;
