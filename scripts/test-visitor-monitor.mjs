import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
const ui = {};
vm.runInNewContext(await readFile("src/scripts/visitor-health.js", "utf8"), ui);
assert.equal(typeof ui.quotaLevel, "function");
assert.deepEqual(
  [0, 59, 60, 79, 80, 90, 95, 101].map(ui.quotaLevel),
  [0, 0, 1, 1, 2, 3, 4, 4],
);
const { schedule, aggregate, merge, runCycle, H, interval, quota } =
  await import("./visitor-monitor.mjs");
assert.equal(interval, 21600000);
let now = 0,
  again;
const starts = [];
await schedule(
  async () => {
    starts.push(now);
    now += 9000;
  },
  (fn, delay) => {
    again = fn;
    now += delay;
  },
  () => now,
);
for (let i = 0; i < 4; i++) await again();
assert.deepEqual(starts, [0, 21600000, 43200000, 64800000, 86400000]);
const start = Date.UTC(2026, 11, 30, 15),
  end = start + 2 * H;
const sample = {
  requestHostname: "www.tyuanwaterproof.com",
  requestPath: "/en/sbs/",
  requestMethod: "GET",
  httpStatus: 200,
  clientUserAgent: "Mozilla/5.0",
  timestamp: new Date(start).toISOString(),
};
const rows = [
  {},
  { requestPath: "/_astro/test.js" },
  { requestPath: "/api/foo" },
  { requestPath: "/visitor-dashboard/" },
  { requestPath: "/photo.jpg" },
  { requestHostname: "preview.invalid" },
  { clientUserAgent: "Googlebot" },
  { requestMethod: "POST" },
  { httpStatus: 404 },
].map((x) => ({ type: "request", data: { ...sample, ...x } }));
const summary = {
  type: "summary",
  recordsReturned: rows.length,
  pagination: { hasMore: false },
  excludedIntervals: [],
  timeRange: {
    start: new Date(start).toISOString(),
    end: new Date(end).toISOString(),
  },
};
const a = aggregate([...rows, summary], start, end);
assert.deepEqual(a, { "2026-12-30 23": [9, 1], "2026-12-31 00": [0, 0] });
assert.deepEqual(merge(a, a, end), a);
assert.deepEqual(merge(a, {}, end + 32 * 24 * H), {});
for (const invalid of [
  { pagination: { hasMore: true } },
  { excludedIntervals: [{}] },
  { recordsReturned: 123 },
])
  assert.throws(() =>
    aggregate([...rows, { ...summary, ...invalid }], start, end),
  );
assert.throws(() => quota(null, 100));
const prev = { hours: a, neon: { at: start, values: { storage: [10, 100] } } };
const fail = async () => {
  throw Error("private");
};
const next = await runCycle(
  prev,
  { logs: fail, neon: fail, vercel: async () => ({ cpu: [3, 4] }) },
  end,
);
assert.deepEqual(next.hours, a);
assert.equal(next.neon.at, start);
assert.equal(next.vercel.at, end);
assert.deepEqual(next.failed.sort(), ["logs", "neon"]);
assert(!JSON.stringify(next).includes("private"));
console.log(
  "PASS quota thresholds, request filters, coverage, overlap, retention, partial failure",
);
