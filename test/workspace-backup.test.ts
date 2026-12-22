import assert from "node:assert/strict";
import { test } from "node:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { backupWorkspace } from "../electron/workspace-backup.js";

test("backupWorkspace copies user data next to the workspace and skips the disposable index", () => {
  const dir = mkdtempSync(join(tmpdir(), "baseless-backup-"));
  try {
    const root = join(dir, "acme");
    mkdirSync(join(root, "docs"), { recursive: true });
    mkdirSync(join(root, "log"), { recursive: true });
    mkdirSync(join(root, "assets", "ab"), { recursive: true });
    mkdirSync(join(root, "local"), { recursive: true });
    writeFileSync(join(root, "workspace.json"), JSON.stringify({ name: "Acme" }));
    writeFileSync(join(root, "docs", "Doc-1.md"), "# Hello\n");
    writeFileSync(join(root, "log", "seg.ndjson"), "{}\n");
    writeFileSync(join(root, "assets", "ab", "pic.png"), "PNG");
    writeFileSync(join(root, "local", "index.sqlite"), "db");
    const r = backupWorkspace(root, { now: new Date("2026-12-22T09:15:30Z") });
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(r.path, join(dir, "acme-backup-20261222-091530"));
    assert.equal(readFileSync(join(r.path, "workspace.json"), "utf8"), JSON.stringify({ name: "Acme" }));
    assert.equal(readFileSync(join(r.path, "docs", "Doc-1.md"), "utf8"), "# Hello\n");
    assert.equal(readFileSync(join(r.path, "log", "seg.ndjson"), "utf8"), "{}\n");
    assert.equal(readFileSync(join(r.path, "assets", "ab", "pic.png"), "utf8"), "PNG");
    assert.equal(existsSync(join(r.path, "local")), false, "disposable local index is not backed up");
    // A second backup in the same second gets a unique name instead of overwriting.
    const r2 = backupWorkspace(root, { now: new Date("2026-12-22T09:15:30Z") });
    assert.equal(r2.ok, true, JSON.stringify(r2));
    assert.equal(r2.path, join(dir, "acme-backup-20261222-091530-2"));
    assert.notEqual(r2.path, r.path);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("backupWorkspace reports missing workspaces and cleans up on copy failure", () => {
  const dir = mkdtempSync(join(tmpdir(), "baseless-backup-"));
  try {
    const missing = join(dir, "missing");
    const r = backupWorkspace(missing);
    assert.equal(r.ok, false);
    assert.match(String(r.error), /not found/i);
    const root = join(dir, "ws");
    mkdirSync(root, { recursive: true });
    writeFileSync(join(root, "workspace.json"), "{}");
    const failed = backupWorkspace(root, {
      now: new Date("2026-12-22T09:15:30Z"),
      copy: () => { throw new Error("disk full"); },
    });
    assert.equal(failed.ok, false);
    assert.match(String(failed.error), /disk full/);
    assert.equal(existsSync(join(dir, "ws-backup-20261222-091530")), false, "partial backup removed");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
