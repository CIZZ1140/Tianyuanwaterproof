import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { database, headers, sameOrigin } from './visitor-dashboard';

export const dashboardHeaders = {
  ...headers, 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin',
  'Content-Security-Policy': "frame-ancestors 'none'; form-action 'self'; base-uri 'none'"
};
const cookieName = '__Host-ty-dashboard';
const cookie = cookieName + '=';
const flags = '; Path=/; Secure; HttpOnly; SameSite=Lax';
const secret = () => process.env.VISITOR_DASHBOARD_PASSWORD || '';
const hash = (type: string, value: string) =>
  createHmac('sha256', secret()).update(type + ':' + value).digest('hex');
function sessionId(req: Request) {
  const token = req.headers.get('cookie')?.split(';').map(s => s.trim())
    .find(s => s.startsWith(cookie))?.slice(cookie.length);
  return token && /^[A-Za-z0-9_-]{43}$/.test(token) ? hash('session', token) : null;
}
function sessionCookie(value: string) {
  const h = new Headers(dashboardHeaders);
  h.set('Set-Cookie', cookie + value + flags);
  return new Response(null, { status: 204, headers: h });
}
const unavailable = () => Response.json({ error: '登录服务暂时不可用，请稍后重试' },
  { status: 503, headers: dashboardHeaders });

export async function authorize(request: Request) {
  const id = sessionId(request);
  if (id) {
    try {
      const sql = database();
      if (!sql || secret().length < 24) return unavailable();
      const rows = await sql`SELECT 1 FROM dashboard_sessions WHERE token_hash = ${id} AND expires_at > now()`;
      if (rows.length) return null;
    } catch { return unavailable(); }
  }
  return Response.json({ error: '请重新登录' }, { status: 401, headers: dashboardHeaders });
}

export async function changeSession(request: Request) {
  if (!sameOrigin(request)) return new Response(null, { status: 403, headers: dashboardHeaders });
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json'
      || Number(request.headers.get('content-length')) > 8192)
    return new Response(null, { status: 400, headers: dashboardHeaders });
  try {
    const sql = database();
    if (!sql || secret().length < 24) return unavailable();
    const body = await request.text();
    if (body.length > 8192) return new Response(null, { status: 413, headers: dashboardHeaders });
    let form;
    try { form = JSON.parse(body); } catch { return new Response(null, { status: 400, headers: dashboardHeaders }); }
    if (form?.action !== 'logout' && (form?.action !== 'login' ||
        typeof form.username !== 'string' || typeof form.password !== 'string')) {
      return new Response(null, { status: 400, headers: dashboardHeaders });
    }
    const id = sessionId(request);
    if (form.action === 'logout') {
      if (id) await sql`DELETE FROM dashboard_sessions WHERE token_hash = ${id}`;
      return sessionCookie('; Max-Age=0');
    }
    // Vercel supplies the client address. Store only a keyed digest.
    const source = hash('ip', request.headers.get('x-vercel-forwarded-for')?.split(',')[0].trim() || 'local');
    const [bucket] = await sql`
      INSERT INTO dashboard_attempts AS a (source_hash, attempts, expires_at)
      VALUES (${source}, 1, now() + interval '15 minutes')
      ON CONFLICT (source_hash) DO UPDATE SET
        attempts = CASE WHEN a.expires_at <= now() THEN 1 ELSE a.attempts + 1 END,
        expires_at = CASE WHEN a.expires_at <= now() THEN excluded.expires_at ELSE a.expires_at END
      WHERE a.attempts < 5 OR a.expires_at <= now()
      RETURNING attempts`;
    if (!bucket) return new Response(null, { status: 429, headers: dashboardHeaders });
    const matches = timingSafeEqual(Buffer.from(hash('password', form.password)),
      Buffer.from(hash('password', secret())));
    if (!matches || form.username !== 'dashboard') return new Response(null, { status: 401, headers: dashboardHeaders });

    const token = randomBytes(32).toString('base64url');
    const remember = form.remember === 'yes';
    const seconds = remember ? 30 * 24 * 60 * 60 : 43200;
    await sql.transaction([
      sql`DELETE FROM dashboard_attempts WHERE source_hash = ${source} OR expires_at <= now()`,
      sql`DELETE FROM dashboard_sessions WHERE expires_at <= now() OR token_hash = ${id}`,
      sql`INSERT INTO dashboard_sessions (token_hash, expires_at)
          VALUES (${hash('session', token)}, now() + ${seconds}::int * interval '1 second')`
    ]);
    return sessionCookie(token + (remember ? '; Max-Age=' + seconds : ''));
  } catch { return unavailable(); }
}
