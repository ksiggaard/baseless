import assert from "node:assert/strict";
import { test } from "node:test";
import { existsSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  MERMAID_LANG, isMermaidLang, mermaidThemeName, mermaidErrorText, MERMAID_TEMPLATE,
} from "../electron/renderer/mermaid-block.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const app = readFileSync(join(root, "electron/renderer/app.js"), "utf8");
const css = readFileSync(join(root, "electron/renderer/styles.css"), "utf8");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const credits = readFileSync(join(root, "electron/renderer/credits-data.js"), "utf8");
const creditsMd = readFileSync(join(root, "CREDITS.md"), "utf8");
const guidePages = readFileSync(join(root, "docs/guide/docs/02-pages.md"), "utf8");
const guideCommands = readFileSync(join(root, "docs/guide/docs/07-commands.md"), "utf8");
const adrIndex = readFileSync(join(root, "docs/adr/README.md"), "utf8");

test("mermaid block helpers identify the language, theme and friendly errors", () => {
  assert.equal(MERMAID_LANG, "mermaid");
  assert.equal(isMermaidLang("mermaid"), true);
  assert.equal(isMermaidLang("Mermaid"), true);
  assert.equal(isMermaidLang("shell"), false);
  assert.equal(isMermaidLang(""), false);
  assert.equal(mermaidThemeName(true), "dark");
  assert.equal(mermaidThemeName(false), "default");
  assert.match(mermaidErrorText(new Error("Parse error on line 2")), /Parse error on line 2/);
  assert.doesNotMatch(mermaidErrorText(new Error("bad\n    at foo (x.js:1:2)")), /at foo/);
  assert.match(mermaidErrorText(""), /diagram/i);
  assert.match(MERMAID_TEMPLATE, /graph (TD|LR|TB)/);
});

test("Mermaid is bundled locally and added to language picker and slash menu", () => {
  assert.ok(pkg.dependencies.mermaid, "mermaid is an npm dependency");
  assert.ok(pkg.scripts["build:mermaid"], "has a build:mermaid bundle script");
  const entry = join(root, "electron/renderer/mermaid-entry.js");
  const bundle = join(root, "electron/renderer/mermaid.bundle.js");
  assert.ok(existsSync(entry), "mermaid-entry.js exists");
  assert.ok(existsSync(bundle), "mermaid.bundle.js is committed");
  assert.ok(statSync(bundle).size > 100_000, "mermaid bundle is not an empty placeholder");
  assert.match(app, /from "\.\/mermaid-block\.js"/);
  assert.match(app, /import\("\.\/mermaid\.bundle\.js"\)/);
  assert.match(app, /\["mermaid", "Mermaid"\]/);
  assert.match(app, /type: "__mermaid"/);
  assert.match(app, /MERMAID_TEMPLATE/);
});

test("code blocks render a sanitized Mermaid preview, live update and friendly errors", () => {
  const render = /function renderCodeBlock\(block, uid, blocks\)[\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(render, "found renderCodeBlock");
  assert.match(render, /isMermaidLang\(lang\)/);
  assert.match(render, /mermaid-preview/);
  assert.match(render, /scheduleMermaidRender/);
  assert.match(render, /updateCodeHighlight\(codeBlockEl, newText, block\.lang\)[\s\S]{0,180}mermaid/i);
  assert.match(app, /function scheduleMermaidRender\(/);
  assert.match(app, /function renderMermaidPreview\(/);
  assert.match(app, /securityLevel:\s*"strict"/);
  assert.match(app, /mermaid\.parse\(/);
  assert.match(app, /mermaid\.render\(/);
  assert.match(app, /suppressErrorRendering:\s*true/);
  assert.match(app, /mermaid-error/);
  assert.match(app, /mermaidThemeName\(/);
  // Revision history previews support Mermaid code blocks too.
  const rev = /function renderRevisionDocument\(sel, rev\)[\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.match(rev, /isMermaidLang\(b\.lang\)/);
  for (const sel of [".mermaid-preview", ".mermaid-diagram", ".mermaid-error", ".mermaid-loading"]) {
    assert.ok(css.includes(sel), `styles.css defines ${sel}`);
  }
  assert.match(css, /\.code-block\.is-mermaid/);
});

test("guide, credits and ADR document Mermaid support and the bundled dependency", () => {
  assert.match(guidePages, /Mermaid/);
  assert.match(guidePages, /```mermaid|Mermaid diagram/);
  assert.match(guidePages, /security|untrusted|click/i);
  assert.match(guideCommands, /mermaid/i);
  assert.match(credits, /mermaid/i);
  assert.match(creditsMd, /mermaid/i);
  assert.match(adrIndex, /Mermaid/i);
});
