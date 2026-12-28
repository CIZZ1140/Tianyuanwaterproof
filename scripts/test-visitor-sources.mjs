import { strict as assert } from "node:assert";
import { randomUUID } from "node:crypto";
import {
  collectReport,
  verifyReceipt,
  readMessages,
  allowedTarget,
  selectReceipts,
} from "../src/lib/visitor-google.mjs";
import { summarize, parseExport, periodDays } from "../src/lib/visitor-report.mjs";

const ga = "123456789",
  site = "sc-domain:tyuanwaterproof.com";
for (const [source, target] of [
  ["ga4", "G-ABCD"],
  ["ga4", "123/invalid"],
  ["gsc", "https://tyuanwaterproof.com.attacker.test/"],
  ["gsc", "sc-domain:example.test"],
  ["gmail", "wrong"],
  ["oauth", ""],
])
  assert.equal(allowedTarget(source, target), false);
assert.ok(allowedTarget("gsc", site));
assert.ok(allowedTarget("ga4", ga));
assert.ok(allowedTarget("gmail", "team@example.org"));
assert.deepEqual(periodDays("2026-12-31", "2027-01-02"), ["2026-12-31", "2027-01-01", "2027-01-02"]);
assert.throws(() => periodDays("2027-02-29", "2027-03-01"));
const range = { from: "2026-12-01", to: "2026-12-03" };
let calls = 0;
const gaRows = await collectReport("ga4", ga, range, async (url, request) => {
  assert.equal(url, "https://analyticsdata.googleapis.com/v1beta/properties/123456789:runReport");
  assert.deepEqual(request.dateRanges, [{ startDate: range.from, endDate: range.to }]);
  assert.deepEqual(
    request.metrics.map((m) => m.name),
    ["sessions", "engagedSessions", "screenPageViews"],
  );
  const pages = request.dimensions.length > 1;
  if (pages) assert.equal(request.dimensions[1].name, "landingPage");
  calls++;
  return {
    rowCount: 2,
    metadata: { timeZone: "Asia/Shanghai", subjectToThresholding: pages },
    rows: [
      {
        dimensionValues: [{ value: "20261201" }, { value: "/es/contact/?email=hidden" }],
        metricValues: [{ value: "8" }, { value: "3" }, { value: "19" }],
      },
      {
        dimensionValues: [{ value: "20261202" }, { value: "(not set)" }],
        metricValues: [{ value: "0" }, { value: "0" }, { value: "0" }],
      },
    ],
  };
});
assert.equal(calls, 2);
assert.equal(gaRows.length, 3);
assert.equal(gaRows[1].metrics.sessions, 0);
assert.equal(gaRows[2].metrics, null);
assert.equal(gaRows[0].pages[0].path, "/es/contact/");
assert.ok(!JSON.stringify(gaRows).includes("hidden"));
assert.equal(gaRows[0].zone, "Asia/Shanghai");
assert.ok(gaRows[0].flags.includes("threshold"));
const gscRows = await collectReport("gsc", site, range, async (url, request) => {
  assert.ok(url.includes("sites/sc-domain%3Atyuanwaterproof.com/searchAnalytics/query"));
  assert.equal(request.dataState, "final");
  assert.equal(request.type, "web");
  if (request.dimensions.length === 1)
    return {
      rows: [
        { keys: [range.from], clicks: 4, impressions: 10, position: 8 },
        { keys: ["2026-12-02"], clicks: 1, impressions: 90, position: 18 },
      ],
    };
  return {
    rows: [
      {
        keys: [range.from, "https://www.tyuanwaterproof.com/contact/?kw=private"],
        clicks: 2,
        impressions: 5,
        position: 9,
      },
      {
        keys: [range.from, "https://www.tyuanwaterproof.com/contact/"],
        clicks: 1,
        impressions: 15,
        position: 13,
      },
      { keys: [range.from, "https://bad.example/contact/"], clicks: 2, impressions: 12, position: 30 },
    ],
  };
});
const agg = summarize("gsc", gscRows, range);
assert.equal(agg.metrics.position, 17);
assert.equal(agg.metrics.ctr, 0.05);
assert.equal(agg.days, 2);
assert.equal(agg.total, 3);
assert.equal(agg.complete, false);
assert.equal(agg.pages[0].position, 12);
assert.equal(agg.pages[0].clicks, 3);
assert.equal(agg.pages[0].days, 1);
assert.ok(!JSON.stringify(agg).includes("private"));
assert.equal(agg.trend[2].metrics, null);
assert.equal(summarize("ga4", [], range).metrics, null);
assert.equal(summarize("ga4", gaRows, range).metrics.engagementRate, 0.375);
// Independent site totals may be complete even when a landing page is "(not set)".
const singleDay = { from: range.from, to: range.from };
const partialPages = [{ ...gaRows[0], flags: ["omitted", "limited"] }];
assert.equal(summarize("ga4", partialPages, singleDay).complete, true);
assert.equal(summarize("ga4", partialPages, singleDay, "/es/contact/").complete, false);
assert.deepEqual(summarize("ga4", partialPages, singleDay).flags, ["omitted", "limited"]);
for (const flag of ["stale", "restricted", "timezone", "threshold", "sampled", "other"])
  assert.equal(summarize("ga4", [{ ...gaRows[0], flags: [flag] }], singleDay).complete, false);
assert.equal(summarize("ga4", partialPages, range).complete, false);
await assert.rejects(
  collectReport("gsc", site, range, async () => ({
    rows: [{ keys: ["2026-02-30"], clicks: 1, impressions: 5 }],
  })),
);
await assert.rejects(collectReport("ga4", ga, range, async () => ({ rowCount: 2, rows: [] })));
const original =
  '\uFEFF日期,点击次数,展示,点击率,排名\r\n2026-12-01,0,"1,002",0%,27.2\r\n2026-12-02,3,15,20%,9.8\r\n';
const imported = parseExport(original);
assert.equal(imported.source, "gsc");
assert.equal(imported.rows[0].metrics.impressions, 1002);
assert.equal(
  parseExport("# GA4\nDate,Sessions,Engaged sessions,Views\n20261201,8,3,19").rows[0].metrics.views,
  19,
);
assert.throws(() => parseExport(original + "2026-12-02,3,15,20%,10"));
assert.throws(() => parseExport("日期,点击次数,展示,排名\n2026-12-01,abc,0,0"));
console.log(
  "PASS GA4 + GSC provider contracts, site restrictions, null vs zero, weighted position, exact page matching, local CSV validation",
);

const now = Date.parse("2026-12-09T04:12:00Z");
const form = { id: randomUUID(), kind: "form", received_at: new Date(now).toISOString() };
const email = { ...form, id: randomUUID(), kind: "email" };
const mail = ({
  id = form.id,
  kind = "form",
  auth = true,
  labels = ["INBOX"],
  to = "sales@tyuanwaterproof.com",
  subject = "",
  body = "Inquiry Reference:\r\nTY-" + id,
  at = now + 5000,
  from,
  extra = [],
} = {}) => ({
  id: randomUUID().replaceAll("-", ""),
  internalDate: String(at),
  labelIds: labels,
  payload: {
    mimeType: "multipart/alternative",
    headers: [
      {
        name: "From",
        value: from || (kind === "form" ? "Formspree <noreply@formspree.io>" : "sales@buyer.example"),
      },
      { name: "To", value: to },
      {
        name: "Subject",
        value: subject || (kind === "form" ? "New submission" : "Offer [TY-" + id + "]"),
      },
      {
        name: "Authentication-Results",
        value: auth
          ? "mx.google.com; dkim=pass header.i=@" +
            (kind === "form" ? "formspree.io" : "buyer.example") +
            " header.s=mail; dmarc=pass header.from=buyer.example"
          : "mx.google.com; dkim=fail header.i=@formspree.io",
      },
      ...extra,
    ],
    parts: [{ mimeType: "text/plain", body: { data: Buffer.from(body).toString("base64url") } }],
  },
});
assert.equal(verifyReceipt(mail(), form), "received");
assert.equal(verifyReceipt(mail({ labels: ["SPAM"] }), form), "filtered");
const direct = { id: email.id, kind: "email", body: "hello" };
assert.equal(verifyReceipt(mail(direct), email), "received");
for (const opts of [
  { auth: false },
  { id: randomUUID() },
  { from: "noreply@formspree.io.evil.test" },
  { labels: ["SENT"] },
  { labels: ["TRASH"] },
  { labels: ["DRAFT"] },
  { at: now - 7200000 },
  { at: now + 9 * 86400000 },
  { body: "not a reference TY-" + form.id },
  { body: "Inquiry Reference: TY-" + form.id + "\nTY-" + email.id },
  { extra: [{ name: "In-Reply-To", value: "foo" }] },
])
  assert.equal(verifyReceipt(mail(opts), form), null, JSON.stringify(opts));
assert.equal(verifyReceipt(mail({ ...direct, to: "info@example.org" }), email), null);
assert.equal(verifyReceipt(mail({ ...direct, auth: false }), email), null);
assert.equal(verifyReceipt(mail({ ...direct, subject: "Re: [TY-" + email.id + "]" }), email), null);
assert.equal(verifyReceipt(mail(), { ...form, kind: "whatsapp" }), null);
assert.equal(selectReceipts([form], [mail(), mail()])[0].result, "ambiguous");
const m = mail();
assert.equal(selectReceipts([form], [m, m])[0].result, "received");
let list = 0;
const checks = await readMessages([form, email], async (url) => {
  const u = new URL(url);
  assert.equal(u.hostname, "gmail.googleapis.com");
  if (u.pathname.endsWith("/messages")) {
    assert.ok(u.searchParams.get("q").includes("TY-" + form.id));
    assert.equal(u.searchParams.get("includeSpamTrash"), "true");
    return ++list === 1 ? { messages: [{ id: m.id }], nextPageToken: "abc" } : { messages: [] };
  }
  assert.equal(u.searchParams.get("format"), "full");
  return m;
});
assert.equal(list, 2);
assert.deepEqual(checks, [
  { id: form.id, result: "received" },
  { id: email.id, result: "unmatched" },
]);
assert.ok(!JSON.stringify(checks).includes(m.id));
console.log(
  "PASS exact receipt matching, authentication, spam, sent/drafts, wrong channel/time, ambiguity, pagination and data minimization",
);
