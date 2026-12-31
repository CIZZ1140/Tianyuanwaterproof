// The health endpoint intentionally has no session, identity or URL dimensions.
let healthSnapshot,
  healthBusy = false,
  healthDays = 7,
  healthFailure = false;
function quotaLevel(value) {
  return [60, 80, 90, 95].filter((n) => value >= n).length;
}
function monitorPanels(m, start, end) {
  if (!m) return "";
  if (m.empty || m.error)
    return panel(
      "自动采集",
      "每 6 小时",
      m.error
        ? "快照读取失败，原有访客统计仍可使用。"
        : "等待采集器首次同步，暂时无法判断额度与请求量。",
    );
  const fmt = (n) => n.toLocaleString("zh-CN", { maximumFractionDigits: 2 });
  const stamp = (t) =>
    t ? localDate(t).slice(5, 16).replace("T", " ") : "暂无数据";
  const status = (source, t) =>
    !t
      ? "未采集"
      : m.failed.includes(source)
        ? "更新失败，保留上次结果"
        : Date.now() - t > 6.5 * 3600000
          ? "已过期"
          : "已更新";
  const issues = [];
  const labels = ["正常", "留意", "预警", "高风险", "紧急"];
  const entries = [
    ["edge_requests", "CDN 请求", "次"],
    ["function_invocations", "函数调用", "次"],
    ["fluid_cpu_duration", "CPU", "小时"],
    ["fast_data_transfer", "数据传输", "GB"],
    ["fast_origin_transfer", "回源流量", "GB"],
    ["fluid_duration", "预置内存", "GB·小时"],
    ["compute", "计算", "CU·小时"],
    ["storage", "存储", "MB", 1e6],
    ["transfer", "传输", "MB", 1e6],
  ];
  const lines = entries.map(([k, name, unit, scale = 1], i) => {
    const service = i < 6 ? "Vercel" : "Neon";
    const pair = m[service.toLowerCase()]?.values[k];
    if (!pair) {
      issues.push(service + " " + name + " 缺少读数");
      return [service + " · " + name, "—", "—", "—", "待采集"];
    }
    const [used, limit] = pair;
    const pct = (100 * used) / limit,
      level = quotaLevel(pct);
    if (level) issues.push(service + " " + name + " " + labels[level]);
    const meter =
      '<span class="usageBar tone' +
      level +
      '"><progress max="100" value="' +
      Math.min(pct, 100) +
      '"></progress>' +
      fmt(pct) +
      "%</span>";
    return [
      service + " · " + name,
      fmt(used / scale) + " " + unit,
      fmt(limit / scale) + " " + unit,
      meter,
      '<b class="tone' + level + '">' + labels[level] + "</b>",
    ];
  });
  const sourceStatus = [
    ["vercel", "Vercel", m.vercel?.at],
    ["neon", "Neon", m.neon?.at],
    ["logs", "请求日志", m.logsAt],
  ].map(([key, name, t]) => {
    const state = status(key, t);
    if (state !== "已更新") issues.push(name + " " + state);
    return name + " " + stamp(t) + " · " + state;
  });
  const alert = issues.length
    ? issues.join(" ｜ ")
    : "九项用量均低于 60% 提醒线";
  const quotaPanel = panel(
    "免费资源额度预警",
    "最近采集 " + stamp(m.at) + " · 北京时间",
    '<p role="status" class="monitorNotice ' +
      (issues.length ? "attention" : "") +
      '">' +
      alert +
      "</p>" +
      gridRows("资源|已用|额度|使用率|状态", lines) +
      "<p>" +
      sourceStatus.join("　") +
      "</p><small>Vercel 为团队近 30 天用量。Neon 为项目本期计算与传输估算、当前存储，额度按已核实的免费套餐配置。60% 留意，80% 预警，90% 高风险，95% 紧急。仅提醒，不自动升级。</small>",
  );
  const hours = Object.entries(m.hours)
    .filter(([slot]) => slot.slice(0, 10) >= start && slot.slice(0, 10) <= end)
    .sort(([a], [b]) => b.localeCompare(a));
  const linked = hours.every(([, values]) => Number.isSafeInteger(values[2]));
  const totals = hours.reduce(
    (sum, [, values]) => values.map((v, i) => v + sum[i]),
    [0, 0, 0],
  );
  const dates = Array.from({ length: healthDays }, (_, i) => day(i));
  const rows = dates.map((date) => {
    const list = hours.filter(([s]) => s.startsWith(date));
    const expected =
      date === end ? Number(localDate(Date.now()).slice(11, 13)) : 24;
    const sum = (i) =>
      list.length && (i !== 2 || linked)
        ? fmt(list.reduce((n, [, v]) => n + v[i], 0))
        : "—";
    return [date, list.length + " / " + expected, sum(0), sum(1), sum(2)];
  });
  const note = !hours.length
    ? "所选区间暂无完整小时，未覆盖的时段不按零计算。"
    : "已覆盖 " +
      hours.length +
      " 小时 · 最近覆盖至 " +
      stamp(
        Date.parse(hours[0][0].replace(" ", "T") + ":00:00+08:00") + 3600000,
      ) +
      (!linked
        ? "。未连接访客库，暂不能核对入库。"
        : totals[1] >= 20 && !totals[2]
          ? "。有候选请求但面板无入库，请先确认两边数据来源一致。"
          : "");
  return (
    quotaPanel +
    panel(
      "服务器访问量自动对照",
      "生产站请求 × 当前面板入库",
      '<p class="monitorNotice ' +
        (!hours.length || !linked
          ? "neutral"
          : totals[1] >= 20 && !totals[2]
            ? "attention"
            : "") +
        '">' +
        note +
        "</p>" +
        (hours.length
          ? boxes(
              ["CDN 请求", "候选页面请求", "同小时页面入库"].map((label, i) => [
                label,
                i === 2 && !linked ? "未接入" : fmt(totals[i]),
                ["含资源及接口", "筛选成功 GET", "按页面 ID 去重"][i],
              ]),
            )
          : "") +
        gridRows(
          "北京时间|已覆盖 / 已结束小时|CDN 请求|候选页面|页面入库",
          rows,
        ) +
        "<small>每 6 小时回看 10 个完整小时，重复时段覆盖更新。仅比较已采集小时，未覆盖可能是等待下次采集或停机。排除接口、后台、常见静态文件及可识别爬虫，仍可能包含预取和机器人。缓存与隐私选择也会产生差异。差值不能代表访客人数或漏记率。</small>",
    )
  );
}
let healthRefresh;
function refreshLocalHealth() {
  if (moduleNo !== 8) return;
  if (
    document.hidden ||
    document.activeElement?.matches("input,select,textarea")
  ) {
    healthRefresh = setTimeout(refreshLocalHealth, 60000);
    return;
  }
  loadHealth(true);
}
function healthPeriod(n) {
  healthDays = n;
  paintHealth();
}
async function loadHealth(force = false) {
  if (healthBusy) return;
  if (!force && healthSnapshot && Date.now() - healthSnapshot.time < 60000)
    return paintHealth();
  healthBusy = true;
  clearTimeout(healthRefresh);
  healthFailure = false;
  paintHealth();
  try {
    const result = await api("/api/visitor-health/", {
      signal: AbortSignal.timeout?.(15000),
    });
    healthSnapshot = { ...result, time: Date.now() };
  } catch {
    healthFailure = true;
  } finally {
    healthBusy = false;
    if (healthSnapshot?.monitor) {
      const due = (healthSnapshot.monitor.at || 0) + 21600000 + 90000;
      healthRefresh = setTimeout(
        refreshLocalHealth,
        Math.max(300000, due - Date.now()),
      );
    }
    paintHealth();
  }
}
function paintHealth() {
  if (moduleNo !== 8) return;
  const sub = $("sub");
  const start = day(healthDays - 1),
    end = day(0);
  const controls = [1, 7, 30]
    .map((n) =>
      btn(
        n === 1 ? "今天" : "近 " + n + " 天",
        "healthPeriod(" + n + ")",
        healthDays === n ? "primary" : "",
      ),
    )
    .join("");
  const message = healthBusy
    ? "正在读取…"
    : healthFailure
      ? "更新失败，请重试。已有数值为上次快照。"
      : healthSnapshot
        ? "更新于 " +
          localDate(healthSnapshot.time).slice(0, 19).replace("T", " ")
        : "正在准备…";
  sub.innerHTML =
    '<div class="health41"><div class="row"><h2>采集健康</h2>' +
    controls +
    '<span class="right"></span><small role="status">' +
    message +
    "</small>" +
    btn("刷新统计", "loadHealth(true)") +
    "</div><p>北京时间 " +
    start +
    " 至 " +
    end +
    " · 全站汇总，包含自动访问与内部测试，独立于访客筛选。</p></div>";
  if (!healthSnapshot) return;
  const root = sub.firstElementChild;
  const selected = (x) => x.day >= start && x.day <= end;
  const days = healthSnapshot.days.filter(selected),
    errors = healthSnapshot.errors.filter(selected);
  const sum = (k, arr = days) => arr.reduce((n, r) => n + Number(r[k]), 0);
  const hits = sum("hits", errors);
  const labels = {
    origin: "403 · 请求来源不符",
    envelope: "400 · 类型或长度",
    size: "413 · 内容超限",
    event: "400 · 事件字段",
    metrics: "400 · 行为字段",
    json: "400 · 数据格式",
    conflict: "400 · 编号冲突",
    database: "503 · 数据库",
    disabled: "503 · 服务未就绪",
  };
  const dbErrors = sum(
    "hits",
    errors.filter((e) => ["database", "disabled"].includes(e.reason)),
  );
  const count = (k) => (days.length ? sum(k) : "—");
  const measured = (k) => (sum("monitored") ? sum(k) : "—");
  const ratio = sum("eligible")
    ? ((100 * sum("missing")) / sum("eligible")).toFixed(1) + "%"
    : "—";
  const warning =
    dbErrors >= 3
      ? "发现多次服务异常，请先核对数据库与函数日志。"
      : hits
        ? "有拒收记录，请按原因核对，爬虫也可能触发。"
        : sum("orphan")
          ? "有联系动作缺少同会话页面，请核对补报和会话。"
          : "暂无已记录的异常信号。";
  const columns = [
    "日期",
    "页面",
    "事件",
    "补报入库",
    "重复拦截",
    "复制",
    "联系",
    "缺少页面的联系",
    "行为缺失",
    "异常样本",
  ];
  const data = Array.from({ length: healthDays }, (_, i) => {
    const date = day(i),
      d = days.find((r) => r.day === date);
    const n = sum(
      "hits",
      errors.filter((e) => e.day === date),
    );
    return [
      date,
      d?.pages ?? "—",
      d?.events ?? "—",
      d?.monitored ? d.recovered : "—",
      d?.monitored ? d.duplicates : "—",
      d?.monitored ? d.copies : "—",
      d?.contacts ?? "—",
      d?.orphan ?? "—",
      d?.eligible ? d.missing + " / " + d.eligible : "—",
      n || "—",
    ];
  });
  const rowsByError = Object.entries(labels)
    .map(([k, label]) => [
      label,
      sum(
        "hits",
        errors.filter((e) => e.reason === k),
      ),
    ])
    .filter((x) => x[1] > 0);
  root.insertAdjacentHTML(
    "beforeend",
    boxes([
      ["页面入库", count("pages"), "按页面 ID 去重"],
      ["补报入库", measured("recovered"), "首次写入带重试标记"],
      ["重复拦截", measured("duplicates"), "重复到达次数"],
      ["联系方式复制", measured("copies"), "不计作收件"],
      ["行为缺失", ratio, "已保存超过 2 分钟"],
      ["异常样本", hits || "—", "按请求次数"],
    ]) +
      panel(
        "采集诊断",
        "仅按已收到的数据判断",
        '<p role="status">' +
          (sum("monitored") || hits
            ? warning
            : "当前区间暂无 V4.1 采集样本。") +
          "</p>" +
          (hits ? gridRows("拒收或失败原因|次数", rowsByError) : "") +
          "<p>联系动作 " +
          count("contacts") +
          " 次，其中缺少同会话页面 " +
          count("orphan") +
          " 次。复制联系方式仅表示意向。行为缺失指停留或滚动为空，不表示漏掉了访客。</p>" +
          "<small>异常计数随同一服务实例的下次有效事件保存，实例退出可能丢失。未运行脚本、隐私退出及未送达的请求无法计数。待发队列仅保存在浏览器，无法据此推算真实漏记率。</small>",
      ) +
      monitorPanels(healthSnapshot.monitor, start, end) +
      panel(
        "每日趋势",
        "— 表示无样本或未覆盖",
        gridRows(columns.join("|"), data) +
          "<footer>补报按原发生日归属。旧版记录不含补报标记。历史与新版覆盖混合时请留意统计起点。</footer>",
        btn("导出汇总 CSV", "downloadHealth()", "link"),
      ) +
      "<details><summary>手动核对与平台入口</summary>" +
      panel(
        "服务器请求对照",
        "手动核对 · 不保存输入",
        '<p>仅填同一日期区间、同一站点过滤后的成功 HTML 请求数。排除后台、接口、静态文件和已知预取。没有同口径数据时留空。</p><label>HTML 请求数 <input type="number" min="1" step="1" placeholder="可选" oninput="compareRequests(this)"></label> <output aria-live="polite"></output><p>缓存恢复、爬虫、隐私选择和首次加载未完成都会造成差异。此处只作数量对照，不能当作人数或漏记率。</p>',
      ) +
      panel(
        "服务器与额度核对",
        "无需常驻查询",
        "<p>对照相同日期的 HTML 请求趋势，排除接口、静态资源与可识别的爬虫。后台若只提供热门路径，不能与全站页面数直接相减。</p>" +
          '<div class="row"><a target="_blank" rel="noopener noreferrer" href="https://vercel.com/cizz-s-projects/tianyuanwaterproof/observability/cdn-requests">CDN 请求 ↗</a><a target="_blank" rel="noopener noreferrer" href="https://vercel.com/cizz-s-projects/tianyuanwaterproof/logs">请求日志 ↗</a><a target="_blank" rel="noopener noreferrer" href="https://vercel.com/cizz-s-projects/~/usage">Vercel 用量 ↗</a><a target="_blank" rel="noopener noreferrer" href="https://console.neon.tech/app/projects/shy-union-62073278/branches">Neon 用量 ↗</a></div><p>可手工检查本期额度，数值不保存。达到 60% 留意，80% 预警，90% 高风险，95% 优先保障收件。</p><label>已使用比例（%） <input type="number" min="0" max="1000" step="any" oninput="checkQuota(this)" placeholder="输入使用率"></label> <output aria-live="polite"></output>',
      ) +
      "</details>",
  );
  root._summary = [columns, ...data];
}
function compareRequests(el) {
  const pages = healthSnapshot.days.filter(
    (r) => r.day >= day(healthDays - 1) && r.day <= day(0),
  );
  const n = el.valueAsNumber;
  el.parentNode.nextElementSibling.textContent = !pages.length
    ? "没有可对照的页面样本"
    : !Number.isSafeInteger(n) || n <= 0
      ? "请填写正整数"
      : "HTML 请求 " +
        n +
        " 次 · 页面入库 " +
        pages.reduce((s, r) => s + r.pages, 0) +
        " 次";
}
function checkQuota(el) {
  const value = el.valueAsNumber;
  el.parentNode.nextElementSibling.textContent =
    !Number.isFinite(value) || value < 0
      ? "请输入有效比例"
      : value >= 95
        ? "优先保障收件，立即检查额度"
        : value >= 90
          ? "高风险，请核查消耗"
          : value >= 80
            ? "减少非必要刷新"
            : value >= 60
              ? "关注增长趋势"
              : "低于提醒线";
}
function downloadHealth() {
  const lines = $("sub").firstElementChild._summary;
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob(["\uFEFF" + lines.map((r) => r.join(",")).join("\r\n")], {
      type: "text/csv;charset=utf-8",
    }),
  );
  link.download = "天元采集健康-" + day(0) + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
