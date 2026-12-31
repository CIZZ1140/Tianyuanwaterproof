function boxes(pairs) {
  return (
    '<div class="metrics">' +
    pairs
      .map(
        ([a, b, c]) =>
          '<div class="metric">' +
          a +
          "<strong>" +
          b +
          "</strong><small>" +
          c +
          "</small></div>",
      )
      .join("") +
    "</div>"
  );
}
function gridRows(head, arr) {
  return arr.length
    ? table(
        head,
        arr
          .map((r) => "<tr><td>" + r.join("</td><td>") + "</td></tr>")
          .join(""),
      )
    : '<p class="box">没有符合当前条件的记录。</p>';
}
function panel(t, label, html, action = "") {
  return (
    '<section><div class="paneltitle"><h2>' +
    t +
    '</h2><span class="kicker">' +
    label +
    '</span><span class="right"></span>' +
    action +
    "</div>" +
    html +
    "</section>"
  );
}
function aggregateVisits(list, start, end) {
  const products = new Map(),
    errors = new Map();
  for (const row of list) {
    const seen = new Map();
    for (const e of row.events) {
      if (e.kind === "page")
        seen.set(e.path, e.title?.startsWith("404 | Page Not Found") || false);
      if (e.day < start || e.day > end) continue;
      const error = seen.get(e.path);
      const key = error
        ? e.path
        : e.path
            .replace(/^\/(es|pt-br|fr|vi|ar|th)\//, "/")
            .replace(/\/?$/, "/");
      if (error ? e.kind !== "page" : !/^\/products\/[^/]+\/$/.test(key))
        continue;
      const map = error ? errors : products;
      if (!map.has(key))
        map.set(key, {
          key,
          views: 0,
          hits: 0,
          seconds: 0,
          measured: 0,
          ids: new Set(),
          leads: new Set(),
          spec: new Set(),
          downloads: new Set(),
          last: 0,
        });
      const item = map.get(key);
      if (e.kind === "page") {
        item.ids.add(row.id);
        item.views++;
        item.page = e;
        if (e.seconds != null) {
          item.seconds += e.seconds;
          item.measured++;
        }
        if (e.specs) item.spec.add(row.id);
        if (e.ms >= item.last) {
          item.last = e.ms;
          item.source = row.src;
        }
      }
      if (["whatsapp", "email"].includes(e.kind)) item.hits++;
      if (["whatsapp", "email", "form"].includes(e.kind))
        item.leads.add(row.id);
      if (e.kind === "click" && e.target?.startsWith("download"))
        item.downloads.add(row.id);
    }
  }
  return { products, errors };
}
function reportRange(filter = F) {
  const d = filter.v[0];
  return d === 5
    ? [filter.from, filter.to]
    : d === 1
      ? [day(1), day(1)]
      : [day([1, 2, 7, 14, 30, 0, 90][d] - 1), day(0)];
}
function previousRange() {
  const [from, to] = reportRange();
  const before = (n) =>
    new Date(Date.parse(from) - n).toISOString().slice(0, 10);
  return [
    before(Date.parse(to) - Date.parse(from) + 86400000),
    before(86400000),
  ];
}
function openVisitor(uid) {
  const r = rows.find((x) => x.uid === uid);
  if (r) detail(r.id);
}
function visitorReport() {
  const [start, end] = reportRange(),
    [prior] = previousRange();
  const breakdown = [],
    candidates = [];
  for (const r of [
    ...selectPeriod(reportRange()),
    ...selectPeriod(previousRange()),
  ]) {
    for (const e of r.contactEvents) {
      if (e.day < prior || e.day > end) continue;
      const hit = {
        path: e.path,
        target: e.target,
        country: r.first.country,
        origin: r.first.utm_source || r.first.source || r.first.channel,
        kind: e.kind,
        hits: 1,
        current_period: e.day >= start,
      };
      breakdown.push(hit);
      if (hit.current_period && e.kind === "whatsapp")
        candidates.push({ ...hit, session_id: r.uid, received_at: e.stamp });
    }
  }
  candidates.sort(
    (a, b) => Date.parse(b.received_at) - Date.parse(a.received_at),
  );
  return { breakdown, candidates };
}
let reportGroups = [],
  exportList = [];
function related(index) {
  const group = reportGroups[index];
  modal(
    "关联访客 · " + esc(group.key),
    "<section>" +
      historyList([...group.ids].map((i) => rows[i])) +
      "</section>",
  );
}
function showReports() {
  $("lyname").textContent = navNames[moduleNo];
  const order = [0, 2, 1, 5, 7, 3, 4, 6, 8];
  $("tabs").innerHTML = order
    .map((i) =>
      btn(
        ic([0, 1, 2, 3, 4, 12, 13, 14, 15][i]) + navNames[i],
        "switchTo(" + i + ")",
        i === moduleNo ? "current" : "",
      ).replace(
        "<button ",
        i === moduleNo ? '<button aria-current="page" ' : "<button ",
      ),
    )
    .join("");
  $("metrics").hidden = $("sessions").hidden = moduleNo !== 0;
  $("contact-analysis").hidden = $("campaign").hidden = moduleNo !== 2;
  $("historical").hidden = moduleNo !== 4;
  const sub = $("sub");
  sub.innerHTML = "";
  if (!moduleNo) return;
  if(moduleNo===8)return paintHealth();
  if (moduleNo === 6) {
    renderSEO();
    return;
  }
  const [start, end] = reportRange(),
    a = filtered,
    period = start === end ? start : start + " 至 " + end;
  const exportBtn = btn("↓ 导出关联会话", "csv(exportList)", "link");
  if (moduleNo === 5) {
    sub.innerHTML = marketReport(a, period);
    return;
  }
  if (moduleNo === 7) {
    sub.innerHTML = behaviorReport(a, period);
    return;
  }
  if (moduleNo === 1 || moduleNo === 3) {
    const missing = moduleNo === 3;
    const data = aggregateVisits(a, start, end);
    reportGroups = [...(missing ? data.errors : data.products).values()].sort(
      (x, y) =>
        missing ? y.last - x.last : y.ids.size - x.ids.size || y.hits - x.hits,
    );
    const ids = new Set(reportGroups.flatMap((x) => [...x.ids]));
    exportList = a.filter((r) => ids.has(r.id));
    const sum = (key) => reportGroups.reduce((n, r) => n + r[key], 0);
    if (missing) {
      const recent = reportGroups[0];
      sub.innerHTML =
        boxes([
          ["失效地址", reportGroups.length, "按完整路径去重"],
          ["404 浏览次数", sum("views"), "按页面访问统计"],
          ["受影响会话", ids.size, "会话去重"],
          [
            "最近访问",
            recent ? clock(recent.last) : "—",
            recent ? localDate(recent.last).slice(0, 10) : "未记录",
          ],
        ]) +
        panel(
          "404 错误页面",
          period,
          gridRows(
            "访问路径|浏览次数|访问会话|最近来源|最后访问（北京时间）|详情",
            reportGroups.map((item, i) => [
              esc(item.key),
              item.views,
              item.ids.size,
              item.source,
              localDate(item.last).slice(0, 19).replace("T", " "),
              btn("查看访客", "related(" + i + ")", "link"),
            ]),
          ) +
            "<footer>仅统计带有 404 标识的页面浏览。错误页面不参与产品排名。</footer>",
          exportBtn,
        );
    } else {
      sub.innerHTML = productResults(a, data, period);
    }
    return;
  }
  if (moduleNo === 2) {
    const pairs = a
      .flatMap((r) =>
        r.contactEvents
          .filter((e) => e.day >= start && e.day <= end)
          .map((e) => ({ r, e })),
      )
      .sort((x, y) => y.e.ms - x.e.ms);
    const count = (k) => pairs.filter(({ e }) => e.kind === k).length;
    const ok = received;
    const total = pairs.filter(({ e }) => ok(e)).length;
    exportList = [...new Set(pairs.map((x) => x.r))];
    sub.innerHTML =
      boxes([
        ["WhatsApp 点击", count("whatsapp"), "点击不代表已发送"],
        ["邮件点击", count("email"), "打开邮件入口"],
        ["表单提交", count("form"), "提交成功"],
        [
          "已核实收件",
          total,
          "待核实 " + pairs.filter(({ e }) => waiting(e)).length + " 条",
        ],
      ]) + workflow();
    bindWorkflow();
    window.dispatchEvent(new Event("report-update"));
    return;
  }
  const base = a.filter((r) => !bot(r) && !internal(r));
  exportList = a;
  sub.innerHTML =
    trendReport(start, end) +
    panel(
      "行为覆盖 · 排除内部与爬虫，各项可重叠",
      period,
      [
        ["外部会话", base.length],
        ["浏览产品", base.filter((r) => flags(r)[0]).length],
        ["深度浏览产品", base.filter((r) => flags(r)[2]).length],
        ["发起联系", base.filter((r) => r.contact).length],
        ["核实收件", base.filter(done).length],
        [
          "关联有效需求的会话",
          base.filter((r) => r.contactEvents.some(qualified)).length,
        ],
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
        .join(""),
      exportBtn,
    );
  chooseTrend(trendMetric);
}
const trendLabels = [
  "访问会话",
  "疑似真人",
  "重点关注",
  "回访访客",
  "发起联系",
  "待核收件",
  "核实收件",
];
let trendSeries = [],
  trendMetric = 0,
  trendCursor = 0;
function buildTrend(start, end) {
  const requested =
    1 + Math.round((Date.parse(end) - Date.parse(start)) / 86400000);
  const length = requested === 1 ? 7 : Math.min(366, requested);
  const counts = dailyCounts(end, length);
  const edge =
    clipped && cache.length ? localDate(cache.at(-1).ms).slice(0, 10) : "";
  return counts.map((d, i) => {
    const date = shiftDay(end, i - length + 1);
    const known =
      !!firstDay &&
      date >= firstDay &&
      date >= loadedFrom &&
      date <= loadedTo &&
      (!edge || date > edge);
    return {
      date,
      known,
      values: [0, 1, 2, 3, 7, 8, 9].map((k) => (known ? d[k] : null)),
    };
  });
}
function trendReport(start, end) {
  trendSeries = buildTrend(start, end);
  trendCursor = trendSeries.length - 1;
  const span = trendSeries[0].date + " 至 " + end;
  const dates = trendSeries.map(({ date, values, known }, i) => [
    known && values[0] ? opsBtn(date, "trendOpen(" + i + ")") : date,
    ...values.map((v) => v ?? "—"),
  ]);
  const nav = trendLabels
    .map(
      (text, i) =>
        '<button aria-pressed="' +
        (i === trendMetric) +
        '" onclick="chooseTrend(' +
        i +
        ')" type="button">' +
        text +
        "</button>",
    )
    .join("");
  return panel(
    "每日趋势",
    span,
    '<div id="trendControls" class="row area">' +
      nav +
      "</div>" +
      '<div id="periodGraph"></div>' +
      "<small>" +
      (start === end
        ? "选择单日时向前展示 7 天。"
        : start < trendSeries[0].date
          ? "时间跨度较长，图表和按日导出显示最近 366 天。"
          : "") +
      "按日统计，跨日会话可重复出现。斜纹和「—」表示历史覆盖不足，今天只统计至当前时间。</small>" +
      '<details class="trend-list"><summary>每日明细 · ' +
      dates.length +
      " 天</summary>" +
      gridRows(["日期", ...trendLabels].join("|"), dates.reverse()) +
      "</details>",
    opsBtn("导出按日数据", "exportTrend()", "link"),
  );
}
function exportTrend() {
  downloadOps("每日趋势", [
    ["北京时间", ...trendLabels, "覆盖说明"],
    ...trendSeries.map(({ date, values, known }) => [
      date,
      ...values,
      known ? (date === day(0) ? "今日截至当前" : "已加载") : "覆盖不足",
    ]),
  ]);
}
function trendOpen(i) {
  const d = trendSeries[i];
  if (!d?.known || !d.values[0]) return;
  const rs = selectPeriod([d.date, d.date]);
  modal(
    d.date + " · " + rs.length + " 次访问",
    "<section>" + historyList(rs) + "</section>",
  );
}
function chooseTrend(metric) {
  trendMetric = metric;
  document
    .querySelectorAll("#trendControls button")
    .forEach((b, i) => b.setAttribute("aria-pressed", String(i === metric)));
  const max = Math.max(0, ...trendSeries.map((d) => d.values[metric] || 0));
  const bars = trendSeries
    .map(({ known, values }) => {
      const v = values[metric];
      return (
        '<i class="' +
        (known ? (v ? "" : "zero") : "unknown") +
        '" style="--meter:' +
        ((v || 0) * 100) / (max || 1) +
        '%"></i>'
      );
    })
    .join("");
  const days = trendSeries.length;
  const caption = trendLabels[metric] + " · 选择日期";
  $("periodGraph").innerHTML =
    `<div class="dayline"><b id="trendLabel"></b><span id="trendDetail"></span></div>
 <div class="sparkbars"><div id="trendBars" aria-hidden="true">${bars}</div>
 <input type="range" id="trendSlider" min="0" max="${days - 1}" value="${trendCursor}" aria-label="${caption}" oninput="showTrendPoint(Number(this.value))">
 </div><div class="dayline"><small>${trendSeries[0].date}</small><small>峰值 ${max || (trendSeries.some((d) => d.known) ? 0 : "—")}</small><small>${trendSeries.at(-1).date}</small></div>`;
  const slider = $("trendSlider");
  slider.onpointermove = (e) => {
    if (e.pointerType !== "mouse" || e.buttons) return;
    const rect = slider.getBoundingClientRect();
    showTrendPoint(
      Math.max(
        0,
        Math.min(
          days - 1,
          Math.floor(((e.clientX - rect.left) * days) / rect.width),
        ),
      ),
    );
  };
  showTrendPoint(trendCursor);
}
function showTrendPoint(i) {
  const bars = $("trendBars").children;
  bars[trendCursor]?.classList.remove("cursor");
  trendCursor = i;
  bars[i].classList.add("cursor");
  const { date, known, values } = trendSeries[i];
  const text =
    date +
    "　" +
    trendLabels[trendMetric] +
    "　" +
    (known ? values[trendMetric] : "覆盖不足");
  $("trendLabel").textContent = text;
  $("trendSlider").value = String(i);
  $("trendSlider").setAttribute("aria-valuetext", text);
  $("trendDetail").innerHTML =
    known && values[0]
      ? opsBtn(
          "回看当天 " + values[0] + " 次访问",
          "trendOpen(" + i + ")",
          "link",
        )
      : "";
}
