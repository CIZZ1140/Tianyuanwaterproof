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
  position: "",
  deals: "",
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
  "平均排名",
  "成交单数",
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
  const title = $("seoForm").elements.after;
  title.value = productTitles()[$("seoForm").elements.path.value] || "";
  title.focus();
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
    <button onclick="choosePage()">从站点目录选择</button><button onclick="$('ledgerFile').click()">导入旧台账</button>
    <input id="ledgerFile" type="file" hidden accept=".json,.html,.htm" onchange="importGrowth(this)">
    ${opsBtn("导出 CSV", "exportSEO()")}
    <a target="_blank" rel="noopener noreferrer" href="https://cizz-hub.pages.dev/products?folder=growth&amp;from=account">CIZZ HUB 私有台账 ↗</a></div>
    <small>可导入桌面 SEO 优化台账 HTML 副本或 CIZZ HUB 的 ledger.json。先在本页预览，确认后才保存。<a href="/visitor-dashboard/workspace/#reports">查看 GA4 与搜索报表</a> · 连接后可按页面与统计期引用 GSC，空值表示未核实。</small>
    <div id="seoArchive"></div><div id="seoTable"></div><div id="organic"></div>`,
    opsBtn("＋ 新增版本", "editSEO()", "primary"),
  );
  paintSEO();
}
function paintSEO() {
  const list = seoView();
  $("organic").innerHTML = organicReport();
  $("seoArchive").innerHTML = releaseArchive();
  $("seoTable").innerHTML =
    `<div class="summaryline"><b>已登记 ${list.length} 个版本</b><span>已填上线日 ${list.filter((x) => x.data.launched).length}</span><span>已确认收录 ${list.filter((x) => x.data.indexed).length}</span></div>` +
    gridRows(
      "页面与路径|版本 / 上线|收录确认|统计周期|展现|点击|点击率|平均排名|有效需求 / 成交|复盘安排",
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
        present(d.position),
        present(d.inquiries) + " / " + present(d.deals),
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
function editSEO(id, template) {
  const existing = seoRows?.find((x) => x.id === id);
  const d = { ...seoDefaults, ...(existing?.data || template) };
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
    ${["impressions", "clicks", "position", "inquiries", "deals"].map((k) => field(k, "number", 'min="0" step="' + (k === "position" ? "any" : "1") + '" placeholder="未核实"')).join("")}</div>
    <div class="row"><button type="button" id="readGsc">核对 GSC 数据</button><small id="gscNote" role="status">填写路径和统计周期，按搜索平台日期核对。</small></div>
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
  $("readGsc").onclick=async()=>{
    const f=form.elements,tip=$("gscNote"),button=$("readGsc");
    const query=()=>new URLSearchParams({path:f.path.value,from:f.from.value,to:f.to.value}).toString();
    const selected=query();
    if(!f.path.value||!f.from.value||!f.to.value||f.from.value>f.to.value||f.to.value>day(0)) {
      tip.textContent="请填写页面和不晚于今天的统计起止日。";return;
    }
    button.disabled=true;
    tip.textContent="正在核对本机面板已同步的数据…";
    try{
      const {page}=await api("/api/visitor-sync/?"+selected);
      if(query()!==selected){tip.textContent="页面或日期已变化，请重新核对。";return;}
      if(!page.metrics){tip.textContent="没有该页同周期数据，请保持空白或核对授权和统计期。";return;}
      const d=page.metrics;
      const summary=`${page.days}/${page.total} 天有数据 · 展现 ${d.impressions} · 点击 ${d.clicks} · 平均排名 ${d.position?.toFixed(2)??"—"}`;
      if(!page.complete){tip.textContent=summary+"。数据不全或有质量提示，未填入。";return;}
      if(!confirm(summary+"\n仅替换来源、展现、点击和平均排名，需另行保存。继续？")){tip.textContent="未替换原有字段。";return;}
      f.impressions.value=String(d.impressions); f.clicks.value=String(d.clicks);
      f.position.value=d.position==null?"":String(+d.position.toFixed(4));
      f.source.value="GSC 网页搜索 · API · 太平洋时间";
      tip.textContent="已填入，核对后请保存。有效需求和成交需另外核实。";
    }catch{tip.textContent="核对失败，请确认统计期不超过 90 天，或稍后重试。";}
    finally{button.disabled=false;}
  };
  form.onsubmit = async (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    if (
      ((data.impressions ||
        data.clicks ||
        data.inquiries ||
        data.position ||
        data.deals ||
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
            position:
              Number.isFinite(r.position) && r.position >= 0
                ? String(r.position)
                : "",
          }
        : {}),
    };
  });
}
// Public English titles from the corresponding source revisions.
// Private Search Console data stays in the original archive.
const titleReleases = [
  {
    path: "/products/metal-roof-steel-structure-waterproof-coating/",
    before: "Metal Roof & Steel Structure Waterproof Coating",
    after: "Acrylic Metal Roof Coating Manufacturer | Tianyuan",
    version: "ef46176",
    launched: "2026-12-21",
  },
  {
    path: "/products/sbs-bitumen-waterproofing-membrane-manufacturer/",
    before: "SBS Bitumen Membrane Manufacturer | -25°C Cold-Climate",
    after: "SBS Waterproofing Membrane Manufacturer | 3mm, 4mm & 5mm",
    version: "0777b9f",
    launched: "2026-12-14",
  },
];
const productTitles = () => JSON.parse($("sub").dataset.titles);
function releaseArchive() {
  const match = seoQuery.trim().toLowerCase();
  const records = titleReleases.flatMap((record, i) => {
    const { path, before, after, version, launched } = record;
    if (!Object.values(record).join(" ").toLowerCase().includes(match))
      return [];
    return [
      [
        esc(launched) + "<small>" + esc(version) + "</small>",
        esc(before),
        esc(after) + "<small>" + esc(path) + "</small>",
        opsBtn("填写复盘", "reviewTitle(" + i + ")"),
      ],
    ];
  });
  if (!records.length) return "";
  return (
    '<details class="release-baseline"' +
    (seoRows.length && !match ? "" : " open") +
    "><summary>已上线的英文标题变更 · " +
    records.length +
    "</summary><small>按发布版本对照标题。填写复盘时自动带入日期，保存后计入下方登记表。</small>" +
    gridRows("上线日|改前|改后|操作", records) +
    "</details>"
  );
}
function reviewTitle(i) {
  const rec = titleReleases[i];
  const previous = seoRows.find(
    ({ data: d }) => d.path === rec.path && d.version === rec.version,
  );
  editSEO(previous?.id, rec);
}
function desktopRecords(text) {
  // Never mount or run the imported HTML; only read the known JSON seed.
  const seed = text.match(
    /<script\b(?=[^>]*\bid\s*=\s*["']?seed["']?(?=\s|>))(?=[^>]*\btype\s*=\s*["']?application\/json["']?(?=\s|>))[^>]*>([\s\S]*?)<\/script\s*>/i,
  );
  if (
    !seed ||
    !/2026\/11\/14\s*[–—-]\s*12\/11/.test(text) ||
    !text.includes("ty-seo-v1:")
  )
    throw Error();
  const [items, edits] = JSON.parse(seed[1]);
  if (
    !Array.isArray(items) ||
    !items.length ||
    items.length > 1000 ||
    !edits ||
    typeof edits !== "object"
  )
    throw Error();
  const num = (x, decimal = false) => {
    if (x == null || x === "") return "";
    const value = String(x).trim();
    if (!(decimal ? /^\d{1,6}(?:\.\d{1,8})?$/ : /^\d{1,12}$/).test(value))
      throw Error();
    return value;
  };
  const date = (x) => {
    if (!x) return "";
    if (!/^\d{4}-\d\d-\d\d$/.test(x) || shiftDay(x, 0) !== x) throw Error();
    return x;
  };
  return items.flatMap(([label, url, im, cl, pos]) => {
    const match =
      /^https:\/\/www\.tyuanwaterproof\.com(\/products\/[a-z0-9-]+\/)$/.exec(
        url,
      );
    if (!match || !label || typeof label !== "string" || label.length > 240)
      throw Error();
    const path = match[1],
      edit = edits[url] || {},
      launched = date(edit.launch),
      indexed = date(edit.indexed);
    if (indexed && (!launched || indexed < launched)) throw Error();
    const change = titleReleases.find(
      (r) => r.path === path && launched === r.launched,
    );
    const note = [edit.note, edit.next]
      .filter(Boolean)
      .join(" · ")
      .replace(/[\x00-\x1f]/g, " ");
    if (note.length > 320) throw new RangeError();
    const current = {
      ...seoDefaults,
      path,
      before: change?.before || "",
      after: change?.after || label,
      launched,
      indexed,
      note,
    };
    const prior = {
      ...current,
      version: "桌面台账 · 参考期 2026-12-11",
      source: "桌面台账 · GSC 英文页",
      from: "2026-11-14",
      to: "2026-12-11",
      impressions: num(im),
      clicks: num(cl),
      position: num(pos, true),
    };
    const next = [edit.im, edit.cl, edit.pos, edit.lead, edit.deal];
    if (!next.some((v) => v != null && v !== "")) return [prior];
    if (!indexed) throw Error();
    const from = shiftDay(indexed, 1),
      to = shiftDay(indexed, 28);
    return [
      prior,
      {
        ...current,
        version: "桌面台账 · 收录后 28 天 · " + to,
        source: "桌面台账 · 人工复盘",
        from,
        to,
        impressions: num(edit.im),
        clicks: num(edit.cl),
        position: num(edit.pos, true),
        inquiries: num(edit.lead),
        deals: num(edit.deal),
      },
    ];
  });
}
async function importGrowth(input) {
  const file = input.files[0];
  if (!file) return;
  input.value = "";
  try {
    if (file.size > 10000000) throw Error();
    const text = (await file.text()).replace(/^\uFEFF/, "").trim();
    const desktop = text.startsWith("<");
    const all = desktop ? desktopRecords(text) : mapLedger(JSON.parse(text));
    if (!all.length || all.length > 5000) throw Error();
    const seen = new Set(
      seoRows.map(({ data: r }) => r.path + "\n" + r.version),
    );
    const entries = all.filter((r) => {
      const key = r.path + "\n" + r.version;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    if (!entries.length) return tell("未发现新版本");
    const invalid = entries.find((r) =>
      [r.launched, r.indexed, r.from, r.to].some((v) => v && v > day(0)),
    );
    if (invalid)
      return tell(
        "存在尚未结束的日期或统计期，未导入。请先核对 " +
          invalid.path.slice(0, 85),
      );
    modal(
      "导入本机台账",
      `<section><form id="importLedger"><h2>新增 ${entries.length} 条，跳过 ${all.length - entries.length} 条</h2>
  <p class="box">${desktop ? "桌面台账仅读取文件中已保存的字段，浏览器缓存里的修改需先下载完整副本。参考期和新版收录后的 28 天分行显示。" : "保留原台账，按页面及版本跳过重复记录。"} 原文件留在本机，下方列出将写入面板的字段。未确认前可下载预览或直接关闭。</p>
  <div class="row area"><label>对照记录 <select id="importSelector">${entries.map((r, i) => '<option value="' + i + '">' + (i + 1) + " · " + esc(r.after) + "</option>").join("")}</select></label></div>
  <div class="opfields" id="importPreview"></div><div class="err" role="alert"></div>
  <div class="row area"><button type="button" id="exportPreview">下载预览 CSV</button><button type="button" id="cancelImport">取消</button><button class="primary right" type="submit">确认导入</button></div>
  </form></section>`,
    );
    const form = $("importLedger"),
      picker = $("importSelector");
    picker.onchange = () => {
      const data = entries[Number(picker.value)];
      $("importPreview").innerHTML = Object.keys(seoDefaults)
        .map(
          (k, i) =>
            "<div><small>" +
            seoFields[i] +
            "</small>" +
            present(data[k]) +
            "</div>",
        )
        .join("");
    };
    picker.onchange();
    $("cancelImport").onclick = () => $("dlg").close();
    $("exportPreview").onclick = () =>
      downloadOps("本地预览", [
        seoFields,
        ...entries.map((r) => Object.keys(seoDefaults).map((k) => r[k])),
      ]);
    form.onsubmit = async (event) => {
      event.preventDefault();
      if (form.dataset.busy) return;
      form.dataset.busy = "1";
      $("cancelImport").disabled = true;
      let count = 0;
      for (let i = 0; i < entries.length; i += 20) {
        const result = await saveOps(form, {
          kind: "import",
          data: entries.slice(i, i + 20),
        });
        if (!result) {
          form.querySelector(".err").textContent +=
            " 已新增 " + count + " 条，可重新导入。";
          delete form.dataset.busy;
          $("cancelImport").disabled = false;
          if (count) await loadSEO();
          return;
        }
        count += result.count;
      }
      if (form.isConnected) $("dlg").close();
      await loadSEO();
      tell("新增 " + count + " 条版本记录");
    };
  } catch (error) {
    tell(
      error instanceof RangeError
        ? "台账中的日期或备注超出范围，请核对日期和 320 字备注上限。"
        : "未能识别文件。请使用原始 ledger.json 或 2026 年 12 月桌面 SEO 台账 HTML 完整副本。",
    );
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
  f.after.value =
    productTitles()[f.path.value] || (label === path ? "" : label);
  f.after.focus();
}
