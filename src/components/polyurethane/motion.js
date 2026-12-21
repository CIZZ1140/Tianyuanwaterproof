import { create } from "./model.js";
const icons = {
  Layers:
    '<svg viewBox="0 0 24 24">\n\t<path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z" />\n\t<path d="M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12" />\n\t<path d="M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17" />\n</svg>',
  Maximize:
    '<svg viewBox="0 0 24 24">\n\t<path d="M8 3H5a2 2 0 0 0-2 2v3" />\n\t<path d="M21 8V5a2 2 0 0 0-2-2h-3" />\n\t<path d="M3 16v3a2 2 0 0 0 2 2h3" />\n\t<path d="M16 21h3a2 2 0 0 0 2-2v-3" />\n</svg>',
  RotateCcw:
    '<svg viewBox="0 0 24 24">\n\t<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />\n\t<path d="M3 3v5h5" />\n</svg>',
  SkipBack:
    '<svg viewBox="0 0 24 24">\n\t<path d="M17.971 4.285A2 2 0 0 1 21 6v12a2 2 0 0 1-3.029 1.715l-9.997-5.998a2 2 0 0 1-.003-3.432z" />\n\t<path d="M3 20V4" />\n</svg>',
  SkipForward:
    '<svg viewBox="0 0 24 24">\n\t<path d="M21 4v16" />\n\t<path d="M6.029 4.285A2 2 0 0 0 3 6v12a2 2 0 0 0 3.029 1.715l9.997-5.998a2 2 0 0 0 .003-3.432z" />\n</svg>',
  Play: '<svg viewBox="0 0 24 24">\n\t<path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z" />\n</svg>',
  Pause:
    '<svg viewBox="0 0 24 24">\n\t<rect x="14" y="3" width="5" height="18" rx="1" />\n\t<rect x="5" y="3" width="5" height="18" rx="1" />\n</svg>',
  RefreshCw:
    '<svg viewBox="0 0 24 24">\n\t<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />\n\t<path d="M21 3v5h-5" />\n\t<path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />\n\t<path d="M8 16H3v5" />\n</svg>',
  ChevronRight:
    '<svg viewBox="0 0 24 24">\n\t<path d="m9 18 6-6-6-6" />\n</svg>',
};
export function mount(window, l, steps, title, options = {}) {
  const document = window.document,
    $ = (s) => document.querySelector(s),
    canvas = $("#scene"),
    icon = (k) => icons[k];
  document.documentElement.className = "embedded";
  let t = 20.95,
    playing = false,
    first = true,
    part = -1,
    yaw = 0.57,
    pitch = 0.55,
    explode = 0,
    target = 0,
    last = 0,
    frame = 0,
    draw;
  const stage = $(".stage"),
    seek = $("#seek");
  function tool(el, name, label, visible = false) {
    const b = $(el);
    b.title = label;
    b.setAttribute("aria-label", label);
    b.innerHTML = icon(name) + (visible ? label : "");
  }
  function refresh() {
    const parent = window.parent.document.documentElement;
    document.documentElement.lang = parent.lang;
    document.documentElement.dir = parent.dir || "ltr";
    if (l.speed) $("select").setAttribute("aria-label", l.speed);
    document.title = $("#title").textContent = title;
    $(".hint").textContent = l.rotate;
    $(".under span").textContent = l.notice;
    tool("#reset", "RotateCcw", l.reset);
    tool("#full", "Maximize", l.full);
    tool("#split", "Layers", l.layers, true);
    tool("#prev", "SkipBack", l.prev);
    tool("#next", "SkipForward", l.next);
    tool("#replay", "RefreshCw", l.replay);
    seek.setAttribute("aria-label", l.seek);
    steps.forEach(([title], i) => {
      const b = document.createElement("button");
      b.innerHTML = "<b>0" + (i + 1) + "</b>";
      b.append(title);
      b.insertAdjacentHTML("beforeend", icon("ChevronRight"));
      b.onclick = () => jump(i);
      $(".steps").append(b);
    });
    [l.concrete, l.primer, l.detail, l.coat, l.finish].forEach((name, i) => {
      const b = document.createElement("span");
      b.innerHTML =
        '<i style="background:' +
        (options.palette ?? [
          "#aeaead",
          "#cd8936",
          "#159893",
          "#0874bf",
          "#d4c4a3",
        ])[i] +
        '"></i>';
      b.append(name);
      $(".legend").append(b);
    });

    part = -1;
    update();
    playLabel();
  }
  function playLabel() {
    tool("#play", playing ? "Pause" : "Play", playing ? l.pause : l.play, true);
  }
  function update() {
    const i = Math.min(5, Math.floor(t / 6));
    if (part !== i) {
      part = i;
      $("#index").textContent = "0" + (i + 1) + " / 06";
      $("h2").textContent = steps[i][0];
      $("#desc").textContent = steps[i][1];
      document.querySelectorAll(".steps button").forEach((b, k) => {
        b.classList.toggle("active", i === k);
        b.setAttribute("aria-pressed", i === k);
      });
      document
        .querySelectorAll(".legend span")
        .forEach((b, k) =>
          b.classList.toggle(
            "sel",
            k === (options.active ?? [0, 1, 2, 3, 3, 4])[i],
          ),
        );
    }
    seek.value = t * 10;
    $("output").textContent =
      "0:" + String(Math.floor(t)).padStart(2, "0") + " / 0:36";
    if (draw) draw(t, yaw, pitch, explode);
  }
  function tick(now) {
    frame = 0;
    const dt = last ? Math.min((now - last) / 1000, 0.18) : 0;
    last = now;
    if (playing) {
      t = Math.min(36, t + dt * Number($("select").value));
      if (t >= 36) {
        playing = false;
        playLabel();
      }
    }
    explode +=
      Math.sign(target - explode) *
      Math.min(Math.abs(target - explode), dt * 2.1);
    update();
    if (playing || target !== explode) frame = requestAnimationFrame(tick);
  }
  function start() {
    if (!frame) {
      last = 0;
      frame = requestAnimationFrame(tick);
    }
  }
  function split(v) {
    target = Number(v);
    $("#split").setAttribute("aria-pressed", String(!!v));
    start();
  }
  function go(v, play = false) {
    first = false;
    t = Math.max(0, Math.min(v, 36));
    playing = play;
    playLabel();
    update();
    start();
  }
  function jump(i) {
    if (i < 0 || i > 5) return;
    split(false);
    go([3, 11.8, 16.55, 20.95, 27.3, 36][i]);
  }
  $("#play").onclick = () => {
    if (target) split(false);
    go(first || t === 36 ? 0 : t, !playing);
  };
  $("#replay").onclick = () => {
    split(false);
    go(0, true);
  };
  $("#prev").onclick = () => jump(Math.max(0, part - 1));
  $("#next").onclick = () => jump(Math.min(part + 1, 5));
  seek.oninput = () => {
    split(false);
    go(+seek.value / 10);
  };
  $("#split").onclick = () => {
    go(36);
    split(!target);
  };
  $("#reset").onclick = () => {
    yaw = 0.57;
    pitch = 0.55;
    split(false);
    update();
  };
  $("#full").onclick = () =>
    document.fullscreenElement
      ? document.exitFullscreen()
      : stage.requestFullscreen();
  let drag;
  canvas.onpointerdown = (e) => {
    drag = [e.clientX, e.clientY, yaw, pitch];
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (!drag) return;
    yaw = Math.min(
      1.08,
      Math.max(-1.08, drag[2] + (e.clientX - drag[0]) * 0.007),
    );
    pitch = Math.min(
      0.99,
      Math.max(0.25, drag[3] + (e.clientY - drag[1]) * 0.005),
    );
    update();
  };
  canvas.onpointerup = canvas.onpointercancel = () => (drag = null);
  draw = (options.create ?? create)(canvas);
  refresh();
  new ResizeObserver(update).observe(stage);
  new ResizeObserver(() =>
    window.parent.postMessage(
      {
        puHeight: Math.ceil(
          document.querySelector("main").getBoundingClientRect().height,
        ),
      },
      "*",
    ),
  ).observe(document.body);
  function pause() {
    if (playing) {
      playing = false;
      playLabel();
    }
    if (frame) {
      cancelAnimationFrame(frame);
      frame = 0;
      target = explode;
    }
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause();
  });
  // Observe the stage itself, not the captions or the controls below it.
  new window.IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) pause();
  }).observe(stage);
  return { pause, play: () => go(0, true) };
}
