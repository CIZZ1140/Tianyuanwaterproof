import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { validCase, validSeo } from "../src/lib/visitor-operations.mjs";

const id = randomUUID(),
  dup = randomUUID();
const uuid = /^[a-f0-9-]{36}$/i;
const dashboard = {
  console,
  Date,
  eventLabels: { whatsapp: "WhatsApp", email: "邮件", form: "表单" },
  product: () => 0,
  products: ["TPO"],
  score: () => 0,
  done: (r) => r.contactEvents.some((e) => dashboard.receivedEvent(e)),
};
vm.createContext(dashboard);
for (const name of ["operations", "intelligence", "growth", "reports"]) {
  vm.runInContext(
    readFileSync(
      new URL("../src/scripts/visitor-" + name + ".js", import.meta.url),
      "utf8",
    ),
    dashboard,
  );
}
const { empty, seo, save, receivedEvent, count } = vm.runInContext(
  `({
  empty:defaultDeal,seo:seoDefaults,save:(id,data)=>cases.set(id,{id,data}),
  receivedEvent:received,count:(events)=>dealIDs(events).size
})`,
  dashboard,
);
dashboard.receivedEvent = receivedEvent;
const check = (changes) => validCase({ ...empty, ...changes }, id, uuid);
assert.equal(check({}), true);
assert.equal(check({ stage: "valid" }), false);
assert.equal(check({ receipt: "missing" }), false);
assert.equal(check({ receipt: "missing", review: "2026-02-29" }), false);
assert.equal(check({ receipt: "missing", review: "2028-02-29" }), true);
assert.equal(check({ stage: "won", receipt: "received", paid: "-1" }), false);
assert.equal(check({ stage: "invalid", reason: "" }), false);
assert.equal(check({ stage: "invalid", reason: "测试" }), true);
assert.equal(
  check({ stage: "won", receipt: "filtered", paid: "1234.56" }),
  true,
);
assert.equal(check({ parent: id }), false);
assert.equal(check({ email: "qa@example.invalid" }), false);
const page = {
  day: "2026-12-11",
  kind: "page",
  id: randomUUID(),
  path: "/products/tpo/",
  seconds: 25,
};
const form = {
  day: "2026-12-12",
  kind: "form",
  path: "/contact/",
  id,
  confirmed_at: null,
};
const click = { ...form, id: dup, kind: "whatsapp" };
const session = {
  first: page,
  last: click,
  events: [page, form, click],
  contactEvents: [form, click],
};
assert.equal(receivedEvent(form), false);
assert.equal(count([form, click]), 0);
const prior = dashboard.inPeriod(session, ["2026-12-11", "2026-12-11"]);
assert.equal(prior.contactEvents.length, 0);
assert.equal(prior.a, 25);
const current = dashboard.inPeriod(session, ["2026-12-12", "2026-12-12"]);
assert.equal(current.views.length, 0);
assert.equal(current.a, null);
assert.equal(current.contactEvents.length, 2);
save(id, { ...empty, receipt: "received", stage: "valid" });
save(dup, { ...empty, parent: id });
assert.equal(receivedEvent(form), true);
assert.equal(receivedEvent(click), false);
assert.equal(count([form, click, click]), 1);
assert.equal(
  dashboard.channel({ first: { source: "chatgpt.com" } }),
  "AI 引荐",
);
assert.equal(
  dashboard.channel({ first: { source: "chatgpt.com", channel: "paid" } }),
  "广告",
);
assert.equal(
  dashboard.channel({ first: { channel: "direct" } }),
  "直接 / 无引荐",
);
assert.equal(
  vm.runInContext("productPath", dashboard)("/pt-br/products/tpo/"),
  "/products/tpo/",
);
const record = {
  ...seo,
  path: "/products/tpo/",
  after: "TPO",
  launched: "2026-12-19",
};
assert.equal(validSeo(record), true);
assert.equal(validSeo({ ...record, clicks: "0" }), false);
assert.equal(
  validSeo({
    ...record,
    clicks: "0",
    source: "GSC",
    from: "2026-12-10",
    to: "2026-12-24",
  }),
  true,
);
assert.equal(validSeo({ ...record, indexed: "2026-12-18" }), false);
assert.deepEqual(Array.from(vm.runInContext("reviewPlan", dashboard)(record)), [
  "2026-12-26",
  "2027-01-16",
  "2027-03-19",
]);
const [imported] = dashboard.mapLedger({
  records: [
    {
      url: "/",
      name: "Home",
      metricPeriod: ["2026-11-01", "2026-11-30"],
      impressions: null,
      clicks: 0,
    },
  ],
});
assert.equal(imported.impressions, "");
assert.equal(imported.clicks, "0");
Object.assign(dashboard, {
  rows: [session],
  F: {},
  hideBot: false,
  hideIn: false,
  firstDay: "2026-12-11",
  loadedFrom: "2026-12-06",
  loadedTo: "2026-12-13",
  clipped: false,
  match: () => true,
  test: (r, k) => k === 0 || (k === 7 && r.contactEvents.length > 0),
});
const chart = dashboard.buildTrend("2026-12-07", "2026-12-13");
assert.equal(chart.length, 7);
assert.equal(chart[0].values[0], null);
assert.equal(chart[4].values[0], 1);
assert.equal(chart[4].values[4], 0);
assert.equal(chart[5].values[0], 1);
assert.equal(chart[5].values[4], 1);
assert.equal(chart[6].values[0], 0);
assert.equal(dashboard.buildTrend("2026-12-13", "2026-12-13").length, 7);
assert.equal(dashboard.buildTrend("2026-09-15", "2026-12-13").length, 90);
assert.equal(dashboard.buildTrend("2020-12-13", "2026-12-13").length, 366);
// Offline desktop exports contain a JSON block, a script, and optional browser-saved reviews.
const productUrl =
  "https://www.tyuanwaterproof.com/products/sbs-bitumen-waterproofing-membrane-manufacturer/";
const archive = (review, url = productUrl) =>
  '<p>2026/11/14 – 12/11</p><script type="application/json" id="seed">' +
  JSON.stringify([[["Example", url, 33, 0, 4.5]], { [url]: review }]) +
  '</script><script>throw Error("ty-seo-v1:")</script>';
const [baseline, later] = dashboard.desktopRecords(
  archive({
    launch: "2026-12-14",
    indexed: "2026-12-22",
    im: "34",
    cl: "1",
    lead: "0",
    deal: "",
    pos: "3.4",
  }),
);
assert.equal(validSeo(baseline), true);
assert.equal(validSeo(later), true);
assert.equal(baseline.clicks, "0");
assert.equal(baseline.inquiries, "");
assert.match(baseline.before, /-25°C/);
assert.match(baseline.after, /3mm/);
assert.equal(later.inquiries, "0");
assert.equal(later.deals, "");
assert.equal(later.position, "3.4");
assert.equal(later.from, "2026-12-23");
assert.equal(later.to, "2027-01-19");
assert.equal(validSeo({ ...later, position: "-7" }), false);
assert.equal(validSeo({ ...later, deals: "1.5" }), false);
assert.throws(() =>
  dashboard.desktopRecords(
    archive({}, "https://example.invalid/products/alternate/"),
  ),
);
assert.throws(() =>
  dashboard.desktopRecords(archive({ indexed: "2026-12-14" })),
);
assert.throws(() => dashboard.desktopRecords(archive({ cl: "0" })));
assert.throws(() =>
  dashboard.desktopRecords(archive({ launch: "2026-02-29" })),
);
assert.throws(() =>
  dashboard.desktopRecords(archive({}).replace("11/14", "10/14")),
);
const [unverified] = dashboard.desktopRecords(archive({}));
assert.equal(unverified.launched, "");
assert.equal(unverified.before, "");
console.log(
  "Visitor operations: validation, deduplication, date boundaries, acquisition and SEO passed",
);
