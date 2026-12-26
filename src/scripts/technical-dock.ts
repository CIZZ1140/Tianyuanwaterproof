// A floating contact link should never intercept a document request or a check.
const dock = document.querySelector('[data-floating-quote]')?.closest('nav');
const controls = document.querySelectorAll<HTMLElement>('[data-keep-clear]');
if (dock && controls.length && 'IntersectionObserver' in window) {
  let observer: IntersectionObserver | undefined;
  const observeControls = () => {
    observer?.disconnect();
    dock.removeAttribute('data-file-overlap');
    const bounds = dock.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;

    // Limit the observed rectangle to the actual corner occupied by the dock.
    const margins = [bounds.top, innerWidth - bounds.right, innerHeight - bounds.bottom, bounds.left]
      .map(edge => -Math.max(0, Math.floor(edge) - 3) + 'px').join(' ');
    const covered = new Set<Element>();
    observer = new IntersectionObserver((entries, active) => {
      if (active !== observer) return;
      for (const entry of entries) {
        if (entry.isIntersecting) covered.add(entry.target);
        else covered.delete(entry.target);
      }
      dock.toggleAttribute('data-file-overlap', covered.size > 0);
    }, { rootMargin: margins });
    for (const node of controls) observer.observe(node);
  };
  observeControls();
  window.addEventListener('resize', observeControls);
}
