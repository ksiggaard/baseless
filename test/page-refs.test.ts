import assert from "node:assert/strict";
import { test } from "node:test";
import { appendPageRef, pageRefLine } from "../electron/renderer/page-refs.js";

test("pageRefLine formats a standalone page-link block", () => {
  assert.equal(pageRefLine("DOC-abc"), "[[DOC-abc]]");
});

test("appendPageRef appends a reference to the end of a body", () => {
  assert.equal(appendPageRef("", "DOC-1"), "[[DOC-1]]\n");
  assert.equal(appendPageRef("hello", "DOC-1"), "hello\n\n[[DOC-1]]\n");
  assert.equal(appendPageRef("hello\n", "DOC-1"), "hello\n\n[[DOC-1]]\n");
  assert.equal(appendPageRef("a\n\nb", "DOC-1"), "a\n\nb\n\n[[DOC-1]]\n");
  // Existing body ending in another page link keeps a blank line apart.
  assert.equal(appendPageRef("[[DOC-0]]\n", "DOC-1"), "[[DOC-0]]\n\n[[DOC-1]]\n");
});
