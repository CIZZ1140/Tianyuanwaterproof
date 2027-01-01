// A product may open this list in a separate tab with a catalog selection.
// Only the named row receives its own option. Never copy query text into HTML.
function prepareDocumentChoice() {
  const entries = Array.from(document.querySelectorAll<HTMLAnchorElement>('a[data-doc-request]'))
    .map(link => ({
      link,
      original: link.getAttribute('href')!,
      options: Array.from(link.closest('li')?.querySelectorAll<HTMLElement>('[data-document-option]') ?? []),
    }));

  const sync = () => {
    const params = new URLSearchParams(location.search);
    const item = params.getAll('item');
    const grade = params.getAll('grade');
    for (const { link, original, options } of entries) {
      if (!options.length) continue;
      const slug = link.dataset.docRequest;
      const selected = item.length === 1 && item[0] === slug && grade.length === 1 &&
        location.hash === '#request-' + slug
        ? options.find(node => node.dataset.documentOption === grade[0]) : undefined;
      for (const option of options) option.hidden = option !== selected;
      const url = new URL(original, location.href);
      if (selected) url.searchParams.set('grade', selected.dataset.documentOption!);
      link.setAttribute('href', selected ? url.pathname + url.search + url.hash : original);
    }
  };
  window.addEventListener('pageshow', sync);
  window.addEventListener('hashchange', sync);
  sync();
}

prepareDocumentChoice();
