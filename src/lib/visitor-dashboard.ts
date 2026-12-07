import { timingSafeEqual } from 'node:crypto';
import { neon } from '@neondatabase/serverless';

export const idPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
export const headers = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' };

export function database() {
  const url = process.env.VISITOR_DATABASE_URL || process.env.VISITOR_DATABASE_POSTGRES_URL;
  return url ? neon(url) : null;
}

export function authorize(request: Request) {
  const password = process.env.VISITOR_DASHBOARD_PASSWORD;
  if (!password) return new Response('看板尚未配置登录密码', { status: 503, headers });
  if (password.length < 24) return new Response('看板登录密码需要至少 24 个字符', { status: 503, headers });
  const expected = Buffer.from('Basic ' + Buffer.from('dashboard:' + password).toString('base64'));
  const supplied = Buffer.from(request.headers.get('authorization') || '');
  if (supplied.length === expected.length && timingSafeEqual(supplied, expected)) return null;
  return new Response('请输入看板账号密码', {
    status: 401,
    headers: { ...headers, 'WWW-Authenticate': 'Basic realm="Visitor dashboard", charset="UTF-8"' }
  });
}

export function sameOrigin(request: Request) {
  const origin = process.env.VERCEL_ENV === 'production'
    ? 'https://www.tyuanwaterproof.com'
    : new URL(request.url).origin;
  return request.headers.get('origin') === origin;
}

export function visitorContext(headers: Headers) {
  const code = headers.get('x-vercel-ip-country')?.toUpperCase() || '';
  const country = /^[A-Z]{2}$/.test(code) && code !== 'ZZ' && code !== 'XX' ? code : '';
  const userAgent = headers.get('user-agent') || '';
  const mobileHint = headers.get('sec-ch-ua-mobile');
  let device = '';
  if (/iPad|Tablet|Kindle|Silk\/|PlayBook/i.test(userAgent) ||
      (/Android/i.test(userAgent) && !/Mobile|Phone/i.test(userAgent) && mobileHint !== '?1')) {
    device = 'tablet';
  } else if (mobileHint === '?1' || /Mobile|iPhone|iPod|Windows Phone/i.test(userAgent)) {
    device = 'mobile';
  } else if (/Windows NT|Macintosh|CrOS|X11|Linux x86/i.test(userAgent)) {
    device = 'desktop';
  }
  return { country, device };
}
