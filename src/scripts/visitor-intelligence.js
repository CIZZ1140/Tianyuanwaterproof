// Slice cross-midnight activity before filtering. Preserve original acquisition and identity.
function inPeriod(r, bounds) {
  if (r.first.day >= bounds[0] && r.last.day <= bounds[1]) return r;
  if (r.first.day > bounds[1] || r.last.day < bounds[0]) return null;
  const events = r.events.filter((e) => rangeHit(e, bounds));
  if (!events.length) return null;
  const views = events.filter((e) => e.kind === "page"),
    measured = views.filter((e) => e.seconds != null);
  const downloads = events.filter(
    (e) => e.kind === "click" && e.target.startsWith("download"),
  );
  const result = {
    ...r,
    events,
    views,
    downloads,
    down: !!downloads.length,
    points: undefined,
    clicks: events.filter((e) =>
      ["click", "email", "whatsapp"].includes(e.kind),
    ).length,
    contactEvents: events.filter((e) => eventLabels[e.kind]),
    spec: views.some((e) => e.specs),
    a: measured.length ? measured.reduce((n, e) => n + e.seconds, 0) : null,
    b: measured.length ? Math.max(...measured.map((e) => e.depth)) : null,
  };
  refreshContact(result);
  return result;
}
function selectPeriod(bounds) {
  return rows
    .map((r) => inPeriod(r, bounds))
    .filter(
      (r) =>
        r && !((hideIn && internal(r)) || (hideBot && bot(r))) && match(r, F),
    );
}
function dailyCounts(end, length = 7) {
  const days = Array.from({ length }, () => Array(10).fill(0));
  const start = shiftDay(end, 1 - length);
  for (const r of rows) {
    if (
      r.first.day > end ||
      r.last.day < start ||
      (hideIn && internal(r)) ||
      (hideBot && bot(r))
    )
      continue;
    for (const date of new Set(r.events.map((e) => e.day))) {
      if (date < start || date > end) continue;
      const x = inPeriod(r, [date, date]);
      if (!match(x, F)) continue;
      const scores =
        days[Math.round((Date.parse(date) - Date.parse(start)) / 86400000)];
      for (const k of [0, 1, 2, 3, 7, 8, 9]) if (test(x, k)) scores[k]++;
    }
  }
  return days;
}
function channel(r) {
  const f = r.first,
    src = (f.utm_source || f.source || "").toLowerCase();
  if (
    f.channel === "paid" ||
    /^(cpc|ppc|paid|display|cpm)/.test(f.utm_medium || "")
  )
    return "广告";
  if (
    /(^|\.)(chatgpt(\.com)?|chat\.openai\.com|perplexity(\.ai)?|gemini(\.google\.com)?|copilot(\.microsoft\.com)?|claude(\.ai)?|deepseek(\.com)?|grok(\.com)?)$/.test(
      src,
    )
  )
    return "AI 引荐";
  if (
    f.channel === "search" ||
    /(^|\.)search\.yahoo\.com$/.test(f.source || "") ||
    /^(organic|search)$/.test(f.utm_medium)
  )
    return "自然搜索";
  if (f.utm_source) return "渠道链接";
  if (f.channel === "internal") return "站内来源";
  if (f.channel === "direct") return "直接 / 无引荐";
  return src ? "外部引荐" : "来源未知";
}
function dimensions(r, i) {
  return [
    r.c,
    channel(r),
    esc(r.first.utm_source || r.first.source || "来源未知"),
    esc(r.first.utm_campaign || "未标记活动"),
    r.lang,
    r.dev,
    products[r.p[0]],
    r.visit ? (prev(r) ? "回访" : "窗口内首次") : "未识别",
  ][i];
}
function metricsOf(rs) {
  const events = rs.flatMap((r) => r.contactEvents);
  return {
    total: rs.length,
    hot: rs.filter((r) => score(r) >= 40).length,
    acts: rs.filter((r) => r.contact).length,
    ok: rs.filter(done).length,
    valid: dealIDs(events).size,
    won: dealIDs(events, "won").size,
  };
}
function trendDiff(n, old) {
  if (clipped || (firstDay && previousRange()[0] < firstDay))
    return "对比期覆盖不足";
  return old
    ? (n > old ? "+" : "") +
        String(n - old) +
        " · " +
        (n > old ? "+" : "") +
        (((n - old) / old) * 100).toFixed(0) +
        "%"
    : n
      ? "上期为 0"
      : "持平";
}
const marketDimensions = [
  "国家 / 地区",
  "获客渠道",
  "来源域 / UTM",
  "活动代号",
  "入口语言",
  "设备",
  "着陆页",
  "新访与回访",
];
let marketData = [],
  marketExport = [],
  productExport = [];
function marketReport(a, period) {
  const previous = selectPeriod(previousRange());
  const now = metricsOf(a),
    before = metricsOf(previous);
  const groups = new Map();
  for (const [list, k] of [
    [a, "current"],
    [previous, "prior"],
  ]) {
    for (const r of list) {
      const name = dimensions(r, marketBy);
      if (!groups.has(name)) groups.set(name, { name, current: [], prior: [] });
      groups.get(name)[k].push(r);
    }
  }
  marketData = [...groups.values()]
    .map((g) => ({ ...g, x: metricsOf(g.current), y: metricsOf(g.prior) }))
    .sort(
      (a, b) =>
        b.x.valid - a.x.valid || b.x.ok - a.x.ok || b.x.total - a.x.total,
    );
  const headings =
    marketDimensions[marketBy] +
    "|会话|比上期|意向 ≥ 40|联系会话|联系率|确认收件会话|有效需求|成交需求";
  marketExport = [headings.split("|")];
  const lines = marketData.map(({ name, x, y }, i) => {
    const cells = [
      name,
      x.total,
      x.total - y.total,
      x.hot,
      x.acts,
      ratio(x.acts, x.total),
      x.ok,
      x.valid,
      x.won,
    ];
    marketExport.push([...cells]);
    cells[0] = opsBtn(name, "marketDetail(" + i + ")");
    cells[1] = `<div class="meter">${bar((x.total * 100) / (now.total || 1))}${x.total}</div>`;
    return cells;
  });
  const prior = previousRange();
  return (
    boxes([
      ["访问会话", now.total, trendDiff(now.total, before.total)],
      ["发起联系会话", now.acts, trendDiff(now.acts, before.acts)],
      ["已收件会话", now.ok, trendDiff(now.ok, before.ok)],
      ["有效需求", now.valid, trendDiff(now.valid, before.valid)],
    ]) +
    panel(
      "市场与渠道",
      period,
      `<div class="row modebar">${marketDimensions.map((v, i) => opsBtn(v, "marketBy=" + i + ";showReports()", i === marketBy ? "on" : "")).join("")}</div>
   <small>上期 ${prior.join(" 至 ")} · 本期含今天时，今天尚未结束。地区为网络估算，直接访问包含无可用来源的流量。</small>` +
        gridRows(headings, lines) +
        "<footer>按会话入口归因。联系率为发生联系动作的会话占比。有效和成交按关联主单去重，同一需求可能跨分组，不宜相加。点击分组查看会话。</footer>",
      opsBtn("↓ 导出分组", "downloadOps('市场渠道',marketExport)"),
    )
  );
}
function marketDetail(i) {
  const g = marketData[i];
  modal(
    "来源明细 · " + g.name,
    "<section><h2>本期</h2>" +
      historyList(g.current) +
      "<details><summary>上期 · " +
      g.prior.length +
      " 次</summary>" +
      historyList(g.prior) +
      "</details></section>",
  );
}
function productResults(a, data, period) {
  const map = data.products;
  const empty = () => ({
    ids: new Set(),
    views: 0,
    hits: 0,
    seconds: 0,
    measured: 0,
    spec: new Set(),
    downloads: new Set(),
    leads: new Set(),
  });
  for (const r of a)
    for (const e of r.contactEvents) {
      if (!qualified(e)) continue;
      const key = sale(e).product || "";
      if (!map.has(key)) map.set(key, { ...empty(), key });
      const x = map.get(key);
      (x.deals ??= new Set()).add(primary(e));
      if (sale(e).stage === "won") (x.won ??= new Set()).add(primary(e));
      (x.linked ??= new Set()).add(r.id);
    }
  for (const x of map.values()) {
    x.langs = new Map();
    x.tds = new Set();
    x.quote = new Set();
    x.samples = new Set();
    const track = (e, r) => {
      const l = e.lang;
      if (!x.langs.has(l))
        x.langs.set(l, {
          ...empty(),
          tds: new Set(),
          quote: new Set(),
          samples: new Set(),
        });
      const z = x.langs.get(l);
      if (e.kind === "page") {
        z.views++;
        z.ids.add(r.id);
        if (e.specs) z.spec.add(r.id);
        if (e.seconds != null) {
          z.seconds += e.seconds;
          z.measured++;
        }
      }
      if (e.kind === "click" && ["quote", "tds", "sample"].includes(e.target)) {
        const key = e.target === "sample" ? "samples" : e.target;
        x[key].add(r.id);
        z[key].add(r.id);
      }
      if (e.kind === "click" && e.target.startsWith("download"))
        z.downloads.add(r.id);
      if (eventLabels[e.kind]) z.leads.add(r.id);
    };
    x.track = track;
  }
  for (const r of a) {
    const missing = new Set();
    for (const e of r.events) {
      if (e.kind === "page") {
        if (e.title?.startsWith("404 |")) missing.add(e.path);
        else missing.delete(e.path);
      }
      if (!missing.has(e.path)) map.get(productPath(e.path))?.track(e, r);
    }
  }
  const by = ["浏览会话", "资料申请", "报价点击", "有效需求", "成交"];
  const value = (x) =>
    [
      x.ids.size,
      x.tds.size,
      x.quote.size,
      x.deals?.size || 0,
      x.won?.size || 0,
    ][productBy];
  reportGroups = [...map.values()].sort(
    (a, b) => value(b) - value(a) || b.views - a.views,
  );
  const options = productOptions();
  const heads =
    "产品名称|浏览会话|浏览量|平均有效停留|参数|资料申请|样品|下载|报价点击|联系率|有效需求|成交";
  productExport = [heads.split("|")];
  const sum = (k) => reportGroups.reduce((n, x) => n + x[k], 0);
  const ids = new Set(reportGroups.flatMap((g) => [...g.ids]));
  const list = reportGroups.map((x, i) => {
    x.name = x.key
      ? esc(options[x.key] || "") ||
        (x.page ? products[product(x.page)] : esc(x.key))
      : "来源不明 / 未核实";
    const fields = [
      x.name,
      x.ids.size,
      x.views,
      x.measured ? dur(Math.round(x.seconds / x.measured)) : "未采集",
      x.spec.size,
      x.tds.size,
      x.samples.size,
      x.downloads.size,
      x.quote.size,
      ratio([...x.leads].filter((id) => x.ids.has(id)).length, x.ids.size),
      x.deals?.size || 0,
      x.won?.size || 0,
    ];
    productExport.push([...fields]);
    fields[0] = opsBtn(x.name, "productDetail(" + i + ")");
    fields[1] =
      '<div class="meter">' +
      bar(
        (x.ids.size * 100) /
          Math.max(1, ...reportGroups.map((g) => g.ids.size)),
      ) +
      x.ids.size +
      "</div>";
    return fields;
  });
  return (
    boxes([
      ["产品数", reportGroups.filter((x) => x.views).length, "合并多语言"],
      ["访问产品会话", ids.size, "按会话去重"],
      ["浏览量", sum("views"), "不含已识别 404"],
      ["该页联系点击", sum("hits"), "WhatsApp 与邮件"],
    ]) +
    panel(
      "产品表现",
      period,
      '<div class="row modebar"><small>排序</small>' +
        by
          .map((v, i) =>
            opsBtn(
              v,
              "productBy=" + i + ";showReports()",
              i === productBy ? "on" : "",
            ),
          )
          .join("") +
        "</div>" +
        gridRows(heads, list) +
        "<footer>点击名称查看语言与会话。参数、申请、下载及报价按该页动作会话数统计。联系率含点击或表单成功。有效需求和成交只采用人工指定产品，按主单去重。</footer>",
      opsBtn("↓ 导出排名", "downloadOps('产品分析',productExport)") +
        opsBtn("导出会话", "csv(exportList)"),
    )
  );
}
function productDetail(i) {
  const x = reportGroups[i];
  const list = [...x.langs].map(([l, v]) => [
    l,
    v.ids.size,
    v.views,
    v.spec.size,
    v.tds.size,
    v.samples.size,
    v.downloads.size,
    v.quote.size,
    v.leads.size,
  ]);
  modal(
    x.name + " · 各语言表现",
    "<section>" +
      gridRows(
        "语言|会话|浏览|参数|资料申请|样品|下载|报价点击|联系动作",
        list,
      ) +
      "<h2>有效需求</h2>" +
      ([...(x.deals || [])]
        .map((id) =>
          opsBtn(
            "TY-" + id.slice(0, 8) + " · " + stages[cases.get(id).data.stage],
            "editCase('" + id + "')",
          ),
        )
        .join("") || "<small>未登记</small>") +
      "<h2>浏览会话</h2>" +
      historyList([...x.ids].map((i) => rows[i])) +
      "</section>",
  );
}
let behaviorGroups = [];
function behaviorDetail(i) {
  const [name, list] = behaviorGroups[i];
  modal(
    name + " · " + list.length + " 个会话",
    "<section>" + historyList(list) + "</section>",
  );
}
function behaviorReport(a, period) {
  const base = a.filter((r) => !bot(r) && !internal(r));
  const any = (r, mask) => r.views.some((e) => hasSignal(e, mask));
  const clicked = (r, key) =>
    r.events.some((e) => e.kind === "click" && e.target === key);
  const submitted = (r) => r.contactEvents.some((e) => e.kind === "form");
  const measured = base.filter((r) => r.views.some((e) => e.signals != null));
  const actions = [
    ["看见报价入口", (r) => any(r, 1)],
    ["点击报价", (r) => clicked(r, "quote")],
    ["开始填写", (r) => any(r, 2)],
    ["尝试提交", (r) => any(r, 64)],
    ["表单成功", submitted],
    ["提交异常", (r) => any(r, 32)],
    ["参数区可见", (r) => r.spec],
    ["包装区可见", (r) => any(r, 4)],
    ["点击图片", (r) => r.views.some((e) => e.image_view)],
    ["播放视频", (r) => any(r, 8)],
    ["3D 互动", (r) => any(r, 16)],
    ["点击申请资料", (r) => clicked(r, "tds")],
    ["点击样品入口", (r) => clicked(r, "sample")],
    ["点击下载", (r) => r.down],
  ];
  behaviorGroups = [];
  const group = (name, list) => {
    behaviorGroups.push([name, list]);
    return opsBtn(name, "behaviorDetail(" + (behaviorGroups.length - 1) + ")");
  };
  const groupList = actions.map(([name, check]) => {
    const rs = measured.filter(check);
    return [
      measured.length ? group(name, rs) : name,
      measured.length ? rs.length : "—",
      bar((rs.length * 100) / (measured.length || 1)) +
        ratio(rs.length, measured.length),
      measured.length ? rs.filter(done).length : "—",
      measured.length ? dealIDs(rs.flatMap((r) => r.contactEvents)).size : "—",
    ];
  });
  const warnings = [
    [
      "异常后未记录成功",
      measured.filter((r) => any(r, 32) && !submitted(r)),
      "复查表单验证与邮件后台，网络回退也可能已送达。",
    ],
    [
      "开始填写后未记录成功",
      measured.filter((r) => any(r, 2) && !submitted(r)),
      "对照手机与桌面填写体验，访客也可能从其他渠道联系。",
    ],
    [
      "点击报价后未开始填写",
      measured.filter(
        (r) => clicked(r, "quote") && !any(r, 2) && !submitted(r),
      ),
      "检查报价入口能否定位到表单。",
    ],
    [
      "多次回访但未联系",
      base.filter((r) => prev(r) >= 2 && flags(r)[0] && !r.contact),
      "查看反复阅读的参数和产品，评估是否补充资料。",
    ],
    [
      "较高意向未联系",
      base.filter((r) => score(r) >= 40 && !r.contact),
      "回看路径和落地页，检查是否缺少下一步操作。",
    ],
  ];
  const buckets = ["不评分", ...levels].map((label) => {
    const rs = base.filter((r) => level(r) === label),
      qualifiedSessions = rs.filter((r) => r.contactEvents.some(qualified));
    return [
      group(label, rs),
      rs.length,
      rs.filter((r) => r.contact).length,
      rs.filter(done).length,
      qualifiedSessions.length,
      ratio(qualifiedSessions.length, rs.length),
    ];
  });
  const measuredPages = base.flatMap((r) => r.views);
  return (
    boxes([
      ["外部会话", base.length, "排除内部和爬虫"],
      [
        "新版信号覆盖",
        ratio(measured.length, base.length),
        measured.length + " 个会话有回传",
      ],
      [
        "停留覆盖",
        ratio(
          measuredPages.filter((e) => e.seconds != null).length,
          measuredPages.length,
        ),
        "按浏览页计算",
      ],
      [
        "已识别浏览器",
        new Set(base.map((r) => r.visit).filter(Boolean)).size,
        "不等于人数",
      ],
    ]) +
    panel(
      "优先排查",
      period,
      gridRows(
        "可回看会话|会话数|建议",
        warnings.map(([name, rs, note], i) =>
          !measured.length && i < 3
            ? [name, "—", "本期没有新版信号，暂时无法判断。"]
            : [group(name, rs), rs.length, note],
        ),
      ),
    ) +
    panel(
      "行为覆盖",
      "仅有新版回传的会话",
      gridRows("行为|会话|占比|收件会话|有效需求", groupList) +
        "<footer>各项独立统计，可跨页、可重叠，不能按顺序相减。可见不等于阅读，点击不等于申请成功。未覆盖的旧数据不作零值判断。</footer>",
    ) +
    panel(
      "意向分与实际需求",
      "按会话核对",
      gridRows(
        "等级|会话|有联系动作|确认收件|关联有效需求|有效需求会话占比",
        buckets,
      ) +
        "<footer>同类行为只计一次。参考分用于安排复核顺序，不预测成交概率。样本量有限或尚未登记时，请结合销售判断。</footer>",
    )
  );
}
