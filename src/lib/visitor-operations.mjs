// The admin API accepts only these business fields. Never persist submitted buyer data.
const date = (v) =>
  typeof v === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  Number.isFinite(Date.parse(v)) &&
  new Date(v).toISOString().slice(0, 10) === v;
const path = (v) =>
  typeof v === "string" && /^\/(?!\/)[a-z0-9_./%~-]{0,299}$/i.test(v);
const money = (v) =>
  typeof v === "string" && (!v || /^(0|[1-9]\d{0,11})(\.\d{1,2})?$/.test(v));
const plain = (v, n) =>
  typeof v === "string" && v.length <= n && !/[\x00-\x1f]/.test(v);
const optional = (v, check) => v === "" || check(v);
export function validCase(d, id, pattern) {
  if (
    !d ||
    !["pending", "received", "missing", "filtered"].includes(d.receipt) ||
    !["review", "valid", "quoted", "won", "invalid", "lost"].includes(
      d.stage,
    ) ||
    ![
      "USD",
      "EUR",
      "CNY",
      "GBP",
      "AUD",
      "CAD",
      "AED",
      "INR",
      "VND",
      "THB",
      "BRL",
      "SAR",
      "MXN",
    ].includes(d.currency) ||
    !optional(d.review, date) ||
    !optional(d.next, date) ||
    !optional(d.product, path) ||
    !plain(d.note, 240) ||
    !plain(d.owner, 32) ||
    !plain(d.reason, 100) ||
    !money(d.quote) ||
    !money(d.paid) ||
    !plain(d.parent, 36) ||
    !Object.keys(d).every((k) =>
      [
        "receipt",
        "stage",
        "currency",
        "review",
        "next",
        "product",
        "note",
        "owner",
        "reason",
        "quote",
        "paid",
        "parent",
      ].includes(k),
    )
  )
    return false;
  if (d.receipt === "missing" && !d.review) return false;
  if (d.receipt === "received" && d.review) return false;
  if (
    d.parent &&
    (!pattern.test(d.parent) ||
      d.parent.toLowerCase() === id.toLowerCase() ||
      d.stage !== "review" ||
      d.quote ||
      d.paid ||
      d.next ||
      d.product ||
      d.reason)
  )
    return false;
  if (["invalid", "lost"].includes(d.stage) && !d.reason.trim()) return false;
  if (
    ["valid", "quoted", "won", "lost"].includes(d.stage) &&
    !["received", "filtered"].includes(d.receipt)
  )
    return false;
  if (d.paid && d.stage !== "won") return false;
  if (d.quote && !["quoted", "won", "lost"].includes(d.stage)) return false;
  return true;
}
export function validSeo(d) {
  const count = (v) =>
    v === "" || (typeof v === "string" && /^\d{1,12}$/.test(v));
  return (
    !!d &&
    path(d.path) &&
    plain(d.before, 240) &&
    plain(d.after, 240) &&
    !!d.after.trim() &&
    plain(d.version, 80) &&
    plain(d.note, 320) &&
    plain(d.source, 120) &&
    [d.launched, d.indexed, d.from, d.to].every((v) => optional(v, date)) &&
    (!d.indexed || (!!d.launched && d.indexed >= d.launched)) &&
    [
      d.clicks,
      d.impressions,
      d.inquiries,
      d.deals === undefined ? "" : d.deals,
    ].every(count) &&
    (d.position === undefined ||
      d.position === "" ||
      (typeof d.position === "string" &&
        /^\d{1,6}(?:\.\d{1,8})?$/.test(d.position))) &&
    ((!d.from &&
      !d.to &&
      !d.clicks &&
      !d.impressions &&
      !d.inquiries &&
      !d.deals &&
      !d.position) ||
      (!!d.from && !!d.to && d.from <= d.to && !!d.source.trim())) &&
    Object.keys(d).every((k) =>
      [
        "path",
        "before",
        "after",
        "version",
        "note",
        "source",
        "launched",
        "indexed",
        "from",
        "to",
        "clicks",
        "impressions",
        "inquiries",
        "position",
        "deals",
      ].includes(k),
    )
  );
}
