import type { APIRoute } from "astro";
import { dashboardHeaders, identify } from "../../lib/dashboard-session";
import { database } from "../../lib/visitor-dashboard";
import { completeConnection, SyncFailure } from "../../lib/visitor-connection";

export const prerender = false;
export const GET: APIRoute = async ({ request, url }) => {
  const actor = await identify(request);
  const redirect = (location: string) =>
    new Response(null, {
      status: 303,
      headers: {
        ...dashboardHeaders,
        "Referrer-Policy": "no-referrer",
        Location: location,
      },
    });
  if (actor instanceof Response || actor.role !== "admin")
    return redirect("/visitor-dashboard/login/");
  const sql = database();
  let result = "failed";
  try {
    if (sql) result = await completeConnection(sql, url, actor.session);
  } catch (e) {
    if (e instanceof SyncFailure) result = e.message;
  }
  return redirect("/visitor-dashboard/workspace/?auth=" + encodeURIComponent(result) + "#sync");
};
