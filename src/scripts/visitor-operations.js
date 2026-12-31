// Loaded only inside the authenticated dashboard. Server revisions are authoritative.
const opsURL = "/api/visitor-operations/";
const receipts = {
  pending: "待核实",
  received: "已收到",
  missing: "未找到",
  filtered: "已被过滤",
};
const stages = {
  review: "待判断",
  valid: "有效需求",
  quoted: "已报价",
  won: "已成交",
  lost: "已流失",
  invalid: "无效",
};
const signalsText = [
  "报价入口可见",
  "开始填写",
  "包装区可见 ≥ 3 秒",
  "视频播放",
  "3D 互动",
  "提交异常",
  "尝试提交",
];
const targetText = {
  "copy-phone": "复制电话",
  "copy-whatsapp": "复制 WhatsApp 号码",
  "copy-email": "复制邮箱",
  "copy-address": "复制工厂地址",
  quote: "点击报价",
  tds: "申请资料入口",
  sample: "申请样品入口",
  button: "站内按钮",
  external: "外部链接",
  language: "切换语言",
  menu: "菜单",
};
const hasSignal = (e, bit) => !!(e.signals & bit);
const rangeHit = (e, [start, end]) => e.day >= start && e.day <= end;
const shiftDay = (d, n) =>
  new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10);
const stampText = (t) =>
  localDate(Number(new Date(t)))
    .slice(0, 16)
    .replace("T", " ");
const ratio = (a, b) =>
  b ? ((100 * a) / b).toFixed(1).replace(/\.0$/, "") + "%" : "—";
const formField = (n, label, value = "", type = "text", attrs = "") =>
  `<label>${label}<input type="${type}" name="${n}" value="${esc(value ?? "")}" ${attrs}></label>`;
const formSelect = (n, label, items, value) =>
  `<label>${label}<select id="op-${n}" name="${n}">${Object.entries(items)
    .map(
      ([k, v]) =>
        `<option value="${esc(k)}" ${value === k ? "selected" : ""}>${esc(v)}</option>`,
    )
    .join("")}</select></label>`;
const opsBtn = (label, fn, style = "link") =>
  btn(label, fn, style).replace("<button ", '<button type="button" ');
const defaultDeal = {
  receipt: "pending",
  review: "",
  stage: "review",
  parent: "",
  product: "",
  next: "",
  currency: "USD",
  quote: "",
  paid: "",
  reason: "",
  owner: "",
  note: "",
};
const validStages = ["valid", "quoted", "won", "lost"];
let cases = new Map(),
  contacts = new Map(),
  casePage = 0,
  queueMode = "all",
  caseQuery = "",
  caseStage = "",
  caseReceipt = "",
  ready = false,
  clipped = false;
let seoRows = null,
  seoQuery = "",
  seoBusy = false,
  marketBy = 0,
  productBy = 0;
const receipt = (e) =>
  cases.get(e.id)?.data.receipt || (e.confirmed_at ? "received" : "pending");
const waiting = (e) => ["pending", "missing"].includes(receipt(e));
const received = (e) => receipt(e) === "received";
const primary = (e) => cases.get(e.id)?.data.parent || e.id;
const sale = (e) => cases.get(primary(e))?.data;
const qualified = (e) => validStages.includes(sale(e)?.stage);
const dealIDs = (items, stage) =>
  new Set(
    items
      .filter((e) => (stage ? sale(e)?.stage === stage : qualified(e)))
      .map(primary),
  );
const phoneLabel = (e) =>
  e.manual
    ? "补录 · " + eventLabels[e.kind]
    : e.kind === "form"
      ? "表单成功"
      : eventLabels[e.kind] + " 点击";
const contactPage = (e) => (e.manual ? "未关联会话" : products[product(e)]);
const reviewDue = (e) => cases.get(e.id)?.data.review;
const isDue = (d) => !!d && d <= day(0);
const ageHours = (e) => Math.max(0, (Date.now() - e.ms) / 3600000);
const age = (e) =>
  ageHours(e) < 1
    ? Math.floor(ageHours(e) * 60) + " 分钟"
    : ageHours(e) < 24
      ? Math.floor(ageHours(e)) + " 小时"
      : Math.floor(ageHours(e) / 24) + " 天";
let waitLimit = 24;
try {
  const n = Number(localStorage.getItem("ty-wait-hours"));
  if ([1, 4, 12, 24, 48, 72].includes(n)) waitLimit = n;
} catch {}
function indexContacts() {
  contacts = new Map();
  for (const r of rows)
    for (const e of r.contactEvents) contacts.set(e.id, { r, e });
  for (const doc of cases.values())
    if (!contacts.has(doc.id)) {
      const ms = Date.parse(doc.received_at);
      contacts.set(doc.id, {
        r: null,
        e: { ...doc, ms, day: localDate(ms).slice(0, 10) },
      });
    }
}
function taskItems() {
  return [...contacts.values()].filter(
    ({ r, e }) =>
      !r ||
      (!internal(r) && !bot(r)) ||
      (cases.has(e.id) && cases.get(e.id).data.stage !== "invalid"),
  );
}
function needsReview(e) {
  const data = cases.get(e.id)?.data;
  return reviewDue(e)
    ? isDue(reviewDue(e))
    : waiting(e) && data?.stage !== "invalid" && ageHours(e) >= waitLimit;
}
const needFollow = (e) => isDue(cases.get(e.id)?.data.next);
const urgent = (e) => needsReview(e) || needFollow(e);
function taskBanner() {
  const list = taskItems().map((x) => x.e),
    pendingItems = list.filter(
      (e) => waiting(e) && cases.get(e.id)?.data.stage !== "invalid",
    ),
    overdue = list.filter(needsReview),
    follow = list.filter(needFollow),
    forms = overdue.filter((e) => e.kind === "form");
  const oldest = pendingItems.sort((a, b) => a.ms - b.ms)[0];
  return `<div class="duty">
    <div><b>收件与跟进</b><small>当前加载范围及已登记任务 · 独立于筛选</small></div>
    ${opsBtn("待核实 <strong>" + pendingItems.length + "</strong>", "openQueue('waiting')", "task")}
    ${opsBtn("到期复核 <strong>" + overdue.length + "</strong>", "openQueue('review')", overdue.length ? "task hot" : "task")}
    ${opsBtn("到期跟进 <strong>" + follow.length + "</strong>", "openQueue('follow')", "task")}
    <div class="right"><small>${oldest ? "最长等待 " + age(oldest) + " · " : ""}${forms.length ? "请检查邮件和 Formspree 垃圾箱" : "等待 " + waitLimit + " 小时后提醒"}</small>
    ${opsBtn("提醒设置", "reminderSettings()")}</div></div>`;
}
function reminderSettings() {
  modal(
    "提醒规则",
    `<section><p>待核实记录达到以下时间后提醒。指定复核日期时以该日期为准。销售跟进按北京时间自然日提醒。</p><div class="row area">${sel(
      "waitLimit",
      [1, 4, 12, 24, 48, 72].map((v) => v + " 小时"),
      waitLimit + " 小时",
    )}${opsBtn("保存到本机", "setWait()", "primary")}</div><small>打开面板后检查，无站外推送。建议每周复核一次 Formspree 垃圾箱。未找到邮件不能证明投递失败。</small></section>`,
  );
}
function setWait() {
  waitLimit = parseInt($("waitLimit").value);
  try {
    localStorage.setItem("ty-wait-hours", String(waitLimit));
  } catch {}
  $("dlg").close();
  render();
}
function openQueue(mode) {
  queueMode = mode;
  caseQuery = caseStage = caseReceipt = "";
  casePage = 0;
  switchTo(2);
  $("sub").scrollIntoView({ block: "start" });
}
function newCaseRow(e, r) {
  const doc = cases.get(e.id),
    data = doc?.data,
    main = sale(e);
  const waitingText = waiting(e) ? age(e) : "";
  return [
    opsBtn(
      stampText(e.ms),
      r ? "detail(" + r.id + ")" : "editCase('" + e.id + "')",
    ) +
      "<small>" +
      esc(r?.c || e.country || "地区未知") +
      "</small>",
    phoneLabel(e) + "<small>" + contactPage(e) + "</small>",
    badge(
      receipts[receipt(e)],
      received(e) ? "green" : waiting(e) ? "orange" : "gray",
    ) +
      "<small>" +
      waitingText +
      "</small>",
    (data?.parent ? "已合并 · " : "") +
      badge(stages[main?.stage || "review"], qualified(e) ? "blue" : "gray") +
      "<small>" +
      esc(main?.owner || "") +
      "</small>",
    [
      data?.review ? "复核 " + data.review : "",
      data?.next ? "跟进 " + data.next : "",
      !data?.review && needsReview(e) ? "已到复核时间" : "",
    ]
      .filter(Boolean)
      .join("<br>") || "—",
    opsBtn("TY-" + e.id.slice(0, 8) + "…", "copyRef('" + e.id + "')").replace(
      "<button",
      '<button title="复制 TY-' + e.id + '"',
    ),
    opsBtn(doc ? "更新" : "核实", "editCase('" + e.id + "')", "primary"),
  ];
}
async function copyRef(id) {
  try {
    await navigator.clipboard.writeText("TY-" + id);
    tell("已复制完整编号");
  } catch {
    prompt("请复制编号", "TY-" + id);
  }
}
function scopeCases() {
  const q = caseQuery.trim().toLowerCase();
  const list =
    queueMode === "all"
      ? filtered.flatMap((r) =>
          r.contactEvents
            .filter((e) => rangeHit(e, reportRange()))
            .map((e) => ({ r, e })),
        )
      : taskItems();
  return list
    .filter(({ r, e }) => {
      const data = cases.get(e.id)?.data;
      if (
        (queueMode === "review" && !needsReview(e)) ||
        (queueMode === "follow" && !needFollow(e)) ||
        (queueMode === "waiting" &&
          (!waiting(e) || data?.stage === "invalid")) ||
        (queueMode === "saved" && !data) ||
        (queueMode === "manual" && !e.manual)
      )
        return false;
      if (
        (caseStage && caseStage !== (sale(e)?.stage || "review")) ||
        (caseReceipt && caseReceipt !== receipt(e))
      )
        return false;
      return (
        !q ||
        [
          "TY-" + e.id,
          e.path,
          r?.c,
          e.country,
          phoneLabel(e),
          data?.owner,
          data?.note,
          data?.reason,
          data?.parent,
          "TY-" + primary(e),
          sale(e)?.product,
        ]
          .join(" ")
          .toLowerCase()
          .includes(q)
      );
    })
    .sort(
      (a, b) => Number(urgent(b.e)) - Number(urgent(a.e)) || b.e.ms - a.e.ms,
    );
}
function paintCases() {
  const list = scopeCases(),
    n = list.length,
    events = list.map((x) => x.e),
    size = 20;
  casePage = Math.max(0, Math.min(casePage, Math.ceil(n / size) - 1));
  const total = dealIDs(events),
    won = dealIDs(events, "won");
  const totals = new Map();
  for (const key of won) {
    const d = cases.get(key)?.data;
    if (d?.paid)
      totals.set(
        d.currency,
        (totals.get(d.currency) || 0n) +
          BigInt(d.paid.split(".")[0]) * 100n +
          BigInt(((d.paid.split(".")[1] || "") + "00").slice(0, 2)),
      );
  }
  const amounts = [...totals]
    .map(
      ([c, v]) =>
        c +
        " " +
        (v / 100n).toLocaleString("zh-CN") +
        "." +
        String(v % 100n).padStart(2, "0"),
    )
    .join(" · ");
  $("caseList").innerHTML =
    `<div class="summaryline"><b>${n} 条联系</b><span>有效需求 ${total.size}</span><span>已报价阶段 ${dealIDs(events, "quoted").size}</span><span>成交 ${won.size}</span>${amounts ? opsBtn("查看实收", "showPaid()") : ""}<span class="right">${opsBtn("导出当前清单", "exportCases()")}</span></div>` +
    gridRows(
      "时间与地区|入口与页面|收件状态|销售进度|日程|复制编号|操作",
      list
        .slice(casePage * size, (casePage + 1) * size)
        .map(({ e, r }) => newCaseRow(e, r)),
    ) +
    `<footer>${queueMode === "all" ? "按筛选期间的联系记录统计" : "任务视图独立于顶部筛选"} · 同一主单只计一次。<span class="right"></span>${casePage ? opsBtn("上一页", "casePage--;paintCases()") : ""} ${casePage + 1} / ${Math.max(1, Math.ceil(n / size))} ${(casePage + 1) * size < n ? opsBtn("下一页", "casePage++;paintCases()") : ""}</footer>`;
  $("caseList").dataset.total = amounts;
}
function showPaid() {
  modal(
    "实收合计",
    "<section><h2>" +
      esc($("caseList").dataset.total) +
      "</h2><small>按所选联系关联的成交主单去重，分币种汇总已填实收。未填金额不参与，不代表该期间到账。</small></section>",
  );
}
function workflow() {
  const modes = {
    all: "筛选期间",
    waiting: "全部待核实",
    review: "到期复核",
    follow: "到期跟进",
    saved: "已登记",
    manual: "人工补录",
  };
  return panel(
    "询盘管理",
    "按需求去重",
    `<div class="row modebar">${Object.entries(modes)
      .map(([k, v]) =>
        opsBtn(v, "openQueue('" + k + "')", k === queueMode ? "on" : ""),
      )
      .join("")}${opsBtn("＋ 补录联系", "manualEntry()", "link right")}</div>
    <form id="caseSearch" class="finder" onsubmit="event.preventDefault()">${formField("q", "检索", caseQuery, "search", 'placeholder="TY 编号、负责人、产品、备注"')}${formSelect("receipt", "收件状态", { "": "全部状态", ...receipts }, caseReceipt)}${formSelect("stage", "销售进度", { "": "全部进度", ...stages }, caseStage)}</form>
    <div id="caseList"></div><small>先到实际邮箱、Formspree 或 WhatsApp 核对。旧表单可能没有外部编号，WhatsApp 编号仅限站内。已过滤表示在垃圾箱核实过，单独统计。</small>`,
    opsBtn(
      "核对 Formspree",
      "window.open('https://formspree.io/forms/mzdqdpwd/submissions','_blank','noopener,noreferrer')",
    ),
  );
}
function bindWorkflow() {
  $("caseSearch").oninput = () => {
    const f = new FormData($("caseSearch"));
    caseQuery = f.get("q");
    caseStage = f.get("stage");
    caseReceipt = f.get("receipt");
    casePage = 0;
    paintCases();
  };
  paintCases();
}
const productPath = (p) =>
  p.replace(/^\/(es|fr|pt-br|ar|vi|th)\//, "/").replace(/\/?$/, "/");
const isProduct = (p) => /^\/products\/[^/]+\/$/.test(productPath(p));
function productOptions() {
  return Object.fromEntries(
    [...document.querySelectorAll("#campaign-form [name=destination] option")]
      .filter((o) => isProduct(o.value))
      .map((o) => [o.value, chinese[o.value.split("/")[2]] || o.text]),
  );
}
function editCase(id) {
  const item = contacts.get(id);
  if (!item) return tell("请刷新后重新打开");
  const { r, e } = item,
    doc = cases.get(id),
    d = { ...defaultDeal, receipt: receipt(e), ...doc?.data };
  const options = productOptions();
  const peers = [...cases.values()].filter(
    (c) => !c.data.parent && c.id !== id,
  );
  const peersLabel = Object.fromEntries(
    peers.map((c) => [
      c.id,
      "TY-" +
        c.id.slice(0, 8) +
        " · " +
        stampText(c.received_at) +
        " · " +
        (c.data.owner || eventLabels[c.kind]),
    ]),
  );
  const children = [...cases.values()].filter((c) => c.data.parent === id);
  const canMerge = !doc?.assigned_to && !children.length && peers.length;
  const prior = r?.views
    .filter(
      (v) => v.ms <= e.ms && isProduct(v.path) && !v.title?.startsWith("404 |"),
    )
    .at(-1);
  const candidate = prior ? productPath(prior.path) : "";
  const money =
    'inputmode="decimal" placeholder="留空表示未知" maxlength="15" pattern="[0-9]{1,12}([.][0-9]{1,2})?"';
  modal(
    "核实与跟进 · " + phoneLabel(e),
    `<section class="edit">
    <div class="flex"><b>${stampText(e.ms)} · ${esc(r?.c || e.country || "地区未知")} · ${contactPage(e)}</b>${r ? opsBtn("访问轨迹", "detail(" + r.id + ")") : ""}${opsBtn("复制 TY-" + id, "copyRef('" + id + "')", "link right")}</div>
    <p class="box">${e.manual ? "人工补录仅用于核对、跟进和去重，不增加访客、点击或表单成功数据。" : e.kind === "form" ? "提交成功仅表示接口接收。请在邮件或 Formspree 查找相同编号，旧记录可按时间核查。" : e.kind === "whatsapp" ? "网站无法读取聊天。请先按时间、产品和地区匹配 WhatsApp，确认后再标记。" : "新邮件主题不含追踪编号。请按时间和询价内容核实来信，旧邮件仍可按编号核对。点击邮件链接不代表已发送。"}</p>
    <form id="editCase">
      <h2>收件核查</h2><div class="opfields">
      ${formSelect("receipt", "收件状态", receipts, d.receipt)}
      ${formField("review", "下次复核", d.review, "date")}
      ${formField("owner", doc?.assigned_to ? "已分配的销售账号" : "负责人代号 · 不授予访问权", d.owner, "text", doc?.assigned_to ? "readonly" : 'maxlength="32" placeholder="如 TY01"')}
      </div>
      ${!d.parent?`<p class="box"><a href="/visitor-dashboard/workspace/?ref=${id}#queue" target="_blank" rel="noopener">${doc?.assigned_to?"转交或收回":"分配给销售"} ↗</a> · ${doc?.assigned_to?"合并到其他主单前，请先收回分配。":"保存当前修改后，再进入团队工作台分配。"}</p>`:""}
      <h2>销售跟进</h2>
      ${canMerge ? formSelect("parent", "同一买家、同一需求可并入已登记的主单", { "": "独立需求", ...peersLabel }, d.parent) : '<input type="hidden" name="parent" value="">' + (doc?.assigned_to?"":'<small>先保存主单，再从其他联系记录合并。</small>')}
      ${children.map((c) => opsBtn("关联 TY-" + c.id.slice(0, 8), "editCase('" + c.id + "')")).join("")}
      <div id="linked"></div>
      <div id="dealEditor">
      <div class="opfields">
      ${formSelect("stage", "销售进度", stages, d.stage)}
      ${formField("next", "下次跟进", d.next, "date")}
      ${formField("reason", "无效或流失原因", d.reason, "text", 'maxlength="100" placeholder="如推销、测试、预算不符"')}
      </div>
      ${formSelect("product", "需求产品 · 人工核实后选择", { "": "来源不明 / 未核实", ...options }, d.product)}
      ${options[candidate] ? opsBtn("采用最近浏览产品 · " + esc(options[candidate]), "$('editCase').elements.product.value='" + candidate + "'") : ""}
      <div class="opfields">
      ${formSelect("currency", "币种", Object.fromEntries("USD EUR CNY GBP AUD CAD AED INR VND THB BRL SAR MXN".split(" ").map((v) => [v, v])), d.currency)}
      ${formField("quote", "报价金额", d.quote, "text", money)}
      ${formField("paid", "累计实收", d.paid, "text", money)}</div></div>
      ${formField("note", "跟进摘要 · 不要填写个人联系方式或消息原文", d.note, "text", 'maxlength="240"')}
      <div role="alert" class="err"></div>
      <div class="row">${doc ? opsBtn("修改记录 · " + doc.revision + " 版", "revisionLog('" + id + "')") : ""}<button class="primary right">保存记录</button></div>
      <div id="audit"></div>
    </form></section>`,
  );
  const form = $("editCase"),
    f = form.elements;
  function adapt() {
    $("dealEditor").hidden = !!f.parent.value;
    const linked = cases.get(f.parent.value);
    $("linked").innerHTML = linked
      ? "销售阶段和金额跟随主单。" +
        opsBtn("打开主单", "editCase('" + linked.id + "')")
      : "";
    f.review.disabled = f.receipt.value === "received";
    f.review.required = f.receipt.value === "missing";
    f.reason.required =
      !f.parent.value && ["invalid", "lost"].includes(f.stage.value);
    f.quote.disabled =
      !!f.parent.value || !["quoted", "won", "lost"].includes(f.stage.value);
    f.paid.disabled = !!f.parent.value || f.stage.value !== "won";
  }
  form.onchange = adapt;
  adapt();
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    const data = { ...defaultDeal, ...Object.fromEntries(new FormData(form)) };
    if (data.parent)
      Object.assign(data, {
        stage: "review",
        product: "",
        quote: "",
        paid: "",
        reason: "",
        next: "",
      });
    const err = form.querySelector(".err");
    if (
      validStages.includes(data.stage) &&
      !["received", "filtered"].includes(data.receipt)
    ) {
      err.textContent = "请先核实原始需求，选择已收到或已被过滤。";
      return;
    }
    if (
      ((data.parent && data.parent !== d.parent) ||
        (d.paid && !data.paid) ||
        (d.quote && !data.quote)) &&
      !confirm(
        "合并或更改阶段会清空本条不适用的销售字段，之前的值保留在修改记录中。继续？",
      )
    )
      return;
    const saved = await saveOps(form, {
      kind: "case",
      id,
      revision: doc?.revision || 0,
      data,
    });
    if (!saved) return;
    cases.set(id, saved);
    e.confirmed_at = saved.confirmed_at;
    if (r) refreshContact(r);
    $("dlg").close();
    render();
    tell("已保存 · 第 " + saved.revision + " 版");
  };
}
function refreshContact(r) {
  r.contactEvent = r.contactEvents.find(waiting) || r.contactEvents.at(-1);
  r.contact = eventLabels[r.contactEvent?.kind] || "";
  r.ref = r.contactEvent ? "TY-" + r.contactEvent.id : "";
}
async function saveOps(form, payload) {
  const err = form.querySelector(".err"),
    submit = form.querySelector("button.primary");
  if (submit.disabled) return;
  submit.disabled = true;
  err.textContent = "保存中…";
  try {
    const res = await fetch(opsURL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.status === 401) {
      location.replace("/visitor-dashboard/login/");
      return;
    }
    if (!res.ok) {
      err.textContent =
        res.status === 409
          ? "记录已变化或主单不可用。请刷新后核对，未覆盖原记录。"
          : res.status === 400
            ? "请检查填写的状态、日期和金额。"
            : "未能保存，请稍后重试。";
      return;
    }
    err.textContent = "";
    return await res.json();
  } catch {
    err.textContent = "连接中断，请刷新确认保存结果。";
  } finally {
    submit.disabled = false;
  }
}
async function revisionLog(id) {
  const el = $("audit");
  try {
    const log = await api(opsURL + "?history=" + id);
    el.innerHTML =
      "<small>最近 50 次保存 · 北京时间</small>" +
      log
        .map(
          ({ revision, data: d, saved_at,actor,action }) =>
            `<div class="history"><b>v${revision} · ${stampText(saved_at)} · ${esc(({legacy:"历史记录",dashboard:"管理员",gmail:"邮箱核对"})[actor]||actor||"历史记录")} · ${({assign:"分配",unassign:"收回",verify:"自动核对"})[action]||"保存"}</b><small>${esc((d.path ? [d.path, d.version, d.before, d.after, d.launched, d.indexed, d.from, d.to, d.source, d.impressions && "展现 " + d.impressions, d.clicks && "点击 " + d.clicks, d.inquiries && "询盘 " + d.inquiries, d.position && "平均排名 " + d.position, d.deals && "成交 " + d.deals, d.note] : [receipts[d.receipt], stages[d.stage], d.owner, d.review && "复核 " + d.review, d.next && "跟进 " + d.next, d.parent, d.product, d.reason, d.quote && "报价 " + d.currency + " " + d.quote, d.paid && "实收 " + d.currency + " " + d.paid, d.note]).filter(Boolean).join(" · "))}</small></div>`,
        )
        .join("");
  } catch {
    el.textContent = "修改记录读取失败";
  }
}
function downloadOps(name, body) {
  const csv = body
    .map((line) =>
      line
        .map((c) => {
          const x = String(c ?? "");
          return (
            '"' +
            (/^[=+@\-\s]/.test(x) ? "'" : "") +
            x.replaceAll('"', '""') +
            '"'
          );
        })
        .join(","),
    )
    .join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }),
  );
  a.download = name + "-" + day(0) + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
function exportCases() {
  downloadOps("联系与跟进", [
    [
      "联系时间",
      "编号",
      "主单",
      "渠道",
      "地区",
      "页面",
      "收件",
      "阶段",
      "负责人",
      "复核日",
      "跟进日",
      "需求产品",
    ],
    ...scopeCases().map(({ r, e }) => {
      const d = cases.get(e.id)?.data,
        main = sale(e);
      return [
        stampText(e.ms),
        "TY-" + e.id,
        "TY-" + primary(e),
        phoneLabel(e),
        r?.c || e.country,
        e.path,
        receipts[receipt(e)],
        stages[main?.stage || "review"],
        d?.owner,
        d?.review,
        d?.next,
        main?.product,
      ];
    }),
  ]);
}
async function lookupReference() {
  const id = $("f10").value.trim().replace(/^TY-/i, "").toLowerCase();
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(
      id,
    )
  )
    return tell("跨日期查询需要完整 TY 编号");
  try {
    const result = await api(opsURL + "?ref=" + id);
    if (!result.day) return tell("未找到对应联系记录");
    labels.forEach((_, i) => clearF(i));
    $("f0").selectedIndex = 5;
    $("start").value = $("end").value = result.day;
    $("f10").value = "TY-" + id;
    switchTo(2);
    apply();
  } catch {
    tell("查询失败，请刷新重试");
  }
}
function manualEntry() {
  modal(
    "补录未采集的联系",
    `<section class="edit"><p>适用于实际邮件、WhatsApp 或 Formspree 有记录，面板却没有对应事件的情况。请先按编号和时间排重。补录不会创建访客或计入网站转化。</p>
  <form id="manualEntry"><div class="opfields">
  ${formSelect("channel", "实际渠道", eventLabels, "form")}
  ${formField("at", "收到时间 · 北京时间", localDate(Date.now()).slice(0, 16), "datetime-local", 'required max="' + localDate(Date.now()).slice(0, 16) + '"')}
  <button class="primary">创建待核实记录</button></div><div class="err" role="alert"></div>
  </form></section>`,
  );
  const form = $("manualEntry"),
    id = crypto.randomUUID();
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    const result = await saveOps(form, {
      kind: "manual",
      id,
      revision: 0,
      data: Object.fromEntries(new FormData(form)),
    });
    if (result) {
      cases.set(id, result);
      indexContacts();
      openQueue("manual");
      editCase(id);
    }
  };
}
function recentWeek() {
  labels.forEach((_, i) => clearF(i));
  $("f0").selectedIndex = 2;
  hideIn = hideBot = false;
  apply();
  switchTo(0);
  scrollTo(0, 0);
}
function instructions() {
  modal(
    "使用说明 · 访客分析 V4",
    `<section class="edit">
  <h2>团队与数据源</h2><p>在团队工作台创建销售账号，分配主单。文本代号不会授予访问权。授权 Google 后可对照 GA4 会话与 GSC 网页搜索表现。GA4 历史快照单独保留。</p>
  <h2>每天先核实收件</h2><p>授权 Gmail 后，仅自动核对近期、待核实且具有相同 TY 编号的可信来信。未匹配时，请在「到期复核」核对邮件、WhatsApp 和 Formspree 垃圾箱。表单成功只表示接口接收。找到原信后选择「已收到」或「已被过滤」。未找到时指定复核日。默认等待 24 小时，可在提醒设置中调整。</p>
  <h2>把同一需求合为一单</h2><p>核对买家和需求后，先保存主单。再打开其他渠道的联系记录，选中主单并保存。各次收件独立保留，报价、实收和销售进度以主单为准。需要拆分时选回独立需求。实收按币种分开显示，修改记录可查最近 50 版。</p>
  <h2>找到历史记录</h2><p>在更多筛选中粘贴完整 TY 编号，点「跨日期查编号」。旧表单可能没有外部编号。WhatsApp 不会把内部编号写入客户消息，可在询盘管理底部按时间匹配。无法关联的站外联系可单独补录。</p>
  <h2>识别值得回看的访问</h2><p>在访客概览选择近 7 天，按意向分排序，再检查回访和产品路径。分数只作核查参考。市场渠道按入口统计，行为诊断只用有信号的记录。默认显示内部访问、测试访问和爬虫，可按需勾选对应选项将其排除。地区基于网络估算，一个地址可能对应多人。</p>
  <h2>复盘页面</h2><p>SEO 台账可按语言选页面。通过「导入旧台账」预览桌面 HTML 副本或 CIZZ HUB 的 JSON，核对后再确认。历史趋势可切换指标，滑动图表选日期，回看当天会话或导出每日数据。保存上线日期后按 7、28、90 天安排复盘，收录确认后另看完整 28 天。历史趋势中的 GA4 仅为固定快照。</p>
  <div class="box">默认加载近 90 天，最多 30,000 条事件。当前最早可查日期 ${firstDay || "尚无记录"}。访客概览空闲时每 15 秒更新今天，其他页签请点刷新。提醒只在面板内显示，关闭后不推送。请勿在备注中输入客户原文或联系方式。</div>
  <a href="/visitor-dashboard/?classic=1" target="_blank" rel="noopener">打开经典版</a>
  </section>`,
  );
}
