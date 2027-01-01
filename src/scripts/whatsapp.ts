import {
  categories,
  compose,
  englishCategories,
  label,
  pageTopic,
} from "../lib/whatsapp.mjs";
import "../styles/whatsapp.css";

const all = (selector: string) =>
  Array.from(document.querySelectorAll<HTMLElement>(selector));
const select = (id: string) => document.querySelector<HTMLSelectElement>(id);
const choice = (id: string) => select(id)?.selectedOptions[0];
const value = (id: string) => choice(id)?.textContent?.trim() || "";
const lang = document.documentElement.lang.toLowerCase();
const t = (key: string) => label(key, lang);
const path = location.pathname.replace(/^\/(es|ar|vi|th|fr|pt-br)\//, "/");
const base = pageTopic(
  path,
  document.querySelector("h1")?.textContent || "",
  lang,
);
const catalog: Record<string, string> = JSON.parse(
  document.body.dataset.waCatalog || "{}",
);
const category = select("#productInterest");
const missingPage = document.querySelector<HTMLElement>("[data-missing-page]");
const quickItem = document.querySelector<HTMLInputElement>(
  '#quick-item input[type="checkbox"]',
);
const quickCategory = quickItem && select("#interested-product");
const quickIntent = quickItem && select("#quick-intent");
const filters = all("[data-category-filter]");
const selectedKeys = new Set<string>();
let explicitIntent = false;

let lastDraft = "";

function entry(link: HTMLElement) {
  if (link.dataset.waEntry) return link.dataset.waEntry;
  if (link.closest("#dock,.dock,.mr-dock")) return "dock";
  if (link.closest(".rail")) return "rail";
  if (link.closest("footer")) return "footer";
  return link.closest("nav:has([data-floating-quote])") ? "floating" : "page";
}

function context(link: HTMLElement) {
  // A 404 keeps the requested URL. Neither that slug nor its heading is a product.
  if (missingPage) {
    return {
      message: label("general", missingPage.dataset.recoveryLanguage || lang),
      topic: "",
      selectedGrade: "",
      slug: "",
      intent: "general",
      variant: "default",
    };
  }
  let { intent, topic } = base;
  let slug = path.match(/^\/(?:products|categories)\/([a-z0-9-]+)/)?.[1] || "";
  let details: string[] = [];
  const action = link.dataset.waAction;
  if (filters.length) {
    const active =
      filters.findIndex((b) => b.getAttribute("aria-pressed") === "true") - 1;
    slug = categories[active] || "";
    topic = slug
      ? lang === "en"
        ? englishCategories[active]
        : filters[active + 1].dataset.categoryLabel || ""
      : "";
    intent = slug ? "types" : "advice";
  }
  if (category) {
    const source = category.dataset.item || "";
    const original = document.querySelector<HTMLInputElement>("#inquiry-intent")?.value || "";
    const requested = /^request /i.test(original)
      ? /test|report/i.test(original)
        ? "test"
        : /install|guide/i.test(original)
          ? "guide"
          : "tds"
      : original;
    if (source && Object.hasOwn(catalog, source)) {
      slug = source;
      topic = catalog[source];
      intent = [
        "sample",
        "tds",
        "quote",
        "test",
        "oem",
        "guide",
        "advice",
      ].includes(requested)
        ? requested
        : "product";
    } else if (category.value) {
      const selected = category.selectedOptions[0]?.dataset.category || "other";
      const idx = categories.indexOf(selected);
      slug = idx >= 0 ? selected : "other";
      topic =
        lang === "en" && idx >= 0
          ? englishCategories[idx]
          : value("#productInterest");
      intent = requested === "Project advice" ? "advice" : "types";
    }
  }
  if (quickItem && quickCategory &&
      (!quickItem.checked || quickCategory.value !== quickItem.dataset.category)) {
    const selected = quickCategory.selectedOptions[0]?.dataset.category || "";
    const index = categories.indexOf(selected);
    slug = index >= 0 || selected === "other" ? selected : "";
    topic = !slug ? "" : lang === "en" && index >= 0 ? englishCategories[index] : value("#interested-product");
    intent = slug ? "types" : "advice";
  }
  if (link.dataset.waProduct) {
    slug = link.dataset.waProduct;
    details = [t("use") + ": " + base.topic];
    topic = Object.hasOwn(catalog, slug)
      ? catalog[slug]
      : link.dataset.waName || "";
    intent = "product";
  }
  if (document.querySelector("#coating-detail")) {
    const kind = select("#kind");
    if (kind && (explicitIntent || kind.selectedIndex > 0))
      intent =
        ["quote", "sample", "tds", "test", "oem", "advice"][
          kind.selectedIndex
        ] || "product";
    for (const el of all(".choice button[aria-pressed=true]")) {
      const group = el.closest<HTMLElement>(".choice")!;
      if (selectedKeys.has(group.dataset.key!))
        details.push(el.innerText.trim());
    }
    if (
      !selectedKeys.has("class") &&
      (select("#grade")?.selectedIndex || 0) > 0
    )
      details.push(value("#grade"));
  }
  if (document.querySelector("#metal-detail")) {
    const kind = choice("#mr-kind")?.dataset.kind;
    if (kind && (explicitIntent || kind !== "quote"))
      intent = kind === "detail" ? "advice" : kind;
    if (link.closest(".mr-cuts")) {
      intent = "advice";
      details.push(
        document
          .querySelector(".mr-cut:not([hidden]) h3")
          ?.textContent?.trim() || "",
      );
    } else if (select("#mr-node")?.selectedIndex)
      details.push(value("#mr-node"));
  }
  if (document.querySelector("#coatings #interest")) {
    const index = select("#interest")!.selectedIndex;
    const kind = select("#intent")!.selectedIndex;
    if (index > 0) {
      topic = value("#interest");
      slug =
        all("#coatings .product")
          [index - 1]?.querySelector<HTMLAnchorElement>("a.photo")
          ?.pathname.split("/")
          .at(-2) || "coating-" + index;
      intent = "product";
    }
    if (kind > 0 || explicitIntent)
      intent =
        ["quote", "advice", "oem", "distributor", "tds", "sample", "general"][
          kind
        ] || intent;
  }
  const grade = document.querySelector<HTMLSelectElement>('[data-inquiry-grade] select[name]');
  const picked = grade?.selectedOptions[0];
  const selectedGrade = slug && picked?.dataset.product === slug && !grade?.disabled
    ? picked.textContent?.trim() || "" : "";
  if (selectedGrade) details.push(selectedGrade);
  // Only a predefined purpose is shared. Form text and contact fields are private.
  if (quickIntent && slug && (quickIntent.value !== "quote" || link.closest("#inquiry"))) {
    intent = quickIntent.value;
  }
  if (action) intent = action;
  const detail = details.filter(Boolean).join(" · ");
  const message = compose(lang, intent, topic, detail);
  return {
    message,
    topic,
    selectedGrade,
    slug,
    intent,
    variant: detail ? "selected" : "default",
  };
}

const number = document
  .querySelector<HTMLAnchorElement>(
    'footer a[href*="wa.me/"],a[href^="https://wa.me/"]',
  )
  ?.href.split("?")[0];
function setLink(link: HTMLAnchorElement, origin: HTMLElement = link) {
  const info = context(origin);
  link.dataset.waTarget = [
    "wa",
    entry(origin),
    info.intent,
    info.slug,
    info.variant,
  ].join(":");
  const href = number + "?text=" + encodeURIComponent(info.message);
  if (link.href !== href) link.href = href;
  return info;
}
function add(
  host: Element,
  from: string,
  key: string,
  caption = t(key + "Link"),
) {
  const a = document.createElement("a");
  a.className = "wa-action";
  a.dataset.waEntry = from;
  if (key) a.dataset.waAction = key;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  a.textContent = caption + " ↗";
  host.append(a);
  setLink(a);
  return a;
}
for (const el of all("[data-wa-question]"))
  add(el, "question", el.dataset.waQuestion!);
for (const el of all("[data-wa-partners]"))
  for (const key of ["oem", "distributor", "profile"]) add(el, "partner", key);
for (const el of all("[data-wa-recommend]")) {
  const a = add(el, "recommend", "", "WhatsApp");
  a.dataset.waProduct = el.dataset.waRecommend!.split("/")[2];
  a.dataset.waName = el.previousElementSibling?.textContent?.trim();
}
const grid = document.querySelector("#product-grid");
let helpTitle: HTMLElement | undefined;
if (grid && filters.length) {
  const card = document.createElement("section");
  card.className = "wa-help";
  helpTitle = document.createElement("h3");
  const description = document.createElement("p");
  description.textContent = t("helpText");
  card.append(helpTitle, description);
  add(card, "selector", "advice", t("helpLink"));
  grid.after(card);
}
const links = Array.from(
  document.querySelectorAll<HTMLAnchorElement>('a[href^="https://wa.me/"]'),
).filter((a) => !a.closest("#whatsapp"));
function sync() {
  for (const a of links) if (a.hostname === "wa.me" && !a.dataset.puWa && a.dataset.waEntry !== "pu-guide") setLink(a);
  if (helpTitle) {
    const name = document.querySelector("#list-title")?.textContent?.trim();
    helpTitle.textContent = (name ? name + " · " : "") + t("help");
  }
}
document.addEventListener("change", (e) => {
  if (e.target instanceof Element && e.target.matches("#kind,#mr-kind,#intent"))
    explicitIntent = true;
  sync();
});
document.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) return;
  const button = event.target.closest<HTMLElement>("button,a");
  if (!button) return;
  if (
    button.matches("[data-ask],[data-intent],[data-spot],[data-floating-quote]")
  )
    explicitIntent = true;
  if (button.matches("#resetSpec")) selectedKeys.clear();
  const key = button.closest<HTMLElement>(".choice")?.dataset.key;
  if (key) selectedKeys.add(key);
  // Read the updated filter and option states after target handlers run.
  if (!button.matches('a[href^="https://wa.me/"]')) sync();
});
document.addEventListener("wa:sync", sync);
quickItem?.form?.addEventListener("reset", () => queueMicrotask(sync));
window.addEventListener("pageshow", sync);
sync();

// The coatings page already has an editable review dialog.
document.addEventListener("wa:draft", (event) => {
  const { button, draft, send } = (event as CustomEvent).detail;
  const { message } = setLink(send, button);
  const editedDraft = draft.value !== lastDraft ? draft.value : "";
  const fields = button.closest("#inquiry")
    ? ["Grade", "Quantity", "Destination"].map((k) =>
        document
          .querySelector<HTMLInputElement>('#inquiry [name="' + k + '"]')
          ?.value.trim(),
      )
    : [];
  const note = button.closest("#inquiry")
    ? document
        .querySelector<HTMLTextAreaElement>("#inquiry textarea")
        ?.value.trim()
    : "";
  const initial = [message, ...fields, note].filter(Boolean).join("\n");
  draft.value = editedDraft || initial;
  if (editedDraft || note || fields.some(Boolean))
    send.dataset.waTarget = send.dataset.waTarget.replace(/:[^:]*$/, ":edited");
  lastDraft = initial;
});

// A separate opt-in action is the only place where we read the contact draft.
const form = document.querySelector<HTMLFormElement>("#contact-form");
if (form && category) {
  const start = document.createElement("button");
  start.type = "button";
  start.className = "wa-action wa-continue";
  start.textContent = t("carry") + " ↗";
  form.append(start);
  const dialog = document.createElement("dialog");
  dialog.className = "wa-review";
  const note = document.createElement("p");
  note.textContent = t("notice");
  const draft = document.createElement("textarea");
  draft.setAttribute("aria-label", t("carry"));
  draft.dir = "auto";
  const cancel = document.createElement("button");
  cancel.textContent = t("cancel");
  cancel.onclick = () => dialog.close();
  dialog.append(note, draft, cancel);
  const open = add(dialog, "form", "", t("open"));
  document.body.append(dialog);
  const refresh = () => {
    open.href = number + "?text=" + encodeURIComponent(draft.value);
    open.dataset.waTarget = open.dataset.waTarget!.replace(
      /:[^:]*$/,
      ":edited",
    );
  };
  draft.oninput = refresh;
  start.onclick = () => {
    const info = setLink(open);
    const size = form
      .querySelector<HTMLInputElement>("#sizeQuantity")
      ?.value.trim();
    const message = form
      .querySelector<HTMLTextAreaElement>("#message")
      ?.value.trim();
    draft.value = [
      message
        ? info.topic
          ? t("item") + ": " + info.topic
          : ""
        : info.message,
      // The full template already includes the grade when there is no custom note.
      message ? info.selectedGrade : "",
      size ? t("size") + ": " + size : "",
      message,
    ]
      .filter(Boolean)
      .join("\n");
    if (size || message) refresh();
    dialog.showModal();
  };
  open.onclick = () => dialog.close();
  dialog.onclose = () => {
    draft.value = "";
    setLink(open);
  };
}
