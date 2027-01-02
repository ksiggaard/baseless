// Persistent per-install UI preferences in userData (ui-prefs.json). These are
// app-level display choices (not workspace data), kept in the main process so
// they apply before/without the renderer and to every window. Pure file I/O +
// a small window helper so node:test covers them without Electron.
import { readFileSync, writeFileSync, renameSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { normalizeImageQuality } from "./image-compress.js";

export const DEFAULT_UI_PREFS = Object.freeze({ hideAppMenu: false, customTopBar: false, windowControlsSide: "right", windowControlsStyle: "baseless", author: "", imageQuality: 80, mcpEnabled: false, mcpWritesEnabled: false, webServerEnabled: false });
/** Menu accelerator that toggles the application menu bar (Linux/Windows). */
export const APP_MENU_TOGGLE_ACCELERATOR = "CmdOrCtrl+Shift+M";

/** Keep only known, strictly typed preference fields (defaults otherwise). */
export function normalizeUiPrefs(raw) {
  const o = raw && typeof raw === "object" ? raw : {};
  return {
    hideAppMenu: o.hideAppMenu === true,
    customTopBar: o.customTopBar === true,
    windowControlsSide: o.windowControlsSide === "left" ? "left" : "right",
    windowControlsStyle: ["baseless", "windows", "gnome", "kde", "mac"].includes(o.windowControlsStyle) ? o.windowControlsStyle : "baseless",
    author: typeof o.author === "string" ? o.author.trim() : "",
    imageQuality: normalizeImageQuality(o.imageQuality),
    mcpEnabled: o.mcpEnabled === true,
    mcpWritesEnabled: o.mcpWritesEnabled === true,
    webServerEnabled: o.webServerEnabled === true,
  };
}

/** Which side the custom top bar's minimize/maximize/close buttons sit on.
 *  Linux lets the user choose; Windows keeps them on the right and macOS uses
 *  native traffic lights (returns null). Falls back to the right. */
export function windowControlsSide(prefs, platform = process.platform) {
  if (platform === "darwin") return null;
  if (platform !== "linux") return "right";
  return prefs && prefs.windowControlsSide === "left" ? "left" : "right";
}

/** BrowserWindow frame options for the optional custom top bar. Linux and
 *  Windows become frameless; macOS keeps the native traffic-light buttons
 *  overlaid on our hidden inset title bar. */
export function customTopBarWindowOptions(prefs, platform = process.platform) {
  if (!(prefs && prefs.customTopBar === true)) return {};
  if (platform === "darwin") return { titleBarStyle: "hiddenInset", trafficLightPosition: { x: 14, y: 11 } };
  return { frame: false };
}

export function readUiPrefs(file) {
  try {
    return normalizeUiPrefs(JSON.parse(readFileSync(file, "utf8")));
  } catch {
    return normalizeUiPrefs(DEFAULT_UI_PREFS);
  }
}

/** Merge `patch` into the stored prefs and write them atomically. */
export function writeUiPrefs(file, patch) {
  const current = readUiPrefs(file);
  const next = normalizeUiPrefs({ ...current, ...(patch && typeof patch === "object" ? patch : {}) });
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify(next, null, 2) + "\n");
  renameSync(tmp, file);
  return next;
}

/** Next prefs when the user presses the show/hide menu bar shortcut. On macOS
 *  the application menu lives in the system bar and cannot be hidden. */
export function toggleAppMenuPrefs(prefs, platform = process.platform) {
  const current = normalizeUiPrefs(prefs);
  if (platform === "darwin") return current;
  return { ...current, hideAppMenu: !current.hideAppMenu };
}

/** Apply the preference to one BrowserWindow. The native app menu stays
 *  installed (so accelerators keep working); only its bar is hidden. On macOS
 *  the menu lives in the system bar and cannot be hidden. */
export function applyMenuBarVisibility(win, prefs, platform = process.platform) {
  if (!win || typeof win.setMenuBarVisibility !== "function") return;
  if (typeof win.isDestroyed === "function" && win.isDestroyed()) return;
  if (platform === "darwin") return;
  win.setMenuBarVisibility(!(prefs && prefs.hideAppMenu === true));
}
