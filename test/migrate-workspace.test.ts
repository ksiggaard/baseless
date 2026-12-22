import assert from "node:assert/strict";
import { test } from "node:test";
import { parseMigrateOptions } from "../scripts/migrate-workspace.mjs";

test("parseMigrateOptions defaults to a safe dry run and parses apply/backup flags", () => {
  assert.deepEqual(parseMigrateOptions(["--root", "/tmp/ws"]), { root: "/tmp/ws", apply: false, backup: true, help: false });
  assert.deepEqual(parseMigrateOptions(["--root=/tmp/ws", "--apply"]), { root: "/tmp/ws", apply: true, backup: true, help: false });
  assert.deepEqual(parseMigrateOptions(["--root", "/tmp/ws", "--apply", "--no-backup"]), { root: "/tmp/ws", apply: true, backup: false, help: false });
  assert.deepEqual(parseMigrateOptions(["--help"]), { root: null, apply: false, backup: true, help: true });
  assert.throws(() => parseMigrateOptions(["--root"]), /--root/);
  assert.throws(() => parseMigrateOptions(["--bogus"]), /unknown option/);
});
