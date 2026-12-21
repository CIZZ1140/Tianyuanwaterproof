import { campaignTag } from '../lib/visitor-campaign';

if (import.meta.env.PUBLIC_VISITOR_DASHBOARD === 'true' && navigator.doNotTrack !== '1' &&
    !('globalPrivacyControl' in navigator && navigator.globalPrivacyControl === true)) {
  type Kind = 'page' | 'click' | 'whatsapp' | 'email' | 'form';

  let current: { id: string; at: number } | undefined;
  function session() {
    let stored = current;
    try {
      const raw = localStorage.getItem('tianyuan-visitor');
      if (raw) stored = JSON.parse(raw);
    } catch {}
    const now = Date.now();
    current = {
      id: stored?.id && now - stored.at < 30 * 60_000 ? stored.id : crypto.randomUUID(),
      at: now
    };
    try { localStorage.setItem('tianyuan-visitor', JSON.stringify(current)); } catch {}
    return current.id;
  }

  const referrer = document.referrer ? new URL(document.referrer) : null;
  const params = new URLSearchParams(location.search);
  const internal = referrer?.origin === location.origin;
  const source = referrer && !internal ? referrer.hostname : '';
  const channel = params.has('gclid') || /^(cpc|ppc|paid)/i.test(params.get('utm_medium') || '') ? 'paid'
    : internal ? 'internal' : /(^|\.)(google\.[a-z.]+|bing\.com|baidu\.com|duckduckgo\.com)$/.test(source) ? 'search'
      : source ? 'referral' : 'direct';

  function track(kind: Kind, target = '', id = crypto.randomUUID()) {
    const title = kind === 'page' ? document.title.slice(0, 160) : '';
    const tags = kind === 'page' ? {
      utmSource: campaignTag(params.get('utm_source')), utmMedium: campaignTag(params.get('utm_medium')),
      utmCampaign: campaignTag(params.get('utm_campaign'))
    } : {};
    const body = JSON.stringify({ id, session: session(), kind, target, path: location.pathname, source, channel, title, ...tags });
    const blob = new Blob([body], { type: 'application/json' });
    if (!navigator.sendBeacon?.('/api/visitor-events/', blob)) {
      void fetch('/api/visitor-events/', { method: 'POST', body: blob, keepalive: true }).catch(() => {});
    }
  }

  track('page');
  window.addEventListener('tianyuan:form-success', () => track('form'));
  document.addEventListener('click', event => {
    if (!(event.target instanceof Element)) return;
    const control = event.target.closest('a[href], button, [role="button"]');
    if (!control) return;
    if (!(control instanceof HTMLAnchorElement)) {
      const label = (control.getAttribute('aria-label') || '').toLowerCase();
      track('click', /language|语言/.test(label) ? 'language' : /menu|菜单/.test(label) ? 'menu' : 'button');
      return;
    }
    const link = new URL(control.href, location.href);
    const kind = link.protocol === 'mailto:' ? 'email'
      : link.hostname === 'wa.me' || link.hostname === 'api.whatsapp.com' ? 'whatsapp' : null;
    if (!kind) {
      let target = 'external';
      if (link.origin === location.origin) {
        const intent = link.searchParams.get('intent');
        target = link.pathname.endsWith('/contact/') && (intent === 'quote' || intent === 'tds') ? intent
          : control.hasAttribute('download') || /\.pdf$/i.test(link.pathname) ? 'download:' + link.pathname
          : link.pathname === location.pathname && link.hash ? link.hash : link.pathname;
      } else if (control.hasAttribute('download') || /\.pdf$/i.test(link.pathname)) {
        target = 'download';
      }
      track('click', target);
      return;
    }

    if (kind === 'whatsapp') {
      track(kind, control.dataset.waTarget || '');
      return;
    }
    const id = crypto.randomUUID();
    const reference = 'TY-' + id;
    const originalHref = control.getAttribute('href')!;
    const key = 'subject';
    const originalText = link.searchParams.get(key);
    link.searchParams.set(key, originalText ? originalText + ' [' + reference + ']' : '[' + reference + ']');
    // Mail clients may interpret plus signs literally in a mailto subject.
    link.search = link.search.replace(/\+/g, '%20');
    control.href = link.href;
    track(kind, '', id);
    setTimeout(() => {
      if (control.href === link.href) control.setAttribute('href', originalHref);
    }, 0);
  }, true);
}
