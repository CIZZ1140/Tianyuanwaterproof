import { randomUUID } from "node:crypto";
import { collectReport, readMessages, sources } from "./visitor-google.mjs";
import { dayAfter, periodDays, summarize } from "./visitor-report.mjs";
import { refreshedClient, SyncFailure, configured, type DB, type Source } from "./visitor-connection";

export const reportEnd = () => dayAfter(new Date().toISOString().slice(0, 10), -3);
type Lease = {
  source: Source;
  target: string;
  lease: string;
  encrypted_token: string;
  last_success: string | null;
};
type Summary = Record<string, string | number | null>;

async function reportJob(sql: DB, job: Lease, manual: boolean) {
  const { source, target, lease } = job;
  const client = await refreshedClient(source, target, job.encrypted_token);
  const to = reportEnd();
  // Refresh corrections from the last week and catch up missed runs, up to the 56-day comparison window.
  const earliest = dayAfter(to, -55);
  const previous = job.last_success
    ? dayAfter(new Date(job.last_success).toISOString().slice(0, 10), -10)
    : earliest;
  const from = manual || previous < earliest || previous > to ? earliest : previous;
  const rows = await collectReport(source, target, { from, to }, client);
  const measured = rows.filter((row) => row.metrics !== null);
  const summary: Summary = {
    from,
    to,
    days: measured.length,
    total: rows.length,
    through: measured.at(-1)?.date || null,
  };
  const [, saved] = await sql.transaction([
    sql`SELECT 1 FROM dashboard_connections WHERE source=${source} AND lease=${lease} FOR UPDATE`,
    sql`INSERT INTO visitor_report_days AS old(source,target,report_day,payload)
        SELECT ${source},${target},(entry->>'date')::date,entry
        FROM jsonb_array_elements(${JSON.stringify(rows)}::jsonb) entry
        WHERE EXISTS(SELECT 1 FROM dashboard_connections WHERE source=${source} AND lease=${lease})
        ON CONFLICT(source,target,report_day) DO UPDATE SET
          payload=CASE WHEN excluded.payload->'metrics'='null'::jsonb AND old.payload->'metrics'<>'null'::jsonb
            THEN jsonb_set(old.payload,'{flags}',((old.payload->'flags')-'stale'::text)||'["stale"]'::jsonb)
            ELSE excluded.payload END,checked_at=now() RETURNING report_day`,
    sql`DELETE FROM visitor_report_days WHERE report_day<current_date-400`,
  ]);
  if (!saved.length) throw new SyncFailure("superseded");
  return summary;
}
async function mailJob(sql: DB, job: Lease) {
  const client = await refreshedClient("gmail", job.target, job.encrypted_token);
  const pending = await sql`SELECT e.id,e.kind,e.received_at FROM visitor_contact_pool e
      LEFT JOIN visitor_cases c ON e.id=c.source_event LEFT JOIN visitor_mail_checks m ON m.event_id=e.id
      WHERE e.kind IN ('form','email') AND NOT e.excluded AND e.received_at>now()-interval '30 days'
        AND e.confirmed_at IS NULL AND coalesce(c.data->>'receipt','pending')='pending'
        AND NOT EXISTS (SELECT 1 FROM visitor_revisions r WHERE r.kind='case' AND r.id=e.id AND r.data->>'receipt'<>'pending')
      ORDER BY m.checked_at ASC NULLS FIRST,e.received_at DESC LIMIT 48`;
  const checks = await readMessages(pending, client);
  const empty = JSON.stringify({
    stage: "review",
    currency: "USD",
    owner: "",
    parent: "",
    note: "",
    reason: "",
    paid: "",
    quote: "",
    product: "",
    next: "",
    review: "",
  });
  // Re-check the lease, live receipt and revision history after the network request.
  const [, , recorded] = await sql.transaction([
    sql`SELECT pg_advisory_xact_lock(746681058)`,
    sql`SELECT 1 FROM dashboard_connections WHERE source='gmail' AND lease=${job.lease} FOR UPDATE`,
    sql`WITH checked AS (
      INSERT INTO visitor_mail_checks(event_id,result)
      SELECT e.id,m.result FROM jsonb_to_recordset(${JSON.stringify(checks)}::jsonb) AS m(id uuid,result text)
        JOIN visitor_contact_pool e ON e.id=m.id LEFT JOIN visitor_cases c ON c.source_event=e.id
      WHERE NOT e.excluded AND e.kind IN ('form','email') AND e.confirmed_at IS NULL
        AND coalesce(c.data->>'receipt','pending')='pending'
        AND NOT EXISTS (SELECT 1 FROM visitor_revisions r WHERE r.kind='case' AND r.id=e.id AND r.data->>'receipt'<>'pending')
        AND EXISTS(SELECT 1 FROM dashboard_connections WHERE source='gmail' AND lease=${job.lease})
      ON CONFLICT(event_id) DO UPDATE SET result=excluded.result,checked_at=now() RETURNING event_id,result
    ), changed AS (
      INSERT INTO visitor_cases AS c(event_id,source_event,data)
      SELECT event_id,event_id,${empty}::jsonb||jsonb_build_object('receipt',result) FROM checked
        WHERE result IN ('received','filtered')
      ON CONFLICT(event_id) DO UPDATE SET data=c.data||jsonb_build_object('receipt',excluded.data->>'receipt','review',''::text),
        revision=c.revision+1,updated_at=now() WHERE c.data->>'receipt'='pending'
      RETURNING event_id,revision,data
    ), audit AS (
      INSERT INTO visitor_revisions(kind,id,revision,data,actor,action)
        SELECT 'case',event_id,revision,data,'gmail','verify' FROM changed
    ), confirmed AS (
      UPDATE visitor_events SET confirmed_at=now()
      WHERE id IN (SELECT event_id FROM changed WHERE data->>'receipt'='received')
    ) SELECT result FROM checked`,
  ]);
  const count = (key: string) => recorded.filter((r) => r.result === key).length;
  return {
    checked: recorded.length,
    received: count("received"),
    filtered: count("filtered"),
    ambiguous: count("ambiguous"),
    unmatched: count("unmatched"),
  };
}
function errorCode(error: unknown) {
  if (error instanceof SyncFailure) return error.message;
  if (error instanceof Error && ["TimeoutError", "AbortError"].includes(error.name)) return "timeout";
  return "unavailable";
}

export async function synchronize(sql: DB, source?: Source) {
  if (!configured()) return { state: "unconfigured" };
  const [claim] = await sql`WITH eligible AS (
    SELECT source FROM dashboard_connections WHERE encrypted_token IS NOT NULL AND
      (lease_until IS NULL OR lease_until<=now()) AND
      (CASE WHEN ${source || null}::text IS NULL THEN next_run<=now()
        ELSE source=${source || null}::text AND (last_attempt IS NULL OR last_attempt<now()-interval '30 seconds') END)
    ORDER BY next_run,source LIMIT 1 FOR UPDATE SKIP LOCKED
  ) UPDATE dashboard_connections d SET lease=${randomUUID()},lease_until=now()+interval '75 seconds',last_attempt=now()
    FROM eligible e WHERE d.source=e.source RETURNING d.source,d.target,d.lease,d.encrypted_token,d.last_success`;
  if (!claim) {
    if (!source) return { state: "idle" };
    const active =
      await sql`SELECT 1 FROM dashboard_connections WHERE source=${source} AND encrypted_token IS NOT NULL`;
    return { state: active.length ? "busy" : "unlinked" };
  }
  const job = claim as Lease;
  let summary: Summary | null = null,
    error: string | null = null;
  try {
    summary = job.source === "gmail" ? await mailJob(sql, job) : await reportJob(sql, job, !!source);
  } catch (e) {
    error = errorCode(e);
  }
  const delay = error
    ? ["auth", "permission", "key", "account", "target"].includes(error)
      ? 43200
      : error === "quota"
        ? 3600
        : 900
    : job.source === "gmail"
      ? 600
      : 43200;
  const result = await sql`WITH done AS (
      UPDATE dashboard_connections SET lease=NULL,lease_until=NULL,error=${error},
        next_run=now()+${delay}::int*interval '1 second',
        last_success=CASE WHEN ${!error}::boolean THEN now() ELSE last_success END,
        summary=CASE WHEN ${!error}::boolean THEN ${JSON.stringify(summary)}::jsonb ELSE summary END
      WHERE source=${job.source} AND lease=${job.lease} RETURNING source
    ), cleanup AS (DELETE FROM dashboard_sync_log WHERE saved_at<now()-interval '90 days')
    INSERT INTO dashboard_sync_log(source,state,detail) SELECT source,${error ? "error" : "ok"},
      ${JSON.stringify(error ? { error } : summary)}::jsonb FROM done RETURNING id`;
  if (!result.length) return { state: "superseded" };
  return { state: error ? "error" : "ok", source: job.source, error, summary };
}

export async function status(sql: DB) {
  const [rows, log] = await sql.transaction([
    sql`SELECT source,hint,encrypted_token IS NOT NULL AS connected,last_attempt,last_success,
      coalesce(lease_until>now(),false) AS busy,error,next_run,summary FROM dashboard_connections`,
    sql`SELECT source,state,detail,saved_at FROM dashboard_sync_log ORDER BY id DESC LIMIT 30`,
  ]);
  return {
    configured: configured(),
    sources: sources.map(
      (source) => rows.find((r) => r.source === source) || { source, connected: false },
    ),
    log,
  };
}
export async function reports(sql: DB, days: number, to: string = reportEnd()) {
  const from = dayAfter(to, -days + 1),
    start = dayAfter(from, -days);
  const [items, connections, business] = await sql.transaction([
    sql`SELECT d.source,d.target,d.payload FROM visitor_report_days d
      JOIN dashboard_connections c USING(source,target) WHERE d.report_day BETWEEN ${start}::date AND ${to}::date`,
    sql`SELECT c.source,c.target,c.hint,c.encrypted_token IS NOT NULL AS connected,c.last_success,c.error,
          coverage.first_day,coverage.last_day
      FROM dashboard_connections c CROSS JOIN LATERAL (
        SELECT to_char(min(d.report_day),'YYYY-MM-DD') AS first_day,
               to_char(max(d.report_day),'YYYY-MM-DD') AS last_day
        FROM visitor_report_days d WHERE d.source=c.source AND d.target=c.target
          AND d.payload->'metrics'<>'null'::jsonb
      ) coverage WHERE c.source IN ('ga4','gsc')`,
    sql`SELECT c.data->>'product' AS path,count(*)::int AS registered,
       (count(*) FILTER (WHERE c.data->>'stage' IN ('valid','quoted','won','lost')))::int AS valid,
       (count(*) FILTER (WHERE c.data->>'stage'='quoted'))::int AS quoted,
       (count(*) FILTER (WHERE c.data->>'stage'='won'))::int AS won
       FROM visitor_cases c LEFT JOIN visitor_contact_pool e ON e.id=c.source_event
       WHERE c.parent_id IS NULL AND NOT coalesce(e.excluded,false) AND coalesce(c.data->>'product','')<>''
       AND coalesce(e.received_at,c.manual_at)>=${from + "T00:00:00+08:00"}::timestamptz
       AND coalesce(e.received_at,c.manual_at)<${dayAfter(to, 1) + "T00:00:00+08:00"}::timestamptz
       GROUP BY c.data->>'product'`,
  ]);
  const report = (source: string) => {
    const connection = connections.find((c) => c.source === source);
    const rows = items
      .filter((r) => r.source === source && r.target === connection?.target)
      .map((r) => r.payload);
    return {
      connection: connection || { connected: false },
      current: summarize(source, rows, { from, to }),
      previous: summarize(source, rows, { from: start, to: dayAfter(from, -1) }),
    };
  };
  return { through: reportEnd(), reports: { ga4: report("ga4"), gsc: report("gsc") }, business };
}
export async function searchPage(sql: DB, path: string, from: string, to: string) {
  if (periodDays(from, to).length > 90) throw new Error("period");
  const rows =
    await sql`SELECT d.payload FROM visitor_report_days d JOIN dashboard_connections c USING(source,target)
    WHERE d.source='gsc' AND d.report_day BETWEEN ${from}::date AND ${to}::date`;
  const { metrics, days, total, complete, flags, zone } = summarize(
    "gsc",
    rows.map((r) => r.payload),
    { from, to },
    path,
  );
  return { path, from, to, metrics, days, total, complete, flags, zone };
}
