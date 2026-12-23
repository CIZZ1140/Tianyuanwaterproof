CREATE TABLE IF NOT EXISTS visitor_page_metrics (
 event_id uuid PRIMARY KEY REFERENCES visitor_events(id) ON DELETE CASCADE,
 visitor_id uuid,
 address inet,
 browser text NOT NULL,
 suspect boolean NOT NULL,
 seconds int,
 depth int,
 specs boolean NOT NULL DEFAULT false,
 image_view boolean NOT NULL DEFAULT false,
 seen_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz
);
CREATE INDEX IF NOT EXISTS visitor_metric_address ON visitor_page_metrics(address,seen_at);
CREATE INDEX IF NOT EXISTS visitor_metric_visitor ON visitor_page_metrics(visitor_id,seen_at);
CREATE INDEX IF NOT EXISTS visitor_metric_expiry ON visitor_page_metrics(seen_at) WHERE address IS NOT NULL OR visitor_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS visitor_rules (
 kind text NOT NULL,
 key text NOT NULL,
 value text NOT NULL,
 changed_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(kind,key)
);

CREATE TABLE IF NOT EXISTS dashboard_art (
 digest text PRIMARY KEY,
 content text NOT NULL
);
REVOKE ALL ON dashboard_art FROM PUBLIC;
