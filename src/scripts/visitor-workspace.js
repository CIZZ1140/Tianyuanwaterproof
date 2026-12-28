import {
  el,
  esc,
  entries,
  dateText,
  today,
  notice,
  toast,
  dialog,
  closeDialog,
  request,
  guarded,
  submit,
  csv,
} from "./visitor-workspace-ui";
import { validCase } from "../lib/visitor-operations.mjs";
import { watchSync } from "./visitor-auto.mjs";
import { announceChange, guardOtherTabs } from "./visitor-auth-events";
guardOtherTabs();

const admin = document.body.dataset.role === "admin";
const mustChange = document.body.dataset.reset === "true";
const stages = {
  review: "待判断",
  valid: "有效需求",
  quoted: "已报价",
  won: "已成交",
  lost: "已流失",
  invalid: "无效",
};
const receipts = { pending: "待核实", received: "已收到", missing: "未找到", filtered: "已被过滤" };
const channels = { form: "表单", whatsapp: "WhatsApp", email: "电子邮件" };
const checks = {
  received: "邮箱已匹配",
  filtered: "在垃圾箱匹配",
  ambiguous: "多封匹配，请复核",
  unmatched: "邮箱未匹配",
};
const reference = new URLSearchParams(location.search).get("ref") || "";
const selected = new Set();
let records = [],
  staff = [],
  log = [],
  page = 0,
  filtered = [],
  operation = 0,
  lastFresh = 0;
const filters = {
  query: /^[\da-f-]{36}$/i.test(reference) ? reference : "",
  mode: "all",
  agent: "all",
  stage: "",
  status: "",
  kind: "",
  order: "urgent",
  include: false,
};
let expanded = false;
const tab = () =>
  admin && ["staff", "reports", "sync"].includes(location.hash.slice(1))
    ? location.hash.slice(1)
    : "queue";
const status = (r) => r.data?.receipt || (r.confirmed_at ? "received" : "pending");
const stage = (r) => r.data?.stage || "review";
const assigned = (r) => staff.find((x) => x.id === r.assigned_to);
const active = (r) => !["won", "invalid", "lost"].includes(stage(r));
const pending = (r) => ["pending", "missing"].includes(status(r)) && stage(r) !== "invalid";
const overdue = (r) =>
  pending(r) &&
  (r.data?.review ? r.data.review <= today() : Date.now() - Date.parse(r.received_at) > 86400000);
const follow = (r) => !!r.data?.next && r.data.next <= today();
const urgent = (r) => overdue(r) || follow(r);
const unowned = (r) => !r.assigned_to && active(r);
const stopped = (r) => !!r.assigned_to && !assigned(r)?.enabled && active(r);
const known = (r) => r.data?.owner || "";
const waitScore = (r) =>
  urgent(r)
    ? 0
    : active(r) && r.data?.next === today()
      ? 1
      : active(r) && pending(r)
        ? 2
        : active(r)
          ? 3
          : 4;
const dateHint = (r) =>
  follow(r)
    ? "跟进 " + r.data.next
    : overdue(r)
      ? "到期复核"
      : r.data?.next
        ? "跟进 " + r.data.next
        : pending(r) && r.data?.review
          ? "复核 " + r.data.review
          : pending(r)
            ? "等待核实"
            : active(r)
              ? "未定跟进日"
              : "已结束";
const repName = (s) => s.name + " · " + s.username;
const fromID = (id) => records.find((r) => r.id === id);
const userForm =
  () => `<label>当前密码<input type="password" name="current" required autocomplete="current-password" maxlength="128"></label>
  <label>新密码<input type="password" name="password" minlength="14" maxlength="128" required autocomplete="new-password"></label>
  <label>再输入一次新密码<input type="password" name="again" minlength="14" maxlength="128" required autocomplete="new-password"></label>
  <p>至少 14 位，包含 5 种不同字符。修改后所有设备都要重新登录。</p>${submit("保存新密码并重新登录")}`;
function editPassword(reset) {
  const html = `<form id="pwForm" method="post" class="form">${userForm()}</form>`;
  if (reset)
    el("view").innerHTML =
      `<section class="card reset"><h2>首次登录或密码已重置</h2><p>请在 15 分钟内设置个人密码。修改前不会显示询盘。</p>${html}</section>`;
  else dialog("修改我的密码", html);
  guarded(el("pwForm"), async ({ current, password, again }) => {
    if (password !== again || current === password)
      throw Error("请确认两次新密码一致，并且与当前密码不同。");
    await request("team/", { action: "password", current, password });
    announceChange();
    location.replace("/visitor-dashboard/login/");
  });
}
async function refresh() {
  const current = ++operation;
  const view = tab();
  notice();
  el("refresh").disabled = true;
  const headings = {
    queue: admin
      ? ["团队工作台", "按主单分配，收件与销售进度分别核实。"]
      : ["我的跟进", "只显示分配给你的主单，日期按北京时间。"],
    staff: ["销售账号", "查看工作量、管理登录和交接未结询盘。"],
    reports: ["GA4 与搜索", "按来源查看流量和搜索表现，分别保留各自统计时区。"],
    sync: ["数据连接", "授权、检查同步状态，查看最近一次核对结果。"],
  };
  el("title").textContent = headings[view][0];
  el("intro").textContent = headings[view][1];
  document
    .querySelectorAll("[data-tab]")
    .forEach((a) =>
      a.dataset.tab === view
        ? a.setAttribute("aria-current", "page")
        : a.removeAttribute("aria-current"),
    );
  el("view").innerHTML = '<div class="empty">正在读取…</div>';
  try {
    if (view === "sync" || view === "reports") {
      const module = await import("./visitor-workspace-reports");
      if (current !== operation) return;
      if (view === "sync") await module.connections(() => current === operation, refresh);
      else await module.reports(() => current === operation);
    } else {
      const result = await request("team/");
      if (current !== operation) return;
      if (result.me.mustChange !== mustChange || (result.me.role === "admin") !== admin) {
        location.reload();
        return;
      }
      records = result.cases;
      staff = result.staff || [];
      log = result.log || [];
      selected.clear();
      if (view === "staff") staffView();
      else queue();
    }
    if (current !== operation) return;
    lastFresh = Date.now();
    el("stamp").textContent = "读取于 " + dateText(lastFresh) + " 北京时间";
  } catch (err) {
    if (current !== operation) return;
    el("view").innerHTML = '<div class="empty">暂时无法读取，请用右上方刷新重试。</div>';
    notice(err.message, "warn");
  } finally {
    if (current === operation) el("refresh").disabled = false;
  }
}
function queue() {
  const agents = Object.fromEntries(
    staff.map((s) => [s.id, repName(s) + (s.enabled ? "" : "（停用）")]),
  );
  el("view").innerHTML = `<section id="queueView">
    <div id="counts" class="cards"></div>
    ${admin ? '<div id="handoff"></div>' : ""}
    <div class="card queue"><div class="section-title"><h2>${admin ? "询盘主单" : "跟进清单"} <small id="found"></small></h2>
       <div class="inline"><button id="moreFilters" aria-expanded="${expanded}" aria-controls="queueFilters">${expanded ? "收起" : "筛选"}</button>${admin ? '<button id="export">导出<span>当前清单</span></button>' : ""}<button id="clear">重置<span>筛选</span></button></div></div>
    <div class="controls" id="queueFilters" data-open="${expanded}"><label class="wide"><span>快速查找</span><input id="query" aria-label="快速查找" type="search" placeholder="TY 编号、国家、页面或备注" value="${esc(filters.query)}"></label>
    ${admin ? `<label>负责人<select id="agent">${entries({ all: "全部负责人", none: "未分配", ...agents }, filters.agent)}</select></label>` : ""}
    <label>收件<select id="status">${entries({ "": "全部状态", ...receipts, ...(admin ? Object.fromEntries(Object.entries(checks).map(([k, v]) => ["mail-" + k, v])) : {}) }, filters.status)}</select></label>
    <label>进度<select id="stage">${entries({ "": "全部阶段", ...stages }, filters.stage)}</select></label>
    <label>渠道<select id="kind">${entries({ "": "全部渠道", ...channels }, filters.kind)}</select></label>
    <label>顺序<select id="order">${entries({ urgent: "到期优先", latest: "最近联系", oldest: "最早联系" }, filters.order)}</select></label></div>
    ${
      admin
        ? `<div class="batch"><div class="inline">
    <label class="checkbox" id="mobileSelect"><input id="mobileAll" type="checkbox">本页全选</label>
    <button id="assign" class="primary">分配所选</button><span id="pick"></span></div>
    <label class="checkbox"><input id="include" type="checkbox" ${filters.include ? "checked" : ""}>显示内部、测试及疑似爬虫（${records.filter((r) => r.excluded).length}）</label></div>`
        : ""
    }
    <div id="queueRows"></div><div class="pager" id="pager"></div>
    <p class="fine">${admin ? "历史负责人代号不授予访问权。导出不含备注、金额、访客标识和 IP。" : "点击跟进可登记核实结果、报价、实收与下次跟进。不要在备注中录入客户个人资料。"}</p>
    </div></section>`;
  el("moreFilters").onclick = () => {
    expanded = !expanded;
    el("moreFilters").setAttribute("aria-expanded", String(expanded));
    el("queueFilters").dataset.open = String(expanded);
    el("moreFilters").textContent = expanded
      ? "收起"
      : "筛选" +
        (["agent", "status", "stage", "kind", "order"].some(
          (k) => filters[k] && !["all", "urgent"].includes(filters[k]),
        )
          ? " •"
          : "");
  };
  for (const key of ["agent", "status", "stage", "kind", "order", "include", "query"]) {
    const input = el(key);
    if (input)
      input.addEventListener(key === "query" ? "input" : "change", () => {
        filters[key] = key === "include" ? input.checked : input.value;
        page = 0;
        selected.clear();
        paintQueue();
      });
  }
  el("clear").onclick = () => {
    Object.assign(filters, {
      query: "",
      mode: "all",
      agent: "all",
      status: "",
      stage: "",
      kind: "",
      order: "urgent",
      include: false,
    });
    selected.clear();
    page = 0;
    history.replaceState(null, "", location.pathname + "#queue");
    queue();
  };
  if (admin) {
    el("assign").onclick = () => assignment([...selected].map(fromID));
    el("export").onclick = () =>
      csv("团队主单-" + today(), [
        [
          "询盘编号",
          "渠道",
          "联系时间（北京）",
          "地区",
          "路径",
          "收件",
          "销售阶段",
          "分配账号",
          "下次跟进",
          "下次复核",
          "内部或可疑",
        ],
        ...filtered.map((r) => [
          "TY-" + r.id,
          channels[r.kind],
          dateText(r.received_at),
          r.country,
          r.path,
          receipts[status(r)],
          stages[stage(r)],
          assigned(r)?.username || "",
          r.data?.next,
          r.data?.review,
          r.excluded ? "是" : "否",
        ]),
      ]);
  }
  paintQueue();
}
function paintQueue() {
  const data = records.filter((r) => !r.excluded || filters.include);
  const options = [
    ["all", "全部主单", () => true, "全部渠道"],
    admin
      ? ["free", "待分配", unowned, "未结且没有账号"]
      : ["pending", "待核实", pending, "检查原始来信"],
    ["urgent", "到期处理", urgent, "收件复核或跟进"],
    ["ongoing", "有效跟进", (r) => ["valid", "quoted"].includes(stage(r)), "有效需求及报价"],
    ["won", "已成交", (r) => stage(r) === "won", "按主单去重"],
  ];
  el("counts").innerHTML = options
    .map(
      ([key, label, predicate, desc]) =>
        `<button class="metric ${key}" data-mode="${key}" aria-pressed="${key === filters.mode}"><span>${label}</span><strong>${data.filter(predicate).length}</strong><small>${desc}</small></button>`,
    )
    .join("");
  if (admin)
    el("handoff").innerHTML = data.some(stopped)
      ? `<div class="callout warn inline">停用账号仍有 ${data.filter(stopped).length} 条未结询盘。<button data-mode="stopped">查看并转交</button></div>`
      : "";
  el("queueView")
    .querySelectorAll("[data-mode]")
    .forEach(
      (b) =>
        (b.onclick = () => {
          filters.mode = filters.mode === b.dataset.mode ? "all" : b.dataset.mode;
          filters.agent = "all";
          filters.query = "";
          filters.status = filters.kind = filters.stage = "";
          selected.clear();
          page = 0;
          queue();
        }),
    );
  const pass = options.find((x) => x[0] === filters.mode)?.[2] || stopped;
  const q = filters.query.trim().toLowerCase();
  filtered = data
    .filter(
      (r) =>
        pass(r) &&
        (filters.agent === "all" ||
          (filters.agent === "none" ? !r.assigned_to : r.assigned_to === filters.agent)) &&
        (!filters.status ||
          status(r) === filters.status ||
          "mail-" + r.mail_result === filters.status) &&
        (!filters.stage || stage(r) === filters.stage) &&
        (!filters.kind || r.kind === filters.kind) &&
        (!q ||
          ["TY-" + r.id, r.country, r.path, known(r), r.data?.product, r.data?.note, assigned(r)?.name]
            .join(" ")
            .toLowerCase()
            .includes(q)),
    )
    .sort(
      (a, b) =>
        (filters.order === "urgent" ? waitScore(a) - waitScore(b) : 0) ||
        (Date.parse(b.received_at) - Date.parse(a.received_at)) *
          (filters.order === "oldest" ? -1 : 1),
    );
  const pages = Math.max(1, Math.ceil(filtered.length / 15));
  page = Math.min(page, pages - 1);
  const items = filtered.slice(page * 15, page * 15 + 15);
  el("found").textContent =
    filtered.length + " 条" + (filters.mode === "stopped" ? " · 停用账号待交接" : "");
  el("queueRows").innerHTML = !items.length
    ? `<div class="empty">${records.length ? "没有符合筛选条件的主单。" : admin ? "暂时没有联系记录。可在访客分析中补录站外询盘。" : "暂无分配，请在管理员分配后刷新。"}</div>`
    : `<table class="responsive"><thead><tr>${admin ? '<th><input type="checkbox" id="selectAll" aria-label="选择本页"></th>' : ""}<th>渠道与编号</th><th>联系时间 / 地区</th><th>收件核对</th><th>进度</th>${admin ? "<th>负责人</th>" : ""}<th>下一步</th><th>操作</th></tr></thead><tbody>${items.map(rowHTML).join("")}</tbody></table>`;
  el("pager").innerHTML =
    pages === 1
      ? ""
      : `<button id="prev" ${!page ? "disabled" : ""}>上一页</button> 第 ${page + 1} / ${pages} 页 <button id="next" ${page + 1 >= pages ? "disabled" : ""}>下一页</button>`;
  if (pages > 1) {
    el("prev").onclick = () => {
      page--;
      paintQueue();
    };
    el("next").onclick = () => {
      page++;
      paintQueue();
    };
  }
  if (!admin) return;
  const mark = () => {
    el("assign").disabled = !selected.size;
    el("pick").textContent = "已选 " + selected.size + " 条";
    el("mobileAll").disabled = !items.length;
    if (el("selectAll")) {
      const checked = items.filter((r) => selected.has(r.id)).length;
      el("selectAll").checked = checked === items.length;
      el("selectAll").indeterminate = !!checked && checked !== items.length;
      el("mobileAll").checked = el("selectAll").checked;
      el("mobileAll").indeterminate = el("selectAll").indeterminate;
    }
  };
  mark();
  if (el("selectAll"))
    el("mobileAll").onchange = el("selectAll").onchange = (e) => {
      for (const r of items) e.target.checked ? selected.add(r.id) : selected.delete(r.id);
      if (selected.size > 100) {
        selected.clear();
        toast("单次最多分配 100 条，请重新选择。");
      }
      paintQueue();
    };
  el("queueRows")
    .querySelectorAll("[data-check]")
    .forEach(
      (input) =>
        (input.onchange = () => {
          if (input.checked && selected.size >= 100) {
            input.checked = false;
            toast("单次最多 100 条。");
            return;
          }
          input.checked ? selected.add(input.dataset.check) : selected.delete(input.dataset.check);
          mark();
        }),
    );
}
function rowHTML(r) {
  const person = assigned(r),
    id = esc(r.id);
  return `<tr>${admin ? `<td data-title="选择"><input type="checkbox" data-check="${id}" aria-label="选择 TY-${id}" ${selected.has(r.id) ? "checked" : ""}></td>` : ""}
    <td data-title="渠道"><b>${r.manual ? "补录 · " : ""}${channels[r.kind]}</b> ${r.excluded ? '<span class="pill amber">内部 / 可疑</span>' : ""}
    <button type="button" class="ref" data-copy="${id}" title="复制 TY-${id}">TY-${id.slice(0, 8)} ⧉</button></td>
    <td data-title="联系时间"><time>${dateText(r.received_at)}</time><small>${esc(r.country || "未知")} · ${esc(r.path ? (r.path.match(/^\/(fr|es|ar|pt-br|vi|th)\//)?.[1] || "en").toUpperCase() : "站外")}</small></td>
    <td data-title="收件"><span class="pill ${status(r) === "received" ? "green" : pending(r) ? "amber" : ""}">${receipts[status(r)]}</span>${r.mail_result ? `<small>${checks[r.mail_result]}</small>` : ""}</td>
    <td data-title="进度">${stages[stage(r)]}</td>${admin ? `<td data-title="负责人">${person ? esc(person.name) + (person.enabled ? "" : " · 停用") : '<span class="muted">未分配</span>'}${known(r) ? `<small>${person ? "" : "原代号 "}${esc(known(r))}</small>` : ""}</td>` : ""}
    <td data-title="下一步" class="${urgent(r) ? "accent" : ""}">${dateHint(r)}</td>
    <td data-title="操作"><div class="inline"><button data-edit="${id}" class="text-btn">跟进</button>${admin ? `<button data-assign="${id}" class="text-btn">${person ? "转交" : "分配"}</button>` : ""}</div></td></tr>`;
}

function loadFor(s) {
  return records.filter((r) => r.assigned_to === s.id && active(r) && !r.excluded);
}
function assignment(list) {
  const people = staff
    .filter((s) => s.enabled)
    .map((s) => ({ ...s, open: loadFor(s).length }))
    .sort((a, b) => a.open - b.open);
  const choices = people
    .map((s) => `<option value="${s.id}">${esc(repName(s))} · 未结 ${s.open} 条</option>`)
    .join("");
  dialog(
    "分配与转交",
    `<form class="form" id="transfer"><p>已选 ${list.length} 条主单，其中 ${list.filter((r) => r.assigned_to).length} 条已有负责人。转交后，原负责人失去访问权，现有跟进内容随主单转移。</p>
    ${list.some((r) => r.excluded) ? '<p class="error">包含内部或疑似爬虫记录，请核对。</p>' : ""}
    <label>接收账号<select name="assignee" required><option value="">请选择销售账号</option>${choices}
      ${list.some((r) => r.assigned_to) ? '<option value="none">收回至未分配</option>' : ""}</select></label>
    ${people.length ? "<p>按未结询盘数从少到多排列，已由所选账号负责的记录会跳过。</p>" : "<p>请先在销售账号页创建或启用账号。</p>"}
    <details><summary>查看所选编号</summary>${list.map((r) => `<small>TY-${esc(r.id)} · ${esc(known(r) || "未分配")}</small>`).join("")}</details>
    ${submit("确认分配")}</form>`,
  );
  guarded(el("transfer"), async (form) => {
    const assignee = form.assignee === "none" ? null : form.assignee;
    const items = list
      .filter((r) => (r.assigned_to || null) !== assignee)
      .map(({ id, revision }) => ({ id, revision }));
    if (!items.length) throw Error("所选主单已处于这个分配状态。");
    const result = await request("team/", { action: "assign", assignee, items });
    closeDialog();
    await refresh();
    toast("已" + (assignee ? "分配" : "收回") + " " + result.count + " 条主单");
  });
}
function deal(record) {
  const d = record.data || {
    receipt: status(record),
    review: "",
    stage: "review",
    owner: "",
    product: "",
    parent: "",
    note: "",
    next: "",
    reason: "",
    currency: "USD",
    quote: "",
    paid: "",
  };
  const field = (key, label, attrs = "") =>
    `<label>${label}<input name="${key}" value="${esc(d[key])}" ${attrs}></label>`;
  const money = 'inputmode="decimal" placeholder="未知留空" pattern="[0-9]{1,12}([.][0-9]{1,2})?"';
  const currencies = "USD EUR CNY GBP AUD CAD AED INR VND THB BRL SAR MXN".split(" ");
  dialog(
    "核实与跟进",
    `<form class="form" id="caseForm">
    <div class="subtle"><b>${channels[record.kind]} · ${dateText(record.received_at)} · ${esc(record.country || "地区未知")}</b>
      <small>${esc(record.path || "站外补录")}</small><button class="text-btn" type="button" data-copy="${record.id}">复制 TY-${record.id}</button>
      ${record.mail_result ? `<small>${checks[record.mail_result]} · ${dateText(record.checked_at)}</small>` : ""}</div>
    <div class="fields"><label>收件状态<select name="receipt">${entries(receipts, d.receipt)}</select></label>
      ${field("review", "复核日期", 'type="date"')}
      <label>销售阶段<select name="stage">${entries(stages, d.stage)}</select></label>
      ${field("next", "下次跟进", 'type="date"')}</div>
    <p>确认已收到或已被过滤后才能标记有效。点击和表单提交成功仅作为核查线索。</p>
    ${field("product", "需求产品路径", 'list="products" placeholder="/products/…" maxlength="300"')}
    <div class="fields amount"><label>币种<select name="currency">${entries(Object.fromEntries(currencies.map((k) => [k, k])), d.currency)}</select></label>
      ${field("quote", "报价", money)}${field("paid", "累计实收", money)}</div>
    ${field("reason", "无效或流失原因", 'maxlength="100"')}
    ${field("note", "跟进摘要", 'maxlength="240" placeholder="请勿填写客户联系方式和原始留言"')}
    ${admin && record.revision ? '<details id="revisions"><summary>查看修改记录</summary><div id="audit"></div></details>' : ""}
    ${submit("保存跟进")}</form>`,
  );
  const form = el("caseForm"),
    f = form.elements;
  function adapt() {
    form.querySelector('[role="alert"]').textContent = "";
    f.review.disabled = f.receipt.value === "received";
    f.review.required = f.receipt.value === "missing";
    f.quote.disabled = !["quoted", "won", "lost"].includes(f.stage.value);
    f.paid.disabled = f.stage.value !== "won";
    f.reason.required = ["lost", "invalid"].includes(f.stage.value);
  }
  form.onchange = adapt;
  adapt();
  if (el("revisions"))
    el("revisions").ontoggle = async (e) => {
      if (!e.target.open) return;
      const audit = el("audit");
      audit.textContent = "读取中…";
      try {
        const rows = await request("operations/?history=" + record.id);
        audit.innerHTML = rows
          .map(
            (r) => `<div class="log"><b>v${r.revision} · ${esc(r.actor)} · ${dateText(r.saved_at)}</b>
        <small>${esc([receipts[r.data.receipt], stages[r.data.stage], r.data.owner, r.data.note].filter(Boolean).join(" · "))}</small></div>`,
          )
          .join("");
      } catch (e) {
        audit.textContent = e.message;
      }
    };
  guarded(form, async (input) => {
    const data = {
      ...d,
      ...input,
      parent: "",
      quote: input.quote || "",
      paid: input.paid || "",
      review: input.review || "",
    };
    if (
      ["valid", "quoted", "won", "lost"].includes(data.stage) &&
      !["received", "filtered"].includes(data.receipt)
    )
      throw Error("请先核实是否实际收到询盘。");
    if (!validCase(data, record.id, /^$/)) throw Error("请核对日期、金额、产品路径和必填原因。");
    if (
      ((d.paid && !data.paid) || (d.quote && !data.quote)) &&
      !confirm("变更阶段会清空不适用的金额，旧值保留在修改记录中。确认继续？")
    )
      return;
    const payload = { id: record.id, revision: record.revision, data };
    await request(
      admin ? "operations/" : "team/",
      admin ? { kind: "case", ...payload } : { action: "save", ...payload },
    );
    closeDialog();
    await refresh();
    toast("跟进已保存");
  });
}
function staffView() {
  const actions = {
    create: "创建账号",
    reset: "重置密码",
    password: "修改个人密码",
    enable: "启用账号",
    disable: "停用账号",
  };
  el("view").innerHTML = `<section id="staffView">
    <div class="card"><div class="section-title"><div><h2>销售成员 <small>${staff.filter((s) => s.enabled).length} 个启用</small></h2>
      <p>销售只能查看自己名下的主单，无法查看全站数据、IP 或其他人的历史。</p></div>
      <button class="primary" id="create">新增销售账号</button></div>
    <div class="members">${
      staff
        .map((s) => {
          const pool = loadFor(s),
            due = pool.filter(urgent).length;
          return `<article><div class="inline"><span class="avatar">${esc(s.name.slice(0, 1))}</span><div><b>${esc(s.name)}</b><small>${esc(s.username)}</small></div>
        <span class="pill ${s.enabled && !s.must_change ? "green" : "amber"}">${!s.enabled ? "已停用" : s.must_change ? "待改密" : "启用"}</span></div>
        <div class="stats"><div><small>未结主单</small><strong>${pool.length}</strong></div><div><small>到期处理</small><strong class="${due ? "accent" : ""}">${due}</strong></div>
        <div><small>已报价</small><strong>${pool.filter((r) => stage(r) === "quoted").length}</strong></div></div>
        <small>最近登录　${s.last_login ? dateText(s.last_login) : "尚未登录"}</small>
        <div class="inline member-actions"><button data-pool="${s.id}">查看主单</button><button data-reset-user="${s.id}">重置密码</button>
          <button data-enable="${s.id}">${s.enabled ? "停用" : "启用"}</button></div></article>`;
        })
        .join("") || '<div class="empty">尚无销售账号。创建后即可将主单分配给指定账号。</div>'
    }</div></div>
    <div class="card"><h2>账号操作记录</h2>${log.map((l) => `<div class="log"><b>${esc(l.username)} · ${actions[l.action] || "账号变更"}</b><small>${dateText(l.changed_at)} · ${esc(l.actor === "dashboard" ? "管理员" : l.actor)}</small></div>`).join("") || "<p>尚无变更记录。</p>"}</div>
    </section>`;
  el("create").onclick = () => account();
}
function account(user) {
  dialog(
    user ? "重置销售密码" : "新增销售账号",
    `<form id="accountForm" class="form" method="post">
    ${
      user
        ? `<p>${esc(repName(user))} 的现有登录会全部失效，下次登录需要重新设置密码。</p>`
        : '<label>销售账号<input required name="username" autocomplete="off" maxlength="24" pattern="[a-z][a-z0-9._\\-]{2,23}" placeholder="小写字母开头，如 sales01"></label><label>显示名称<input name="name" required maxlength="24" placeholder="建议使用团队或业务代号"></label>'
    }
    <label>临时密码<input name="password" type="password" required autocomplete="new-password" minlength="14" maxlength="128"></label>
    <div class="inline"><button type="button" id="generate">随机生成</button><button type="button" id="reveal">显示密码</button></div>
    <p>至少 14 位，包含 5 种不同字符。请单独安全交付，创建后无法查看。销售首次登录时必须修改。</p>
    ${submit(user ? "确认重置" : "创建账号")}</form>`,
  );
  const form = el("accountForm"),
    input = form.elements.password;
  el("generate").onclick = () => {
    input.value = crypto.randomUUID().replaceAll("-", "").slice(0, 22) + "!R";
    toast("已生成，请安全保存临时密码。");
  };
  el("reveal").onclick = () => {
    input.type = input.type === "password" ? "text" : "password";
    el("reveal").textContent = input.type === "text" ? "隐藏密码" : "显示密码";
  };
  guarded(form, async (fields) => {
    await request(
      "team/",
      user
        ? { action: "reset", id: user.id, password: fields.password }
        : { action: "create", ...fields },
    );
    closeDialog();
    await refresh();
    toast(user ? "临时密码已重置" : "销售账号已创建");
  });
}
el("close").onclick = closeDialog;
el("editor").addEventListener("close", () => {
  el("panel").replaceChildren();
});
document.addEventListener("click", async (e) => {
  const button = e.target.closest("button");
  if (!button || button.disabled) return;
  const { edit, copy, assign, resetUser, enable, pool } = button.dataset;
  try {
    if (edit) deal(fromID(edit));
    if (assign) assignment([fromID(assign)]);
    if (copy) {
      await navigator.clipboard.writeText("TY-" + copy);
      toast("已复制完整编号");
    }
    if (resetUser) account(staff.find((s) => s.id === resetUser));
    if (pool) {
      Object.assign(filters, {
        agent: pool,
        mode: "all",
        query: "",
        status: "",
        kind: "",
        stage: "",
        include: false,
      });
      page = 0;
      location.hash = "queue";
    }
    if (enable) {
      const user = staff.find((s) => s.id === enable);
      if (
        !confirm(
          (user.enabled ? "停用后将立即退出所有设备，主单保留在原账号。确认停用 " : "确认启用 ") +
            user.name +
            "？",
        )
      )
        return;
      button.disabled = true;
      await request("team/", { action: user.enabled ? "disable" : "enable", id: user.id });
      await refresh();
      toast("账号状态已更新");
    }
  } catch (error) {
    toast(error.message);
    button.disabled = false;
  }
});
el("theme").onclick = () => {
  const root = document.documentElement;
  const next = (Number(root.dataset.theme || 0) + 1) % 4;
  root.dataset.theme = String(next);
  try {
    localStorage.setItem("ty-theme-5", String(next));
  } catch {}
  toast(["浅色", "深色", "暖砂", "莉莉"][next]);
};
el("logout").onclick = async () => {
  try {
    await request("session/", { action: "logout" });
    announceChange();
    location.replace("/visitor-dashboard/login/");
  } catch {
    toast("退出失败，请重试。");
  }
};
if (mustChange) editPassword(true);
else {
  if (!admin) el("password").onclick = () => editPassword(false);
  el("refresh").onclick = refresh;
  window.addEventListener("hashchange", () => {
    closeDialog();
    refresh();
  });
  refresh();
  if (admin)
    watchSync((state, runs) => {
      if (!state && tab() === "sync") notice("连接状态暂不可用，请刷新确认。","warn");
      if (!runs.length) return;
      const changed = runs.some((r) => r.summary?.received || r.summary?.filtered);
      if (
        !el("editor").open &&
        !selected.size &&
        ((tab() === "queue" && changed) ||
          (tab() === "sync" && !document.activeElement.closest("form")))
      )
        refresh();
      else if (changed || tab() === "reports")
        notice("后台核对已完成，请在编辑结束后刷新获取新数据。");
    });
  if (!admin) {
    const check = async () => {
      if (document.hidden || Date.now() - lastFresh < 30000 || !lastFresh) return;
      if (!el("editor").open) return refresh();
      try {
        const state = await request("team/");
        if (
          state.cases.length !== records.length ||
          records.some((r) => !state.cases.some((x) => x.id === r.id))
        ) {
          closeDialog();
          await refresh();
          toast("分配有变更，已更新主单。");
        }
      } catch {
        notice("连接中断，保存前请检查网络。", "warn");
      }
    };
    document.addEventListener("visibilitychange", check);
    setInterval(check, 60000);
  }
}
