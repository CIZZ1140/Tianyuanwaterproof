import type { APIRoute } from 'astro';
import { authorize } from '../../lib/dashboard-session';
import { database, headers, idPattern, sameOrigin } from '../../lib/visitor-dashboard';

export const prerender = false;
const json = (data: unknown, status = 200) => Response.json(data, { status, headers });
function validDate(value: string) {
  const timestamp = Date.parse(value);
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(timestamp) &&
    new Date(timestamp).toISOString().slice(0, 10) === value;
}

export const GET: APIRoute = async ({ request, url }) => {
  const denied = await authorize(request);
  if (denied) return denied;
  const sql = database();
  if (!sql) return json({ error: '尚未配置数据库' }, 503);
  const session = url.searchParams.get('session');
  const start = url.searchParams.get('start') || url.searchParams.get('date') || '';
  const end = url.searchParams.get('end') || start;
  const status = url.searchParams.get('status') || '';
  const page = url.searchParams.get('page') || '';
  const source = url.searchParams.get('source') || '';
  const country = url.searchParams.get('country') || '';
  const device = url.searchParams.get('device') || '';
  const reference = (url.searchParams.get('reference') || '').trim().replace(/^TY-/i, '');
  const analysis = url.searchParams.get('analysis') === 'wa' && !reference;
  const days = Math.round((Date.parse(end)-Date.parse(start))/86400000)+1;
  const periodStart = analysis && validDate(start) && validDate(end) && days>0
    ? new Date(Date.parse(start)-days*86400000).toISOString().slice(0,10) : start;
  const before = url.searchParams.get('before') || '';
  const beforeSession = url.searchParams.get('beforeSession') || '';
  if ((session && !idPattern.test(session)) || !validDate(start) || !validDate(end) || start > end ||
      page.length > 300 || source.length > 165 ||
      (country && country !== 'unknown' && !/^[A-Z]{2}$/.test(country)) ||
      !['', 'unknown', 'mobile', 'desktop', 'tablet'].includes(device) ||
      (reference && !idPattern.test(reference)) ||
      (before && (Number.isNaN(Date.parse(before)) || !idPattern.test(beforeSession)))) {
    return json({ error: '查询参数无效，请检查日期或询价编号' }, 400);
  }
  try {
    if (session) {
      const events = await sql`
        SELECT id, kind, path, target, title, received_at, confirmed_at, c.data->>'receipt' AS receipt
        FROM visitor_events v LEFT JOIN visitor_cases c ON c.source_event=v.id WHERE session_id = ${session}
        ORDER BY received_at, id
      `;
      return json(events);
    }
    const [result] = await sql`
      WITH period AS (
        SELECT session_id FROM visitor_events
        WHERE received_at >= ${periodStart}::date::timestamp AT TIME ZONE 'Asia/Shanghai'
          AND received_at < (${end}::date + 1)::timestamp AT TIME ZONE 'Asia/Shanghai'
        GROUP BY session_id
      ), active AS (
        SELECT session_id FROM period WHERE nullif(${reference}, '') IS NULL
        UNION
        SELECT session_id FROM visitor_events WHERE id = nullif(${reference}, '')::uuid
      ), sessions AS (
        SELECT v.session_id, min(received_at) AS started_at, max(received_at) AS last_at,
          max(received_at)::text AS cursor_at,
          (array_agg(path ORDER BY received_at, id) FILTER (WHERE kind = 'page'))[1] AS entry,
          (array_agg(path ORDER BY received_at DESC, id DESC) FILTER (WHERE kind = 'page'))[1] AS last_page,
          (array_agg(source ORDER BY received_at, id))[1] AS source,
          (array_agg(channel ORDER BY received_at, id))[1] AS channel,
          (array_agg(utm_source ORDER BY received_at, id) FILTER (WHERE utm_source <> ''))[1] AS utm_source,
          (array_agg(utm_medium ORDER BY received_at, id) FILTER (WHERE utm_source <> ''))[1] AS utm_medium,
          (array_agg(utm_campaign ORDER BY received_at, id) FILTER (WHERE utm_source <> ''))[1] AS utm_campaign,
          (array_agg(country ORDER BY received_at, id) FILTER (WHERE country <> ''))[1] AS country,
          (array_agg(device ORDER BY received_at, id) FILTER (WHERE device <> ''))[1] AS device,
          count(*) FILTER (WHERE kind = 'page')::int AS pages,
          count(*) FILTER (WHERE kind IN ('click','whatsapp','email'))::int AS clicks,
          bool_or(kind IN ('whatsapp','email','form')) AS contacted,
          bool_or(kind = 'whatsapp') AS whatsapp,
          bool_or(kind = 'email') AS email,
          bool_or(kind IN ('whatsapp','email','form') AND confirmed_at IS NULL AND coalesce(c.data->>'receipt','pending')<>'filtered') AS pending,
          bool_or(coalesce(c.data->>'receipt','')='filtered') AS filtered_receipt,
          bool_or(confirmed_at IS NOT NULL) AS confirmed,
          bool_or(kind = 'click' AND (target IN ('tds','quote','download') OR starts_with(target,'download:') OR target ~ '^/([a-z-]+/)?products/[^/]+/?$')) AS key_click,
          bool_or(kind = 'click' AND target = 'tds') AS requested_tds,
          bool_or(kind = 'click' AND target = 'quote') AS opened_quote,
          bool_or(kind = 'click' AND (target = 'download' OR starts_with(target, 'download:'))) AS opened_download,
          bool_or(kind = 'page' AND path = ${page}) AS matches_page
        FROM visitor_events v JOIN active USING (session_id) LEFT JOIN visitor_cases c ON c.source_event=v.id
        GROUP BY v.session_id
      ), scoped AS (
      SELECT * FROM sessions WHERE nullif(${reference}, '') IS NOT NULL OR (
        (${page} = '' OR matches_page)
        AND (${country} = '' OR coalesce(country, 'unknown') = ${country})
        AND (${device} = '' OR coalesce(device, 'unknown') = ${device})
        AND CASE
          WHEN ${source} = 'channel:direct' THEN channel = 'direct' AND utm_source IS NULL
          WHEN starts_with(${source}, 'channel:') THEN channel = substr(${source}, 9)
          WHEN starts_with(${source}, 'domain:') THEN source = substr(${source}, 8)
          WHEN starts_with(${source}, 'utm:') THEN utm_source = substr(${source}, 5)
          ELSE position(lower(${source}) in lower(concat_ws(' ',source,channel,utm_source,utm_medium,utm_campaign))) > 0
        END)
      ), filtered AS (
        SELECT * FROM scoped WHERE nullif(${reference}, '') IS NOT NULL OR CASE ${status}
          WHEN 'pending' THEN pending
          WHEN 'contacted' THEN contacted
          WHEN 'engaged' THEN pages > 1 OR key_click OR contacted
          WHEN 'confirmed' THEN confirmed
          WHEN 'none' THEN NOT contacted
          WHEN 'whatsapp' THEN whatsapp
          WHEN 'email' THEN email
          ELSE true
        END
      ), contacts AS (
        SELECT v.session_id, v.received_at, v.path, v.target, v.kind, f.country,
          coalesce(nullif(f.utm_source,''),nullif(f.source,''),f.channel) AS origin,
          v.received_at >= ${start}::date::timestamp AT TIME ZONE 'Asia/Shanghai' AS current_period
        FROM visitor_events v JOIN filtered f USING(session_id)
        WHERE ${analysis} AND v.kind IN ('whatsapp','form','email')
          AND v.received_at >= ${periodStart}::date::timestamp AT TIME ZONE 'Asia/Shanghai'
          AND v.received_at < (${end}::date+1)::timestamp AT TIME ZONE 'Asia/Shanghai'
      ), breakdown AS (
        SELECT current_period, kind, origin, country, path, target, count(*)::int AS hits
        FROM contacts GROUP BY current_period, kind, origin, country, path, target
      ), listing AS (
      SELECT * FROM filtered WHERE (nullif(${before}, '') IS NULL OR
          (last_at, session_id) < (nullif(${before}, '')::timestamptz, nullif(${beforeSession}, '')::uuid))
      ORDER BY last_at DESC, session_id DESC LIMIT 51
      ), page_options AS (
        SELECT path, max(nullif(title, '')) AS title
        FROM visitor_events JOIN period USING (session_id) WHERE kind = 'page'
        GROUP BY path
      ), activity AS (
        SELECT v.session_id, v.path, v.kind, v.title, v.received_at,
          v.kind = 'page' AND starts_with(v.title, '404 | Page Not Found') AS missing_page
        FROM visitor_events v JOIN filtered USING (session_id)
        WHERE v.received_at >= ${start}::date::timestamp AT TIME ZONE 'Asia/Shanghai'
          AND v.received_at < (${end}::date + 1)::timestamp AT TIME ZONE 'Asia/Shanghai'
          AND v.kind IN ('page','whatsapp','email')
      ), missing AS (
        SELECT path, count(*)::int AS views, count(DISTINCT session_id)::int AS sessions,
          max(received_at) AS last_seen
        FROM activity WHERE missing_page GROUP BY path
      ), products AS (
        SELECT path, max(nullif(title, '')) AS title,
          count(DISTINCT session_id) FILTER (WHERE kind = 'page')::int AS sessions,
          count(*) FILTER (WHERE kind IN ('whatsapp', 'email'))::int AS clicks
        FROM activity a
        WHERE path ~ '^/([a-z-]+/)?products/[^/]+/?$' AND NOT missing_page
          -- Contact events have no title. Check the page seen before the click.
          AND (kind = 'page' OR NOT coalesce((
            SELECT starts_with(e.title, '404 | Page Not Found') FROM visitor_events e
            WHERE e.session_id = a.session_id AND e.path = a.path
              AND e.kind = 'page' AND e.received_at <= a.received_at
            ORDER BY e.received_at DESC, e.id DESC LIMIT 1
          ), false))
        GROUP BY path
        ORDER BY sessions DESC, clicks DESC, path LIMIT 15
      )
      SELECT
        coalesce((SELECT jsonb_agg(breakdown) FROM breakdown),'[]') AS breakdown,
        coalesce((SELECT jsonb_agg(c) FROM (
          SELECT session_id, received_at, path, target, country, origin FROM contacts
          WHERE kind='whatsapp' AND current_period ORDER BY received_at DESC LIMIT 501
        ) c),'[]') AS candidates,
        coalesce((SELECT jsonb_agg(listing ORDER BY last_at DESC, session_id DESC) FROM listing), '[]') AS rows,
        (SELECT jsonb_build_object('sessions', count(*), 'contacted', count(*) FILTER (WHERE contacted),
          'confirmed', count(*) FILTER (WHERE confirmed)) FROM scoped) AS overview,
        coalesce((SELECT jsonb_agg(page_options ORDER BY path) FROM page_options), '[]') AS pages,
        coalesce((SELECT jsonb_agg(DISTINCT source) FILTER (WHERE source <> '') FROM visitor_events
          JOIN period USING (session_id)), '[]') AS sources,
        coalesce((SELECT jsonb_agg(DISTINCT utm_source) FILTER (WHERE utm_source <> '') FROM visitor_events
          JOIN period USING (session_id)), '[]') AS campaign_sources,
        coalesce((SELECT jsonb_agg(DISTINCT country) FILTER (WHERE country <> '') FROM visitor_events
          JOIN period USING (session_id)), '[]') AS countries,
        (SELECT jsonb_build_object('views', count(*), 'sessions', count(DISTINCT session_id))
          FROM activity WHERE missing_page) AS missing_total,
        coalesce((SELECT jsonb_agg(missing ORDER BY views DESC, last_seen DESC, path) FROM missing), '[]') AS missing,
        coalesce((SELECT jsonb_agg(products ORDER BY sessions DESC, clicks DESC, path) FROM products), '[]') AS products
    `;
    if (analysis) return json({ breakdown: result.breakdown, candidates: result.candidates });
    return json({ ...result, rows: result.rows.slice(0, 50), more: result.rows.length > 50 });
  } catch (error) {
    console.error('Visitor dashboard read failed', String(error instanceof Error && 'code' in error ? error.code : error instanceof Error ? error.name : 'Unknown'));
    return json({ error: '暂时无法读取访客数据' }, 503);
  }
};

export const POST: APIRoute = async ({ request }) => {
  const denied = await authorize(request);
  if (denied) return denied;
  if (!sameOrigin(request)) return json({ error: '请求来源无效' }, 403);
  const sql = database();
  if (!sql) return json({ error: '尚未配置数据库' }, 503);
  try {
    const { id } = await request.json();
    if (typeof id !== 'string' || !idPattern.test(id)) return json({ error: '编号无效' }, 400);
    const [,rows] = await sql.transaction([sql`SELECT pg_advisory_xact_lock(746681058)`,sql`
      UPDATE visitor_events SET confirmed_at = coalesce(confirmed_at, now())
      WHERE id = ${id} AND kind IN ('whatsapp', 'email', 'form') AND NOT EXISTS (SELECT 1 FROM visitor_cases WHERE event_id=visitor_events.id) RETURNING id
    `]);
    return rows.length ? json({ ok: true }) : json({ error: '找不到联系记录' }, 404);
  } catch {
    return json({ error: '无法确认收件' }, 503);
  }
};
