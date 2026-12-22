import assert from "node:assert/strict";
import { test } from "node:test";
import { stripConflictMarkers, parseRevisionPage, markChangedBlocks, revisionDocumentModel } from "../electron/renderer/revision-doc.js";

test("revision document strips old conflict markers", () => {
  const text = "---\nid: DOC-1\n<<<<<<< HEAD\ntitle: A\n=======\ntitle: B\n>>>>>>> origin/main\n---\n# Hi\n<<<<<<< HEAD\nleft\n=======\nright\n>>>>>>> origin/main\n";
  const stripped = stripConflictMarkers(text);
  assert.doesNotMatch(stripped, /^<{7}|^={7,}\s*$|^>{7}/m);
  assert.match(stripped, /# Hi/);
  assert.match(stripped, /left/);
  assert.match(stripped, /right/);
});

test("parseRevisionPage extracts page header metadata and body", () => {
  const text = "---\nid: DOC-1\ntitle: \"My: Page\"\nicon: \"😀\"\n---\n# Head\ntext\n";
  const parsed = parseRevisionPage(text);
  assert.equal(parsed.meta.title, "My: Page");
  assert.equal(parsed.meta.icon, "😀");
  assert.equal(parsed.body, "# Head\ntext\n");
  const noHeader = parseRevisionPage("# Just body\n");
  assert.equal(noHeader.meta.title, "");
  assert.equal(noHeader.body, "# Just body\n");
});

test("markChangedBlocks highlights edited and added blocks but not unchanged ones", () => {
  const prev = "# Title\n\nOld paragraph\n\nKeep\n";
  const cur = "# Title\n\nNew paragraph\n\nKeep\n\nAdded\n";
  const blocks = markChangedBlocks(
    [
      { type: "h1", text: "Title" },
      { type: "paragraph", text: "New paragraph" },
      { type: "paragraph", text: "Keep" },
      { type: "paragraph", text: "Added" },
    ],
    [
      { type: "h1", text: "Title" },
      { type: "paragraph", text: "Old paragraph" },
      { type: "paragraph", text: "Keep" },
    ],
  );
  assert.deepEqual(blocks.map((b: any) => b.changed), [false, true, false, true]);
  assert.deepEqual(blocks.map((b: any) => b.text), ["Title", "New paragraph", "Keep", "Added"]);
  assert.deepEqual(markChangedBlocks([{ type: "p", text: "x" }], null).map((b: any) => b.changed), [false]);
});

test("revisionDocumentModel parses a page, strips conflict markers and flags changed blocks", () => {
  const prev = "---\nid: DOC-1\ntitle: Old\n---\n# Title\n\nOld text\n";
  const cur = "---\nid: DOC-1\ntitle: New\n---\n# Title\n\nNew text\n";
  const model = revisionDocumentModel(cur, prev);
  assert.equal(model.meta.title, "New");
  assert.equal(model.titleChanged, true);
  assert.deepEqual(model.blocks.map((b: any) => [b.type, b.text, b.changed]), [
    ["h1", "Title", false],
    ["paragraph", "New text", true],
  ]);
  const conflicted = revisionDocumentModel("---\nid: DOC-1\ntitle: T\n---\n<<<<<<< HEAD\na\n=======\nb\n>>>>>>> origin/main\n", null);
  assert.deepEqual(conflicted.blocks.map((b: any) => b.text), ["a", "b"]);
});
