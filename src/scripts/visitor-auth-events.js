// A non-secret signal only. Server-side authorization is checked separately on each request.
const key = "ty-dashboard-session-changed";
export function announceChange() {
  try {
    localStorage.setItem(key, crypto.randomUUID());
  } catch {
    if ("BroadcastChannel" in window) {
      const channel = new BroadcastChannel(key);
      channel.postMessage("changed");
      channel.close();
    }
  }
}
export function guardOtherTabs() {
  let switching = false;
  const replace = () => {
    if (switching) return;
    switching = true;
    document.body.replaceChildren();
    location.replace("/visitor-dashboard/");
  };
  window.addEventListener("storage", (e) => {
    if (e.key === key) replace();
  });
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) replace();
  });
  if ("BroadcastChannel" in window) {
    const channel = new BroadcastChannel(key);
    channel.onmessage = replace;
    window.addEventListener("pagehide", () => channel.close(), { once: true });
  }
}
