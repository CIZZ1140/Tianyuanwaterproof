import type { APIRoute } from "astro";
import { authorize } from "../../lib/dashboard-session";
import { database, headers } from "../../lib/visitor-dashboard";
export const prerender = false;

async function readMonitor(sql: NonNullable<ReturnType<typeof database>>) {
  if (process.env.VERCEL || !import.meta.env.DEV) {
    const rows =
      await sql`SELECT payload FROM visitor_monitor_snapshot WHERE singleton`;
    return rows[0]?.payload;
  }
  if (!process.env.LOCALAPPDATA) return;
  const { readFile } = await import("node:fs/promises");
  const { join } = await import("node:path");
  const file = join(
    process.env.LOCALAPPDATA,
    "TianyuanUsage",
    "visitor-monitor-v41.json",
  );
  return JSON.parse(await readFile(file, "utf8"));
}
async function monitor(sql: NonNullable<ReturnType<typeof database>>) {
  try {
    const data = await readMonitor(sql);
    if (!data) return { empty: true };
    const time = (n: number) => {
      if (!Number.isSafeInteger(n) || n < 1 || n > Date.now() + 60000)
        throw Error();
      return n;
    };
    const source = (key: string, keys: string[]) => {
      const item = data[key];
      if (!item) return;
      const values: Record<string, number[]> = {};
      for (const k of keys) {
        const pair = item.values[k];
        if (!pair) continue;
        const [used, limit] = pair;
        if (
          !Number.isFinite(used) ||
          used < 0 ||
          !Number.isFinite(limit) ||
          limit <= 0
        )
          throw Error();
        values[k] = [used, limit];
      }
      return { at: time(item.at), values };
    };
    const hours: Record<string, number[]> = {};
    const ticks = Object.keys(data.hours);
    if (ticks.length > 720) throw Error();
    if (ticks.length) {
      const rows =
        await sql`SELECT to_char(received_at AT TIME ZONE 'Asia/Shanghai','YYYY-MM-DD HH24') AS slot,count(*)::int AS pages
        FROM visitor_events WHERE kind='page' AND received_at>=now()-interval '31 days' GROUP BY 1`;
      const counts = new Map(rows.map((r) => [r.slot, r.pages] as const));
      for (const slot of ticks) {
        const [all, eligible] = data.hours[slot];
        if (
          !/^\d{4}-\d\d-\d\d (?:[01]\d|2[0-3])$/.test(slot) ||
          !Number.isSafeInteger(all) ||
          !Number.isSafeInteger(eligible) ||
          eligible < 0 ||
          all < eligible
        )
          throw Error();
        hours[slot] = [all, eligible, counts.get(slot) ?? 0];
      }
    }
    return {
      at: time(data.at),
      logsAt: data.logsAt ? time(data.logsAt) : null,
      hours,
      failed: ["logs", "vercel", "neon"].filter((k) => data.failed.includes(k)),
      neon: source("neon", ["compute", "storage", "transfer"]),
      vercel: source("vercel", [
        "edge_requests",
        "function_invocations",
        "fluid_cpu_duration",
        "fast_data_transfer",
        "fast_origin_transfer",
        "fluid_duration",
      ]),
    };
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "ENOENT"
      ? { empty: true }
      : { error: true };
  }
}
export const GET: APIRoute = async ({ request }) => {
  const denied = await authorize(request);
  if (denied) return denied;
  const sql = database();
  if (!sql) return new Response(null, { status: 503 });
  try {
    const [days, errors] = await sql.transaction([
      sql`WITH recent AS (
 SELECT e.*,to_char(e.received_at AT TIME ZONE 'Asia/Shanghai','YYYY-MM-DD') AS day,
 m.seconds,m.depth FROM visitor_events e LEFT JOIN visitor_page_metrics m ON m.event_id=e.id
 WHERE e.received_at >= (date_trunc('day',now() AT TIME ZONE 'Asia/Shanghai')-interval '29 days') AT TIME ZONE 'Asia/Shanghai'
 )
 SELECT day,count(*)::int AS events,
 count(*) FILTER(WHERE kind='page')::int AS pages,
 count(*) FILTER(WHERE delivery_retries>0)::int AS recovered,
 coalesce(sum(delivery_duplicates),0)::int AS duplicates,
 count(*) FILTER(WHERE kind='page' AND (seconds IS NULL OR depth IS NULL) AND coalesce(saved_at,received_at)<now()-interval '2 minutes')::int AS missing,
 count(*) FILTER(WHERE kind='page' AND coalesce(saved_at,received_at)<now()-interval '2 minutes')::int AS eligible,
 count(*) FILTER(WHERE kind='click' AND target LIKE 'copy-%')::int AS copies,
 count(*) FILTER(WHERE kind IN ('form','email','whatsapp'))::int AS contacts,
 count(*) FILTER(WHERE kind IN ('form','email','whatsapp') AND NOT EXISTS
   (SELECT 1 FROM visitor_events p WHERE p.session_id=r.session_id AND p.kind='page'))::int AS orphan,
 count(*) FILTER(WHERE saved_at IS NOT NULL)::int AS monitored
 FROM recent r GROUP BY day ORDER BY day DESC`,
      sql`SELECT to_char(bucket AT TIME ZONE 'Asia/Shanghai','YYYY-MM-DD') AS day,reason,sum(hits)::int AS hits
 FROM visitor_delivery_errors WHERE bucket>=now()-interval '30 days' GROUP BY 1,2 ORDER BY 1 DESC`,
    ]);
    return Response.json(
      { days, errors, monitor: await monitor(sql) },
      { headers },
    );
  } catch {
    return new Response(null, { status: 503 });
  }
};
