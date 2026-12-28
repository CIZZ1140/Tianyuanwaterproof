import type { APIRoute } from "astro";
import { authorize } from "../../lib/dashboard-session";
import {
  database,
  headers,
  idPattern,
  sameOrigin,
} from "../../lib/visitor-dashboard";
import { validCase, validSeo } from "../../lib/visitor-operations.mjs";

export const prerender = false;
const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers });

export const GET: APIRoute = async ({ request, url }) => {
  const denied = await authorize(request);
  if (denied) return denied;
  const sql = database();
  if (!sql) return json({}, 503);
  try {
    const reference = url.searchParams.get("ref");
    if (reference !== null) {
      if (!idPattern.test(reference)) return json({}, 400);
      const [event] =
        await sql`SELECT to_char(received_at AT TIME ZONE 'Asia/Shanghai','YYYY-MM-DD') AS day
        FROM visitor_events WHERE id=${reference} AND kind IN ('form','email','whatsapp')`;
      return json(event || { day: null });
    }
    const id = url.searchParams.get("history");
    if (id !== null) {
      if (!idPattern.test(id)) return json({}, 400);
      return json(
        await sql`SELECT revision,data,saved_at,actor,action FROM visitor_revisions WHERE id=${id}
        ORDER BY revision DESC LIMIT 50`,
      );
    }
    if (url.searchParams.has("seo"))
      return json(
        await sql`SELECT id,revision,data,updated_at FROM visitor_seo ORDER BY updated_at DESC,id`,
      );
    // Keep saved tasks accessible even after their original sessions leave the active window.
    return json(
      await sql`SELECT c.event_id AS id,c.revision,c.data,c.updated_at,c.assigned_to,
      e.session_id,coalesce(e.kind,c.manual_kind) AS kind,coalesce(e.path,'') AS path,
      e.confirmed_at,e.country,coalesce(e.received_at,c.manual_at) AS received_at,
      c.manual_kind IS NOT NULL AS manual FROM visitor_cases c
      LEFT JOIN visitor_events e ON e.id=c.source_event ORDER BY received_at DESC`,
    );
  } catch {
    return json({}, 503);
  }
};

export const POST: APIRoute = async ({ request }) => {
  const denied = await authorize(request);
  if (denied) return denied;
  if (
    !sameOrigin(request) ||
    request.headers.get("content-type")?.split(";")[0] !== "application/json"
  )
    return json({}, 403);
  const sql = database();
  if (!sql) return json({}, 503);
  try {
    if (Number(request.headers.get("content-length")) > 65536)
      return json({}, 413);
    const raw = await request.text();
    if (raw.length > 65536) return json({}, 413);
    const { kind, id, revision, data } = JSON.parse(raw) || {};
    if (kind === "import") {
      if (
        !Array.isArray(data) ||
        !data.length ||
        data.length > 100 ||
        !data.every(validSeo)
      )
        return json({}, 400);
      const [, inserted] = await sql.transaction([
        sql`SELECT pg_advisory_xact_lock(746681059)`,
        sql`WITH entries AS (
        SELECT DISTINCT ON (item->>'path',item->>'version') item FROM jsonb_array_elements(${JSON.stringify(data)}::jsonb) item
      ), added AS (
        INSERT INTO visitor_seo (id,data) SELECT gen_random_uuid(),item FROM entries
        WHERE NOT EXISTS (SELECT 1 FROM visitor_seo WHERE data->>'path'=item->>'path' AND data->>'version'=item->>'version')
        ON CONFLICT DO NOTHING RETURNING id,revision,data
      ) INSERT INTO visitor_revisions(kind,id,revision,data,actor) SELECT 'seo',id,revision,data,'dashboard' FROM added RETURNING id`,
      ]);
      return json({ count: inserted.length });
    }
    if (
      typeof id !== "string" ||
      !idPattern.test(id) ||
      !Number.isSafeInteger(revision) ||
      revision < 0
    )
      return json({}, 400);
    const payload = JSON.stringify(data);
    let changed;
    if (
      kind === "manual" &&
      revision === 0 &&
      ["form", "email", "whatsapp"].includes(data?.channel) &&
      typeof data.at === "string" &&
      /^20\d{2}-\d\d-\d\dT\d\d:\d\d$/.test(data.at) &&
      Number.isFinite(Date.parse(data.at + "Z")) &&
      new Date(data.at + "Z").toISOString().slice(0, 16) === data.at &&
      Date.parse(data.at + "+08:00") <= Date.now()
    ) {
      const entry = JSON.stringify({
        receipt: "pending",
        stage: "review",
        currency: "USD",
        parent: "",
        owner: "",
        note: "",
        reason: "",
        paid: "",
        quote: "",
        product: "",
        review: "",
        next: "",
      });
      changed = await sql`WITH saved AS (
        INSERT INTO visitor_cases(event_id,manual_kind,manual_at,data)
        SELECT ${id}::uuid,${data.channel},${data.at + "+08:00"}::timestamptz,${entry}::jsonb
        WHERE NOT EXISTS(SELECT 1 FROM visitor_events WHERE id=${id})
        ON CONFLICT DO NOTHING RETURNING *
      ), audit AS (
        INSERT INTO visitor_revisions(kind,id,revision,data,actor) SELECT 'case',event_id,revision,data,'dashboard' FROM saved
      ) SELECT event_id AS id,data,revision,manual_kind AS kind,manual_at AS received_at,true AS manual,'' AS path FROM saved`;
    } else if (kind === "case" && validCase(data, id, idPattern)) {
      // Serialize relationship changes. Reject stale edits, chains and circular merges.
      const [, result] = await sql.transaction([
        sql`SELECT pg_advisory_xact_lock(746681058)`,
        sql`WITH saved AS (
          INSERT INTO visitor_cases AS c(event_id,source_event,manual_kind,manual_at,parent_id,data)
          SELECT e.id,e.source_event,e.manual_kind,e.manual_at,${data.parent || null}::uuid,${payload}::jsonb
          FROM (
            SELECT id,id AS source_event,NULL::text AS manual_kind,NULL::timestamptz AS manual_at
            FROM visitor_events WHERE id=${id} AND kind IN ('form','email','whatsapp')
            UNION ALL
            SELECT event_id,NULL,manual_kind,manual_at FROM visitor_cases WHERE event_id=${id} AND manual_kind IS NOT NULL
          ) e WHERE true
          AND (${revision}=0 OR EXISTS (SELECT 1 FROM visitor_cases WHERE event_id=e.id))
          AND (${!data.parent}::boolean OR (
            EXISTS (SELECT 1 FROM visitor_cases WHERE event_id=${data.parent || null}::uuid AND parent_id IS NULL)
            AND NOT EXISTS (SELECT 1 FROM visitor_cases WHERE parent_id=e.id)))
          ON CONFLICT(event_id) DO UPDATE SET parent_id=excluded.parent_id,data=excluded.data,
            updated_at=now(),revision=c.revision+1 WHERE c.revision=${revision}
            AND (c.assigned_to IS NULL OR (excluded.parent_id IS NULL AND c.data->>'owner'=excluded.data->>'owner'))
          RETURNING event_id,revision,data,updated_at,manual_kind,manual_at,assigned_to
        ), audit AS (
          INSERT INTO visitor_revisions(kind,id,revision,data,actor) SELECT 'case',event_id,revision,data,'dashboard' FROM saved
        ), updated AS (UPDATE visitor_events e SET confirmed_at=CASE WHEN ${data.receipt === "received"}::boolean
          THEN coalesce(e.confirmed_at,now()) ELSE NULL END
          FROM saved s WHERE e.id=s.event_id RETURNING e.id,e.confirmed_at,s.revision,s.data,s.updated_at,
          e.kind,e.path,e.country,e.received_at,e.session_id,s.assigned_to)
          SELECT *,false AS manual FROM updated
          UNION ALL SELECT event_id,NULL,revision,data,updated_at,manual_kind,'',NULL,manual_at,NULL,assigned_to,true
          FROM saved WHERE manual_kind IS NOT NULL`,
      ]);
      changed = result;
    } else if (kind === "seo" && validSeo(data)) {
      changed = await sql`WITH saved AS (
        INSERT INTO visitor_seo AS s(id,data) SELECT ${id}::uuid,${payload}::jsonb
          WHERE ${revision}=0 OR EXISTS (SELECT 1 FROM visitor_seo WHERE id=${id})
          ON CONFLICT(id) DO UPDATE SET data=excluded.data,revision=s.revision+1,
            updated_at=now() WHERE s.revision=${revision} RETURNING *
        ), audit AS (
          INSERT INTO visitor_revisions(kind,id,revision,data,actor) SELECT 'seo',id,revision,data,'dashboard' FROM saved
        ) SELECT * FROM saved`;
    } else return json({}, 400);
    return changed.length ? json(changed[0]) : json({}, 409);
  } catch (error) {
    return json(
      {},
      error instanceof SyntaxError || error instanceof TypeError ? 400 : 503,
    );
  }
};
