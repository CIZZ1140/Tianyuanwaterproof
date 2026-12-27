// All listings and category links are present before the optional filters load.
function enhanceCatalog(root: HTMLElement) {
  const controls = root.querySelector<HTMLElement>('[data-catalog-controls]')!;
  const search = root.querySelector<HTMLInputElement>('#catalog-search')!;
  const select = root.querySelector<HTMLSelectElement>('#catalog-category')!;
  const choices = root.querySelectorAll<HTMLButtonElement>('[data-category-filter]');
  const links = root.querySelectorAll<HTMLAnchorElement>('[data-category-page]');
  const quotes = document.querySelectorAll<HTMLAnchorElement>('[data-catalog-quote], [data-floating-quote]');
  const heading = root.querySelector<HTMLElement>('#list-title')!;
  const total = root.querySelector<HTMLElement>('#list-count')!;
  const empty = root.querySelector<HTMLElement>('#catalog-empty')!;
  const all = select.options[0].value;

  // Fold Latin accents without removing Thai vowels or tone marks.
  const normalize = (s: string) => s.toLowerCase().normalize('NFD')
    .replace(/[\u0300-\u036f\u0640\u064b-\u065f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, ' ')
    .trim();
  const cards = Array.from(root.querySelectorAll<HTMLElement>('[data-product-card]'), card => {
    const slug = card.dataset.slug ?? '';
    const name = card.querySelector('h3')!.textContent ?? '';
    const blurb = card.querySelector('[data-product-summary]')!.textContent ?? '';
    const category = card.querySelector('p')!.textContent ?? '';
    const label = normalize([slug, name, category, blurb, slug.includes('polyurethane') ? 'PU' : ''].join(' '));
    return { card, label, words: new Set(label.split(' ')) };
  });

  function filter() {
    const category = select.value;
    const filters = search.value.split(/[,،/]/).map(normalize).filter(Boolean);
    let count = 0;
    for (const { card, label, words } of cards) {
      const inGroup = category === all || card.dataset.category === category;
      const matches = !filters.length || filters.some(query => query.split(' ').every(term =>
        /^(app|pu|pp|pe|js|tpo|pvc|sbs|tpe)$/.test(term) ? words.has(term) : label.includes(term)
      ));
      card.hidden = !(inGroup && matches);
      if (!card.hidden) count++;
    }
    for (const button of choices) {
      button.setAttribute('aria-pressed', String(button.dataset.categoryFilter === category));
    }
    for (const link of links) link.hidden = link.dataset.categoryPage !== category;
    for (const link of quotes) {
      const destination = new URL(link.href);
      destination.search = '';
      if (category !== all) {
        destination.searchParams.set('category', category);
        destination.searchParams.set('intent', 'quote');
        destination.searchParams.set('source', location.pathname);
      }
      link.href = destination.href;
    }
    heading.textContent = select.selectedOptions[0].textContent;
    total.textContent = String(count);
    empty.hidden = count > 0;
  }

  const reset = () => {
    search.value = '';
    select.value = all;
    filter();
    search.focus();
  };
  for (const button of choices) {
    button.addEventListener('click', () => {
      select.value = button.dataset.categoryFilter!;
      filter();
    });
  }
  search.addEventListener('input', filter);
  select.addEventListener('change', filter);
  root.querySelector('#catalog-reset')!.addEventListener('click', reset);
  root.querySelector('[data-show-all]')!.addEventListener('click', reset);
  window.addEventListener('pageshow', filter);
  filter();
  controls.hidden = false;

  // Both the dropdown and the desktop category list can pass behind the bottom bar.
  const dock = document.querySelector('[data-floating-quote]')?.closest('nav');
  if (dock && 'IntersectionObserver' in window) {
    const filters = controls.closest('aside') ?? controls;
    let observer: IntersectionObserver | undefined;
    function checkDock() {
      observer?.disconnect();
      observer = undefined;
      if (!dock || getComputedStyle(dock).flexDirection !== 'row') {
        root.removeAttribute('data-filter-overlap');
        return;
      }
      const top = Math.max(0, Math.floor(dock.getBoundingClientRect().top) - 4);
      // Keep the new viewport clear before the first observer notification arrives.
      const rect = filters.getBoundingClientRect();
      root.toggleAttribute('data-filter-overlap', rect.bottom >= top && rect.top <= innerHeight);
      observer = new IntersectionObserver((entries, active) => {
        if (active !== observer || !entries.length) return;
        // A resize and a scroll can enqueue opposite states for this one target.
        root.toggleAttribute('data-filter-overlap', entries[entries.length - 1].isIntersecting);
      }, { rootMargin: '-' + top + 'px 0px 0px' });
      observer.observe(filters);
    }
    checkDock();
    window.addEventListener('resize', checkDock);
  }
}

const catalog = document.querySelector<HTMLElement>('[data-catalog]');
if (catalog) enhanceCatalog(catalog);
