import type { APIRoute } from "astro";
import { dashboardHeaders, identify } from "../../lib/dashboard-session";
import { database, sameOrigin } from "../../lib/visitor-dashboard";
import {
  beginConnection,
  callbackURI,
  configured,
  disconnect,
  isSource,
} from "../../lib/visitor-connection";
import { allowedTarget } from "../../lib/visitor-google.mjs";
import { dayAfter, periodDays } from "../../lib/visitor-report.mjs";
import { reportEnd, reports, searchPage, status, synchronize } from "../../lib/visitor-sync";

export const prerender = false;
const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: dashboardHeaders });
const failed = () => json({ error: "同步服务暂时不可用，已有数据仍会保留" }, 503);
const invalid = () => json({ error: "请检查数据源、日期或资源编号" }, 400);
export const GET: APIRoute = async ({ request, url }) => {
  const actor = await identify(request);
  if (actor instanceof Response) return actor;
  if (actor.role !== "admin") return json({}, 403);
  const sql = database();
  if (!sql) return failed();
  try {
    if (url.searchParams.has("path")) {
      const path = url.searchParams.get("path") || "",
        from = url.searchParams.get("from") || "",
        to = url.searchParams.get("to") || "";
      if (!/^\/(?!\/)[a-z0-9_./~-]{0,299}$/i.test(path) || path.includes("..")) return invalid();
      try {
        if (periodDays(from, to).length > 90) return invalid();
      } catch {
        return invalid();
      }
      return json({ page: await searchPage(sql, path, from, to) });
    }
    if (url.searchParams.has("from") || url.searchParams.has("to")) {
      const from = url.searchParams.get("from") || "",
        to = url.searchParams.get("to") || "",
        end = reportEnd();
      if (
        url.searchParams.has("period") ||
        !/^\d{4}-\d{2}-\d{2}$/.test(from) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(to) ||
        from < dayAfter(end, -399) ||
        to > end
      )
        return invalid();
      let days;
      try {
        days = periodDays(from, to).length;
      } catch {
        return invalid();
      }
      if (days > 90) return invalid();
      return json(await reports(sql, days, to));
    }
    if (url.searchParams.has("period")) {
      const days = Number(url.searchParams.get("period"));
      if (![7, 14, 28].includes(days)) return invalid();
      return json(await reports(sql, days));
    }
    return json({ ...(await status(sql)), redirect: callbackURI(url) });
  } catch {
    return failed();
  }
};
export const POST: APIRoute = async ({ request, url }) => {
  const actor = await identify(request);
  if (actor instanceof Response) return actor;
  if (
    actor.role !== "admin" ||
    !sameOrigin(request) ||
    request.headers.get("content-type")?.split(";")[0] !== "application/json"
  )
    return json({}, 403);
  const sql = database();
  if (!sql) return failed();
  try {
    if (Number(request.headers.get("content-length")) > 4096) return json({}, 413);
    const body = await request.text();
    if (body.length > 4096) return json({}, 413);
    const { action, source, target } = JSON.parse(body) || {};
    if (action === "auto") return json(await synchronize(sql));
    if (!isSource(source)) return invalid();
    if (action === "run") return json(await synchronize(sql, source));
    if (action === "disconnect") {
      await disconnect(sql, source);
      return json({ ok: true });
    }
    if (action === "connect") {
      if (!allowedTarget(source, target)) return invalid();
      const redirect = callbackURI(url);
      if (!configured() || !redirect)
        return json({ error: "尚未配置 Google 授权环境或回调地址" }, 503);
      return json({ url: await beginConnection(sql, source, target, actor.session, redirect) });
    }
    return invalid();
  } catch (e) {
    return e instanceof SyntaxError ? invalid() : failed();
  }
};
