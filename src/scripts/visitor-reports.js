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
function reportRange() {
  const d = F.v[0];
  return d === 5
    ? [F.from, F.to]
    : d === 1
      ? [day(1), day(1)]
      : [day([1, 2, 7, 14, 30][d] - 1), day(0)];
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
  for (const r of rows) {
    if (!match(r, F, true) || (hideIn && internal(r)) || (hideBot && bot(r)))
      continue;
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
  $("say").textContent =
    "有 " + filtered.filter((r) => score(r) >= 70).length + " 位访客值得关注 ✧";
  $("tabs").innerHTML = navNames
    .map((x, i) =>
      btn(ic(i) + x, "switchTo(" + i + ")", i === moduleNo ? "current" : ""),
    )
    .join("");
  $("metrics").hidden = $("sessions").hidden = moduleNo !== 0;
  $("contact-analysis").hidden = $("campaign").hidden = moduleNo !== 2;
  $("historical").hidden = moduleNo !== 4;
  const sub = $("sub");
  sub.innerHTML = "";
  if (!moduleNo) return;
  const [start, end] = reportRange(),
    a = filtered,
    period = start === end ? start : start + " 至 " + end;
  const exportBtn = btn("↓ 导出关联会话", "csv(exportList)", "link");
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
      sub.innerHTML =
        boxes([
          ["访问产品数", reportGroups.length, "多语言版本合并"],
          ["产品访问会话", ids.size, "按会话去重"],
          ["产品浏览量", sum("views"), "不含错误页"],
          ["该页联系点击", sum("hits"), "WhatsApp 与邮件"],
        ]) +
        panel(
          "产品访问排名",
          period,
          gridRows(
            "产品名称|浏览会话|浏览量|平均有效停留|查看参数|下载资料|联系点击|联系率",
            reportGroups.map((item, i) => [
              btn(
                item.page ? products[product(item.page)] : esc(item.key),
                "related(" + i + ")",
                "link",
              ),
              '<div class="meter">' +
                bar(
                  (100 * item.ids.size) / Math.max(1, reportGroups[0].ids.size),
                ) +
                item.ids.size +
                "</div>",
              item.views,
              item.measured
                ? dur(Math.round(item.seconds / item.measured))
                : "未采集",
              item.spec.size,
              item.downloads.size,
              item.hits,
              item.ids.size
                ? badge(
                    Math.round(
                      (100 *
                        [...item.leads].filter((id) => item.ids.has(id))
                          .length) /
                        item.ids.size,
                    ) + "%",
                    item.leads.size ? "green" : "gray",
                  )
                : "—",
            ]),
          ) +
            "<footer>点击产品名称查看访客。平均停留仅计有测量值的浏览。联系率按本页发起联系或成功提交表单的浏览会话占比计算。</footer>",
          exportBtn,
        );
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
    const ok = (e) => e.kind === "form" || e.confirmed_at;
    const total = pairs.filter(({ e }) => ok(e)).length;
    exportList = [...new Set(pairs.map((x) => x.r))];
    sub.innerHTML =
      boxes([
        ["WhatsApp 点击", count("whatsapp"), "点击不代表已发送"],
        ["邮件点击", count("email"), "打开邮件入口"],
        ["表单提交", count("form"), "提交成功"],
        ["已核实收件", total, "待核实 " + (pairs.length - total) + " 条"],
      ]) +
      panel(
        "联系记录",
        period,
        gridRows(
          "联系时间|国家 / 地区|发起页面|渠道|收件状态|站内编号",
          pairs.map(({ r, e }) => [
            btn(
              e.day.slice(5) + " " + clock(e.ms),
              "detail(" + r.id + ")",
              "link",
            ),
            r.c,
            products[product(e)],
            eventLabels[e.kind],
            badge(ok(e) ? "已确认" : "待核实", ok(e) ? "green" : "orange"),
            '<span title="TY-' + e.id + '">TY-' + e.id.slice(0, 8) + "…</span>",
          ]),
        ) + "<footer>点击联系时间查看完整轨迹并人工核实收件。</footer>",
        exportBtn,
      );
    window.dispatchEvent(new Event("report-update"));
    return;
  }
  const current = rows.filter(
    (r) =>
      match(r, F, true) && !((hideIn && internal(r)) || (hideBot && bot(r))),
  );
  const days = Array.from({ length: 7 }, (_, j) => {
    let date = new Date(Date.parse(end) - (6 - j) * 86400000)
      .toISOString()
      .slice(0, 10);
    const list = current.filter((r) => r.events.some((e) => e.day === date)),
      hits = list.filter((r) => r.contactEvents.some((e) => e.day === date));
    return {
      date,
      n: list.length,
      people: list.filter((r) => kind(r) === 0).length,
      hits: hits.length,
      done: hits.filter((r) =>
        r.contactEvents.some(
          (e) => e.day === date && (e.kind === "form" || e.confirmed_at),
        ),
      ).length,
    };
  });
  const base = a.filter((r) => !bot(r) && !internal(r));
  exportList = a;
  sub.innerHTML =
    panel(
      "访问会话趋势",
      "截至 " + end + " 的 7 天",
      '<div class="chart">' +
        days
          .map(
            (d) =>
              "<div>" +
              d.n +
              '<i style="height:' +
              (d.n * 80) / Math.max(1, ...days.map((x) => x.n)) +
              '%"></i><small>' +
              d.date.slice(5) +
              "</small></div>",
          )
          .join("") +
        '</div><div style="height:36px"></div>' +
        gridRows(
          "日期|会话|疑似真人|发起联系|已核实",
          days.map((d) => [d.date, d.n, d.people, d.hits, d.done]),
        ),
    ) +
    panel(
      "联系转化 · 排除内部与爬虫",
      period,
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
        .join(""),
      exportBtn,
    );
}
