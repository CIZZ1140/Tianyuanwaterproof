import { initRoll } from "../bitumen/selection.js";
import scene from "./scene.html?raw";
const root = document.querySelector("#coating-detail");
if (root) {
  const $ = (s) => root.querySelector(s),
    all = (s) => [...root.querySelectorAll(s)],
    modal = $("#modal"),
    main = $("#mainpic"),
    kind = $("#kind"),
    grade = $("#grade"),
    msg = $("#msg"),
    form = $("#request"),
    roll = root.dataset.roll,
    both = $(".gradeText")?.textContent,
    product = $(".introquote p").textContent;
  const l = Object.fromEntries(
    all("#detail-labels span").map((el) => [el.dataset.key, el.textContent]),
  );
  const mail = $("[data-email]").href,
    chat = $("[data-chat]").href;
  const gradeName = () => grade.selectedOptions[0].textContent;

  function show(title, body = "", img = "") {
    $("#choices").replaceChildren();
    modal.querySelector("h3").textContent = title;
    modal.querySelector("p").textContent = body;
    const pic = modal.querySelector("img");
    pic.hidden = !img;
    if (img) {
      pic.src = img;
      pic.alt = title;
    }
    modal.showModal();
    refresh();
  }
  $("#close").onclick = () => modal.close();
  modal.onclose = () => refresh();
  all(".thumbs button").forEach(
    (b, i, a) =>
      (b.onclick = () => {
        a.forEach((x) => x.setAttribute("aria-pressed", x === b));
        main.src = b.querySelector("img").src;
        main.alt = b.title;
        if (roll) $("#caption").textContent = b.title;
        else main.classList.toggle("pack", !i);
        $("#count").textContent = "0" + (i + 1) + " / 0" + a.length;
      }),
  );
  $("#zoom").onclick = () => show(main.alt, "", main.src);
  all(".metric").forEach(
    (b, i) => (b.onclick = () => show(b.textContent.trim(), l["d" + i])),
  );
  const profiles = [
    ["qty", "port", "use"],
    ["qty", "test"],
    ["standard", "use"],
    ["test", "standard"],
    ["pack", "qty", "port"],
    ["use", "area", "standard"],
  ];
  const names = {
    qty: "Quantity",
    port: "Destination port",
    use: "Application",
    test: "Testing",
    standard: "Standard",
    pack: "Packaging",
    area: "Area",
  };
  const quote = $("#asktitle").textContent;
  const drafts = new Map();
  function updateForm() {
    const fields = profiles[kind.selectedIndex];
    $("#asktitle").textContent = kind.selectedIndex
      ? kind.selectedOptions[0].textContent
      : quote;
    const prompt = $("#oem .dark p").textContent;
    $("#prompt").textContent = kind.selectedIndex ? "" : prompt;
    msg.placeholder = kind.selectedIndex
      ? kind.selectedOptions[0].textContent
      : prompt;
    all(".extra input[name]").forEach((input) => {
      if (input.name) drafts.set(input.name, input.value);
    });
    all(".extra").forEach((label, i) => {
      const key = fields[i],
        input = label.querySelector("input");
      input.value = drafts.get(names[key]) ?? "";
      input.disabled = label.hidden = !key;
      input.name = names[key] || "";
      label.querySelector("span").textContent = l[key] || "";
    });
    updateLinks();
  }

  const sample = $("#example").textContent;
  let autoExample = "";
  function selectGrade(i) {
    grade.selectedIndex = i;
    const selected = i ? grade.selectedOptions[0].textContent : both;
    all(".gradeText").forEach((el) => (el.textContent = selected));
    all(".switch button").forEach((el, j) =>
      el.setAttribute("aria-pressed", i === j + 1),
    );
    all("#limits tr").forEach((r) =>
      [...r.cells].forEach((c, j) =>
        c.classList.toggle("chosen", !!i && j === i + 1),
      ),
    );
    $("#gradeFocus").textContent = [l.compare, l.elong, l.strong][i];
    $("#reason").textContent = [l.choose, l.movement, l.check][i];
    $("#clearGrade").hidden = !i;
    const draft = (i ? selected + " · " : "") + sample;
    $("#example").textContent = draft;
    if (autoExample && autoExample === msg.value) {
      msg.value = autoExample = draft;
    } else if (msg.value) $("#check").textContent = l.keep;
    $(".tablebox").scrollLeft =
      i === 2 ? (document.dir === "rtl" ? -500 : 500) : 0;
    updateLinks();
  }

  all(".switch button").forEach(
    (b, i) => (b.onclick = () => selectGrade(i + 1)),
  );

  msg.oninput = () => {
    autoExample = "";
    $("#check").textContent = "";
    msg.setCustomValidity("");
  };
  kind.onchange = () => {
    if (msg.value) $("#check").textContent = l.keep;
    updateForm();
  };
  function ask(s) {
    if (kind.value !== s) {
      kind.value = s;
      kind.onchange();
    }
    $("#inquiry").scrollIntoView({ block: "start" });
  }
  function record(b, intent) {
    window.__track?.("product_contact_click", {
      intent,
      source: b.closest(".rail")
        ? "rail"
        : b.closest("#dock")
          ? "dock"
          : b.closest("section")?.id || b.closest("nav")?.className || "hero",
      product,
    });
  }
  all("[data-ask]").forEach(
    (b) =>
      (b.onclick = (e) => {
        e.preventDefault();
        record(b, b.dataset.ask);
        ask(b.dataset.ask);
      }),
  );
  all("[data-chat],[data-email]").forEach((b) =>
    b.addEventListener("click", () =>
      record(b, b.hasAttribute("data-chat") ? "whatsapp" : "email"),
    ),
  );
  function updateLinks() {
    const subject = [
      product,
      roll ? $(".summary").textContent : gradeName(),
      kind.selectedOptions[0].textContent,
    ].join(" · ");
    const body = encodeURIComponent(
      l.greet + " " + subject + "\n" + location.origin + location.pathname,
    );
    all("[data-chat]").forEach((b) => (b.href = chat + "?text=" + body));
    all("[data-email]").forEach(
      (b) =>
        (b.href =
          mail + "?subject=" + encodeURIComponent(subject) + "&body=" + body),
    );
  }

  $("#fill").onclick = () => {
    function apply() {
      ask("Quote");
      msg.value = autoExample = $("#example").textContent;
      msg.setCustomValidity("");
      $("#check").textContent = "";
    }
    if (!msg.value || autoExample === msg.value) return apply();
    show(l.replace);
    const b = document.createElement("button");
    b.textContent = l.apply;
    b.onclick = () => {
      modal.close();
      apply();
    };
    $("#choices").append(b);
  };
  form.addEventListener(
    "submit",
    (e) => {
      if (!msg.value.trim()) {
        e.preventDefault();
        msg.value = "";
        msg.reportValidity();
      }
    },
    true,
  );
  if (document.documentElement.lang === "en")
    form.addEventListener("formdata", (e) => e.formData.set("Language", "en"));

  if (roll) {
    initRoll({
      roll,
      $,
      all,
      l,
      grade,
      product,
      kind,
      drafts,
      ask,
      show,
      modal,
      updateLinks,
      updateDraft(draft) {
        $("#example").textContent = draft;
        if (autoExample && autoExample === msg.value)
          msg.value = autoExample = draft;
        else if (msg.value) $("#check").textContent = l.keep;
      },
    });
  } else {
    grade.onchange = () => selectGrade(grade.selectedIndex);
    $("#clearGrade").onclick = () => selectGrade(0);
    selectGrade(0);
  }
  updateForm();
  const tabs = all(".jump a"),
    groups = all("#faqNav a"),
    mobile = matchMedia("(max-width:1100px)");
  const header = document.querySelector("header[role=banner]");
  let offset = 76;
  new ResizeObserver(() => {
    offset = header.offsetHeight;
    root.style.setProperty("--offset", offset + "px");
    refresh();
  }).observe(header);
  function refresh() {
    const active = (arr) =>
      arr
        .filter((a) => $(a.hash).getBoundingClientRect().top <= offset + 80)
        .pop();
    const current = active(tabs);
    $(".jump").classList.toggle(
      "pinned",
      $(".jump").getBoundingClientRect().top <= offset + 1,
    );
    tabs.forEach((a) => {
      if (current === a && !a.classList.contains("on")) {
        const nav = a.parentElement;
        const rtl = document.dir === "rtl";
        const delta = rtl
          ? a.getBoundingClientRect().right -
            nav.getBoundingClientRect().right +
            8
          : a.getBoundingClientRect().left -
            nav.getBoundingClientRect().left -
            8;
        nav.scrollLeft += delta;
      }
      a.classList.toggle("on", a === current);
    });
    const currentFaq = active(groups) || groups[0];
    groups.forEach((a) => a.classList.toggle("on", a === currentFaq));
    const top = $("#mainActions").getBoundingClientRect().bottom,
      bottom = $("#inquiry").getBoundingClientRect().top;
    const blocked =
      modal.open ||
      document.fullscreenElement ||
      !!document.activeElement?.closest("form");
    const motion = $(".motion").getBoundingClientRect();
    $("#dock").hidden =
      (motion.bottom > 0 && motion.top < innerHeight - 40) ||
      !mobile.matches ||
      top > 0 ||
      bottom < innerHeight ||
      !!blocked;
    $(".rail").hidden = top > 0 || !!blocked || bottom < innerHeight * 0.6;
    $("#up").hidden = scrollY < 540;
  }
  $("#up").onclick = () => scrollTo(0, 0);
  for (const e of [
    "scroll",
    "resize",
    "focusin",
    "focusout",
    "fullscreenchange",
  ])
    addEventListener(e, () => requestAnimationFrame(refresh), {
      passive: true,
    });
  refresh();
  const container = $(".motion");
  new ResizeObserver(refresh).observe(container);
  async function launch() {
    if (container.querySelector("iframe")) return;
    const frame = document.createElement("iframe");
    frame.title = $("#guide h2").textContent;
    frame.allowFullscreen = true;
    addEventListener("message", (e) => {
      if (e.source === frame.contentWindow && Number.isFinite(e.data?.puHeight))
        frame.style.height =
          Math.min(1800, Math.max(400, e.data.puHeight + 6)) + "px";
    });
    frame.onload = async () => {
      try {
        const { mount } = await import("./motion.js");
        const steps = all(".staticsteps article").map((el) =>
          ["h3", "p"].map((k) => el.querySelector(k).textContent),
        );
        const options = roll
          ? (await import("../bitumen/model.js")).rollOptions(roll)
          : {};
        mount(frame.contentWindow, l, steps, product, options);
      } catch (error) {
        console.warn(error);
        container.textContent = l.fallback;
        $(".staticsteps").open = true;
      }
    };
    frame.srcdoc = roll
      ? scene
          .replaceAll(
            "POLYURETHANE",
            ["APP", "SBS"].includes(roll) ? roll : "TY-SHIELD",
          )
          .replace('aria-label="Speed"', 'aria-label="' + l.speed + '"')
      : scene;
    container.replaceChildren(frame);
  }
  $("#launch").onclick = launch;
  const lazy = new IntersectionObserver(
    (es) => {
      if (es.some((e) => e.isIntersecting)) {
        lazy.disconnect();
        launch();
      }
    },
    { rootMargin: "400px" },
  );
  lazy.observe(container);
}
