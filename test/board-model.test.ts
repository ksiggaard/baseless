import assert from "node:assert/strict";
import { test } from "node:test";
import { boardPropertyOrder, boardPropertiesValue, boardInsertIndex, boardCardTone } from "../electron/renderer/board-model.js";

const choices = [
  { key: "title", label: "Name" },
  { key: "status", label: "Status" },
  { key: "owner", label: "Owner" },
  { key: "due", label: "Due" },
  { key: "notes", label: "Notes" },
];

test("boardPropertyOrder keeps saved card-property order first, then remaining columns", () => {
  assert.deepEqual(boardPropertyOrder(["notes", "owner"], choices), ["notes", "owner", "title", "status", "due"]);
  assert.deepEqual(boardPropertyOrder(["due", "missing", "due"], choices), ["due", "title", "status", "owner", "notes"]);
  assert.deepEqual(boardPropertyOrder(null, choices), ["title", "status", "owner", "due", "notes"]);
  assert.deepEqual(boardPropertyOrder([], []), []);
});

test("boardInsertIndex converts a drop slot within a column to a global move_row index", () => {
  const order = ["a", "b", "c", "d"];
  assert.equal(boardInsertIndex(order, ["a", "b", "c"], 0, "a"), 0);
  assert.equal(boardInsertIndex(order, ["a", "b", "c"], 1, "a"), 1); // between b and c
  assert.equal(boardInsertIndex(order, ["a", "b", "c"], 2, "a"), 2); // after c
  assert.equal(boardInsertIndex(order, ["a", "b", "c"], 3, "b"), 2); // after c (slot counts non-dragged)
  assert.equal(boardInsertIndex(order, ["x"], 0, "a"), 3); // unknown target appends
  assert.equal(boardInsertIndex(order, [], 0, "a"), 3); // empty column appends
  assert.deepEqual(order, ["a", "b", "c", "d"]);
});

test("boardCardTone maps selector option colors to safe tone classes", () => {
  assert.equal(boardCardTone("blue"), "blue");
  assert.equal(boardCardTone("yellow"), "yellow");
  assert.equal(boardCardTone("nope"), "gray");
  assert.equal(boardCardTone(null), "gray");
});

test("boardPropertiesValue returns enabled keys in the controlled order", () => {
  assert.deepEqual(boardPropertiesValue(["notes", "owner", "due", "status"], new Set(["owner", "due", "status"])), ["owner", "due", "status"]);
  assert.deepEqual(boardPropertiesValue(["notes", "owner"], ["owner", "notes"]), ["notes", "owner"]);
  assert.deepEqual(boardPropertiesValue(["notes", "owner"], new Set()), []);
  assert.deepEqual(boardPropertiesValue(null, ["owner"]), []);
});
