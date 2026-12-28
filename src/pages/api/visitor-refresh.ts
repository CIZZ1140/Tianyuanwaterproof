import type { APIRoute } from "astro";
import { createHash, timingSafeEqual } from "node:crypto";
import { database, headers } from "../../lib/visitor-dashboard";
import { synchronize } from "../../lib/visitor-sync";

export const prerender = false;
const digest = (s: string) => createHash("sha256").update(s).digest();
// Optional server-to-server trigger. No schedule is registered and no visitor or mailbox data is returned.
export const POST: APIRoute = async ({ request }) => {
  const key = process.env.VISITOR_REFRESH_SECRET || "";
  if (
    key.length < 32 ||
    !timingSafeEqual(digest(request.headers.get("authorization") || ""), digest("Bearer " + key))
  )
    return new Response(null, { status: 401, headers });
  const sql = database();
  if (!sql) return new Response(null, { status: 503, headers });
  try {
    const runs = await Promise.all(Array.from({ length: 3 }, () => synchronize(sql)));
    if (runs.some((r) => r.state === "unconfigured"))
      return new Response(null, { status: 503, headers });
    const failed = runs.filter((r) => r.state === "error").length;
    return Response.json(
      { attempted: runs.filter((r) => r.state === "ok").length + failed, failed },
      { headers, status: failed ? 502 : 200 },
    );
  } catch {
    return new Response(null, { status: 503, headers });
  }
};
