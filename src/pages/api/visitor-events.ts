import { validTarget } from '../../lib/whatsapp.mjs';
import type { APIRoute } from 'astro';
import { campaignTag } from '../../lib/visitor-campaign';
import { database, idPattern, sameOrigin, visitorContext } from '../../lib/visitor-dashboard';

export const prerender = false;
const kinds = new Set(['page', 'click', 'whatsapp', 'email', 'form']);
const pathPattern = /^\/(?!\/)[a-z0-9_./%~-]{0,299}$/i;

export const POST: APIRoute = async ({ request }) => {
  if (!sameOrigin(request)) return new Response(null, { status: 403 });
  if (request.headers.get('sec-gpc') === '1' || request.headers.get('dnt') === '1') {
    return new Response(null, { status: 204 });
  }
  const sql = database();
  if (!sql || import.meta.env.PUBLIC_VISITOR_DASHBOARD !== 'true') return new Response(null, { status: 503 });
  if (!request.headers.get('content-type')?.startsWith('application/json') ||
      Number(request.headers.get('content-length')) > 2048) return new Response(null, { status: 400 });
  try {
    const body = await request.text();
    if (body.length > 2048) return new Response(null, { status: 413 });
    const { id, session, kind, path, target, source, channel, title, utmSource, utmMedium, utmCampaign } = JSON.parse(body);
    if (typeof id !== 'string' || typeof session !== 'string' || !idPattern.test(id) || !idPattern.test(session) ||
        !kinds.has(kind) || typeof path !== 'string' || !pathPattern.test(path)) {
      return new Response(null, { status: 400 });
    }
    const cleanTarget = kind === 'whatsapp' ? (typeof target === 'string' && validTarget(target) ? target : '')
      : typeof target === 'string' && (pathPattern.test(target) ||
      /^(button|download|external|quote|tds|menu|language|#[a-z0-9_-]{1,80})$/i.test(target) ||
      (target.startsWith('download:') && pathPattern.test(target.slice(9)))) ? target : '';
    const cleanSource = typeof source === 'string' && /^[a-z0-9.-]{1,150}$/i.test(source) ? source : '';
    const cleanChannel = ['direct', 'referral', 'search', 'paid', 'internal'].includes(channel) ? channel : 'direct';
    const cleanTitle = kind === 'page' && typeof title === 'string' ? title.trim().slice(0, 160) : '';
    const { country, device } = visitorContext(request.headers);
    const tagSource = kind === 'page' ? campaignTag(utmSource).toLowerCase() : '';
    await sql`
      INSERT INTO visitor_events (id, session_id, kind, path, target, source, channel, title, country, device, utm_source, utm_medium, utm_campaign)
      VALUES (${id}, ${session}, ${kind}, ${path}, ${cleanTarget}, ${cleanSource}, ${cleanChannel}, ${cleanTitle}, ${country}, ${device},
        ${tagSource}, ${tagSource ? campaignTag(utmMedium).toLowerCase() : ''}, ${tagSource ? campaignTag(utmCampaign) : ''})
      ON CONFLICT (id) DO NOTHING
    `;
    return new Response(null, { status: 204 });
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof TypeError) return new Response(null, { status: 400 });
    return new Response(null, { status: 503 });
  }
};
