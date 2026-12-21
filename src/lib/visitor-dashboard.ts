import { neon } from '@neondatabase/serverless';

export const idPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
export const headers = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' };

export function database() {
  const url = process.env.VISITOR_DATABASE_URL || process.env.VISITOR_DATABASE_POSTGRES_URL;
  return url ? neon(url) : null;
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
