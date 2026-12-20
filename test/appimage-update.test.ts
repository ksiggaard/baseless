import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, writeFileSync, readFileSync, statSync, existsSync, rmSync, chmodSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { appImageTarget, installAppImageUpdate, relaunchPlan } from "../electron/appimage-update.js";

test("appImageTarget only returns a path when running as an AppImage", () => {
  assert.equal(appImageTarget({ APPIMAGE: "/opt/Baseless-0.2.1.AppImage" }), "/opt/Baseless-0.2.1.AppImage");
  assert.equal(appImageTarget({}), null);
  assert.equal(appImageTarget({ APPIMAGE: "" }), null);
  assert.equal(appImageTarget({ APPIMAGE: "   " }), null);
  assert.equal(appImageTarget(null), null);
});

test("installAppImageUpdate replaces the target AppImage atomically and keeps it executable", () => {
  const dir = mkdtempSync(join(tmpdir(), "baseless-appimage-"));
  try {
    const target = join(dir, "Baseless-0.2.1.AppImage");
    const downloaded = join(dir, "Baseless-0.2.46.AppImage");
    writeFileSync(target, "old-binary");
    writeFileSync(downloaded, "new-binary");
    chmodSync(target, 0o755);
    const r = installAppImageUpdate({ target, downloaded });
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(readFileSync(target, "utf8"), "new-binary");
    assert.ok((statSync(target).mode & 0o111) !== 0, "still executable");
    // temp file cleaned up
    assert.equal(existsSync(target + ".new"), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("installAppImageUpdate reports errors for missing files / missing target", () => {
  const dir = mkdtempSync(join(tmpdir(), "baseless-appimage-"));
  try {
    assert.equal(installAppImageUpdate({ target: null, downloaded: join(dir, "x") }).ok, false);
    assert.equal(installAppImageUpdate({ target: join(dir, "t.AppImage"), downloaded: join(dir, "missing") }).ok, false);
    // downloaded exists but target does not
    const dl = join(dir, "dl.AppImage");
    writeFileSync(dl, "new");
    const r = installAppImageUpdate({ target: join(dir, "old.AppImage"), downloaded: dl });
    assert.equal(r.ok, false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("relaunchPlan launches the replaced AppImage path", () => {
  assert.deepEqual(relaunchPlan({ APPIMAGE: "/opt/Baseless-0.2.46.AppImage" }), { execPath: "/opt/Baseless-0.2.46.AppImage", args: [] });
  assert.equal(relaunchPlan({}), null);
});
