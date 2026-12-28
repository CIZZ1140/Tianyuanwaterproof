import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { database, headers, sameOrigin } from "./visitor-dashboard";
import { checkSalesPassword, salesUsername } from "./visitor-password";

export const dashboardHeaders = {
  ...headers,
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "same-origin",
  "Content-Security-Policy": "frame-ancestors 'none'; form-action 'self'; base-uri 'none'",
};
const cookieName = "__Host-ty-dashboard";
const cookie = cookieName + "=";
const flags = "; Path=/; Secure; HttpOnly; SameSite=Lax";
const secret = () => process.env.VISITOR_DASHBOARD_PASSWORD || "";
const hash = (type: string, value: string) =>
  createHmac("sha256", secret())
    .update(type + ":" + value)
    .digest("hex");
function sessionId(req: Request, type = "session") {
  const token = req.headers
    .get("cookie")
    ?.split(";")
    .map((s) => s.trim())
    .find((s) => s.startsWith(cookie))
    ?.slice(cookie.length);
  return token && /^[A-Za-z0-9_-]{43}$/.test(token) ? hash(type, token) : null;
}
function sessionCookie(value: string) {
  const h = new Headers(dashboardHeaders);
  h.set("Set-Cookie", cookie + value + flags);
  return new Response(null, { status: 204, headers: h });
}
const unavailable = () =>
  Response.json(
    { error: "登录服务暂时不可用，请稍后重试" },
    { status: 503, headers: dashboardHeaders },
  );

type DB = NonNullable<ReturnType<typeof database>>;
export const changeBucket = (staff: string) => hash("password-change", staff);
export async function mayAttempt(sql: DB, source: string) {
  const [bucket] = await sql`
    INSERT INTO dashboard_attempts AS a (source_hash, attempts, expires_at)
    VALUES (${source}, 1, now() + interval '15 minutes')
    ON CONFLICT (source_hash) DO UPDATE SET
      attempts = CASE WHEN a.expires_at <= now() THEN 1 ELSE a.attempts + 1 END,
      expires_at = CASE WHEN a.expires_at <= now() THEN excluded.expires_at ELSE a.expires_at END
    WHERE a.attempts < 5 OR a.expires_at <= now()
    RETURNING attempts`;
  return !!bucket;
}

export type DashboardActor = {
  role: "admin" | "sales";
  id: string;
  username: string;
  name: string;
  mustChange: boolean;
  session: string;
};
export async function identify(request: Request): Promise<DashboardActor | Response> {
  const id = sessionId(request);
  if (id) {
    try {
      const sql = database();
      if (!sql || secret().length < 24) return unavailable();
      const sales = sessionId(request, "sales");
      const [row] = await sql`SELECT 'admin' AS role,'' AS id,'dashboard' AS username,'管理员' AS name,
        false AS must_change FROM dashboard_sessions WHERE token_hash = ${id} AND expires_at > now()
        UNION ALL SELECT 'sales',s.id::text,s.username,s.name,s.must_change FROM dashboard_sales s
        JOIN dashboard_sales_sessions t ON t.staff_id=s.id
        WHERE s.enabled AND t.token_hash=${sales} AND t.expires_at > now()`;
      if (row)
        return {
          role: row.role,
          id: row.id,
          username: row.username,
          name: row.name,
          mustChange: row.must_change,
          session: row.role === "admin" ? id : sales!,
        };
    } catch {
      return unavailable();
    }
  }
  return Response.json({ error: "请重新登录" }, { status: 401, headers: dashboardHeaders });
}

// Legacy APIs expose site-wide data and are always administrator-only.
export async function authorize(request: Request) {
  const actor = await identify(request);
  if (actor instanceof Response) return actor;
  return actor.role === "admin"
    ? null
    : Response.json({ error: "仅管理员可访问" }, { status: 403, headers: dashboardHeaders });
}

export async function changeSession(request: Request) {
  if (!sameOrigin(request)) return new Response(null, { status: 403, headers: dashboardHeaders });
  if (
    request.headers.get("content-type")?.split(";")[0] !== "application/json" ||
    Number(request.headers.get("content-length")) > 8192
  )
    return new Response(null, { status: 400, headers: dashboardHeaders });
  try {
    const sql = database();
    if (!sql || secret().length < 24) return unavailable();
    const body = await request.text();
    if (body.length > 8192) return new Response(null, { status: 413, headers: dashboardHeaders });
    let form;
    try {
      form = JSON.parse(body);
    } catch {
      return new Response(null, { status: 400, headers: dashboardHeaders });
    }
    if (
      form?.action !== "logout" &&
      (form?.action !== "login" ||
        typeof form.username !== "string" ||
        typeof form.password !== "string")
    ) {
      return new Response(null, { status: 400, headers: dashboardHeaders });
    }
    const id = sessionId(request);
    if (form.action === "logout") {
      if (id)
        await sql.transaction([
          sql`DELETE FROM dashboard_sessions WHERE token_hash = ${id}`,
          sql`DELETE FROM dashboard_sales_sessions WHERE token_hash = ${sessionId(request, "sales")}`,
        ]);
      return sessionCookie("; Max-Age=0");
    }
    // Vercel supplies the client address. Store only a keyed digest.
    const source = hash(
      "ip",
      request.headers.get("x-vercel-forwarded-for")?.split(",")[0].trim() || "local",
    );
    if (!(await mayAttempt(sql, source)))
      return new Response(null, { status: 429, headers: dashboardHeaders });
    const denied = () => new Response(null, { status: 401, headers: dashboardHeaders });
    const username = form.username.trim().toLowerCase();
    const admin = username === "dashboard";
    let staff;
    if (admin) {
      if (
        !timingSafeEqual(
          Buffer.from(hash("password", form.password)),
          Buffer.from(hash("password", secret())),
        )
      )
        return denied();
    } else {
      if (!salesUsername(username) || form.password.length > 128) return denied();
      [staff] =
        await sql`SELECT id,password_hash,must_change FROM dashboard_sales WHERE enabled AND username=${username}`;
      if (!(await checkSalesPassword(form.password, staff?.password_hash)) || !staff) return denied();
    }

    const token = randomBytes(32).toString("base64url");
    const remember = form.remember === "yes" && !staff?.must_change;
    const seconds = staff?.must_change ? 900 : remember ? 30 * 24 * 60 * 60 : 43200;
    const result = await sql.transaction([
      sql`SELECT pg_advisory_xact_lock(746681058)`,
      sql`DELETE FROM dashboard_attempts WHERE source_hash = ${source} OR expires_at <= now()`,
      sql`DELETE FROM dashboard_sessions WHERE expires_at <= now() OR token_hash = ${id}`,
      sql`DELETE FROM dashboard_sales_sessions WHERE expires_at <= now() OR token_hash=${sessionId(request, "sales")}`,
      admin
        ? sql`INSERT INTO dashboard_sessions (token_hash, expires_at)
          VALUES (${hash("session", token)}, now() + ${seconds}::int * interval '1 second') RETURNING 1`
        : sql`WITH active AS (UPDATE dashboard_sales SET last_login=now()
          WHERE enabled AND id=${staff!.id} AND password_hash=${staff!.password_hash} RETURNING id)
          INSERT INTO dashboard_sales_sessions (token_hash,staff_id,expires_at)
          SELECT ${hash("sales", token)},id,now()+${seconds}::int*interval '1 second' FROM active RETURNING 1`,
    ]);
    if (!result[4].length) return denied();
    return sessionCookie(token + (remember ? "; Max-Age=" + seconds : ""));
  } catch {
    return unavailable();
  }
}
