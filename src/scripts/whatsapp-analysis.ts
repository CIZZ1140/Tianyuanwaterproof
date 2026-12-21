import { describeTarget } from "../lib/whatsapp.mjs";

type Hit = {
  path: string;
  target: string;
  country: string | null;
  origin: string;
};
type Candidate = Hit & { session_id: string; received_at: string };
type Totals = Hit & { kind: string; current_period: boolean; hits: number };
export type WaReport = { breakdown: Totals[]; candidates: Candidate[] };

export function setupAnalysis(
  fetchReport: () => Promise<WaReport>,
  open: (id: string) => void,
  name: (path: string) => string,
) {
  const el = <T extends HTMLElement = HTMLElement>(id: string) =>
    document.getElementById("wa-" + id) as T;
  const panel = el<HTMLDetailsElement>("analysis");
  const download = el<HTMLButtonElement>("export");
  const group = el<HTMLSelectElement>("group");
  const input = (id: string) => el<HTMLInputElement>(id).value.trim();
  let data: WaReport = { breakdown: [], candidates: [] };
  let version = 0,
    period = "",
    csv: string[][] = [];
  function product(h: Hit) {
    const slug = h.target.split(":")[3];
    return slug
      ? name("/products/" + slug + "/").replace(/^\/products\/(.*)\/$/, "$1")
      : /\/(products|categories)\/.+/.test(h.path)
        ? name(h.path)
        : "未指定产品";
  }
  function render() {
    const rows = new Map<string, number[]>();
    const counts = [0, 0, 0, 0];
    for (const hit of data.breakdown) {
      const idx = Number(hit.current_period);
      if (hit.kind === "form") counts[idx + 2] += hit.hits;
      if (hit.kind !== "whatsapp") continue;
      counts[idx] += hit.hits;
      const label =
        group.value === "origin"
          ? hit.origin
          : group.value === "country"
            ? hit.country || "未知"
            : group.value === "target"
              ? describeTarget(hit.target)
              : group.value === "path"
                ? hit.path
                : product(hit);
      const values = rows.get(label) || [0, 0];
      values[idx] += hit.hits;
      rows.set(label, values);
    }
    el("period").textContent =
      period +
      " ｜ WhatsApp 点击 " +
      counts[0] +
      " → " +
      counts[1] +
      " ｜ 表单成功 " +
      counts[2] +
      " → " +
      counts[3] +
      "。未采集时段不能视为零需求。";
    el("rows").replaceChildren();
    csv = [
      [period, group.selectedOptions[0].text, "上期点击", "本期点击", "变化"],
    ];
    for (const [key, [past, now]] of [...rows].sort(
      (a, b) => b[1][1] - a[1][1],
    )) {
      const row = document.createElement("tr");
      const fields = [key, String(past), String(now), String(now - past)];
      csv.push([period, ...fields]);
      for (const value of fields) row.insertCell().textContent = value;
      el("rows").append(row);
    }
    download.disabled = !rows.size;
  }
  function match() {
    const time = input("time"),
      country = input("country").toUpperCase(),
      topic = input("topic").toLowerCase();
    const at = Date.parse(time + "+08:00");
    el("list").replaceChildren();
    const hints =
      "仅供核对，不自动确认。时间范围为消息前 15 分钟至后 1 分钟（含分钟取整误差）。" +
      (data.candidates.length > 500
        ? " 仅搜索最近 500 次，请缩短日期范围。"
        : "");
    el("hint").textContent = time ? hints : "请输入消息时间。" + hints;
    if (!Number.isFinite(at)) return;
    const found = data.candidates
      .slice(0, 500)
      .map((h) => {
        const delay = (at - Date.parse(h.received_at)) / 1000;
        const text = [product(h), describeTarget(h.target), h.path].join(" · ");
        const region = !!country && h.country === country;
        const relevant = !!topic && text.toLowerCase().includes(topic);
        const score = Number(region) + Number(relevant) + Number(delay <= 120);
        return { delay, text, h, score };
      })
      .filter(({ delay }) => delay >= -59 && delay <= 900)
      .sort(
        (a, b) => b.score - a.score || Math.abs(a.delay) - Math.abs(b.delay),
      );
    if (!found.length)
      el("hint").textContent =
        "当前筛选下没有时间接近的点击。请核对日期或保留为未知来源。" + hints;
    for (const { text, h, score } of found) {
      const button = document.createElement("button");
      const level =
        score === 3 && found.filter((x) => x.score === 3).length === 1
          ? "较强线索"
          : score >= 2
            ? "可能匹配"
            : "弱线索";
      const stamp = new Date(h.received_at).toLocaleString("zh-CN", {
        timeZone: "Asia/Shanghai",
        hour12: false,
      });
      button.textContent = [
        level,
        stamp,
        h.country || "未知",
        h.origin,
        text,
        "查看轨迹 ↗",
      ].join("  ·  ");
      button.onclick = () => open(h.session_id);
      el("list").append(button);
    }
  }
  async function load() {
    const current = ++version;
    data = { breakdown: [], candidates: [] };
    render();
    match();
    el("period").textContent = "正在读取对比数据…";
    try {
      const result = await fetchReport();
      if (current !== version) return;
      data = result;
      render();
      match();
    } catch {
      if (current === version)
        el("period").textContent =
          "无法读取分析数据，请取消编号查询或稍后重试。";
    }
  }
  group.onchange = render;
  for (const id of ["time", "country", "topic"]) el(id).oninput = match;
  download.onclick = () => {
    const rows = csv
      .map((row) =>
        row
          .map(
            (v) =>
              '"' + v.replace(/^[=+@-]/, "'$&").replaceAll('"', '""') + '"',
          )
          .join(","),
      )
      .join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(["\uFEFF" + rows], { type: "text/csv;charset=utf-8" }),
    );
    a.download = "WhatsApp-" + group.value + ".csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  panel.ontoggle = () => {
    if (panel.open) void load();
  };
  el("update").onclick = () => void load();
  return (start: string, end: string) => {
    if (
      !start ||
      !end ||
      !Number.isFinite(Date.parse(start)) ||
      !Number.isFinite(Date.parse(end))
    )
      return;
    const days = Date.parse(end) - Date.parse(start) + 86400000;
    const prior = (delta: number) =>
      new Date(Date.parse(start) - delta).toISOString().slice(0, 10);
    period =
      prior(days) + " 至 " + prior(86400000) + " 对比 " + start + " 至 " + end;
    if (panel.open) void load();
  };
}
