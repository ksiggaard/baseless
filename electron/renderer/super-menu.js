// Context-aware "Super tool menu" (Ctrl/Cmd+Shift+P) item builders and
// filtering helpers. Pure so node:test covers them.
import { formatShortcut } from "./workspace-ui.js";

function item(id, label, group, keywords, hint, shortcut) {
  return { id, label, group, keywords: Array.isArray(keywords) ? keywords : [], hint: hint || "", shortcut: shortcut || "" };
}

export function superMenuItems({ selection = null, gitStatus = null, aiEnabled = false, aiConfigured = false, platform = process.platform } = {}) {
  const items = [];
  const sel = selection && typeof selection === "object" ? selection : { kind: "welcome" };
  const kind = sel.kind;
  const title = (sel.data && (sel.data.title || sel.data.name)) || sel.id || "";
  const isElement = (kind === "page" || kind === "database") && !!sel.id && !!sel.data;

  if (isElement) {
    if (kind === "database") {
      items.push(item("db-add-row", `Add page to “${title || "database"}”`, "Context", ["page", "new", "row", "database", "add"], "Create a new page in the open database"));
    } else {
      items.push(item("page-add-to-db", `Add “${title || "page"}” to a database…`, "Context", ["page", "row", "database", "add", "convert"], "Add the open page to a database"));
      items.push(item("page-open-new-tab", `Open “${title || "page"}” in a new tab`, "Context", ["tab", "open", "window"], "Keep this page open in another tab"));
      items.push(item("page-export-pdf", `Export “${title || "page"}” as PDF…`, "Context", ["pdf", "export", "print", "save", "page"], "Save this page, its images and blocks as a PDF file"));
    }
  }

  if (aiEnabled) {
    items.push(item("ai-open", aiConfigured ? "Open assistant" : "Open assistant (needs setup)", "AI", ["chat", "ask", "assistant"], "Show the assistant chat panel", formatShortcut("Shift+A", platform)));
    items.push(item("ai-new-chat", "New assistant chat", "AI", ["chat", "clear", "new"], "Start a fresh conversation", formatShortcut("Shift+N", platform)));
    if (isElement) {
      items.push(item("ai-summarize", `Ask AI to summarise this ${kind}`, "AI", ["ai", "summary", "explain", "context"], "Send a summary request about the current view"));
    }
  } else {
    items.push(item("ai-enable", "Enable AI assistant…", "AI", ["ai", "assistant", "settings", "provider"], "Choose a provider and API key in Settings"));
  }

  items.push(item("keyboard-shortcuts", "Keyboard shortcuts", "Help", ["shortcuts", "keys", "keyboard", "reference", "help"], "Searchable overview of every keyboard shortcut"));
  items.push(item("theme-change", "Change color theme…", "Appearance", ["theme", "color", "scheme", "dark", "light"], "Pick a color scheme"));
  items.push(item("zoom-in", "Zoom in", "View", ["zoom", "bigger", "magnify"], "", formatShortcut("=", platform)));
  items.push(item("zoom-out", "Zoom out", "View", ["zoom", "smaller", "shrink"], "", formatShortcut("-", platform)));
  items.push(item("zoom-reset", "Reset zoom", "View", ["zoom", "100%", "default"], "", formatShortcut("0", platform)));
  items.push(item("reload", "Reload workspace", "Workspace", ["refresh", "sync", "reload"], "Re-read files in this folder"));
  items.push(item("switch-workspace", "Switch workspace…", "Workspace", ["workspace", "open", "recent", "folder"], "Choose or create another workspace"));
  items.push(item("settings", "Open Settings", "Workspace", ["preferences", "settings", "config"], "Open Settings"));
  items.push(item("documentation", "Open Documentation", "Workspace", ["guide", "help", "docs", "manual"], "Open the bundled read-only guide"));
  items.push(item("pull-article", "Pull article from URL…", "Web", ["article", "url", "web", "clip", "import", "website"], "Fetch an article page (with images) and save it as a page"));

  if (gitStatus && gitStatus.repo) {
    const remote = !Object.prototype.hasOwnProperty.call(gitStatus, "remoteUrl") || !!gitStatus.remoteUrl;
    if (remote) {
      items.push(item("git-sync", "Sync with Git", "Git", ["git", "push", "pull", "sync"], "Commit, pull and push workspace changes", formatShortcut("Shift+S", platform)));
      items.push(item("git-pull", "Pull from Git", "Git", ["git", "pull", "fetch"], "Pull remote changes", formatShortcut("Shift+L", platform)));
      items.push(item("git-push", "Push to Git", "Git", ["git", "push", "upload"], "Commit and push local changes", formatShortcut("Shift+U", platform)));
    }
    items.push(item("git-switch-branch", "Switch branch…", "Git", ["git", "branch", "checkout", "switch"], "Check out an existing branch"));
    items.push(item("git-new-branch", "New branch…", "Git", ["git", "branch", "create", "new"], "Create and switch to a new branch"));
    items.push(item("git-merge-branch", "Merge branch into current…", "Git", ["git", "branch", "merge"], "Merge another branch into the current branch"));
    items.push(item("git-close-branch", "Close branch…", "Git", ["git", "branch", "close", "merge", "main"], "Merge the current branch into main and delete it"));
    items.push(item("git-hosting", "Git hosting…", "Git", ["git", "remote", "branch", "hosting"], "Open the Git hosting card"));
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
    keywords: ["theme", "color", "scheme", s.name, s.dark ? "dark" : "light"],
    hint: s.id === currentId ? "Current theme" : `Switch to ${s.name}`,
    shortcut: "",
    active: s.id === currentId,
  }));
}

export function filterSuperMenuItems(items = [], query = "") {
  const tokens = String(query || "").trim().toLowerCase().split(/\s+/).filter(Boolean);
  const list = Array.isArray(items) ? items : [];
  if (!tokens.length) return list.slice();
  return list.filter((it) => {
    const hay = [it.label, it.group, it.hint, ...(it.keywords || [])].join(" ").toLowerCase();
    return tokens.every((t) => hay.includes(t));
  });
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
