// The HTML contains normal fragment links. With scripting disabled the index
// remains a scrolling list between the introduction and the product details.
function setupSections(nav: HTMLElement) {
  const header = document.querySelector<HTMLElement>('header[role="banner"]');
  const rail = nav.querySelector<HTMLElement>('#section-links');
  const back = nav.querySelector<HTMLButtonElement>('[data-back]');
  const next = nav.querySelector<HTMLButtonElement>('[data-next]');
  if (!header || !rail || !back || !next) return;

  const links = Array.from(rail.querySelectorAll<HTMLAnchorElement>('a[href^="#"]'));
  const targets = links.map(link => document.getElementById(link.hash.slice(1)));
  const direction = getComputedStyle(rail).direction === 'rtl' ? -1 : 1;
  const tall = matchMedia('(min-height: 36rem)');
  const dock = document.querySelector<HTMLElement>('body > nav[data-reader-actions]');
  const actions = document.querySelector<HTMLElement>('[data-product-hero] [data-product-contact]');
  const toTop = dock?.querySelector<HTMLButtonElement>('[data-product-top]');
  const matrices = document.querySelectorAll<HTMLElement>('[data-long-matrix]');
  let top = 0;
  let current: HTMLAnchorElement | undefined;
  let frame = 0;

  const updateButtons = () => {
    const start = rail.scrollLeft * direction;
    back.setAttribute('aria-disabled', String(start < 1));
    next.setAttribute('aria-disabled', String(start + rail.clientWidth >= rail.scrollWidth - 1));
  };
  const showLink = (link: HTMLAnchorElement) => {
    const bounds = rail.getBoundingClientRect();
    const box = link.getBoundingClientRect();
    if (box.left < bounds.left + 8 || box.right > bounds.right - 8) {
      // Only the horizontal list moves. Do not scroll the document on focus.
      rail.scrollLeft += (box.left + box.right - bounds.left - bounds.right) / 2;
    }
  };
  const followPage = () => {
    frame = 0;
    const position = nav.getBoundingClientRect();
    const line = top + (tall.matches ? position.height : 0) + Math.min(96, innerHeight * .18);
    let selected = links[0];
    for (const [index, target] of targets.entries()) {
      if (target && target.getBoundingClientRect().top <= line) selected = links[index];
    }
    nav.toggleAttribute('data-pinned', tall.matches && Math.abs(position.top - top) < 1);
    const beforeActions = !!actions && actions.getBoundingClientRect().bottom > top;
    dock?.toggleAttribute('data-before-actions', beforeActions);
    if (toTop && document.activeElement !== toTop) toTop.hidden = beforeActions;
    if (selected === current) return;
    current?.removeAttribute('aria-current');
    current = selected;
    current.setAttribute('aria-current', 'location');
    if (!nav.querySelector('a:focus-visible')) showLink(current);
  };
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(followPage);
  };
  let contacts: IntersectionObserver | undefined;
  const zones = document.querySelectorAll('[data-product-contact], [data-quick-panel], [data-quote-tool]');
  const watchContacts = () => {
    if (!dock || !('IntersectionObserver' in window)) return;
    contacts?.disconnect();
    const visible = new Set<Element>();
    contacts = new IntersectionObserver((entries, observer) => {
      if (contacts !== observer) return;
      for (const entry of entries) {
        if (entry.isIntersecting) visible.add(entry.target);
        else visible.delete(entry.target);
      }
      dock.toggleAttribute('data-inline-contact', visible.size > 0);
    }, { rootMargin: '-' + top + 'px 0px 0px 0px' });
    for (const zone of zones) contacts.observe(zone);
  };
  const measure = () => {
    const height = Math.ceil(header.getBoundingClientRect().height);
    if (top !== height) {
      top = height;
      document.documentElement.style.setProperty('--product-header-height', height + 'px');
      watchContacts();
    }
    nav.toggleAttribute('data-ready', top > 0);
    if (matrices.length) {
      document.documentElement.style.setProperty('--product-nav-height', nav.getBoundingClientRect().height + 'px');
      matrices.forEach(box => {
        const table = box.querySelector('table');
        box.toggleAttribute('data-columns-fit', !!table && tall.matches &&
          getComputedStyle(table).display === 'table' && table.offsetWidth <= box.clientWidth + 1 &&
          box.scrollWidth <= box.clientWidth + 1);
      });
    }
    const room = rail.clientWidth + back.offsetWidth + next.offsetWidth;
    nav.toggleAttribute('data-scrollable', rail.scrollWidth > room + 1);
    updateButtons();
    schedule();
  };

  toTop?.addEventListener('blur', schedule);
  toTop?.addEventListener('click', () => {
    document.getElementById('main-content')?.focus({ preventScroll: true });
    if (location.hash) history.pushState(null, '', location.pathname + location.search);
    window.scrollTo({ top: 0, behavior: tall.matches && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'instant' });
  });
  for (const [button, step] of [[back, -1], [next, 1]] as const) {
    button.addEventListener('click', () => {
      if (button.getAttribute('aria-disabled') !== 'true') {
        rail.scrollLeft += direction * step * Math.floor(rail.clientWidth * .82);
      }
    });
  }
  for (const link of links) link.addEventListener('focus', () => showLink(link));
  rail.addEventListener('scroll', updateButtons, { passive: true });
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', measure);
  window.addEventListener('pageshow', measure);
  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    observer.observe(nav);
    if (actions) observer.observe(actions);
    matrices.forEach(box => observer.observe(box));
  }
  document.fonts.ready.then(measure);
  measure();
}

const productNav = document.querySelector<HTMLElement>('[data-product-nav]');
if (productNav) setupSections(productNav);
