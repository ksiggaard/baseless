// Context-aware "Super tool menu" (Ctrl/Cmd+Shift+P) item builders and
// filtering helpers. Pure so node:test covers them.
import { formatShortcut } from "./workspace-ui.js";
import { fuzzyScore } from "./fuzzy.js";

function item(id, label, group, keywords, hint, shortcut, extra = {}) {
  return {
    id,
    label,
    group,
    keywords: Array.isArray(keywords) ? keywords : [],
    hint: hint || "",
    shortcut: shortcut || "",
    icon: extra.icon || "",
    disabled: !!extra.disabled,
    reason: extra.reason || "",
    ...(typeof extra.query === "string" ? { query: extra.query } : {}),
  };
}

function blocked(reason) {
  return reason ? { disabled: true, reason } : {};
}

export function superMenuItems({
  selection = null,
  gitStatus = null,
  aiEnabled = false,
  aiConfigured = false,
  platform = process.platform,
  readonly = false,
  locked = false,
  selectedText = "",
} = {}) {
  const items = [];
  const sel = selection && typeof selection === "object" ? selection : { kind: "welcome" };
  const kind = sel.kind;
  const data = (sel.data && typeof sel.data === "object") ? sel.data : {};
  const title = (data.title || data.name) || sel.id || "";
  const isElement = (kind === "page" || kind === "database") && !!sel.id && !!sel.data;
  const readonlyReason = readonly ? "Read-only workspace" : "";
  const lockReason = !readonly && locked ? (kind === "database" ? "Database is locked" : "Page is locked") : "";
  const writeReason = readonlyReason || lockReason;
  const localPrivate = (data.private_local ?? data.private ?? (data.properties && data.properties.private)) === true;
  const favorite = !!(data.favorite ?? (data.properties && data.properties.favorite));
  const isLocked = !!(locked || data.locked || (data.properties && data.properties.locked));
  const trimmedText = String(selectedText || "").trim();

  if (trimmedText) {
    const shown = trimmedText.length > 48 ? `${trimmedText.slice(0, 45).trimEnd()}…` : trimmedText;
    items.push(item("search-selection", `Search pages for “${shown}”`, "Selection", ["search", "find", "selection", "text"], "Search pages and databases using the selected text", "", { icon: "search", query: trimmedText }));
    if (aiEnabled) {
      const aiDisabled = !aiConfigured;
      items.push(item("ai-selection", aiDisabled ? "Ask AI about selection (needs setup)" : "Ask AI about the selected text", "Selection", ["ai", "ask", "assistant", "selection", "explain", "summarize"], "Send the selected text to the assistant", "", { icon: "sparkles", query: trimmedText, ...(aiDisabled ? { disabled: true, reason: "AI needs setup" } : {}) }));
    }
  }

  if (isElement) {
    if (kind === "database") {
      items.push(item("db-add-row", `Add page to “${title || "database"}”`, "Context", ["page", "new", "row", "database", "add"], "Create a new page in the open database", "", { icon: "table-plus", ...blocked(writeReason) }));
    } else {
      items.push(item("page-add-to-db", `Add “${title || "page"}” to a database…`, "Context", ["page", "row", "database", "add", "convert"], "Add the open page to a database", "", { icon: "table-plus", ...blocked(writeReason) }));
      items.push(item("page-open-new-tab", `Open “${title || "page"}” in a new tab`, "Context", ["tab", "open", "window"], "Keep this page open in another tab", "", { icon: "tabs" }));
      items.push(item("page-export-pdf", `Export “${title || "page"}” as PDF…`, "Context", ["pdf", "export", "print", "save", "page"], "Save this page, its images and blocks as a PDF file", "", { icon: "file-type-pdf" }));
      items.push(item("undo-page", "Undo page edit", "Edit", ["undo", "back", "history"], "Undo the last change on this page", formatShortcut("Z", platform), { icon: "arrow-back-up", ...blocked(writeReason) }));
      items.push(item("redo-page", "Redo page edit", "Edit", ["redo", "forward", "history"], "Redo the last undone change on this page", formatShortcut("Shift+Z", platform), { icon: "arrow-forward-up", ...blocked(writeReason) }));
    }
    const noun = kind === "database" ? "database" : "page";
    items.push(item("element-rename", `Rename “${title || noun}”…`, "Context", ["rename", "title", "name", "edit"], `Change this ${noun}'s title`, "", { icon: "pencil", ...blocked(writeReason) }));
    items.push(item("element-duplicate", `Duplicate “${title || noun}”`, "Context", ["duplicate", "copy", "clone"], `Create a copy of this ${noun}`, "", { icon: "copy", ...blocked(writeReason) }));
    items.push(item("element-favorite", favorite ? `Remove “${title || noun}” from favorites` : `Add “${title || noun}” to favorites`, "Context", ["favorite", "favourite", "star", "pin"], favorite ? "Remove from the sidebar Favorites section" : "Pin to the sidebar Favorites section", "", { icon: favorite ? "star-off" : "star", ...blocked(readonlyReason) }));
    items.push(item("element-copy-link", `Copy link to “${title || noun}”`, "Context", ["link", "copy", "share", "url"], `Copy a Baseless link for this ${noun}`, "", { icon: "link" }));
    items.push(item("element-lock", isLocked ? `Unlock ${noun}` : `Lock ${noun}`, "Context", ["lock", "unlock", "readonly", "protect"], isLocked ? `Allow editing this ${noun} again` : `Prevent accidental edits to this ${noun}`, "", { icon: isLocked ? "lock-open" : "lock", ...blocked(readonlyReason) }));
    items.push(item("element-private", localPrivate ? "Allow AI & MCP access" : "Keep private from AI & MCP", "Context", ["private", "ai", "mcp", "privacy", "hidden"], localPrivate ? "Include this item in assistant and MCP context" : "Hide this item from the assistant and MCP", "", { icon: "eye-off", ...blocked(readonlyReason) }));
    items.push(item("element-delete", `Delete “${title || noun}”…`, "Context", ["delete", "remove", "trash", "destroy"], `Delete this ${noun}`, "", { icon: "trash", ...blocked(writeReason) }));
  }

  items.push(item("new-page", "New page", "Create", ["new", "page", "create", "add"], "Create a blank page in this workspace", "", { icon: "file-plus", ...blocked(readonlyReason) }));
  items.push(item("new-database", "New database", "Create", ["new", "database", "table", "create", "add"], "Create a database in this workspace", "", { icon: "database-plus", ...blocked(readonlyReason) }));

  items.push(item("search-pages", "Search pages & databases…", "Go", ["search", "find", "fuzzy", "go to", "open", "jump"], "Find and open a page or database", formatShortcut("P", platform), { icon: "search" }));
  items.push(item("library", "Open Library", "Go", ["library", "all pages", "pages", "databases", "browse"], "Browse every page and database in the workspace", "", { icon: "books" }));
  items.push(item("media", "Open Media", "Go", ["media", "images", "videos", "audio", "files", "assets"], "Browse images, videos, audio and files", "", { icon: "photo" }));
  items.push(item("calendar", "Open Calendar", "Go", ["calendar", "dates", "events", "schedule"], "See dates across all databases", "", { icon: "calendar" }));

  if (aiEnabled) {
    items.push(item("ai-open", aiConfigured ? "Open assistant" : "Open assistant (needs setup)", "AI", ["chat", "ask", "assistant"], "Show the assistant chat panel", formatShortcut("Shift+A", platform), { icon: "sparkles" }));
    items.push(item("ai-new-chat", "New assistant chat", "AI", ["chat", "clear", "new"], "Start a fresh conversation", formatShortcut("Shift+N", platform), { icon: "message-plus" }));
    if (isElement) {
      items.push(item("ai-summarize", `Ask AI to summarise this ${kind}`, "AI", ["ai", "summary", "explain", "context"], "Send a summary request about the current view", "", { icon: "sparkles" }));
    }
  } else {
    items.push(item("ai-enable", "Enable AI assistant…", "AI", ["ai", "assistant", "settings", "provider"], "Choose a provider and API key in Settings", "", { icon: "sparkles" }));
  }

  items.push(item("keyboard-shortcuts", "Keyboard shortcuts", "Help", ["shortcuts", "keys", "keyboard", "reference", "help"], "Searchable overview of every keyboard shortcut", "", { icon: "keyboard" }));
  items.push(item("settings", "Open Settings", "Settings", ["preferences", "settings", "config"], "Open Settings", "", { icon: "settings" }));
  items.push(item("settings-regional", "Settings: Regional", "Settings", ["settings", "regional", "language", "date", "time", "week"], "Open regional and formatting preferences", "", { icon: "language" }));
  items.push(item("settings-themes", "Settings: Themes", "Settings", ["settings", "theme", "themes", "appearance", "font", "color"], "Open theme and font settings", "", { icon: "palette" }));
  items.push(item("settings-application", "Settings: Application", "Settings", ["settings", "application", "menu bar", "startup", "window"], "Open application preferences", "", { icon: "adjustments" }));
  items.push(item("settings-ai", "Settings: AI", "Settings", ["settings", "ai", "assistant", "provider", "api key"], "Open assistant settings", "", { icon: "robot" }));
  items.push(item("settings-maintenance", "Settings: Maintenance", "Settings", ["settings", "maintenance", "backup", "update", "repair"], "Open maintenance and workspace tools", "", { icon: "tool" }));
  items.push(item("settings-about", "Settings: About", "Settings", ["settings", "about", "version", "update", "credits"], "Open About and update information", "", { icon: "info-circle" }));
  items.push(item("theme-change", "Change color theme…", "Appearance", ["theme", "color", "colour", "scheme", "dark", "light"], "Pick a color scheme", "", { icon: "palette" }));
  items.push(item("toggle-sidebar", "Cycle sidebar", "View", ["sidebar", "rail", "hide", "show", "expand", "compact"], "Switch sidebar between expanded, compact and hidden", formatShortcut("Shift+B", platform), { icon: "layout-sidebar-right" }));
  items.push(item("zoom-in", "Zoom in", "View", ["zoom", "bigger", "magnify", "larger"], "", formatShortcut("=", platform), { icon: "zoom-in" }));
  items.push(item("zoom-out", "Zoom out", "View", ["zoom", "smaller", "shrink"], "", formatShortcut("-", platform), { icon: "zoom-out" }));
  items.push(item("zoom-reset", "Reset zoom", "View", ["zoom", "100%", "default"], "", formatShortcut("0", platform), { icon: "zoom-reset" }));
  items.push(item("reload", "Reload workspace", "Workspace", ["refresh", "sync", "reload"], "Re-read files in this folder", "", { icon: "refresh" }));
  items.push(item("switch-workspace", "Switch workspace…", "Workspace", ["workspace", "open", "recent", "folder"], "Choose or create another workspace", "", { icon: "folder-open" }));
  items.push(item("documentation", "Open Documentation", "Workspace", ["guide", "help", "docs", "manual"], "Open the bundled read-only guide", "", { icon: "book" }));
  items.push(item("pull-article", "Pull article from URL…", "Web", ["article", "url", "web", "clip", "import", "website"], "Fetch an article page (with images) and save it as a page", "", { icon: "world" }));

  if (gitStatus && gitStatus.repo) {
    const remote = !Object.prototype.hasOwnProperty.call(gitStatus, "remoteUrl") || !!gitStatus.remoteUrl;
    if (remote) {
      items.push(item("git-sync", "Sync with Git", "Git", ["git", "push", "pull", "sync"], "Commit, pull and push workspace changes", formatShortcut("Shift+S", platform), { icon: "refresh" }));
      items.push(item("git-pull", "Pull from Git", "Git", ["git", "pull", "fetch"], "Pull remote changes", formatShortcut("Shift+L", platform), { icon: "download" }));
      items.push(item("git-push", "Push to Git", "Git", ["git", "push", "upload"], "Commit and push local changes", formatShortcut("Shift+U", platform), { icon: "upload" }));
    }
    items.push(item("git-switch-branch", "Switch branch…", "Git", ["git", "branch", "checkout", "switch"], "Check out an existing branch", "", { icon: "git-branch" }));
    items.push(item("git-new-branch", "New branch…", "Git", ["git", "branch", "create", "new"], "Create and switch to a new branch", "", { icon: "git-pull-request" }));
    items.push(item("git-merge-branch", "Merge branch into current…", "Git", ["git", "branch", "merge"], "Merge another branch into the current branch", "", { icon: "arrow-merge" }));
    items.push(item("git-close-branch", "Close branch…", "Git", ["git", "branch", "close", "merge", "main"], "Merge the current branch into main and delete it", "", { icon: "x" }));
    items.push(item("git-hosting", "Git hosting…", "Git", ["git", "remote", "branch", "hosting"], "Open the Git hosting card", "", { icon: "settings" }));
  }
  return items;
}

export function themeMenuItems(schemes = [], currentId = "") {
  const list = (Array.isArray(schemes) ? schemes : []).filter(Boolean);
  // Keep the picker to exactly two contiguous sections: Dark then Light.
  const ordered = [...list.filter((s) => s.dark), ...list.filter((s) => !s.dark)];
  return ordered.map((s) => ({
    id: `theme:${s.id}`,
    label: `Theme: ${s.name}`,
    group: s.dark ? "Dark" : "Light",
    keywords: ["theme", "color", "colour", "scheme", s.name, s.dark ? "dark" : "light"],
    hint: s.id === currentId ? "Current theme" : `Switch to ${s.name}`,
    shortcut: "",
    icon: "palette",
    disabled: false,
    reason: "",
    active: s.id === currentId,
  }));
}

const SEARCH_FIELDS = [
  { key: "label", weight: 3, positions: true },
  { key: "shortcut", weight: 2 },
  { key: "keywords", weight: 1.5 },
  { key: "group", weight: 1 },
  { key: "hint", weight: 0.8 },
];

function fieldText(it, key) {
  if (key === "keywords") return (Array.isArray(it.keywords) ? it.keywords : []).join(" ");
  return String(it[key] || "");
}

/** Fuzzy-filter and rank Super menu items. Results are copies that carry the
 *  matched character positions for the label (empty when only another field
 *  matched). Recent ids float to a "Recent" group while browsing and boost
 *  equal-scoring matches while searching. */
export function filterSuperMenuItems(items = [], query = "", options = {}) {
  const list = Array.isArray(items) ? items : [];
  const recentIds = Array.isArray(options && options.recentIds) ? options.recentIds.filter(Boolean) : [];
  const text = String(query || "").trim().toLowerCase();
  if (!text) {
    const out = [];
    const used = new Set();
    for (const id of recentIds) {
      const hit = list.find((it) => it && it.id === id && !used.has(it));
      if (!hit) continue;
      used.add(hit);
      out.push({ ...hit, group: "Recent" });
    }
    for (const it of list) {
      if (!it || used.has(it)) continue;
      out.push({ ...it });
    }
    return out;
  }
  const tokens = text.split(/\s+/).filter(Boolean);
  const recentSet = new Set(recentIds);
  const scored = [];
  list.forEach((it, order) => {
    if (!it) return;
    let total = 0;
    const labelPositions = new Set();
    let allMatched = true;
    for (const token of tokens) {
      let best = 0;
      let matched = false;
      for (const field of SEARCH_FIELDS) {
        const m = fuzzyScore(token, fieldText(it, field.key));
        if (!m) continue;
        matched = true;
        const weighted = m.score * field.weight;
        if (weighted > best) best = weighted;
        if (field.positions) for (const p of m.positions) labelPositions.add(p);
      }
      if (!matched) { allMatched = false; break; }
      total += best;
    }
    if (!allMatched) return;
    if (recentSet.has(it.id)) total += 25;
    scored.push({ it, order, total, positions: [...labelPositions].sort((a, b) => a - b) });
  });
  scored.sort((a, b) => (b.total - a.total) || (a.order - b.order));
  return scored.map(({ it, positions }) => ({ ...it, matchPositions: positions }));
}

/** Split a label into plain/matched segments for highlighting. */
export function highlightSuperLabel(label, positions = []) {
  const text = String(label || "");
  const set = new Set((Array.isArray(positions) ? positions : []).filter((i) => Number.isInteger(i) && i >= 0 && i < text.length));
  if (!set.size) return [{ text, match: false }];
  const out = [];
  let buf = "";
  let inMatch = false;
  const flush = () => {
    if (!buf) return;
    out.push({ text: buf, match: inMatch });
    buf = "";
  };
  for (let i = 0; i < text.length; i++) {
    const isMatch = set.has(i);
    if (isMatch !== inMatch) { flush(); inMatch = isMatch; }
    buf += text[i];
  }
  flush();
  return out;
}

export function rememberSuperAction(recents = [], id = "", limit = 6) {
  const max = Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : 6;
  const clean = (Array.isArray(recents) ? recents : []).filter((x) => typeof x === "string" && x);
  const key = typeof id === "string" ? id.trim() : "";
  if (!key) return clean.slice(0, max);
  return [key, ...clean.filter((x) => x !== key)].slice(0, max);
}

export function superMenuNavIndex(key, index, length, mods = {}) {
  if (!Number.isFinite(length) || length <= 0) return -1;
  const cur = Number.isFinite(index) && index >= 0 ? Math.min(index, length - 1) : 0;
  const k = String(key || "");
  const ctrl = !!(mods && (mods.ctrlKey || mods.metaKey));
  if (ctrl && k.toLowerCase() === "n") return (cur + 1) % length;
  if (ctrl && k.toLowerCase() === "p") return (cur - 1 + length) % length;
  if (ctrl || (mods && mods.altKey)) return null;
  if (k === "ArrowDown") return (cur + 1) % length;
  if (k === "ArrowUp") return (cur - 1 + length) % length;
  if (k === "Home") return 0;
  if (k === "End") return length - 1;
  if (k === "PageDown") return Math.min(length - 1, cur + 5);
  if (k === "PageUp") return Math.max(0, cur - 5);
  return null;
}

export function superMenuFallbackItem(query = "") {
  const q = String(query || "").trim();
  if (!q) return null;
  const shown = q.length > 48 ? `${q.slice(0, 45).trimEnd()}…` : q;
  return item("fallback-search", `Search pages for “${shown}”`, "Search", ["search", "pages", "find"], "Open the fuzzy finder for pages and databases with this query", "", { icon: "search", query: q });
}

export function moveSuperSelection(index, delta, length) {
  if (!length) return -1;
  const cur = Number.isFinite(index) && index >= 0 ? index : 0;
  return (cur + delta + length) % length;
}

export function isSuperMenuShortcut(e) {
  if (!e || !(e.ctrlKey || e.metaKey) || e.altKey || !e.shiftKey) return false;
  return String(e.key || "").toLowerCase() === "p";
}
