import {
  combine,
  periodDays,
  normalizeDay,
  searchMetrics,
  trafficMetrics,
} from "./visitor-report.mjs";
export const sources = ["ga4", "gsc", "gmail"];
export const googleScopes = {
  ga4: "https://www.googleapis.com/auth/analytics.readonly",
  gsc: "https://www.googleapis.com/auth/webmasters.readonly",
  gmail: "https://www.googleapis.com/auth/gmail.readonly",
};
export function allowedTarget(source, value) {
  if (typeof value !== "string") return false;
  if (source === "ga4") return /^[1-9]\d{2,15}$/.test(value);
  if (source === "gsc")
    return [
      "sc-domain:tyuanwaterproof.com",
      "https://www.tyuanwaterproof.com/",
      "https://tyuanwaterproof.com/",
    ].includes(value);
  return source === "gmail" && value.length <= 254 && /^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(value);
}
function reportPath(source, raw) {
  if (typeof raw !== "string") return "";
  let path = raw.split(/[?#]/)[0];
  if (source === "gsc") {
    let url;
    try {
      url = new URL(raw);
    } catch {
      return "";
    }
    if (
      !["http:", "https:"].includes(url.protocol) ||
      !["www.tyuanwaterproof.com", "tyuanwaterproof.com"].includes(url.host)
    )
      return "";
    path = url.pathname;
  }
  if (!/^\/(?!\/)[a-z0-9_./~-]{0,299}$/i.test(path) || path.includes("..")) return "";
  return path;
}
// Request independent site totals. The page list is not the source of the headline numbers.
export async function collectReport(source, target, { from, to }, request) {
  if (!allowedTarget(source, target) || source === "gmail") throw new Error("target");
  const ga = source === "ga4";
  const url = ga
    ? "https://analyticsdata.googleapis.com/v1beta/properties/" + target + ":runReport"
    : "https://www.googleapis.com/webmasters/v3/sites/" +
      encodeURIComponent(target) +
      "/searchAnalytics/query";
  const flags = new Set();
  const dates = new Map(
    periodDays(from, to).map((date) => [date, { date, metrics: null, groups: new Map() }]),
  );
  let zone = ga ? "" : "America/Los_Angeles";
  async function read(detail) {
    const dimensions = ["date", ...(detail ? [ga ? "landingPage" : "page"] : [])];
    const limit = 10000;
    let offset = 0;
    while (true) {
      const response = await request(
        url,
        ga
          ? {
              dimensions: dimensions.map((name) => ({ name })),
              metrics: ["sessions", "engagedSessions", "screenPageViews"].map((name) => ({ name })),
              dateRanges: [{ startDate: from, endDate: to }],
              limit: String(limit),
              offset: String(offset),
              orderBys: dimensions.map((dimensionName) => ({ dimension: { dimensionName } })),
            }
          : {
              startDate: from,
              endDate: to,
              dimensions,
              type: "web",
              dataState: "final",
              rowLimit: limit,
              startRow: offset,
            },
      );
      if (!response || typeof response !== "object" || response.error) throw new Error("provider");
      const meta = response.metadata || {};
      if (ga) {
        if (meta.timeZone) {
          if (zone && zone !== meta.timeZone) throw new Error("timezone");
          zone = meta.timeZone;
        }
        if (meta.subjectToThresholding) flags.add("threshold");
        if (meta.samplingMetadatas?.length) flags.add("sampled");
        if (meta.dataLossFromOtherRow) flags.add("other");
        if (meta.schemaRestrictionResponse?.activeMetricRestrictions?.length) flags.add("restricted");
      }
      const rows = response.rows || [];
      if (!Array.isArray(rows) || rows.length > limit) throw new Error("rows");
      for (const item of rows) {
        const keys = ga ? item.dimensionValues.map((v) => v.value) : item.keys;
        const row = dates.get(normalizeDay(keys[0]));
        if (!row) throw new Error("range");
        const metrics = ga
          ? trafficMetrics(...item.metricValues.map((v) => v.value))
          : searchMetrics(item.clicks, item.impressions, item.position);
        if (!detail) {
          if (row.metrics) throw new Error("duplicate-date");
          row.metrics = metrics;
        } else {
          const path = reportPath(source, keys[1]);
          if (!path) {
            flags.add("omitted");
            continue;
          }
          const items = row.groups.get(path) || [];
          items.push(metrics);
          row.groups.set(path, items);
        }
      }
      offset += rows.length;
      if (ga && response.rowCount != null) {
        if (offset >= Number(response.rowCount)) break;
        if (!rows.length) throw new Error("truncated");
      } else if (rows.length < limit) break;
      if (offset >= 50000) {
        flags.add("limited");
        break;
      }
    }
  }
  await read(false);
  await read(true);
  if (!zone) flags.add("timezone");
  return [...dates.values()].map(({ date, metrics, groups }) => ({
    date,
    metrics,
    zone,
    pages: Array.from(groups, ([path, items]) => ({ path, ...combine(source, items) })),
    flags: [...flags],
  }));
}

const gmail = "https://gmail.googleapis.com/gmail/v1/users/me";
const identifier = /\bTY-[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}\b/gi;
function plainParts(part, depth = 0) {
  if (!part || part.filename || depth > 6 || part.body?.attachmentId) return [];
  if (/^multipart\//i.test(part.mimeType))
    return (part.parts || []).flatMap((p) => plainParts(p, depth + 1));
  if (
    !/^text\/(?:plain|html)$/i.test(part.mimeType) ||
    !part.body?.data ||
    part.body.data.length > 300000
  )
    return [];
  const text = Buffer.from(part.body.data, "base64url").toString("utf8");
  return [
    part.mimeType === "text/html"
      ? text.replace(/<[^>]{1,1000}>/g, " ").replace(/&nbsp;|&#160;/gi, " ")
      : text,
  ];
}
function senderAddress(value) {
  const cleaned = value.trim().match(/^(?:[^<>,;]*<([^<>]+)>|([\w.+-]+@[\w.-]+))$/);
  const address = (cleaned?.[1] || cleaned?.[2] || "").toLowerCase();
  return /^[\w.+-]+@[\w.-]+$/.test(address) ? address : "";
}
export function verifyReceipt(mail, event) {
  const labels = mail?.labelIds;
  if (!Array.isArray(labels) || labels.some((v) => ["TRASH", "DRAFT", "SENT", "CHAT"].includes(v)))
    return null;
  const delta = Number(mail.internalDate) - Date.parse(event.received_at);
  if (!Number.isFinite(delta) || delta < -300000 || delta > 7 * 86400000) return null;
  const headers = mail.payload?.headers || [];
  const values = (name) =>
    headers.filter((h) => h.name.toLowerCase() === name).map((h) => String(h.value));
  const first = (name) => values(name)[0] || "";
  if (
    values("from").length !== 1 ||
    values("subject").length > 1 ||
    first("in-reply-to") ||
    first("references") ||
    /^(?:re|fw|fwd|回复|转发)\s*[:：]/i.test(first("subject").trim())
  )
    return null;
  const sender = senderAddress(first("from"));
  const auth = first("authentication-results").toLowerCase();
  if (!sender || !/^mx\.google\.com\s*;/.test(auth)) return null;
  const domain = sender.split("@")[1];
  const alignedDKIM = auth
    .split(";")
    .some((x) => /^\s*dkim=pass\b/.test(x) && x.match(/\bheader\.[id]=@?([\w.-]+)/)?.[1] === domain);
  const alignedDMARC = auth
    .split(";")
    .some((x) => /^\s*dmarc=pass\b/.test(x) && x.match(/\bheader\.from=([\w.-]+)/)?.[1] === domain);
  const subject = first("subject").trim();
  const ref = "ty-" + event.id.toLowerCase();
  const texts = plainParts(mail.payload);
  const ids = new Set(
    [subject, ...texts].flatMap((s) => s.match(identifier) || []).map((v) => v.toLowerCase()),
  );
  if (ids.size !== 1 || !ids.has(ref)) return null;
  if (event.kind === "form") {
    if (sender !== "noreply@formspree.io" || !alignedDKIM) return null;
    if (
      !texts.some((text) =>
        new RegExp("(?:^|\\s)Inquiry\\s+Reference\\s*:?\\s*" + ref + "(?=\\s|$)", "i").test(text),
      )
    )
      return null;
  } else if (event.kind === "email") {
    if (!alignedDKIM && !alignedDMARC) return null;
    if (
      !subject.toLowerCase().endsWith("[" + ref + "]") ||
      sender.endsWith("@tyuanwaterproof.com") ||
      /^(?:mailer-daemon|postmaster|no-?reply)@/i.test(sender) ||
      !["", "no"].includes(first("auto-submitted").toLowerCase())
    )
      return null;
    if (
      !values("to").some((v) =>
        v.split(",").some((x) => senderAddress(x) === "sales@tyuanwaterproof.com"),
      )
    )
      return null;
  } else return null;
  return labels.includes("SPAM") ? "filtered" : "received";
}
export function selectReceipts(events, messages) {
  const unique = new Map(messages.map((m) => [m.id, m]));
  return events.map((event) => {
    const results = [...unique.values()].map((m) => verifyReceipt(m, event)).filter(Boolean);
    return { id: event.id, result: results.length > 1 ? "ambiguous" : results[0] || "unmatched" };
  });
}
// Restrict the search to pending references. Never return or persist a message body, subject or Gmail ID.
export async function readMessages(events, request) {
  const checks = [];
  for (let i = 0; i < events.length; i += 12) {
    const batch = events.slice(i, i + 12);
    const query =
      "in:anywhere -in:trash -in:sent -in:drafts {" +
      batch.map((e) => '"TY-' + e.id + '"').join(" ") +
      "}";
    const ids = new Set();
    let next = "",
      page = 0;
    do {
      const params = new URLSearchParams({ q: query, includeSpamTrash: "true", maxResults: "50" });
      if (next) params.set("pageToken", next);
      const data = await request(gmail + "/messages?" + params);
      for (const item of data.messages || []) {
        if (!/^[a-zA-Z0-9_-]{1,96}$/.test(item.id)) throw new Error("mail-id");
        ids.add(item.id);
      }
      next = data.nextPageToken;
      if (++page > 4 || ids.size > 60) throw new Error("mail-limit");
    } while (next);
    const messages = [],
      list = [...ids];
    for (let j = 0; j < list.length; j += 5) {
      messages.push(
        ...(await Promise.all(
          list.slice(j, j + 5).map((id) => request(gmail + "/messages/" + id + "?format=full")),
        )),
      );
    }
    checks.push(...selectReceipts(batch, messages));
  }
  return checks;
}
