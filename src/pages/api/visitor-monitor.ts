import type { APIRoute } from "astro";
import { createPublicKey, verify } from "node:crypto";
import { database, headers } from "../../lib/visitor-dashboard";
export const prerender = false;
// Only the collector has the corresponding Windows-protected private key.
const uploadKey =
  "MCowBQYDK2VwAyEAJR8sQV9luIbTghT6TSMPPTQKTjbwNBDzwWcVlfQuJ9I=";
const key = createPublicKey({
  key: Buffer.from(uploadKey, "base64"),
  type: "spki",
  format: "der",
});
const only = (obj: unknown, fields: string[]) =>
  !!obj &&
  typeof obj === "object" &&
  !Array.isArray(obj) &&
  Object.keys(obj).every((k) => fields.includes(k));
const pair = (a: unknown) =>
  Array.isArray(a) &&
  a.length === 2 &&
  a.every((x) => Number.isFinite(x) && x >= 0);
function valid(data: any) {
  const now = Date.now();
  if (
    !only(data, ["at", "logsAt", "hours", "failed", "neon", "vercel"]) ||
    !Number.isSafeInteger(data.at) ||
    Math.abs(now - data.at) > 900000 ||
    !Array.isArray(data.failed) ||
    data.failed.length > 3 ||
    !data.failed.every(
      (s: unknown) =>
        ["logs", "neon", "vercel"].includes(String(s)) && typeof s === "string",
    ) ||
    !data.hours ||
    typeof data.hours !== "object" ||
    Array.isArray(data.hours) ||
    Object.keys(data.hours).length > 720
  )
    return false;
  const time = (t: number) => Number.isSafeInteger(t) && t > 0 && t <= data.at;
  if (data.logsAt != null && !time(data.logsAt)) return false;
  for (const [s, v] of Object.entries(data.hours)) {
    if (
      !/^\d{4}-\d\d-\d\d (?:[01]\d|2[0-3])$/.test(s) ||
      !Array.isArray(v) ||
      !pair(v) ||
      !v.every(Number.isSafeInteger) ||
      v[0] < v[1]
    )
      return false;
  }
  for (const [name, fields] of Object.entries({
    neon: ["compute", "storage", "transfer"],
    vercel: [
      "edge_requests",
      "fluid_cpu_duration",
      "fast_data_transfer",
      "fast_origin_transfer",
      "function_invocations",
      "fluid_duration",
    ],
  })) {
    const item = data[name];
    if (!item) continue;
    if (
      !only(item, ["at", "values"]) ||
      !time(item.at) ||
      !only(item.values, fields) ||
      !Object.values(item.values).every(
        (v) => Array.isArray(v) && pair(v) && v[1] > 0,
      )
    )
      return false;
  }
  return true;
}
export const POST: APIRoute = async ({ request }) => {
  const reject = (status: number) => new Response(null, { status, headers });
  const signature = request.headers.get("x-ty-signature") || "";
  if (!/^[A-Za-z0-9+/]{86}==$/.test(signature)) return reject(401);
  if (
    request.headers.get("content-type") !== "application/json" ||
    Number(request.headers.get("content-length")) > 49152
  )
    return reject(400);
  const raw = await request.text();
  if (
    raw.length > 49152 ||
    !verify(null, Buffer.from(raw), key, Buffer.from(signature, "base64"))
  )
    return reject(401);
  let data;
  try {
    data = JSON.parse(raw);
    if (!valid(data)) return reject(400);
  } catch {
    return reject(400);
  }
  const sql = database();
  if (!sql) return reject(503);
  try {
    const rows =
      await sql`INSERT INTO visitor_monitor_snapshot(singleton,captured_at,payload)
 VALUES(true,${data.at},${raw}::jsonb)
 ON CONFLICT(singleton) DO UPDATE SET captured_at=excluded.captured_at,payload=excluded.payload
 WHERE visitor_monitor_snapshot.captured_at < excluded.captured_at
 RETURNING captured_at, (SELECT count(*)::int FROM jsonb_object_keys(payload->'hours')) AS hours`;
    if (!rows.length) return reject(409);
    return Response.json(
      { at: Number(rows[0].captured_at), hours: rows[0].hours },
      { headers },
    );
  } catch {
    return reject(503);
  }
};
