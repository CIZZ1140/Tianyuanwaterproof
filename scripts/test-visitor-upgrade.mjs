import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { applyVisitorSchema } from "./visitor-schema.mjs";
const { PGlite } = await import(
  process.env.VISITOR_TEST_PGLITE
    ? pathToFileURL(process.env.VISITOR_TEST_PGLITE).href
    : "@electric-sql/pglite"
);
const db = new PGlite();
const sql = (parts) => parts[0];
sql.query = (stmt) => stmt;
sql.transaction = (statements) =>
  db.transaction(async (tx) => {
    for (const stmt of statements) await tx.exec(stmt);
  });
try {
  for (const version of ["dashboard", "v2", "operations"])
    await db.exec(await readFile(new URL("./visitor-" + version + ".sql", import.meta.url), "utf8"));
  const event = randomUUID(),
    free = randomUUID(),
    manual = randomUUID();
  const original = {
    owner: "alpha",
    receipt: "received",
    stage: "quoted",
    quote: "123.45",
    note: "旧代号",
  };
  await db.query(
    "INSERT INTO visitor_events(id,session_id,kind,path,channel,confirmed_at) VALUES($1,gen_random_uuid(),'form','/contact/','direct',now()),($2,gen_random_uuid(),'email','/','direct',NULL),(gen_random_uuid(),gen_random_uuid(),'page','/','direct',NULL)",
    [event, free],
  );
  await db.query(
    "INSERT INTO visitor_cases(event_id,source_event,manual_at,manual_kind,revision,data) VALUES($1,$1,NULL,NULL,4,$3),($2,NULL,now(),'whatsapp',1,$3)",
    [event, manual, JSON.stringify(original)],
  );
  await db.query("INSERT INTO visitor_revisions(kind,id,revision,data) VALUES('case',$1,4,$2)", [
    event,
    JSON.stringify(original),
  ]);
  await db.exec(
    "INSERT INTO dashboard_sessions(token_hash,expires_at) VALUES('legacy-session',now()+interval '2 hours')",
  );
  await applyVisitorSchema(sql, true);
  const run = async (statement) => (await db.query(statement)).rows;
  const backup = await run("SELECT * FROM visitor_before_v4 ORDER BY id");
  assert.equal(backup.length, 3);
  assert.ok(backup.find((r) => r.id === event).confirmed_at);
  assert.equal(backup.find((r) => r.id === manual).manual_kind, "whatsapp");
  assert.equal(backup.find((r) => r.id === free).revision, null);
  assert.equal((await run("SELECT actor FROM visitor_revisions"))[0].actor, "legacy");
  assert.doesNotMatch(JSON.stringify(backup), /token_hash|password|legacy-session/);
  await db.exec("UPDATE visitor_cases SET revision=5 WHERE revision=4");
  await applyVisitorSchema(sql, true);
  assert.deepEqual(await run("SELECT * FROM visitor_before_v4 ORDER BY id"), backup);
  const [row] = await run("SELECT * FROM visitor_cases WHERE revision=5");
  assert.deepEqual(row.data, original);
  assert.equal(row.assigned_to, null);
  assert.equal((await run("SELECT count(*)::int AS n FROM dashboard_sessions"))[0].n, 1);
  assert.equal((await run("SELECT count(*)::int AS n FROM dashboard_sales"))[0].n, 0);
  console.log(
    "PASS V3 upgrade twice, legacy ownership remains unassigned, active sessions, history, snapshot and newer edits preserved",
  );
} finally {
  await db.close();
}
