import assert from "node:assert/strict";
import { test } from "node:test";
import {
  parseDataUrl, normalizeAttachment, normalizeAttachments, attachmentFromDataUrl,
  attachmentFromBase64, attachmentDataUrl, imagePathsFromBlocks, mimeFromName,
  MAX_AI_ATTACHMENTS, MAX_AI_ATTACHMENT_BYTES,
} from "../electron/ai-attachments.js";

test("attachments normalize from data URLs and base64 and reject non-images / oversized / svg", () => {
  const ok = attachmentFromDataUrl("data:image/png;base64,aGVsbG8=", "shot.png");
  assert.deepEqual(ok, { name: "shot.png", mime: "image/png", data: "aGVsbG8=" });
  assert.deepEqual(attachmentFromBase64("aGVsbG8=", "image/jpeg", "p.jpg"), { name: "p.jpg", mime: "image/jpeg", data: "aGVsbG8=" });
  assert.equal(normalizeAttachment({ mime: "application/pdf", data: "aGVsbG8=" }), null, "only images");
  assert.equal(normalizeAttachment({ mime: "image/svg+xml", data: "aGVsbG8=" }), null, "svg is not a vision image");
  assert.equal(normalizeAttachment({ mime: "image/png", data: "" }), null, "empty data rejected");
  assert.equal(normalizeAttachment(null), null);
  assert.equal(parseDataUrl("not a data url"), null);
  const big = Buffer.alloc(MAX_AI_ATTACHMENT_BYTES + 10).toString("base64");
  assert.equal(normalizeAttachment({ mime: "image/png", data: big }), null, "too large");
  assert.equal(attachmentDataUrl(ok), "data:image/png;base64,aGVsbG8=");
  assert.equal(attachmentDataUrl(null), "");
  assert.equal(mimeFromName("photo.JPG"), "image/jpeg");
  assert.equal(mimeFromName("blob"), "");
});

test("attachment lists are limited and image paths are extracted from page blocks", () => {
  const many = Array.from({ length: 10 }, (_, i) => ({ mime: "image/png", data: "aGVsbG8=", name: `i${i}.png` }));
  const norm = normalizeAttachments(many);
  assert.equal(norm.length, MAX_AI_ATTACHMENTS);
  assert.equal(normalizeAttachments([{ mime: "text/plain", data: "x" }, ...many]).length, MAX_AI_ATTACHMENTS);
  const blocks = [
    { type: "paragraph", text: "hello" },
    { type: "image", text: "![Sunset](assets/12/abcdef.png)" },
    { type: "image", text: "![Sunset again](assets/12/abcdef.png)" },
    { type: "image", text: "![Other](assets/34/123456.webp){width=200}" },
    { type: "image", text: "![remote](https://example.com/x.png)" },
  ];
  assert.deepEqual(imagePathsFromBlocks(blocks), [
    { path: "assets/12/abcdef.png", alt: "Sunset" },
    { path: "assets/34/123456.webp", alt: "Other" },
  ]);
  assert.deepEqual(imagePathsFromBlocks(null), []);
});
