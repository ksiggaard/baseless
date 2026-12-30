import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { nextMarqueeSelection } from "../electron/renderer/selection.js";

test("dragging across database rows draws a selection rectangle and selects the intersected rows", () => {
  const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");
  const databaseRowEdit = readFileSync(new URL("../electron/renderer/features/database-row-edit.ts", import.meta.url), "utf8");
  const renderer = app + databaseRowEdit;
  const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
  const guide = readFileSync(new URL("../docs/guide/docs/03-databases.md", import.meta.url), "utf8");
  for (const token of ["startRowMarquee", "updateRowMarquee", "rowMarquee", "db-row-marquee", "row-marquee-active"]) {
    assert.ok(renderer.includes(token) || css.includes(token), `missing ${token}`);
  }
  assert.match(renderer, /querySelectorAll\(`\.db-table-editor table\.db-grid\[data-table-id="\$\{CSS\.escape\(tableId\)\}"\] tbody tr\[data-row-id\]`\)/);
  assert.match(renderer, /state\.rowSelection\[[^\]]+\] = new Set\(m\.ids\)|state\.rowSelection\[[^\]]+\] = new Set\(sel\)|state\.rowSelection\[tableIdNow\] = new Set\(m\.ids\)/);
  assert.match(renderer, /e\.ctrlKey \|\| e\.metaKey/);
  assert.match(css, /\.db-row-marquee\s*\{/);
  assert.match(css, /body\.row-marquee-active/);
  assert.match(guide, /selection box|drag across rows/i);
});


test("database row marquee works from list view and empty row areas too", () => {
  const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");
  const blockInteractions = readFileSync(new URL("../electron/renderer/features/block-interactions.ts", import.meta.url), "utf8");
  const databaseRowEdit = readFileSync(new URL("../electron/renderer/features/database-row-edit.ts", import.meta.url), "utf8");
  const renderer = app + blockInteractions + databaseRowEdit;
  const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
  const guide = readFileSync(new URL("../docs/guide/docs/03-databases.md", import.meta.url), "utf8");
  // Row hit-testing/painting covers both table rows and list rows.
  assert.match(renderer, /querySelectorAll\(`\.db-table-editor \.db-list\[data-table-id="\$\{CSS\.escape\(tableId\)\}"\] \.db-list-item\[data-row-id\]`\)/);
  // List rows get a selected state class and the list container carries its table id.
  assert.match(app, /"data-table-id": tableId/);
  assert.ok(app.includes('db-list-item${selected ? " row-selected" : ""}'));
  assert.match(css, /\.db-list-item\.row-selected\s*\{/);
  // Selection bar supports list layout too.
  assert.match(app, /\(layout === "table" \|\| layout === "list"\) && sel\.size > 0/);
  // Dragging from a list row suppresses the follow-up click; empty editor areas start the marquee.
  assert.ok(renderer.includes("fromRowClick"));
  assert.ok(renderer.includes("suppressClick"));
  assert.match(renderer, /addEventListener\("click", suppressClick, true\)/);
  assert.ok(renderer.includes('closest(".db-list-item[data-row-id]")'));
  assert.ok(renderer.includes("db-list-wrap"));
  assert.ok(renderer.includes("main.main .db-table-editor"));
  assert.ok(renderer.includes('.querySelector(".db-list[data-table-id]")'));
  assert.match(guide, /list view|list rows|across list/i);
});


test("holding Shift while dragging inverts the existing row selection", () => {
  assert.deepEqual([...nextMarqueeSelection(new Set(["a", "b"]), ["b", "c"], "invert")].sort(), ["a", "c"]);
  assert.deepEqual([...nextMarqueeSelection(new Set(["a"]), ["b"], "invert")].sort(), ["a", "b"]);
  assert.deepEqual([...nextMarqueeSelection(new Set(["a", "b"]), ["a", "b"], "invert")], []);
  assert.deepEqual([...nextMarqueeSelection(new Set(["a"]), ["b", "c"], "add")].sort(), ["a", "b", "c"]);
  assert.deepEqual([...nextMarqueeSelection(new Set(["a"]), ["b"], "replace")], ["b"]);
  // Stable across repeated updates from the same base as the rectangle changes.
  const base = new Set(["a"]);
  assert.deepEqual([...nextMarqueeSelection(base, ["a"], "invert")], []);
  assert.deepEqual([...nextMarqueeSelection(base, ["a", "b"], "invert")].sort(), ["b"]);
  const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");
  const databaseRowEdit = readFileSync(new URL("../electron/renderer/features/database-row-edit.ts", import.meta.url), "utf8");
  const renderer = app + databaseRowEdit;
  const guide = readFileSync(new URL("../docs/guide/docs/03-databases.md", import.meta.url), "utf8");
  assert.ok(renderer.includes("nextMarqueeSelection"));
  assert.match(renderer, /e\.shiftKey/);
  assert.match(renderer, /invert/);
  assert.match(guide, /Shift/i);
  assert.match(guide, /invert|toggle/i);
});
