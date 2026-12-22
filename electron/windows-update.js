// One-click Windows update: launch the verified NSIS installer silently.
// The installer is configured as an assisted per-user NSIS package by
// electron-builder; `/S` runs it silently, `--updated` tells it this is an
// update (keeps user data and waits for the running app to close), and
// `--force-run` reopens Baseless when installation finishes. The current app
// exits right after launching the installer so the files can be replaced.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";

export function windowsInstallerArgs() {
  return ["/S", "--updated", "--force-run"];
}

export function installWindowsUpdate({
  installerPath,
  platform = process.platform,
  run = spawn,
  env = process.env,
} = {}) {
  if (platform !== "win32") return { ok: false, error: "not running on Windows" };
  const path = typeof installerPath === "string" ? installerPath.trim() : "";
  if (!path || !existsSync(path)) return { ok: false, error: "downloaded installer not found" };
  try {
    const child = run(path, windowsInstallerArgs(), {
      detached: true,
      stdio: "ignore",
      windowsHide: true,
      env,
    });
    try { child?.unref?.(); } catch { /* ignore */ }
    return { ok: true, path };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}
