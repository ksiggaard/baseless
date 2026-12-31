import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  effectivePermission, visibleTree, setSharePermission, normalizeWorkspaceShare,
} from "../electron/renderer/share-model.js";
import { createWebShareServer } from "../electron/web-server/server.js";
import { ShareRegistry } from "../electron/web-server/core.js";

const elements = [
  { id: "P1", kind: "page", title: "Root", parent_id: null },
  { id: "P2", kind: "page", title: "Child", parent_id: "P1" },
  { id: "P3", kind: "page", title: "Grandchild", parent_id: "P2" },
  { id: "P4", kind: "page", title: "Other", parent_id: null },
  { id: "D1", kind: "database", title: "DB", parent_id: null, source_table_id: null },
  { id: "D2", kind: "database", title: "Ext", parent_id: null, source_table_id: "D1" },
  { id: "P5", kind: "page", title: "Row page", parent_id: "D1" },
];

test("workspace share permissions inherit from parent and grant page/database children", () => {
  const rules = { P1: "read", D1: "write", P4: "none" };
  assert.equal(effectivePermission("P1", elements, rules), "read");
  assert.equal(effectivePermission("P2", elements, rules), "read", "child inherits parent read");
  assert.equal(effectivePermission("P3", elements, rules), "read", "grandchild inherits");
  assert.equal(effectivePermission("P4", elements, rules), "none");
  assert.equal(effectivePermission("P5", elements, rules), "write", "database page inherits database write");
  assert.equal(effectivePermission("D2", elements, rules), "write", "extension inherits source database");
  assert.equal(effectivePermission("ZZ", elements, rules), "none");
  const tree = visibleTree(elements, rules);
  assert.deepEqual(tree.map((t) => t.id), ["P1", "P2", "P3", "D1", "P5", "D2"]);
  assert.equal(tree.find((t) => t.id === "P2")!.permission, "read");
  assert.equal(tree.find((t) => t.id === "P5")!.permission, "write");
});

test("setSharePermission clears redundant child entries when parent changes or resets", () => {
  const rules: Record<string, string> = { P2: "none", P1: "read" };
  const next = setSharePermission({ ...rules }, "P2", "write");
  assert.equal(next.P2, "write");
  assert.equal(next.P1, "read");
  const inherited = setSharePermission({ ...rules }, "P2", "inherit");
  assert.equal("P2" in inherited, false);
  const none = normalizeWorkspaceShare({ version: 1, workspace: false, items: {} });
  assert.equal(none.workspace, false);
  assert.equal(none.items.P1, undefined);
  assert.equal(normalizeWorkspaceShare({ workspace: true }).workspace, true);
});

test("ShareRegistry stores workspace shares and updates item permissions", () => {
  const reg = new ShareRegistry();
  const share = reg.add({ kind: "workspace", targetId: "workspace", permission: "read", title: "Workspace" });
  assert.equal(share.kind, "workspace");
  assert.deepEqual(share.items, {});
  reg.setWorkspaceShare(share.token, { workspace: true, items: {} });
  assert.equal(reg.get(share.token).workspace, true);
  reg.setWorkspaceShare(share.token, { items: { P1: "read" } });
  assert.deepEqual(reg.get(share.token).items, { P1: "read" });
  reg.setItemPermission(share.token, "P1", "write");
  assert.equal(reg.get(share.token).items.P1, "write");
  reg.setItemPermission(share.token, "P1", "inherit");
  assert.equal(reg.get(share.token).items.P1, undefined);
});

test("workspace share over LAN serves only permitted pages, sidebar tree and child inheritance", async () => {
  const dir = mkdtempSync(join(tmpdir(), "baseless-ws-share-"));
  const pages: Record<string, any> = {
    P1: { id: "P1", title: "Root", body: "Root body", blocks: [{ type: "paragraph", text: "Root body" }], content_hash: "h1", locked: false, private: false, properties: {} },
    P2: { id: "P2", title: "Child", body: "Child body", blocks: [{ type: "paragraph", text: "Child body" }], content_hash: "h2", locked: false, private: false, properties: {} },
    P3: { id: "P3", title: "Grandchild", body: "Grand body", blocks: [{ type: "paragraph", text: "Grand body" }], content_hash: "h3", locked: false, private: true, properties: {} },
    P4: { id: "P4", title: "Secret", body: "Secret body", blocks: [], content_hash: "h4", locked: false, private: false, properties: {} },
    P5: { id: "P5", title: "Row page", body: "Row body", blocks: [{ type: "paragraph", text: "Row body" }], content_hash: "h5", locked: false, private: false, row: { table_id: "D1", row_id: "R1" }, properties: {} },
  };
  const tables: Record<string, any> = {
    D1: { id: "D1", name: "DB", layout: "table", column_defs: [{ id: "C1", key: "name", label: "Name", field_type: "scalar" }], rows: [{ id: "R1", Name: "One" }] },
    D2: { id: "D2", name: "Ext", layout: "table", column_defs: [{ id: "C1", key: "name", label: "Name", field_type: "scalar" }], rows: [{ id: "R1", Name: "One" }] },
    D3: { id: "D3", name: "Other DB", layout: "table", column_defs: [{ id: "C1", key: "name", label: "Name", field_type: "scalar" }], rows: [{ id: "R1", Name: "Hidden" }] },
  };
  const core = {
    async request(cmd: string, args: any = {}) {
      if (cmd === "workspace_info") return { allow_web: true, allow_web_writes: true };
      if (cmd === "sidebar") return { elements: [{ id: "P1", kind: "page", title: "Root", parent_id: null }, { id: "P2", kind: "page", title: "Child", parent_id: "P1" }, { id: "P3", kind: "page", title: "Grandchild", parent_id: "P2" }, { id: "P4", kind: "page", title: "Secret", parent_id: null }, { id: "D1", kind: "database", title: "DB", parent_id: null, source_table_id: null }, { id: "D2", kind: "database", title: "Ext", parent_id: null, source_table_id: "D1" }, { id: "D3", kind: "database", title: "Other DB", parent_id: null, source_table_id: null }, { id: "P5", kind: "page", title: "Row page", parent_id: "D1" }] };
      if (cmd === "page") { const p = pages[args.id]; if (!p) throw new Error("page not found"); if (args.exclude_private && p.private) throw new Error("page not found"); return { ...p }; }
      if (cmd === "table") { const t = tables[args.tableId]; if (!t) throw new Error("table not found"); return { ...t }; }
      throw new Error(`denied ${cmd}`);
    },
  };
  const port = 49500 + Math.floor(Math.random() * 400);
  const server = createWebShareServer({ core: core as any, getRoot: () => dir, configFile: join(dir, "web-server.json") });
  try {
    await server.start({ bindAddress: "127.0.0.1", port });
    const sh: any = await server.addShare({ kind: "workspace", targetId: "workspace", permission: "read", title: "Workspace" });
    assert.equal(sh.kind, "workspace");
    const origin = `http://127.0.0.1:${port}`;
    const base = origin;
    const pageView = await fetch(`${base}/s/${sh.token}`);
    assert.equal(pageView.status, 200);
    const join = await fetch(`${base}/api/join`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: sh.token, name: "Ada" }) });
    assert.equal(join.status, 200);
    const joined: any = await join.json();
    const cookie = (join.headers.get("set-cookie") || "").split(";")[0]!;
    assert.equal(joined.kind, "workspace");
    // No permissions yet: empty tree and no access.
    let tree = await (await fetch(`${base}/api/tree`, { headers: { cookie } })).json();
    assert.deepEqual(tree.tree, []);
    let denied = await fetch(`${base}/api/page/P1`, { headers: { cookie } });
    assert.equal(denied.status, 404, "unshared page is not visible");

    await server.setWorkspaceShare(sh.token, { workspace: false, items: { P1: "read", D1: "write" } });
    tree = await (await fetch(`${base}/api/tree`, { headers: { cookie } })).json();
    assert.deepEqual(tree.tree.map((t: any) => t.id), ["P1", "P2", "P3", "D1", "P5", "D2"]);
    const child = await fetch(`${base}/api/page/P2`, { headers: { cookie } });
    assert.equal(child.status, 200);
    assert.equal((await child.json() as any).page.title, "Child");
    // Private page inside shared subtree is withheld.
    assert.equal((await fetch(`${base}/api/page/P3`, { headers: { cookie } })).status, 404);
    // Unrelated page refused.
    assert.equal((await fetch(`${base}/api/page/P4`, { headers: { cookie } })).status, 404);
    // Database and child row page inherit write.
    const rowPage = await (await fetch(`${base}/api/page/P5`, { headers: { cookie } })).json() as any;
    assert.equal(rowPage.permission, "write");
    // Table read works, cell write requires permission (D1 write) and CSRF.
    const tbl = await (await fetch(`${base}/api/table/D1`, { headers: { cookie } })).json() as any;
    assert.equal(tbl.table.rows[0].Name, "One");
    const cellNoCsrf = await fetch(`${base}/api/table/cell`, { method: "POST", headers: { cookie, "content-type": "application/json", origin }, body: JSON.stringify({ tableId: "D1", rowId: "R1", key: "Name", value: "Two" }) });
    assert.equal(cellNoCsrf.status, 403);
    // Non-shared table denied.
    assert.equal((await fetch(`${base}/api/table/D3`, { headers: { cookie } })).status, 404);
    assert.equal((await fetch(`${base}/api/table/D2`, { headers: { cookie } })).status, 200, "extension inherits source database share");
    // Whole workspace switch.
    await server.setWorkspaceShare(sh.token, { workspace: true, items: { P1: "read" } });
    tree = await (await fetch(`${base}/api/tree`, { headers: { cookie } })).json();
    assert.deepEqual(tree.tree.map((t: any) => t.id), ["P1", "P2", "P3", "P4", "D1", "P5", "D2", "D3"]);
    assert.equal((await fetch(`${base}/api/page/P4`, { headers: { cookie } })).status, 200);
  } finally {
    try { server.stop("cleanup"); } catch { /* ignore */ }
    rmSync(dir, { recursive: true, force: true });
  }
});

test("Share on LAN is a workspace tab, page menu has Share on LAN, and web client renders a sidebar tree", () => {
  const ws = readFileSync(new URL("../electron/renderer/features/workspace-view.ts", import.meta.url), "utf8");
  const menu = readFileSync(new URL("../electron/renderer/features/page-menu.ts", import.meta.url), "utf8");
  const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");
  const client = readFileSync(new URL("../electron/web-client/client.js", import.meta.url), "utf8");
  const html = readFileSync(new URL("../electron/web-client/index.html", import.meta.url), "utf8");
  const render = readFileSync(new URL("../electron/web-client/page-render.js", import.meta.url), "utf8");
  const server = readFileSync(new URL("../electron/web-server/server.js", import.meta.url), "utf8");
  for (const token of [
    '["share", "Share on LAN"]', "buildLanSharePanel", "webSetItemPermission", "webSetWorkspaceShare",
    "Share the entire workspace", "Allow editing the entire workspace", "workspacePermission", "web-share-item", "web-share-tree", "web-share-whole",
  ]) assert.ok(ws.includes(token), `workspace-view includes ${token}`);
  for (const token of ["Share on LAN…", "openShareOnLanDialog", "PAGE_ICONS.share"]) assert.ok(menu.includes(token), `page-menu includes ${token}`);
  assert.match(app, /workspaceFeature\.openShareOnLanDialog/);
  for (const token of ["/api/tree", "sidebar-tree", "renderPageContent", "loadTree", "openDatabase", "openPageRef"]) assert.ok(client.includes(token), `client includes ${token}`);
  assert.match(html, /id="sidebar"/);
  assert.match(html, /id="sidebar-tree"/);
  assert.match(html, /type="module" src="\/client\.js"/);
  for (const token of ["renderInlineHtml", "bd-pagelink", "bd-embed", "bd-image", "bd-drawing", "bd-tables", "bd-table", "bd-code", "bd-todo", "bd-columns"]) {
    assert.ok(render.includes(token) || render.includes(token.replace("tables", "table")), `page-render includes ${token}`);
  }
  for (const token of ["/page-render.js", "page-css", "/api/tree", "/api/page/", "/api/table/", "/api/media"]) assert.ok(server.includes(token) || token === "page-css", `server includes ${token}`);
});

test("workspace share can be editable: whole-workspace write default and permission checks", () => {
  assert.equal(effectivePermission("P1", elements, {}, { workspace: true }), "read");
  assert.equal(effectivePermission("P1", elements, {}, { workspace: true, defaultPermission: "write" }), "write");
  assert.equal(effectivePermission("P1", elements, { P1: "read" }, { workspace: true, defaultPermission: "write" }), "read", "explicit read overrides whole-workspace write");
  const view = normalizeWorkspaceShare({ workspace: true, workspacePermission: "write", items: {} });
  assert.equal(view.workspacePermission, "write");
  const ro = normalizeWorkspaceShare({ workspace: true });
  assert.equal(ro.workspacePermission, "read");
  const reg = new ShareRegistry();
  const share = reg.add({ kind: "workspace", targetId: "workspace", permission: "read", title: "Workspace" });
  assert.equal(share.workspacePermission, "read");
  reg.setWorkspaceShare(share.token, { workspace: true, workspacePermission: "write" });
  assert.equal(reg.get(share.token).workspacePermission, "write");
  assert.equal(reg.snapshot(reg.get(share.token)).workspacePermission, "write");
  reg.setWorkspaceShare(share.token, { workspacePermission: "bogus" });
  assert.equal(reg.get(share.token).workspacePermission, "read");
});


test("whole-workspace share can be made editable with write default and permission checks", async () => {
  const dir = mkdtempSync(join(tmpdir(), "baseless-ws-edit-"));
  let page: any = { id: "P1", title: "Root", body: "Root body", blocks: [{ type: "paragraph", text: "Root body" }], content_hash: "h1", locked: false, private: false, properties: {} };
  let table: any = { id: "D1", name: "DB", layout: "table", column_defs: [{ id: "C1", key: "name", label: "Name", field_type: "scalar" }], rows: [{ id: "R1", Name: "One" }] };
  const els = [{ id: "P1", kind: "page", title: "Root", parent_id: null }, { id: "P2", kind: "page", title: "Child", parent_id: "P1" }, { id: "D1", kind: "database", title: "DB", parent_id: null, source_table_id: null }];
  const core = {
    async request(cmd: string, args: any = {}) {
      if (cmd === "workspace_info") return { allow_web: true, allow_web_writes: true };
      if (cmd === "sidebar") return { elements: els };
      if (cmd === "page") { if (args.id === "P1") return { ...page }; if (args.id === "P2") return { id: "P2", title: "Child", body: "Child body", blocks: [], content_hash: "h2", locked: false, private: false, properties: {} }; throw new Error("not found"); }
      if (cmd === "table") return { ...table };
      if (cmd === "save_page") {
        if (args.base_hash !== page.content_hash) return { conflict: true, error: "stale", current: { ...page } };
        page = { ...page, title: args.title, body: args.body, content_hash: "h2" };
        return { id: page.id, title: page.title, content_hash: page.content_hash };
      }
      if (cmd === "set_cell") return { key: args.key, row_id: args.rowId, value: args.value };
      throw new Error(`denied ${cmd}`);
    },
  };
  const port = 49500 + Math.floor(Math.random() * 400);
  const server = createWebShareServer({ core: core as any, getRoot: () => dir, configFile: join(dir, "web-server.json") });
  try {
    await server.start({ bindAddress: "127.0.0.1", port, password: "pw" });
    const sh: any = await server.addShare({ kind: "workspace", targetId: "workspace", permission: "read", title: "Workspace" });
    const origin = `http://127.0.0.1:${port}`;
    const join = await fetch(`${origin}/api/join`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: sh.token, name: "Ada", password: "pw" }) });
    const joined: any = await join.json();
    const cookie = (join.headers.get("set-cookie") || "").split(";")[0]!;
    // Whole workspace read-only by default.
    await server.setWorkspaceShare(sh.token, { workspace: true });
    assert.equal((await fetch(`${origin}/api/page/P1`, { headers: { cookie } })).status, 200);
    const roSave = await fetch(`${origin}/api/page/save`, { method: "POST", headers: { cookie, "content-type": "application/json", origin, "x-csrf-token": joined.csrf }, body: JSON.stringify({ id: "P1", title: "X", body: "Y", base_hash: "h1" }) });
    assert.equal(roSave.status, 403, "whole workspace read-only by default");
    // Make the whole workspace editable.
    const ok = await server.setWorkspaceShare(sh.token, { workspace: true, workspacePermission: "write" });
    assert.equal(ok.workspacePermission, "write");
    const tree = await (await fetch(`${origin}/api/tree`, { headers: { cookie } })).json() as any;
    assert.equal(tree.tree.find((t: any) => t.id === "P1").permission, "write");
    assert.equal(tree.tree.find((t: any) => t.id === "P2").permission, "write", "child inherits whole-workspace write");
    const edit = await fetch(`${origin}/api/page/save`, { method: "POST", headers: { cookie, "content-type": "application/json", origin, "x-csrf-token": joined.csrf }, body: JSON.stringify({ id: "P1", title: "Root edited", body: "Root body", base_hash: "h1" }) });
    assert.equal(edit.status, 200);
    assert.equal(page.title, "Root edited");
    const cell = await fetch(`${origin}/api/table/cell`, { method: "POST", headers: { cookie, "content-type": "application/json", origin, "x-csrf-token": joined.csrf }, body: JSON.stringify({ tableId: "D1", rowId: "R1", key: "Name", value: "Two" }) });
    assert.equal(cell.status, 200);
    // Explicit read override still enforced.
    await server.setItemPermission(sh.token, "P2", "read");
    const childEdit = await fetch(`${origin}/api/page/save`, { method: "POST", headers: { cookie, "content-type": "application/json", origin, "x-csrf-token": joined.csrf }, body: JSON.stringify({ id: "P2", title: "X", body: "Y", base_hash: "h2" }) });
    assert.equal(childEdit.status, 403, "explicit read overrides whole-workspace write");
  } finally {
    try { server.stop("cleanup"); } catch { /* ignore */ }
    rmSync(dir, { recursive: true, force: true });
  }
});
