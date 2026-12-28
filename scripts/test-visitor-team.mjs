import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { fixture } from "./visitor-test-db.mjs";
const { call, login, sql, close } = await fixture();
const password = () => randomBytes(18).toString("base64url");
try {
  const root = await login();
  const team = (cookie, form) => call("team", cookie, form);
  const admin = (form) => team(root, form);
  assert.equal((await team()).status, 401);
  assert.equal((await call("team", root, { action: "create" }, "https://invalid.test")).status, 403);
  for (const [username, pw] of [
    ["dashboard", password()],
    ["A B", password()],
    ["sales", "weak"],
  ])
    assert.equal(
      (await admin({ action: "create", username, password: pw, name: "业务" })).status,
      400,
    );
  async function create(username, name) {
    const pw = password();
    const created = await admin({ action: "create", username, name, password: pw });
    assert.equal(created.status, 201);
    const id = created.data.id;
    assert.equal((await admin({ action: "create", username, name, password: pw })).status, 409);
    const initial = await login(username, pw);
    const first = await team(initial);
    assert.equal(first.data.me.mustChange, true);
    assert.deepEqual(first.data.cases, []);
    const permanent = password();
    assert.equal(
      (await team(initial, { action: "password", current: pw, password: permanent })).status,
      200,
    );
    assert.equal((await team(initial)).status, 401);
    const cookie = await login(username, permanent);
    assert.equal((await team(cookie)).data.me.mustChange, false);
    return { id, cookie, username, password: permanent };
  }
  const a = await create("alpha", "甲组");
  const b = await create("bravo", "乙组");
  for (const route of [
    "dashboard",
    "insights",
    "art",
    "operations",
    "operations?seo=1",
    "operations?history=" + randomUUID(),
  ]) {
    assert.equal((await call(route, a.cookie)).status, 403, route);
  }
  const one = randomUUID(),
    two = randomUUID(),
    page = randomUUID(),
    manual = randomUUID(),
    sid = randomUUID();
  for (const [id, kind] of [
    [one, "form"],
    [two, "email"],
    [page, "page"],
  ])
    await sql`INSERT INTO visitor_events(id,session_id,kind,path,channel,source,country)
    VALUES(${id},${sid},${kind},'/contact/','direct','private-source','US')`;
  assert.equal(
    (
      await call("operations", root, {
        kind: "manual",
        id: manual,
        revision: 0,
        data: { at: "2023-05-05T08:23", channel: "whatsapp" },
      })
    ).status,
    200,
  );
  const init = (await admin()).data;
  assert.equal(init.staff.length, 2);
  assert.equal(init.cases.length, 3);
  assert.doesNotMatch(
    JSON.stringify(init),
    /"password(_hash)?"\s*:|s1\.[\w-]{24}\.|dashboard_sessions/,
  );
  const assign = (id, revision, assignee = a.id) => ({
    action: "assign",
    assignee,
    items: [{ id, revision }],
  });
  assert.equal((await team(a.cookie, assign(one, 0))).status, 403);
  assert.equal((await team(a.cookie, { action: "disable", id: b.id })).status, 403);
  assert.equal((await admin(assign(page, 0))).status, 409);
  assert.equal((await admin(assign(one, 0))).status, 200);
  assert.equal(
    (
      await admin({
        action: "assign",
        assignee: b.id,
        items: [
          { id: one, revision: 0 },
          { id: two, revision: 0 },
        ],
      })
    ).status,
    409,
  );
  assert.equal((await team(b.cookie)).data.cases.length, 0, "stale batch is atomic");
  assert.equal((await admin(assign(two, 0, b.id))).status, 200);
  const visible = (await team(a.cookie)).data;
  assert.equal(visible.cases.length, 1);
  for (const forbidden of [two, manual, sid, "private-source", "bravo", "password", b.id])
    assert.ok(!JSON.stringify(visible).includes(forbidden), forbidden);
  const record = visible.cases[0];
  assert.equal(record.id, one);
  assert.equal(record.revision, 1);
  const edit = {
    action: "save",
    id: one,
    revision: 1,
    data: { ...record.data, note: "需回访", next: "2027-01-02" },
  };
  assert.equal((await team(b.cookie, edit)).status, 409);
  assert.equal((await team(a.cookie, { ...edit, data: { ...edit.data, owner: "乙组" } })).status, 409);
  assert.equal(
    (await team(a.cookie, { ...edit, data: { ...edit.data, parent: two, next: "" } })).status,
    400,
  );
  assert.equal((await team(a.cookie, edit)).status, 200);
  assert.equal((await team(a.cookie, edit)).status, 409);
  const recovery = await login(a.username, a.password);
  for (let i = 0; i < 5; i++)
    assert.equal(
      (await team(recovery, { action: "password", current: "wrong", password: password() })).status,
      400,
    );
  assert.equal(
    (await team(recovery, { action: "password", current: "wrong", password: password() })).status,
    429,
  );
  assert.equal(
    (await team(a.cookie, { action: "password", current: "wrong", password: password() })).status,
    429,
  );
  assert.equal((await team(a.cookie)).data.cases.length, 1);
  const v3 = await call("operations", root);
  assert.equal(v3.data.find((c) => c.id === one).assigned_to, a.id);
  assert.equal(
    (
      await call("operations", root, {
        kind: "case",
        id: one,
        revision: 2,
        data: { ...edit.data, owner: "乙组" },
      })
    ).status,
    409,
  );
  assert.equal((await admin(assign(one, 2, b.id))).status, 200);
  assert.equal((await team(a.cookie)).data.cases.length, 0);
  assert.equal((await team(a.cookie, { ...edit, revision: 3 })).status, 409);
  assert.equal((await team(b.cookie)).data.cases.length, 2);
  assert.equal((await admin({ action: "disable", id: b.id })).status, 200);
  assert.equal((await team(b.cookie)).status, 401);
  assert.equal((await admin(assign(manual, 1, b.id))).status, 409);
  assert.equal((await admin(assign(manual, 1))).status, 200);
  assert.equal((await admin(assign(one, 3, null))).status, 200);
  assert.equal((await admin({ action: "enable", id: b.id })).status, 200);
  assert.equal((await team(b.cookie)).status, 401, "reenabling must not revive old sessions");
  assert.equal((await admin({ action: "reset", id: a.id, password: password() })).status, 200);
  assert.equal((await team(a.cookie)).status, 401);
  const logs = (await call("operations?history=" + one, root)).data;
  assert.deepEqual(
    logs.map((x) => x.actor),
    ["dashboard", "dashboard", "alpha", "dashboard"],
  );
  assert.equal((await call("session", root, { action: "logout" })).status, 204);
  assert.equal((await admin()).status, 401);
  console.log(
    "PASS sales isolation, legacy access, first login, atomic transfer, revision protection, manual leads, audit, disable/reset and logout",
  );
} finally {
  await close();
}
