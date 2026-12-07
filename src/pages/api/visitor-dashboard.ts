import type { APIRoute } from 'astro';
import { authorize, database, headers, idPattern, sameOrigin } from '../../lib/visitor-dashboard';

export const prerender = false;
const json = (data: unknown, status = 200) => Response.json(data, { status, headers });

export const GET: APIRoute = async ({ request, url }) => {
  const denied = authorize(request);
  if (denied) return denied;
  const sql = database();
  if (!sql) return json({ error: '尚未配置数据库' }, 503);
  const session = url.searchParams.get('session');
  const date = url.searchParams.get('date') || '';
  const status = url.searchParams.get('status') || '';
  const page = url.searchParams.get('page') || '';
  const source = url.searchParams.get('source') || '';
  const reference = (url.searchParams.get('reference') || '').trim().replace(/^TY-/i, '');
  const before = url.searchParams.get('before') || '';
  const beforeSession = url.searchParams.get('beforeSession') || '';
  if ((session && !idPattern.test(session)) || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      Number.isNaN(Date.parse(date)) || page.length > 150 || source.length > 150 ||
      (reference && !idPattern.test(reference)) ||
      (before && (Number.isNaN(Date.parse(before)) || !idPattern.test(beforeSession)))) {
    return json({ error: '查询参数无效，请检查日期或询价编号' }, 400);
  }
  try {
    if (session) {
      const events = await sql`
        SELECT id, kind, path, target, received_at, confirmed_at
        FROM visitor_events WHERE session_id = ${session}
        ORDER BY received_at, id
      `;
      return json(events);
    }
    const rows = await sql`
      WITH active AS (
        SELECT DISTINCT session_id FROM visitor_events
        WHERE (nullif(${reference}, '') IS NULL
          AND received_at >= ${date}::date::timestamp AT TIME ZONE 'Asia/Shanghai'
          AND received_at < (${date}::date + 1)::timestamp AT TIME ZONE 'Asia/Shanghai')
          OR id = nullif(${reference}, '')::uuid
      ), sessions AS (
        SELECT v.session_id, min(received_at) AS started_at, max(received_at) AS last_at,
          max(received_at)::text AS cursor_at,
          (array_agg(path ORDER BY received_at, id) FILTER (WHERE kind = 'page'))[1] AS entry,
          (array_agg(source ORDER BY received_at, id))[1] AS source,
          (array_agg(channel ORDER BY received_at, id))[1] AS channel,
          count(*) FILTER (WHERE kind = 'page')::int AS pages,
          bool_or(kind IN ('whatsapp','email','form')) AS contacted,
          bool_or(kind = 'whatsapp') AS whatsapp,
          bool_or(kind = 'email') AS email,
          bool_or(kind = 'form' OR confirmed_at IS NOT NULL) AS confirmed,
          bool_or(position(lower(${page}) in lower(path)) > 0) AS matches_page
        FROM visitor_events v JOIN active USING (session_id)
        GROUP BY v.session_id
      )
      SELECT * FROM sessions
      WHERE matches_page
        AND position(lower(${source}) in lower(coalesce(source,'') || ' ' || channel)) > 0
        AND CASE ${status}
          WHEN 'pending' THEN contacted AND NOT confirmed
          WHEN 'confirmed' THEN confirmed
          WHEN 'none' THEN NOT contacted
          WHEN 'whatsapp' THEN whatsapp
          WHEN 'email' THEN email
          ELSE true
        END
        AND (nullif(${before}, '') IS NULL OR
          (last_at, session_id) < (nullif(${before}, '')::timestamptz, nullif(${beforeSession}, '')::uuid))
      ORDER BY last_at DESC, session_id DESC LIMIT 51
    `;
    return json({ rows: rows.slice(0, 50), more: rows.length > 50 });
  } catch (error) {
    console.error('Visitor dashboard read failed', String(error instanceof Error && 'code' in error ? error.code : error instanceof Error ? error.name : 'Unknown'));
    return json({ error: '暂时无法读取访客数据' }, 503);
  }
};

export const POST: APIRoute = async ({ request }) => {
  const denied = authorize(request);
  if (denied) return denied;
  if (!sameOrigin(request)) return json({ error: '请求来源无效' }, 403);
  const sql = database();
  if (!sql) return json({ error: '尚未配置数据库' }, 503);
  try {
    const { id } = await request.json();
    if (typeof id !== 'string' || !idPattern.test(id)) return json({ error: '编号无效' }, 400);
    const rows = await sql`
      UPDATE visitor_events SET confirmed_at = coalesce(confirmed_at, now())
      WHERE id = ${id} AND kind IN ('whatsapp', 'email') RETURNING id
    `;
    return rows.length ? json({ ok: true }) : json({ error: '找不到联系记录' }, 404);
  } catch {
    return json({ error: '无法确认收件' }, 503);
  }
};
