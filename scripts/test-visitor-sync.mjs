import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { fixture } from "./visitor-test-db.mjs";
const { sql, call, login, origin, close } = await fixture();
const original = globalThis.fetch;
try {
  const admin = await login();
  const sync = (form) => call("sync", admin, form);
  const view = (query) => call("sync?" + query, admin);
  const sourceStatus = async (name) => (await sync()).data.sources.find((s) => s.source === name);
  assert.equal((await call("sync")).status, 401);
  assert.equal((await sync()).data.configured, false);
  assert.equal((await sync({ action: "connect", source: "ga4", target: "123456" })).status, 503);
  process.env.VISITOR_GOOGLE_CLIENT_ID = "demo.apps.googleusercontent.com";
  process.env.VISITOR_GOOGLE_CLIENT_SECRET = "test-only-credential";
  process.env.VISITOR_GOOGLE_TOKEN_KEY = randomBytes(32).toString("hex");
  const fakeToken = randomBytes(32).toString("hex"),
    email = "demo-office@example.org";
  let failed = false,
    missing = false,
    blocked = 0,
    queries = 0,
    last = "",
    account = email;
  let pause, release;
  const messageId = "fake123",
    event = randomUUID(),
    manual = randomUUID(),
    skip = randomUUID(),
    qa = randomUUID();
  const candidate = {
    id: messageId,
    internalDate: String(Date.now()),
    labelIds: ["INBOX"],
    payload: {
      headers: [
        { name: "Authentication-Results", value: "mx.google.com; dkim=pass header.i=@formspree.io" },
        { name: "From", value: "Formspree <noreply@formspree.io>" },
      ],
      mimeType: "text/plain",
      body: {
        data: Buffer.from("Inquiry Reference:\nTY-" + event + "\nDO NOT PERSIST").toString(
          "base64url",
        ),
      },
    },
  };
  globalThis.fetch = async (url, options = {}) => {
    const u = new URL(url);
    assert.ok(u.protocol === "https:");
    if (u.hostname === "oauth2.googleapis.com") {
      const params = new URLSearchParams(options.body);
      if (params.has("code")) {
        assert.ok(params.get("code_verifier")?.length >= 43);
        return Response.json({ access_token: "test-access", refresh_token: fakeToken });
      }
      assert.equal(params.get("refresh_token"), fakeToken);
      return Response.json({ access_token: "test-access" });
    }
    assert.equal(new Headers(options.headers).get("authorization"), "Bearer test-access");
    if (u.hostname === "gmail.googleapis.com") {
      if (u.pathname.endsWith("/profile")) return Response.json({ emailAddress: account });
      if (u.pathname.endsWith("/messages")) {
        const q = u.searchParams.get("q");
        assert.ok(!q.includes(manual) && !q.includes(skip) && !q.includes(qa));
        return Response.json({ messages: [{ id: messageId }] });
      }
      return Response.json(candidate);
    }
    queries++;
    if (pause) {
      pause();
      await new Promise((resolve) => (release = resolve));
    }
    if (failed) {
      blocked++;
      return Response.json({ error: { message: "sensitive=" + fakeToken } }, { status: 429 });
    }
    const b = JSON.parse(options.body);
    const ga = u.hostname === "analyticsdata.googleapis.com",
      details = b.dimensions.length === 2;
    if (!ga) assert.equal(u.hostname, "www.googleapis.com");
    last = ga ? b.dateRanges[0].endDate : b.endDate;
    const rows = ga
      ? [
          {
            dimensionValues: [
              { value: last.replaceAll("-", "") },
              ...(details ? [{ value: "/contact/" }] : []),
            ],
            metricValues: [{ value: "5" }, { value: "2" }, { value: "18" }],
          },
        ]
      : [
          {
            keys: [last, ...(details ? ["https://www.tyuanwaterproof.com/contact/"] : [])],
            clicks: 4,
            impressions: 18,
            position: 2.4,
          },
        ];
    if (missing)
      return Response.json({ rowCount: 0, rows: [], metadata: { timeZone: "Asia/Shanghai" } });
    return Response.json({ rowCount: 1, rows, metadata: { timeZone: "Asia/Shanghai" } });
  };
  const support = await sync();
  assert.equal(support.data.configured, true);
  assert.equal(
    (await sync({ action: "connect", source: "gsc", target: "https://other.test/" })).status,
    400,
  );
  async function connect(source, target) {
    const start = await sync({ action: "connect", source, target });
    assert.equal(start.status, 200);
    const auth = new URL(start.data.url);
    assert.equal(auth.origin, "https://accounts.google.com");
    assert.equal(auth.searchParams.get("redirect_uri"), origin + "/api/visitor-google/");
    assert.equal(auth.searchParams.get("access_type"), "offline");
    assert.equal(auth.searchParams.get("code_challenge_method"), "S256");
    assert.match(auth.searchParams.get("scope"), /\.readonly$/);
    assert.equal(auth.searchParams.get("scope").split(" ").length, 1);
    const callback = "google?code=ok&state=" + encodeURIComponent(auth.searchParams.get("state"));
    const other = await login();
    assert.match((await call(callback, other)).headers.get("location"), /auth=state/);
    const result = await call(callback, admin);
    assert.equal(result.status, 303);
    assert.match(result.headers.get("location"), /auth=connected/);
    assert.match((await call(callback, admin)).headers.get("location"), /auth=state/);
    assert.equal((await sourceStatus(source)).connected, true);
    const [connection] = await sql`SELECT * FROM dashboard_connections WHERE source=${source}`;
    assert.ok(!JSON.stringify(connection).includes(fakeToken));
    assert.ok(!JSON.stringify(connection).includes(email));
  }
  await connect("ga4", "123456789");
  const run = (source) => sync({ action: "run", source });
  const due = (source) =>
    sql`UPDATE dashboard_connections SET next_run=now()-interval '1 hour',last_attempt=now()-interval '1 hour' WHERE source=${source}`;
  assert.equal((await run("ga4")).data.state, "ok");
  const baseline = queries;
  assert.equal((await sync({ action: "auto" })).data.state, "idle");
  assert.equal(queries, baseline);
  assert.equal((await run("ga4")).data.state, "busy");
  const initial = await view("period=28");
  assert.equal(initial.data.reports.ga4.current.metrics.sessions, 5);
  assert.equal(initial.data.reports.ga4.current.days, 1);
  assert.equal(initial.data.reports.ga4.previous.metrics, null);
  const shift = (n) => new Date(Date.parse(last) + n * 86400000).toISOString().slice(0, 10);
  const dateView = (from, to) => view("from=" + from + "&to=" + to);
  const single = (await dateView(last, last)).data;
  assert.equal(single.through, last);
  assert.equal(single.reports.ga4.connection.first_day, last);
  assert.equal(single.reports.ga4.connection.last_day, last);
  assert.equal(single.reports.ga4.current.metrics.sessions, 5);
  assert.equal(single.reports.ga4.current.total, 1);
  assert.equal(single.reports.ga4.previous.to, shift(-1));
  const quarter = (await dateView(shift(-89), last)).data.reports.ga4;
  assert.equal(quarter.previous.from, shift(-179));
  assert.equal(quarter.previous.to, shift(-90));
  assert.equal(quarter.current.days, 1);
  assert.equal(quarter.current.total, 90);
  assert.equal(quarter.current.complete, false);
  assert.equal(queries, baseline);
  assert.equal((await dateView(shift(-90), last)).status, 400);
  assert.equal((await dateView(shift(-400), shift(-399))).status, 400);
  assert.equal((await dateView(last, shift(1))).status, 400);
  assert.equal((await dateView(last, shift(-1))).status, 400);
  assert.equal((await view("from=" + last)).status, 400);
  assert.equal((await view("from=" + last + "&to=" + last + "&period=7")).status, 400);
  console.log("PASS saved ranges, prior windows, coverage, date limits, and no calls to providers");
  await due("ga4");
  failed = true;
  const fail = await run("ga4");
  assert.equal(fail.data.state, "error");
  assert.equal((await sourceStatus("ga4")).error, "quota");
  assert.ok(blocked > 0);
  assert.equal((await view("period=28")).data.reports.ga4.current.metrics.sessions, 5);
  assert.ok(!JSON.stringify((await sync()).data).includes(fakeToken));
  failed = false;
  await due("ga4");
  const started = new Promise((resolve) => (pause = resolve));
  const pending = run("ga4");
  await started;
  assert.equal((await run("ga4")).data.state, "busy");
  pause = null;
  release();
  assert.equal((await pending).data.state, "ok");
  const [days] =
    await sql`SELECT count(*)::int AS n FROM visitor_report_days WHERE source='ga4' AND payload->'metrics' <> 'null'::jsonb`;
  assert.equal(days.n, 1);
  await connect("gsc", "sc-domain:tyuanwaterproof.com");
  assert.equal((await sync({ action: "auto" })).data.state, "ok");
  const saved = await view("path=%2Fcontact%2F&from=" + last + "&to=" + last);
  assert.equal(saved.data.page.metrics.clicks, 4);
  assert.equal(saved.data.page.metrics.position, 2.4);
  assert.equal((await view("path=%2Fother%2F&from=" + last + "&to=" + last)).data.page.metrics, null);
  assert.equal((await view("path=bad&from=" + last + "&to=" + last)).status, 400);
  assert.equal((await view("period=7")).data.reports.gsc.current.metrics.clicks, 4);
  const dashboard = (await view("period=7")).data;
  assert.equal(dashboard.reports.gsc.connection.connected, true);
  assert.deepEqual(dashboard.business, []);
  const product = "/products/roof/";
  for (const [channel, stage, offset, parent, path] of [
    ["email", "won", 0, false, product],
    ["form", "quoted", 0, false, product],
    ["email", "valid", 0, false, "/es" + product],
    ["form", "valid", 0, true, product],
    ["whatsapp", "lost", 65, false, product],
  ]) {
    const info = { product: path, stage, receipt: "received" };
    await sql`INSERT INTO visitor_cases(event_id,manual_kind,manual_at,parent_id,data)
      VALUES(gen_random_uuid(),${channel},${last}::date + time '06:00' - ${offset}::int*interval '1 day',
        (SELECT event_id FROM visitor_cases WHERE ${parent}::boolean LIMIT 1),${JSON.stringify(info)}::jsonb)`;
  }
  const business = (await view("period=7")).data.business;
  assert.deepEqual(
    business.find((r) => r.path === product),
    { path: product, registered: 2, valid: 2, quoted: 1, won: 1 },
  );
  assert.equal(business.find((r) => r.path === "/es" + product).valid, 1);
  await sql`DELETE FROM visitor_cases WHERE manual_kind IS NOT NULL`;
  console.log(
    "PASS exact product and language scope, manual records, main-case counting, source freshness, empty coverage",
  );
  console.log(
    "PASS OAuth session binding, single-use state, read-only scopes, encrypted storage, source locks, throttling, retained reports, recovery and exact SEO path",
  );
  for (const id of [event, manual, skip, qa])
    await sql`INSERT INTO visitor_events(id,session_id,kind,path,channel)
    VALUES(${id},${id},${id === skip ? "whatsapp" : "form"},'/contact/','direct')`;
  await sql`INSERT INTO visitor_events(id,session_id,kind,path,channel,utm_source)
    VALUES(gen_random_uuid(),${qa},'page','/contact/','direct','qa_visit_v2')`;
  const model = {
    receipt: "missing",
    stage: "review",
    review: "2027-01-01",
    owner: "admin",
    parent: "",
    note: "",
    reason: "",
    quote: "",
    paid: "",
    next: "",
    product: "",
    currency: "USD",
  };
  assert.equal(
    (await call("operations", admin, { kind: "case", id: manual, revision: 0, data: model })).status,
    200,
  );
  await connect("gmail", email);
  const receipt = await run("gmail");
  assert.equal(receipt.data.state, "ok");
  assert.equal(receipt.data.summary.received, 1);
  const records = (await call("operations", admin)).data;
  const confirmed = records.find((r) => r.id === event);
  assert.equal(confirmed.data.receipt, "received");
  assert.equal(confirmed.data.stage, "review");
  assert.ok(confirmed.confirmed_at);
  assert.equal(records.find((r) => r.id === manual).data.receipt, "missing");
  assert.equal(records.length, 2);
  const state = JSON.stringify((await sync()).data);
  for (const value of [
    fakeToken,
    "DO NOT PERSIST",
    messageId,
    email,
    "test-access",
    "test-only-credential",
  ])
    assert.ok(!state.includes(value));
  assert.equal((await call("operations?history=" + event, admin)).data[0].actor, "gmail");
  const revert = await call("operations", admin, {
    kind: "case",
    id: event,
    revision: 1,
    data: { ...confirmed.data, receipt: "pending" },
  });
  assert.equal(revert.status, 200);
  await due("gmail");
  assert.equal((await run("gmail")).data.summary.received, 0);
  assert.equal(
    (await call("operations", admin)).data.find((r) => r.id === event).data.receipt,
    "pending",
  );
  account = "wrong@example.org";
  await due("gmail");
  assert.equal((await run("gmail")).data.state, "error");
  assert.equal((await sourceStatus("gmail")).error, "account");
  assert.equal((await sync({ action: "disconnect", source: "gmail" })).status, 200);
  assert.equal((await sourceStatus("gmail")).connected, false);
  assert.equal((await run("gmail")).data.state, "unlinked");
  console.log(
    "PASS mailbox identity, QA exclusions, receipt-only changes, audit, manual override, no stored message content, disconnect",
  );
  const trigger = (token) =>
    call("refresh", admin, {}, origin, token ? { authorization: "Bearer " + token } : {});
  assert.equal((await trigger()).status, 401);
  const key = randomBytes(24).toString("hex");
  process.env.VISITOR_REFRESH_SECRET = key;
  assert.equal((await trigger("wrong")).status, 401);
  assert.equal((await trigger(key)).data.attempted, 0);
  await due("ga4");
  await due("gsc");
  missing = true;
  const batch = await trigger(key);
  assert.deepEqual(batch.data, { attempted: 2, failed: 0 });
  const stale = (await view("period=28")).data.reports.ga4.current;
  assert.ok(stale.flags.includes("stale"));
  assert.equal(stale.metrics.sessions, 5);
  assert.equal(stale.complete, false);
  console.log(
    "PASS explicit service authentication and no-browser catch-up, retained dates flagged on incomplete response",
  );
} finally {
  globalThis.fetch = original;
  await close();
}
