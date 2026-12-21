const root = document.querySelector<HTMLElement>("#metal-detail");
if (root) setup(root);

function setup(page: HTMLElement) {
  const one = <T extends HTMLElement = HTMLElement>(s: string) =>
    page.querySelector<T>(s)!;
  const all = <T extends HTMLElement = HTMLElement>(s: string) =>
    Array.from(page.querySelectorAll<T>(s));
  const press = (el: HTMLElement, state: boolean) =>
    el.setAttribute("aria-pressed", String(state));
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const picture = one<HTMLButtonElement>(".mr-picture");
  const image = one<HTMLImageElement>(".mr-picture img");
  const thumbs = all(".mr-thumbs button");
  const caption = one("figcaption span");
  const modal = one<HTMLDialogElement>("dialog");
  let photo = 0;
  function showPhoto(index: number) {
    photo = (index + thumbs.length) % thumbs.length;
    const current = thumbs[photo];
    image.removeAttribute("srcset");
    image.src = current.dataset.full!;
    image.alt = current.querySelector("img")!.alt;
    caption.textContent = current.title;
    one(".mr-picture span").textContent =
      "0" + (photo + 1) + " / 0" + thumbs.length;
    thumbs.forEach((el, i) => press(el, i === photo));
  }
  thumbs.forEach((el, i) => (el.onclick = () => showPhoto(i)));
  let touch: Touch | undefined;
  picture.ontouchstart = (e) => {
    touch = e.touches[0];
  };
  picture.addEventListener(
    "touchend",
    (e) => {
      const end = e.changedTouches[0];
      if (!touch || !end) return;
      const dx = end.clientX - touch.clientX;
      if (
        Math.abs(dx) > 40 &&
        Math.abs(dx) > Math.abs(end.clientY - touch.clientY)
      ) {
        e.preventDefault();
        showPhoto(photo + (dx < 0 ? 1 : -1));
      }
    },
    { passive: false },
  );
  picture.onclick = () => {
    const large = one<HTMLImageElement>("dialog img");
    large.hidden = false;
    large.src = thumbs[photo].dataset.full!;
    large.alt = image.alt;
    one("dialog p").textContent = caption.textContent;
    modal.showModal();
  };
  modal.onclick = (e) => {
    if (e.target === modal) modal.close();
  };
  one("dialog button").onclick = () => modal.close();

  const kind = one<HTMLSelectElement>("#mr-kind");
  const field = one<HTMLTextAreaElement>("#mr-message");
  const detail = one<HTMLSelectElement>("#mr-node");
  const title = one("h1").textContent!.trim();
  const cards = all(".mr-cut");
  cards.forEach((card, i) => (card.hidden = i !== 0));
  page.classList.add("mr-ready");
  const pins = all("[data-spot]");
  const trace = (i: number) => {
    if (!reduced.matches)
      cards[i].querySelector(".mr-trace")!.animate(
        [
          { strokeDasharray: "1", strokeDashoffset: 1 },
          { strokeDasharray: "1", strokeDashoffset: 0 },
        ],
        { duration: 1250, easing: "ease-in-out" },
      );
  };
  let previous = "";
  function updateMessage() {
    const topic = detail.selectedIndex
      ? detail.selectedOptions[0].textContent!.trim()
      : "";
    const intent = kind.selectedOptions[0].textContent!.trim();
    const compose = (label: string, place: string) =>
      [title, label, place, place ? field.placeholder : ""]
        .filter(Boolean)
        .join("\n");
    const request = compose(intent, topic);
    // The customer's own text always wins. The dropdown still carries the selected detail.
    if (!field.value || field.value === previous) field.value = request;
    previous = request;
    document
      .querySelectorAll<HTMLAnchorElement>(
        '#metal-detail [data-chat],nav:has([data-floating-quote]) a[href*="wa.me"]',
      )
      .forEach((link) => {
        const url = new URL(link.href);
        const text = link.closest(".mr-cuts")
          ? compose(
              one('[data-kind="detail"]').textContent!.trim(),
              one(".mr-cut:not([hidden]) h3").textContent!.trim(),
            )
          : request;
        url.searchParams.set(
          "text",
          text + "\n" + location.origin + location.pathname,
        );
        link.href = url.href;
      });
  }
  function selectNode(index: number) {
    pins.forEach((el) => press(el, Number(el.dataset.spot) === index));
    cards.forEach((el, i) => (el.hidden = i !== index));
    if (index >= 0) trace(index);
    detail.selectedIndex = index + 1;
    updateMessage();
  }
  pins.forEach(
    (el) =>
      (el.onclick = () => {
        kind.value = one<HTMLOptionElement>("[data-kind=detail]").value;
        selectNode(Number(el.dataset.spot));
        if (matchMedia("(max-width: 800px)").matches)
          one(".mr-cuts").scrollIntoView({ block: "nearest" });
      }),
  );
  all(".mr-replay").forEach((el, i) => (el.onclick = () => trace(i)));
  detail.onchange = () => {
    if (detail.selectedIndex) selectNode(detail.selectedIndex - 1);
    else updateMessage();
  };
  kind.onchange = updateMessage;
  all("[data-intent]").forEach(
    (el) =>
      (el.onclick = () => {
        kind.selectedIndex = Array.from(kind.options).findIndex(
          (o) => o.dataset.kind === el.dataset.intent,
        );
        if (el.dataset.intent === "detail" && !detail.selectedIndex)
          detail.selectedIndex = cards.findIndex((c) => !c.hidden) + 1;
        updateMessage();
      }),
  );
  updateMessage();
  one("[data-focus-fastener]").onclick = () => selectNode(0);
  const rail = document.querySelector<HTMLAnchorElement>(
    "[data-floating-quote]",
  );
  rail?.addEventListener("click", () => {
    kind.selectedIndex = 0;
    updateMessage();
  });
  const layers = all("#system .mr-layer");
  layers.forEach(
    (el, index) =>
      (el.onclick = () => {
        layers.forEach((btn, i) => press(btn, i === index));
        page
          .querySelectorAll("[data-layer-art]")
          .forEach((art, i) => art.classList.toggle("mr-lit", index === i));
      }),
  );

  const steps = all(".mr-stage"),
    film = page.querySelector<SVGSVGElement>(".mr-film")!;
  const run = one("[data-run]"),
    labels = all("[data-run] span");
  const duration = 3200;
  let frame = 0,
    elapsed = 0,
    start = 0;
  function draw(ms: number) {
    const index = Math.min(steps.length - 1, Math.floor(ms / duration));
    const progress = reduced.matches
      ? 0.85
      : Math.min(1, (ms - index * duration) / duration);
    steps.forEach((el, i) => press(el, i === index));
    film.dataset.stage = String(index);
    film.style.setProperty("--travel", progress * 310 + "px");
    film.style.setProperty("--scan", progress * 170 + "px");
    film.style.setProperty("--remaining", String(1 - progress));
    film.style.setProperty("--front", 121 + progress * 310 + "px");
    film.style.setProperty("--back", 30 + progress * 310 + "px");
  }
  function pause() {
    cancelAnimationFrame(frame);
    frame = 0;
    labels[0].hidden = false;
    labels[1].hidden = true;
  }
  function tick(time: number) {
    elapsed = Math.max(0, time - start);
    draw(elapsed);
    if (elapsed >= steps.length * duration) pause();
    else frame = requestAnimationFrame(tick);
  }
  function play() {
    pause();
    if (elapsed >= steps.length * duration) elapsed = 0;
    labels[0].hidden = true;
    labels[1].hidden = false;
    start = performance.now() - elapsed;
    frame = requestAnimationFrame(tick);
  }
  run.onclick = () => (frame ? pause() : play());
  one("[data-reset]").onclick = () => {
    elapsed = 0;
    play();
  };
  steps.forEach(
    (btn, i) =>
      (btn.onclick = () => {
        pause();
        elapsed = (i + 0.8) * duration;
        draw(elapsed);
      }),
  );
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause();
  });
  const dock = one(".mr-dock"),
    actions = one("#mr-actions"),
    form = one("#inquiry");
  const updateDock = () =>
    (dock.hidden =
      actions.getBoundingClientRect().bottom > 0 ||
      form.getBoundingClientRect().top < innerHeight);
  new IntersectionObserver(updateDock).observe(actions);
  new IntersectionObserver(updateDock).observe(form);
  updateDock();
}
