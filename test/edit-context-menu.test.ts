import assert from "node:assert/strict";
import { test } from "node:test";
import { editContextMenuTemplate } from "../electron/edit-context-menu.js";

test("editable text fields get Cut/Copy/Paste/Select All context menu items", () => {
  const tpl = editContextMenuTemplate({
    isEditable: true,
    editFlags: { canCut: true, canCopy: true, canPaste: true, canSelectAll: true },
  })!;
  assert.deepEqual(tpl.map((i: any) => i.role ?? i.type), ["cut", "copy", "paste", "separator", "selectAll"]);
  assert.equal(tpl.find((i: any) => i.role === "paste")?.enabled, true);
  // Paste is shown disabled when the clipboard has nothing suitable, not omitted.
  const empty = editContextMenuTemplate({ isEditable: true, editFlags: { canPaste: false, canCut: false, canCopy: false } })!;
  assert.equal(empty.find((i: any) => i.role === "paste")?.enabled, false);
  assert.equal(empty.find((i: any) => i.role === "cut")?.enabled, false);
});

test("non-editable selected text gets Copy/Select All; empty right-clicks get no menu", () => {
  const sel = editContextMenuTemplate({ isEditable: false, selectionText: "hello", editFlags: { canCopy: true, canSelectAll: true } })!;
  assert.deepEqual(sel.map((i: any) => i.role), ["copy", "selectAll"]);
  assert.equal(editContextMenuTemplate({ isEditable: false, selectionText: "" }), null);
  assert.equal(editContextMenuTemplate(null), null);
});
