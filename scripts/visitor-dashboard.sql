CREATE TABLE IF NOT EXISTS visitor_events (
  id uuid PRIMARY KEY,
  session_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('page', 'click', 'whatsapp', 'email', 'form')),
  path text NOT NULL,
  target text NOT NULL DEFAULT '',
  source text NOT NULL DEFAULT '',
  channel text NOT NULL,
  received_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  confirmed_at timestamptz
);

CREATE INDEX IF NOT EXISTS visitor_events_received ON visitor_events (received_at, session_id);
CREATE INDEX IF NOT EXISTS visitor_events_session ON visitor_events (session_id, received_at, id);
ALTER TABLE visitor_events ADD COLUMN IF NOT EXISTS title text NOT NULL DEFAULT '';
ALTER TABLE visitor_events ADD COLUMN IF NOT EXISTS country text NOT NULL DEFAULT '';
ALTER TABLE visitor_events ADD COLUMN IF NOT EXISTS device text NOT NULL DEFAULT '';
ALTER TABLE visitor_events ADD COLUMN IF NOT EXISTS utm_source text NOT NULL DEFAULT '';
ALTER TABLE visitor_events ADD COLUMN IF NOT EXISTS utm_medium text NOT NULL DEFAULT '';
ALTER TABLE visitor_events ADD COLUMN IF NOT EXISTS utm_campaign text NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS dashboard_sessions (
  token_hash text PRIMARY KEY,
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS dashboard_attempts (
  source_hash text PRIMARY KEY,
  attempts integer NOT NULL,
  expires_at timestamptz NOT NULL
);
