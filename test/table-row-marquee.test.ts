import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

test("dragging across database rows draws a selection rectangle and selects the intersected rows", () => {
  const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");
  const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
  const guide = readFileSync(new URL("../docs/guide/docs/03-databases.md", import.meta.url), "utf8");
  for (const token of ["startRowMarquee", "updateRowMarquee", "rowMarquee", "db-row-marquee", "row-marquee-active"]) {
    assert.ok(app.includes(token) || css.includes(token), `missing ${token}`);
  }
  assert.match(app, /querySelectorAll\(`\.db-table-editor table\.db-grid\[data-table-id="\$\{CSS\.escape\(tableId\)\}"\] tbody tr\[data-row-id\]`\)/);
  assert.match(app, /state\.rowSelection\[[^\]]+\] = new Set\(m\.ids\)|state\.rowSelection\[[^\]]+\] = new Set\(sel\)|state\.rowSelection\[tableIdNow\] = new Set\(m\.ids\)/);
  assert.match(app, /e\.ctrlKey \|\| e\.metaKey/);
  assert.match(css, /\.db-row-marquee\s*\{/);
  assert.match(css, /body\.row-marquee-active/);
  assert.match(guide, /selection box|drag across rows/i);
});
