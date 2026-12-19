import assert from "node:assert/strict";
import { test } from "node:test";
import { parseMarkdownBlocks } from "../electron/renderer/md-blocks.js";

test("splits headings, paragraphs, lists, quotes and dividers", () => {
  const md = "# Title\n\nSome text\ncontinued\n\n- one\n- two\n  - nested\n1. first\n\n> quote\n\n---\n\n## After";
  const blocks = parseMarkdownBlocks(md);
  assert.deepEqual(blocks, [
    { type: "h1", text: "Title" },
    { type: "paragraph", text: "Some text\ncontinued" },
    { type: "bullet", text: "one" },
    { type: "bullet", text: "two" },
    { type: "bullet", text: "nested", depth: 1 },
    { type: "numbered", text: "first" },
    { type: "quote", text: "quote" },
    { type: "divider", text: "" },
    { type: "h2", text: "After" },
  ]);
});

test("todo lists, code fences and image/page-link lines", () => {
  const md = "- [ ] task\n- [x] done\n\n```js\nconst a = 1;\nconst b = 2;\n```\n\n![pic](assets/ab/x.png)\n\n[[DOC-123]]";
  const blocks = parseMarkdownBlocks(md);
  assert.deepEqual(blocks[0], { type: "todo", text: "task", checked: false });
  assert.deepEqual(blocks[1], { type: "todo", text: "done", checked: true });
  assert.equal(blocks[2]!.type, "code");
  assert.equal(blocks[2]!.text, "const a = 1;\nconst b = 2;");
  assert.equal(blocks[2]!.lang, "js");
  assert.equal(blocks[3]!.type, "image");
  assert.equal(blocks[3]!.text, "![pic](assets/ab/x.png)");
  assert.equal(blocks[4]!.type, "pagelink");
  assert.equal(blocks[4]!.text, "[[DOC-123]]");
});

test("plain single-line text stays one paragraph", () => {
  assert.deepEqual(parseMarkdownBlocks("hello world"), [{ type: "paragraph", text: "hello world" }]);
});
