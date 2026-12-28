import type { APIRoute } from "astro";
import {
  identify,
  dashboardHeaders,
  changeBucket,
  mayAttempt,
  type DashboardActor,
} from "../../lib/dashboard-session";
import { database, idPattern, sameOrigin } from "../../lib/visitor-dashboard";
import {
  salesUsername,
  salesPassword,
  checkSalesPassword,
  encodeSalesPassword,
} from "../../lib/visitor-password";
import { validCase } from "../../lib/visitor-operations.mjs";

export const prerender = false;
type DB = NonNullable<ReturnType<typeof database>>;
const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: dashboardHeaders });
const failed = () => json({ error: "暂时无法读取，请重试" }, 503);
const invalid = () => json({ error: "请核对填写内容" }, 400);
const conflict = () => json({ error: "记录或账号状态已变化，请刷新后核对" }, 409);
const forbidden = () => json({ error: "当前账号无此权限" }, 403);
const uuid = (v: unknown): v is string => typeof v === "string" && idPattern.test(v);
export const GET: APIRoute = async ({ request }) => {
  const actor = await identify(request);
  if (actor instanceof Response) return actor;
  const { role, username, name, mustChange } = actor;
  const me = { role, username, name, mustChange };
  const sql = database();
  if (!sql) return failed();
  try {
    if (role === "sales") {
      if (mustChange) return json({ me, cases: [] });
      // No traffic details, buyer identifiers, colleague lists or previous versions.
      const cases = await sql`SELECT c.event_id AS id,c.revision,c.data,c.updated_at,
        coalesce(e.kind,c.manual_kind) AS kind,coalesce(e.path,'') AS path,e.country,
        coalesce(e.received_at,c.manual_at) AS received_at,c.manual_kind IS NOT NULL AS manual
        FROM visitor_cases c LEFT JOIN visitor_events e ON e.id=c.source_event
        JOIN dashboard_sales s ON s.id=c.assigned_to
        JOIN dashboard_sales_sessions t ON t.staff_id=s.id
        WHERE c.assigned_to=${actor.id} AND c.parent_id IS NULL AND s.enabled AND NOT s.must_change
        AND t.token_hash=${actor.session} AND t.expires_at>now()
        ORDER BY received_at DESC,c.event_id`;
      return json({ me, cases });
    }
    const [staff, cases, log] = await sql.transaction([
      sql`SELECT id,username,name,enabled,must_change,last_login,created_at,updated_at
          FROM dashboard_sales ORDER BY enabled DESC,username`,
      sql`SELECT coalesce(c.event_id,e.id) AS id,coalesce(c.revision,0) AS revision,c.data,c.assigned_to,
          c.updated_at,coalesce(e.kind,c.manual_kind) AS kind,coalesce(e.path,'') AS path,e.country,
          e.confirmed_at,coalesce(e.received_at,c.manual_at) AS received_at,c.manual_kind IS NOT NULL AS manual,
          coalesce(e.excluded,false) AS excluded,m.result AS mail_result,m.checked_at
          FROM visitor_cases c FULL JOIN visitor_contact_pool e ON c.source_event=e.id
          LEFT JOIN visitor_mail_checks m ON m.event_id=e.id
          WHERE c.parent_id IS NULL
          ORDER BY received_at DESC,1`,
      sql`SELECT s.username,l.actor,l.action,l.changed_at FROM dashboard_staff_log l
          JOIN dashboard_sales s ON s.id=l.staff_id ORDER BY l.id DESC LIMIT 40`,
    ]);
    return json({ me, staff, cases, log });
  } catch {
    return failed();
  }
};

async function accounts(sql: DB, actor: DashboardActor, form: Record<string, unknown>) {
  const { action, id, name, password } = form;
  const username = typeof form.username === "string" ? form.username.trim().toLowerCase() : "";
  if (action === "create") {
    if (
      !salesUsername(username) ||
      typeof name !== "string" ||
      !name.trim() ||
      name.length > 24 ||
      /[\x00-\x1f]/.test(name) ||
      !salesPassword(password)
    )
      return invalid();
    const encoded = await encodeSalesPassword(password);
    const [saved] = await sql`WITH added AS (
        INSERT INTO dashboard_sales(id,username,name,password_hash)
        VALUES(gen_random_uuid(),${username},${name.trim()},${encoded}) ON CONFLICT DO NOTHING RETURNING id
      ) INSERT INTO dashboard_staff_log(staff_id,actor,action) SELECT id,'dashboard','create' FROM added RETURNING staff_id AS id`;
    return saved ? json(saved, 201) : json({ error: "账号已存在" }, 409);
  }
  if (action === "password" || action === "reset") {
    const self = action === "password";
    const staff = self ? actor.id : id;
    if (!uuid(staff) || !salesPassword(password)) return invalid();
    const [row] = await sql`SELECT password_hash FROM dashboard_sales WHERE id=${staff}`;
    if (!row) return conflict();
    if (self) {
      if (typeof form.current !== "string" || form.current.length > 128 || form.current === password)
        return invalid();
      if (!(await mayAttempt(sql, changeBucket(staff))))
        return json({ error: "尝试次数过多，请在 15 分钟后再试。" }, 429);
      if (!(await checkSalesPassword(form.current, row.password_hash)))
        return json({ error: "当前密码不正确" }, 400);
    }
    const encoded = await encodeSalesPassword(password);
    const [, saved] = await sql.transaction([
      sql`SELECT pg_advisory_xact_lock(746681058)`,
      sql`WITH changed AS (
        UPDATE dashboard_sales SET password_hash=${encoded},must_change=${!self},updated_at=now()
        WHERE id=${staff} AND password_hash=${row.password_hash} AND (${!self}::boolean OR
          (enabled AND EXISTS(SELECT 1 FROM dashboard_sales_sessions WHERE staff_id=${staff}
          AND token_hash=${actor.session} AND expires_at>now()))) RETURNING id
      ), reset_attempts AS (DELETE FROM dashboard_attempts WHERE source_hash=${changeBucket(staff)} AND EXISTS(SELECT 1 FROM changed)),
      cleared AS (DELETE FROM dashboard_sales_sessions WHERE staff_id IN (SELECT id FROM changed))
      INSERT INTO dashboard_staff_log(staff_id,actor,action) SELECT id,${actor.username},${action} FROM changed RETURNING staff_id`,
    ]);
    return saved.length ? json({ ok: true }) : conflict();
  }
  if (!uuid(id) || (action !== "enable" && action !== "disable")) return invalid();
  const enabled = action === "enable";
  const [, rows] = await sql.transaction([
    sql`SELECT pg_advisory_xact_lock(746681058)`,
    sql`WITH changed AS (
      UPDATE dashboard_sales SET enabled=${enabled},updated_at=now()
      WHERE id=${id} AND enabled<>${enabled} RETURNING id
    ), cleared AS (DELETE FROM dashboard_sales_sessions WHERE staff_id IN (SELECT id FROM changed))
    INSERT INTO dashboard_staff_log(staff_id,actor,action) SELECT id,'dashboard',${action} FROM changed RETURNING staff_id`,
  ]);
  return rows.length ? json({ ok: true }) : conflict();
}

// The whole selection must still match, including unsaved contact events and manually entered leads.
async function assign(sql: DB, form: Record<string, unknown>) {
  const { items, assignee } = form;
  if (
    (assignee !== null && !uuid(assignee)) ||
    !Array.isArray(items) ||
    !items.length ||
    items.length > 100 ||
    items.some(
      (r) =>
        !uuid(r?.id) || !Number.isSafeInteger(r.revision) || r.revision < 0 || r.revision > 2147483646,
    ) ||
    new Set(items.map((r) => r.id.toLowerCase())).size !== items.length
  )
    return invalid();
  const empty = JSON.stringify({
    stage: "review",
    currency: "USD",
    parent: "",
    note: "",
    reason: "",
    paid: "",
    quote: "",
    product: "",
    review: "",
    next: "",
  });
  const [, saved] = await sql.transaction([
    sql`SELECT pg_advisory_xact_lock(746681058)`,
    sql`WITH target AS (
      SELECT id,username FROM dashboard_sales WHERE enabled AND id=${assignee}::uuid
      UNION ALL SELECT NULL::uuid,'' WHERE ${assignee}::uuid IS NULL
    ), selected AS (
      SELECT r.id,e.id AS source_event,c.manual_kind,c.manual_at,t.id AS assignee,
        coalesce(c.data,${empty}::jsonb || jsonb_build_object('receipt',
          CASE WHEN e.confirmed_at IS NULL THEN 'pending' ELSE 'received' END)) ||
          jsonb_build_object('owner',t.username) AS data
      FROM jsonb_to_recordset(${JSON.stringify(items)}::jsonb) AS r(id uuid,revision int)
      CROSS JOIN target t LEFT JOIN visitor_cases c ON c.event_id=r.id
      LEFT JOIN visitor_events e ON e.id=r.id AND e.kind IN ('form','whatsapp','email')
      WHERE coalesce(c.revision,0)=r.revision AND (e.id IS NOT NULL OR c.manual_kind IS NOT NULL)
        AND c.parent_id IS NULL AND c.assigned_to IS DISTINCT FROM t.id
    ), changed AS (
      INSERT INTO visitor_cases AS c(event_id,source_event,manual_kind,manual_at,assigned_to,data)
      SELECT id,source_event,manual_kind,manual_at,assignee,data FROM selected
      WHERE (SELECT count(*) FROM selected)=${items.length}
      ON CONFLICT(event_id) DO UPDATE SET assigned_to=excluded.assigned_to,data=excluded.data,
        revision=c.revision+1,updated_at=now()
      RETURNING event_id,revision,data
    ) INSERT INTO visitor_revisions(kind,id,revision,data,actor,action)
      SELECT 'case',event_id,revision,data,'dashboard',${assignee ? "assign" : "unassign"} FROM changed RETURNING id`,
  ]);
  return saved.length ? json({ count: saved.length }) : conflict();
}

async function save(sql: DB, actor: DashboardActor, form: Record<string, unknown>) {
  const { id, revision } = form;
  const d = form.data as Record<string, string>;
  if (
    !uuid(id) ||
    typeof revision !== "number" ||
    !Number.isSafeInteger(revision) ||
    revision <= 0 ||
    !validCase(d, id, idPattern) ||
    d.parent
  )
    return invalid();
  const [, saved] = await sql.transaction([
    sql`SELECT pg_advisory_xact_lock(746681058)`,
    sql`WITH changed AS (
      UPDATE visitor_cases c SET data=${JSON.stringify(d)}::jsonb,revision=revision+1,updated_at=now()
      FROM dashboard_sales s JOIN dashboard_sales_sessions t ON t.staff_id=s.id
      WHERE c.event_id=${id} AND c.revision=${revision} AND c.assigned_to=${actor.id}
        AND c.assigned_to=s.id AND s.enabled AND NOT s.must_change AND c.parent_id IS NULL
        AND t.token_hash=${actor.session} AND t.expires_at>now() AND s.username=${d.owner}
      RETURNING c.event_id,c.revision,c.data
    ), confirmed AS (
      UPDATE visitor_events SET confirmed_at=CASE WHEN ${d.receipt === "received"}::boolean
      THEN coalesce(confirmed_at,now()) ELSE NULL END WHERE id IN (SELECT event_id FROM changed)
    ) INSERT INTO visitor_revisions(kind,id,revision,data,actor)
      SELECT 'case',event_id,revision,data,${actor.username} FROM changed RETURNING revision`,
  ]);
  return saved.length ? json(saved[0]) : conflict();
}

export const POST: APIRoute = async ({ request }) => {
  const actor = await identify(request);
  if (actor instanceof Response) return actor;
  if (
    !sameOrigin(request) ||
    request.headers.get("content-type")?.split(";")[0] !== "application/json"
  )
    return forbidden();
  const sql = database();
  if (!sql) return failed();
  try {
    if (Number(request.headers.get("content-length")) > 20000) return json({}, 413);
    const text = await request.text();
    if (text.length > 20000) return json({}, 413);
    const form = JSON.parse(text);
    if (!form || typeof form.action !== "string") return invalid();
    if (actor.role === "sales") {
      if (form.action === "password") return await accounts(sql, actor, form);
      if (actor.mustChange || form.action !== "save") return forbidden();
      return await save(sql, actor, form);
    }
    if (form.action === "assign") return await assign(sql, form);
    if (form.action === "password" || form.action === "save") return forbidden();
    return await accounts(sql, actor, form);
  } catch (e) {
    return e instanceof SyntaxError ? invalid() : failed();
  }
};
