import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readRecents, touchRecent, removeRecent, readActiveWorkspace, writeActiveWorkspace, startupWorkspaceRoot } from "../electron/recents.js";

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


test("active workspace persists and startup restores it instead of the default workspace", () => {
  const dir = mkdtempSync(join(tmpdir(), "active-ws-"));
  const file = join(dir, "active-workspace.json");
  const defaultRoot = join(dir, "default");
  assert.equal(readActiveWorkspace(file), null);
  writeActiveWorkspace(file, "/home/me/notes");
  assert.equal(readActiveWorkspace(file), "/home/me/notes");
  const ok = () => ({ exists: true, broken: false });
  assert.equal(startupWorkspaceRoot({ activeFile: file, defaultRoot, check: ok }), "/home/me/notes");
  assert.equal(startupWorkspaceRoot({ envRoot: "/env/ws", activeFile: file, defaultRoot, check: ok }), "/env/ws", "BASELESS_ROOT still wins");
  assert.equal(startupWorkspaceRoot({ activeFile: file, defaultRoot, check: () => ({ exists: false, broken: true }) }), defaultRoot, "missing folder falls back");
  assert.equal(startupWorkspaceRoot({ activeFile: file, defaultRoot, check: () => ({ exists: true, broken: true }) }), defaultRoot, "broken workspace falls back");
  writeFileSync(file, "{bad json");
  assert.equal(readActiveWorkspace(file), null);
});


test("main restores and remembers the active workspace across launches", () => {
  const main = readFileSync(new URL("../electron/main.js", import.meta.url), "utf8");
  assert.match(main, /startupWorkspaceRoot\(/);
  assert.match(main, /writeActiveWorkspace\(activeWorkspaceFile\(\), root\)/);
  assert.match(main, /openRoot\(dest, \{ remember: false \}\)/, "opening Documentation does not replace the active workspace");
});
