import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { hashPassword, verifyPassword, JoinRateLimiter, SessionStore, EventHub, checkHost, checkOrigin, securityHeaders, sanitizePage, sanitizeTable } from "../electron/web-server/core.js";
import { createWebShareServer } from "../electron/web-server/server.js";

test("web config helpers hash/verify passwords and security checks", () => {
  const h = hashPassword("secret", "00112233445566778899aabbccddeeff");
  assert.equal(verifyPassword("secret", h), true);
  assert.equal(verifyPassword("wrong", h), false);
  assert.equal(verifyPassword("", { passwordHash: null, passwordSalt: null }), true);
  assert.equal(checkHost("192.168.1.5:47860", "192.168.1.5", 47860), true);
  assert.equal(checkHost("evil.example:47860", "192.168.1.5", 47860), false);
  assert.equal(checkOrigin("http://192.168.1.5:47860", "192.168.1.5", 47860), true);
  assert.equal(checkOrigin("http://evil.example", "192.168.1.5", 47860), false);
  assert.match(securityHeaders({ html: true })["content-security-policy"]!, /frame-ancestors 'none'/);
  assert.equal(securityHeaders()["x-content-type-options"], "nosniff");
  const lim = new JoinRateLimiter({ maxFailures: 2, windowMs: 1000, lockoutMs: 5000 });
  assert.equal(lim.fail("ip", 0), false);
  assert.equal(lim.fail("ip", 1), true);
  assert.equal(lim.isBlocked("ip", 2), true);
  assert.equal(lim.isBlocked("ip", 6000), false);
  const sessions = new SessionStore({ ttlMs: 1000, maxSessions: 1 });
  const s1 = sessions.create({ shareToken: "a", actor: "A" });
  assert.ok(sessions.get(s1.id));
  const s2 = sessions.create({ shareToken: "b", actor: "B" });
  assert.equal(sessions.get(s1.id), null);
  assert.ok(sessions.get(s2.id));
  assert.equal(sanitizePage({ id: "P", title: "T", body: "B", content_hash: "h", root: "/secret" }).root, undefined);
  const tbl = sanitizeTable({ id: "T", name: "N", column_defs: [{ key: "name", label: "Name", field_type: "scalar" }, { key: "secret", label: "Secret", field_type: "scalar" }], rows: [{ id: "R", Name: "x", Secret: "hidden", extra: 1 }] });
  assert.deepEqual(tbl.rows, [{ Name: "x", Secret: "hidden", id: "R" }]);
  const policyTbl = sanitizeTable({
    id: "T",
    name: "N",
    column_defs: [
      { key: "name", label: "Name", field_type: "scalar" },
      { key: "status", label: "Status", field_type: "scalar", config: { prop_type: "select" } },
      { key: "tags", label: "Tags", field_type: "set", config: { prop_type: "multi_select" } },
      { key: "id", label: "ID", field_type: "scalar", config: { prop_type: "id" } },
      { key: "run", label: "Run", field_type: "scalar", config: { prop_type: "button" } },
      { key: "formula", label: "Formula", field_type: "formula", config: { prop_type: "formula" } },
      { key: "rollup", label: "Rollup", field_type: "rollup", config: { prop_type: "rollup" } },
      { key: "relation", label: "Relation", field_type: "edge_ref", config: { prop_type: "relation" } },
    ],
    rows: [],
  });
  const readOnly = (key: string) => policyTbl.column_defs.find((c: any) => c.key === key)?.read_only;
  assert.equal(readOnly("name"), false);
  assert.equal(readOnly("status"), false);
  assert.equal(readOnly("tags"), false);
  assert.equal(readOnly("id"), true);
  assert.equal(readOnly("run"), true);
  assert.equal(readOnly("formula"), true);
  assert.equal(readOnly("rollup"), true);
  assert.equal(readOnly("relation"), false);
  const client = readFileSync(new URL("../electron/web-client/client.js", import.meta.url), "utf8");
  assert.match(client, /c\.field_type === "scalar" \|\| c\.field_type === "set"/);
});

test("EventHub caps streams, filters by share and sends stopping event", () => {
  const hub = new EventHub({ maxStreams: 1 });
  const events1: string[] = [];
  const res1: any = { write: (s: string) => events1.push(s), end: () => {}, on: () => {} };
  const res2: any = { write: () => {}, end: () => {}, on: () => {} };
  assert.equal(hub.subscribe(res1, "t1"), true);
  assert.equal(hub.subscribe(res2, "t2"), false);
  hub.notify("t2", { type: "changed" });
  assert.equal(events1.some((e) => e.includes("changed")), false);
  hub.notify("t1", { type: "changed", kind: "page", id: "P" });
  assert.equal(events1.some((e) => e.includes("changed")), true);
  hub.stopAll();
  assert.equal(events1.some((e) => e.includes("server-stopping")), true);
  assert.equal(hub.count(), 0);
});

test("LAN share server enforces password, CSRF/origin, conflicts, cell policy and audit", async () => {
  const dir = mkdtempSync(join(tmpdir(), "baseless-web-test-"));
  let page = { id: "P1", title: "Hello", body: "Body", blocks: [], content_hash: "h1", locked: false, private: false };
  const calls: Array<{ cmd: string; args: any }> = [];
  let table = { id: "T1", name: "DB", layout: "table", locked: false, column_defs: [
    { id: "C1", key: "name", label: "Name", field_type: "scalar" },
    { id: "C2", key: "tags", label: "Tags", field_type: "set", config: { prop_type: "multi_select", options: [] } },
    { id: "C3", key: "id", label: "ID", field_type: "scalar", config: { prop_type: "id" } },
    { id: "C4", key: "risk", label: "Risk", field_type: "formula", config: { prop_type: "formula" } },
    { id: "C5", key: "run", label: "Run", field_type: "scalar", config: { prop_type: "button" } },
  ], rows: [{ id: "R1", Name: "One", Tags: "a", ID: "X1", Risk: "ok", Run: null }] };
  const core = {
    async request(cmd: string, args: any = {}) {
      calls.push({ cmd, args });
      if (cmd === "workspace_info") return { allow_web: true, allow_web_writes: true };
      if (cmd === "page") return { ...page };
      if (cmd === "table") return { ...table };
      if (cmd === "save_page") {
        // The real core returns a normal result with conflict:true (not a thrown
        // error) when base_hash is stale; mirror that contract here.
        if (args.base_hash !== page.content_hash) {
          return { conflict: true, error: "page changed since it was loaded", expected_hash: args.base_hash, current_hash: page.content_hash, current: { ...page } };
        }
        page = { ...page, title: args.title, body: args.body, content_hash: "h2" };
        return { id: page.id, title: page.title, content_hash: page.content_hash };
      }
      if (cmd === "set_cell") { return { key: args.key, row_id: args.rowId, value: args.value }; }
      throw new Error(`denied command ${cmd}`);
    },
  };
  const port = 49000 + Math.floor(Math.random() * 500);
  const server = createWebShareServer({ core: core as any, getRoot: () => dir, configFile: join(dir, "web-server.json") });
  try {
    const secret = "correct-horse-battery-staple-9f3a";
    const st = await server.start({ bindAddress: "127.0.0.1", port, password: secret });
    assert.equal(st.running, true);
    assert.equal(st.passwordSet, true);
    const readShare = await server.addShare({ kind: "page", targetId: "P1", permission: "read", title: "Hello" });
    const writeShare = await server.addShare({ kind: "page", targetId: "P1", permission: "write", title: "Hello" });
    const dbShare = await server.addShare({ kind: "database", targetId: "T1", permission: "write", title: "DB" });
    const origin = `http://127.0.0.1:${port}`;
    const base = origin;

    // Join page is served with strict CSP and no external scripts.
    const pageRes = await fetch(`${base}/s/${readShare.token}`);
    assert.equal(pageRes.status, 200);
    assert.match(pageRes.headers.get("content-security-policy") || "", /script-src 'self'/);
    assert.match(await pageRes.text(), /Baseless share/);

    // Wrong password is rate-limited; right password gives cookie + csrf.
    const bad = await fetch(`${base}/api/join`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: readShare.token, name: "Ada", password: "no" }) });
    assert.equal(bad.status, 401);
    const ok = await fetch(`${base}/api/join`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: readShare.token, name: "Ada", password: secret }) });
    assert.equal(ok.status, 200);
    const joined: any = await ok.json();
    assert.equal(joined.page.title, "Hello");
    const cookie = (ok.headers.get("set-cookie") || "").split(";")[0]!;
    const shareGet = await fetch(`${base}/api/share`, { headers: { cookie } });
    assert.equal(shareGet.status, 200);
    assert.equal((await shareGet.json() as any).page.body, "Body");

    // Read-only share cannot save.
    const roSave = await fetch(`${base}/api/page/save`, { method: "POST", headers: { cookie, "content-type": "application/json", origin, "x-csrf-token": joined.csrf }, body: JSON.stringify({ title: "X", body: "Y", base_hash: "h1" }) });
    assert.equal(roSave.status, 403);

    // Write share: CSRF and origin are enforced, good save works, stale hash conflicts.
    const wjoin = await fetch(`${base}/api/join`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: writeShare.token, name: "Grace", password: secret }) });
    const w: any = await wjoin.json();
    const wcookie = (wjoin.headers.get("set-cookie") || "").split(";")[0]!;
    const noOrigin = await fetch(`${base}/api/page/save`, { method: "POST", headers: { cookie: wcookie, "content-type": "application/json", "x-csrf-token": w.csrf }, body: JSON.stringify({ title: "X", body: "Y", base_hash: "h1" }) });
    assert.equal(noOrigin.status, 403);
    const badCsrf = await fetch(`${base}/api/page/save`, { method: "POST", headers: { cookie: wcookie, "content-type": "application/json", origin, "x-csrf-token": "wrong" }, body: JSON.stringify({ title: "X", body: "Y", base_hash: "h1" }) });
    assert.equal(badCsrf.status, 403);
    const save = await fetch(`${base}/api/page/save`, { method: "POST", headers: { cookie: wcookie, "content-type": "application/json", origin, "x-csrf-token": w.csrf }, body: JSON.stringify({ title: "Updated", body: "New body", base_hash: "h1" }) });
    assert.equal(save.status, 200);
    assert.equal((await save.json() as any).result.content_hash, "h2");
    const conflict = await fetch(`${base}/api/page/save`, { method: "POST", headers: { cookie: wcookie, "content-type": "application/json", origin, "x-csrf-token": w.csrf }, body: JSON.stringify({ title: "Again", body: "Stale", base_hash: "h1" }) });
    assert.equal(conflict.status, 409);
    assert.equal((await conflict.json() as any).conflict, true);
    assert.equal(page.title, "Updated", "stale save must not overwrite the page");

    // Database share allows only known columns/rows and set values.
    const djoin = await fetch(`${base}/api/join`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: dbShare.token, name: "Linus", password: secret }) });
    const d: any = await djoin.json();
    const dcookie = (djoin.headers.get("set-cookie") || "").split(";")[0]!;
    const badCell = await fetch(`${base}/api/table/cell`, { method: "POST", headers: { cookie: dcookie, "content-type": "application/json", origin, "x-csrf-token": d.csrf }, body: JSON.stringify({ rowId: "R1", key: "Secret", value: "no" }) });
    assert.equal(badCell.status, 400);
    for (const key of ["ID", "Risk", "Run"]) {
      const roCell = await fetch(`${base}/api/table/cell`, { method: "POST", headers: { cookie: dcookie, "content-type": "application/json", origin, "x-csrf-token": d.csrf }, body: JSON.stringify({ rowId: "R1", key, value: "hacked" }) });
      assert.equal(roCell.status, 400, `${key} is read-only`);
      assert.match((await roCell.json() as any).error, /read-only/);
    }
    assert.equal(calls.some((c) => c.cmd === "set_cell" && ["ID", "Risk", "Run"].includes(c.args.key)), false);
    const cell = await fetch(`${base}/api/table/cell`, { method: "POST", headers: { cookie: dcookie, "content-type": "application/json", origin, "x-csrf-token": d.csrf }, body: JSON.stringify({ rowId: "R1", key: "Tags", value: ["a", "b"] }) });
    assert.equal(cell.status, 200);
    assert.deepEqual(calls.find((c) => c.cmd === "set_cell")?.args.value, ["a", "b"]);
    assert.equal(calls.some((c) => c.cmd === "query"), false);

    // Audit has no secrets/tokens and records mutations.
    const audit = readFileSync(join(dir, ".baseless", "web-audit.ndjson"), "utf8");
    assert.match(audit, /"type":"join"/);
    assert.match(audit, /"type":"save_page"/);
    assert.equal(audit.includes(secret), false);
    assert.equal(audit.includes(writeShare.token), false);

    // Stopping invalidates links and sessions (the listener is closed).
    server.stop("test");
    let stopped = false;
    try {
      const gone = await fetch(`${base}/api/share`, { headers: { cookie: wcookie } });
      stopped = gone.status === 503 || gone.status === 401 || gone.status === 404;
    } catch { stopped = true; }
    assert.equal(stopped, true);
  } finally {
    try { server.stop("cleanup"); } catch { /* ignore */ }
    rmSync(dir, { recursive: true, force: true });
  }
});
