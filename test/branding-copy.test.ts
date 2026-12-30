import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

test("README is a plain-language product page and developer docs live in DEVELOPMENT.md", () => {
  const app = readRendererSource();
  const settingsView = readFileSync(new URL("../electron/renderer/features/settings-view.ts", import.meta.url), "utf8");
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  const dev = readFileSync(new URL("../DEVELOPMENT.md", import.meta.url), "utf8");
  const welcome = readFileSync(new URL("../docs/guide/docs/00-welcome.md", import.meta.url), "utf8");
  const guide = readFileSync(new URL("../docs/guide/docs/06-workspace.md", import.meta.url), "utf8");

  // README stays a welcoming product page: no storage jargon or dev commands.
  assert.match(readme, /folder you choose/i);
  assert.match(readme, /What you can do/i);
  assert.match(readme, /Download/i);
  assert.match(readme, /DEVELOPMENT\.md/);
  assert.doesNotMatch(readme, /NDJSON|SQLite|YAML|frontmatter|npm test|cargo build|protocol/i);

  // Developer material moved to a dedicated file.
  assert.match(dev, /## Layout/);
  assert.match(dev, /npm test/);
  assert.match(dev, /cargo build --release/);
  assert.match(dev, /NDJSON protocol/i);

  // App/guide surfaces stay plain too.
  assert.doesNotMatch(app, /stored as plain markdown files|structured change logs|disposable local search index|SQLite ANALYZE/);
  assert.match(settingsView, /private, local-first home for your notes and databases/);
  assert.match(settingsView, /saved in a folder you choose/);
  assert.doesNotMatch(welcome, /NDJSON|SQLite/);
  assert.doesNotMatch(guide, /YAML frontmatter|SQLite|\bNDJSON\b|segment_id|\bHLC\b/);
  assert.match(guide, /previews only the parts that conflict/);
});
