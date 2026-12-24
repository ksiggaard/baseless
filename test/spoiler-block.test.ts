import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { parseMarkdownBlocks } from "../electron/renderer/md-blocks.js";

const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0042-spoiler-block.md", import.meta.url), "utf8");
const adrIndex = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");

test("spoiler blocks parse from a fenced spoiler block", () => {
  const blocks = parseMarkdownBlocks("before\n\n```spoiler\nsecret line\n```\n\nafter");
  assert.deepEqual(blocks.map((b) => b.type), ["paragraph", "spoiler", "paragraph"]);
  assert.equal(blocks[1]?.text, "secret line");
});

test("spoiler block is available from the slash menu and block menu", () => {
  assert.match(app, /\{ type: "spoiler", keywords: \[[^\]]*spoiler/);
  assert.match(app, /const TEXT_TYPES = new Set\(\[[^\]]*"spoiler"/);
  assert.match(app, /const turnTypes = \[[^\]]*"spoiler"/);
  assert.match(app, /case "spoiler": return "```spoiler/);
});

test("spoiler content is hidden by default with eye reveal and copy controls", () => {
  assert.match(app, /revealedSpoilers: new Set\(\)/);
  assert.match(app, /contenteditable: currentReadonly\(\) \|\| \(isSpoiler && !revealed\)/);
  assert.match(app, /spoiler-revealed/);
  assert.match(app, /"visibility"/);
  assert.match(app, /"visibility_off"/);
  assert.match(app, /"content_copy"/);
  assert.match(app, /navigator\.clipboard\.writeText/);
  assert.match(css, /\.block-spoiler \.block-editable:not\(\.spoiler-revealed\)[^}]*(filter:\s*blur|user-select:\s*none)/);
});

test("guide and ADR document spoiler blocks", () => {
  assert.match(guide, /Spoiler/i);
  assert.match(guide, /eye/i);
  assert.match(guide, /copy/i);
  assert.match(adr, /Spoiler/);
  assert.match(adrIndex, /spoiler block/i);
});
