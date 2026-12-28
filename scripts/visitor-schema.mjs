import { readFile } from "node:fs/promises";

export async function applyVisitorSchema(sql, production) {
  const schema = await readFile(new URL("./visitor-dashboard.sql", import.meta.url), "utf8");
  const metrics = await readFile(new URL("./visitor-v2.sql", import.meta.url), "utf8");
  const operations = await readFile(new URL("./visitor-operations.sql", import.meta.url), "utf8");
  const workspace = await readFile(new URL("./visitor-workspace.sql", import.meta.url), "utf8");
  const statements = [schema, metrics, operations, workspace]
    .join("\n;")
    .split(";")
    .map((statement) => statement.trim())
    .filter(Boolean);
  await sql.transaction([
    sql`SELECT pg_advisory_xact_lock(746681057)`,
    ...statements.map((statement) => sql.query(statement)),
    // One pre-upgrade recovery copy. No login tokens or dashboard passwords.
    ...(production
      ? [
          sql`CREATE TABLE IF NOT EXISTS visitor_before_v2 AS TABLE visitor_events`,
          sql`REVOKE ALL ON visitor_before_v2 FROM PUBLIC`,
          sql`CREATE TABLE IF NOT EXISTS visitor_before_v3 AS SELECT id, confirmed_at FROM visitor_events WHERE kind IN ('form','email','whatsapp')`,
          sql`REVOKE ALL ON visitor_before_v3 FROM PUBLIC`,
          sql`CREATE TABLE IF NOT EXISTS visitor_before_v4 AS SELECT coalesce(c.event_id,e.id) AS id,c.source_event,
            c.manual_kind,c.manual_at,c.revision,c.data,c.parent_id,c.updated_at,e.confirmed_at
            FROM visitor_cases c FULL JOIN visitor_events e ON e.id=c.source_event
            WHERE e.kind IN ('form','email','whatsapp') OR c.manual_kind IS NOT NULL`,
          sql`REVOKE ALL ON visitor_before_v4 FROM PUBLIC`,
        ]
      : []),
  ]);
}
