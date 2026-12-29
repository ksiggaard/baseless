import assert from "node:assert/strict";
import { test } from "node:test";
import { parseRangeHeader, assetCacheControl } from "../electron/asset-response.js";

test("parseRangeHeader parses closed, open-ended and suffix byte ranges", () => {
  assert.deepEqual(parseRangeHeader("bytes=0-99", 1000), { start: 0, end: 99 });
  assert.deepEqual(parseRangeHeader("bytes=100-", 1000), { start: 100, end: 999 });
  assert.deepEqual(parseRangeHeader("bytes=-100", 1000), { start: 900, end: 999 });
  assert.deepEqual(parseRangeHeader("bytes=0-9999", 1000), { start: 0, end: 999 });
});

test("parseRangeHeader reports unsatisfiable ranges and ignores other headers", () => {
  assert.equal(parseRangeHeader(null, 1000), null);
  assert.equal(parseRangeHeader("items=0-10", 1000), null);
  assert.equal(parseRangeHeader("bytes=0-10,20-30", 1000), null);
  assert.deepEqual(parseRangeHeader("bytes=1000-", 1000), { invalid: true });
  assert.deepEqual(parseRangeHeader("bytes=500-400", 1000), { invalid: true });
  assert.equal(parseRangeHeader("bytes=-0", 1000), null);
  assert.equal(parseRangeHeader("bytes=0-10", 0), null);
});

test("assetCacheControl marks content-addressed workspace files immutable", () => {
  assert.match(assetCacheControl("assets/ab/abcdef.webp"), /immutable/);
  assert.match(assetCacheControl("attachments/ab/abcdef_icon.png"), /immutable/);
  assert.equal(assetCacheControl("docs/readme.md"), "no-cache");
  assert.equal(assetCacheControl("workspace.json"), "no-cache");
});
