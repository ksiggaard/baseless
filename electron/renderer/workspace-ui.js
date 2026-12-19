// Pure helpers for the workspace footer popup, read-only/lock rendering and
// the bundled guide version check. Kept free of DOM access so node:test can
// exercise them (like view-chrome.js / fuzzy.js).

/** Items of the workspace popup menu. `kind: "view"` means "change the main
 *  view inside the app" (Settings); the others are workspace operations. */
/**
 * @returns {{ id: string, label: string, kind: string }[]}
 */
export function workspaceMenuItems() {
  return [
    { id: "settings", label: "Settings", kind: "view" },
    { id: "switch", label: "Switch workspace…", kind: "action" },
    { id: "new", label: "New workspace…", kind: "action" },
    { id: "documentation", label: "Documentation", kind: "action" },
  ];
}

/** Pretty workspace name: workspace.json name, else the folder basename. */
export function displayWorkspaceName(meta, root) {
  const name = (meta && typeof meta.name === "string" ? meta.name : "").trim();
  if (name) return name;
  const path = String(root || "").replace(/[\\/]+$/, "");
  const base = path.split(/[\\/]/).pop();
  return base || "workspace";
}

/** True for a locked page/database element (accepts booleans and 0/1). */
export function isElementLocked(el) {
  if (!el) return false;
  const v = el.locked;
  return v === true || v === 1;
}

export function isReadonlyMeta(meta) {
  return !!(meta && meta.readonly === true);
}

/** Whether the installed guide copy matches the bundled app version. */
export function guideVersionMatches(installedVersion, appVersion) {
  return !!installedVersion && !!appVersion && String(installedVersion) === String(appVersion);
}
