const navNames = ["访客概览", "产品分析", "联系分析", "404 监测", "历史数据"],
  icons = [
    "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
    "M12 2l9 5v10l-9 5-9-5V7z M3 7l9 5 9-5 M12 12v10 M7.5 4.5l9 5",
    "M21 11.5a9 9 0 0 1-9 9H4l1.5-3A9 9 0 1 1 21 11.5 M8 10h8 M8 14h5",
    "M10.3 4a2 2 0 0 1 3.4 0L22 18a2 2 0 0 1-1.7 3H3.7A2 2 0 0 1 2 18z M12 9v4 M12 17h.01",
    "M3 11a9 9 0 1 1 2.2 7 M3 5v6h6 M12 7v5l3 2",
    "M3 11a9 9 0 0 1 15-6l3 3 M21 3v5h-5 M21 13a9 9 0 0 1-15 6l-3-3 M3 21v-5h5",
    "M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11Z",
    "M4 7h8m4 0h4M4 17h3m4 0h9 M16 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0 M11 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0",
    "M10 4H4v16h6 M9 12h12 M16 7l5 5-5 5",
  ];
function ic(i) {
  return (
    '<svg width="17" height="17" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" fill="none"><path d="' +
    icons[i] +
    '"/></svg>'
  );
}
let moduleNo = 0;
function switchTo(i) {
  moduleNo = i;
  tab = 0;
  pg = 0;
  render();
}
const themes = ["浅色", "深色", "暖砂", "莉莉"];
icons.push(
  "M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M17 12a5 5 0 1 0-10 0 5 5 0 1 0 10 0",
  "M3 17h18M6 21h12M5 13a7 7 0 0 1 14 0M12 2v1M3 5l1 1M21 5l-1 1M2 13h1m18 0h1",
);
function setTheme(i) {
  try {
    localStorage.setItem("ty-theme-5", String(i));
  } catch {}
  if (i === 3 && !$("mini").hasAttribute("src"))
    $("mini").src = $("mini").dataset.src;
  if (i === 3 && !$("portrait").hasAttribute("src"))
    $("portrait").src = $("portrait").dataset.src;

  document.body.classList.toggle("lily", i === 3);
  document.body.classList.toggle("dark", i === 1);
  document.body.classList.toggle("sand", i === 2);
  document
    .querySelectorAll(".themes button")
    .forEach((b, j) =>
      b.setAttribute("aria-pressed", i === j ? "true" : "false"),
    );
}
function paintTools() {
  $("tools").innerHTML =
    '<small><span id="live">正在更新…</span></small><button title="刷新" onclick="reload()">' +
    ic(5) +
    '<span>刷新</span></button><div class="themes" role="group" aria-label="界面风格">' +
    themes
      .map(
        (x, i) =>
          '<button onclick="setTheme(' +
          i +
          ')" title="' +
          x +
          '">' +
          ic([9, 6, 10, 11][i]) +
          "<span>" +
          x +
          "</span></button>",
      )
      .join("") +
    '</div><button title="设置" onclick="settings()">' +
    ic(7) +
    '<span>设置</span></button><button title="退出" onclick="logout()">' +
    ic(8) +
    "<span>退出</span></button>";
  let value = 3;
  try {
    value = Number(localStorage.getItem("ty-theme-5") ?? 3);
  } catch {}
  setTheme([0, 1, 2, 3].includes(value) ? value : 3);
}
icons.push(
  "M12 8C3-2 3 11 8 12C-2 21 12 22 12 16C21 26 22 12 16 12C26 3 12 2 12 8ZM14 12a2 2 0 1 0-4 0 2 2 0 0 0 4 0",
);
let prefs = {
  glass: 84,
  blur: 12,
  light: 100,
  petals: 14,
  stars: true,
  motion: true,
  mascot: true,
  bubble: true,
  size: 110,
};
const defaults = { ...prefs };
try {
  const saved = JSON.parse(localStorage.getItem("ty-lily-prefs") || "{}");
  for (const key in defaults)
    if (
      typeof saved[key] === typeof defaults[key] &&
      (typeof saved[key] === "boolean" ||
        (saved[key] >= 0 && saved[key] <= 160))
    )
      prefs[key] = saved[key];
} catch {}
function effects() {
  try {
    localStorage.setItem("ty-lily-prefs", JSON.stringify(prefs));
  } catch {}
  const b = document.body;
  b.style.setProperty("--a", prefs.glass / 100);
  b.style.setProperty("--blur", prefs.blur + "px");
  b.style.setProperty("--size", prefs.size + "px");
  $("dream").style.filter = "brightness(" + prefs.light + "%)";
  $("buddy").hidden = !prefs.mascot || !$("mini").naturalWidth;
  $("say").hidden = !prefs.bubble;
  $("garden").innerHTML =
    Array.from(
      { length: prefs.petals },
      (_, i) =>
        '<i style="left:' +
        ((i * 31) % 100) +
        "%;animation-delay:-" +
        i * 3.2 +
        "s;animation-duration:" +
        (13 + (i % 11)) +
        's"></i>',
    ).join("") +
    (prefs.stars
      ? Array.from(
          { length: 26 },
          (_, i) =>
            '<span style="left:' +
            ((i * 37) % 100) +
            "%;top:" +
            ((i * 23) % 98) +
            "%;animation-delay:-" +
            i * 0.47 +
            's">✧</span>',
        ).join("")
      : "");
  b.classList.toggle("freeze", !prefs.motion);
}
document.addEventListener("visibilitychange", () =>
  document.body.classList.toggle("pause", document.hidden),
);
function customize() {
  modal(
    "花眠幻梦 · 主题设置",
    '<section><div class="pair">' +
      [
        ["glass", "面板不透明度", 60, 100],
        ["blur", "玻璃模糊度", 0, 24],
        ["light", "壁纸亮度", 65, 115],
        ["petals", "飘落花瓣数量", 0, 35],
        ["size", "挂件大小", 65, 160],
      ]
        .map(
          ([k, v, min, max]) =>
            "<label>" +
            v +
            "　<output>" +
            prefs[k] +
            '</output><input type="range" min="' +
            min +
            '" max="' +
            max +
            '" value="' +
            prefs[k] +
            '" oninput="prefs.' +
            k +
            '=+this.value;this.previousElementSibling.value=this.value;effects()"></label>',
        )
        .join("") +
      '</div><div class="flex">' +
      [
        ["stars", "星光"],
        ["motion", "装饰动画"],
        ["mascot", "莉莉挂件"],
        ["bubble", "消息气泡"],
      ]
        .map(
          ([k, v]) =>
            '<label><input type="checkbox" ' +
            (prefs[k] ? "checked" : "") +
            ' onchange="prefs.' +
            k +
            '=this.checked;effects()"> ' +
            v +
            "</label>",
        )
        .join("") +
      '</div><div class="area flex"><label>本地壁纸<input type="file" accept="image/png,image/jpeg,image/webp" onchange="wall(this)"></label><small>仅在本页显示，不上传。更换后会隐藏原立绘。</small></div><footer>' +
      btn("恢复默认", "restoreLily()") +
      btn("完成", "$('dlg').close()", "primary right") +
      "</footer></section>",
  );
}
let wallpaper;
function wall(input) {
  if (!["image/png", "image/jpeg", "image/webp"].includes(input.files[0]?.type))
    return;
  if (wallpaper) URL.revokeObjectURL(wallpaper);
  wallpaper = URL.createObjectURL(input.files[0]);
  $("dream").style.background = 'url("' + wallpaper + '") center / cover';
  $("portrait").hidden = true;
}
function restoreLily() {
  prefs = { ...defaults };
  $("portrait").hidden = false;
  $("dream").style.background = "";
  $("buddy").removeAttribute("style");
  effects();
  customize();
}
function initTheme() {
  const buddy = $("buddy"),
    pet = $("pet");
  $("mini").onload = () => (buddy.hidden = !prefs.mascot);
  let drag,
    moved = false,
    count = 0,
    timer;
  pet.onpointerdown = (e) => {
    if (e.button !== 0) return;
    moved = false;
    const r = buddy.getBoundingClientRect();
    drag = { x: e.clientX, y: e.clientY, left: r.left, top: r.top };
    pet.setPointerCapture(e.pointerId);
  };
  pet.onpointermove = (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (!moved && Math.hypot(dx, dy) < 6) return;
    moved = true;
    buddy.style.right = buddy.style.bottom = "auto";
    buddy.style.left =
      Math.max(0, Math.min(innerWidth - buddy.offsetWidth, drag.left + dx)) +
      "px";
    buddy.style.top =
      Math.max(0, Math.min(innerHeight - buddy.offsetHeight, drag.top + dy)) +
      "px";
  };
  pet.onlostpointercapture = () => (drag = null);
  window.addEventListener("resize", () => buddy.removeAttribute("style"));
  pet.onclick = (e) => {
    if (e.detail && moved) return;
    const n = filtered.filter((r) => score(r) >= 70).length;
    $("say").textContent = [
      "在看我吗？",
      "送你一朵百合 ♡",
      n ? "重点关注 " + n + " 位" : "辛苦啦，休息一下吧",
      "我在这里呀！",
    ][count++ % 4];
    clearTimeout(timer);
    buddy.classList.remove("greet");
    void buddy.offsetWidth;
    buddy.classList.add("greet");
    timer = setTimeout(() => buddy.classList.remove("greet"), 1400);
  };
}
