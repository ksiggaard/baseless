// In-place update for macOS .app bundles (ADR-0015 update).
//
// The release zip is extracted with ditto (preserves app bundle symlinks and
// permissions), the quarantine attribute is stripped, and the new bundle is
// swapped in next to the running .app. The verified download stays in
// Downloads/baseless-update as a manual fallback. Node-only module (main
// process + tests), no Electron imports.

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { tmpdir } from "node:os";

/** Path of the enclosing `.app` bundle for an executable inside it, or null. */
export function macAppBundlePath(execPath) {
  const p = typeof execPath === "string" ? execPath.trim() : "";
  if (!p) return null;
  const m = /^(.*\.app)\/Contents\/MacOS\/[^/]+$/.exec(p);
  return m ? m[1] : null;
}

/** How to relaunch the replaced .app after an update: Electron's
 *  `app.relaunch(plan)`. Null when not inside a macOS app bundle. */
export function macRelaunchPlan(execPath) {
  if (!macAppBundlePath(execPath)) return null;
  return { execPath, args: [] };
}

function defaultRun(cmd, args) {
  const r = spawnSync(cmd, args, { encoding: "utf8" });
  if (r.error) throw r.error;
  if (r.status !== 0) {
    const detail = String(r.stderr || r.stdout || "").trim();
    throw new Error(`${basename(cmd)} failed (${r.status})${detail ? `: ${detail}` : ""}`);
  }
  return r;
}

function stripQuarantine(run, target) {
  try {
    run("/usr/bin/xattr", ["-dr", "com.apple.quarantine", target]);
  } catch {
    // xattr exits non-zero when the attribute is absent; that is fine.
  }
}

/** Replace the installed `targetApp` bundle with the verified release zip
 *  `downloaded`. Returns `{ ok: true, target }` or `{ ok: false, error }`. */
export function installMacUpdate({
  targetApp,
  downloaded,
  run = defaultRun,
  platform = process.platform,
  tmpRoot = tmpdir(),
} = {}) {
  if (platform !== "darwin") return { ok: false, error: "not running on macOS" };
  if (!targetApp || !targetApp.endsWith(".app")) return { ok: false, error: "not running from an app bundle" };
  if (!existsSync(targetApp) || !statSync(targetApp).isDirectory()) {
    return { ok: false, error: "running app bundle not found" };
  }
  if (!downloaded || !existsSync(downloaded)) {
    return { ok: false, error: "downloaded update file not found" };
  }
  let workDir = null;
  const newApp = `${targetApp}.new`;
  const oldApp = `${targetApp}.old`;
  try {
    mkdirSync(tmpRoot, { recursive: true });
    workDir = mkdtempSync(join(tmpRoot, "baseless-mac-update-"));
    const extractDir = join(workDir, "extract");
    mkdirSync(extractDir, { recursive: true });
    run("/usr/bin/ditto", ["-x", "-k", downloaded, extractDir]);
    const appEntry = readdirSync(extractDir).find((name) => name.endsWith(".app"));
    if (!appEntry) return { ok: false, error: "downloaded archive did not contain an app bundle" };
    const extractedApp = join(extractDir, appEntry);
    if (!existsSync(join(extractedApp, "Contents"))) {
      return { ok: false, error: "downloaded archive contained an invalid app bundle" };
    }
    stripQuarantine(run, extractedApp);

    try { rmSync(newApp, { recursive: true, force: true }); } catch { /* ignore */ }
    run("/usr/bin/ditto", [extractedApp, newApp]);
    if (!existsSync(join(newApp, "Contents"))) {
      return { ok: false, error: "could not stage the new app bundle" };
    }
    stripQuarantine(run, newApp);

    try { rmSync(oldApp, { recursive: true, force: true }); } catch { /* ignore */ }
    renameSync(targetApp, oldApp);
    try {
      renameSync(newApp, targetApp);
    } catch (e) {
      try { renameSync(oldApp, targetApp); } catch { /* ignore */ }
      throw e;
    }
    try { rmSync(oldApp, { recursive: true, force: true }); } catch { /* ignore */ }
    stripQuarantine(run, targetApp);
    return { ok: true, target: targetApp };
  } catch (e) {
    try { rmSync(newApp, { recursive: true, force: true }); } catch { /* ignore */ }
    return { ok: false, error: String((e && e.message) || e) };
  } finally {
    if (workDir) {
      try { rmSync(workDir, { recursive: true, force: true }); } catch { /* ignore */ }
    }
  }
}
