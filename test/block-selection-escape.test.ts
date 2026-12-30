import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { selectionEscapeFocusUid } from "../electron/renderer/block-nav.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const blockInteractions = readFileSync(new URL("../electron/renderer/features/block-interactions.ts", import.meta.url), "utf8");
const blockRowView = readFileSync(new URL("../electron/renderer/features/block-row-view.ts", import.meta.url), "utf8");

test("Escape from a multi-block selection picks a text block to focus", () => {
  const blocks = [
    { __uid: 1, type: "paragraph", text: "one" },
    { __uid: 2, type: "image", text: "![x](assets/a.png)" },
    { __uid: 3, type: "bullet", text: "three" },
    { __uid: 4, type: "paragraph", text: "four" },
  ];
  assert.equal(selectionEscapeFocusUid(blocks, ["1", "2", "3"], 3), "3", "active selected text block wins");
  assert.equal(selectionEscapeFocusUid(blocks, ["1", "2", "3"], 2), "1", "falls back to another selected text block");
  assert.equal(selectionEscapeFocusUid(blocks, ["2"], null), "3", "nearest following text block when only non-text selected");
  assert.equal(selectionEscapeFocusUid([{ __uid: 9, type: "divider" }], ["9"], null), null);
});

test("renderer restores keyboard focus when Escape clears block selection", () => {
  const clear = /function clearBlockSelection\([^)]*\)[\s\S]*?\n  \}/.exec(blockInteractions)?.[0] ?? "";
  assert.ok(clear, "found clearBlockSelection");
  assert.match(clear, /restoreFocus/);
  assert.match(clear, /selectionEscapeFocusUid\(editorBlocks\(\),/);
  assert.match(clear, /focusBlock\(uid, "end"\)/);
  assert.match(app + blockRowView, /clearBlockSelection\(\{ restoreFocus: true \}\)/);
  assert.match(blockInteractions, /import \{[^}]*selectionEscapeFocusUid[^}]*\} from "\.\.\/block-nav\.js"/);
});
