import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readRecents, touchRecent, removeRecent } from "../electron/recents.js";

test("recents store persists, dedupes and moves touched workspace to the front", () => {
  const file = join(mkdtempSync(join(tmpdir(), "recents-")), "recents.json");
  assert.deepEqual(readRecents(file), []);
  touchRecent(file, { root: "/a", name: "A" });
  touchRecent(file, { root: "/b", name: "B" });
  touchRecent(file, { root: "/a", name: "A2" });
  const r = readRecents(file);
  assert.deepEqual(r.map((x: any) => x.root), ["/a", "/b"]);
  assert.equal(r[0]?.name, "A2");
  assert.ok(r[0]?.lastOpenedAt);
  removeRecent(file, "/a");
  assert.deepEqual(readRecents(file).map((x: any) => x.root), ["/b"]);
});

test("recents store tolerates a corrupt file", () => {
  const dir = mkdtempSync(join(tmpdir(), "recents-"));
  const file = join(dir, "recents.json");
  // write a corrupt file
  writeFileSync(file, "{not json");
  assert.deepEqual(readRecents(file), []);
});
