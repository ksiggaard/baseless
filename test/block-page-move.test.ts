import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { planBlockMoveToPage } from "../electron/renderer/block-move-model.js";

const block = (type: string, text: string, extra: Record<string, any> = {}) => ({ type, text, ...extra });

test("dragging a block to another page removes it from the source and appends it to the target end", () => {
  const source = [
    block("paragraph", "first", { __uid: 1 }),
    block("h2", "move me", { __uid: 2 }),
    block("paragraph", "last", { __uid: 3 }),
  ];
  const target = [block("paragraph", "existing"), block("quote", "target end")];
  const plan = planBlockMoveToPage(source, ["2"], target)!;
  assert.equal(plan.movedCount, 1);
  assert.deepEqual(plan.sourceBlocks.map((b: any) => b.text), ["first", "last"]);
  assert.deepEqual(plan.sourceBlocks.map((b: any) => b.__uid), [1, 3], "remaining source blocks keep runtime uids");
  assert.deepEqual(plan.targetBlocks.map((b: any) => b.text), ["existing", "target end", "move me"]);
  assert.equal(plan.targetBlocks[2].type, "h2");
  assert.equal("__uid" in plan.targetBlocks[2], false, "runtime ids are never saved into the target");
  assert.equal(source.length, 3, "inputs are not mutated");
  assert.equal(target.length, 2);
});

test("moving the only block leaves one empty paragraph in the source", () => {
  const source = [block("h1", "only", { __uid: "a" })];
  const plan = planBlockMoveToPage(source, new Set(["a"]), [])!;
  assert.equal(plan.movedCount, 1);
  assert.deepEqual(plan.sourceBlocks, [{ type: "paragraph", text: "" }]);
  assert.deepEqual(plan.targetBlocks, [{ type: "h1", text: "only" }]);
});

test("multi-block drag preserves source order when appending and transfers block options", () => {
  const source = [
    block("paragraph", "one", { __uid: 1 }),
    block("todo", "task", { checked: true, __uid: 2 }),
    block("paragraph", "two", { __uid: 3 }),
    block("code", "let x = 1;", { lang: "js", line_numbers: true, __uid: 4 }),
  ];
  const plan = planBlockMoveToPage(source, [4, 2], [])!;
  assert.equal(plan.movedCount, 2);
  assert.deepEqual(plan.sourceBlocks.map((b: any) => b.text), ["one", "two"]);
  assert.deepEqual(plan.targetBlocks, [
    { type: "todo", text: "task", checked: true },
    { type: "code", text: "let x = 1;", lang: "js", line_numbers: true },
  ]);
});

test("extracting a block from a column row compacts what remains and appends it as a plain block", () => {
  const source = [
    block("paragraph", "left", { columns: 2, column: 0, column_group: "g1", __uid: 1 }),
    block("paragraph", "right", { columns: 2, column: 1, column_group: "g1", __uid: 2 }),
    block("paragraph", "after", { __uid: 3 }),
  ];
  const plan = planBlockMoveToPage(source, [1], [block("paragraph", "target")])!;
  assert.deepEqual(plan.sourceBlocks[0], { type: "paragraph", text: "right", columns: 0, column: 0, __uid: 2 });
  assert.deepEqual(plan.sourceBlocks[1], { type: "paragraph", text: "after", __uid: 3 });
  assert.deepEqual(plan.targetBlocks[1], { type: "paragraph", text: "left" });

  const three = [
    block("paragraph", "a", { columns: 3, column: 0, column_group: "g3", __uid: "a" }),
    block("paragraph", "b", { columns: 3, column: 1, column_group: "g3", __uid: "b" }),
    block("paragraph", "c", { columns: 3, column: 2, column_group: "g3", __uid: "c" }),
  ];
  const p2 = planBlockMoveToPage(three, ["b"], [])!;
  assert.deepEqual(p2.sourceBlocks.map((b: any) => [b.text, b.column, b.columns]), [["a", 0, 2], ["c", 1, 2]]);
});

test("unknown dragged ids are a no-op", () => {
  const source = [block("paragraph", "a", { __uid: 1 })];
  assert.equal(planBlockMoveToPage(source, ["missing"], []), null);
  assert.equal(planBlockMoveToPage(source, [], []), null);
});

test("cross-page block drag is wired in the renderer, CSS, guide and ADR", () => {
  const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");
  const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
  const guide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
  const workspaceGuide = readFileSync(new URL("../docs/guide/docs/06-workspace.md", import.meta.url), "utf8");
  const adr = readFileSync(new URL("../docs/adr/0071-drag-block-to-sidebar-page.md", import.meta.url), "utf8");
  const adrIndex = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");
  assert.match(app, /planBlockMoveToPage/);
  assert.match(app, /sidebarPageDropTarget/);
  assert.match(app, /moveBlocksToSidebarPage/);
  assert.match(app, /block-page-target/);
  assert.match(app, /save_page[\s\S]{0,400}target/);
  assert.match(css, /\.sidebar-row\.block-page-target\s*\{/);
  assert.match(guide, /sidebar/i);
  assert.match(guide, /drag/i);
  assert.match(guide, /end of/i);
  assert.match(workspaceGuide, /block/i);
  assert.match(adr, /drag/i);
  assert.match(adr, /end/i);
  assert.match(adrIndex, /0071-drag-block-to-sidebar-page\.md/);
});
