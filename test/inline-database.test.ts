import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  parseInlineConfig,
  serializeInlineConfig,
  newInlineConfig,
  upsertInlineView,
  deleteInlineView,
  setInlineActiveView,
  reorderInlineViews,
  updateInlineViewOptions,
  buildInlineTableData,
} from "../electron/renderer/inline-database.js";

test("inline database config round-trips and starts with All rows table view", () => {
  const cfg = newInlineConfig("TBL-1", { id: "INL-test1" });
  assert.equal(cfg.id, "INL-test1");
  assert.equal(cfg.table_id, "TBL-1");
  assert.equal(cfg.layout, "table");
  assert.deepEqual(cfg.views, []);
  assert.equal(cfg.active_view_id, null);
  assert.equal(cfg.view_tabs_position, "left");
  assert.equal(cfg.full_width, false);
  const wide = { ...cfg, full_width: true };
  assert.equal(parseInlineConfig(serializeInlineConfig(wide)).full_width, true);
  const parsed = parseInlineConfig(serializeInlineConfig(cfg));
  assert.deepEqual(parsed, cfg);
  assert.equal(parseInlineConfig("not json"), null);
  assert.equal(parseInlineConfig(JSON.stringify({ table_id: "" })), null);
});

test("inline views are edited locally without touching the database's core views", () => {
  let cfg = newInlineConfig("TBL-1", { id: "INL-test1" });
  const created = upsertInlineView(cfg, {
    tableId: "TBL-1",
    name: "Open",
    filter: { combinator: "and", children: [{ field: "status", op: "=", value: "Open" }] },
    layout: "board",
    board: { by: "status", card_size: "small" },
  });
  assert.match(created.view.id, /^IV-/);
  assert.equal(created.view.name, "Open");
  assert.equal(created.view.layout, "board");
  assert.equal(created.config.views.length, 1);
  assert.equal(created.config.table_id, "TBL-1");
  cfg = setInlineActiveView(created.config, created.view.id).config;
  assert.equal(cfg.active_view_id, created.view.id);

  const updated = upsertInlineView(cfg, {
    id: created.view.id,
    name: "Open board",
    sort: [{ field: "title", direction: "asc" }],
    visible_columns: ["title", "status"],
    hidden_columns: ["notes"],
  });
  assert.equal(updated.view.id, created.view.id);
  assert.equal(updated.view.name, "Open board");
  assert.deepEqual(updated.view.sort, [{ field: "title", direction: "asc" }]);
  assert.deepEqual(updated.view.visible_columns, ["title", "status"]);
  assert.deepEqual(updated.view.hidden_columns, ["notes"]);
  assert.equal(updated.config.views[0].board.by, "status");
  assert.equal(updated.config.views[0].filter.children[0].value, "Open");

  const second = upsertInlineView(updated.config, { tableId: "TBL-1", name: "List", layout: "list" });
  const reordered = reorderInlineViews(second.config, [second.view.id, created.view.id]);
  assert.deepEqual(reordered.ids, [second.view.id, created.view.id]);
  assert.deepEqual(reordered.config.views.map((v: any) => v.name), ["List", "Open board"]);

  const deleted = deleteInlineView(setInlineActiveView(reordered.config, created.view.id).config, created.view.id);
  assert.equal(deleted.config.views.length, 1);
  assert.equal(deleted.config.active_view_id, null);

  const opts = updateInlineViewOptions(deleted.config, { layout: "list", view_tabs_position: "top", show_view_counts: false, row_limit: 25 });
  assert.equal(opts.layout, "list");
  assert.equal(opts.view_tabs_position, "top");
  assert.equal(opts.show_view_counts, false);
  assert.equal(opts.row_limit, 25);
});

test("inline table data overlays page-local views onto the source database rows", () => {
  let cfg = newInlineConfig("TBL-1", { id: "INL-test1" });
  const view = upsertInlineView(cfg, { tableId: "TBL-1", name: "Cards", layout: "board", board: { by: "status" } });
  cfg = setInlineActiveView(view.config, view.view.id).config;
  const raw = {
    table_id: "TBL-1",
    name: "Tasks",
    columns: ["id", "Title", "Status"],
    column_defs: [
      { id: "C1", key: "title", label: "Title", field_type: "scalar" },
      { id: "C2", key: "status", label: "Status", field_type: "scalar" },
    ],
    rows: [{ id: "R1", Title: "One", Status: "Open" }],
    total: 1,
    loaded: 1,
    has_more: false,
    views: [{ id: "VIEW-should-not-appear", name: "Database saved view", layout: "table" }],
    active_view_id: "VIEW-should-not-appear",
    layout: "table",
    list_items: null,
    board: null,
    row_limit: null,
    locked: false,
  };
  const data = buildInlineTableData(raw, cfg);
  assert.equal(data.name, "Tasks");
  assert.deepEqual(data.views.map((v: any) => v.id), [view.view.id], "core database views are not used");
  assert.equal(data.active_view_id, view.view.id);
  assert.equal(data.layout, "board");
  assert.deepEqual(data.board, { by: "status" });
  assert.deepEqual(data.rows, raw.rows);
  assert.equal(data.has_more, false);
  assert.equal(data.total, 1);
  const allRows = buildInlineTableData(raw, cfg);
  assert.equal(allRows.all_rows_count, 1);

  const source = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8") + readFileSync(new URL("../electron/renderer/features/sidebar-feature.ts", import.meta.url), "utf8") + readFileSync(new URL("../electron/renderer/features/block-row-view.ts", import.meta.url), "utf8") + readFileSync(new URL("../electron/renderer/features/editor-commands.ts", import.meta.url), "utf8");
  for (const token of [
    "inline-database",
    "openInlineDatabaseChooser",
    "renderInlineDatabaseBlock",
    "openInlineDatabase",
    "inlineKeyFor",
    "inlineViewOptions",
    "inlineDatabaseRowFor",
    "inline_databases",
    "Use an existing database",
    "Create a new database",
    "Open this database in its full view",
  ]) {
    assert.ok(source.includes(token), `app.js should include ${token}`);
  }
  const guide = readFileSync(new URL("../docs/guide/docs/03-databases.md", import.meta.url), "utf8");
  assert.match(guide, /inline database/i);
  assert.match(guide, /\/inline-database/);
});


test("typing inside an inline database keeps keyboard events out of block editing", () => {
  const source = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8") + readFileSync(new URL("../electron/renderer/features/block-row-view.ts", import.meta.url), "utf8");
  const selectable = /const selectableAttrs = \(\) => \(\{[\s\S]{0,700}?\n    \}\);/.exec(source)?.[0] ?? "";
  assert.ok(selectable, "found selectableAttrs");
  assert.match(selectable, /closest\?\.\("input, textarea/, "interactive descendants handle their own keys");
  assert.match(source, /const NON_EDITABLE_BLOCKS = new Set\(\[[^\]]*"inlinedb"/);
  assert.match(source, /if \(getNonEditableBlocks\(\)\.has\(block\.type\)\) \{/);
});
