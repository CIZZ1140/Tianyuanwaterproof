// All six text steps are readable before JavaScript loads. The viewer is opt-in.
export function setupGuide(root, labels, title, roll, onCategoryOpen) {
  const container = root.querySelector(".motion");
  const button = container.querySelector("#launch");
  const poster = container.firstElementChild;
  const steps = root.querySelector(".staticsteps");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  let loading = false;
  let player;

  async function launch(event) {
    if (loading) return;
    loading = true;
    const keyboard = event.detail === 0;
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
      const focusWithin = document.activeElement === frame ||
        (keyboard && document.activeElement === document.body);
      const status = document.createElement("p");
      status.setAttribute("role", "status");
      status.textContent = labels.fallback;
      const image = poster.querySelector("img");
      image.style.cssText = "display:block;width:100%;max-height:360px;object-fit:contain;background:#f1f6fa";
      container.replaceChildren(image, status);
      container.removeAttribute("aria-busy");
      steps.open = true;
      if (focusWithin && !document.hidden)
        steps.querySelector("summary")?.focus({ preventScroll: true });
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
          if (document.hidden) return;
          const box = container.getBoundingClientRect();
          if (box.bottom <= 0 || box.top >= innerHeight) return;
          if (keyboard && document.activeElement === document.body) {
            // The embedded heading is hidden. Focus the first visible control.
            view.document.querySelector("#split")?.focus({ preventScroll: true });
          }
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

  button.onclick = launch;
  button.hidden = false;
  if (!steps.contains(document.activeElement) && location.hash !== "#guide") steps.open = false;
}
