const seoDefaults = {
  path: "",
  before: "",
  after: "",
  version: "",
  launched: "",
  indexed: "",
  source: "",
  from: "",
  to: "",
  impressions: "",
  clicks: "",
  inquiries: "",
  note: "",
};
const seoFields = [
  "路径",
  "改前标题",
  "改后标题 / 页面名",
  "版本",
  "上线日",
  "收录确认日",
  "数据来源",
  "统计开始",
  "统计结束",
  "展现",
  "点击",
  "有效需求",
  "备注",
];
const present = (v) => (v === "" || v == null ? "—" : esc(v));
const seoView = () =>
  (seoRows || []).filter(({ data: d }) =>
    Object.values(d).join(" ").toLowerCase().includes(seoQuery.toLowerCase()),
  );
const reviewPlan = (d) =>
  d.launched ? [7, 28, 90].map((n) => shiftDay(d.launched, n)) : [];
async function loadSEO() {
  if (seoBusy) return;
  seoBusy = true;
  try {
    seoRows = await api(opsURL + "?seo=1");
  } catch {
    seoRows = null;
  } finally {
    seoBusy = false;
    if (moduleNo === 6) renderSEO();
  }
}
const siteDirectory = () => JSON.parse($("sub").dataset.catalog);
function choosePage() {
  modal(
    "选择站内页面",
    '<section class="edit"><div class="opfields">' +
      formSelect(
        "sitePage",
        "英文站路径",
        Object.fromEntries(siteDirectory().map((path) => [path, path])),
        "/",
      ) +
      formSelect(
        "siteLang",
        "语言",
        Object.fromEntries(codes.map((code, i) => [code, langs[i]])),
        "en",
      ) +
      opsBtn("开始记录", "usePage()", "primary") +
      "</div><small>使用当前站点目录创建记录。页面标题、发布日期和收录情况按实际版本填写。</small></section>",
  );
}
function usePage() {
  const path = $("op-sitePage").value,
    lang = $("op-siteLang").value;
  editSEO();
  $("seoForm").elements.path.value = (lang === "en" ? "" : "/" + lang) + path;
  $("seoForm").elements.after.focus();
}
function renderSEO() {
  if (!seoRows) {
    $("sub").innerHTML = panel(
      "SEO 台账",
      "私有",
      seoBusy ? "读取中…" : "读取失败，请刷新重试。",
    );
    return;
  }
  $("sub").innerHTML = panel(
    "页面与版本",
    "独立记录",
    `<div class="row area">
    <input type="search" id="seoSearch" placeholder="搜索页面、版本或备注" value="${esc(seoQuery)}" oninput="seoQuery=this.value;paintSEO()">
    <button onclick="choosePage()">从站点目录选择</button><button onclick="$('ledgerFile').click()">导入台账 JSON</button>
    <input id="ledgerFile" type="file" hidden accept=".json" onchange="importGrowth(this)">
    ${opsBtn("导出 CSV", "exportSEO()")}
    <a target="_blank" rel="noopener noreferrer" href="https://cizz-hub.pages.dev/products?folder=growth&amp;from=account">CIZZ HUB 私有台账 ↗</a></div>
    <small>手动维护或导入本机 ledger.json，保留原台账。未自动同步 GSC / GA4。展现、点击与有效需求使用各行的统计周期，空值表示未核实。</small>
    <div id="seoTable"></div><div id="organic"></div>`,
    opsBtn("＋ 新增版本", "editSEO()", "primary"),
  );
  paintSEO();
}
function paintSEO() {
  const list = seoView();
  $("organic").innerHTML = organicReport();
  $("seoTable").innerHTML =
    `<div class="summaryline"><b>${list.length} 个版本</b><span>已填上线日 ${list.filter((x) => x.data.launched).length}</span><span>已确认收录 ${list.filter((x) => x.data.indexed).length}</span></div>` +
    gridRows(
      "页面与路径|版本 / 上线|收录确认|统计周期|展现|点击|点击率|有效需求|复盘安排",
      list.map(({ id, data: d }) => [
        opsBtn(esc(d.after), "editSEO('" + id + "')") +
          "<small>" +
          esc(d.path) +
          "</small>",
        present(d.version) + "<small>" + present(d.launched) + "</small>",
        present(d.indexed),
        d.from ? d.from + "<small>至 " + d.to + "</small>" : "—",
        present(d.impressions),
        present(d.clicks),
        d.clicks !== "" && Number(d.impressions)
          ? ratio(Number(d.clicks), Number(d.impressions))
          : "—",
        present(d.inquiries),
        d.launched
          ? reviewPlan(d)
              .map(
                (t, i) =>
                  "<small>" + [7, 28, 90][i] + " 天 · " + t + "</small>",
              )
              .join("")
          : "—",
      ]),
    ) +
    "<footer>按上线日安排 7、28、90 天复盘。点开页面记录查看收录确认后的完整 28 天区间。搜索词不用于识别个人访客。</footer>";
}
function editSEO(id) {
  const existing = seoRows.find((x) => x.id === id);
  const d = existing?.data || seoDefaults;
  const field = (key, type = "text", attr = "") =>
    formField(
      key,
      seoFields[Object.keys(seoDefaults).indexOf(key)],
      d[key],
      type,
      attr,
    );
  modal(
    id ? "页面复盘" : "新增页面版本",
    `<section class="edit"><form id="seoForm">
    ${field("path", "text", 'required maxlength="300" placeholder="/products/…"')}
    <div class="opfields">${field("version", "text", 'maxlength="80"') + field("launched", "date", 'max="' + day(0) + '"') + field("indexed", "date", 'max="' + day(0) + '"')}</div>
    ${field("before", "text", 'maxlength="240"') + field("after", "text", 'required maxlength="240"')}
    <p class="box" id="plan"></p>
    <div class="opfields">${field("source", "text", 'maxlength="120" placeholder="如 GSC 网页搜索"') + field("from", "date") + field("to", "date")}
    ${["impressions", "clicks", "inquiries"].map((k) => field(k, "number", 'min="0" step="1" placeholder="未核实"')).join("")}</div>
    ${field("note", "text", 'maxlength="320"')}<div role="alert" class="err"></div>
    <div class="row">${existing ? opsBtn("修改记录", "revisionLog('" + id + "')") : ""}<button class="primary right">保存版本</button></div><div id="audit"></div></form></section>`,
  );
  const form = $("seoForm");
  const plan = () => {
    const a = Object.fromEntries(new FormData(form));
    $("plan").textContent =
      (a.launched ? "复盘日 " + reviewPlan(a).join("、") : "未上线，暂不排期") +
      (a.indexed
        ? " · 收录确认后完整 28 天 " +
          shiftDay(a.indexed, 1) +
          " 至 " +
          shiftDay(a.indexed, 28)
        : " · 收录确认日待核实");
  };
  plan();
  form.onchange = plan;
  form.onsubmit = async (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    if (
      ((data.impressions ||
        data.clicks ||
        data.inquiries ||
        data.from ||
        data.to) &&
        (!data.source ||
          !data.from ||
          !data.to ||
          data.from > data.to ||
          data.to > day(0))) ||
      (data.indexed && (!data.launched || data.indexed < data.launched))
    ) {
      form.querySelector(".err").textContent =
        "请核对上线、收录及统计日期。录入指标时请填写来源和完整统计周期。";
      return;
    }
    const result = await saveOps(form, {
      kind: "seo",
      id: id || crypto.randomUUID(),
      revision: existing?.revision || 0,
      data,
    });
    if (result) {
      $("dlg").close();
      await loadSEO();
      tell("已保存页面记录");
    }
  };
}
function exportSEO() {
  downloadOps("SEO复盘", [
    seoFields,
    ...seoView().map(({ data }) =>
      Object.keys(seoDefaults).map((key) => data[key]),
    ),
  ]);
}
function mapLedger(json) {
  if (!Array.isArray(json.records)) throw Error();
  return json.records.map((r) => {
    if (!r.url?.startsWith("/") || !r.name) throw Error();
    const checked = r.inspections?.find(
      (x) =>
        x.after?.indexed === true &&
        x.after?.crawlAfterEdit === true &&
        r.updated &&
        x.date >= r.updated,
    );
    const [from, to] = r.metricPeriod || [];
    const value = (v) => (Number.isSafeInteger(v) && v >= 0 ? String(v) : "");
    return {
      ...seoDefaults,
      path: r.url,
      after: r.name,
      version:
        "台账 · " + (r.updated || "日期待核实") + " · " + (to || "无周期"),
      launched: r.updated || "",
      indexed: checked?.date || "",
      note: (r.next || "").replace(/[\r\n]/g, " ").slice(0, 320),
      ...(from && to
        ? {
            from,
            to,
            source: "CIZZ HUB · GSC 网页搜索",
            impressions: value(r.impressions),
            clicks: value(r.clicks),
            inquiries: value(r.inquiries),
          }
        : {}),
    };
  });
}
async function importGrowth(input) {
  const file = input.files[0];
  if (!file) return;
  input.value = "";
  try {
    if (file.size > 10000000) throw Error();
    const all = mapLedger(JSON.parse(await file.text()));
    const entries = all.filter(
      (d) =>
        !seoRows.some(
          (x) => x.data.path === d.path && x.data.version === d.version,
        ),
    );
    if (!entries.length) return tell("未发现新版本");
    modal(
      "导入本机台账",
      `<section><form id="importLedger"><h2>新增 ${entries.length} 条，跳过 ${all.length - entries.length} 条</h2><p class="box">只追加路径、页面名、更新日、已核对的收录日期、网页搜索指标及待办。未提供的历史标题与指标留空，不会覆盖已录版本。</p>
      <div class="err" role="alert"></div><button class="primary">确认导入</button></form></section>`,
    );
    const form = $("importLedger");
    form.onsubmit = async (e) => {
      e.preventDefault();
      let count = 0;
      for (let i = 0; i < entries.length; i += 20) {
        const result = await saveOps(form, {
          kind: "import",
          data: entries.slice(i, i + 20),
        });
        if (!result) {
          form.querySelector(".err").textContent +=
            " 已新增 " + count + " 条，可重新导入。";
          return;
        }
        count += result.count;
      }
      $("dlg").close();
      await loadSEO();
      tell("新增 " + count + " 条版本记录");
    };
  } catch {
    tell("请选用原始 ledger.json，检查格式和大小");
  }
}
let organicList = [],
  organicExport = [],
  organicLang = 0;
function organicReport() {
  const directory = siteDirectory();
  const langCode = codes[organicLang - 1];
  const map = new Map(directory.map((path) => [path, []]));
  for (const r of rows) {
    if (
      bot(r) ||
      internal(r) ||
      !r.views.length ||
      !["自然搜索", "AI 引荐"].includes(channel(r))
    )
      continue;
    if (langCode && r.lang !== langs[organicLang - 1]) continue;
    if (r.views[0].title?.startsWith("404 |")) continue;
    map.get(productPath(r.views[0].path))?.push(r);
  }
  const links = productOptions();
  organicList = [...map]
    .map(([path, rs]) => ({ path, rs, label: links[path] || path }))
    .filter((x) =>
      (x.label + " " + x.path).toLowerCase().includes(seoQuery.toLowerCase()),
    )
    .sort((a, b) => b.rs.length - a.rs.length);
  const heads =
    "着陆页|搜索会话|AI 引荐会话|联系动作会话|已收件会话|有效需求|操作";
  organicExport = [heads.split("|").slice(0, -1)];
  const lines = organicList.map(({ path, rs, label }, i) => {
    const agent = rs.filter((r) => channel(r) === "AI 引荐").length;
    const m = metricsOf(rs);
    const cells = [path, rs.length - agent, agent, m.acts, m.ok, m.valid];
    organicExport.push([...cells]);
    cells[0] = rs.length
      ? opsBtn(esc(label), "organicDetails(" + i + ")")
      : esc(label);
    cells.push(opsBtn("记版本", "organicEdit(" + i + ")"));
    return cells;
  });
  return (
    `<div class="paneltitle"><h2>自然搜索与 AI 着陆页</h2><small>${directory.length} 页 · 七语</small><span class="right"></span>
    ${sel("organicLang", ["语言合并", ...langs], ["语言合并", ...langs][organicLang], "organicLang=this.selectedIndex;paintSEO()")}${opsBtn("导出来源", "downloadOps('搜索着陆页',organicExport)")}</div>
    <small>${loadedFrom} 至 ${loadedTo} · 按实际载入的入口会话统计，排除内部和爬虫。来源由渠道参数或引荐域识别，AI 引荐不代表引用次数，未记录到引荐不代表没有曝光。${clipped ? "数据已截断。" : ""}</small>` +
    gridRows(heads, lines)
  );
}
function organicDetails(i) {
  const { label, rs } = organicList[i];
  modal(esc(label), "<section>" + historyList(rs) + "</section>");
}
function organicEdit(i) {
  const { path, label } = organicList[i];
  editSEO();
  const f = $("seoForm").elements;
  f.path.value = (organicLang > 1 ? "/" + codes[organicLang - 1] : "") + path;
  if (label !== path) f.after.value = label;
  f.after.focus();
}
