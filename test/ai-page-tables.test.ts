import assert from "node:assert/strict";
import { test } from "node:test";
import { convertMarkdownTables } from "../electron/renderer/ai-page-tables.js";
import { parseTable } from "../electron/renderer/table-block.js";
import { parseMarkdownBlocks } from "../electron/renderer/md-blocks.js";

test("Markdown pipe tables become proper Baseless table blocks with header row and cell markdown", () => {
  const md = `## Comparison

| Phone | Price | Review |
| --- | ---: | :---: |
| **Pixel 11 Pro** | 999 | [Review](https://example.com/pixel) |
| iPhone 18 | 1099 | [Review](https://example.com/iphone) |

After the table.`;
  const out = convertMarkdownTables(md);
  assert.equal(out.count, 1);
  const blocks = parseMarkdownBlocks(out.markdown);
  assert.deepEqual(blocks.map((b: any) => b.type), ["h2", "table", "paragraph"]);
  const model = parseTable(blocks[1]!.text);
  assert.equal(model.headerRow, true);
  assert.equal(model.headerCol, false);
  assert.equal(model.columns.length, 3);
  assert.equal(model.rows.length, 3);
  const row = (i: number) => model.columns.map((c: any) => model.cells[`${model.rows[i]!.id}|${c.key}`] || "");
  assert.deepEqual(row(0), ["Phone", "Price", "Review"]);
  assert.equal(row(1)[0], "**Pixel 11 Pro**");
  assert.equal(row(1)[1], "999");
  assert.equal(row(1)[2], "[Review](https://example.com/pixel)");
  assert.equal(row(2)[0], "iPhone 18");
  assert.match(out.markdown, /```table\n\{/);
});

test("pipe tables without outer pipes, escaped pipes and multiple tables are handled", () => {
  const md = `A | B
--- | ---
x \\| y | 2

Middle text.

| One | Two |
| --- | --- |
| 1 | 2 |`;
  const out = convertMarkdownTables(md);
  assert.equal(out.count, 2);
  const blocks = parseMarkdownBlocks(out.markdown);
  assert.deepEqual(blocks.map((b: any) => b.type), ["table", "paragraph", "table"]);
  const first = parseTable(blocks[0]!.text);
  assert.equal(first.columns.length, 2);
  assert.equal(first.rows.length, 2);
  assert.equal(first.cells[`${first.rows[1]!.id}|${first.columns[0]!.key}`], "x | y");
  const second = parseTable(blocks[2]!.text);
  assert.equal(second.rows.length, 2);
  assert.equal(second.cells[`${second.rows[0]!.id}|${second.columns[1]!.key}`], "Two");
});

test("tables inside fenced code blocks are left untouched and markdown without tables is unchanged", () => {
  const fenced = "```md\n| A | B |\n| --- | --- |\n| 1 | 2 |\n```";
  assert.deepEqual(convertMarkdownTables(fenced), { markdown: fenced, count: 0 });
  const plain = "Just a paragraph\n\n- and a list";
  assert.deepEqual(convertMarkdownTables(plain), { markdown: plain, count: 0 });
});
