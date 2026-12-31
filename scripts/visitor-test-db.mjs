// Isolated PostgreSQL + Astro endpoint tests. Never connects to Neon.
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { randomBytes } from "node:crypto";
import { createServer } from "vite";
import assert from "node:assert/strict";
export async function fixture(monitorTestKey) {
  const { PGlite } = await import(
    process.env.VISITOR_TEST_PGLITE
      ? pathToFileURL(process.env.VISITOR_TEST_PGLITE).href
      : "@electric-sql/pglite"
  );
  const db = new PGlite();
  const admin = randomBytes(26).toString("hex");
  for (const k of Object.keys(process.env)) if (/^VISITOR_|^VERCEL/.test(k)) delete process.env[k];
  process.env.VISITOR_DASHBOARD_PASSWORD = admin;
  for (let i = 0; i < 2; i++) {
    for (const version of ["dashboard", "v2", "operations", "workspace"]) {
      const source = await readFile(new URL("./visitor-" + version + ".sql", import.meta.url), "utf8");
      for (const stmt of source
        .split(";")
        .map((s) => s.trim())
        .filter(Boolean))
        await db.exec(stmt);
    }
  }
  const sql = (parts, ...args) => {
    const stmt = parts.reduce((s, v, i) => s + "$" + i + v);
    async function run(c) {
      try {
        return (await c.query(stmt, args)).rows;
      } catch (e) {
        console.error(e.message, stmt.slice(0, 100));
        throw e;
      }
    }
    return { run, then: (a, b) => run(db).then(a, b) };
  };
  sql.transaction = (list) =>
    db.transaction(async (tx) => {
      const data = [];
      for (const q of list) data.push(await q.run(tx));
      return data;
    });
  globalThis.__testVisitorSql = sql;
  const vite = await createServer({
    configFile: false,
    define: { "import.meta.env.PUBLIC_VISITOR_DASHBOARD": '"true"' },
    envFile: false,
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    appType: "custom",
    optimizeDeps: { noDiscovery: true },
    plugins: [
      {
        name: "isolated-sql",
        enforce: "pre",
        transform(src, id) {
          if (monitorTestKey && id.endsWith("/pages/api/visitor-monitor.ts"))
            return src.replace(/const uploadKey\s*=\s*"[^"]+"/, 'const uploadKey = '+JSON.stringify(monitorTestKey));
          if (id.endsWith("/lib/visitor-dashboard.ts")) {
            const changed = src.replace(
              "return url ? neon(url) : null;",
              "return globalThis.__testVisitorSql;",
            );
            assert.notEqual(changed, src);
            return changed;
          }
        },
      },
    ],
  });
  const load = (name) => vite.ssrLoadModule("/src/" + name);
  const origin = "https://localhost:4455";
  async function call(route, cookie = "", body, originHeader = origin, extraHeaders = {}) {
    const url = new URL("/api/visitor-" + route, origin);
    const handler = await load("pages" + url.pathname.replace(/\/$/, "") + ".ts");
    const method = body === undefined ? "GET" : "POST";
    const request = new Request(url, {
      method,
      headers: { cookie, origin: originHeader, "content-type": "application/json", ...extraHeaders },
      body: JSON.stringify(body),
    });
    const response = await handler[method]({ request, url });
    const content = await response.text();
    return {
      status: response.status,
      data: content ? JSON.parse(content) : null,
      cookie: response.headers.get("set-cookie")?.split(";")[0],
      headers: response.headers,
    };
  }
  async function login(username = "dashboard", password = admin) {
    const r = await call("session", "", { action: "login", username, password });
    assert.equal(r.status, 204);
    assert.ok(r.cookie);
    return r.cookie;
  }
  return {
    db,
    sql,
    call,
    login,
    load,
    origin,
    close: async () => {
      await vite.close();
      await db.close();
      delete globalThis.__testVisitorSql;
    },
  };
}
