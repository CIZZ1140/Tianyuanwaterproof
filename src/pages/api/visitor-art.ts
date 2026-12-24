import type { APIRoute } from "astro";
import { createHash } from "node:crypto";
import { authorize } from "../../lib/dashboard-session";
import { database, headers, sameOrigin } from "../../lib/visitor-dashboard";
export const prerender = false;
// Only the four approved, immutable files can be imported. No general file hosting.
const assets = new Map([
  [
    "mini",
    {
      digest:
        "931b04f578516a98993564d043201ea1342f83aa294adc96eaf3f2cf0354ad02",
      type: "image/png",
    },
  ],
  [
    "lily",
    {
      digest:
        "8b1056c84a272cbd4fd3ab76dd31089cc6c2f3724a445bd05db39161347002ac",
      type: "image/png",
    },
  ],
  [
    "cloud",
    {
      digest:
        "b07ceb1fff42d1c36a1854d93b4dff204c340f43e26a85bbb2a6d0625d23a7cc",
      type: "image/png",
    },
  ],
  [
    "avatar",
    {
      digest:
        "7a621540cfb772f03515435fc1653289f06c25560ce07853bdd9a063dbb5d401",
      type: "image/gif",
    },
  ],
]);
const empty = (status: number) => new Response(null, { status, headers });
export const GET: APIRoute = async ({ url, request }) => {
  const denied = await authorize(request);
  if (denied) return denied;
  const sql = database(),
    asset = assets.get(url.searchParams.get("name") || "");
  if (!asset) return empty(404);
  if (!sql) return empty(503);
  const [row] =
    await sql`SELECT content FROM dashboard_art WHERE digest=${asset.digest}`;
  if (!row) return empty(404);
  return new Response(new Uint8Array(Buffer.from(row.content, "base64")), {
    headers: {
      ...headers,
      "Content-Type": asset.type,
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  });
};
export const POST: APIRoute = async ({ request }) => {
  const denied = await authorize(request);
  if (denied) return denied;
  if (!sameOrigin(request)) return empty(403);
  const size = Number(request.headers.get("content-length"));
  if (!size || size > 2500000) return empty(413);
  const buf = Buffer.from(await request.arrayBuffer()),
    digest = createHash("sha256").update(buf).digest("hex");
  if (!Array.from(assets.values()).some((a) => a.digest === digest))
    return empty(400);
  const sql = database();
  if (!sql) return empty(503);
  await sql`INSERT INTO dashboard_art(digest,content) VALUES(${digest},${buf.toString("base64")}) ON CONFLICT DO NOTHING`;
  return empty(204);
};
