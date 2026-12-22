import assert from "node:assert/strict";
import { test } from "node:test";
import { buildAiContext, aiContextLabel } from "../electron/renderer/ai-context.js";

test("AI context includes workspace overview, open tabs and the current page content (clipped)", () => {
  const longBody = "A".repeat(20000);
  const ctx = buildAiContext({
    workspaceName: "Acme",
    platform: "linux",
    meta: { readonly: false },
    elements: [{ kind: "page", id: "P1", title: "Home" }, { kind: "database", id: "T1", title: "Tasks" }],
    tabs: [{ kind: "page", id: "P1", title: "Home" }],
    activeTab: 0,
    selection: { kind: "page", id: "P1", data: { title: "Home", body: longBody, blocks: [{ type: "paragraph", text: "Latest typed block" }], properties: { icon: "x" } } },
    gitStatus: { repo: true, branch: "main", dirty: true, changedCount: 2, ahead: 1, behind: 0, conflicts: [], remoteUrl: "https://example.com/repo.git" },
    settingsTab: "ai",
  });
  assert.equal(ctx.workspaceName, "Acme");
  assert.equal(ctx.platform, "linux");
  assert.equal(ctx.current.kind, "page");
  assert.equal(ctx.current.title, "Home");
  assert.equal(ctx.current.id, "P1");
  assert.equal(ctx.current.blocks[0].text, "Latest typed block");
  assert.ok(ctx.current.markdown.length < longBody.length, "long page body is clipped");
  assert.match(ctx.current.markdown, /truncated/);
  assert.equal(ctx.sidebar.length, 2);
  assert.equal(ctx.openTabs[0].title, "Home");
  assert.equal(ctx.git.repo, true);
  assert.equal(ctx.git.branch, "main");
  assert.equal(ctx.git.dirty, true);
  assert.equal(aiContextLabel(ctx), "Page · Home");
});

test("AI context summarizes database columns, views and a capped row preview", () => {
  const rows = Array.from({ length: 60 }, (_, i) => ({ id: `R${i}`, title: `Row ${i}` }));
  const selection = {
    kind: "database", id: "T1",
    data: {
      name: "Tasks", locked: false, row_limit: 50, active_view_id: "V1",
      column_defs: [{ id: "C1", key: "title", label: "Name", field_type: "scalar" }, { id: "C2", key: "status", label: "Status", field_type: "scalar" }],
      views: [{ id: "V1", name: "Open", layout: "table" }],
      rows, total: 60, loaded: 60, has_more: false,
    },
  };
  const ctx = buildAiContext({ workspaceName: "Acme", selection, elements: [], tabs: [] });
  assert.equal(ctx.current.kind, "database");
  assert.equal(ctx.current.title, "Tasks");
  assert.equal(ctx.current.columns.length, 2);
  assert.equal(ctx.current.views[0].name, "Open");
  assert.ok(ctx.current.rows.length <= 30, "row preview is capped");
  assert.equal(ctx.current.total, 60);
  assert.equal(aiContextLabel(ctx), "Database · Tasks");
});

test("AI context labels non-page views", () => {
  assert.equal(aiContextLabel(buildAiContext({ selection: { kind: "settings" }, settingsTab: "ai" })), "Settings · AI");
  assert.equal(aiContextLabel(buildAiContext({ selection: { kind: "library" } })), "Library");
  assert.equal(aiContextLabel(buildAiContext({ selection: { kind: "workspace" } })), "Workspace");
  assert.equal(aiContextLabel(buildAiContext({ selection: { kind: "welcome" } })), "Welcome");
});
