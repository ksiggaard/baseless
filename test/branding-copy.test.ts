import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

test("branding describes markdown pages plus structured database logs and a disposable SQLite index", () => {
  const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  const welcome = readFileSync(new URL("../docs/guide/docs/00-welcome.md", import.meta.url), "utf8");
  assert.doesNotMatch(app, /stored as plain markdown files/);
  assert.match(app, /pages as markdown, databases as structured change logs/);
  assert.match(readme, /Pages are markdown files/);
  assert.match(readme, /NDJSON/);
  assert.match(readme, /SQLite.*disposable/i);
  assert.match(welcome, /markdown files/);
  assert.match(welcome, /NDJSON/);
  assert.match(welcome, /SQLite/i);
});
