import { readFile } from "node:fs/promises";
import { neon } from "@neondatabase/serverless";

if (
  process.env.PUBLIC_VISITOR_DASHBOARD === "true" &&
  process.env.VERCEL === "1"
) {
  const url =
    process.env.VISITOR_DATABASE_URL ||
    process.env.VISITOR_DATABASE_POSTGRES_URL;
  if (!url)
    throw new Error("Visitor dashboard is enabled but has no Neon connection.");
  const sql = neon(url);
  const schema = await readFile(
    new URL("./visitor-dashboard.sql", import.meta.url),
    "utf8",
  );
  const metrics = await readFile(
    new URL("./visitor-v2.sql", import.meta.url),
    "utf8",
  );
  const operations = await readFile(
    new URL("./visitor-operations.sql", import.meta.url),
    "utf8",
  );
  const statements = (schema + "\n;" + metrics + "\n;" + operations)
    .split(";")
    .map((statement) => statement.trim())
    .filter(Boolean);
  await sql.transaction([
    sql`SELECT pg_advisory_xact_lock(746681057)`,
    ...statements.map((statement) => sql.query(statement)),
    // One pre-upgrade recovery copy. No login tokens or dashboard passwords.
    ...(process.env.VERCEL_ENV === "production"
      ? [
          sql`CREATE TABLE IF NOT EXISTS visitor_before_v2 AS TABLE visitor_events`,
          sql`REVOKE ALL ON visitor_before_v2 FROM PUBLIC`,
          sql`CREATE TABLE IF NOT EXISTS visitor_before_v3 AS SELECT id, confirmed_at FROM visitor_events WHERE kind IN ('form','email','whatsapp')`,
          sql`REVOKE ALL ON visitor_before_v3 FROM PUBLIC`,
        ]
      : []),
  ]);
}
