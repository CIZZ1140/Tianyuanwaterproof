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

export const POST: APIRoute = async ({ request }) => {
  if (!sameOrigin(request)) return new Response(null, { status: 403 });
  if (
    request.headers.get("sec-gpc") === "1" ||
    request.headers.get("dnt") === "1"
  ) {
    return new Response(null, { status: 204 });
  }
  const sql = database();
  if (!sql || import.meta.env.PUBLIC_VISITOR_DASHBOARD !== "true")
    return new Response(null, { status: 503 });
  if (
    !request.headers.get("content-type")?.startsWith("application/json") ||
    Number(request.headers.get("content-length")) > 2048
  )
    return new Response(null, { status: 400 });
  try {
    const body = await request.text();
    if (body.length > 2048) return new Response(null, { status: 413 });
    const payload = JSON.parse(body);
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
        return new Response(null, { status: 400 });
      await sql`UPDATE visitor_page_metrics m SET seconds=greatest(m.seconds,least(${m[0]}::int,ceil(extract(epoch from now()-e.received_at))::int+2)),
        depth=greatest(m.depth,${m[1]}::int),specs=m.specs OR ${payload.specs === true},image_view=m.image_view OR ${payload.image === true},
        signals=coalesce(m.signals,0) | ${signals}::int,updated_at=now()
        FROM visitor_events e WHERE m.event_id=e.id AND e.id=${payload.id} AND e.session_id=${payload.session} AND m.seen_at>now()-interval '24 hours'`;
      return new Response(null, { status: 204 });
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
      return new Response(null, { status: 400 });
    }
    const cleanTarget =
      kind === "whatsapp"
        ? typeof target === "string" && validTarget(target)
          ? target
          : ""
        : typeof target === "string" &&
            (pathPattern.test(target) ||
              /^(button|download|external|quote|tds|sample|menu|language|#[a-z0-9_-]{1,80})$/i.test(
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
    await sql`WITH recorded AS (
      INSERT INTO visitor_events (id, session_id, kind, path, target, source, channel, title, country, device, utm_source, utm_medium, utm_campaign)
      VALUES (${id}, ${session}, ${kind}, ${path}, ${cleanTarget}, ${cleanSource}, ${cleanChannel}, ${cleanTitle}, ${country}, ${device},
        ${tagSource}, ${tagSource ? campaignTag(utmMedium).toLowerCase() : ""}, ${tagSource ? campaignTag(utmCampaign) : ""})
      ON CONFLICT (id) DO NOTHING RETURNING id,kind
    ), expired_rules AS (
      DELETE FROM visitor_rules WHERE kind <> 'network' AND changed_at < now()-interval '90 days'
    ), expired AS (
      UPDATE visitor_page_metrics SET address=NULL,visitor_id=NULL WHERE seen_at < now()-interval '90 days'
        AND (address IS NOT NULL OR visitor_id IS NOT NULL)
    )
    INSERT INTO visitor_page_metrics(event_id,visitor_id,address,browser,suspect)
      SELECT id,${visitor}::uuid,${address}::inet,${browser},${suspect} FROM recorded WHERE kind='page'
    `;
    return new Response(null, { status: 204 });
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof TypeError)
      return new Response(null, { status: 400 });
    return new Response(null, { status: 503 });
  }
};
