import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { parseMarkdownBlocks } from "../electron/renderer/md-blocks.js";
import { spoilerRedactionLines } from "../electron/renderer/spoiler-block.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const blockControls = readFileSync(new URL("../electron/renderer/features/block-controls.ts", import.meta.url), "utf8");
const blockInteractions = readFileSync(new URL("../electron/renderer/features/block-interactions.ts", import.meta.url), "utf8");
const blockRowView = readFileSync(new URL("../electron/renderer/features/block-row-view.ts", import.meta.url), "utf8");
const editorCommands = readFileSync(new URL("../electron/renderer/features/editor-commands.ts", import.meta.url), "utf8");
const renderer = app + blockControls + blockInteractions + blockRowView + editorCommands;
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
  assert.match(renderer, /const turnTypes = \[[^\]]*"spoiler"/);
  assert.match(renderer, /case "spoiler": return "```spoiler/);
});

test("spoiler redaction bars use deterministic varied ch widths per line", () => {
  const text = "secret **text**\nsecond line\n\nthird line here";
  const lines = spoilerRedactionLines(text);
  assert.equal(lines.length, 4);
  assert.deepEqual(lines, spoilerRedactionLines(text), "widths are deterministic for the same text");
  assert.equal(lines[2]!.length, 0, "empty line stays empty");
  const widths = lines.flat();
  assert.ok(widths.length >= 4);
  assert.ok(widths.every((w) => Number.isInteger(w) && w >= 1 && w <= 14));
  assert.ok(new Set(widths).size >= 3, `widths vary: ${widths.join(",")}`);
  assert.notDeepEqual(lines, spoilerRedactionLines("completely different hidden notes here"));
});

test("spoiler content is hidden by default with redaction bars, eye reveal and copy controls", () => {
  assert.match(app, /revealedSpoilers: new Set\(\)/);
  assert.match(renderer, /contenteditable: currentReadonly\(\) \|\| \(isSpoiler && !revealed\)/);
  assert.match(renderer, /spoiler-revealed/);
  assert.match(renderer, /spoilerRedactionLines\(/);
  assert.match(renderer, /spoiler-redacted/);
  assert.match(renderer, /spoiler-redact-line/);
  assert.match(renderer, /spoiler-redact-bar/);
  assert.match(renderer, /width:\$\{width\}ch/);
  assert.match(renderer, /"visibility"/);
  assert.match(renderer, /"visibility_off"/);
  assert.match(renderer, /"content_copy"/);
  assert.match(renderer, /navigator\.clipboard\.writeText/);
  assert.match(css, /\.block-spoiler \.block-editable:not\(\.spoiler-revealed\)[^}]*user-select:\s*none/);
  assert.doesNotMatch(css, /\.block-spoiler \.block-editable:not\(\.spoiler-revealed\)[^}]*filter:\s*blur/, "no blur on hidden spoilers");
  assert.match(css, /\.spoiler-redact-bar[^}]*background:\s*currentColor/);
  assert.match(css, /\.spoiler-redact-line[^}]*display:\s*flex/);
});

test("new spoilers start revealed and focused; hidden spoilers are selectable and toggleable", () => {
  assert.match(renderer, /function setSpoilerRevealed\(/);
  assert.match(renderer, /state\.revealedSpoilers\.add\(String\(uid\)\)/);
  const apply = editorCommands.slice(editorCommands.indexOf("function applyCommand("), editorCommands.indexOf("let pendingBlockFocusFrame"));
  assert.match(apply, /type === "spoiler"[\s\S]{0,120}revealedSpoilers\.add\(String\(uid\)\)/, "slash-created spoilers start revealed");
  const turn = /function turnBlockInto\([^)]*\)[\s\S]*?\n  \}/.exec(blockControls)?.[0] ?? "";
  assert.ok(turn, "found turnBlockInto");
  assert.match(turn, /type === "spoiler"[\s\S]{0,160}revealedSpoilers\.add/, "turned spoilers start revealed");
  assert.match(renderer, /spoiler-btn[\s\S]{0,500}setSpoilerRevealed\(block, !revealed/, "eye button toggles in place");
  assert.match(renderer, /attrs\.onmousedown[\s\S]{0,500}selectBlockForKeyboard\(uid\)/, "clicking a hidden spoiler selects the block");
  assert.match(renderer, /keyboardSelected[\s\S]{0,1400}setSpoilerRevealed\(block, true/, "Enter/Space reveals a selected hidden spoiler");
  assert.match(renderer, /if \(next\.type === "spoiler"\) state\.revealedSpoilers\.add/, "splitting a revealed spoiler keeps the new half revealed");
  assert.match(renderer, /function applyBlockNav\([\s\S]*?spoiler[\s\S]{0,220}selectBlockForKeyboard/, "arrow navigation selects hidden spoilers as blocks");
  assert.match(renderer, /block\.type === "spoiler"[\s\S]{0,500}setSpoilerRevealed/, "block menu can show/hide a spoiler");
  assert.match(css, /\.block-editable:focus:empty::before[^}]*opacity:\s*1/, "focused empty spoilers show their placeholder");
  assert.match(guide, /visible/i);
  assert.match(guide, /focus/i);
  assert.match(guide, /select/i);
  assert.match(guide, /Enter/i);
  const adr2 = readFileSync(new URL("../docs/adr/0072-spoiler-creation-and-selection.md", import.meta.url), "utf8");
  assert.match(adr2, /newly created spoilers/i);
  assert.match(adrIndex, /0072-spoiler-creation-and-selection\.md/);
});

test("guide and ADR document spoiler blocks", () => {
  assert.match(guide, /Spoiler/i);
  assert.match(guide, /redaction/i);
  assert.match(guide, /eye/i);
  assert.match(guide, /copy/i);
  assert.match(adr, /Spoiler/);
  assert.match(adrIndex, /spoiler block/i);
  assert.match(adrIndex, /0049/);
});
