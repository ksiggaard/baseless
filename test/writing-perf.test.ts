import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const slidesPages = readFileSync(new URL("../electron/renderer/features/slides-pages.ts", import.meta.url), "utf8");
const tableBlock = readFileSync(new URL("../electron/renderer/features/table-block-view.ts", import.meta.url), "utf8");
const blockControls = readFileSync(new URL("../electron/renderer/features/block-controls.ts", import.meta.url), "utf8");
const inlineMarkdown = readFileSync(new URL("../electron/renderer/features/inline-markdown.ts", import.meta.url), "utf8");
const blockRowView = readFileSync(new URL("../electron/renderer/features/block-row-view.ts", import.meta.url), "utf8");
const renderer = app + slidesPages + tableBlock + blockControls + inlineMarkdown + blockRowView;
const codeBlocks = readFileSync(new URL("../electron/renderer/features/code-blocks.ts", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0105-smooth-page-writing-hot-path.md", import.meta.url), "utf8");
const adrIndex = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");

test("typing uses plain-text fast path and skips redundant inline re-renders", () => {
  assert.match(renderer, /function inlineTokenSignature\(/);
  assert.match(renderer, /function inlineHtmlFromTokens\(/);
  assert.match(renderer, /function syncEditableInlineRendering\(/);
  assert.match(renderer, /editable\.children\.length === 0/);
  assert.match(renderer, /editable\.__inlineSig/);
  const blockInput = /"data-placeholder": isCode[\s\S]*?oninput: \(e(?:: any)?\) => \{[\s\S]*?\n\s*\},/.exec(renderer)?.[0] ?? "";
  assert.ok(blockInput, "found block editable input handler");
  assert.match(blockInput, /children\.length === 0 \? (?:e\.)?target\.textContent : domToMarkdown/);
  assert.match(blockInput, /syncEditableInlineRendering\(/);
  assert.doesNotMatch(blockInput, /const html = renderInlineHtml\(block\.text\)/);
  assert.doesNotMatch(blockInput, /e\.target\.innerHTML = html/);
  assert.match(blockInput, /scheduleSlidesPreviewUpdate\(\)/);
  assert.doesNotMatch(blockInput, /if \(isSlidesPageData\(state\.selection && state\.selection\.data\)\) updateSlidesPreview\(\)/);
  assert.match(renderer, /"table-cell table-cell-editable"[\s\S]*?syncEditableInlineRendering\((?:e\.)?target/);
  assert.match(renderer, /function onBlockKeydown\([\s\S]*?Fast path for ordinary character typing[\s\S]*?ctrlAllState = null;\s*return;/);
  assert.match(renderer, /function slashQueryAtEnd\(text(?:: any)?\)[\s\S]*?token\.startsWith\("\/"\)/);
});

test("slides preview and code highlighting are coalesced off the keystroke path", () => {
  assert.match(renderer, /function scheduleSlidesPreviewUpdate\(/);
  assert.match(renderer, /let slidesPreviewTimer/);
  assert.match(renderer, /setTimeout\(\(\) => \{[\s\S]*?updateSlidesPreview\(\);[\s\S]*?\}, 60\)/);
  assert.match(codeBlocks, /function scheduleCodeHighlight\(/);
  assert.match(codeBlocks, /function scheduleCodeAutoSize\(/);
  const codeInput = /codeInput\.addEventListener\("input", \(\) => \{[\s\S]*?\n\s*\}\);/.exec(renderer)?.[0] ?? "";
  assert.ok(codeInput, "found code textarea input handler");
  assert.match(codeInput, /scheduleCodeHighlight\(/);
  assert.match(codeInput, /scheduleCodeAutoSize\(/);
  assert.doesNotMatch(codeInput, /updateCodeHighlight\(codeBlockEl, newText/);
  assert.doesNotMatch(codeInput, /\bautoSize\(\);/);
});

test("body saves avoid redundant sidebar refreshes while typing", () => {
  const sched = /function scheduleBodySave\(\) \{[\s\S]*?\n(?:  )?\}/.exec(renderer)?.[0] ?? "";
  assert.ok(sched, "found scheduleBodySave");
  assert.match(sched, /skipRefresh: true/);
  assert.doesNotMatch(sched, /await refresh\(\)/);
  assert.doesNotMatch(sched, /renderSidebarItems/);
  assert.match(renderer, /if \(!historyOpts\.skipRefresh\) await refresh\(\);/);
  const snap = /function pageSnapshotFrom\([\s\S]*?\n(?:  )?\}/.exec(renderer)?.[0] ?? "";
  assert.ok(snap, "found pageSnapshotFrom");
  assert.match(snap, /blocks: \(blocks \|\| \[\]\)\.map\(stripBlockRuntime\)/);
  assert.doesNotMatch(snap, /JSON\.parse\(JSON\.stringify/);
});

test("focus preview updates and duplicate slide preview timers are coalesced", () => {
  const active = /function setActiveBlock\([^)]*\)[\s\S]*?\n  \}/.exec(blockControls)?.[0] ?? "";
  assert.ok(active, "found setActiveBlock");
  assert.match(active, /scheduleSlidesPreviewUpdate\(\)/);
  assert.doesNotMatch(active, /updateSlidesPreview\(\);/);
  const update = /function updateSlidesPreview\([\s\S]*?\n(?:  )?\}/.exec(renderer)?.[0] ?? "";
  assert.ok(update, "found updateSlidesPreview");
  assert.match(update, /if \(slidesPreviewTimer\) \{\s*clearTimeout\(slidesPreviewTimer\);\s*slidesPreviewTimer = 0;\s*\}/);
});

test("ADR-0105 records the smooth writing hot-path decisions", () => {
  assert.match(adr, /inlineTokenSignature/);
  assert.match(adr, /scheduleCodeHighlight/);
  assert.match(adr, /scheduleSlidesPreviewUpdate/);
  assert.match(adr, /skipRefresh/);
  assert.match(adrIndex, /0105-smooth-page-writing-hot-path\.md/);
});
