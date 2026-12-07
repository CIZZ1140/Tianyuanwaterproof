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
  if (!password || password.length < 24) return new Response('看板尚未配置', { status: 503, headers });
  const expected = Buffer.from('Basic ' + Buffer.from('dashboard:' + password).toString('base64'));
  const supplied = Buffer.from(request.headers.get('authorization') || '');
  if (supplied.length === expected.length && timingSafeEqual(supplied, expected)) return null;
  return new Response('请输入看板账号密码', {
    status: 401,
    headers: { ...headers, 'WWW-Authenticate': 'Basic realm="Visitor dashboard", charset="UTF-8"' }
  });
}

export function sameOrigin(request: Request) {
  return request.headers.get('origin') === new URL(request.url).origin;
}
