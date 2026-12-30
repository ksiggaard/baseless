import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

test("database rows do not show the redundant hover OPEN overlay beside the drag handle", () => {
  const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");
  const databaseRowMenus = readFileSync(new URL("../electron/renderer/features/database-row-menus.ts", import.meta.url), "utf8");
  const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
  assert.doesNotMatch(app, /title-open-btn|rowOpenButton/);
  assert.doesNotMatch(css, /\.title-open-btn/);
  // Opening a row page is still available from the row handle menu.
  assert.match(app + databaseRowMenus, /item\("Open page", "open_in_new"/);
});

test("Ctrl/Cmd-clicking a row name opens its page; the page icon swaps to a larger drag handle on hover", () => {
  const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");
  const databaseRowMenus = readFileSync(new URL("../electron/renderer/features/database-row-menus.ts", import.meta.url), "utf8");
  const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
  const guide = readFileSync(new URL("../docs/guide/docs/03-databases.md", import.meta.url), "utf8");
  assert.match(app, /\(e\.ctrlKey \|\| e\.metaKey\) && row\.page/);
  assert.match(app, /\$\{PRIMARY_MOD\}-click to open page/);
  assert.doesNotMatch(app, /Ctrl\/Cmd-click to open page/);
  const handle = /\.cell-row-handle\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.match(handle, /opacity:\s*0\b/, "drag handle is hidden until row hover (icon swap)");
  assert.match(handle, /pointer-events:\s*none/);
  assert.match(handle, /font-size:\s*20px/, "drag handle is larger/less subtle");
  assert.match(handle, /width:\s*24px/);
  assert.match(css, /tr\[data-row-id\]:hover \.cell-title-icon \.cell-page-glyph\s*\{[^}]*opacity:\s*0/);
  assert.match(guide, /Ctrl\/Cmd/);
  assert.match(guide, /drag handle/i);
});
