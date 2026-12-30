import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  BUTTON_SIZES, BUTTON_COLORS, BUTTON_ACTION_TYPES, BUTTON_DIALOG_FIELD_TYPES,
  defaultButtonConfig, normalizeButtonConfig, parseButtonConfig, serializeButtonConfig,
  createButtonAction, removeButtonAction, insertButtonAction, moveButtonAction, updateButtonAction,
} from "../electron/renderer/button-model.js";
import { readRendererSource } from "./renderer-source.ts";

test("button config normalizes appearance and action trees", () => {
  assert.deepEqual(BUTTON_SIZES.map((s: any) => s.id), ["small", "medium", "large"]);
  assert.ok(BUTTON_COLORS.some((c: any) => c.id === "accent"));
  for (const t of ["open", "dialog", "set", "if", "create_row", "set_props", "query", "batch_update", "batch_delete", "append_blocks", "prepend_blocks"]) {
    assert.ok(BUTTON_ACTION_TYPES.some((x: any) => x.id === t), `action type ${t}`);
  }
  assert.ok(BUTTON_DIALOG_FIELD_TYPES.some((f: any) => f.id === "number"));
  const n = normalizeButtonConfig({
    label: "  Run  ", size: "huge", color: "purple", future: true,
    actions: [
      { type: "set", name: "total", expr: "base + 1" },
      { type: "if", condition: "total > 10", then: [{ type: "open", target: "database", targetId: "TBL-X", openCurrentPage: true, mode: "modal" }], else: [{ type: "dialog", title: "Hi", fields: [{ key: "amount", type: "number" }] }] },
      { type: "bogus" },
    ],
  });
  assert.equal(n.label, "Run");
  assert.equal(n.size, "medium");
  assert.equal(n.color, "purple");
  assert.equal(n.future, true);
  assert.equal(n.actions.length, 2);
  assert.ok(/^BA-/.test(n.actions[0].id));
  assert.equal(n.actions[0].expr, "base + 1");
  assert.equal(n.actions[1].type, "if");
  assert.equal(n.actions[1].then[0].target, "database");
  assert.equal(n.actions[1].then[0].openCurrentPage, true);
  assert.equal(n.actions[1].then[0].mode, "modal");
  assert.equal(n.actions[1].else[0].fields[0].key, "amount");
  const parsed = parseButtonConfig(serializeButtonConfig(n));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.config.actions[1].type, "if");
  assert.equal(parseButtonConfig("nope").ok, false);
  assert.deepEqual(defaultButtonConfig().actions, []);
});

test("button action tree helpers remove, insert, move and update nested actions", () => {
  let actions = [createButtonAction("set"), createButtonAction("if")];
  const ife = actions[1];
  actions = updateButtonAction(actions, ife.id, { condition: "x > 1" });
  assert.equal(actions[1].condition, "x > 1");
  const dialog = createButtonAction("dialog");
  actions = insertButtonAction(actions, { parentId: ife.id, branch: "then", index: 0 }, dialog);
  assert.equal(actions[1].then[0].type, "dialog");
  actions = insertButtonAction(actions, { parentId: ife.id, branch: "else", index: null }, createButtonAction("open"));
  assert.equal(actions[1].else[0].type, "open");
  // Move the root set action into the if-branch and ensure it is removed from root.
  actions = moveButtonAction(actions, actions[0].id, { parentId: ife.id, branch: "then", index: 1 });
  assert.equal(actions.length, 1);
  assert.deepEqual(actions[0].then.map((a: any) => a.type), ["dialog", "set"]);
  const removed = removeButtonAction(actions, dialog.id);
  assert.equal(removed.removed.type, "dialog");
  assert.equal(removed.actions[0].then.length, 1);
  // Dropping an if action into its own branch is ignored and keeps the tree intact.
  const before = JSON.stringify(actions);
  const selfDrop = moveButtonAction(actions, ife.id, { parentId: ife.id, branch: "then", index: 0 });
  assert.equal(JSON.stringify(selfDrop), before);
});

test("button property and block UI, flow runtime and docs are wired", () => {
  const app = readRendererSource();
  const columnDialogs = readFileSync(new URL("../electron/renderer/features/column-dialogs.ts", import.meta.url), "utf8");
  const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
  const guide = readFileSync(new URL("../docs/guide/docs/03-databases.md", import.meta.url), "utf8");
  const adr = readFileSync(new URL("../docs/adr/0081-button-property-block.md", import.meta.url), "utf8");
  for (const token of [
    "button-model.js", "runButtonFlow", "openButtonEditor", "renderButtonControl", "renderButtonBlock",
    "button-block", "button-control", "button-size-", "button-color-", "_button", "button-flow-dialog",
    "Open page / database", "Create database entry", "Batch delete", "Batch update", "Append blocks",
    "Prepend blocks", "button-action-card", "button-action-list", "eval_formula", "vars",
  ]) {
    assert.ok((app + columnDialogs).includes(token) || css.includes(token) || guide.includes(token), `wired ${token}`);
  }
  assert.match(css, /\.button-control\s*\{/);
  assert.match(css, /\.button-size-large\s*\{/);
  assert.match(css, /\.button-action-card\s*\{/);
  assert.match(css, /\.button-action-list\s*\{/);
  assert.match(guide, /Button/i);
  assert.match(guide, /temporary variables/i);
  assert.match(guide, /dialog/i);
  assert.match(guide, /branch/i);
  assert.match(adr, /button/i);
  assert.match(readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8"), /0081-button-property-block\.md/);
});
