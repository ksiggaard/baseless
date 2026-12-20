// In-place update for Linux AppImage builds (ADR-0015 update).
//
// A verified release AppImage downloaded into Downloads/baseless-update is
// copied next to the running AppImage (`.new`, executable) and renamed over
// the original path, so the next launch runs the new version. The running
// process keeps its old inode until it restarts. Node-only module (main
// process + tests), no Electron imports.

import { chmodSync, copyFileSync, existsSync, renameSync, rmSync, statSync } from "node:fs";

/** Path of the running AppImage (Electron sets APPIMAGE when run from an
 *  AppImage), or null when not running as an AppImage. */
export function appImageTarget(env = process.env) {
  const p = env && typeof env === "object" ? env.APPIMAGE : null;
  if (typeof p !== "string" || !p.trim()) return null;
  return p;
}

/** Replace the running AppImage `target` with the verified download
 *  `downloaded` (copy to `<target>.new`, make executable, atomic rename).
 *  Returns `{ ok: true, target }` or `{ ok: false, error }`. */
export function installAppImageUpdate({ target, downloaded } = {}) {
  if (!target) return { ok: false, error: "not running from an AppImage" };
  if (!downloaded || !existsSync(downloaded)) return { ok: false, error: "downloaded update file not found" };
  if (!existsSync(target)) return { ok: false, error: "running AppImage not found" };
  const tmp = `${target}.new`;
  try {
    copyFileSync(downloaded, tmp);
    try {
      // Keep the executable bit (copyFile preserves the source mode, but be explicit).
      const mode = statSync(target).mode & 0o777;
      chmodSync(tmp, mode | 0o111);
    } catch {
      try { chmodSync(tmp, 0o755); } catch { /* ignore */ }
    }
    renameSync(tmp, target);
    return { ok: true, target };
  } catch (e) {
    try { rmSync(tmp, { force: true }); } catch { /* ignore */ }
    return { ok: false, error: String((e && e.message) || e) };
  }
}

/** How to relaunch the (replaced) AppImage after an update: Electron's
 *  `app.relaunch(plan)`. Null when not an AppImage. */
export function relaunchPlan(env = process.env) {
  const target = appImageTarget(env);
  if (!target) return null;
  return { execPath: target, args: [] };
}
