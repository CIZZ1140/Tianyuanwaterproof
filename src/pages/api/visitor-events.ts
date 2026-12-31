import { detect, ipFrom, metrics } from "../../lib/visitor-v2.mjs";
import { validTarget } from "../../lib/whatsapp.mjs";
import type { APIRoute } from "astro";
import { campaignTag } from "../../lib/visitor-campaign";
import {
  database,
  idPattern,
  sameOrigin,
  visitorContext,
} from "../../lib/visitor-dashboard";

export const prerender = false;
const kinds = new Set(["page", "click", "whatsapp", "email", "form"]);
const pathPattern = /^\/(?!\/)[a-z0-9_./%~-]{0,299}$/i;

// No database wake-up on a rejected request. Drain bounded, anonymous counters
// alongside a later valid event on this instance. Cold shutdown may lose samples.
const pending = new Map<string, number>();
function reject(status: number, reason: string) {
  const key = Math.floor(Date.now() / 3600000) + ":" + reason;
  if (pending.size < 96 || pending.has(key))
    pending.set(key, (pending.get(key) || 0) + 1);
  console.warn("visitor-delivery", status, reason);
  return new Response(null, { status });
}
export const POST: APIRoute = async ({ request }) => {
  if (!sameOrigin(request)) return reject(403, "origin");
  if (
    request.headers.get("sec-gpc") === "1" ||
    request.headers.get("dnt") === "1"
  ) {
    return new Response(null, { status: 204 });
  }
  const sql = database();
  if (!sql || import.meta.env.PUBLIC_VISITOR_DASHBOARD !== "true")
    return reject(503, "disabled");
  if (
    !request.headers.get("content-type")?.startsWith("application/json") ||
    Number(request.headers.get("content-length")) > 2048
  )
    return reject(400, "envelope");
  try {
    const body = await request.text();
    if (body.length > 2048) return reject(413, "size");
    const payload = JSON.parse(body);
    const ack = (result: string) =>
      payload.v === 41
        ? Response.json(
            { id: payload.id, result },
            { headers: { "Cache-Control": "no-store" } },
          )
        : new Response(null, { status: 204 });
    if (payload.kind === "metrics") {
      const m = metrics(payload);
      const signals = payload.signals ?? 0;
      if (
        !Number.isInteger(signals) ||
        signals < 0 ||
        signals > 127 ||
        !m ||
        !idPattern.test(payload.id) ||
        !idPattern.test(payload.session)
      )
        return reject(400, "metrics");
      const updates =
        await sql`UPDATE visitor_page_metrics m SET seconds=greatest(m.seconds,least(${m[0]}::int,ceil(extract(epoch from now()-e.received_at))::int+2)),
        depth=greatest(m.depth,${m[1]}::int),specs=m.specs OR ${payload.specs === true},image_view=m.image_view OR ${payload.image === true},
        signals=coalesce(m.signals,0) | ${signals}::int,updated_at=now()
        FROM visitor_events e WHERE m.event_id=e.id AND e.id=${payload.id} AND e.session_id=${payload.session} AND m.seen_at>now()-interval '24 hours' RETURNING m.event_id`;
      if (!updates.length && payload.v === 41)
        return new Response(null, { status: 409 });
      return ack("updated");
    }
    const {
      id,
      session,
      kind,
      path,
      target,
      source,
      channel,
      title,
      utmSource,
      utmMedium,
      utmCampaign,
    } = payload;
    if (
      typeof id !== "string" ||
      typeof session !== "string" ||
      !idPattern.test(id) ||
      !idPattern.test(session) ||
      !kinds.has(kind) ||
      typeof path !== "string" ||
      !pathPattern.test(path)
    ) {
      return reject(400, "event");
    }
    const cleanTarget =
      kind === "whatsapp"
        ? typeof target === "string" && validTarget(target)
          ? target
          : ""
        : typeof target === "string" &&
            (pathPattern.test(target) ||
              /^(copy-(?:email|whatsapp|phone|address)|button|download|external|quote|tds|sample|menu|language|#[a-z0-9_-]{1,80})$/i.test(
                target,
              ) ||
              (target.startsWith("download:") &&
                pathPattern.test(target.slice(9))))
          ? target
          : "";
    const cleanSource =
      typeof source === "string" && /^[a-z0-9.-]{1,150}$/i.test(source)
        ? source
        : "";
    const cleanChannel = [
      "direct",
      "referral",
      "search",
      "paid",
      "internal",
    ].includes(channel)
      ? channel
      : "direct";
    const cleanTitle =
      kind === "page" && typeof title === "string"
        ? title.trim().slice(0, 160)
        : "";
    const { country, device } = visitorContext(request.headers);
    const tagSource =
      kind === "page" ? campaignTag(utmSource).toLowerCase() : "";
    const { browser, suspect } = detect(
      request.headers.get("user-agent") || "",
    );
    const visitor =
      typeof payload.visitor === "string" && idPattern.test(payload.visitor)
        ? payload.visitor
        : null;
    const address = ipFrom(request.headers);
    const retries =
      payload.v === 41 && Number.isInteger(payload.retries)
        ? Math.max(0, Math.min(3, payload.retries))
        : 0;
    const now = Date.now();
    const at =
      payload.v === 41 &&
      Number.isSafeInteger(payload.at) &&
      payload.at <= now &&
      payload.at >= now - 86400000
        ? payload.at
        : now;
    const errors = Array.from(pending, ([key, hits]) => {
      const [hour, reason] = key.split(":");
      return { hour: Number(hour), reason, hits };
    });
    pending.clear();
    let result;
    try {
      result = await sql`WITH recorded AS (
      INSERT INTO visitor_events (id, session_id, kind, path, target, source, channel, title, country, device, utm_source, utm_medium, utm_campaign, received_at, saved_at, delivery_retries)
      VALUES (${id}, ${session}, ${kind}, ${path}, ${cleanTarget}, ${cleanSource}, ${cleanChannel}, ${cleanTitle}, ${country}, ${device},
        ${tagSource}, ${tagSource ? campaignTag(utmMedium).toLowerCase() : ""}, ${tagSource ? campaignTag(utmCampaign) : ""}, to_timestamp(${at}::double precision / 1000), clock_timestamp(), ${retries})
      ON CONFLICT (id) DO UPDATE SET delivery_duplicates=visitor_events.delivery_duplicates+1
        WHERE visitor_events.session_id=excluded.session_id AND visitor_events.kind=excluded.kind
      RETURNING id,kind,delivery_duplicates
    ), diagnostics AS (
      INSERT INTO visitor_delivery_errors(bucket,reason,hits)
      SELECT to_timestamp(hour * 3600),reason,hits FROM jsonb_to_recordset(${JSON.stringify(errors)}::jsonb) AS r(hour bigint,reason text,hits bigint)
      ON CONFLICT(bucket,reason) DO UPDATE SET hits=visitor_delivery_errors.hits+excluded.hits
    ), cleanup AS (
      DELETE FROM visitor_delivery_errors WHERE bucket < now()-interval '30 days'
    ), expired_rules AS (
      DELETE FROM visitor_rules WHERE kind <> 'network' AND changed_at < now()-interval '90 days'
    ), expired AS (
      UPDATE visitor_page_metrics SET address=NULL,visitor_id=NULL WHERE seen_at < now()-interval '90 days'
        AND (address IS NOT NULL OR visitor_id IS NOT NULL)
    ), saved AS (
    INSERT INTO visitor_page_metrics(event_id,visitor_id,address,browser,suspect)
      SELECT id,${visitor}::uuid,${address}::inet,${browser},${suspect} FROM recorded WHERE kind='page' AND delivery_duplicates=0
    ) SELECT delivery_duplicates FROM recorded`;
    } catch (error) {
      for (const { hour, reason, hits } of errors) {
        const key = hour + ":" + reason;
        if (pending.size < 96 || pending.has(key))
          pending.set(key, (pending.get(key) || 0) + hits);
      }
      return reject(503, "database");
    }
    if (!result.length) return reject(400, "conflict");
    return ack(result[0].delivery_duplicates ? "duplicate" : "saved");
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof TypeError)
      return reject(400, "json");
    return reject(503, "database");
  }
};
