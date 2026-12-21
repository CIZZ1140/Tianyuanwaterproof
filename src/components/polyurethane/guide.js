// Detail pages may preload on desktop. Category guides always require intent.
export function setupGuide(root, labels, title, roll, onCategoryOpen) {
  const container = root.querySelector(".motion");
  const button = container.querySelector("#launch");
  const poster = container.firstElementChild;
  const steps = root.querySelector(".staticsteps");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const desktop = matchMedia("(min-width: 1024px) and (pointer: fine)");
  let loading = false;
  let preload;
  let player;

  async function launch(userInitiated) {
    if (loading) return;
    loading = true;
    preload?.disconnect();
    const frame = document.createElement("iframe");
    frame.title = root.querySelector("#guide h2").textContent;
    frame.allowFullscreen = true;
    button.disabled = true;
    container.setAttribute("aria-busy", "true");
    const text = button.querySelector("span") || button;
    text.setAttribute("aria-live", "polite");
    text.textContent = labels.loading;
    const resize = (event) => {
      if (event.source === frame.contentWindow && Number.isFinite(event.data?.puHeight))
        frame.style.height = Math.min(1800, Math.max(400, event.data.puHeight + 6)) + "px";
    };
    let failed = false;
    function fallback() {
      if (failed) return;
      failed = true;
      clearTimeout(timeout);
      removeEventListener("message", resize);
      player?.pause();
      const status = document.createElement("p");
      status.setAttribute("role", "status");
      status.textContent = labels.fallback;
      const image = poster.querySelector("img");
      image.style.cssText = "display:block;width:100%;max-height:360px;object-fit:contain;background:#f1f6fa";
      container.replaceChildren(image, status);
      container.removeAttribute("aria-busy");
      steps.open = true;
    }
    const timeout = setTimeout(fallback, 15000);
    try {
      const [{ default: scene }, { mount }, model] = await Promise.all([
        import("./scene.html?raw"),
        import("./motion.js"),
        roll ? import("../bitumen/model.js") : null,
      ]);
      if (failed) return;
      const content = [...steps.querySelectorAll("article")].map(el =>
        ["h3", "p"].map(tag => el.querySelector(tag).textContent));
      addEventListener("message", resize);
      frame.onerror = fallback;
      frame.onload = () => {
        if (failed) return;
        try {
          const view = frame.contentWindow;
          player = mount(view, labels, content, title, model ? model.rollOptions(roll) : {});
          view.document.querySelector("canvas").addEventListener("webglcontextlost", fallback, { once: true });
          clearTimeout(timeout);
          container.removeAttribute("aria-busy");
          if (!userInitiated || document.hidden) return;
          const box = container.getBoundingClientRect();
          if (box.bottom <= 0 || box.top >= innerHeight) return;
          onCategoryOpen?.();
          if (!reduce.matches) player.play();
        } catch {
          fallback();
        }
      };
      frame.srcdoc = roll
        ? scene.replaceAll("POLYURETHANE", ["APP", "SBS"].includes(roll) ? roll : "TY-SHIELD")
        : scene;
      container.replaceChildren(frame);
    } catch {
      fallback();
    }
  }

  button.onclick = () => launch(true);
  if (!onCategoryOpen && "IntersectionObserver" in window) {
    preload = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && desktop.matches && !navigator.connection?.saveData)
        launch(false);
    }, { rootMargin: "400px 0px" });
    preload.observe(container);
  }
}
