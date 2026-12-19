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

import { isSingleBaselessLink, convertBaselessLinks } from "../electron/renderer/page-refs.js";

test("isSingleBaselessLink recognises page and database links", () => {
  assert.equal(isSingleBaselessLink("baseless://page/DOC-20a562d5b188"), "DOC-20a562d5b188");
  assert.equal(isSingleBaselessLink("  baseless://database/TBL-abc_1  "), "TBL-abc_1");
  assert.equal(isSingleBaselessLink("baseless://page/DOC-1 and more"), null);
  assert.equal(isSingleBaselessLink("https://example.com"), null);
  assert.equal(isSingleBaselessLink(""), null);
});

test("convertBaselessLinks turns raw and markdown baseless links into [[refs]]", () => {
  assert.equal(convertBaselessLinks("see baseless://page/DOC-20a562d5b188 here"), "see [[DOC-20a562d5b188]] here");
  assert.equal(convertBaselessLinks("baseless://page/DOC-1"), "[[DOC-1]]");
  assert.equal(convertBaselessLinks("baseless://database/TBL-2"), "[[TBL-2]]");
  assert.equal(convertBaselessLinks("[My Page](baseless://page/DOC-9)"), "[[DOC-9]]");
  assert.equal(convertBaselessLinks("no links here"), "no links here");
  // HTTP links are untouched.
  assert.equal(convertBaselessLinks("[x](https://example.com)"), "[x](https://example.com)");
});
