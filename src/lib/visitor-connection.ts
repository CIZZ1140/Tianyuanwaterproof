import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from "node:crypto";
import { googleScopes, allowedTarget } from "./visitor-google.mjs";
import type { database } from "./visitor-dashboard";

export type DB = NonNullable<ReturnType<typeof database>>;
export type Source = keyof typeof googleScopes;
export function isSource(v: unknown): v is Source {
  return v === "gsc" || v === "ga4" || v === "gmail";
}
const website = "https://www.tyuanwaterproof.com";
const googleId = () => process.env.VISITOR_GOOGLE_CLIENT_ID || "";
const tokenKey = () => Buffer.from(process.env.VISITOR_GOOGLE_TOKEN_KEY || "", "hex");
const clientSecret = () => process.env.VISITOR_GOOGLE_CLIENT_SECRET || "";
export function configured() {
  return (
    /^[\w.-]+\.apps\.googleusercontent\.com$/.test(googleId()) &&
    !!clientSecret() &&
    /^[a-f0-9]{64}$/i.test(process.env.VISITOR_GOOGLE_TOKEN_KEY || "")
  );
}
export function callbackURI(url: URL) {
  if (
    url.origin === website ||
    (process.env.VERCEL_ENV !== "production" &&
      url.protocol === "https:" &&
      ["localhost", "127.0.0.1"].includes(url.hostname))
  )
    return url.origin + "/api/visitor-google/";
  return "";
}
const digest = (s: string) => createHash("sha256").update(s).digest("base64url");
const mailboxKey = (s: string) =>
  createHmac("sha256", tokenKey())
    .update("mailbox:" + s.trim().toLowerCase())
    .digest("hex");
function protect(source: Source, target: string, value: string) {
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", tokenKey(), iv);
  cipher.setAAD(Buffer.from(source + ":" + target));
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), ciphertext].map((v) => v.toString("base64url")).join(".");
}
function reveal(source: Source, target: string, encrypted: string) {
  const [iv, tag, ciphertext] = encrypted.split(".").map((p) => Buffer.from(p, "base64url"));
  const decipher = createDecipheriv("aes-256-gcm", tokenKey(), iv);
  decipher.setAAD(Buffer.from(source + ":" + target));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}
export class SyncFailure extends Error {}
async function resource(url: string, options: RequestInit, deadline: number) {
  const ms = Math.min(deadline - Date.now(), 9000);
  if (ms < 200) throw new SyncFailure("timeout");
  const response = await fetch(url, {
    ...options,
    signal: AbortSignal.timeout(ms),
    redirect: "error",
    cache: "no-store",
  });
  if (response.status === 429) throw new SyncFailure("quota");
  if (response.status === 403) throw new SyncFailure("permission");
  if (response.status === 401) throw new SyncFailure("auth");
  if (response.status === 400 && url === "https://oauth2.googleapis.com/token")
    throw new SyncFailure("auth");
  if (!response.ok) throw new SyncFailure(response.status === 404 ? "target" : "provider");
  const data = await response.json();
  if (!data || typeof data !== "object" || data.error) throw new SyncFailure("provider");
  return data;
}
async function getToken(params: Record<string, string>, deadline: number) {
  const data = await resource(
    "https://oauth2.googleapis.com/token",
    {
      method: "POST",
      body: new URLSearchParams({
        client_id: googleId(),
        client_secret: clientSecret(),
        ...params,
      }),
    },
    deadline,
  );
  if (typeof data.access_token !== "string" || !data.access_token) throw new SyncFailure("auth");
  return data;
}
function apiClient(access: string, deadline: number) {
  return async (url: string, body?: unknown) => {
    if (
      ![
        "https://www.googleapis.com",
        "https://analyticsdata.googleapis.com",
        "https://gmail.googleapis.com",
      ].includes(new URL(url).origin)
    )
      throw new SyncFailure("target");
    return await resource(
      url,
      {
        method: body ? "POST" : "GET",
        headers: {
          Authorization: "Bearer " + access,
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      },
      deadline,
    );
  };
}
async function verifyMailbox(target: string, client: ReturnType<typeof apiClient>) {
  const profile = await client("https://gmail.googleapis.com/gmail/v1/users/me/profile");
  if (!profile.emailAddress || mailboxKey(profile.emailAddress) !== target)
    throw new SyncFailure("account");
}
export async function refreshedClient(source: Source, target: string, encrypted: string) {
  const deadline = Date.now() + 24000;
  let refresh;
  try {
    refresh = reveal(source, target, encrypted);
  } catch {
    throw new SyncFailure("key");
  }
  const credentials = await getToken(
    { grant_type: "refresh_token", refresh_token: refresh },
    deadline,
  );
  const client = apiClient(credentials.access_token, deadline);
  if (source === "gmail") await verifyMailbox(target, client);
  return client;
}
export async function beginConnection(
  sql: DB,
  source: Source,
  value: string,
  session: string,
  redirect: string,
) {
  if (!configured() || !redirect || !allowedTarget(source, value)) throw new SyncFailure("config");
  const state = randomBytes(32).toString("base64url");
  const verifier = randomBytes(48).toString("base64url");
  const target = source === "gmail" ? mailboxKey(value) : value;
  const hint = source === "gmail" ? value.slice(0, 1) + "•••@" + value.split("@")[1] : value;
  await sql.transaction([
    sql`DELETE FROM dashboard_google_states WHERE expires_at<now()`,
    sql`INSERT INTO dashboard_google_states(digest,session_hash,source,target,hint,verifier,expires_at)
        VALUES(${digest(state)},${session},${source},${target},${hint},${verifier},now()+interval '10 minutes')
        ON CONFLICT (source) DO UPDATE SET digest=excluded.digest,session_hash=excluded.session_hash,target=excluded.target,
          hint=excluded.hint,verifier=excluded.verifier,expires_at=excluded.expires_at,used=false`,
  ]);
  return (
    "https://accounts.google.com/o/oauth2/v2/auth?" +
    new URLSearchParams({
      client_id: googleId(),
      response_type: "code",
      redirect_uri: redirect,
      scope: googleScopes[source],
      state,
      access_type: "offline",
      prompt: "consent select_account",
      code_challenge: digest(verifier),
      code_challenge_method: "S256",
    })
  );
}
export async function completeConnection(sql: DB, url: URL, session: string) {
  const state = url.searchParams.get("state") || "",
    code = url.searchParams.get("code") || "";
  const redirect = callbackURI(url);
  if (!configured() || !redirect || !/^[a-zA-Z0-9_-]{43}$/.test(state)) return "state";
  const [flow] = await sql`UPDATE dashboard_google_states SET used=true WHERE digest=${digest(state)}
    AND session_hash=${session} AND expires_at>now() AND NOT used RETURNING source,target,verifier`;
  if (!flow) return "state";
  if (!code || code.length > 4096 || url.searchParams.has("error")) return "cancelled";
  const deadline = Date.now() + 18000;
  const credentials = await getToken(
    { code, code_verifier: flow.verifier, grant_type: "authorization_code", redirect_uri: redirect },
    deadline,
  );
  if (!credentials.refresh_token || !isSource(flow.source)) return "auth";
  if (credentials.scope && !String(credentials.scope).split(" ").includes(googleScopes[flow.source]))
    return "permission";
  if (flow.source === "gmail")
    await verifyMailbox(flow.target, apiClient(credentials.access_token, deadline));
  const encrypted = protect(flow.source, flow.target, credentials.refresh_token);
  const inserted = await sql`WITH consumed AS (
      DELETE FROM dashboard_google_states WHERE digest=${digest(state)} AND session_hash=${session}
      AND used AND expires_at>now() RETURNING source,target,hint
    ), linked AS (
      INSERT INTO dashboard_connections AS d(source,target,hint,encrypted_token,linked_at,next_run)
      SELECT source,target,hint,${encrypted},now(),now() FROM consumed
      ON CONFLICT(source) DO UPDATE SET target=excluded.target,hint=excluded.hint,encrypted_token=excluded.encrypted_token,
        linked_at=now(),lease=NULL,lease_until=NULL,summary=NULL,last_success=NULL,last_attempt=NULL,error=NULL,next_run=now()
      RETURNING source
    ) INSERT INTO dashboard_sync_log(source,state) SELECT source,'connect' FROM linked RETURNING id`;
  return inserted.length ? "connected" : "state";
}
export async function disconnect(sql: DB, source: Source) {
  await sql.transaction([
    sql`DELETE FROM dashboard_google_states WHERE source=${source}`,
    sql`WITH removed AS (UPDATE dashboard_connections SET encrypted_token=NULL,lease=NULL,lease_until=NULL,
      error=NULL,next_run=NULL WHERE source=${source} AND encrypted_token IS NOT NULL RETURNING source)
      INSERT INTO dashboard_sync_log(source,state) SELECT source,'disconnect' FROM removed`,
  ]);
}
