import {
  el,
  esc,
  entries,
  notice,
  toast,
  dateText,
  request,
  guarded,
  dialog,
  closeDialog,
  submit,
  csv,
} from "./visitor-workspace-ui";
import { dayAfter, periodDays, summarize, parseExport } from "../lib/visitor-report.mjs";

const names = { ga4: "Google Analytics 4", gsc: "Search Console", gmail: "Gmail 收件核对" };
const labels = { ga4: "GA4", gsc: "GSC", gmail: "Gmail" };
const errors = {
  auth: "授权已失效或没有取得长期访问权限，请重新连接。",
  quota: "Google 暂时限制访问，稍后自动重试。",
  permission: "请检查只读权限、资源所属账号和对应 API 是否已启用。",
  key: "无法读取已保存授权，请核对服务密钥或重新连接。",
  account: "授权的邮箱与填写的地址不一致，请选择正确的 Google 账号。",
  timeout: "连接超时，已保留原数据。",
  target: "未找到指定资源，请核对资源编号或站点。",
  unavailable: "服务暂时不可用，请稍后再试。",
  provider: "Google 暂时不可用，请稍后再试。",
  state: "授权已过期、已使用，或更换过登录。请从这里重新发起。",
  cancelled: "授权已取消，未更改原连接。",
  failed: "连接未完成，请重新发起。",
};
const measures = {
  ga4: ["sessions", "engaged", "engagementRate", "views"],
  gsc: ["clicks", "impressions", "ctr", "position"],
};
const fields = {
  sessions: "会话数",
  engaged: "互动会话",
  engagementRate: "互动率",
  views: "浏览次数",
  clicks: "点击",
  impressions: "展现",
  ctr: "点击率",
  position: "平均排名",
};
const flagText = {
  threshold: "触发数据门槛",
  limited: "明细达到读取上限",
  sampled: "抽样",
  omitted: "部分无法识别的页面已略去",
  other: "Google 合并了部分行",
  restricted: "部分指标受限制",
  timezone: "时区未知",
  zones: "期间时区有变更",
  stale: "部分日期沿用上次结果",
};
const num = (n, k) =>
  n == null
    ? "—"
    : k === "position"
      ? n.toFixed(2)
      : ["ctr", "engagementRate"].includes(k)
        ? (n * 100).toFixed(2) + "%"
        : n.toLocaleString("zh-CN");
const keys = ["ga4", "gsc", "gmail"];
const detail = (source, d) =>
  !d
    ? "尚无成功记录"
    : source === "gmail"
      ? `检索 ${d.checked} 条 · 收到 ${d.received} · 被过滤 ${d.filtered} · 多封匹配 ${d.ambiguous} · 未匹配 ${d.unmatched}`
      : `${d.from} 至 ${d.to} · ${d.days}/${d.total} 天有数据`;
function syncCard(source, status, ready) {
  const { connected, hint, summary, last_success, next_run, error, busy } = status;
  const state = !ready
    ? "待配置"
    : busy
      ? "核对中"
      : error
        ? "需要检查"
        : connected
          ? "已连接"
          : "未连接";
  const descriptions = {
    ga4: "读取会话、互动会话、浏览次数和着陆页。保留资源时区。",
    gsc: "读取网页搜索的展现、点击和排名。按太平洋时间统计，使用已确定的数据。",
    gmail: "只核对近 30 天待处理的表单和邮件编号。读取匹配邮件进行校验，不保存正文和附件。",
  };
  const target =
    source === "gsc"
      ? `<select name="target">${entries({ "sc-domain:tyuanwaterproof.com": "域名资源 · tyuanwaterproof.com", "https://www.tyuanwaterproof.com/": "https://www.tyuanwaterproof.com/", "https://tyuanwaterproof.com/": "https://tyuanwaterproof.com/" }, hint)}</select>`
      : source === "ga4"
        ? `<input name="target" required pattern="[1-9][0-9]{2,15}" inputmode="numeric" value="${esc(hint)}" placeholder="数字资源 ID，不填 G- 开头的编号">`
        : '<input name="target" required type="email" autocomplete="off" maxlength="254" placeholder="实际收件的 Google 账号">';
  return `<article class="source"><div class="inline"><span class="source-logo ${source}">${labels[source]}</span>
    <span class="pill ${error ? "amber" : connected && ready ? "green" : ""}">${state}</span></div>
    <h3>${names[source]}</h3><p>${descriptions[source]}</p>
    ${error ? `<p class="error">${esc(errors[error] || errors.failed)}</p>` : ""}
    <div class="subtle"><small>${hint ? esc(hint) + " · " : ""}${connected ? "最近成功" : "保留结果"}</small>
      <b>${dateText(last_success)}</b><small>${esc(detail(source, summary))}</small>
      ${connected ? `<small>下次检查最早 ${dateText(next_run)}</small>` : ""}</div>
    <form method="post" class="form" id="connect-${source}">
      <label>${source === "gsc" ? "站点资源" : source === "ga4" ? "GA4 资源 ID" : "收件邮箱"}${target}</label>
      <div role="alert" class="error"></div>
      <button class="primary" type="submit" ${!ready ? "disabled" : ""}>${connected ? "重新授权" : "使用 Google 只读授权"}</button>
    </form>
    ${connected ? `<div class="inline"><button data-run="${source}" ${!ready || busy ? "disabled" : ""}>立即同步</button><button data-unlink="${source}">断开</button></div>` : ""}</article>`;
}
export async function connections(current, refresh) {
  const info = await request("sync/");
  if (!current()) return;
  const ready = info.configured && info.redirect;
  const auth = new URLSearchParams(location.search).get("auth");
  if (auth) {
    notice(
      auth === "connected" ? "授权已保存，将在面板打开时核对数据。" : errors[auth] || errors.failed,
      auth === "connected" ? "" : "warn",
    );
    history.replaceState(null, "", location.pathname + "#sync");
  }
  const states = { connect: "已连接", disconnect: "已断开", ok: "核对完成", error: "同步失败" };
  el("view").innerHTML = `<section id="syncView">
    ${
      ready
        ? ""
        : `<div class="callout warn"><b>${!info.configured ? "服务端尚未配置 Google 授权" : "当前访问地址不能接收授权"}</b>
      <p>${!info.configured ? "请按部署说明配置 OAuth 客户端和加密密钥。" : "请从正式站点的管理面板连接。"} 仍可使用团队管理、手工核对和 <a href="#reports">本地报表试读</a>。</p></div>`
    }
    <div class="members">${keys
      .map((source) =>
        syncCard(
          source,
          info.sources.find((s) => s.source === source),
          ready,
        ),
      )
      .join("")}</div>
    <div class="card"><h2>运行方式与隐私</h2>
      <p>打开管理员面板或保持页面可见时自动检查。GA4 和 GSC 每 12 小时更新，首次及手动同步读取截至 3 天前的最近 56 天。邮箱每 10 分钟最多核对 48 条，优先核对尚未检查的编号。无人打开时需另接已授权的后台触发器。</p>
      <p>邮箱只读权限由 Google 授予。程序按待核实的 TY 编号检索，检查渠道、发件验证、时间及重复情况。垃圾箱单独标识，人工判定优先。未匹配不表示未收到。WhatsApp、历史无编号来信及 Formspree 后台仍需人工核对。</p>
      <details><summary>连接所需条件</summary><p>在 Google Cloud 中启用对应 API，使用网站应用类型的 OAuth 客户端。回调地址为 <code>${esc(info.redirect || "https://www.tyuanwaterproof.com/api/visitor-google/")}</code>。客户端密钥和令牌加密密钥只放在服务器，切勿填写在面板里。</p>
      <p>断开会移除面板保存的访问凭据，保留历史报表和核对记录。若需撤销 Google 侧许可，请在对应账号的安全设置中移除应用。</p></details></div>
    <div class="card"><h2>最近的同步记录</h2>${info.log.map((r) => `<div class="log"><b>${labels[r.source]} · ${states[r.state]}</b><small>${dateText(r.saved_at)}　${esc(r.detail?.error ? errors[r.detail.error] || errors.failed : r.detail ? detail(r.source, r.detail) : "")}</small></div>`).join("") || "<p>尚无运行记录。</p>"}</div></section>`;
  for (const source of keys) {
    const form = el("connect-" + source);
    guarded(form, async (data) => {
      const result = await request("sync/", { action: "connect", source, target: data.target.trim() });
      if (new URL(result.url).origin !== "https://accounts.google.com") throw Error("授权地址无效");
      location.assign(result.url);
    });
  }
  el("syncView")
    .querySelectorAll("[data-run],[data-unlink]")
    .forEach(
      (button) =>
        (button.onclick = async () => {
          const source = button.dataset.run || button.dataset.unlink,
            run = !!button.dataset.run;
          if (!run && !confirm("断开 " + labels[source] + " 后将停止同步，保留已有结果。确定继续？"))
            return;
          button.disabled = true;
          try {
            notice(run ? "正在读取 " + labels[source] + "…" : "正在断开…");
            const res = await request("sync/", { action: run ? "run" : "disconnect", source });
            if (!current()) return;
            await refresh();
            toast(
              !run
                ? "已断开连接"
                : res.state === "ok"
                  ? "同步完成"
                  : res.state === "busy"
                    ? "请等待当前任务完成，手动重试间隔 30 秒。"
                    : errors[res.error] || "请检查授权状态",
            );
          } catch (e) {
            notice(e.message, "warn");
          } finally {
            button.disabled = false;
          }
        }),
    );
}
let source = "gsc",
  period = 28,
  custom = null,
  selected = "clicks",
  offline = null,
  generation = 0;
function comparison(k, now, before) {
  if (now.days !== now.total || before?.days !== before?.total) return "日期不全，不比较";
  if (now.zone !== before?.zone) return "时区不同，不比较";
  if (!now.complete || !before?.complete) return "质量待核，不比较";
  const a = now.metrics?.[k],
    b = before.metrics?.[k];
  if (a == null || b == null) return "无可比数据";
  if (a === b) return "与上期持平";
  if (k === "position") return (a < b ? "上升 " : "下降 ") + Math.abs(a - b).toFixed(2) + " 位";
  if (["ctr", "engagementRate"].includes(k))
    return (a > b ? "+" : "−") + Math.abs((a - b) * 100).toFixed(2) + " 个百分点";
  return b
    ? "较上期 " + (a > b ? "+" : "−") + Math.abs((a / b - 1) * 100).toFixed(1) + "%"
    : "上期为 0";
}
function plot(report) {
  const trend = report.trend;
  const values = trend.map((d) => d.metrics?.[selected] ?? null);
  const maximum = Math.max(1, ...values.filter((x) => x != null));
  const axis = el("spark");
  axis.innerHTML = `<div class="section-title"><h3>每日${fields[selected]}</h3><output id="cursor"></output></div>
    <div class="plot"><div class="columns${values.length > 72 ? " dense" : ""}">${values.map((v) => (v == null ? '<i class="gap"></i>' : `<i style="--bar:${Math.max(1, (v / maximum) * 100)}%"></i>`)).join("")}</div>
    <input id="seeker" type="range" aria-label="查看每日数据" min="0" max="${values.length - 1}" value="${values.length - 1}"></div>
    <div class="axis"><small>${report.from}</small><small>斜纹为缺报${selected === "position" ? " · 排名越小越靠前" : ""}</small><small>${report.to}</small></div>`;
  const controls = el("seeker");
  const point = () => {
    const index = Number(controls.value);
    const label = trend[index].date + " · " + fields[selected] + " " + num(values[index], selected);
    el("cursor").textContent = label;
    controls.setAttribute("aria-valuetext", label);
    axis.querySelectorAll("i").forEach((v, i) => v.classList.toggle("focus", index === i));
  };
  controls.oninput = point;
  point();
}
function comparePage(path, context) {
  const { reports, business } = context;
  const { from, to } = reports.gsc.current;
  const product = business.find((r) => r.path === path);
  const card = (s) => {
    const data = reports[s].current;
    const row = data.pages.find((p) => p.path === path);
    return `<div class="subtle"><b>${s === "gsc" ? "GSC 网页搜索" : "GA4 着陆页"}</b> <small>${esc(data.zone || "时区未知")} · ${row ? row.days + " 天有记录" : "未找到同路径数据"}</small>
      ${row ? `<div class="pair-grid">${measures[s].map((k) => `<span>${fields[k]}</span><strong>${num(row[k], k)}</strong>`).join("")}</div>` : ""}</div>`;
  };
  const query = new URLSearchParams({ review: path, from, to });
  dialog(
    "页面对照",
    `<div class="form"><div><b class="path">${esc(path)}</b><small>${from} 至 ${to} · 同一路径，语言版本分别显示</small></div>
    <div class="fields">${card("gsc")}${card("ga4")}</div>
    <div class="subtle"><b>人工登记的需求产品</b><small>按联系日期 · 北京时间 · 只统计已指定该产品的独立主单</small>
    ${product ? `<div class="stats"><div><small>有效需求</small><strong>${product.valid}</strong></div><div><small>报价中</small><strong>${product.quoted}</strong></div><div><small>已成交</small><strong>${product.won}</strong></div></div>` : "<p>暂未找到登记记录，不能据此判断是否有询盘。</p>"}</div>
    <p>搜索点击、着陆会话和人工主单按各自口径统计，无法据此判断哪次点击带来了订单。有效需求含已报价、成交及流失。</p>
    <a href="/visitor-dashboard/insights/?${esc(query.toString())}" target="_blank" rel="noopener">到 SEO 台账核对该页面与周期 ↗</a></div>`,
  );
}
function table(report, context) {
  const keys = measures[report.source];
  const draw = () => {
    const q = el("pathMatch").value.trim().toLowerCase();
    const list = report.pages.filter((p) => p.path.toLowerCase().includes(q));
    const key = el("sortPages").value;
    list.sort((a, b) =>
      a[key] == null
        ? 1
        : b[key] == null
          ? -1
          : key === "position"
            ? a[key] - b[key]
            : b[key] - a[key],
    );
    el("rankings").innerHTML = !list.length
      ? '<div class="empty">此范围暂无页面明细。</div>'
      : `<div class="scroll"><table><thead><tr><th>页面路径 · 点击对照</th><th>有数据</th>${keys.map((k) => `<th>${fields[k]}</th>`).join("")}</tr></thead>
      <tbody>${list.map((r) => `<tr><td class="path"><button class="text-btn" data-compare="${esc(r.path)}">${esc(r.path)}</button></td><td>${r.days} 天</td>${keys.map((k) => `<td>${num(r[k], k)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    el("rankings").onclick = (e) => {
      const target = e.target.closest("[data-compare]");
      if (target) comparePage(target.dataset.compare, context);
    };
    el("pageCount").textContent = list.length + " 个页面";
    el("downloadPaths").disabled = !list.length;
    el("downloadPaths").onclick = () =>
      csv(labels[report.source] + "-页面-" + report.to, [
        [
          "来源",
          "开始",
          "结束",
          "时区",
          "页面",
          "有数据天数",
          ...keys.map((k) => fields[k]),
          "质量说明",
        ],
        ...list.map((r) => [
          labels[report.source],
          report.from,
          report.to,
          report.zone,
          r.path,
          r.days,
          ...keys.map((k) => r[k]),
          report.flags.map((x) => flagText[x]).join("、"),
        ]),
      ]);
  };
  el("pathMatch").oninput = el("sortPages").onchange = draw;
  draw();
}
function content(current, previous, context) {
  const keys = measures[current.source];
  if (!keys.includes(selected)) selected = keys[0];
  const data = current.metrics;
  const flags = current.flags
    .map((f) => flagText[f])
    .filter(Boolean)
    .join("、");
  const connection = context?.reports[current.source].connection;
  const title = offline
    ? "本地 CSV 预览"
    : labels[current.source] + (connection?.connected ? " 同步报表" : " 已保存报表");
  const freshness = !connection?.last_success
    ? ""
    : `<p class="fine">${esc(connection.hint)} · 最近成功 ${dateText(connection.last_success)} 北京时间${connection.connected ? (connection.error ? " · 更新失败，保留上次结果" : "") : " · 已断开，数据不会继续更新"}</p>`;
  const comparable = !!previous?.metrics;
  const savedDates = connection?.first_day && connection?.last_day
    ? `<p class="fine">已存记录首末日　${esc(connection.first_day)} 至 ${esc(connection.last_day)} · 中间缺报按实际标记</p>`
    : "";
  el("results").innerHTML = `<section class="card"><div class="section-title">
    <div><h2>${title} <small>${current.days} / ${current.total} 天有数据</small></h2>
      <p>${current.from} 至 ${current.to} · ${esc(current.zone || "时区待核实")}${comparable ? " · 对比 " + previous.from + " 至 " + previous.to : ""}</p>${freshness}${savedDates}</div>
    <button id="downloadDays" ${!data ? "disabled" : ""}>导出每日 CSV</button></div>
    ${
      !data
        ? `<div class="empty">这个区间没有数据。${savedDates || offline ? "请点「自选日期」切换至有记录的区间。" : '请在 <a href="#sync">数据连接</a> 中检查授权或选择本地 CSV。'}</div>`
        : `
    ${flags || current.days !== current.total ? `<div class="callout warn">${esc(flags)} ${current.days !== current.total ? "仅合计有数据的日期，缺报日期保留空白。" : ""}</div>` : ""}
    <div class="cards four">${keys
      .map(
        (
          k,
        ) => `<button class="metric" data-key="${k}" aria-pressed="${k === selected}"><span>${fields[k]}</span>
      <strong>${num(data[k], k)}</strong><small>${comparable ? comparison(k, current, previous) : offline ? "本地汇总" : "无上期数据"}</small></button>`,
      )
      .join("")}</div>
    <div id="spark"></div><p class="fine">${source === "gsc" ? "点击率按总点击除以总展现计算，平均排名按展现量加权。" : "互动率按互动会话除以会话数计算。"} 选择指标后可拖动或用方向键查看每天的数值。</p>`
    }</section>
    ${
      offline || !data
        ? ""
        : `<section class="card"><div class="section-title"><div><h2>${source === "gsc" ? "搜索页面" : "会话着陆页"} <small id="pageCount"></small></h2>
      <p>整站指标独立获取。页面数据可能受平台明细限制，缺失不记为 0。</p></div><button id="downloadPaths">导出页面 CSV</button></div>
      <div class="controls"><label class="wide">页面筛选<input id="pathMatch" type="search" placeholder="如 /es/ 或 /products/"></label>
      <label>排序<select id="sortPages">${entries(Object.fromEntries(keys.map((k) => [k, fields[k]])), source === "gsc" ? "impressions" : "sessions")}</select></label></div>
      <div id="rankings"></div></section>`
    }`;
  if (!data) return;
  el("results")
    .querySelectorAll("[data-key]")
    .forEach(
      (b) =>
        (b.onclick = () => {
          selected = b.dataset.key;
          el("results")
            .querySelectorAll("[data-key]")
            .forEach((a) => a.setAttribute("aria-pressed", String(a === b)));
          plot(current);
        }),
    );
  plot(current);
  if (!offline) table(current, context);
  el("downloadDays").onclick = () =>
    csv(title + "-" + current.to, [
      ["来源", "日期", "时区", ...keys.map((k) => fields[k]), "数据状态"],
      ...current.trend.map((r) => [
        title,
        r.date,
        current.zone,
        ...keys.map((k) => r.metrics?.[k]),
        r.metrics ? flags || "已读取" : "缺报",
      ]),
    ]);
}
// A custom window is read-only. Neither the server nor the CSV preview asks the provider for more data.
function chooseDates(report, available, apply) {
  const { first, last, min, max } = available;
  const limit = offline ? 400 : 90;
  const monthEnd = dayAfter(last, 1).endsWith("-01") ? last : dayAfter(last.slice(0, 8) + "01", -1);
  const monthStart = monthEnd.slice(0, 8) + "01";
  const dateField = (name, label) =>
    `<label>${label}<input type="date" name="${name}" min="${min}" max="${max}" value="${report[name]}" required></label>`;
  dialog(
    "自选日期",
    `<form id="dateRange" class="form">
      <p>${offline ? "本地文件" : labels[source] + " 已存数据"} · ${first ? first + " 至 " + last : "目前没有记录"}。一次最多 ${limit} 天，缺报留空。</p>
      <div class="inline">${monthStart >= min && (!first || monthStart >= first) ? `<button type="button" data-preset="month">最近完整月 · ${monthStart.slice(0,7)}</button>` : ""}
      ${first ? `<button type="button" data-preset="last">截至末条记录的近 28 天</button>` : ""}
      ${offline ? '<button type="button" data-preset="file">整个文件</button>' : ""}</div>
      <div class="fields">${dateField("from", "开始日期")}${dateField("to", "结束日期")}</div>
      <p id="periodHint" aria-live="polite"></p>
      <p>${offline ? "只在当前浏览器中试读。" : "只查询已保存的报表，不重新连接 Google。"} 上期取所选日期之前相同天数。</p>
      ${submit("应用日期")}</form>`,
  );
  const form = el("dateRange");
  const { from, to } = form.elements;
  const describe = () => {
    const explain = el("periodHint");
    try {
      const days = periodDays(from.value, to.value).length;
      if (days > limit) throw Error();
      explain.textContent = `共 ${days} 天 · 上期 ${dayAfter(from.value, -days)} 至 ${dayAfter(from.value, -1)}`;
    } catch {
      explain.textContent = "请选择连续 1 至 " + limit + " 天，结束日期不能早于开始日期。";
    }
  };
  form.oninput = describe;
  for (const b of form.querySelectorAll("[data-preset]"))
    b.onclick = () => {
      const choice = b.dataset.preset;
      const start = choice === "file" ? first : [first, min, dayAfter(last, -27)].sort().at(-1);
      from.value = choice === "month" ? monthStart : start;
      to.value = choice === "month" ? monthEnd : last;
      form.querySelector('[role="alert"]').textContent = "";
      describe();
    };
  describe();
  guarded(form, async (values) => {
    const days = periodDays(values.from, values.to).length;
    if (days > limit || values.from < min || values.to > max)
      throw Error("请选择范围内连续 1 至 " + limit + " 天。");
    closeDialog();
    apply(values);
  });
}

export async function reports(current) {
  const seq = ++generation;
  const active = offline ? offline.range : custom;
  const options = offline
    ? { file: "整个文件" }
    : { 7: "最近 7 天", 14: "最近 14 天", 28: "最近 28 天" };
  el("view").innerHTML = `<section id="reportsView">
    <div class="report-tools"><div class="switch"><button data-source="gsc">GSC 搜索</button><button data-source="ga4">GA4 流量</button></div>
      <label class="inline">对比周期<select id="period">${active ? '<option value="custom" selected disabled>自选区间</option>' : ""}${entries(options, active ? "" : offline ? "file" : String(period))}</select></label>
      <button id="chooseRange" disabled>自选日期</button>
      <label class="file">试读本地 CSV<input type="file" id="localCsv" accept=".csv,.tsv,text/csv"></label>
      ${offline ? '<button id="restore">返回同步报表</button>' : ""}</div>
    <p class="fine">${offline ? "本地文件仅在当前浏览器内存中计算，不上传、不写入台账。" : "同步报表截至 3 天前，分别按来源统计。仅比较数据齐全的等长周期。"} 可试读按日期导出的 GSC 图表或 GA4 会话报表。</p>
    <div id="results"><div class="empty">正在载入报表…</div></div></section>`;
  const render = () => reports(current).catch((err) => {
    if (!current() || seq + 1 !== generation) return;
    notice(err.message, "warn");
    el("results").innerHTML = '<div class="empty">报表读取失败，请刷新重试或试读本地文件。</div>';
  });
  el("reportsView")
    .querySelectorAll("[data-source]")
    .forEach((b) => {
      b.setAttribute("aria-pressed", String(!offline && source === b.dataset.source));
      b.onclick = () => {
        offline = null;
        source = b.dataset.source;
        selected = measures[source][0];
        notice();
        render();
      };
    });
  el("period").disabled = !!offline && !active;
  el("period").onchange = (e) => {
    if (offline) offline.range = null;
    else {
      custom = null;
      period = +e.target.value;
    }
    notice();
    render();
  };
  if (offline)
    el("restore").onclick = () => {
      offline = null;
      notice();
      render();
    };
  el("localCsv").onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      if (file.size > 2000000) throw Error("请选择小于 2 MB 的 CSV 文件。");
      const t = parseExport(await file.text());
      if (!current() || seq !== generation) return;
      offline = t;
      source = t.source;
      selected = measures[source][0];
      notice("正在试读本地数据，不会写入同步报表。");
      render();
    } catch (err) {
      if (current() && seq === generation) {
        notice(err.message, "warn");
        e.target.value = "";
      }
    }
  };
  function enablePicker(report, bounds) {
    const picker = el("chooseRange");
    picker.disabled = false;
    picker.onclick = () => chooseDates(report, bounds, (values) => {
      if (offline) offline.range = values;
      else custom = values;
      notice();
      render();
    });
  }
  if (offline) {
    const { rows, from, to } = offline;
    const now = summarize(source, rows, active || offline);
    const before = active && active.from > from ? summarize(source, rows, {
      from: dayAfter(active.from, -now.total),
      to: dayAfter(active.from, -1),
    }) : null;
    enablePicker(now, { first: from, last: to, min: from, max: to });
    return content(now, before);
  }
  const result = await request("sync/?" + (custom ? new URLSearchParams(custom) : "period=" + period));
  if (!current() || seq !== generation) return;
  const data = result.reports[source];
  const max = result.through || data.current.to;
  enablePicker(data.current, {
    first: data.connection.first_day,
    last: data.connection.last_day || max,
    min: dayAfter(max, -399),
    max,
  });
  content(data.current, data.previous, result);
}
