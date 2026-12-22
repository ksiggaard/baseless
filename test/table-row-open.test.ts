import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

test("database rows do not show the redundant hover OPEN overlay beside the drag handle", () => {
  const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");
  const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
  assert.doesNotMatch(app, /title-open-btn|rowOpenButton/);
  assert.doesNotMatch(css, /\.title-open-btn/);
  // Opening a row page is still available from the row handle menu.
  assert.match(app, /item\("Open page", "open_in_new"/);
});

test("Ctrl/Cmd-clicking a row name opens its page and the drag handle stays discoverable", () => {
  const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");
  const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
  const guide = readFileSync(new URL("../docs/guide/docs/03-databases.md", import.meta.url), "utf8");
  assert.match(app, /\(e\.ctrlKey \|\| e\.metaKey\) && row\.page/);
  assert.match(app, /Ctrl\/Cmd-click to open row page/);
  const handle = /\.cell-row-handle\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.match(handle, /opacity:\s*\.45/, "drag handle is visible by default (not hover-only)");
  assert.doesNotMatch(handle, /pointer-events:\s*none/);
  assert.match(guide, /Ctrl\/Cmd/);
  assert.match(guide, /row handle|drag handle/i);
});
