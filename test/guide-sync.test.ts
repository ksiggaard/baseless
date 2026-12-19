import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { syncGuide } from "../electron/guide-sync.js";

function mkSource(version: string) {
  const dir = mkdtempSync(join(tmpdir(), "guide-src-"));
  mkdirSync(join(dir, "docs"), { recursive: true });
  writeFileSync(join(dir, "workspace.json"), JSON.stringify({ name: "Guide", readonly: true, version }));
  writeFileSync(join(dir, "docs/welcome.md"), "---\nid: DOC-G\n---\nhello\n");
  return dir;
}

test("syncGuide copies the guide on first run as readonly and stamps the version", () => {
  const src = mkSource("0.2.0");
  const dest = join(mkdtempSync(join(tmpdir(), "guide-dst-")), "guide");
  const r = syncGuide(src, dest, "0.2.0");
  assert.equal(r.updated, true);
  assert.equal(r.version, "0.2.0");
  assert.ok(existsSync(join(dest, "docs/welcome.md")));
  const meta = JSON.parse(readFileSync(join(dest, "workspace.json"), "utf8"));
  assert.equal(meta.version, "0.2.0");
  assert.equal(meta.readonly, true);
  assert.equal(meta.name, "Guide", "pretty name preserved from source");
});

test("syncGuide is a no-op when the installed copy matches the bundled version", () => {
  const src = mkSource("0.2.0");
  const dest = join(mkdtempSync(join(tmpdir(), "guide-dst-")), "guide");
  syncGuide(src, dest, "0.2.0");
  const again = syncGuide(src, dest, "0.2.0");
  assert.equal(again.updated, false);
});

test("syncGuide replaces the copy when the app version changes", () => {
  const src1 = mkSource("0.1.0");
  const dest = join(mkdtempSync(join(tmpdir(), "guide-dst-")), "guide");
  syncGuide(src1, dest, "0.1.0");
  // A stale page that no longer exists in the new source must disappear.
  writeFileSync(join(dest, "docs/stale.md"), "stale");
  const src2 = mkSource("0.2.0");
  writeFileSync(join(src2, "docs/new.md"), "new");
  const r = syncGuide(src2, dest, "0.2.0");
  assert.equal(r.updated, true);
  assert.equal(r.version, "0.2.0");
  assert.ok(existsSync(join(dest, "docs/new.md")));
  assert.equal(existsSync(join(dest, "docs/stale.md")), false);
});

test("syncGuide tolerates a missing source", () => {
  const dest = join(mkdtempSync(join(tmpdir(), "guide-dst-")), "guide");
  const r = syncGuide(join(tmpdir(), "no-such-guide-src-xyz"), dest, "0.1.0");
  assert.equal(r.updated, false);
  assert.equal(existsSync(dest), false);
  rmSync(dest, { recursive: true, force: true });
});
