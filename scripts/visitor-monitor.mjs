// Windows-only, outside the Astro bundle. No secrets or individual requests in snapshots.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import {
  readFile,
  writeFile,
  rename,
  readdir,
  mkdir,
  rm,
} from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
export const H = 3600000,
  interval = 6 * H;
const hour = (t) =>
  new Date(t + 8 * H).toISOString().slice(0, 13).replace("T", " ");
const home = join(process.env.LOCALAPPDATA || ".", "TianyuanUsage");
const snapshot = join(home, "visitor-monitor-v41.json");
const run = promisify(execFile);
const metrics = [
  "edge_requests",
  "fluid_cpu_duration",
  "fast_data_transfer",
  "fast_origin_transfer",
  "function_invocations",
  "fluid_duration",
];
export function quota(used, limit) {
  if (
    !Number.isFinite(used) ||
    used < 0 ||
    !Number.isFinite(limit) ||
    limit <= 0
  )
    throw Error("invalid quota");
  return [used, limit];
}
function candidate(r) {
  const path = r.requestPath?.split(/[?#]/)[0] || "";
  return (
    r.requestMethod === "GET" &&
    r.httpStatus === 200 &&
    /^(www\.)?tyuanwaterproof\.com$/i.test(r.requestHostname) &&
    path.startsWith("/") &&
    !/^\/(api|_astro|_next|_vercel|visitor-dashboard|admin|assets|images|fonts)(\/|$)/i.test(
      path,
    ) &&
    !/\.[^/]+\/?$/.test(path) &&
    !/bot|crawl|spider|preview|headless|lighthouse|curl\/|wget\/|python-requests|uptimerobot|facebookexternalhit/i.test(
      r.clientUserAgent || "",
    )
  );
}
export function aggregate(records, start, end) {
  const summary = records.at(-1);
  if (
    summary?.type !== "summary" ||
    summary.recordsReturned !== records.length - 1 ||
    summary.pagination?.hasMore !== false ||
    summary.excludedIntervals?.length !== 0 ||
    Date.parse(summary.timeRange.start) !== start ||
    Date.parse(summary.timeRange.end) !== end
  )
    throw Error("coverage");
  const out = {};
  for (let t = start; t < end; t += H) out[hour(t)] = [0, 0];
  for (const { type, data } of records.slice(0, -1)) {
    const t = Date.parse(data.timestamp);
    if (
      type !== "request" ||
      !(t >= start && t < end) ||
      typeof data.requestPath !== "string" ||
      typeof data.requestHostname !== "string"
    )
      throw Error("record");
    const slot = out[hour(t)];
    slot[0]++;
    if (candidate(data)) slot[1]++;
  }
  return out;
}
export function merge(old, fresh, now) {
  const cutoff = hour(now - 30 * 24 * H);
  return Object.fromEntries(
    Object.entries({ ...old, ...fresh })
      .filter(([k]) => k >= cutoff && k < hour(now))
      .sort(),
  );
}
export async function runCycle(prev, sources, now = Date.now()) {
  const out = {
    at: now,
    failed: [],
    hours: merge(prev.hours, {}, now),
    logsAt: prev.logsAt,
    neon: prev.neon,
    vercel: prev.vercel,
  };
  await Promise.all(
    ["logs", "neon", "vercel"].map(async (key) => {
      try {
        const values = await sources[key]();
        if (key === "logs") {
          out.hours = merge(prev.hours, values, now);
          out.logsAt = now;
        } else out[key] = { at: now, values };
      } catch {
        out.failed.push(key);
      }
    }),
  );
  return out;
}
async function cliPath() {
  const cache = join(process.env.LOCALAPPDATA, "npm-cache", "_npx");
  for (const entry of await readdir(cache)) {
    const base = join(cache, entry, "node_modules", "vercel");
    try {
      const pkg = JSON.parse(
        await readFile(join(base, "package.json"), "utf8"),
      );
      if (pkg.name === "vercel" && pkg.version === "69.12.0")
        return join(base, "dist", "vc.js");
    } catch {}
  }
  throw Error("CLI missing");
}
async function cli(...args) {
  const vc = await cliPath();
  const { stdout } = await run(
    process.execPath,
    [vc, ...args, "--scope", "cizz-s-projects", "--json", "--non-interactive"],
    {
      cwd: home,
      windowsHide: true,
      timeout: 90000,
      maxBuffer: 32 * 1024 * 1024,
      env: {
        ...process.env,
        CI: "1",
        VERCEL_TELEMETRY_DISABLED: "1",
        NO_UPDATE_NOTIFIER: "1",
      },
    },
  );
  return stdout;
}
async function vercel() {
  const result = JSON.parse(await cli("billing", "usage"));
  if (result.plan !== "hobby" || result.context !== "cizz-s-projects")
    throw Error("team");
  return Object.fromEntries(
    metrics.map((k) => {
      const row = result.allowances.find((x) => x.metric === k);
      return [k, quota(row.used, row.limit)];
    }),
  );
}
async function readCredential(name) {
  const shell = join(
    process.env.SystemRoot,
    "System32",
    "WindowsPowerShell",
    "v1.0",
    "powershell.exe",
  );
  const { stdout } = await run(
    shell,
    [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      "$ErrorActionPreference='Stop';$s=Get-Content -Raw -LiteralPath (Join-Path $env:LOCALAPPDATA $env:TY_CREDENTIAL) | ConvertTo-SecureString; [Console]::Write(([PSCredential]::new('local',$s)).GetNetworkCredential().Password)",
    ],
    {
      windowsHide: true,
      timeout: 15000,
      env: {
        ...process.env,
        TY_CREDENTIAL: join("TianyuanUsage", name + ".dpapi"),
        PSModulePath: join(
          process.env.SystemRoot,
          "System32",
          "WindowsPowerShell",
          "v1.0",
          "Modules",
        ),
      },
    },
  );
  return stdout;
}
async function neon() {
  const stdout = await readCredential("neon-project");
  if (!/^napi_[\w.-]+$/.test(stdout)) throw Error("auth");
  const get = async (suffix) => {
    const r = await fetch(
      "https://console.neon.tech/api/v2/projects/shy-union-62073278" + suffix,
      {
        headers: { Authorization: "Bearer " + stdout },
        redirect: "error",
        signal: AbortSignal.timeout(20000),
      },
    );
    if (!r.ok) throw Error("Neon");
    return r.json();
  };
  const { project: p } = await get("");
  if (p.name !== "tianyuan-visitor-dashboard") throw Error("project");
  const { branches, pagination } = await get("/branches");
  if (!branches.length || pagination?.cursor) throw Error("branches");
  // Free limits observed on this project's Vercel-managed plan (decimal units).
  return {
    compute: [quota(p.compute_time_seconds, 360000)[0] / 3600, 100],
    storage: quota(
      branches.reduce((n, b) => n + quota(b.logical_size, 1e9)[0], 0),
      1e9,
    ),
    transfer: quota(p.data_transfer_bytes, 5e9),
  };
}
async function logs(now) {
  const end = Math.floor((now - 5 * 60000) / H) * H;
  async function collect(start, stop) {
    const raw = await cli(
      "logs",
      "requests",
      "--project",
      "tianyuanwaterproof",
      "--environment",
      "production",
      "--since",
      new Date(start).toISOString(),
      "--until",
      new Date(stop).toISOString(),
      "--fields",
      "timestamp,requestHostname,requestMethod,httpStatus,requestPath,clientUserAgent",
      "--limit",
      "10000",
    );
    const rows = raw
      .trim()
      .split(/\r?\n/)
      .map((line) => JSON.parse(line));
    if (rows.at(-1)?.pagination?.hasMore && stop - start > H) {
      const mid = start + Math.floor((stop - start) / H / 2) * H;
      return { ...(await collect(start, mid)), ...(await collect(mid, stop)) };
    }
    return aggregate(rows, start, stop);
  }
  return collect(end - 10 * H, end);
}
async function publish(out) {
  const { createPrivateKey, sign } = await import("node:crypto");
  const key = createPrivateKey({
    key: Buffer.from(await readCredential("v41-upload"), "base64"),
    type: "pkcs8",
    format: "der",
  });
  const body = JSON.stringify(out);
  const signature = sign(null, Buffer.from(body), key).toString("base64");
  const response = await fetch(
    "https://www.tyuanwaterproof.com/api/visitor-monitor/",
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-ty-signature": signature,
      },
      body,
      redirect: "error",
      signal: AbortSignal.timeout(30000),
    },
  );
  if (!response.ok) throw Error("upload");
  const receipt = await response.json();
  if (receipt.at !== out.at || receipt.hours !== Object.keys(out.hours).length)
    throw Error("receipt");
  return receipt;
}
async function once() {
  await mkdir(home, { recursive: true });
  let prev = {};
  try {
    prev = JSON.parse(await readFile(snapshot, "utf8"));
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
  const now = Date.now();
  const out = await runCycle(
    prev,
    { logs: () => logs(now), neon, vercel },
    now,
  );
  const tmp = snapshot + "." + process.pid + ".tmp";
  try {
    await writeFile(tmp, JSON.stringify(out), { flag: "wx" });
    await rename(tmp, snapshot);
  } finally {
    await rm(tmp, { force: true });
  }
  console.log(
    new Date(now).toISOString(),
    "hours",
    Object.keys(out.hours).length,
    "failed",
    out.failed.join(",") || "none",
  );
  for (const key of ["vercel", "neon"])
    for (const [k, [v, max]] of Object.entries(out[key]?.values || {})) {
      if (v / max >= 0.6)
        console.warn("额度提醒", key, k, ((100 * v) / max).toFixed(1) + "%");
    }
  if (process.argv.includes("--publish")) {
    let receipt;
    try {
      receipt = await publish(out);
    } catch {
      console.error("汇总上传未确认");
    }
    await writeFile(
      join(home, "last-sync.json"),
      JSON.stringify({
        attempt: now,
        failed: out.failed,
        receipt: receipt ?? null,
      }),
    );
    if (!receipt) return false;
  }
  return out.failed.length === 0;
}
export async function schedule(task, wait = setTimeout, clock = Date.now) {
  const start = clock();
  try {
    await task();
  } finally {
    wait(
      () => schedule(task, wait, clock),
      Math.max(60000, start + interval - clock()),
    );
  }
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  if (
    process.platform !== "win32" ||
    process.env.VERCEL ||
    !process.env.LOCALAPPDATA
  )
    throw Error("Local Windows only");
  const watch = process.argv.includes("--watch");
  async function tick() {
    try {
      process.exitCode = (await once()) ? 0 : 1;
    } catch {
      console.error("本地快照读写失败");
      process.exitCode = 1;
    }
  }
  if (watch) await schedule(tick);
  else await tick();
}
