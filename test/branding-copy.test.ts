import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

test("user-facing branding stays plain and welcoming", () => {
  const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  const welcome = readFileSync(new URL("../docs/guide/docs/00-welcome.md", import.meta.url), "utf8");
  const guide = readFileSync(new URL("../docs/guide/docs/06-workspace.md", import.meta.url), "utf8");
  const readmeIntro = readme.split("## Layout")[0] ?? "";
  // No technical storage jargon in the welcome/about surfaces or public intro.
  assert.doesNotMatch(app, /stored as plain markdown files|structured change logs|disposable local search index|SQLite ANALYZE/);
  assert.match(app, /private, local-first home for your notes and databases/);
  assert.match(app, /saved in a folder you choose/);
  assert.doesNotMatch(welcome, /NDJSON|SQLite/);
  assert.doesNotMatch(readmeIntro, /NDJSON|SQLite/);
  assert.match(readmeIntro, /folder you choose/i);
  assert.doesNotMatch(guide, /YAML frontmatter|SQLite|\bNDJSON\b|segment_id|\bHLC\b/);
  assert.match(guide, /previews only the parts that conflict/);
});
