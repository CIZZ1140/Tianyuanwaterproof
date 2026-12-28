// Dashboard-driven catch-up. The database enforces cadence even across multiple open tabs.
export function watchSync(update) {
  let checking = false;
  const check = async () => {
    if (document.hidden || checking) return;
    checking = true;
    try {
      const endpoint = "/api/visitor-sync/";
      const status = await fetch(endpoint, { cache: "no-store", signal: AbortSignal.timeout(10000) });
      if (status.status === 401) {
        location.replace("/visitor-dashboard/login/");
        return;
      }
      if (!status.ok) return update(null, []);
      const data = await status.json(),
        runs = [];
      update(data, runs);
      if (!data.configured || !data.sources.some((s) => s.connected)) return;
      for (let i = 0; i < 3 && !document.hidden; i++) {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "auto" }),
          signal: AbortSignal.timeout(36000),
        });
        if (!res.ok) break;
        const result = await res.json();
        if (!["ok", "error"].includes(result.state)) break;
        runs.push(result);
      }
      if (runs.length) {
        const fresh = await fetch(endpoint, { cache: "no-store", signal: AbortSignal.timeout(10000) });
        update(fresh.ok ? await fresh.json() : null, runs);
      }
    } catch {
      update(null, []);
    } finally {
      checking = false;
    }
  };
  check();
  let last = Date.now();
  setInterval(() => {
    last = Date.now();
    check();
  }, 10 * 60000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && Date.now() - last > 60000) {
      last = Date.now();
      check();
    }
  });
}
