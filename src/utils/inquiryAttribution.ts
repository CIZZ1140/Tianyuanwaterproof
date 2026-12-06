const storageKey = 'tianyuan-inquiry-attribution';

export function getInquiryAttribution() {
  const referrer = document.referrer ? new URL(document.referrer) : null;
  const externalReferrer = referrer && referrer.origin !== window.location.origin ? referrer.hostname : '';
  const current = {
    landingPage: window.location.pathname,
    referrerHost: externalReferrer
  };

  try {
    const saved = window.sessionStorage.getItem(storageKey);
    if (saved && !externalReferrer) {
      const previous = JSON.parse(saved);
      if (typeof previous.landingPage === 'string' && previous.landingPage.startsWith('/') &&
        typeof previous.referrerHost === 'string') return previous as typeof current;
    }
    window.sessionStorage.setItem(storageKey, JSON.stringify(current));
  } catch {
    // Private browsing or a blocked storage policy must not interrupt an inquiry.
  }
  return current;
}
