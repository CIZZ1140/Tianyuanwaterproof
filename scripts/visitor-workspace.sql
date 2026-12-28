-- Keep team login tokens out of the V3 administrator session table, even on rollback.
CREATE TABLE IF NOT EXISTS dashboard_sales (
  id uuid PRIMARY KEY,
  username text NOT NULL UNIQUE,
  name text NOT NULL,
  password_hash text NOT NULL,
  must_change boolean NOT NULL DEFAULT true,
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_login timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS dashboard_sales_sessions (
  token_hash text PRIMARY KEY,
  staff_id uuid NOT NULL REFERENCES dashboard_sales(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS dashboard_sales_session_staff ON dashboard_sales_sessions(staff_id);
ALTER TABLE visitor_cases ADD COLUMN IF NOT EXISTS assigned_to uuid REFERENCES dashboard_sales(id);
CREATE INDEX IF NOT EXISTS visitor_cases_assigned ON visitor_cases(assigned_to,updated_at DESC);
ALTER TABLE visitor_revisions ADD COLUMN IF NOT EXISTS actor text NOT NULL DEFAULT 'legacy';
ALTER TABLE visitor_revisions ADD COLUMN IF NOT EXISTS action text NOT NULL DEFAULT 'save';
CREATE TABLE IF NOT EXISTS dashboard_staff_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  staff_id uuid NOT NULL REFERENCES dashboard_sales(id),
  actor text NOT NULL,
  action text NOT NULL,
  changed_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON dashboard_sales,dashboard_sales_sessions,dashboard_staff_log FROM PUBLIC;
CREATE INDEX IF NOT EXISTS visitor_contact_kind_time ON visitor_events(kind,received_at DESC)
  WHERE kind IN ('form','email','whatsapp');
CREATE OR REPLACE VIEW visitor_contact_pool AS
SELECT e.id,e.received_at,e.confirmed_at,e.country,e.path,e.kind,
  coalesce((SELECT r.value IN ('1','2','3','4') FROM visitor_rules r
    WHERE r.kind='override' AND r.key=e.session_id::text),
    EXISTS(SELECT 1 FROM visitor_events p LEFT JOIN visitor_page_metrics m ON m.event_id=p.id
      WHERE p.session_id=e.session_id AND p.kind='page' AND
        (m.suspect OR p.utm_source IN ('qa_visit_v2','qa_scroll_73') OR
          EXISTS(SELECT 1 FROM visitor_rules n WHERE n.kind='network' AND n.key=host(m.address)) OR
          EXISTS(SELECT 1 FROM visitor_rules b WHERE b.kind='browser' AND b.key=m.visitor_id::text)))) AS excluded
FROM visitor_events e WHERE e.kind IN ('form','email','whatsapp');
CREATE TABLE IF NOT EXISTS dashboard_google_states (
  digest text PRIMARY KEY,
  source text NOT NULL UNIQUE CHECK(source IN ('ga4','gsc','gmail')),
  session_hash text NOT NULL REFERENCES dashboard_sessions(token_hash) ON DELETE CASCADE,
  target text NOT NULL,
  hint text NOT NULL,
  verifier text NOT NULL,
  expires_at timestamptz NOT NULL,
  used boolean NOT NULL DEFAULT false
);
CREATE TABLE IF NOT EXISTS dashboard_connections (
  source text PRIMARY KEY CHECK(source IN ('ga4','gsc','gmail')),
  target text NOT NULL,
  hint text NOT NULL,
  encrypted_token text,
  linked_at timestamptz,
  next_run timestamptz,
  last_attempt timestamptz,
  last_success timestamptz,
  lease uuid,
  lease_until timestamptz,
  error text,
  summary jsonb
);
CREATE TABLE IF NOT EXISTS visitor_report_days (
  source text NOT NULL CHECK(source IN ('ga4','gsc')),
  target text NOT NULL,
  report_day date NOT NULL,
  payload jsonb NOT NULL,
  checked_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(source,target,report_day)
);
CREATE TABLE IF NOT EXISTS visitor_mail_checks (
  event_id uuid PRIMARY KEY REFERENCES visitor_events(id) ON DELETE CASCADE,
  result text NOT NULL CHECK(result IN ('received','filtered','ambiguous','unmatched')),
  checked_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS dashboard_sync_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  source text NOT NULL,
  state text NOT NULL,
  detail jsonb,
  saved_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON visitor_contact_pool,dashboard_google_states,dashboard_connections,visitor_report_days,
  visitor_mail_checks,dashboard_sync_log FROM PUBLIC;
