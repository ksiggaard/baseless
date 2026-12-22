import assert from "node:assert/strict";
import { test } from "node:test";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { macAppBundlePath, macRelaunchPlan, installMacUpdate } from "../electron/macos-update.js";

test("macAppBundlePath finds the .app root from an executable path", () => {
  assert.equal(macAppBundlePath("/Applications/Baseless.app/Contents/MacOS/Baseless"), "/Applications/Baseless.app");
  assert.equal(macAppBundlePath("/Users/me/Applications/My App.app/Contents/MacOS/Baseless"), "/Users/me/Applications/My App.app");
  assert.equal(macAppBundlePath("/usr/local/bin/baseless"), null);
  assert.equal(macAppBundlePath(""), null);
  assert.equal(macAppBundlePath(null), null);
});

test("macRelaunchPlan relaunches the executable path when inside an app bundle", () => {
  const exe = "/Applications/Baseless.app/Contents/MacOS/Baseless";
  assert.deepEqual(macRelaunchPlan(exe), { execPath: exe, args: [] });
  assert.equal(macRelaunchPlan("/usr/local/bin/baseless"), null);
});

test("installMacUpdate extracts the zip, replaces the app bundle, strips quarantine and cleans up", () => {
  const dir = mkdtempSync(join(tmpdir(), "baseless-macos-update-"));
  try {
    const targetApp = join(dir, "Applications", "Baseless.app");
    mkdirSync(join(targetApp, "Contents", "MacOS"), { recursive: true });
    writeFileSync(join(targetApp, "Contents", "MacOS", "Baseless"), "old-binary");
    const downloaded = join(dir, "Baseless-0.2.50.zip");
    writeFileSync(downloaded, "zip");
    const calls: Array<[string, string[]]> = [];
    const run = (cmd: string, args: string[]) => {
      calls.push([cmd, args]);
      if (cmd === "/usr/bin/ditto" && args[0] === "-x") {
        const dest = args[3]!;
        mkdirSync(join(dest, "Baseless.app", "Contents", "MacOS"), { recursive: true });
        writeFileSync(join(dest, "Baseless.app", "Contents", "MacOS", "Baseless"), "new-binary");
      } else if (cmd === "/usr/bin/ditto" && args[0]!.endsWith(".app")) {
        cpSync(args[0]!, args[1]!, { recursive: true });
      }
    };
    const r = installMacUpdate({ targetApp, downloaded, run, platform: "darwin", tmpRoot: dir });
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(readFileSync(join(targetApp, "Contents", "MacOS", "Baseless"), "utf8"), "new-binary");
    assert.equal(existsSync(`${targetApp}.new`), false);
    const quarantine = calls.find(([cmd, args]) => cmd === "/usr/bin/xattr" && args[0] === "-dr" && args[1] === "com.apple.quarantine");
    assert.ok(quarantine, "quarantine attribute removed from the new bundle");
    assert.equal(existsSync(downloaded), true, "downloaded zip left for fallback/history");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("installMacUpdate falls back cleanly on missing files, wrong platform or invalid archives", () => {
  const dir = mkdtempSync(join(tmpdir(), "baseless-macos-update-"));
  try {
    const targetApp = join(dir, "Baseless.app");
    mkdirSync(join(targetApp, "Contents", "MacOS"), { recursive: true });
    const downloaded = join(dir, "update.zip");
    writeFileSync(downloaded, "zip");
    assert.equal(installMacUpdate({ targetApp, downloaded, platform: "linux" }).ok, false);
    assert.equal(installMacUpdate({ targetApp: join(dir, "missing.app"), downloaded, platform: "darwin", tmpRoot: dir }).ok, false);
    assert.equal(installMacUpdate({ targetApp, downloaded: join(dir, "missing.zip"), platform: "darwin", tmpRoot: dir }).ok, false);
    const bad = installMacUpdate({ targetApp, downloaded, run: () => {}, platform: "darwin", tmpRoot: dir });
    assert.equal(bad.ok, false);
    assert.match(String(bad.error), /app/i);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
