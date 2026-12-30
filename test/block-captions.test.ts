import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  isCaptionableBlock,
  normalizeCaption,
  encodeCaptionMarker,
  parseCaptionMarker,
} from "../electron/renderer/caption-block.js";
import { parseMarkdownBlocks } from "../electron/renderer/md-blocks.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const blockInteractions = readFileSync(new URL("../electron/renderer/features/block-interactions.ts", import.meta.url), "utf8");
const blockRowView = readFileSync(new URL("../electron/renderer/features/block-row-view.ts", import.meta.url), "utf8");
const renderer = app + blockInteractions + blockRowView;
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0119-block-captions.md", import.meta.url), "utf8");
const index = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");

test("caption marker helpers identify captionable blocks and escape marker content", () => {
  for (const block of [
    { type: "image" },
    { type: "video" },
    { type: "drawing" },
    { type: "code", lang: "chart" },
    { type: "code", lang: "Mermaid" },
  ]) {
    assert.equal(isCaptionableBlock(block), true, JSON.stringify(block));
  }
  for (const block of [{ type: "paragraph" }, { type: "audio" }, { type: "code", lang: "js" }, { type: "code" }]) {
    assert.equal(isCaptionableBlock(block), false, JSON.stringify(block));
  }
  assert.equal(normalizeCaption("  line one\nline two  "), "line one line two");
  assert.equal(normalizeCaption("   "), "");
  const marker = encodeCaptionMarker("A --> B & C\nnext line");
  assert.ok(marker.startsWith("<!-- baseless-caption: "));
  assert.match(marker, /--&gt;/);
  assert.doesNotMatch(marker, /A --> B/);
  assert.equal(parseCaptionMarker(marker), "A --> B & C next line");
  assert.equal(parseCaptionMarker("<!-- baseless-caption: plain -->"), "plain");
  assert.equal(parseCaptionMarker("not a caption"), null);
  assert.equal(encodeCaptionMarker("   "), "");
});

test("markdown block parsing attaches caption markers to multiple media and diagram blocks", () => {
  const md = [
    "![pic.png](assets/ab/pic.png){width=320}",
    "<!-- baseless-caption: A view -->",
    "",
    "[video](assets/ab/clip.webm)",
    "<!-- baseless-caption: A clip -->",
    "",
    "```chart",
    "{\"v\":1}",
    "```",
    "<!-- baseless-caption: Sales -->",
    "",
    "```mermaid",
    "graph TD",
    "  A --> B",
    "```",
    "<!-- baseless-caption: Flow -->",
  ].join("\n");
  const blocks = parseMarkdownBlocks(md);
  assert.equal(blocks.length, 4);
  assert.equal(blocks[0]!.type, "image");
  assert.equal(blocks[0]!.caption, "A view");
  assert.equal(blocks[1]!.type, "video");
  assert.equal(blocks[1]!.caption, "A clip");
  assert.equal(blocks[2]!.type, "code");
  assert.equal(blocks[2]!.lang, "chart");
  assert.equal(blocks[2]!.caption, "Sales");
  assert.equal(blocks[3]!.lang, "mermaid");
  assert.equal(blocks[3]!.caption, "Flow");
});

test("renderer renders editable block captions under supported blocks", () => {
  assert.match(app, /from "\.\/caption-block\.js"/);
  assert.match(app, /import \{[\s\S]*isCaptionableBlock[\s\S]*\} from "\.\/caption-block\.js"/);
  assert.match(renderer, /function renderBlockCaption\(/);
  assert.match(renderer, /class: `block-caption/);
  assert.match(renderer, /data-placeholder": "Add a caption…"/);
  assert.match(renderer, /function renderCaptionStack\(/);
  const stackCalls = renderer.match(/renderCaptionStack\(/g) || [];
  assert.ok(stackCalls.length >= 4, `expected media/drawing/code caption stacks, got ${stackCalls.length}`);
  assert.match(renderer, /block\.caption = text/);
  assert.match(renderer, /delete block\.caption/);
  assert.match(renderer, /if \(b\.caption\) c\.caption = b\.caption/);
  assert.match(renderer, /captionMarkdown\(b\)/);
  assert.match(css, /\.block-caption\s*\{/);
  assert.match(css, /\.block-caption-text:empty::before/);
  assert.match(css, /\.block-caption\.has-caption/);
  assert.match(css, /\.block-caption-stack/);
  assert.match(guide, /caption/i);
  assert.match(adr, /baseless-caption/);
  assert.match(adr, /caption/i);
  assert.match(index, /0119-block-captions\.md/);
});
