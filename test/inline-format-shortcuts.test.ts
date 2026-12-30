import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { inlineFormatAction, INLINE_FORMAT_SHORTCUTS } from "../electron/renderer/inline-format-shortcuts.js";
import { keyboardShortcutGroups } from "../electron/renderer/keyboard-shortcuts.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const formatBar = readFileSync(new URL("../electron/renderer/features/format-bar.ts", import.meta.url), "utf8");
const inlineMarkdown = readFileSync(new URL("../electron/renderer/features/inline-markdown.ts", import.meta.url), "utf8");
const blockInteractions = readFileSync(new URL("../electron/renderer/features/block-interactions.ts", import.meta.url), "utf8");
const appShell = readFileSync(new URL("../electron/renderer/features/app-shell.ts", import.meta.url), "utf8");
const blockRowView = readFileSync(new URL("../electron/renderer/features/block-row-view.ts", import.meta.url), "utf8");
const editorCommands = readFileSync(new URL("../electron/renderer/features/editor-commands.ts", import.meta.url), "utf8");
const renderer = app + formatBar + appShell + blockRowView + editorCommands;
const guideStart = readFileSync(new URL("../docs/guide/docs/01-getting-started.md", import.meta.url), "utf8");
const guidePages = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0090-inline-format-shortcuts.md", import.meta.url), "utf8");
const adrIndex = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");

const key = (k: string, mods: Record<string, boolean> = {}, code = "") => ({
  key: k, code, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...mods,
});

test("inline format keyboard shortcuts map to every text style action", () => {
  assert.deepEqual(INLINE_FORMAT_SHORTCUTS.map((s: any) => s.kind), ["bold", "italic", "underline", "strike", "highlight", "color", "clear"]);
  assert.equal(inlineFormatAction(key("b", { ctrlKey: true })), "bold");
  assert.equal(inlineFormatAction(key("B", { metaKey: true })), "bold");
  assert.equal(inlineFormatAction(key("i", { ctrlKey: true })), "italic");
  assert.equal(inlineFormatAction(key("u", { metaKey: true })), "underline");
  assert.equal(inlineFormatAction(key("X", { ctrlKey: true, shiftKey: true })), "strike");
  assert.equal(inlineFormatAction(key("H", { metaKey: true, shiftKey: true })), "highlight");
  assert.equal(inlineFormatAction(key("C", { ctrlKey: true, shiftKey: true })), "color");
  assert.equal(inlineFormatAction(key("E", { ctrlKey: true, shiftKey: true })), "clear");
  assert.equal(inlineFormatAction(key("e", { metaKey: true, shiftKey: true })), "clear");
  assert.equal(inlineFormatAction(key("\\", { ctrlKey: true })), null);
  assert.equal(inlineFormatAction(key("", { ctrlKey: true }, "Backslash")), null);
  // Unmodified/shift variants and Alt combos are not formatting shortcuts.
  assert.equal(inlineFormatAction(key("b", { ctrlKey: true, shiftKey: true })), null);
  assert.equal(inlineFormatAction(key("x", { ctrlKey: true })), null);
  assert.equal(inlineFormatAction(key("b", { ctrlKey: true, altKey: true })), null);
  assert.equal(inlineFormatAction(key("b")), null);
  assert.equal(inlineFormatAction(key("c", { ctrlKey: true })), null);
  assert.equal(inlineFormatAction(key("e", { ctrlKey: true })), null);
  assert.equal(inlineFormatAction(null), null);
});

test("keyboard shortcut reference lists all inline formatting shortcuts", () => {
  const groups = keyboardShortcutGroups({ platform: "linux", aiEnabled: true });
  const flat = groups.flatMap((g: any) => g.items);
  assert.ok(flat.some((it: any) => /Ctrl\+B/.test(it.keys) && /Bold/i.test(it.label)));
  assert.ok(flat.some((it: any) => /Ctrl\+Shift\+X/.test(it.keys) && /strikethrough/i.test(it.label)));
  assert.ok(flat.some((it: any) => /Ctrl\+Shift\+H/.test(it.keys) && /highlight/i.test(it.label)));
  assert.ok(flat.some((it: any) => /Ctrl\+Shift\+C/.test(it.keys) && /colou?r/i.test(it.label)));
  assert.ok(flat.some((it: any) => /Ctrl\+Shift\+E/.test(it.keys) && /clear formatting/i.test(it.label)));
  assert.ok(!flat.some((it: any) => /Ctrl\+\\/.test(it.keys)), "no backslash shortcut is advertised");
});

test("formatting selection stays active after styles are applied", () => {
  // Inline input re-render restores a non-collapsed selection range, not just a caret.
  const row = blockRowView.slice(blockRowView.indexOf("function renderBlockRow("), blockRowView.indexOf("\n  function slashQueryAtEnd("));
  const inputStart = row.indexOf("oninput: (e");
  const input = row.slice(inputStart, row.indexOf("onkeydown: (e", inputStart));
  const sync = /function syncEditableInlineRendering\([^)]*\)[\s\S]*?\n  \}/.exec(inlineMarkdown)?.[0] ?? "";
  assert.match(input, /syncEditableInlineRendering\(/);
  assert.match(sync, /selectionOffsetsInEditable\(editable\)/);
  assert.match(sync, /pointAtTextOffset\(editable, selectedOff\.start\)/);
  assert.match(sync, /pointAtTextOffset\(editable, selectedOff\.end\)/);
  assert.match(editorCommands, /function selectionOffsetsInEditable\([^)]*\)/);
  // Bold/italic/underline/strike capture and restore the selection around execCommand.
  const apply = formatBar.slice(formatBar.indexOf("function applyInlineFormat("), formatBar.indexOf("\n  function rerenderFormatBar("));
  assert.match(apply, /selectionOffsetsInEditable\(editable\)/);
  assert.match(apply, /selectEditableOffsets\(editable, selOff\.start, selOff\.end\)/);
  // Clear formatting keeps the format bar anchored to the still-active selection.
  const clear = apply.slice(apply.indexOf('if (kind === "clear")'), apply.indexOf('if (kind === "bold"'));
  assert.match(clear, /rerenderFormatBar\(\)/);
  assert.doesNotMatch(clear, /hideFormatBar\(\)/);
  // Multi-block formatting restores the cross-block selection synchronously.
  const multi = blockInteractions.slice(blockInteractions.indexOf("function applyFormatToMultiBlockSelection("), blockInteractions.indexOf("// ---- Block drag"));
  assert.match(multi, /rerenderMain\(\);\n\s+selectPlainOffsets\(startBlock\.block\.__uid, startOff, endBlock\.block\.__uid, endOff\);/);
});

test("formatting toolbar buttons show their keyboard shortcuts in hover titles", () => {
  const bar = formatBar.slice(formatBar.indexOf("function renderFormatBar(rect"), formatBar.indexOf("\n  let activePalette"));
  assert.ok(bar, "found renderFormatBar");
  for (const snippet of [
    'Bold (${formatShortcut("B", platform)})',
    'Italic (${formatShortcut("I", platform)})',
    'Underline (${formatShortcut("U", platform)})',
    'Strikethrough (${formatShortcut("Shift+X", platform)})',
    'formatShortcut("Shift+H", platform)',
    'Text color (${formatShortcut("Shift+C", platform)})',
    'Clear formatting (${formatShortcut("Shift+E", platform)})',
  ]) {
    assert.ok(bar.includes(snippet), `format bar includes ${snippet}`);
  }
});

test("page keyboard handler wires formatting shortcuts without hijacking clipboard or sidebar", () => {
  assert.match(app, /import \{[^}]*inlineFormatAction[^}]*\} from "\.\/inline-format-shortcuts\.js"/);
  assert.match(renderer, /function handleInlineFormatShortcut\(e(?:: any)?\)/);
  assert.match(renderer, /const action = inlineFormatAction\(e\)/);
  assert.match(renderer, /if \(handleInlineFormatShortcut\(e\)\) return;/);
  assert.match(renderer, /if \(action === "color"\)/);
  assert.match(renderer, /toggleHighlightPalette\(bar, "color"\)/);
  assert.match(renderer, /applyInlineFormat\(kind, value\)/);
  const clipboard = /function handleClipboardKeydown\([^)]*\) \{[\s\S]*?\n  \}/.exec(blockInteractions)?.[0] ?? "";
  assert.ok(clipboard, "found handleClipboardKeydown");
  assert.match(clipboard, /if \(e\.shiftKey\) return;|shiftKey\) return;/);
});

test("guide and ADR document inline text formatting shortcuts and selection preservation", () => {
  for (const text of [guideStart, guidePages]) {
    assert.match(text, /Ctrl\/Cmd \+ B \/ I \/ U/);
    assert.match(text, /Shift\+X|Shift \+ X/);
    assert.match(text, /Shift\+H|Shift \+ H/);
    assert.match(text, /Shift\+C|Shift \+ C/);
    assert.match(text, /Clear formatting|clear formatting/);
    assert.match(text, /selection/i);
  }
  assert.match(adr, /shortcut/i);
  assert.match(adr, /selection/i);
  assert.match(adr, /clear/i);
  assert.match(adrIndex, /0090-inline-format-shortcuts\.md/);
});
