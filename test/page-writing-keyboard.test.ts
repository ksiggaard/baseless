import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { moveBlockSideways, deleteBlocksAt } from "../electron/renderer/block-nav.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const pageEditor = readFileSync(new URL("../electron/renderer/features/page-editor-view.ts", import.meta.url), "utf8");
const blockControls = readFileSync(new URL("../electron/renderer/features/block-controls.ts", import.meta.url), "utf8");
const inlineMarkdown = readFileSync(new URL("../electron/renderer/features/inline-markdown.ts", import.meta.url), "utf8");
const blockInteractions = readFileSync(new URL("../electron/renderer/features/block-interactions.ts", import.meta.url), "utf8");
const appShell = readFileSync(new URL("../electron/renderer/features/app-shell.ts", import.meta.url), "utf8");
const blockRowView = readFileSync(new URL("../electron/renderer/features/block-row-view.ts", import.meta.url), "utf8");
const editorCommands = readFileSync(new URL("../electron/renderer/features/editor-commands.ts", import.meta.url), "utf8");

const B = (type: string, text = "") => ({ type, text });

test("ArrowLeft/Right cross text and selectable non-text blocks without jumping to the title", () => {
  const blocks = [B("paragraph", "a"), B("divider"), B("image"), B("paragraph", "b")];
  assert.deepEqual(moveBlockSideways(blocks, 3, "left"), { index: 2, mode: "select" });
  assert.deepEqual(moveBlockSideways(blocks, 2, "left"), { index: 0, mode: "focus", caret: "end" });
  assert.equal(moveBlockSideways(blocks, 0, "left"), null, "left from the first block does not jump to the title");
  assert.deepEqual(moveBlockSideways(blocks, 0, "right"), { index: 2, mode: "select" });
  assert.deepEqual(moveBlockSideways(blocks, 3, "right"), null);
});

test("focusBlock focuses synchronously when the row exists and supports an explicit caret offset", () => {
  const fn = /function focusBlock\([^)]*\)[\s\S]*?\n  \}/.exec(editorCommands)?.[0] ?? "";
  assert.ok(fn, "found focusBlock");
  assert.match(fn, /cancelAnimationFrame\(pendingBlockFocusFrame\)/);
  assert.match(fn, /if \(row && row\.isConnected\) \{ applyFocus\(\); return; \}/);
  assert.match(fn, /pendingBlockFocusFrame = requestAnimationFrame/);
  assert.match(fn, /typeof offset === "number"/);
  assert.match(fn, /pointAtTextOffset\(editable, offset\)/);
});

test("caret edge detection uses editable text offsets, not first/last node heuristics", () => {
  assert.match(editorCommands, /function caretOffsetInEditable\([^)]*\)/);
  assert.match(editorCommands, /textOffsetIn\(editable, range\.startContainer, range\.startOffset\)/);
  const onKey = blockRowView.slice(blockRowView.indexOf("function onBlockKeydown("));
  assert.ok(onKey, "found onBlockKeydown");
  assert.doesNotMatch(onKey, /anchorNode/, "caretAtStart must not rely on anchorNode identity");
  assert.doesNotMatch(onKey, /range\.startOffset === \(range\.startContainer\.textContent \|\| ""\)\.length/);
  assert.match(onKey, /caretOffsetInEditable\(editable\) === 0/);
  assert.match(onKey, /editableTextLength\(editable\)/);
});

test("ArrowUp/Down block navigation only intercepts collapsed carets", () => {
  const onKey = blockRowView.slice(blockRowView.indexOf("function onBlockKeydown("));
  const block = onKey.slice(onKey.indexOf('if ((e.key === "ArrowUp" || e.key === "ArrowDown") && !e.shiftKey)'));
  assert.match(block, /sel && sel\.rangeCount && sel\.isCollapsed/);
});

test("Tab never escapes the writing surface and preserves the caret when indenting lists", () => {
  const onKey = blockRowView.slice(blockRowView.indexOf("function onBlockKeydown("));
  const tab = onKey.slice(onKey.indexOf('if (e.key === "Tab")'));
  assert.match(tab, /e\.preventDefault\(\);\n\s+if \(!getListTypes\(\)\.has\(block\.type\)\) return;/);
  assert.match(tab, /const caretOff = caretOffsetInEditable\(editable\)/);
  assert.match(tab, /focusBlock\(block\.__uid, "start", caretOff\)/);
});

test("Enter splitting preserves inline markdown and puts the caret at the start of the new block", () => {
  const onKey = blockRowView.slice(blockRowView.indexOf("function onBlockKeydown("));
  const enter = onKey.slice(onKey.indexOf('if (e.key === "Enter" && !e.shiftKey)'));
  assert.match(enter, /rangeFragmentMarkdown\(before\)/);
  assert.match(enter, /rangeFragmentMarkdown\(after\)/);
  assert.match(enter, /focusBlock\(next\.__uid, "start"\)/);
});

test("Backspace/Delete merges keep the caret at the join point instead of jumping to the end", () => {
  const onKey = blockRowView.slice(blockRowView.indexOf("function onBlockKeydown("));
  assert.match(onKey, /const junction = editableTextLength\(editable\);/);
  assert.match(onKey, /focusBlock\(block\.__uid, "start", junction\)/);
  assert.match(onKey, /const prevEditable = document\.querySelector\(`\[data-block-uid="\$\{prev\.__uid\}"\]/);
  assert.match(onKey, /focusBlock\(prev\.__uid, "start", prevLen\)/);
});

test("inline formatting rerender preserves the caret offset", () => {
  const row = blockRowView.slice(blockRowView.indexOf("function renderBlockRow("), blockRowView.indexOf("\n  function slashQueryAtEnd("));
  const inputStart = row.indexOf("oninput: (e");
  const input = row.slice(inputStart, row.indexOf("onkeydown: (e", inputStart));
  assert.match(input, /syncEditableInlineRendering\(target, block\.text \|\| ""\)/);
  const sync = /function syncEditableInlineRendering\([^)]*\)[\s\S]*?\n  \}/.exec(inlineMarkdown)?.[0] ?? "";
  assert.match(sync, /const caretOff = caretOffsetInEditable\(editable\)/);
  assert.match(sync, /pointAtTextOffset\(editable, caretOff\)/);
  assert.match(sync, /if \(caretOff != null\) \{[\s\S]*?pointAtTextOffset\(editable, caretOff\)[\s\S]*?\} else \{/, "restore offset when available");
});

test("code blocks use the same block navigation, only merge text blocks, and do not steal focus on failed selection", () => {
  const code = /function onCodeKeydown\([^)]*\)[\s\S]*?\n  \}/.exec(blockControls)?.[0] ?? "";
  assert.ok(code, "found onCodeKeydown");
  assert.match(code, /moveBlock\(blocks, idx, "up"\)/);
  assert.match(code, /moveBlock\(blocks, idx, "down"\)/);
  assert.match(code, /moveBlockSideways\(blocks, idx, "left"\)/);
  assert.match(code, /moveBlockSideways\(blocks, idx, "right"\)/);
  assert.match(code, /applyBlockNav\(blocks, r\)/);
  assert.match(code, /navKind\(prev\.type\) === "text"/);
  const extend = /function extendSelectionAcrossBlocks\([^)]*\)[\s\S]*?\n  \}/.exec(editorCommands)?.[0] ?? "";
  assert.ok(extend, "found extendSelectionAcrossBlocks");
  assert.match(extend, /if \(targetEditable\.classList\?\.contains\("code-input"\)\) \{\s*\/\/[^\n]*\n\s*\/\/[^\n]*\n\s*return false;\s*\}/);
  assert.match(app, /import \{[^}]*moveBlockSideways[^}]*\} from "\.\/block-nav\.js"/);
});

test("bulk block deletion picks a predictable focus target instead of dropping focus", () => {
  const blocks = [
    { __uid: 1, type: "paragraph", text: "a" },
    { __uid: 2, type: "paragraph", text: "b" },
    { __uid: 3, type: "paragraph", text: "c" },
    { __uid: 4, type: "paragraph", text: "d" },
  ];
  let r = deleteBlocksAt(blocks, [1, 2]);
  assert.deepEqual(r.blocks.map((b: any) => b.__uid), [1, 4]);
  assert.deepEqual(r.focus, { index: 1, caret: "start" });
  r = deleteBlocksAt(blocks, [2, 3]);
  assert.deepEqual(r.focus, { index: 1, caret: "end" });
  r = deleteBlocksAt(blocks, [0, 1, 2, 3]);
  assert.equal(r.blocks.length, 1);
  assert.deepEqual(r.focus, { index: 0, caret: "start" });
});

test("deleting marquee-selected blocks and multi-block selections restore focus synchronously", () => {
  const del = /function deleteSelectedBlocks\(\)[\s\S]*?\n  \}/.exec(blockInteractions)?.[0] ?? "";
  assert.ok(del, "found deleteSelectedBlocks");
  assert.match(del, /deleteBlocksAt\(all, indices\)/);
  assert.match(del, /focusBlock\(target\.__uid, focus\.caret\)/);
  const byUids = /function deleteBlocksByUids\([^)]*\)[\s\S]*?\n  \}/.exec(blockInteractions)?.[0] ?? "";
  assert.ok(byUids, "found deleteBlocksByUids");
  assert.match(byUids, /focusBlock\(target\.__uid, focus\.caret\)/);
  const multi = /function deleteMultiBlockSelection\([^)]*\)[\s\S]*?\n  \}/.exec(blockInteractions)?.[0] ?? "";
  assert.ok(multi, "found deleteMultiBlockSelection");
  assert.doesNotMatch(multi, /requestAnimationFrame\(/, "restore focus without a frame delay");
  assert.match(multi, /focusBlock\(startBlock\.__uid, "start", caretOffset\)/);
});

test("stale blur handlers from a replaced block DOM cannot overwrite rerendered block text", () => {
  const row = blockRowView.slice(blockRowView.indexOf("function renderBlockRow("), blockRowView.indexOf("\n  function slashQueryAtEnd("));
  const blur = row.slice(row.indexOf("onblur: (e"), row.indexOf("onpaste: (e"));
  assert.match(blur, /const liveEditable = document\.querySelector\(`\[data-block-uid="\$\{uid\}"\] \[contenteditable="true"\]`\)/);
  assert.match(blur, /e\.target !== liveEditable/);
  assert.match(blur, /e\.target\.__stale/);
  const rerender = /function rerenderMain\(\)[\s\S]*?\n  \}/.exec(appShell)?.[0] ?? "";
  assert.ok(rerender, "found rerenderMain");
  assert.match(rerender, /markMainStale\(old\)|__stale = true/);
});

test("Enter in the page title moves the caret into the first block instead of dropping focus", () => {
  const title = /class: "page-title view-title"[\s\S]*?onkeydown: \(e(?:: any)?\) => \{[\s\S]*?\n\s*\},/.exec(pageEditor)?.[0] ?? "";
  assert.ok(title, "found page title keydown");
  const enter = title.slice(title.indexOf('if (e.key === "Enter"'), title.indexOf('if (e.key === "ArrowDown"'));
  assert.ok(enter, "found title Enter branch");
  assert.match(enter, /applyBlockNav\(blocks, moveBlock\(blocks, -1, "down"\)\)/);
});
