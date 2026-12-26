import { campaignTag } from "../lib/visitor-campaign";

function allowed() {
  try {
    return localStorage.getItem("ty-analytics-off") !== "1";
  } catch {
    return true;
  }
}
if (
  allowed() &&
  import.meta.env.PUBLIC_VISITOR_DASHBOARD === "true" &&
  navigator.doNotTrack !== "1" &&
  !(
    "globalPrivacyControl" in navigator &&
    navigator.globalPrivacyControl === true
  )
) {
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
        stored?.id && now - stored.at < 30 * 60_000
          ? stored.id
          : crypto.randomUUID(),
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
    visitor = stored?.until > Date.now() ? stored.id : crypto.randomUUID();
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

  function track(kind: Kind, target = "", id = crypto.randomUUID()) {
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
    const body = JSON.stringify({
      visitor,
      id,
      session: session(),
      kind,
      target,
      path: location.pathname,
      source,
      channel,
      title,
      ...tags,
    });
    const blob = new Blob([body], { type: "application/json" });
    if (!navigator.sendBeacon?.("/api/visitor-events/", blob)) {
      void fetch("/api/visitor-events/", {
        method: "POST",
        body: blob,
        keepalive: true,
      }).catch(() => {});
    }
  }

  let pageId = crypto.randomUUID(),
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
    const data = JSON.stringify({
      id: pageId,
      session: pageSession,
      kind: "metrics",
      seconds: Math.floor(seconds),
      depth,
      specs,
      signals,
      image,
    });
    if (data === last) return;
    last = data;
    const body = new Blob([data], { type: "application/json" });
    if (!navigator.sendBeacon?.("/api/visitor-events/", body))
      void fetch("/api/visitor-events/", {
        method: "POST",
        keepalive: true,
        body,
      }).catch(() => {});
  }
  function wake() {
    if (Date.now() - active > 30 * 60000) {
      flush();
      const fresh = session();
      if (fresh !== pageSession) {
        pageSession = fresh;
        pageId = crypto.randomUUID();
        specTicks = packTicks = signals = 0;
        seconds = depth = 0;
        specs = image = false;
        track("page", "", pageId);
      }
    }
    active = Date.now();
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
  setInterval(flush, 20000);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) flush();
    else wake();
  });
  window.addEventListener("pagehide", flush);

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
      const id = crypto.randomUUID();
      const reference = "TY-" + id;
      const originalHref = control.getAttribute("href")!;
      const key = "subject";
      const originalText = link.searchParams.get(key);
      link.searchParams.set(
        key,
        originalText
          ? originalText + " [" + reference + "]"
          : "[" + reference + "]",
      );
      // Mail clients may interpret plus signs literally in a mailto subject.
      link.search = link.search.replace(/\+/g, "%20");
      control.href = link.href;
      track(kind, "", id);
      setTimeout(() => {
        if (control.href === link.href)
          control.setAttribute("href", originalHref);
      }, 0);
    },
    true,
  );
}
