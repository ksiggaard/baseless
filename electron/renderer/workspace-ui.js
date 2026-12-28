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
    { id: "workspace", label: "Workspace", kind: "view", icon: "folder" },
    { id: "settings", label: "Settings", kind: "view", icon: "settings" },
    { id: "documentation", label: "Documentation", kind: "action", icon: "menu_book" },
  ];
}

/** Tabs of the Settings view as [id, label] pairs. The bundled read-only
 *  guide shows About (its first/default tab) plus the install-wide
 *  Application and Themes preferences; workspaces show all tabs. */
export function settingsTabs(bundledDocs) {
  return bundledDocs
    ? [["about", "About"], ["application", "Application"], ["ai", "AI"], ["themes", "Themes"]]
    : [["regional", "Regional"], ["themes", "Themes"], ["application", "Application"], ["ai", "AI"], ["maintenance", "Maintenance"], ["about", "About"]];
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

/** True when a page/database is private (hidden from AI and MCP). */
export function isElementPrivate(el) {
  if (!el) return false;
  const v = el.private;
  return v === true || v === 1;
}

export function isReadonlyMeta(meta) {
  return !!(meta && meta.readonly === true);
}

/** Whether the installed guide copy matches the bundled app version. */
export function guideVersionMatches(installedVersion, appVersion) {
  return !!installedVersion && !!appVersion && String(installedVersion) === String(appVersion);
}

// ---- Recent workspaces (Switch workspace list) -------------------------
export const RECENTS_MAX = 10;

/** Normalise a recent entry: root (no trailing slash), name, lastOpenedAt. */
export function normalizeRecent(entry) {
  if (!entry || typeof entry.root !== "string") return null;
  const root = entry.root.replace(/[\\/]+$/, "");
  if (!root) return null;
  const name = (typeof entry.name === "string" && entry.name.trim()) || root.split(/[\\/]/).pop() || "workspace";
  return {
    root,
    name,
    lastOpenedAt: entry.lastOpenedAt || entry.last_opened_at || new Date().toISOString(),
    icon: typeof entry.icon === "string" && entry.icon ? entry.icon : null,
    iconColor: typeof entry.iconColor === "string" && entry.iconColor ? entry.iconColor : null,
    iconImage: typeof entry.iconImage === "string" && entry.iconImage ? entry.iconImage : null,
  };
}

/** Insert/move a workspace to the front of the recents list (deduped, capped). */
export function addRecent(list, entry) {
  const n = normalizeRecent(entry);
  if (!n) return Array.isArray(list) ? list : [];
  const rest = (Array.isArray(list) ? list : []).map(normalizeRecent).filter(Boolean).filter((r) => r.root !== n.root);
  return [n, ...rest].slice(0, RECENTS_MAX);
}

/**
 * Resolve the recents for display: missing folders are omitted; existing but
 * broken workspaces are kept and flagged with `broken` + `reason`.
 * `check(root)` returns `{ exists, broken, reason? }` (from the core check).
 */
export function listRecents(recents, check) {
  const out = [];
  for (const raw of Array.isArray(recents) ? recents : []) {
    const n = normalizeRecent(raw);
    if (!n) continue;
    const c = (typeof check === "function" ? check(n.root) : null) || { exists: true, broken: false, reason: null };
    if (!c.exists) continue;
    out.push({ ...n, broken: !!c.broken, reason: c.broken ? (c.reason || "broken") : null });
  }
  return out;
}

// ---- Sidebar favorites section ------------------------------------------
/** Elements marked favorite (truthy `favorite`). */
export function favoriteElements(elements) {
  return (Array.isArray(elements) ? elements : []).filter((e) => e && e.favorite);
}

/** The Favorites sidebar section is shown only when something is favorited. */
export function favoritesSectionVisible(elements) {
  return favoriteElements(elements).length > 0;
}


// ---- Workspace database migrations --------------------------------------
/** Normalize the core's `workspace_migrations` status and return a warning
 *  descriptor only when the workspace has pending migrations or was written
 *  by a newer schema version. No pending migrations -> null (no warning). */
export function migrationWarning(status) {
  if (!status || typeof status !== "object") return null;
  const raw = Array.isArray(status.pending) ? status.pending : [];
  const pending = raw.map((m) => {
    const version = Number(m && m.version) || 0;
    const appVersion = m && (m.app_version ?? m.appVersion);
    const risk = m && (m.data_loss_risk ?? m.dataLossRisk);
    return {
      version,
      appVersion: appVersion ? String(appVersion) : "",
      title: (m && m.title) ? String(m.title) : `Migration ${version}`,
      description: m && m.description ? String(m.description) : "",
      dataLossRisk: risk === undefined ? true : risk !== false,
    };
  }).filter((m) => m.version > 0);
  const newer = status.newer === true;
  if (!newer && pending.length === 0) return null;
  return {
    newer,
    pending,
    schemaVersion: Number(status.schema_version ?? status.schemaVersion) || 0,
    latest: Number(status.latest) || 0,
  };
}


/** Tiny sidebar update indicator: only shown while a newer update is known.
 *  Returns { latest, status, title, canUpdate } or null. */
export function updateIndicator(update) {
  const info = update && update.info;
  if (!info || info.newer !== true) return null;
  const latest = String(info.latest || "");
  const status = (update && update.status) || "available";
  let title;
  if (status === "downloading") title = `Downloading update ${latest}…`;
  else if (status === "downloaded") title = update.applied ? `Update ${latest} installed — restart to finish` : `Update ${latest} downloaded`;
  else title = `Update ${latest} available — open Settings → About`;
  return { latest, status, title, canUpdate: status === "available" || status === "downloaded" };
}

/** Primary keyboard modifier for the current OS: Cmd on macOS, Ctrl on Linux/Windows. */
export function shortcutModifier(platform = process.platform) {
  return platform === "darwin" ? "Cmd" : "Ctrl";
}

/** Compact platform shortcut label, e.g. formatShortcut("Shift+S", "darwin") -> "Cmd+Shift+S". */
export function formatShortcut(keys, platform = process.platform) {
  const mod = shortcutModifier(platform);
  const rest = String(keys || "");
  return rest ? `${mod}+${rest}` : mod;
}

/** Spaced platform shortcut label for menus/prose, e.g. "Ctrl + Shift + S". */
export function formatShortcutSpaced(keys, platform = process.platform) {
  const mod = shortcutModifier(platform);
  const rest = String(keys || "");
  return rest ? `${mod} + ${rest}` : mod;
}

/** Replace the neutral `Ctrl/Cmd` token in the bundled guide with this OS's modifier. */
export function adaptShortcutText(text, platform = process.platform) {
  if (typeof text !== "string") return text;
  return text.replace(/Ctrl\s*\/\s*Cmd/g, shortcutModifier(platform));
}

/** Keyboard shortcut -> Git action: primary+Shift+U push, +L pull, +S sync.
 *  Shift+P is the Super tool menu. Returns null for other keys/modifiers. */
export function gitShortcutAction(e) {
  if (!e || !(e.ctrlKey || e.metaKey) || e.altKey || !e.shiftKey) return null;
  const k = String(e.key || "").toLowerCase();
  if (k === "u") return "push";
  if (k === "l") return "pull";
  if (k === "s") return "sync";
  return null;
}

/** Standard Settings shortcut: Ctrl/Cmd + comma. */
export function isSettingsShortcut(e) {
  if (!e || !(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return false;
  return String(e.key || "") === ",";
}

/** Assistant chat shortcut: Ctrl/Cmd + Shift + A. */
export function isAiChatShortcut(e) {
  if (!e || !(e.ctrlKey || e.metaKey) || e.altKey || !e.shiftKey) return false;
  return String(e.key || "").toLowerCase() === "a";
}

/** New assistant chat shortcut: Ctrl/Cmd + Shift + N. */
export function isNewAiChatShortcut(e) {
  if (!e || !(e.ctrlKey || e.metaKey) || e.altKey || !e.shiftKey) return false;
  return String(e.key || "").toLowerCase() === "n";
}

/** Assistant mode cycle shortcut: Shift+Tab (no Ctrl/Cmd/Alt). */
export function isAiModeCycleShortcut(e) {
  if (!e || e.shiftKey !== true || e.ctrlKey || e.metaKey || e.altKey) return false;
  return String(e.key || "") === "Tab";
}

/** Human-readable platform shortcut for a Git action (for menus and button hints). */
export function gitShortcutLabel(action, platform = process.platform) {
  const key = action === "sync" ? "S" : action === "pull" ? "L" : action === "push" ? "U" : "";
  return key ? formatShortcut(`Shift+${key}`, platform) : "";
}

/** Badge/title describing whether a Git workspace has local changes or
 *  commits/conflicts that need syncing. Returns null when everything is clean. */
export function gitSyncIndicator(gitStatus) {
  if (!gitStatus || !gitStatus.repo) return null;
  const conflicts = Array.isArray(gitStatus.conflicts) ? gitStatus.conflicts.length : 0;
  const dirty = gitStatus.dirty ? Math.max(1, Number(gitStatus.changedCount) || 1) : 0;
  const ahead = Number(gitStatus.ahead) || 0;
  const behind = Number(gitStatus.behind) || 0;
  if (!conflicts && !dirty && !ahead && !behind) return null;
  const parts = [];
  if (conflicts) parts.push(`${conflicts} unresolved conflict${conflicts === 1 ? "" : "s"}`);
  if (dirty) parts.push(`${dirty} uncommitted change${dirty === 1 ? "" : "s"}`);
  if (ahead) parts.push(`${ahead} to push`);
  if (behind) parts.push(`${behind} to pull`);
  let badge = "↓";
  let tone = "warn";
  if (conflicts) { badge = "!"; tone = "danger"; }
  else if (dirty) badge = dirty > 99 ? "99+" : String(dirty);
  else if (ahead && behind) badge = "↕";
  else if (ahead) badge = "↑";
  const localOnly = Object.prototype.hasOwnProperty.call(gitStatus, "remoteUrl") && !gitStatus.remoteUrl;
  const title = `${parts.join(" · ")} — ${conflicts ? "resolve conflicts" : localOnly ? "save a local version" : "sync with Git"}`;
  return { tone, badge, title, conflicts, dirty, ahead, behind };
}

/** Items of the sidebar reload button dropdown: local reload always, plus
 *  Git actions for a Git workspace (sync/pull/push/conflicts/hosting) or
 *  local hosting setup options for a non-Git workspace. */
export function reloadMenuItems(gitStatus, platform = process.platform) {
  const items = [{ id: "reload", label: "Reload workspace (this folder)", kind: "local" }];
  if (gitStatus && gitStatus.repo) {
    const conflicts = Array.isArray(gitStatus.conflicts) ? gitStatus.conflicts : [];
    if (conflicts.length) items.push({ id: "resolve", label: `Resolve Git conflicts (${conflicts.length})…`, kind: "git" });
    const remote = !Object.prototype.hasOwnProperty.call(gitStatus, "remoteUrl") || !!gitStatus.remoteUrl;
    if (remote) {
      items.push(
        { id: "sync", label: "Sync with Git", kind: "git", shortcut: gitShortcutLabel("sync", platform) },
        { id: "pull", label: "Pull from Git", kind: "git", shortcut: gitShortcutLabel("pull", platform) },
        { id: "push", label: "Push to Git", kind: "git", shortcut: gitShortcutLabel("push", platform) },
      );
    }
    items.push({ id: "hosting", label: "Git hosting…", kind: "git" });
  } else {
    items.push(
      { id: "enable-git", label: "Enable Git hosting…", kind: "git" },
      { id: "clone-git", label: "Clone from Git…", kind: "git" },
    );
  }
  return items;
}
