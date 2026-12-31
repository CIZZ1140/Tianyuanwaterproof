// Fixed, same-origin destination. Never store form fields or clipboard data.
const prefix = "ty-q41:",
  ttl = 86400000,
  endpoint = "/api/visitor-events/";
const pending = new Map<string, Job>();
type Payload = {
  id: string;
  kind: string;
  session: string;
  [name: string]: unknown;
};
type Job = {
  data: Payload;
  at: number;
  tries: number;
  due: number;
  busy?: boolean;
  timer?: number;
};

export function uuid() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  return Array.from(
    bytes,
    (b, i) =>
      ([4, 6, 8, 10].includes(i) ? "-" : "") + b.toString(16).padStart(2, "0"),
  ).join("");
}
export function allowed() {
  if (
    navigator.doNotTrack === "1" ||
    ("globalPrivacyControl" in navigator &&
      navigator.globalPrivacyControl === true)
  )
    return false;
  try {
    return localStorage.getItem("ty-analytics-off") !== "1";
  } catch {
    return true;
  }
}
function keys() {
  try {
    return Object.keys(localStorage).filter((k) => k.startsWith(prefix));
  } catch {
    return [];
  }
}
function drop(key: string, job: Job) {
  clearTimeout(job.timer);
  if (pending.get(key) !== job) return;
  pending.delete(key);
  if (job.data.kind !== "metrics")
    try {
      localStorage.removeItem(key);
    } catch {}
}
export function clearDelivery() {
  for (const [key, job] of pending) drop(key, job);
  for (const key of keys())
    try {
      localStorage.removeItem(key);
    } catch {}
}
function persist(key: string, job: Job) {
  if (job.data.kind === "metrics") return;
  const { data, at, tries, due } = job;
  try {
    localStorage.setItem(key, JSON.stringify({ data, at, tries, due }));
  } catch {}
}
function schedule(key: string, job: Job) {
  clearTimeout(job.timer);
  job.timer = window.setTimeout(
    () => send(key, job),
    Math.max(0, job.due - Date.now()),
  );
}
async function send(key: string, job: Job) {
  if (!allowed()) return clearDelivery();
  if (job.busy || pending.get(key) !== job) return;
  if (Date.now() - job.at >= ttl) return drop(key, job);
  if (job.due > Date.now()) return schedule(key, job);
  if (navigator.onLine === false) {
    clearTimeout(job.timer);
    job.timer = window.setTimeout(
      () => drop(key, job),
      Math.max(0, job.at + ttl - Date.now()),
    );
    return;
  }
  const { data } = job;
  const parent = pending.get(prefix + data.id);
  if (data.kind === "metrics" && parent && !document.hidden) {
    job.due = Math.max(Date.now() + 500, parent.due + 150);
    return schedule(key, job);
  }
  job.busy = true;
  const controller =
    typeof AbortController === "function" ? new AbortController() : undefined;
  const timeout = window.setTimeout(() => controller?.abort(), 10000);
  let retryAfter = 0;
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...data, v: 41, at: job.at, retries: job.tries }),
      keepalive: true,
      signal: controller?.signal,
      credentials: "omit",
    });
    if (res.status === 204) return drop(key, job); // opt-out or legacy server
    if (res.ok) {
      const ack = await res.json();
      if (
        ack.id === data.id &&
        ["updated", "saved", "duplicate"].includes(ack.result)
      )
        return drop(key, job);
    } else if (res.status === 429 || res.status === 503) {
      const h = res.headers.get("Retry-After");
      if (h)
        retryAfter = Number.isFinite(+h)
          ? Number(h) * 1000
          : Date.parse(h) - Date.now() || 0;
    } else if (
      res.status < 500 &&
      res.status !== 408 &&
      !(res.status === 409 && data.kind === "metrics")
    )
      return drop(key, job);
  } catch {
    /* temporary network failure or interrupted response */
  } finally {
    clearTimeout(timeout);
    job.busy = false;
  }
  if (pending.get(key) !== job) return;
  if (!allowed()) return clearDelivery();
  if (job.tries >= 3) return drop(key, job);
  const delay = Math.max(
    retryAfter,
    [2000, 10000, 60000][job.tries] + Math.random() * 500,
  );
  job.due = Date.now() + delay;
  if (job.due >= job.at + ttl) return drop(key, job);
  job.tries++;
  persist(key, job);
  schedule(key, job);
}
export function deliver(data: Payload) {
  if (!allowed()) return clearDelivery();
  const key = prefix + data.id + (data.kind === "metrics" ? ":m" : "");
  const previous = pending.get(key);
  if (previous) clearTimeout(previous.timer);
  const job = { data, at: Date.now(), tries: 0, due: 0 };
  pending.set(key, job);
  while (pending.size > 50) {
    const entries = [...pending];
    const [old, item] =
      entries.find(([, j]) => ["click", "metrics"].includes(j.data.kind)) ||
      entries[0];
    drop(old, item);
  }
  if (pending.has(key)) {
    persist(key, job);
    void send(key, job);
  }
}
export function resumeDelivery() {
  if (!allowed()) return clearDelivery();
  for (const key of keys()) {
    if (pending.has(key)) continue;
    try {
      const job: Job = JSON.parse(localStorage.getItem(key) || "null");
      if (
        !job ||
        !job.data ||
        key !== prefix + job.data.id ||
        !["click", "page", "form", "email", "whatsapp"].includes(
          job.data.kind,
        ) ||
        !Number.isSafeInteger(job.at) ||
        job.at > Date.now() ||
        Date.now() - job.at >= ttl ||
        !Number.isInteger(job.tries) ||
        job.tries < 0 ||
        job.tries > 3 ||
        !Number.isFinite(job.due) ||
        job.due >= job.at + ttl ||
        pending.size >= 50
      ) {
        localStorage.removeItem(key);
        continue;
      }
      // A short lease avoids resending another tab's in-flight request.
      if (!job.due) {
        job.due = job.at + 12000;
        job.tries = 1;
      }

      pending.set(key, job);
      schedule(key, job);
    } catch {
      try {
        localStorage.removeItem(key);
      } catch {}
    }
  }
}
export function startDelivery() {
  resumeDelivery();
  window.addEventListener("storage", (e) => {
    if (!allowed()) return clearDelivery();
    if (e.key?.startsWith(prefix) && !e.newValue) {
      const job = pending.get(e.key);
      if (job) {
        clearTimeout(job.timer);
        pending.delete(e.key);
      }
    }
  });
  window.addEventListener("online", () => {
    if (!allowed()) return clearDelivery();
    for (const [k, j] of pending) if (j.due <= Date.now()) void send(k, j);
    resumeDelivery();
  });
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) resumeDelivery();
  });
  window.addEventListener("ty-privacy-off", clearDelivery);
}
