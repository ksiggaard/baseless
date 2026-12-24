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

test("AI context includes highlighted text, selected blocks and selected rows", () => {
  const manyRows = Array.from({ length: 140 }, (_, i) => ({ id: `R${i}`, title: `Selected row ${i}` }));
  const ctx = buildAiContext({
    selection: { kind: "page", id: "P1", data: { title: "Home", blocks: [{ type: "paragraph", text: "First" }] } },
    userSelection: {
      text: "highlighted words ".repeat(400),
      blocks: [
        { index: 2, type: "heading", text: "Selected heading", depth: 1 },
        { index: 3, type: "todo", text: "Selected task", checked: true },
      ],
      rows: manyRows,
    },
  });
  assert.ok(ctx.selection, "selection summary is present");
  assert.match(ctx.selection.text, /highlighted words/);
  assert.ok(ctx.selection.text.length < 5000, "selected text is clipped");
  assert.deepEqual(ctx.selection.blocks[0], { index: 2, type: "heading", text: "Selected heading", depth: 1 });
  assert.equal(ctx.selection.blocks[1].checked, true);
  assert.equal(ctx.selection.rows.length, 100, "selected rows are capped");
  assert.equal(ctx.selection.rows_truncated, true);
  assert.equal(ctx.selection.rows[0].title, "Selected row 0");
  const label = aiContextLabel(ctx);
  assert.match(label, /^Page · Home/);
  assert.match(label, /text selected/);
  assert.match(label, /2 blocks selected/);
  assert.match(label, /100 pages selected/);

  const plain = buildAiContext({ selection: { kind: "page", id: "P1", data: { title: "Home" } } });
  assert.equal(plain.selection, null, "no selection summary when nothing is selected");
  assert.equal(aiContextLabel(plain), "Page · Home");
});

test("AI context labels non-page views", () => {
  assert.equal(aiContextLabel(buildAiContext({ selection: { kind: "settings" }, settingsTab: "ai" })), "Settings · AI");
  assert.equal(aiContextLabel(buildAiContext({ selection: { kind: "library" } })), "Library");
  assert.equal(aiContextLabel(buildAiContext({ selection: { kind: "workspace" } })), "Workspace");
  assert.equal(aiContextLabel(buildAiContext({ selection: { kind: "welcome" } })), "Welcome");
});


test("AI context hides private pages/databases, descendants, tabs, rows and selections", () => {
  const elements = [
    { kind: "page", id: "P1", title: "Public", private: false },
    { kind: "page", id: "SEC", title: "Secret", private: true, private_local: true },
    { kind: "page", id: "CHILD", title: "Secret child", private: true, private_local: false },
    { kind: "database", id: "T1", title: "Public DB", private: false },
    { kind: "database", id: "T2", title: "Secret DB", private: true, private_local: true },
  ];
  const ctx = buildAiContext({
    elements,
    tabs: [{ kind: "page", id: "P1", title: "Public" }, { kind: "page", id: "SEC", title: "Secret" }, { kind: "database", id: "T2", title: "Secret DB" }],
    activeTab: 0,
    library: { elements },
    selection: {
      kind: "database", id: "T1",
      data: {
        name: "Public DB", private: false, rows: [
          { id: "R1", title: "Public row" },
          { id: "R2", title: "Private row", private: true },
        ],
      },
    },
    userSelection: { text: "hi", rows: [{ id: "R1", title: "Public row" }, { id: "R2", title: "Private row", private: true }] },
  });
  assert.deepEqual(ctx.sidebar.map((e: any) => e.id), ["P1", "T1"]);
  assert.equal(ctx.sidebar_count, 2);
  assert.equal(ctx.context_redacted, false);
  assert.deepEqual(ctx.openTabs.map((t: any) => t.id), ["P1"]);
  assert.equal(ctx.library.count, 2);
  assert.deepEqual(ctx.current.rows.map((r: any) => r.id), ["R1"]);
  assert.deepEqual(ctx.selection.rows.map((r: any) => r.id), ["R1"]);

  // Opening a private page/database redacts the current context entirely.
  const ctxPage = buildAiContext({
    elements,
    selection: { kind: "page", id: "SEC", data: { title: "Secret", body: "top secret", blocks: [{ type: "paragraph", text: "top secret" }], private: true, private_local: true } },
    userSelection: { text: "top secret" },
  });
  assert.deepEqual(ctxPage.current, { kind: "page", id: "SEC", private: true });
  assert.equal(ctxPage.selection, null);
  assert.equal(ctxPage.context_redacted, true);
  assert.equal(aiContextLabel(ctxPage), "Private page · hidden from AI");
  assert.doesNotMatch(JSON.stringify(ctxPage), /top secret|Secret/);

  const ctxDb = buildAiContext({
    elements,
    selection: { kind: "database", id: "T2", data: { name: "Secret DB", private: true, rows: [{ id: "R1", title: "hidden" }] } },
  });
  assert.deepEqual(ctxDb.current, { kind: "database", id: "T2", private: true });
  assert.equal(aiContextLabel(ctxDb), "Private database · hidden from AI");
  assert.doesNotMatch(JSON.stringify(ctxDb), /hidden|Secret DB/);
});
