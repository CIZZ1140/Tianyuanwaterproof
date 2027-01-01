// Keep the compact preview and the on-demand viewer on the same slide.
// All image URLs are supplied by the build, including the largest local copy.
function setupGallery(main: HTMLImageElement) {
  const slides = Array.from(document.querySelectorAll<HTMLButtonElement>('.gallery-thumb'));
  const notes = document.querySelectorAll<HTMLElement>('[data-gallery-note]');
  const trigger = document.querySelector<HTMLButtonElement>('[data-image-trigger]');
  const dialog = document.querySelector<HTMLDialogElement>('[data-image-viewer]');
  let selected = Math.max(0, slides.findIndex(s => s.getAttribute('aria-pressed') === 'true'));
  let timer: number | undefined;
  const cancelPreview = () => window.clearTimeout(timer);

  const recover = () => {
    if (!main.complete || main.naturalWidth) return;
    const fallback = main.dataset.fallback;
    if (main.hasAttribute('srcset')) {
      const failed = main.currentSrc;
      main.removeAttribute('srcset');
      main.removeAttribute('sizes');
      if (failed !== main.src) return;
    }
    if (fallback && main.src !== new URL(fallback, document.baseURI).href) main.src = fallback;
  };
  main.addEventListener('error', recover);
  recover();

  function choose(index: number) {
    cancelPreview();
    const slide = slides[index];
    if (!slide || (selected === index && main.naturalWidth)) return;
    const { full, display, enlarged, alt } = slide.dataset;
    if (!full || !display) return;
    selected = index;
    for (const item of slides) {
      item.classList.toggle('active', item === slide);
      item.setAttribute('aria-pressed', String(item === slide));
    }
    for (const note of notes) note.hidden = note.dataset.galleryNote !== String(index);
    main.dataset.fallback = full;
    main.dataset.enlarged = enlarged || display;
    // Update candidates before sizes to avoid re-requesting the old image.
    for (const name of ['srcset', 'sizes']) {
      const value = slide.dataset[name];
      if (main.getAttribute(name) === value) continue;
      if (value) main.setAttribute(name, value);
      else main.removeAttribute(name);
    }
    if (main.getAttribute('src') !== display) main.src = display;
    main.alt = alt || '';
    for (const name of ['width', 'height']) {
      const value = slide.dataset[name];
      if (value) main.setAttribute(name, value);
    }
  }
  slides.forEach((slide, index) => {
    slide.addEventListener('click', () => choose(index));
    slide.addEventListener('pointerenter', event => {
      if (event.pointerType !== 'mouse' || dialog?.open) return;
      cancelPreview();
      timer = window.setTimeout(() => choose(index), 150);
    });
    slide.addEventListener('pointerleave', cancelPreview);
    slide.addEventListener('pointercancel', cancelPreview);
  });

  if (!dialog || !trigger || !dialog.showModal) return;
  const frame = dialog.querySelector<HTMLElement>('[data-viewer-frame]')!;
  const surface = dialog.querySelector<HTMLElement>('[data-viewer-surface]')!;
  const caption = dialog.querySelector<HTMLElement>('[data-viewer-caption]')!;
  const count = dialog.querySelector<HTMLElement>('[data-viewer-count]');
  const percent = dialog.querySelector<HTMLElement>('[data-viewer-percent]')!;
  const unavailable = dialog.querySelector<HTMLElement>('[data-viewer-error]')!;
  const fallback = dialog.querySelector<HTMLElement>('[data-viewer-fallback]')!;
  const plus = dialog.querySelector<HTMLButtonElement>('[data-viewer-plus]')!;
  const minus = dialog.querySelector<HTMLButtonElement>('[data-viewer-minus]')!;
  const fit = dialog.querySelector<HTMLButtonElement>('[data-viewer-fit]')!;
  const scales = [1, 1.5, 2, 3];
  let step = 0;
  let current: HTMLImageElement | undefined;
  let drag: { id: number; x: number; y: number } | undefined;
  const buttons = () => {
    const loading = !current?.naturalWidth;
    plus.disabled = loading || step === scales.length - 1;
    minus.disabled = loading || step === 0;
    fit.disabled = loading;
    percent.textContent = Math.round(scales[step] * 100) + '%';
    frame.toggleAttribute('data-pan', step > 0);
  };
  function scale(to: number, center = false) {
    if (!current?.naturalWidth || !frame.offsetWidth || !frame.offsetHeight) return;
    const x = center ? .5 : (frame.scrollLeft + frame.clientWidth / 2) / frame.scrollWidth;
    const y = center ? .5 : (frame.scrollTop + frame.clientHeight / 2) / frame.scrollHeight;
    step = Math.max(0, Math.min(scales.length - 1, to));
    const ratio = Math.min(frame.offsetWidth / current.naturalWidth, frame.offsetHeight / current.naturalHeight);
    current.style.width = Math.floor(current.naturalWidth * ratio * scales[step]) + 'px';
    current.style.height = Math.floor(current.naturalHeight * ratio * scales[step]) + 'px';
    frame.scrollLeft = x * frame.scrollWidth - frame.clientWidth / 2;
    frame.scrollTop = y * frame.scrollHeight - frame.clientHeight / 2;
    buttons();
  }

  function displaySlide() {
    // Use a fresh element for every selection. A slow response from the
    // previous photo must never replace a more recent one.
    const image = new Image();
    current = image;
    step = 0;
    drag = undefined;
    caption.textContent = main.alt;
    if (count) count.textContent = String(selected + 1) + ' / ' + slides.length;
    unavailable.hidden = fallback.hidden = true;
    frame.setAttribute('aria-busy', 'true');
    surface.replaceChildren();
    buttons();
    image.alt = main.alt;
    image.draggable = false;
    image.addEventListener('load', () => {
      if (image !== current) return;
      surface.replaceChildren(image);
      frame.removeAttribute('aria-busy');
      scale(0, true);
    });
    image.addEventListener('error', () => {
      if (image !== current) return;
      if (image.src !== main.src && fallback.hidden) {
        fallback.hidden = false;
        image.src = main.src;
        return;
      }
      frame.removeAttribute('aria-busy');
      fallback.hidden = true;
      unavailable.hidden = false;
    });
    image.src = main.dataset.enlarged || main.src;
  }
  function advance(direction: number) {
    if (slides.length < 2) return;
    choose((selected + direction + slides.length) % slides.length);
    displaySlide();
  }

  trigger.hidden = false;
  trigger.addEventListener('click', () => {
    cancelPreview();
    dialog.showModal();
    displaySlide();
  });
  dialog.querySelector('[data-viewer-close]')!.addEventListener('click', () => dialog.close());
  dialog.querySelector('[data-viewer-prev]')?.addEventListener('click', () => advance(-1));
  dialog.querySelector('[data-viewer-next]')?.addEventListener('click', () => advance(1));
  minus.addEventListener('click', () => scale(step - 1));
  plus.addEventListener('click', () => scale(step + 1));
  fit.addEventListener('click', () => scale(0, true));
  frame.addEventListener('dblclick', () => scale(step ? 0 : 2, true));
  // Native scrolling handles touch. Mouse dragging is useful on desktop.
  frame.addEventListener('pointerdown', event => {
    if (!step || event.button !== 0 || event.pointerType !== 'mouse') return;
    drag = { id: event.pointerId, x: event.clientX + frame.scrollLeft, y: event.clientY + frame.scrollTop };
    frame.setPointerCapture(event.pointerId);
  });
  frame.addEventListener('pointermove', event => {
    if (event.pointerId !== drag?.id) return;
    frame.scrollLeft = drag.x - event.clientX;
    frame.scrollTop = drag.y - event.clientY;
  });
  frame.addEventListener('lostpointercapture', () => { drag = undefined; });
  dialog.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const rtl = document.documentElement.dir === 'rtl' ? -1 : 1;
    if (event.key === '+' || event.key === '=') scale(step + 1);
    else if (event.key === '-') scale(step - 1);
    else if (event.key === '0') scale(0, true);
    else if (step && event.key.startsWith('Arrow')) {
      frame.scrollBy({
        left: event.key === 'ArrowRight' ? 70 : event.key === 'ArrowLeft' ? -70 : 0,
        top: event.key === 'ArrowDown' ? 70 : event.key === 'ArrowUp' ? -70 : 0,
      });
    } else if (event.key === 'ArrowRight') advance(rtl);
    else if (event.key === 'ArrowLeft') advance(-rtl);
    else return;
    event.preventDefault();
  });
  dialog.addEventListener('click', event => {
    const box = dialog.getBoundingClientRect();
    if (event.target === dialog && (event.clientX < box.left || event.clientX > box.right ||
        event.clientY < box.top || event.clientY > box.bottom)) dialog.close();
  });
  dialog.addEventListener('close', () => {
    current = drag = undefined;
    surface.replaceChildren();
    trigger.focus({ preventScroll: true });
  });
  new ResizeObserver(() => scale(step)).observe(frame);
}

const productImage = document.querySelector<HTMLImageElement>('[data-product-hero] #main-product-image');
if (productImage) setupGallery(productImage);
