const chinese = {
  "laminated-asphalt-shingles-manufacturer": "层压沥青瓦",
  "3-tab-asphalt-shingles-wholesale": "三片式沥青瓦",
  "artistic-asphalt-shingles-supplier": "艺术沥青瓦",
  "sbs-bitumen-waterproofing-membrane-manufacturer": "SBS 防水卷材",
  "app-modified-bitumen-waterproofing-membrane-manufacturer": "APP 防水卷材",
  "self-adhesive-bitumen-waterproofing-membrane-wholesale": "自粘防水卷材",
  "tpo-waterproofing-membrane-manufacturer": "TPO 防水卷材",
  "pvc-waterproofing-membrane-manufacturer": "PVC 防水卷材",
  "epdm-waterproofing-membrane-wholesale": "EPDM 防水卷材",
  "polyurethane-waterproof-coating-factory": "聚氨酯防水涂料",
  "two-component-polyurethane-waterproof-coating": "双组分聚氨酯防水涂料",
};

const $ = (id) => document.getElementById(id),
  esc = (s) =>
    String(s)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;"),
  btn = (s, a, c = "") =>
    '<button class="' + c + '" onclick="' + a + '">' + s + "</button>",
  badge = (s, c = "gray") => '<span class="badge ' + c + '">' + s + "</span>",
  bar = (x) => '<span class="bar"><i style="width:' + x + '%"></i></span>',
  pad = (n) => String(n).padStart(2, "0"),
  dur = (n) =>
    n == null ? "未采集" : Math.floor(n / 60) + "分" + pad(n % 60) + "秒",
  day = (i) =>
    new Date(Date.now() + 28800000 - i * 86400000).toISOString().slice(0, 10),
  opts = (a, v) =>
    a
      .map(
        (x) => "<option " + (x === v ? "selected" : "") + ">" + x + "</option>",
      )
      .join(""),
  sel = (id, a, v, fn = "") =>
    '<select id="' + id + '" onchange="' + fn + '">' + opts(a, v) + "</select>";
let timer;
function tell(s) {
  $("toast").textContent = s;
  $("toast").showPopover();
  clearTimeout(timer);
  timer = setTimeout(() => $("toast").hidePopover(), 2300);
}
function modal(t, h) {
  $("pop").innerHTML =
    "<h2>" + t + "</h2>" + btn("关闭 ×", "$('dlg').close()", "right");
  $("content").innerHTML = h;
  if (!$("dlg").open) $("dlg").showModal();
  $("dlg").scrollTop = 0;
}
const names = [
  "全部页面",
  "产品详情",
  "产品分类",
  "应用领域",
  "工程案例",
  "技术资料",
  "博客文章",
  "公司与联系",
  "其他页面",
];
const langs = [
    "英语",
    "西班牙语",
    "法语",
    "葡萄牙语",
    "阿拉伯语",
    "越南语",
    "泰语",
  ],
  types = [
    "疑似真人",
    "疑似爬虫",
    "已验证爬虫",
    "公司内部",
    "自己测试",
    "待判断",
  ],
  devices = ["电脑", "手机", "平板", "未知"],
  levels = ["普通浏览", "有一定兴趣", "较高意向", "重点关注"],
  points = [
    ["查看产品详情", 5],
    ["有效停留超过 60 秒", 10],
    ["产品页滚动超过 75%", 10],
    ["查看技术参数", 10],
    ["浏览多个相关产品", 10],
    ["多次回访", 15],
    ["点击下载技术资料", 20],
    ["点击联系入口", 20],
  ];

const paths = [],
  products = [],
  categories = [],
  pageMap = new Map(),
  countries = [],
  sources = [],
  codes = ["en", "es", "fr", "pt-br", "ar", "vi", "th"];
const regionNames = new Intl.DisplayNames("zh-CN", { type: "region" });
let rows = [],
  notes = {},
  company = [],
  browsers = [],
  manual = {},
  tab = 0,
  hideIn = false,
  hideBot = false,
  pg = 0,
  shown = [],
  filtered = [],
  sort = 0,
  dim = 0;
let localID = "";
try {
  const x = JSON.parse(localStorage.getItem("ty-browser-v2") || "null");
  if (x?.until > Date.now()) localID = x.id;
} catch {}
const localDate = (ms) => new Date(ms + 28800000).toISOString(),
  clock = (ms) => localDate(ms).slice(11, 19);
const eventLabels = { whatsapp: "WhatsApp", email: "邮件", form: "表单" };
function product(e) {
  const path = e.path
    .replace(/^\/(es|fr|pt-br|ar|vi|th)(?=\/|$)/, "")
    .replace(/^\/|\/$/g, "");
  const slug = path.split("/").at(-1);
  let index = pageMap.get(path);
  if (index === undefined) {
    index = paths.length;
    pageMap.set(path, index);
    paths.push(esc(path));
    const label = Object.hasOwn(chinese, slug)
      ? chinese[slug]
      : {
          "": "网站首页",
          about: "关于我们",
          contact: "联系我们",
          products: "产品列表",
          blog: "博客文章",
          applications: "应用领域",
          projects: "工程案例",
          technical: "技术资料中心",
          "privacy-policy": "隐私政策",
          "terms-of-use": "使用条款",
        }[path];
    products.push(
      esc(
        typeof label === "string"
          ? label
          : (e.title || slug).split("|")[0].trim().slice(0, 48),
      ),
    );
    categories.push(
      /^products\//.test(path)
        ? 1
        : /^(categories|products)/.test(path)
          ? 2
          : /^applications/.test(path)
            ? 3
            : /^projects/.test(path)
              ? 4
              : /^technical/.test(path)
                ? 5
                : /^blog/.test(path)
                  ? 6
                  : /^(about|contact)/.test(path)
                    ? 7
                    : 8,
    );
  }
  return index;
}
function materialize(events, rules) {
  const groups = new Map(),
    seen = new Map(),
    bursts = new Map();
  notes = {};
  company = [];
  browsers = [];
  manual = {};
  const overrides = new Map();
  for (const { kind, key, value } of rules) {
    if (kind === "note") notes[key] = value;
    if (kind === "network") company.push(key);
    if (kind === "browser") browsers.push(key);
    if (kind === "override") overrides.set(key, Number(value));
  }
  for (const e of events) {
    e.ms = Number(e.epoch_ms);
    e.day = localDate(e.ms).slice(0, 10);
    e.lang = langs[Math.max(0, codes.indexOf(e.path.split("/")[1]))];
    if (!groups.has(e.session_id)) groups.set(e.session_id, []);
    groups.get(e.session_id).push(e);
    if (e.kind === "page" && e.ip) {
      if (!bursts.has(e.ip)) bursts.set(e.ip, []);
      bursts.get(e.ip).push(e);
    }
  }
  for (const list of bursts.values()) {
    let left = 0;
    for (let i = 0; i < list.length; i++) {
      while (left < i && list[left].ms - list[i].ms > 2000) left++;
      if (
        i - left >= 4 &&
        new Set(list.slice(Math.max(left, i - 12), i + 1).map((e) => e.path))
          .size >= 5
      )
        for (let j = Math.max(left, i - 12); j <= i; j++) list[j].burst = true;
    }
  }
  rows = [];
  for (const [uid, events] of groups) {
    events.reverse();
    const first = events[0],
      last = events.at(-1),
      views = events.filter((e) => e.kind === "page"),
      page = views[0] || first,
      visitor = page.visitor || "";
    const contactEvents = events.filter((e) => eventLabels[e.kind]),
      contactEvent =
        contactEvents.find((e) => !e.confirmed_at && e.kind !== "form") ||
        contactEvents.at(-1);
    const clicks = events.filter((e) =>
      ["email", "whatsapp", "click"].includes(e.kind),
    ).length;
    const measured = views.filter((e) => e.seconds != null),
      a = measured.length ? measured.reduce((s, e) => s + e.seconds, 0) : null;
    const b = measured.length
      ? Math.max(...measured.map((e) => e.depth))
      : null;
    const suspect = views.some((e) => e.suspect),
      burst = views.some((e) => e.burst);
    const c = /^[A-Z]{2}$/.test(page.country)
      ? regionNames.of(page.country)
      : "未知";
    const src = esc(
      first.utm_source ||
        {
          direct: "直接访问",
          internal: "站内跳转",
          paid: "付费流量",
          search: first.source?.includes("google.")
            ? "Google 自然搜索"
            : "自然搜索",
        }[first.channel] ||
        first.source ||
        "来源未知",
    );
    if (!sources.includes(src)) sources.push(src);
    if (!countries.includes(c)) countries.push(c);
    const id = rows.length;
    if (overrides.has(uid)) manual[id] = overrides.get(uid);
    const date = localDate(first.ms).slice(0, 10);
    const down = events.filter(
      (e) => e.kind === "click" && e.target.startsWith("download"),
    );
    const r = {
      id,
      uid,
      events,
      views,
      first,
      last,
      contactEvents,
      contactEvent,
      stamp: first.ms,
      date,
      t: clock(first.ms),
      d: Math.round((Date.parse(day(0)) - Date.parse(date)) / 86400000),
      c,
      ip: page.ip || "",
      dev:
        { mobile: "手机", desktop: "电脑", tablet: "平板" }[page.device] ||
        "未知",
      browser: esc(page.browser || "未采集"),
      visit: visitor,
      p: (views.length ? views : [first]).map(product),
      a,
      b,
      kind:
        suspect || burst
          ? 1
          : !page.visitor && !page.ip && a === null
            ? 5
            : clicks || a >= 10
              ? 0
              : 5,
      suspect,
      burst,
      src,
      lang: page.lang,
      contact: eventLabels[contactEvent?.kind] || "",
      ref: contactEvent ? "TY-" + contactEvent.id : "",
      spec: views.some((e) => e.specs),
      down: down.length > 0,
      downloads: down,
      clicks,
    };
    rows.push(r);
  }
  for (const r of [...rows].sort((a, b) => a.stamp - b.stamp)) {
    r.prior = r.visit ? seen.get(r.visit) || 0 : null;
    if (r.visit) seen.set(r.visit, r.prior + 1);
  }
  choices[1] = ["全部来源", ...sources];
  choices[2] = ["全部国家 / 地区", ...countries];
  for (let i of [1, 2]) {
    const old = $("f" + i).selectedIndex;
    $("f" + i).innerHTML = opts(choices[i]);
    $("f" + i).selectedIndex = Math.max(old, 0);
  }
}
const prev = (r) => r.prior,
  kind = (r) =>
    manual[r.id] ??
    (browsers.includes(r.visit) ? 4 : company.includes(r.ip) ? 3 : r.kind),
  internal = (r) => [3, 4].includes(kind(r)),
  bot = (r) => [1, 2].includes(kind(r)),
  done = (r) =>
    r.contactEvents.some((e) => e.kind === "form" || e.confirmed_at),
  pending = (r) =>
    r.contactEvents.some((e) => e.kind !== "form" && !e.confirmed_at),
  state = (r) =>
    pending(r)
      ? "已点 " + r.contact
      : done(r)
        ? "已确认收件"
        : r.down
          ? "资料下载"
          : r.spec
            ? "查看技术参数"
            : "无联系动作",
  flags = (r) => [
    r.views.some((e) => categories[product(e)] === 1),
    r.a > 60,
    r.views.some((e) => categories[product(e)] === 1 && e.depth > 75),
    r.spec,
    new Set(r.p.filter((i) => categories[i] === 1)).size > 1,
    prev(r) >= 2,
    r.down,
    !!r.contact,
  ],
  score = (r) =>
    kind(r) ? -1 : points.reduce((s, x, i) => s + (flags(r)[i] ? x[1] : 0), 0),
  level = (r) =>
    score(r) < 0
      ? "不评分"
      : levels[
          score(r) >= 70 ? 3 : score(r) >= 40 ? 2 : score(r) >= 20 ? 1 : 0
        ],
  rank = (r) =>
    score(r) < 0
      ? "<small>不评分</small>"
      : badge(
          level(r) + " " + score(r),
          score(r) >= 70 ? "orange" : score(r) >= 20 ? "blue" : "gray",
        ),
  mark = (r) =>
    badge(
      types[kind(r)],
      ["green", "orange", "purple", "blue", "purple", "gray"][kind(r)],
    ),
  why = (r) =>
    manual[r.id] != null
      ? "已人工标记，可恢复自动判定。"
      : [
          "页面活动和浏览节奏符合常见浏览行为。",
          r.suspect
            ? "浏览器标识含爬虫或自动化特征，身份未经验证。"
            : "同一 IP 两秒内访问至少五条不同路径。",
          "管理员已核实爬虫身份。",
          "匹配公司网络规则，共享地址不能确认个人身份。",
          "匹配已标记的本机浏览器。",
          "当前证据不足，暂不确定身份。",
        ][kind(r)];
const labels = [
    "日期（北京时间）",
    "来源",
    "国家 / 地区",
    "浏览过的页面",
    "联系状态",
    "设备",
    "访客判定",
    "采购意向",
    "访问类型",
    "IP 地址",
    "历史询价编号",
  ],
  choices = [
    ["今天", "昨天", "近 7 天", "近 14 天", "近 30 天", "自定义范围"],
    ["全部来源", ...sources],
    ["全部国家 / 地区", ...countries],
    null,
    [
      "全部状态",
      "有互动",
      "已发起联系",
      "已点 WhatsApp",
      "已点邮件",
      "待确认收件",
      "已确认收件",
      "未记录联系动作",
      "表单提交成功",
    ],
    ["全部设备", ...devices],
    ["全部访客", ...types],
    ["全部等级", ...levels],
    ["全部访问", "首次访问", "回访访客", "多次回访"],
  ];
let pages = [],
  lang = 0,
  mode = 0,
  scope = 0,
  draft = [],
  cat = 1,
  F,
  dirty = false;
const fields = labels.map(
  (s, i) =>
    "<label>" +
    s +
    (i === 3
      ? btn("", "picker()").replace("<button", '<button id="page"')
      : i > 8
        ? '<input id="f' +
          i +
          '" oninput="sync()" placeholder="' +
          (i === 9 ? "输入 IP" : "TY-…") +
          '">'
        : sel("f" + i, choices[i], null, "sync()")) +
    "</label>",
);
$("topbar").innerHTML =
  fields.slice(0, 5).join("") +
  btn("", "more()").replace("<button", '<button id="more"') +
  btn("↻ 重置", "resetAll()") +
  btn("应用筛选", "apply()", "primary");
$("extra").innerHTML = fields.slice(5).join("");
$("range").onchange = () => sync();
function read() {
  return {
    v: labels.map((_, i) =>
      i === 3 ? 0 : i < 9 ? $("f" + i).selectedIndex : $("f" + i).value.trim(),
    ),
    pages: [...pages],
    lang,
    mode,
    scope,
    from: $("start").value,
    to: $("end").value,
  };
}
function more() {
  $("extra").hidden = !$("extra").hidden;
  sync();
}
function clearF(i) {
  if (i === 3) {
    pages = [];
    lang = mode = scope = 0;
  } else if (i > 8) $("f" + i).value = "";
  else $("f" + i).selectedIndex = 0;
  sync();
}
function sync() {
  let a = read(),
    v = a.v;
  $("range").hidden = v[0] !== 5;
  $("page").innerHTML =
    '<span style="float:right">⌄</span>' +
    (pages.length
      ? products[pages[0]] +
        (pages.length > 1 ? " 等 " + pages.length + " 项" : "")
      : "全部页面 · 搜索或多选");
  let n = v.slice(5).filter(Boolean).length;
  $("more").textContent =
    "更多筛选" + (n ? " (" + n + ")" : "") + ($("extra").hidden ? " ⌄" : " ⌃");
  dirty = JSON.stringify(a) !== JSON.stringify(F);
  $("tags").innerHTML =
    "<small>已选条件</small>" +
    (v[0] ? "" : "今天") +
    v
      .map((x, i) =>
        !x && !(i === 3 && pages.length)
          ? ""
          : btn(
              esc(
                i === 3
                  ? ["浏览", "入口", "末页", "联系页", "下载页"][scope] +
                      " · " +
                      pages.length +
                      " 项" +
                      (lang ? " · " + langs[lang - 1] : "") +
                      ["", " · 全部", " · 排除"][mode]
                  : i === 0 && x === 5
                    ? a.from + " 至 " + a.to
                    : i < 9
                      ? choices[i][x]
                      : x,
              ) + " ×",
              "clearF(" + i + ")",
              "chip",
            ),
      )
      .join("") +
    '<small class="right">' +
    (dirty ? "条件已更改，请应用筛选" : "当前条件已生效") +
    "</small>";
}
function resetAll() {
  labels.forEach((_, i) => clearF(i));
  $("start").value = day(6);
  $("end").value = day(0);
  $("extra").hidden = true;
  sort = 0;
  apply();
}
function apply() {
  let a = read();
  if (
    a.v[0] === 5 &&
    (!a.from || !a.to || a.from > a.to || a.from < day(89) || a.to > day(0))
  )
    return tell("请选择近 90 天内的有效日期，更早数据可在原版查看");
  F = a;
  tab = pg = 0;
  hideIn = hideBot = false;
  sync();
  render();
}
function match(r, a, skipDate = false) {
  let v = a.v,
    d = v[0];
  if (
    !skipDate &&
    !r.events.some((e) => {
      const stamp = e.day;
      return d === 5
        ? stamp >= a.from && stamp <= a.to
        : d === 1
          ? stamp === day(1)
          : stamp >= day([1, 2, 7, 14, 30][d] - 1);
    })
  )
    return false;
  let chosen = [
    r.views,
    r.views.slice(0, 1),
    r.views.slice(-1),
    r.contactEvents,
    r.downloads,
  ][a.scope];
  if (a.pages.length) {
    let p = chosen
      .filter((e) => !a.lang || langs[a.lang - 1] === e.lang)
      .map(product);
    let hits = a.pages.filter((x) => p.includes(x)).length;
    if (![hits, hits === a.pages.length, !hits][a.mode]) return false;
  }
  return (
    (!v[1] || sources[v[1] - 1] === r.src) &&
    (!v[2] || countries[v[2] - 1] === r.c) &&
    [
      true,
      r.clicks,
      !!r.contact,
      r.contactEvents.some((e) => e.kind === "whatsapp"),
      r.contactEvents.some((e) => e.kind === "email"),
      pending(r),
      done(r),
      !r.contact,
      r.contactEvents.some((e) => e.kind === "form"),
    ][v[4]] &&
    (!v[5] || devices[v[5] - 1] === r.dev) &&
    (!v[6] || v[6] === kind(r) + 1) &&
    (!v[7] || levels[v[7] - 1] === level(r)) &&
    [true, prev(r) === 0, prev(r) > 0, prev(r) >= 2][v[8]] &&
    (!v[9] || r.ip === v[9]) &&
    (!v[10] ||
      r.contactEvents.some((e) => ("ty-" + e.id).includes(v[10].toLowerCase())))
  );
}

function picker() {
  draft = [...pages];
  cat = 0;
  modal(
    "选择页面 · 多语言合并",
    `<section><div class="panel"><aside id="cats"></aside><div><div class="row"><input type="search" id="search" oninput="pick()" placeholder="搜索中文、英文关键词或网址">${sel("pl", ["全部语言合并", ...langs], langs[lang - 1], "pick()")}</div><div class="flex area"><small>页面名称 · 悬停看路径</small><small class="right">当前条件下的会话数</small></div><div id="items" class="pick"></div></div><div><b id="n"></b><div id="picked" class="row" style="margin:14px 0"></div><label>访问位置${sel("sc", ["浏览过的页面", "入口页面", "最后浏览页面", "联系发起页面", "下载资料页面"], null, "pick()")}</label><br><label>匹配方式${sel("pm", ["任意所选页面", "全部所选页面", "排除所选页面"])}</label><small class="area">同一会话仅计一次。切换语言后，可单独查看该语言下的访问。</small></div></div><footer class="area">${btn("清空选择", "draft=[];pick()", "link")}<span class="right">确认后回到顶部应用筛选</span>${btn("取消", "$('dlg').close()")}${btn("确认选择", "saveP()", "primary")}</footer></section>`,
  );
  $("sc").selectedIndex = scope;
  $("pm").selectedIndex = mode;
  pick();
}
function toggle(i) {
  draft = draft.includes(i) ? draft.filter((x) => x !== i) : [...draft, i];
  pick();
}
function pick() {
  let q = $("search").value.toLowerCase(),
    a = read();
  a.lang = $("pl").selectedIndex;
  a.scope = $("sc").selectedIndex;
  a.mode = 0;
  $("cats").innerHTML = names
    .map((x, i) => btn(x, "cat=" + i + ";pick()", cat === i ? "on" : ""))
    .join("");
  $("n").textContent = "已选页面 · " + draft.length;
  $("picked").innerHTML = draft
    .map((i) => btn(products[i] + " ×", "toggle(" + i + ")", "chip"))
    .join("");
  $("items").innerHTML =
    products
      .map((x, i) => {
        if (
          (cat && cat !== categories[i]) ||
          !(x + "/" + paths[i]).toLowerCase().includes(q)
        )
          return "";
        a.pages = [i];
        return (
          '<label class="item" title="/' +
          paths[i] +
          '"><input type="checkbox" ' +
          (draft.includes(i) ? "checked" : "") +
          ' onchange="toggle(' +
          i +
          ')">' +
          x +
          "<small>" +
          (langs[a.lang - 1] || "多语言合并") +
          '</small><b class="right">' +
          rows.filter((r) => match(r, a)).length +
          "</b></label>"
        );
      })
      .join("") || "没有匹配页面";
}
function saveP() {
  pages = [...draft];
  mode = $("pm").selectedIndex;
  scope = $("sc").selectedIndex;
  lang = $("pl").selectedIndex;
  $("dlg").close();
  sync();
}
let tabs = [
  "全部",
  "疑似真人",
  "重点关注",
  "回访访客",
  "爬虫",
  "内部访问",
  "有互动",
  "已联系",
  "待确认收件",
  "已确认收件",
];
const test = (r, k) =>
  [
    true,
    !kind(r),
    score(r) >= 70,
    prev(r) > 0,
    bot(r),
    internal(r),
    r.clicks > 0,
    !!r.contact,
    pending(r),
    done(r),
  ][k];
function go(k) {
  tab = k;
  pg = 0;
  if (k === 4) hideBot = false;
  if (k === 5) hideIn = false;
  render();
}
const table = (heads, body, cl = "mini") =>
  '<div class="scroll"><table class="' +
  cl +
  '"><thead><tr>' +
  heads
    .split("|")
    .map((x) => "<th>" + x + "</th>")
    .join("") +
  "</tr></thead><tbody>" +
  body +
  "</tbody></table></div>";
const csvBtn = btn("↓ 导出明细", "csv(shown)", "link");
function render() {
  let all = rows.filter((r) => match(r, F));
  filtered = all.filter(
    (r) => !((hideIn && internal(r)) || (hideBot && bot(r))),
  );
  shown = filtered.filter((r) => test(r, tab));
  if (sort)
    shown.sort((a, b) => (sort === 1 ? score(b) - score(a) : b.a - a.a));
  let count = (k) => filtered.filter((r) => test(r, k)).length;
  $("metrics").innerHTML = [0, 1, 2, 3, 8, 9]
    .map((k, i) => {
      let c = [
          "#1879b8",
          "#12967e",
          "#d4821d",
          "#705bb4",
          "#c58323",
          "#15816e",
        ][i],
        values = Array.from(
          { length: 7 },
          (_, j) =>
            rows.filter(
              (r) =>
                r.d === 6 - j &&
                test(r, k) &&
                match(r, F, true) &&
                !((hideIn && internal(r)) || (hideBot && bot(r))),
            ).length,
        );
      return (
        '<button class="metric ' +
        (tab === k ? "active" : "") +
        '" onclick="go(' +
        k +
        ')">' +
        (k ? tabs[k] : "访问会话") +
        "<strong>" +
        count(k) +
        "</strong><small>" +
        [
          "含待判断 " + filtered.filter((r) => kind(r) === 5).length + " 次",
          "按会话统计",
          "参考分 ≥ 70",
          "同一浏览器",
          "点击未核实",
          "含表单成功",
        ][i] +
        '</small><svg width="62" height="34" viewBox="0 0 62 34"><title>近 7 天趋势</title><polyline points="' +
        values
          .map((v, j) =>
            [j * 10 + 1, 31 - (28 * v) / Math.max(...values, 1)].join(","),
          )
          .join(" ") +
        '" stroke="' +
        c +
        '" stroke-width="2" fill="none"/></svg></button>'
      );
    })
    .join("");
  let pagesCount = Math.max(1, Math.ceil(shown.length / 8));
  pg = Math.min(pg, pagesCount - 1);
  let cur = shown.slice(pg * 8, pg * 8 + 8);
  let body = cur
    .map(
      (r) =>
        `<tr data-r data-ip="${r.ip}" onclick="detail(${r.id})"><td>${btn(r.t, "", "link")}<small>${r.d ? r.date.slice(5) : "今天"} · ${!r.visit ? "未识别" : prev(r) ? "回访 " + prev(r) + " 次" : "首次"}</small></td><td>${r.c}<button class="link ip" onmouseenter="light('${r.ip}')" onmouseleave="light('')" onclick="event.stopPropagation();ipView('${r.ip}')">${r.ip || "未采集"}</button></td><td>${r.dev}<small>${r.browser}</small></td><td title="${why(r)}">${mark(r)}</td><td>${products[r.p[0]]}<small>${r.src} · ${r.lang}</small></td><td>${r.views.length} 页<small>${r.clicks} 次点击</small></td><td>${dur(r.a)}</td><td>${r.b == null ? "未采集" : r.b + "%"}${r.b == null ? "" : bar(r.b)}</td><td>${rank(r)}</td><td>${r.contact ? badge(state(r), done(r) ? "green" : "orange") : state(r)}<small>${pending(r) ? "未确认收件" : done(r) ? r.contact : ""}</small></td><td>›</td></tr>`,
    )
    .join("");
  $("sessions").innerHTML =
    `<section><div class="flex"><h2>访客会话</h2><small>共 ${shown.length} 条 · 点击查看详情</small><span class="right"></span>${sel("sort", ["最新访问", "意向分优先", "有效停留最长"], ["最新访问", "意向分优先", "有效停留最长"][sort], "sort=this.selectedIndex;go(tab)")}${csvBtn}</div><nav>${tabs.map((x, i) => btn(x + " " + count(i), "go(" + i + ")", tab === i ? "on" : "")).join("")}<label class="right"><input type="checkbox" ${hideIn ? "checked" : ""} onchange="hideIn=this.checked;go(tab===5?0:tab)"> 隐藏内部</label><label><input type="checkbox" ${hideBot ? "checked" : ""} onchange="hideBot=this.checked;go(tab===4?0:tab)"> 隐藏爬虫</label></nav>
${body ? table("来访时间|国家 / 地区|设备|访客判定|入口页 / 来源|浏览 / 点击|有效停留|滚动深度|采购意向|联系状态|", body, "wide") : '<div class="box">没有符合条件的会话。 ' + btn("清除筛选", "resetAll()", "link") + "</div>"}
<div class="compact">${cur.map((r) => '<div class="history"><div class="flex">' + btn(r.t, "detail(" + r.id + ")", "link") + r.c + mark(r) + rank(r) + '</div><p style="margin:9px 0" onclick="detail(' + r.id + ')">' + products[r.p[0]] + " · " + state(r) + " ›</p><small>" + r.date + " · " + r.dev + " · " + dur(r.a) + " · 滚动 " + (r.b == null ? "未采集" : r.b + "%") + "</small>" + btn(r.ip || "未采集", "ipView('" + r.ip + "')", "link") + "</div>").join("")}</div>
<footer>悬停 IP 高亮同址记录，点击查看历史。<span class="right"></span>${pg ? btn("上一页", "pg--;render()") : ""} ${pg + 1} / ${pagesCount} ${pg + 1 < pagesCount ? btn("下一页", "pg++;render()") : ""}</footer></section>`;
  analysisView();
}
function light(ip) {
  document
    .querySelectorAll("[data-ip]")
    .forEach((e) => e.classList.toggle("same", e.dataset.ip === ip));
}
function historyList(rs) {
  return (
    rs
      .map(
        (r) =>
          '<div class="flex history">' +
          btn(r.date + " " + r.t, "detail(" + r.id + ")", "link") +
          r.p.map((j) => products[j]).join(" → ") +
          " " +
          mark(r) +
          "<small>" +
          r.dev +
          " · " +
          state(r) +
          "</small></div>",
      )
      .join("") || "暂无记录"
  );
}
function ipView(ip) {
  if (!ip) return tell("此记录未采集 IP");
  let rs = rows.filter((r) => r.ip === ip);
  modal(
    "IP 访问分析 · " + ip,
    `<section><div class="flex"><b>${rs[0].c}　${ip}</b>${btn("复制 IP", "copyIP('" + ip + "')")}${btn("仅查此 IP · 近 30 天", "onlyIP('" + ip + "')", "primary")}${btn(company.includes(ip) ? "移除公司标记" : "标记为公司 IP", "setIP('" + ip + "')")}</div><div class="stat">${stats(
      [
        ["会话", rs.length],
        ["浏览器", new Set(rs.map((r) => r.visit).filter(Boolean)).size],
        ["浏览页数", rs.reduce((s, r) => s + r.p.length, 0)],
        ["点击次数", rs.reduce((s, r) => s + r.clicks, 0)],
        ["联系次数", rs.filter((r) => r.contact).length],
      ],
    )}</div><div class="box">同一 IP 可能由多人共用。此处展示近 90 天记录，不受顶部筛选限制。</div><div class="row area"><input id="memo" placeholder="添加备注" maxlength="240" value="${esc(notes[ip] || "")}">${btn("保存备注", "saveNote('" + ip + "')")}</div>${historyList(rs)}</section>`,
  );
}
async function copyIP(ip) {
  try {
    await navigator.clipboard.writeText(ip);
    tell("已复制 IP");
  } catch {
    tell("请手动复制 " + ip);
  }
}
function onlyIP(ip) {
  $("dlg").close();
  resetAll();
  $("f0").selectedIndex = 4;
  $("f9").value = ip;
  apply();
  scrollTo(0, 0);
}
function stats(a) {
  return a
    .map(([s, v]) => "<div><small>" + s + "</small><b>" + v + "</b></div>")
    .join("");
}

function detail(id) {
  const r = rows[id],
    s = score(r),
    k = kind(r),
    all = r.visit ? rows.filter((x) => x.visit === r.visit) : [r];
  const ev = r.events.map((e) => [
    clock(e.ms),
    e.kind === "page"
      ? "进入 " + products[product(e)]
      : e.kind === "click"
        ? e.target.startsWith("download")
          ? "点击下载资料"
          : "站内点击"
        : e.kind === "form"
          ? "表单提交成功"
          : "点击 " + eventLabels[e.kind],
    e.kind === "page"
      ? [
          e.lang,
          e.specs ? "参数区可见 ≥ 3 秒" : "",
          e.image_view ? "点击过图片" : "",
        ]
          .filter(Boolean)
          .join(" · ")
      : [products[product(e)], esc(e.target)].filter(Boolean).join(" · "),
  ]);
  modal(
    "访客详情 · " + r.date,
    `<section><div class="flex">${mark(r)}${r.c} · ${btn(r.ip, "ipView('" + r.ip + "')", "link")}${r.dev} · ${r.browser}<small>访客 V-${r.visit.slice(0, 8) || "未知"} · ${!r.visit ? "未识别" : prev(r) ? "第 " + (prev(r) + 1) + " 次访问" : "首次访问"}</small><span class="right"></span>${sel("manual", ["自动判定", ...types], types[manual[id]], "classify(" + id + ",this.selectedIndex-1)")}${btn("标记单次测试", "classify(" + id + ",4)")}</div><small style="margin-top:9px">判定依据　${why(r)}</small><div class="stat">${stats(
      [
        ["来访时间", r.t],
        ["有效停留", dur(r.a)],
        ["最深滚动", r.b == null ? "未采集" : r.b + "%"],
        ["浏览页数", r.views.length + " 页"],
        ["点击次数", r.clicks + " 次"],
      ],
    )}</div></section>
<div class="grid"><article><h2>行为时间线</h2><div style="margin-top:20px">${ev.map(([t, x, y]) => '<div class="line"><time>' + t + '</time><span class="dot"></span><div><b>' + x + "</b><small>" + y + "</small></div></div>").join("")}</div><div class="box">${r.contactEvents.map((e) => '<div class="history">' + badge(eventLabels[e.kind], e.confirmed_at || e.kind === "form" ? "green" : "orange") + " " + clock(e.ms) + "<small>" + (e.kind === "form" ? "提交成功" : (e.confirmed_at ? "已人工核实" : "仅记录点击，尚未核实发送") + " · TY-" + e.id) + "</small>" + (e.kind === "form" ? "" : btn(e.confirmed_at ? "撤销确认" : "人工核实后确认收件", "confirmR(" + id + ",'" + e.id + "')", "link")) + "</div>").join("") || "未记录联系动作"}</div></article>
<div><article><h2>页面停留与滚动深度</h2>${r.views
      .map((e) => {
        let x = products[product(e)],
          b = e.depth,
          a = e.seconds;
        return (
          '<div class="area"><div class="flex"><b>' +
          x +
          '</b><span class="right">' +
          dur(a) +
          "</span>" +
          (b == null ? "未采集" : b + "%") +
          "</div>" +
          (b == null ? "" : bar(b)) +
          "</div>"
        );
      })
      .join(
        "",
      )}<small style="margin-top:12px">仅统计前台活跃时间。滚动位置不代表实际读完。</small></article>
<article style="margin-top:14px"><h2>采购意向分析</h2>${s < 0 ? '<div class="box">' + types[k] + " · 不参与评分</div>" : `<div class="flex" style="margin:12px 0"><div class="ring" style="background:conic-gradient(#147ab6 ${s}%,#e7f0fa 0)"><b>${s}</b></div><div>${rank(r)}<small>满分 100 分 · 仅供安排跟进顺序</small></div></div><div class="pair">${points.map(([x, n], i) => '<div style="font-size:13px;opacity:' + (flags(r)[i] ? 1 : 0.55) + '">' + x + "<b>" + (flags(r)[i] ? "+" + n : "—") + "</b></div>").join("")}</div>`}</article></div></div>
<section style="margin-top:14px"><details><summary>同一浏览器的近 90 天记录 · ${all.length} 次</summary>${historyList(all)}</details></section>`,
  );
}

const endpoint = "/api/visitor-insights/";
async function api(url, options) {
  const response = await fetch(url, { cache: "no-store", ...options });
  if (response.status === 401) location.replace("/visitor-dashboard/login/");
  if (!response.ok) throw Error("请求未完成");
  return response.json();
}
async function change(kind, key, value) {
  try {
    await api(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, key, value: String(value) }),
    });
    return true;
  } catch {
    tell("保存失败，请刷新后重试");
    return false;
  }
}
async function classify(id, v) {
  const r = rows[id];
  if (!(await change("override", r.uid, v < 0 ? "" : v))) return;
  if (v < 0) delete manual[id];
  else manual[id] = v;
  render();
  detail(id);
}
async function confirmR(id, key) {
  const e = rows[id].contactEvents.find((x) => x.id === key);
  if (
    !confirm(
      e.confirmed_at ? "撤销这条收件确认？" : "已在实际收件箱核实此条询盘？",
    )
  )
    return;
  if (!(await change("confirm", key, e.confirmed_at ? "no" : "yes"))) return;
  e.confirmed_at = e.confirmed_at ? null : new Date().toISOString();
  render();
  detail(id);
}
async function saveNote(ip) {
  const v = $("memo").value;
  if (await change("note", ip, v)) {
    notes[ip] = v;
    tell("已保存备注");
  }
}
async function setIP(ip, manage = false) {
  if (!(await change("network", ip, company.includes(ip) ? "" : "1"))) return;
  company = company.includes(ip)
    ? company.filter((x) => x !== ip)
    : [...company, ip];
  render();
  if (manage) settings();
  else ipView(ip);
}
async function browserRule(key) {
  if (!(await change("browser", key, browsers.includes(key) ? "" : "1")))
    return;
  browsers = browsers.includes(key)
    ? browsers.filter((x) => x !== key)
    : [...browsers, key];
  render();
  settings();
}
function settings() {
  modal(
    "内部访问设置",
    `<section><div class="cards"><article><h2>本机浏览器</h2><small>仅当前浏览器资料生效</small>${localID ? btn(browsers.includes(localID) ? "暂停本机标记" : "标记本机", "browserRule(localID)") : "请先在同一浏览器访问网站首页，随后刷新此页。"}</article><article><h2>公司网络 IP</h2><small>共享出口只作为辅助依据</small><input id="newIP" style="width:100%" placeholder="IPv4 或 IPv6">${btn("添加地址", "addIP()", "link")}</article><article><h2>单次测试</h2><small>进入访客详情后标记本次访问</small>${btn("选择会话", "$('dlg').close();resetAll();$('sessions').scrollIntoView()")}</article></div><h2>已标记规则</h2>
${browsers.map((k) => '<div class="history flex">浏览器 ' + esc(k.slice(0, 8)) + (k === localID ? " · 本机" : "") + btn("移除", "browserRule('" + k + "')", "link right") + "</div>").join("")}
${company.map((ip) => '<div class="history flex">公司内部　' + ip + btn("移除", "setIP('" + ip + "',true)", "link right") + "</div>").join("")}
${Object.keys(manual)
  .map(
    (i) =>
      '<div class="history flex">' +
      rows[i].date +
      " " +
      rows[i].t +
      " · " +
      types[manual[i]] +
      btn("查看 / 纠正", "detail(" + i + ")", "link right") +
      "</div>",
  )
  .join(
    "",
  )}<small class="area">内部与爬虫记录保留，不参与采购评分。标记只影响面板，不拦截访问。</small></section>`,
  );
}
function addIP() {
  let ip = $("newIP").value.trim();
  if (!/^[0-9a-fA-F.:]+$/.test(ip)) return tell("地址格式不正确");
  if (ip.includes(":")) {
    try {
      ip = new URL("https://[" + ip + "]/").hostname.slice(1, -1);
    } catch {
      return tell("IPv6 地址格式不正确");
    }
  }
  if (company.includes(ip)) return tell("已经存在");
  setIP(ip, true);
}
async function logout() {
  const r = await fetch("/api/visitor-session/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "logout" }),
  });
  if (r.ok) location.replace("/visitor-dashboard/login/");
  else tell("退出失败，请重试");
}

function waRows() {
  return shown.flatMap((r) =>
    r.contactEvents
      .filter((e) => e.kind === "whatsapp")
      .map((e) => ({
        ...r,
        contactEvent: e,
        t: clock(e.ms),
        date: localDate(e.ms).slice(0, 10),
        ref: "TY-" + e.id,
        contact: "WhatsApp",
        contactEvents: [e],
      })),
  );
}
function analysisView() {
  let rs = waRows(),
    map = {};
  for (let r of rs) {
    let k = [
      products[r.p[0]],
      r.src,
      r.c,
      products[product(r.contactEvent)],
      esc(r.contactEvent.target || "无预设"),
    ][dim];
    (map[k] ??= []).push(r);
  }
  $("waNum").textContent =
    rs.length +
    " 次点击 · " +
    rs.filter((r) => r.contactEvent.confirmed_at).length +
    " 次确认";
  $("wa").innerHTML =
    '<div class="flex">' +
    sel(
      "dim",
      [
        "入口产品 / 页面",
        "来源渠道",
        "国家及地区",
        "发起页面",
        "入口与预设文案",
      ],
      [
        "入口产品 / 页面",
        "来源渠道",
        "国家及地区",
        "发起页面",
        "入口与预设文案",
      ][dim],
      "dim=this.selectedIndex;analysisView()",
    ) +
    btn("下载台账对比数据", "csv(waRows())", "link") +
    '</div><div class="split area"><div>' +
    table(
      "分组|点击|已核实|待确认",
      Object.entries(map)
        .map(
          ([k, a]) =>
            "<tr><td>" +
            k +
            "</td><td>" +
            a.length +
            "</td><td>" +
            a.filter((r) => r.contactEvent.confirmed_at).length +
            "</td><td>" +
            a.filter((r) => !r.contactEvent.confirmed_at).length +
            "</td></tr>",
        )
        .join(""),
    ) +
    '</div><div><b>查找可能对应的点击</b><div class="row area"><input id="when" type="datetime-local" value="' +
    localDate(Date.now()).slice(0, 16) +
    '">' +
    btn("查找", "findWA()") +
    '</div><small>北京时间 · 消息前 15 分钟至后 1 分钟，仅供人工核实。</small><div id="possible">' +
    historyList(rs.slice(0, 3)) +
    "</div></div></div>";
  let base = shown.filter((r) => !bot(r) && !internal(r));
  $("hist").innerHTML =
    '<div class="split"><div>' +
    table(
      "日期|会话|疑似真人|联系|已核实",
      Array.from({ length: 7 }, (_, d) => {
        let a = rows.filter(
          (r) =>
            r.d === d &&
            match(r, F, true) &&
            test(r, tab) &&
            !((hideIn && internal(r)) || (hideBot && bot(r))),
        );
        return (
          "<tr><td>" +
          day(d) +
          "</td><td>" +
          a.length +
          "</td><td>" +
          a.filter((r) => !kind(r)).length +
          "</td><td>" +
          a.filter((r) => r.contact).length +
          "</td><td>" +
          a.filter(done).length +
          "</td></tr>"
        );
      }).join(""),
    ) +
    "<small>固定近 7 天，沿用其他筛选条件。</small></div><div><b>当前列表 · 排除内部与爬虫</b>" +
    [
      ["外部会话", base.length],
      ["浏览产品", base.filter((r) => flags(r)[0]).length],
      ["深度浏览产品", base.filter((r) => flags(r)[2]).length],
      ["发起联系", base.filter((r) => r.contact).length],
      ["核实收件", base.filter(done).length],
    ]
      .map(
        ([x, n]) =>
          '<div class="area">' +
          x +
          "　" +
          n +
          bar((n * 100) / (base.length || 1)) +
          "</div>",
      )
      .join("") +
    "</div></div>";
}

function findWA() {
  const ms = Date.parse($("when").value + ":00+08:00");
  $("possible").innerHTML = historyList(
    waRows().filter((r) => {
      const diff = ms - r.contactEvent.ms;
      return diff >= -60000 && diff <= 900000;
    }),
  );
}
function csv(a) {
  let str = [
      [
        "时间",
        "地区",
        "IP",
        "设备",
        "来源",
        "入口页",
        "访客判定",
        "停留秒",
        "滚动深度",
        "评分",
        "收件状态",
        "编号",
      ],
      ...a.map((r) => [
        r.date + " " + r.t,
        r.c,
        r.ip,
        r.dev,
        r.src,
        products[r.p[0]],
        types[kind(r)],
        r.a,
        r.b == null ? "" : r.b + "%",
        score(r) < 0 ? "" : score(r),
        state(r),
        r.contact ? r.ref : "",
      ]),
    ]
      .map((x) =>
        x
          .map((cell) => {
            let s = String(cell ?? "");
            return (
              '"' +
              (/^[=+@\-\s]/.test(s) ? "'" : "") +
              s.replaceAll('"', '""') +
              '"'
            );
          })
          .join(","),
      )
      .join("\r\n"),
    el = document.createElement("a");
  el.href = URL.createObjectURL(
    new Blob(["\ufeff" + str], { type: "text/csv;charset=utf-8" }),
  );
  el.download = "天元访客-" + day(0) + ".csv";
  el.click();
  setTimeout(() => URL.revokeObjectURL(el.href), 3000);
}
let cache = [],
  latestDay = "",
  busy = false;
const skipUpdate = () =>
  document.hidden ||
  $("dlg").open ||
  $("ana").open ||
  $("trend").open ||
  dirty ||
  document.activeElement?.matches("input,select,textarea");
async function reload(incremental = false) {
  if (busy || $("dlg").open) return;
  busy = true;
  if (!incremental) $("live").textContent = "正在更新…";
  try {
    const quick = incremental && latestDay === day(0);
    const params = new URLSearchParams({
      from: quick ? day(0) : day(89),
      to: day(0),
    });
    const ev = [];
    let rules, more;
    do {
      const data = await api(endpoint + "?" + params);
      rules ??= data.rules;
      ev.push(...data.events);
      more = data.more;
      if (!more) break;
      const last = ev.at(-1);
      params.set("id", last.id);
      params.set("cursor", last.stamp);
    } while (ev.length < 30000);
    if ($("dlg").open) {
      $("live").textContent = "详情关闭后请刷新";
      return;
    }
    if (incremental && skipUpdate()) return;
    if (quick)
      ev.push(...cache.filter((e) => localDate(e.ms).slice(0, 10) < day(0)));
    if (ev.length > 30000) {
      ev.length = 30000;
      more = true;
    }
    cache = ev;
    latestDay = day(0);
    materialize(ev, rules);
    render();
    $("live").textContent =
      clock(Date.now()) +
      " 北京时间 · " +
      (more ? "仅显示最新 3 万条事件" : "已更新");
  } catch (err) {
    console.error(err);
    $("live").textContent = "读取失败，请刷新或使用原版";
  } finally {
    busy = false;
  }
}
$("start").value = day(6);
$("end").value = day(0);
for (const el of [$("start"), $("end")]) {
  el.min = day(89);
  el.max = day(0);
}
apply();
reload();
window.addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});

setInterval(() => {
  if (!skipUpdate()) reload(true);
}, 15000);
