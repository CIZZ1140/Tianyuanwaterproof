import { applyVisitorSchema } from "./visitor-schema.mjs";
import { neon } from "@neondatabase/serverless";

if (
  process.env.PUBLIC_VISITOR_DASHBOARD === "true" &&
  process.env.VERCEL === "1"
) {
  const url =
    process.env.VISITOR_DATABASE_URL ||
    process.env.VISITOR_DATABASE_POSTGRES_URL;
  if (!url)
    throw new Error("Visitor dashboard is enabled but has no Neon connection.");
  await applyVisitorSchema(neon(url), process.env.VERCEL_ENV === "production");
}
