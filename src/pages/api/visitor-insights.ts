import type { APIRoute } from "astro";
import { isIP } from "node:net";
import { authorize } from "../../lib/dashboard-session";
import {
  database,
  headers,
  idPattern,
  sameOrigin,
} from "../../lib/visitor-dashboard";
export const prerender = false;
const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers });
export const GET: APIRoute = async ({ url, request }) => {
  const denied = await authorize(request);
  if (denied) return denied;
  const sql = database();
  if (!sql) return json({}, 503);
  const from = url.searchParams.get("from") || "",
    to = url.searchParams.get("to") || "";
  const cursor = url.searchParams.get("cursor") || "",
    id = url.searchParams.get("id") || "";
  if (
    ![from, to].every(
      (v) =>
        /^\d{4}-\d{2}-\d{2}$/.test(v) &&
        Number.isFinite(Date.parse(v)) &&
        new Date(v).toISOString().slice(0, 10) === v,
    ) ||
    from > to ||
    (cursor && (!Number.isFinite(Date.parse(cursor)) || !idPattern.test(id)))
  )
    return json({}, 400);
  try {
    const events = await sql`
 SELECT e.id,e.session_id,e.kind,e.path,e.title,e.target,e.country,e.device,e.source,e.channel,e.utm_source,e.utm_medium,e.utm_campaign,
 floor(extract(epoch from e.received_at)*1000)::bigint AS epoch_ms,to_char(e.received_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS stamp,e.confirmed_at,
 CASE WHEN m.seen_at>now()-interval '90 days' THEN host(m.address) END AS ip,
 CASE WHEN m.seen_at>now()-interval '90 days' THEN m.visitor_id END AS visitor,
 m.browser,m.suspect,m.seconds,m.depth,m.specs,m.image_view,m.signals
 FROM visitor_events e LEFT JOIN visitor_page_metrics m ON m.event_id=e.id
 WHERE e.received_at>=${from}::date::timestamp AT TIME ZONE 'Asia/Shanghai'
 AND e.received_at<(${to}::date+1)::timestamp AT TIME ZONE 'Asia/Shanghai'
 AND (nullif(${cursor},'') IS NULL OR (e.received_at,e.id)<(nullif(${cursor},'')::timestamptz,nullif(${id},'')::uuid))
 ORDER BY e.received_at DESC,e.id DESC LIMIT 1001`;
    const rules = cursor
      ? []
      : await sql`SELECT kind,key,value FROM visitor_rules WHERE kind='network' OR changed_at>now()-interval '90 days'`;
    const [coverage] =
      cursor || url.searchParams.get("refresh") === "1"
        ? []
        : await sql`SELECT to_char(min(received_at) AT TIME ZONE 'Asia/Shanghai','YYYY-MM-DD') AS first_day FROM visitor_events`;
    return json({
      firstDay: coverage?.first_day,
      events: events.slice(0, 1000),
      more: events.length > 1000,
      rules,
    });
  } catch {
    return json({}, 503);
  }
};
export const POST: APIRoute = async ({ request }) => {
  const denied = await authorize(request);
  if (denied) return denied;
  if (
    !sameOrigin(request) ||
    !request.headers.get("content-type")?.startsWith("application/json")
  )
    return json({}, 403);
  const sql = database();
  if (!sql) return json({}, 503);
  try {
    const body = await request.text();
    if (body.length > 2048) return json({}, 413);
    const { kind, key, value } = JSON.parse(body);
    if (
      typeof key !== "string" ||
      typeof value !== "string" ||
      value.length > 240
    )
      return json({}, 400);
    if (
      kind === "confirm" &&
      idPattern.test(key) &&
      ["yes", "no"].includes(value)
    ) {
      const [,changed] = await sql.transaction([
        sql`SELECT pg_advisory_xact_lock(746681058)`,
        sql`UPDATE visitor_events SET confirmed_at=CASE WHEN ${value}='yes' THEN coalesce(confirmed_at,now()) ELSE NULL END
 WHERE id=${key} AND kind IN ('whatsapp','email','form') AND NOT EXISTS (SELECT 1 FROM visitor_cases WHERE event_id=visitor_events.id) RETURNING id`
      ]);
      return json({}, changed.length ? 200 : 404);
    }
    if (
      !(
        ((kind === "network" || kind === "note") && isIP(key)) ||
        ((kind === "browser" || kind === "override") && idPattern.test(key))
      ) ||
      (kind === "override" && !/^([0-5])?$/.test(value)) ||
      (["browser", "network"].includes(kind) && !["", "1"].includes(value))
    )
      return json({}, 400);
    if (value === "")
      await sql`DELETE FROM visitor_rules WHERE kind=${kind} AND key=${key}`;
    else
      await sql`INSERT INTO visitor_rules(kind,key,value) VALUES(${kind},${key},${value})
 ON CONFLICT(kind,key) DO UPDATE SET value=excluded.value,changed_at=now()`;
    return json({ ok: true });
  } catch {
    return json({}, 503);
  }
};
