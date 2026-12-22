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
