import assert from "node:assert/strict";
import { test } from "node:test";
import { extractRemoteImageLines, replaceRemoteImageLines } from "../electron/renderer/ai-page-images.js";
import { parseMarkdownBlocks } from "../electron/renderer/md-blocks.js";

const report = `## Top 10 phones released in 2026

1. **Pixel 11 Pro** — A great phone. [Review](https://example.com/review)

![Pixel 11 Pro](https://cdn.example.com/pixel.jpg)

2. **iPhone 18** — Another phone. [Product page](https://example.com/iphone)

![iPhone 18](https://cdn.example.com/iphone.webp)`;

test("remote markdown image lines are found and rewritten into local image blocks", () => {
  const found = extractRemoteImageLines(report, { max: 10 });
  assert.equal(found.length, 2);
  assert.deepEqual(found.map((i: any) => i.alt), ["Pixel 11 Pro", "iPhone 18"]);
  assert.deepEqual(found.map((i: any) => i.url), ["https://cdn.example.com/pixel.jpg", "https://cdn.example.com/iphone.webp"]);

  const rewritten = replaceRemoteImageLines(report, [
    { line: found[0]!.line, markdown: "![Pixel 11 Pro](assets/aa/pixel.webp)" },
    { line: found[1]!.line, markdown: "![iPhone 18](assets/bb/iphone.webp)" },
  ]);
  assert.doesNotMatch(rewritten, /cdn\.example\.com/);
  assert.match(rewritten, /!\[Pixel 11 Pro\]\(assets\/aa\/pixel\.webp\)/);
  const blocks = parseMarkdownBlocks(rewritten);
  assert.deepEqual(blocks.map((b: any) => b.type), ["h2", "numbered", "image", "numbered", "image"]);
  assert.equal(blocks[0]?.text, "Top 10 phones released in 2026");
  assert.match(blocks[1]?.text || "", /\[Review\]\(https:\/\/example\.com\/review\)/);
  assert.equal(blocks[2]?.text, "![Pixel 11 Pro](assets/aa/pixel.webp)");
  assert.match(blocks[3]?.text || "", /\[Product page\]\(https:\/\/example\.com\/iphone\)/);
  assert.equal(blocks[4]?.text, "![iPhone 18](assets/bb/iphone.webp)");
  assert.equal(extractRemoteImageLines(report, { max: 1 }).length, 1, "respects max");
});
