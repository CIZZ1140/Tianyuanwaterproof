// Shared by the private server reports and the browser's offline CSV reader.
export const dayAfter = (date, offset) =>
  new Date(Date.parse(date) + offset * 86400000).toISOString().slice(0, 10);
export function normalizeDay(value) {
  const day = String(value).replace(/^(\d{4})(\d\d)(\d\d)$/, "$1-$2-$3");
  if (!/^20\d\d-\d\d-\d\d$/.test(day) || !Number.isFinite(Date.parse(day)) || dayAfter(day, 0) !== day)
    throw new Error("日期格式无效");
  return day;
}
export function periodDays(from, to) {
  const start = normalizeDay(from),
    end = normalizeDay(to);
  const days = (Date.parse(end) - Date.parse(start)) / 86400000 + 1;
  if (days < 1 || days > 400) throw new Error("日期范围应为 1 至 400 天");
  return Array.from({ length: days }, (_, i) => dayAfter(start, i));
}
export function countMetric(raw) {
  const n = typeof raw === "string" ? raw.trim() : raw;
  if (
    (typeof n !== "string" && typeof n !== "number") ||
    !/^\d+$/.test(String(n)) ||
    !Number.isSafeInteger(Number(n))
  )
    throw new Error("数量必须为非负整数");
  return Number(n);
}
export function searchMetrics(clicks, impressions, position) {
  clicks = countMetric(clicks);
  impressions = countMetric(impressions);
  if (impressions === 0) return { clicks, impressions, position: null };
  if (
    !/^\d+(?:\.\d+)?$/.test(String(position)) ||
    !(Number(position) > 0) ||
    !Number.isFinite(+position)
  )
    throw new Error("排名缺失或无效");
  return { clicks, impressions, position: +position };
}
export function trafficMetrics(sessions, engaged, views) {
  return { sessions: countMetric(sessions), engaged: countMetric(engaged), views: countMetric(views) };
}
export function combine(source, items) {
  if (!items.length) return null;
  const sum = (key) => items.reduce((n, d) => n + d[key], 0);
  if (source === "ga4") {
    const sessions = sum("sessions"),
      engaged = sum("engaged");
    return {
      sessions,
      engaged,
      views: sum("views"),
      engagementRate: sessions ? engaged / sessions : null,
    };
  }
  const impressions = sum("impressions"),
    clicks = sum("clicks");
  return {
    clicks,
    impressions,
    ctr: impressions ? clicks / impressions : null,
    position: impressions
      ? items.reduce((a, d) => a + d.position * d.impressions, 0) / impressions
      : null,
  };
}
export function summarize(source, rows, { from, to }, match = "") {
  const period = periodDays(from, to);
  const byDate = new Map(rows.map((r) => [r.date, r]));
  const byPath = new Map(),
    warnings = new Set(),
    zones = new Set();
  const trend = period.map((date) => {
    const row = byDate.get(date);
    if (row?.zone) zones.add(row.zone);
    for (const flag of row?.flags || []) warnings.add(flag);
    for (const value of row?.pages || []) {
      const bucket = byPath.get(value.path) || [];
      bucket.push(value);
      byPath.set(value.path, bucket);
    }
    const metrics = match ? row?.pages?.find((x) => x.path === match) : row?.metrics;
    return { date, metrics: metrics ? combine(source, [metrics]) : null };
  });
  const days = trend.map((d) => d.metrics).filter(Boolean);
  const pages = Array.from(byPath, ([path, items]) => ({
    path,
    days: items.length,
    ...combine(source, items),
  }));
  const sort = source === "ga4" ? "sessions" : "impressions";
  pages.sort((a, b) => b[sort] - a[sort] || a.path.localeCompare(b.path));
  if (zones.size > 1) warnings.add("zones");
  // The site total and the page breakdown come from independent requests.
  // Keep detail warnings visible and block per-page reuse without discarding valid totals.
  const blocked = [...warnings].some((flag) => match || !["omitted", "limited"].includes(flag));
  return {
    source,
    from,
    to,
    metrics: combine(source, days),
    trend,
    days: days.length,
    total: period.length,
    complete: days.length === period.length && !blocked,
    pages,
    flags: [...warnings],
    zone: [...zones].join(" / "),
  };
}

function csvRow(line, separator) {
  const result = [];
  let field = "",
    quoted = false;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"') {
      if (quoted && line[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = !quoted;
    } else if (line[i] === separator && !quoted) {
      result.push(field.trim());
      field = "";
    } else field += line[i];
  }
  if (quoted) throw new Error("CSV 引号未闭合");
  result.push(field.trim());
  return result;
}
export function parseExport(text) {
  if (typeof text !== "string" || text.length > 2000000) throw new Error("请选择小于 2 MB 的单表 CSV");
  const lines = text
    .replace(/^\uFEFF/, "")
    .split(/\r\n?|\n/)
    .map((v) => v.trim())
    .filter((v) => v && !v.startsWith("#"));
  if (lines.length < 2) throw new Error("未找到有日期的数据行");
  const sep = lines[0].includes("\t") ? "\t" : ",";
  const header = csvRow(lines.shift(), sep).map((x) => x.toLowerCase());
  const pick = (...labels) => header.findIndex((k) => labels.includes(k));
  const date = pick("日期", "date"),
    clicks = pick("点击次数", "点击", "clicks"),
    impressions = pick("展示", "展现", "展示次数", "展现次数", "impressions"),
    position = pick("排名", "平均排名", "position", "average position"),
    sessions = pick("会话数", "会话", "sessions"),
    engaged = pick(
      "互动会话数",
      "有互动的会话数",
      "感兴趣的会话数",
      "engaged sessions",
      "engagedsessions",
    ),
    views = pick("浏览次数", "浏览量", "views", "screenpageviews");
  const source = clicks >= 0 ? "gsc" : "ga4";
  if (
    [date, ...(source === "ga4" ? [sessions, engaged, views] : [clicks, impressions, position])].some(
      (i) => i < 0,
    )
  )
    throw new Error("需要 GSC 日期、点击、展示、排名，或 GA4 日期、会话数、互动会话数、浏览次数");
  const seen = new Set();
  const rows = lines
    .map((line, i) => {
      try {
        const fields = csvRow(line, sep);
        if (fields.length !== header.length) throw new Error("列数不一致");
        const key = normalizeDay(fields[date]);
        if (seen.has(key)) throw new Error("同一天有多行，请先按日期汇总");
        seen.add(key);
        const num = (k) => fields[k].replace(/^(\d{1,3})(,\d{3})+$/, (v) => v.replaceAll(",", ""));
        const metrics =
          source === "gsc"
            ? searchMetrics(num(clicks), num(impressions), num(position))
            : trafficMetrics(num(sessions), num(engaged), num(views));
        return {
          date: key,
          metrics,
          pages: [],
          flags: [],
          zone: source === "gsc" ? "America/Los_Angeles" : "原报表时区",
        };
      } catch (e) {
        throw new Error("第 " + (i + 1) + " 条数据有误，" + e.message);
      }
    })
    .sort((a, b) => a.date.localeCompare(b.date));
  const from = rows[0].date,
    to = rows.at(-1).date;
  periodDays(from, to);
  return { source, rows, from, to };
}
