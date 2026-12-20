const root = document.querySelector("#coatings");
if (root) init(root);

function init(root) {
  const $ = (s) => root.querySelector(s),
    all = (s) => Array.from(root.querySelectorAll(s));
  const [area, compare, replace, greeting, success, port, application, received] = all("#words span").map(
    (e) => e.textContent,
  );
  const cards = all(".product"),
    keys = cards.map((c) => c.dataset.key);
  const card = (k) => cards[keys.indexOf(k)],
    name = (k) => card(k).querySelector("h3").textContent;
  const valid = (k) => keys.includes(k),
    scenes = all("[data-scene]"),
    tabs = all("[data-mat]");
  const EXP = $("#exposure"),
    sheet = $("#sheet"),
    pair = all(".pair select"),
    results = all(".result");
  const msg = $('textarea[name="Message"]'),
    form = $("form"),
    intent = $("#intent"),
    product = $("#interest");
  const storage = "coating-selection-v1";
  let saved = {};
  try {
    saved = JSON.parse(sessionStorage.getItem(storage)) || {};
  } catch {}
  let scene = scenes.some((s) => s.dataset.scene === saved.scene) ? saved.scene : "";
  let material = tabs[saved.material] ? saved.material : 0;
  let picked = Array.isArray(saved.picked) ? [...new Set(saved.picked.filter(valid))].slice(0, 2) : [];
  let preview = picked.length === 2 ? [...picked] : keys.slice(0, 2);
  const fromProduct = location.hash.split("#compare-")[1];
  const pinned = cards.find((c) => c.querySelector(".photo").pathname.endsWith("/" + fromProduct + "/"))
    ?.dataset.key;
  if (pinned) {
    picked = [pinned, ...picked.filter((k) => k !== pinned)].slice(0, 2);
    preview = [...picked];
    history.replaceState(null, "", "#compare");
  }
  if (picked.length === 1) preview = [picked[0], keys.find((k) => k !== picked[0])];
  EXP.value = saved.exp || "";
  sheet.value = saved.sheet || "";
  function save() {
    try {
      sessionStorage.setItem(
        storage,
        JSON.stringify({ scene, material, picked, exp: EXP.value, sheet: sheet.value }),
      );
    } catch {}
  }
  const selectText = (e) => e.selectedOptions[0]?.textContent || "";
  const jump = (id) => {
    const target = $(id);
    if (!target) return;
    if (target.tagName === "DETAILS") target.open = true;
    target.scrollIntoView({
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  };
  const docs = all(".doc"),
    doc = $("#doc"),
    grade = form.elements.Grade;
  const grades = new Map();
  let inquiryKey = "",
    previousFilter = "";
  const generated = new Set();
  function showDocs() {
    docs.forEach((d, i) => (d.hidden = keys[i] !== doc.value));
    $("#docPrompt").hidden = !!doc.value;
    $("#docMismatch").hidden = !doc.value || !card(doc.value).hidden;
  }
  function setProduct(key) {
    if (inquiryKey !== key) {
      grades.set(inquiryKey, grade.value);
      grade.value = grades.get(key) || "";
      if (msg.value.trim() || grade.value) $("#review").hidden = false;
    }
    inquiryKey = key;
    product.selectedIndex = keys.indexOf(key) + 1;
    $("#mismatch").hidden = !key || !card(key).hidden;
  }
  product.onchange = () => setProduct(keys[product.selectedIndex - 1] || "");
  doc.onchange = showDocs;
  function alignSelection(visible) {
    const filterKey = [scene, material, EXP.value, sheet.value].join("/");
    if (previousFilter === filterKey) return;
    const single = visible.length === 1 ? visible[0].dataset.key : "";
    if (previousFilter) {
      // Remove only intact suggestions inserted by us. Preserve custom text.
      let text = msg.value;
      for (const part of generated) {
        if (text === part) text = "";
        else if (text.endsWith("\n" + part)) text = text.slice(0, -part.length - 1);
        else if (text.startsWith(part + "\n")) text = text.slice(part.length + 1);
        else text = text.replace("\n" + part + "\n", "\n");
      }
      if (text !== msg.value) msg.value = text;
      generated.clear();
      $("#review").hidden = !text.trim();
    }
    previousFilter = filterKey;
    doc.value = single || (!scene && !material ? keys[0] : "");
    showDocs();
    setProduct(single);
    intent.selectedIndex = visible.length ? 0 : 1;
  }
  function filter() {
    const active = scenes.find((el) => el.dataset.scene === scene);
    for (const el of scenes) el.setAttribute("aria-pressed", String(el === active));
    $("#conditions").hidden = !scene;
    EXP.parentElement.hidden = scene !== "r";
    sheet.parentElement.hidden = !["r", "b"].includes(scene);
    $("#sceneText").textContent = active?.textContent.trim() || "";
    const eligible = cards.filter(
      (c) =>
        (!scene || c.dataset.use.includes(scene)) &&
        !(scene === "r" && EXP.value === "open") &&
        (!sheet.value || ["paste", "modified"].includes(c.dataset.key)),
    );
    const matching = (i) => eligible.filter((c) => !i || Number(c.dataset.material) === i);
    if (!matching(material).length) material = 0;
    tabs.forEach((t, i) => {
      const count = matching(i).length;
      t.querySelector("small").textContent = count;
      t.disabled = !count;
      t.setAttribute("aria-pressed", String(i === material));
    });
    const visible = matching(material);
    cards.forEach((c) => {
      c.hidden = !visible.includes(c);
      c.querySelector(".reason").hidden = !scene;
    });
    alignSelection(visible);
    $("#count").textContent = visible.length;
    $("#empty").hidden = !!visible.length;
    $("#reset").hidden = !scene && !material;
    $("#context").hidden = !scene;
    $("#context").textContent = application + " + " + $("#sceneText").textContent;
    save();
  }
  function setScene(s) {
    scene = s;
    material = 0;
    EXP.selectedIndex = sheet.selectedIndex = 0;
    filter();
    jump("#products");
  }
  scenes.forEach((el) => (el.onclick = () => setScene(el.dataset.scene)));
  tabs.forEach(
    (el, i) =>
      (el.onclick = () => {
        material = i;
        filter();
      }),
  );
  EXP.onchange = sheet.onchange = filter;
  $("#reset").onclick = () => setScene("");
  filter();

  function refreshPair() {
    cards.forEach((c) => (c.querySelector("input").checked = picked.includes(c.dataset.key)));
    pair.forEach((select, i) => {
      const key = preview[i],
        source = card(key),
        out = results[i];
      select.value = key;
      for (const option of select.options) option.disabled = option.value === preview[1 - i];
      out.replaceChildren(
        ...[".photo", "h3", ".tags", ".use", ".reason", ".doc a"].map((selector) => {
          const node = (
            selector === ".doc a"
              ? all(".doc")[keys.indexOf(key)].querySelector("a")
              : source.querySelector(selector)
          ).cloneNode(true);
          node.hidden = false;
          return node;
        }),
      );
    });
    $(".tray bdi").textContent = picked.length + "/2";
    chromeState();
    save();
  }
  function pick(list) {
    picked = list;
    if (list.length === 2) preview = [...list];
    else if (list.length) preview = [list[0], keys.find((k) => k !== list[0])];
    else preview = keys.slice(0, 2);
    refreshPair();
  }
  const dialog = $("#confirm"),
    choices = all("#confirm button");
  cards.forEach((c) => {
    const key = c.dataset.key,
      input = c.querySelector("input");
    input.onchange = () => {
      if (!input.checked) return pick(picked.filter((k) => k !== key));
      if (picked.length < 2) return pick([...picked, key]);
      input.checked = false;
      $("#confirm h3").textContent = replace;
      $("#confirm p").textContent = name(key);
      choices.forEach((btn, i) => {
        if (i < 2) btn.textContent = name(picked[i]);
        btn.onclick = () => {
          if (i < 2) pick(picked.map((k, j) => (i === j ? key : k)));
          dialog.close();
        };
      });
      dialog.showModal();
    };
  });
  pair.forEach((el, i) => (el.onchange = () => pick(preview.map((k, j) => (i === j ? el.value : k)))));
  $("#discard").onclick = $("#clearPair").onclick = () => pick([]);
  $("#viewPair").onclick = () => {
    jump("#compare");
  };

  const append = (text) => {
    if (text && !msg.value.includes(text)) {
      generated.add(text);
      msg.value = [msg.value, text].filter(Boolean).join("\n");
    }
  };
  function ask(n) {
    intent.selectedIndex = n;
    intent.onchange();
    jump("#inquiry");
  }
  $("#askPair").onclick = () => {
    setProduct("");
    append(compare + " · " + preview.map(name).join(" / "));
    ask(1);
  };
  for (const a of all("#empty a, #conditions a[href='#inquiry'], #docPrompt a")) {
    a.onclick = () => {
      const matching = cards.filter((el) => !el.hidden);
      setProduct(matching.length === 1 ? matching[0].dataset.key : "");
      intent.selectedIndex = 1;
    };
  }
  $("#oem").onclick = () => ask(2);
  all("[data-request]").forEach(
    (el, i) =>
      (el.onclick = () => {
        setProduct(keys[i]);
        ask(4);
      }),
  );
  const context = () =>
    [$("#sceneText").textContent, EXP.value && selectText(EXP), sheet.value && selectText(sheet)]
      .filter(Boolean)
      .join(" · ");
  $("#context").onclick = () => append(context());
  $("#example").onclick = () =>
    append(greeting + " " + selectText(product) + "\n" + application + " — \n" + area + " — \n" + port + " —");
  form.dataset.successNote = success;
  form.dataset.successTitle = received;
  if (document.documentElement.lang === "en")
    form.addEventListener("formdata", (e) => e.formData.set("Language", "en"));
  const quoteLink = document.querySelector('.site-header-actions a[href$="/contact/"]');
  if (quoteLink) quoteLink.setAttribute("href", "#inquiry");
  all(".pairQuote").forEach(
    (button, i) =>
      (button.onclick = () => {
        setProduct(preview[i]);
        ask(0);
      }),
  );
  const extra = $("form details");
  intent.onchange = () => {
    if ([2, 3, 4].includes(intent.selectedIndex)) extra.open = true;
  };

  form.addEventListener(
    "submit",
    (e) => {
      if (!msg.value.trim()) {
        e.preventDefault();
        msg.value = "";
        msg.reportValidity();
        return;
      }
      $("#receipt p").textContent = [
        selectText(intent),
        selectText(product),
        form.elements.Grade.value,
        msg.value,
      ]
        .filter(Boolean)
        .join("\n");
    },
    true,
  );
  window.addEventListener("tianyuan:form-success", () => {
    if (form.dataset.sending === "1") {
      $("#receipt").hidden = false;
      jump("#inquiry");
    }
  });
  const wa = $("#whatsapp"),
    draft = $("#whatsapp textarea"),
    send = $("#whatsapp a");
  function openChat(e) {
    e.preventDefault();
    draft.value = [
      greeting + " " + selectText(product),
      selectText(intent),
      form.elements.Grade.value,
      form.elements.Quantity.value,
      form.elements.Destination.value,
      msg.value,
    ]
      .filter(Boolean)
      .join("\n");
    draft.oninput();
    wa.showModal();
  }
  all("[data-chat]").forEach((btn) => (btn.onclick = openChat));
  $("#whatsapp button").onclick = () => wa.close();
  draft.oninput = () => {
    send.href = "https://wa.me/8615263640998?text=" + encodeURIComponent(draft.value);
  };
  send.onclick = () => wa.close();
  const rail = document.querySelector("body > nav:has([data-floating-quote])");
  const railChat = rail?.querySelector('a[href*="wa.me"]');
  if (railChat) {
    railChat.setAttribute("href", "#whatsapp");
    railChat.onclick = openChat;
  }
  const nav = $(".jump"),
    anchors = all(".pin a");
  function chromeState() {
    const visible = (el) => {
      const r = el.getBoundingClientRect();
      return r.top < innerHeight - 36 && r.bottom > 100;
    };
    const inquiry = visible($("#inquiry"));
    const tray = !!picked.length && !inquiry && !visible($("#compare")) && !visible($("#guide"));
    $(".tray").hidden = !tray;
    root.classList.toggle("hasPair", tray);
    $(".dock").hidden = inquiry;
    $(".top").hidden = scrollY < 450 || inquiry || innerWidth <= 900;
    if (rail) rail.hidden = inquiry;
    let current = anchors[0];
    for (const a of anchors) {
      const target = document.getElementById(a.hash.slice(1));
      if (
        target &&
        target.getBoundingClientRect().top < 190 &&
        target.getBoundingClientRect().top >= $(current.hash).getBoundingClientRect().top
      )
        current = a;
    }
    anchors.forEach((a) => a.classList.toggle("active", a.hash === current.hash));
    if ($(".current").textContent !== current.textContent) $(".current").textContent = current.textContent;
  }
  let ticking = false;
  const update = () => {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(() => {
        chromeState();
        ticking = false;
      });
    }
  };
  addEventListener("scroll", update, { passive: true });
  addEventListener("resize", update);
  addEventListener("pageshow", () => {
    refreshPair();
    filter();
    showDocs();
    product.onchange();
  });
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".jump summary")) nav.open = false;
    const a = e.target.closest('a[href^="#"]');
    if (a?.hash) {
      const t = document.getElementById(a.hash.slice(1));
      if (t?.tagName === "DETAILS") t.open = true;
    }
  });
  if (location.hash === "#compare") jump(location.hash);
  refreshPair();
  $("#launch").onclick = async () => {
    const container = $(".motion"),
      frame = document.createElement("iframe");
    const labels = Object.fromEntries(all("#motion-labels span").map((el) => [el.dataset.key, el.textContent]));
    const steps = all(".staticsteps article").map((el) =>
      ["h3", "p"].map((k) => el.querySelector(k).textContent),
    );
    frame.title = $("#guide h2").textContent;
    frame.allowFullscreen = true;
    addEventListener("message", (e) => {
      if (e.source === frame.contentWindow && Number.isFinite(e.data?.puHeight))
        frame.style.height = Math.min(1800, Math.max(400, e.data.puHeight + 6)) + "px";
    });
    $("#launch").disabled = true;
    try {
      const [{ default: scene }, { mount }] = await Promise.all([
        import("../polyurethane/scene.html?raw"),
        import("../polyurethane/motion.js"),
      ]);
      await new Promise((resolve, reject) => {
        frame.onload = () => {
          try {
            mount(frame.contentWindow, labels, steps, name("single"), {});
            jump("#guide");
            resolve();
          } catch (e) {
            reject(e);
          }
        };
        frame.onerror = reject;
        frame.srcdoc = scene;
        container.replaceChildren(frame);
      });
    } catch {
      container.textContent = labels.fallback;
      $(".staticsteps").open = true;
    }
  };
}
