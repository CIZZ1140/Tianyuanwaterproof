ALTER TABLE visitor_page_metrics ADD COLUMN IF NOT EXISTS signals integer;
CREATE TABLE IF NOT EXISTS visitor_cases (
  event_id uuid PRIMARY KEY,
  source_event uuid REFERENCES visitor_events(id),
  manual_kind text CHECK (manual_kind IN ('form','whatsapp','email')),
  manual_at timestamptz,
  CHECK ((source_event IS NOT NULL AND source_event=event_id AND manual_kind IS NULL AND manual_at IS NULL)
      OR (source_event IS NULL AND manual_kind IS NOT NULL AND manual_at IS NOT NULL)),
  parent_id uuid REFERENCES visitor_cases(event_id),
  revision integer NOT NULL DEFAULT 1,
  data jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (event_id <> parent_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS visitor_case_source ON visitor_cases(source_event);
CREATE INDEX IF NOT EXISTS visitor_case_parent ON visitor_cases(parent_id);
CREATE TABLE IF NOT EXISTS visitor_seo (
  id uuid PRIMARY KEY,
  revision integer NOT NULL DEFAULT 1,
  data jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS visitor_revisions (
  kind text NOT NULL,
  id uuid NOT NULL,
  revision integer NOT NULL,
  data jsonb NOT NULL,
  saved_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(kind,id,revision)
);
REVOKE ALL ON visitor_cases, visitor_seo, visitor_revisions FROM PUBLIC;
