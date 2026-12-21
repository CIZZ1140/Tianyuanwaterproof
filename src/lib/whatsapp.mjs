import copy from "../i18n/whatsapp.json" with { type: "json" };

export const languages = ["en", "es", "fr", "pt-br", "ar", "vi", "th"];
export const categories = [
  "bitumen-membranes",
  "polymer-membranes",
  "asphalt-shingles",
  "waterproof-tapes",
  "waterproof-coatings",
  "geosynthetics",
  "roofing-accessories",
];
export const englishCategories = [
  "bituminous waterproofing membranes",
  "synthetic waterproofing membranes",
  "asphalt shingles",
  "waterproof tapes",
  "waterproof coatings",
  "geosynthetics",
  "roofing accessories",
];
export const intents = [
  "general",
  "home",
  "product",
  "types",
  "advice",
  "application",
  "technical",
  "about",
  "profile",
  "distributor",
  "oem",
  "sample",
  "moq",
  "lead",
  "test",
  "guide",
  "quote",
  "tds",
  "read",
  "compare",
  "article",
  "issue",
];
export const entries = [
  "floating",
  "footer",
  "dock",
  "page",
  "question",
  "partner",
  "form",
  "recommend",
  "selector",
  "draft",
  "rail",
];
export function label(key, lang) {
  return copy[key]?.[languages.indexOf(lang)] || copy[key]?.[0] || "";
}
export function cleanTitle(raw, lang) {
  const name = raw
    .replace(/\s+/g, " ")
    .trim()
    .split(/\s+\|\s+/)[0]
    .replace(
      /^(?:fabricante de |fabricant de |مصنّع |مصنع |nhà sản xuất |ผู้ผลิต)/iu,
      "",
    )
    .replace(/\s+(?:manufacturer|supplier|factory|wholesale)$/i, "")
    .trim();
  return lang === "en"
    ? name.replace(/\b[A-Z][a-z]+/g, (w) => w.toLowerCase())
    : name;
}
export function pageTopic(path, heading, lang) {
  const [page, slug] = path.split("/").filter(Boolean);
  const t = (key) => label(key, lang);
  const name = cleanTitle(heading, lang);
  let topic = "",
    intent = "general";
  if (!page) intent = "home";
  if (page === "about") intent = "about";
  if (page === "technical") intent = "technical";
  if (page === "products") {
    intent = slug ? "product" : "advice";
    if (slug)
      topic = slug.startsWith("pre-applied-hdpe")
        ? t("hdpe")
        : slug.startsWith("sbs-")
          ? t("sbs")
          : name;
  }
  if (page === "categories") {
    intent = slug ? "types" : "advice";
    if (slug)
      topic =
        lang === "en"
          ? englishCategories[categories.indexOf(slug)] || name
          : name;
  }
  if (page === "applications") {
    intent = slug ? "application" : "advice";
    if (slug) topic = slug === "industrial-building" ? t("industrial") : name;
  }
  if (page === "blog" && slug && slug !== "page") {
    topic =
      slug === "tpo-walkway-pad-selection-guide"
        ? t("pads")
        : heading
            .trim()
            .split(/[:：|]/)[0]
            .trim()
            .replace(/[?？.]+$/, "");
    intent = /-vs-|comparison/.test(slug)
      ? "compare"
      : /bubbles|leak|repair/.test(slug)
        ? "issue"
        : /price|cost/.test(slug)
          ? "product"
          : /installation|how-to-apply/.test(slug)
            ? "guide"
            : /selection|procurement|reinforcement/.test(slug)
              ? "read"
              : "article";
    if (slug.includes("price-index") || slug.includes("market-analysis")) {
      intent = "product";
      topic = slug.includes("sbs") ? t("sbs") : label("bitumen", lang);
    }
    if (lang === "en" && slug.startsWith("how-many-rolls"))
      topic = "SBS roll loading quantities";
    if (lang === "en" && slug.startsWith("how-to-read"))
      topic = "SBS membrane data sheets";
  }
  return { intent, topic };
}
export function compose(lang, intent, topic = "", detail = "") {
  let text = label(intent, lang);
  if (!text || (!topic && text.includes("@"))) return label("general", lang);
  if (text.includes("@")) text = text.replace("@", () => topic);
  else if (topic) text += "\n" + label("item", lang) + ": " + topic;
  return detail ? text + "\n" + detail : text;
}

// Only controlled codes enter the visitor log. Never store a draft, form field or query string.
export function validTarget(value) {
  const [prefix, entry, intent, slug, variant, ...extra] = value.split(":");
  return (
    prefix === "wa" &&
    entries.includes(entry) &&
    intents.includes(intent) &&
    /^[a-z0-9-]{0,100}$/.test(slug) &&
    ["default", "edited", "selected"].includes(variant) &&
    !extra.length
  );
}
export function describeTarget(value) {
  if (!validTarget(value)) return "历史点击 · 未记录文案";
  const [, entry, intent, slug, variant] = value.split(":");
  const names = [
    "悬浮按钮",
    "页脚",
    "手机底栏",
    "页面按钮",
    "问题下方",
    "合作入口",
    "表单接续",
    "推荐产品",
    "选型区",
    "草稿",
    "产品侧栏",
  ];
  return [
    names[entries.indexOf(entry)],
    copy[intent][7],
    slug,
    variant === "edited"
      ? "自填草稿，正文未记录"
      : variant === "selected"
        ? "已选择参数"
        : "",
  ]
    .filter(Boolean)
    .join(" · ");
}
