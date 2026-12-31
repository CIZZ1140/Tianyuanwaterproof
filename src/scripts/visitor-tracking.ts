import { campaignTag } from "../lib/visitor-campaign";

import {
  allowed,
  clearDelivery,
  deliver,
  startDelivery,
  uuid,
} from "./visitor-delivery";
if (import.meta.env.PUBLIC_VISITOR_DASHBOARD === "true" && !allowed())
  clearDelivery();
if (allowed() && import.meta.env.PUBLIC_VISITOR_DASHBOARD === "true") {
  startDelivery();
  type Kind = "page" | "click" | "whatsapp" | "email" | "form";

  let current: { id: string; at: number } | undefined;
  function session() {
    let stored = current;
    try {
      const raw = localStorage.getItem("tianyuan-visitor");
      if (raw) stored = JSON.parse(raw);
    } catch {}
    const now = Date.now();
    current = {
      id:
        stored?.id &&
        /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(
          stored.id,
        ) &&
        now >= stored.at &&
        now - stored.at < 30 * 60_000
          ? stored.id
          : uuid(),
      at: now,
    };
    try {
      localStorage.setItem("tianyuan-visitor", JSON.stringify(current));
    } catch {}
    return current.id;
  }

  let visitor = "";
  try {
    const stored = JSON.parse(localStorage.getItem("ty-browser-v2") || "null");
    visitor = stored?.until > Date.now() ? stored.id : uuid();
    if (visitor !== stored?.id)
      localStorage.setItem(
        "ty-browser-v2",
        JSON.stringify({ id: visitor, until: Date.now() + 90 * 86400000 }),
      );
  } catch {}
  const referrer = document.referrer ? new URL(document.referrer) : null;
  const params = new URLSearchParams(location.search);
  const internal = referrer?.origin === location.origin;
  const source = referrer && !internal ? referrer.hostname : "";
  const channel =
    params.has("gclid") ||
    /^(cpc|ppc|paid)/i.test(params.get("utm_medium") || "")
      ? "paid"
      : internal
        ? "internal"
        : /(^|\.)(google\.[a-z.]+|bing\.com|baidu\.com|duckduckgo\.com)$/.test(
              source,
            )
          ? "search"
          : source
            ? "referral"
            : "direct";

  function track(kind: Kind, target = "", id = uuid()) {
    if (!allowed()) return;
    const title = kind === "page" ? document.title.slice(0, 160) : "";
    const tags =
      kind === "page"
        ? {
            utmSource: campaignTag(params.get("utm_source")),
            utmMedium: campaignTag(params.get("utm_medium")),
            utmCampaign: campaignTag(params.get("utm_campaign")),
          }
        : {};
    if (kind !== "page") wake();
    deliver({
      visitor,
      id,
      session: pageSession,
      kind,
      target,
      path: location.pathname,
      source,
      channel,
      title,
      ...tags,
    });
  }

  let pageId = uuid(),
    pageSession = session(),
    signals = 0,
    seconds = 0,
    depth = 0,
    specs = false,
    image = false;
  track("page", "", pageId);
  let active = Date.now(),
    tick = active,
    last = "";
  function measure() {
    const now = Date.now();
    if (document.visibilityState === "visible") {
      if (now - active < 30000) seconds += Math.min(2, (now - tick) / 1000);
      const height = document.documentElement.scrollHeight;
      if (height > innerHeight)
        depth = Math.max(
          depth,
          Math.min(100, Math.round((100 * (scrollY + innerHeight)) / height)),
        );
    }
    tick = now;
  }
  function flush() {
    if (!allowed()) return;
    const snapshot = {
      id: pageId,
      session: pageSession,
      kind: "metrics",
      seconds: Math.floor(seconds),
      depth,
      specs,
      signals,
      image,
    };
    const data = JSON.stringify(snapshot);
    if (data === last) return;
    last = data;
    deliver(snapshot);
  }
  let touched = Date.now();
  function wake() {
    if (!allowed()) return clearDelivery();
    const now = Date.now();
    if (now - touched >= 15000 || now - active >= 1800000) {
      const fresh = session();
      touched = now;
      if (fresh !== pageSession) {
        flush();
        pageSession = fresh;
        pageId = uuid();
        specTicks = packTicks = signals = seconds = depth = 0;
        specs = image = false;
        last = "";
        tick = now;
        track("page", "", pageId);
      }
    }
    active = now;
  }
  for (const name of ["scroll", "pointerdown", "keydown", "touchstart"])
    window.addEventListener(name, wake, { passive: true, capture: true });
  document.addEventListener(
    "click",
    (e) => {
      if (
        e.target instanceof Element &&
        e.target.closest("main img, [data-gallery] img")
      )
        image = true;
    },
    true,
  );
  let specTicks = 0,
    packTicks = 0;
  // Per page flags. Observe fixed controls only, never field values.
  const quoteSelector =
    '[data-ask="Quote" i],[data-intent="quote"],[data-request="quote"],a[href*="intent=quote"],#applyCount';
  const dataSelector =
    '[data-ask="Technical data"],[data-ask="Test report"],[data-intent="tds"],[data-intent="test"],[data-request="tds"]';
  function signal(bit: number) {
    if (signals & bit || !allowed()) return;
    signals |= bit;
    flush();
  }
  if ("IntersectionObserver" in window) {
    const visible = new Set<Element>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.intersectionRatio >= 0.5) visible.add(entry.target);
          else visible.delete(entry.target);
        }
        if (visible.size && !document.hidden) signals |= 1;
      },
      { threshold: [0, 0.5] },
    );
    document
      .querySelectorAll(quoteSelector)
      .forEach((el) => observer.observe(el));
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && visible.size) signals |= 1;
    });
  }
  document.addEventListener(
    "input",
    (e) => {
      if (
        e.isTrusted &&
        e.target instanceof Element &&
        e.target.closest("form[data-ajax]") &&
        e.target.matches(
          'input:not([type="hidden"]):not([name="_gotcha"]),textarea,select',
        )
      )
        signal(2);
    },
    true,
  );
  document.addEventListener(
    "playing",
    (e) => {
      if (e.target instanceof HTMLVideoElement && !e.target.autoplay) signal(8);
    },
    true,
  );
  window.addEventListener("tianyuan:form-error", () => signal(32));
  window.addEventListener("tianyuan:form-attempt", () => signal(64));
  setInterval(() => {
    measure();
    if (!(signals & 4) && !document.hidden && Date.now() - active < 30000) {
      const pack = document
        .querySelector("#oem,section#packaging,#packing")
        ?.getBoundingClientRect();
      packTicks =
        pack && pack.bottom > 60 && pack.top < innerHeight - 60
          ? packTicks + 1
          : 0;
      if (packTicks >= 3) signals |= 4;
    } else packTicks = 0;
    if (!specs && !document.hidden && Date.now() - active < 30000) {
      const box = document
        .querySelector(
          "#specs, #specifications, #technical-specifications, main table",
        )
        ?.getBoundingClientRect();
      specTicks =
        box && box.bottom > 60 && box.top < innerHeight - 60
          ? specTicks + 1
          : 0;
      if (specTicks >= 3) specs = true;
    }
  }, 1000);
  // No selection text or clipboard contents are read.
  document.addEventListener("copy", (event) => {
    if (
      !event.isTrusted ||
      !allowed() ||
      (event.target instanceof Element &&
        event.target.closest("input,textarea,[contenteditable]"))
    )
      return;
    const selection = document.getSelection();
    if (!selection || selection.isCollapsed || selection.rangeCount !== 1)
      return;
    const node = selection.getRangeAt(0).commonAncestorContainer;
    const el = node instanceof Element ? node : node.parentElement;
    const contact = el?.closest<HTMLElement>(
      '[data-public-copy],a[href^="mailto:"],a[href^="tel:"]',
    );
    if (!contact || contact.closest("form,[contenteditable]")) return;
    const href = contact.getAttribute("href") || "";
    const kind =
      contact.dataset.publicCopy ||
      (href.startsWith("mailto:")
        ? "email"
        : href.startsWith("tel:")
          ? "phone"
          : "whatsapp");
    if (["phone", "email", "address", "whatsapp"].includes(kind))
      track("click", "copy-" + kind);
  });
  setTimeout(() => {
    if (!document.hidden && !last) flush();
  }, 5000);
  setInterval(flush, 20000);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      measure();
      flush();
    } else wake();
  });
  window.addEventListener("pagehide", () => {
    measure();
    flush();
  });

  window.addEventListener("tianyuan:form-success", (event) => {
    const reference = (event as CustomEvent).detail?.reference;
    track("form", "", reference);
  });
  document.addEventListener(
    "click",
    (event) => {
      if (!(event.target instanceof Element)) return;
      const control = event.target.closest('a[href], button, [role="button"]');
      if (
        event.target.closest(
          "#launch,.studio button,.studio canvas,[data-scene],.v-canvas",
        )
      )
        signal(16);
      if (!control) return;
      if (control.matches(quoteSelector)) return track("click", "quote");
      if (control.matches(dataSelector)) return track("click", "tds");
      if (
        control.matches(
          '[data-ask="Sample"],[data-intent="sample"],[data-request="sample"]',
        )
      )
        return track("click", "sample");
      if (!(control instanceof HTMLAnchorElement)) {
        const label = (control.getAttribute("aria-label") || "").toLowerCase();
        track(
          "click",
          /language|语言/.test(label)
            ? "language"
            : /menu|菜单/.test(label)
              ? "menu"
              : "button",
        );
        return;
      }
      const link = new URL(control.href, location.href);
      const kind =
        link.protocol === "mailto:"
          ? "email"
          : link.hostname === "wa.me" || link.hostname === "api.whatsapp.com"
            ? "whatsapp"
            : null;
      if (!kind) {
        let target = "external";
        if (link.origin === location.origin) {
          const intent = link.searchParams.get("intent");
          target =
            link.pathname.endsWith("/contact/") &&
            (intent === "quote" || intent === "tds")
              ? intent
              : control.hasAttribute("download") ||
                  /\.pdf$/i.test(link.pathname)
                ? "download:" + link.pathname
                : link.pathname === location.pathname && link.hash
                  ? link.hash
                  : link.pathname;
        } else if (
          control.hasAttribute("download") ||
          /\.pdf$/i.test(link.pathname)
        ) {
          target = "download";
        }
        track("click", target);
        return;
      }

      if (kind === "whatsapp") {
        track(kind, control.dataset.waTarget || "");
        return;
      }
      // Keep the event ID internal. Never rewrite the buyer’s mailto link.
      track(kind);
    },
    true,
  );
}
