import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  BOX_VARIANTS, boxOp, boxRunOf, boxTargetBlocks,
} from "../electron/renderer/box-model.js";

const B = (type: string, text = "", extra: any = {}) => ({ type, text, ...extra });
const ids = (blocks: any[]) => blocks.map((b, i) => ({ __uid: i + 1, ...b }));
const withUid = (blocks: any[]) => blocks.map((b, i) => ({ __uid: i + 1, ...b }));

test("boxRunOf finds the contiguous box group around a block", () => {
  const blocks = withUid([
    B("h2", "Title"),
    B("paragraph", "a", { box_group: "b1", box_variant: "tip", box_title: "T" }),
    B("paragraph", "b", { box_group: "b1", box_variant: "tip", box_title: "T" }),
    B("paragraph", "c"),
  ]);
  const run = boxRunOf(blocks[1], blocks)!;
  assert.ok(run);
  assert.equal(run.start, 1);
  assert.equal(run.end, 3);
  assert.equal(run.group, "b1");
  assert.deepEqual(run.blocks.map((b: any) => b.text), ["a", "b"]);
  assert.equal(boxRunOf(blocks[0], blocks), null);
  assert.equal(boxRunOf(blocks[3], blocks), null);
});

test("boxTargetBlocks resolves a plain block, a box group and a column row", () => {
  const blocks = withUid([
    B("paragraph", "plain"),
    B("paragraph", "L", { columns: 2, column: 0, column_group: "g1" }),
    B("paragraph", "R", { columns: 2, column: 1, column_group: "g1" }),
    B("paragraph", "boxed", { box_group: "b1", box_variant: "warn", box_title: "W" }),
  ]);
  assert.deepEqual(boxTargetBlocks(blocks[0], blocks).map((b: any) => b.text), ["plain"]);
  assert.deepEqual(boxTargetBlocks(blocks[3], blocks).map((b: any) => b.text), ["boxed"]);
  // A block in a column row targets the whole row (the box wraps the columns).
  assert.deepEqual(boxTargetBlocks(blocks[1], blocks).map((b: any) => b.text), ["L", "R"]);
});

test("boxTargetBlocks wraps the whole contiguous list run for a list item", () => {
  const blocks = withUid([
    B("h2", "Title"),
    B("bullet", "one"),
    B("bullet", "two"),
    B("bullet", "three"),
    B("paragraph", "after"),
  ]);
  // A list is one layout group, so wrapping any item wraps the whole list.
  assert.deepEqual(boxTargetBlocks(blocks[2], blocks).map((b: any) => b.text), ["one", "two", "three"]);
  // A selection still wins over the list run.
  const selection = new Set([blocks[1].__uid, blocks[2].__uid]);
  assert.deepEqual(boxTargetBlocks(blocks[1], blocks, selection).map((b: any) => b.text), ["one", "two"]);
});

test("boxOp wraps a list of bullets as one box and the whole list unwraps together", () => {
  const blocks = ids([B("h2", "Title"), B("bullet", "one"), B("bullet", "two"), B("paragraph", "after")]);
  const res = boxOp(blocks[1], blocks, "wrap", { newGroupId: () => "listbox" });
  assert.ok(res);
  assert.equal(blocks[0].box_group, undefined);
  assert.equal(blocks[1].box_group, "listbox");
  assert.equal(blocks[2].box_group, "listbox");
  assert.equal(blocks[3].box_group, undefined);
  assert.equal(boxOp(blocks[2], blocks, "unwrap")!.focusUid, 3);
  for (const b of blocks) assert.equal(b.box_group, undefined);
});

test("boxOp wraps a block into a new box and unwraps it again", () => {
  const blocks = ids([B("h2", "Title"), B("paragraph", "one"), B("paragraph", "two")]);
  const seq = { n: 0 };
  const res = boxOp(blocks[1], blocks, "wrap", { newGroupId: () => `bg-${++seq.n}` });
  assert.equal(res!.focusUid, 2);
  assert.equal(blocks[1].box_group, "bg-1");
  assert.equal(blocks[0].box_group, undefined);
  assert.equal(blocks[2].box_group, undefined, "a single block wraps only itself");
  assert.equal(blocks[1].box_variant, "note");
  assert.equal(blocks[1].box_title, "");
  // Wrapping an already boxed block changes nothing.
  assert.equal(boxOp(blocks[1], blocks, "wrap", { newGroupId: () => "other" }), null);
  assert.equal(blocks[1].box_group, "bg-1");
  // Unwrap drops the box metadata.
  assert.equal(boxOp(blocks[1], blocks, "unwrap")!.focusUid, 2);
  for (const b of blocks) {
    assert.equal(b.box_group, undefined);
    assert.equal(b.box_variant, undefined);
    assert.equal(b.box_title, undefined);
  }
  // Unwrapping a plain block is a no-op.
  assert.equal(boxOp(blocks[0], blocks, "unwrap"), null);
});

test("boxOp wraps a multi-block selection and unwraps the whole group at once", () => {
  const blocks = ids([B("h2", "Title"), B("paragraph", "one"), B("paragraph", "two"), B("paragraph", "three")]);
  const selection = new Set([2, 3]);
  const res = boxOp(blocks[1], blocks, "wrap", { newGroupId: () => "grp", selection });
  assert.equal(res!.focusUid, 2);
  assert.equal(blocks[1].box_group, "grp");
  assert.equal(blocks[2].box_group, "grp");
  assert.equal(blocks[3].box_group, undefined);
  // The variant applies to the whole box; unwrapping any member drops it all.
  assert.equal(boxOp(blocks[2], blocks, "variant:tip")!.focusUid, 3);
  assert.equal(blocks[1].box_variant, "tip");
  assert.equal(blocks[2].box_variant, "tip");
  boxOp(blocks[1], blocks, "unwrap");
  assert.equal(blocks[1].box_group, undefined);
  assert.equal(blocks[2].box_group, undefined);
});

test("boxOp sets the variant and title on every block of the box, keeping the group", () => {
  const blocks = ids([
    B("paragraph", "a", { box_group: "b1", box_variant: "note", box_title: "" }),
    B("paragraph", "b", { box_group: "b1", box_variant: "note", box_title: "" }),
  ]);
  assert.equal(boxOp(blocks[0], blocks, "variant:warn")!.focusUid, 1);
  for (const b of blocks) {
    assert.equal(b.box_group, "b1");
    assert.equal(b.box_variant, "warn");
  }
  boxOp(blocks[1], blocks, "title:Watch out");
  for (const b of blocks) assert.equal(b.box_title, "Watch out");
  assert.deepEqual(BOX_VARIANTS, ["note", "tip", "warn", "success", "danger"]);
  // Unknown variant is rejected.
  assert.equal(boxOp(blocks[0], blocks, "variant:purple"), null);
  // Variant/title on a plain (unboxed) block is a no-op.
  const plain = ids([B("paragraph", "p")]);
  assert.equal(boxOp(plain[0], plain, "variant:tip"), null);
});

test("boxOp wraps a whole column row, keeping it inside the box", () => {
  const blocks = ids([
    B("paragraph", "L", { columns: 2, column: 0, column_group: "g1" }),
    B("paragraph", "R", { columns: 2, column: 1, column_group: "g1" }),
    B("paragraph", "after"),
  ]);
  assert.equal(boxOp(blocks[0], blocks, "wrap", { newGroupId: () => "bx" })!.focusUid, 1);
  for (const b of blocks.slice(0, 2)) {
    assert.equal(b.box_group, "bx");
    assert.equal(b.columns, 2);
  }
  assert.equal(blocks[2].box_group, undefined);
  // Changing the variant on the box-wrapped row applies to the whole row.
  boxOp(blocks[1], blocks, "variant:success");
  assert.equal(blocks[0].box_variant, "success");
  assert.equal(blocks[1].box_variant, "success");
  // Unwrapping removes only the box; columns stay.
  boxOp(blocks[0], blocks, "unwrap");
  for (const b of blocks.slice(0, 2)) {
    assert.equal(b.box_group, undefined);
    assert.equal(b.columns, 2);
  }
});

test("boxOp with a selection wraps exactly the selected contiguous blocks", () => {
  const blocks = ids([B("paragraph", "one"), B("paragraph", "two"), B("paragraph", "three"), B("paragraph", "four")]);
  const selection = new Set([2, 3]);
  assert.equal(boxOp(blocks[1], blocks, "wrap", { newGroupId: () => "sel", selection })!.focusUid, 2);
  assert.equal(blocks[0].box_group, undefined);
  assert.equal(blocks[1].box_group, "sel");
  assert.equal(blocks[2].box_group, "sel");
  assert.equal(blocks[3].box_group, undefined);
});

test("block menu exposes a Box submenu (wrap, variants, title, remove) and the editor renders an editable title", () => {
  const blockControls = readFileSync(new URL("../electron/renderer/features/block-controls.ts", import.meta.url), "utf8");
  const accordion = readFileSync(new URL("../electron/renderer/features/slides-accordion.ts", import.meta.url), "utf8");
  const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");
  assert.match(blockControls, /Box ▸/);
  assert.match(blockControls, /boxOp\(/);
  assert.match(blockControls, /Wrap in box/);
  assert.match(blockControls, /Remove box/);
  assert.match(accordion, /boxOp/);
  assert.match(app, /boxOp/);
  // The editor title is an input that commits the box title for the whole box.
  assert.match(accordion, /block-box-title-input/);
});
