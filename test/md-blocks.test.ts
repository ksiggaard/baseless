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

import { todoInputRule } from "../electron/renderer/md-blocks.js";
test("todoInputRule turns [] and [x] prefixes into checkbox items", () => {
  assert.deepEqual(todoInputRule("[] buy milk"), { checked: false, text: "buy milk" });
  assert.deepEqual(todoInputRule("[x] done"), { checked: true, text: "done" });
  assert.deepEqual(todoInputRule("[X] done"), { checked: true, text: "done" });
  assert.deepEqual(todoInputRule("- [] nested"), { checked: false, text: "nested" });
  assert.deepEqual(todoInputRule("* [x] star"), { checked: true, text: "star" });
  assert.deepEqual(todoInputRule("- [ ] classic"), { checked: false, text: "classic" });
  assert.deepEqual(todoInputRule("[] "), { checked: false, text: "" }, "empty todo allowed");
  assert.equal(todoInputRule("[]nospace"), null);
  assert.equal(todoInputRule("hello [] world"), null);
  assert.deepEqual(todoInputRule("[ ] "), { checked: false, text: "" }, "bracketed space with no bullet also works");
  assert.equal(todoInputRule(""), null);
});

test("parseMarkdownBlocks recognises [] / [x] todo lines", () => {
  const blocks = parseMarkdownBlocks("[] open\n[x] done\n- [ ] classic\n- [x] classic done\n");
  assert.deepEqual(blocks.map((b) => [b.type, b.text, b.checked]), [
    ["todo", "open", false],
    ["todo", "done", true],
    ["todo", "classic", false],
    ["todo", "classic done", true],
  ]);
});

test("parseMarkdownBlocks recognizes a ```table fence as a table block", () => {
  const md = "before\n\n```table\n{\"rows\":[{\"id\":\"r0\"}],\"columns\":[{\"key\":\"c0\"}]}\n```\n\nafter\n";
  const blocks = parseMarkdownBlocks(md);
  assert.deepEqual(blocks.map((b) => b.type), ["paragraph", "table", "paragraph"]);
  assert.equal(blocks[1]?.text, "{\"rows\":[{\"id\":\"r0\"}],\"columns\":[{\"key\":\"c0\"}]}");
});

test("parseMarkdownBlocks restores empty spacing paragraphs from the marker", () => {
  for (const marker of ["<!-- Space -->", "<!-- space -->", "<!-- empty -->"]) {
    const blocks = parseMarkdownBlocks(`before\n\n${marker}\n\nafter\n`);
    assert.deepEqual(blocks, [
      { type: "paragraph", text: "before" },
      { type: "paragraph", text: "" },
      { type: "paragraph", text: "after" },
    ], marker);
  }
});

test("parseMarkdownBlocks preserves code fence flags (linenos/preview) from fenced markdown", () => {
  const md = "```mermaid preview\ngraph TD\n  A --> B\n```\n\n```mermaid linenos preview\ngraph LR\n  A --> B\n```\n";
  const blocks = parseMarkdownBlocks(md);
  assert.deepEqual(blocks, [
    { type: "code", text: "graph TD\n  A --> B", lang: "mermaid", preview_only: true },
    { type: "code", text: "graph LR\n  A --> B", lang: "mermaid", line_numbers: true, preview_only: true },
  ]);
});
