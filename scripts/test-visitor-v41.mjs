import assert from "node:assert/strict";
import { fixture } from "./visitor-test-db.mjs";
import { randomUUID } from "node:crypto";
import { mkdtemp, writeFile, rm, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { generateKeyPairSync, sign } from "node:crypto";
const keys = generateKeyPairSync("ed25519");
const { call, login, db, close } = await fixture(
  keys.publicKey.export({ type: "spki", format: "der" }).toString("base64"),
);
const folder = await mkdtemp(join(tmpdir(), "ty-usage-"));
process.env.LOCALAPPDATA = folder;
await mkdir(join(folder, "TianyuanUsage"));
try {
  const data = {
    kind: "page",
    path: "/contact/",
    id: randomUUID(),
    session: randomUUID(),
    v: 41,
    at: Date.now() - 120000,
    retries: 1,
  };
  const post = (d = data) => call("events", "", d);
  const first = await post();
  assert.equal(first.status, 200);
  assert.equal(first.data.id, data.id);
  assert.equal(first.data.result, "saved");
  assert.equal((await post()).data.result, "duplicate");
  assert.equal((await post({ ...data, v: undefined })).status, 204);
  assert.equal(
    (await call("events", "", data, undefined, { dnt: "1" })).status,
    204,
  );
  assert.equal(
    (await call("events", "", data, undefined, { "sec-gpc": "1" })).status,
    204,
  );
  assert.equal(
    (await call("events", "", data, "https://other.invalid")).status,
    403,
  );
  assert.equal((await post({ ...data, id: "bad" })).status, 400);
  const m = { ...data, kind: "metrics", depth: 60, seconds: 20 };
  assert.equal((await post({ ...m, id: randomUUID() })).status, 409);
  assert.equal((await post(m)).data.result, "updated");
  for (const target of [
    "copy-email",
    "copy-phone",
    "copy-whatsapp",
    "copy-address",
  ]) {
    assert.equal(
      (await post({ ...data, kind: "click", id: randomUUID(), target })).status,
      200,
    );
  }
  const rows = (await db.query("select * from visitor_events")).rows;
  assert.equal(rows.length, 5);
  assert.equal(rows.filter((x) => x.target.startsWith("copy-")).length, 4);
  assert.ok(+rows[0].saved_at - +rows[0].received_at >= 119000);
  assert.equal((await call("health")).status, 401);
  const auth = await login();
  const snapshot = join(folder, "TianyuanUsage", "visitor-monitor-v41.json");
  const slot = new Date(data.at + 8 * 3600000)
    .toISOString()
    .slice(0, 13)
    .replace("T", " ");
  const snap = {
    at: Date.now(),
    logsAt: Date.now(),
    failed: [],
    hours: { [slot]: [111, 45] },
    neon: { at: Date.now(), values: { compute: [92, 100] } },
    secret: "never expose",
  };
  await writeFile(snapshot, JSON.stringify(snap));
  const h = await call("health", auth);
  assert.equal(h.data.monitor.hours[slot][1], 45);
  assert(h.data.monitor.hours[slot][2] > 0);
  assert(!JSON.stringify(h.data).includes("never expose"));
  await writeFile(snapshot, "{bad");
  assert.equal((await call("health", auth)).data.monitor.error, true);
  process.env.VERCEL = "1";
  assert.equal((await call("health", auth)).data.monitor.empty, true);
  const upload = (obj, original = obj) =>
    call("monitor", "", obj, undefined, {
      "x-ty-signature": sign(
        null,
        Buffer.from(JSON.stringify(original)),
        keys.privateKey,
      ).toString("base64"),
    });
  assert.equal((await call("monitor", "", snap)).status, 401);
  assert.equal((await upload({ ...snap, at: 1 }, snap)).status, 401);
  assert.equal((await upload(snap)).status, 400);
  delete snap.secret;
  assert.equal((await upload({ ...snap, at: 1 })).status, 400);
  assert.equal((await upload(snap)).status, 200);
  assert.equal((await upload(snap)).status, 409);
  assert.deepEqual((await call("health", auth)).data.monitor, h.data.monitor);
  assert.equal((await call("health")).status, 401);
  delete process.env.VERCEL;
  assert.equal(h.status, 200);
  assert.equal(
    h.data.days.reduce((n, d) => n + d.copies, 0),
    4,
  );
  assert.equal(
    h.data.days.reduce((n, d) => n + d.recovered, 0),
    5,
  );
  assert.equal(
    h.data.days.reduce((n, d) => n + d.duplicates, 0),
    2,
  );
  assert.ok(h.data.errors.some((e) => e.reason === "origin"));
  assert.ok(h.data.errors.some((e) => e.reason === "event"));
  assert.ok(!JSON.stringify(h.data).includes(data.session));
  // Simulate arrivals with a lost acknowledgement, retry and late metrics.
  const pageIds = new Set();
  for (let i = 0; i < 100; i++) {
    const page = {
      ...data,
      id: randomUUID(),
      session: randomUUID(),
      retries: i % 3,
      at: Date.now(),
    };
    pageIds.add(page.id);
    assert.equal((await post(page)).data.result, "saved");
    if (i % 4 === 0)
      assert.equal(
        (await post({ ...page, retries: 2 })).data.result,
        "duplicate",
      );
    assert.equal(
      (await post({ ...m, id: page.id, session: page.session })).data.result,
      "updated",
    );
  }
  const batch = (
    await db.query(
      "select id,delivery_duplicates from visitor_events where kind='page'",
    )
  ).rows.filter((r) => pageIds.has(r.id));
  assert.equal(batch.length, 100);
  assert.equal(
    batch.reduce((n, r) => n + r.delivery_duplicates, 0),
    25,
  );
  assert.equal(
    (
      await db.query(
        "select count(*)::int n from visitor_page_metrics where seconds is not null",
      )
    ).rows[0].n,
    101,
  );
  console.log(
    "PASS 100 unique pages, 25 duplicate arrivals suppressed, all metrics received",
  );
  console.log(
    "PASS V4.1 acknowledgements, dedup, privacy, metrics, copy, admin health",
  );
} finally {
  await rm(folder, { recursive: true, force: true });
  await close();
}
