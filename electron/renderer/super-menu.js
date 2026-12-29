// Context-aware "Super tool menu" (Ctrl/Cmd+Shift+P) item builders and
// filtering helpers. Pure so node:test covers them.
import { formatShortcut } from "./workspace-ui.js";
import { fuzzyScore } from "./fuzzy.js";
import { normalizeViewOptions, DENSITIES, FONTS } from "./view-options.js";

export const SUPER_MENU_ALIASES = {
  prefs: ["settings"],
  pref: ["settings"],
  preferences: ["settings"],
  color: ["colour"],
  colour: ["color"],
  colours: ["color"],
  favorite: ["favourite"],
  favourite: ["favorite"],
  favourites: ["favorite"],
  trash: ["delete"],
  bin: ["delete"],
  docs: ["documentation"],
  documentation: ["docs"],
  assistant: ["ai"],
  ai: ["assistant"],
};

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
    ...(extra.active ? { active: true } : {}),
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
  revisionActive = false,
  propsPanelOpen = false,
  libraryTab = "pages",
  mediaView = "cards",
  mediaOrphans = 0,
  mediaGitIgnored = false,
  allowCoverImages = true,
  hasRecentActions = false,
  hasFrequencyStats = false,
  mediaSelected = null,
  homeEnabled = false,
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
  const orphans = Number.isFinite(Number(mediaOrphans)) ? Math.max(0, Math.floor(Number(mediaOrphans))) : 0;

  if (trimmedText) {
    const shown = trimmedText.length > 48 ? `${trimmedText.slice(0, 45).trimEnd()}…` : trimmedText;
    items.push(item("search-selection", `Search pages for “${shown}”`, "Selection", ["search", "find", "selection", "text"], "Search pages and databases using the selected text", "", { icon: "search", query: trimmedText }));
    items.push(item("page-from-selection", `Create page from selected text`, "Selection", ["create", "new", "page", "selection", "text", "clip"], "Create a new page containing the selected text", "", { icon: "file-plus", query: trimmedText, ...blocked(readonlyReason) }));
    if (aiEnabled) {
      const aiDisabled = !aiConfigured;
      items.push(item("ai-selection", aiDisabled ? "Ask AI about selection (needs setup)" : "Ask AI about the selected text", "Selection", ["ai", "ask", "assistant", "selection", "explain", "summarize"], "Send the selected text to the assistant", "", { icon: "sparkles", query: trimmedText, ...(aiDisabled ? { disabled: true, reason: "AI needs setup" } : {}) }));
    }
  }

  if (isElement) {
    const viewRaw = kind === "page"
      ? ((data.properties && typeof data.properties === "object" && data.properties) || data.view || {})
      : (data.view || {});
    const viewNow = normalizeViewOptions(viewRaw);
    const fullWidth = kind === "page" && !!(data.properties?.full_width ?? data.full_width);
    const pageTypeSlides = kind === "page" && data.properties?.page_type === "slides";
    const cover = kind === "page" ? (data.properties && data.properties.cover) : data.cover;
    if (kind === "database") {
      items.push(item("db-add-row", `Add page to “${title || "database"}”`, "Context", ["page", "new", "row", "database", "add"], "Create a new page in the open database", "", { icon: "table-plus", ...blocked(writeReason) }));
      items.push(item("db-import-data", "Import data…", "Context", ["import", "spreadsheet", "csv", "excel", "xlsx", "ods", "data"], "Import rows from a spreadsheet file into this database", "", { icon: "table-import", ...blocked(writeReason) }));
      items.push(item("db-export-xlsx", "Export database as Excel workbook (.xlsx)", "Context", ["export", "excel", "xlsx", "spreadsheet", "data"], "Save this database as an Excel workbook", "", { icon: "file-spreadsheet" }));
      items.push(item("db-export-ods", "Export database as OpenDocument spreadsheet (.ods)", "Context", ["export", "ods", "spreadsheet", "openoffice", "data"], "Save this database as an OpenDocument spreadsheet", "", { icon: "file-spreadsheet" }));
      items.push(item("db-templates", "Templates…", "Context", ["templates", "pages", "preset", "database", "row"], "Manage page templates for this database", "", { icon: "template" }));
      if (data.source_table_id) {
        items.push(item("db-merge-extension", "Merge extension into source…", "Context", ["extension", "merge", "source", "database"], "Merge this extension's extra columns and values into the source database", "", { icon: "git-merge", ...blocked(writeReason) }));
      } else {
        items.push(item("db-create-extension", "Create extension…", "Context", ["extension", "extend", "database", "columns"], "Add an extension with extra columns and values to this database", "", { icon: "puzzle", ...blocked(writeReason) }));
      }
    } else {
      items.push(item("page-add-to-db", `Add “${title || "page"}” to a database…`, "Context", ["page", "row", "database", "add", "convert"], "Add the open page to a database", "", { icon: "table-plus", ...blocked(writeReason) }));
      items.push(item("page-open-new-tab", `Open “${title || "page"}” in a new tab`, "Context", ["tab", "open", "window"], "Keep this page open in another tab", "", { icon: "tabs" }));
      items.push(item("page-export-pdf", `Export “${title || "page"}” as PDF…`, "Context", ["pdf", "export", "print", "save", "page"], "Save this page, its images and blocks as a PDF file", "", { icon: "file-type-pdf" }));
      items.push(item("page-open-file", "Open file in default app", "Context", ["open", "file", "external", "default", "editor", "markdown"], "Open this page's Markdown file in your default app", "", { icon: "external-link", ...blocked(data.path ? "" : "No file path available") }));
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
    items.push(item("element-icon", "Change icon…", "Context", ["icon", "emoji", "symbol", "image", "appearance"], `Choose an icon for this ${noun}`, "", { icon: "photo" }));
    if (allowCoverImages) {
      items.push(item("element-cover", cover ? "Change cover" : "Add cover", "Context", ["cover", "banner", "header", "image", "gradient"], cover ? `Change this ${noun}'s cover` : `Add a cover to this ${noun}`, "", { icon: "photo", ...blocked(writeReason) }));
      if (cover) items.push(item("element-remove-cover", "Remove cover", "Context", ["cover", "banner", "remove", "image"], `Remove this ${noun}'s cover`, "", { icon: "trash", ...blocked(writeReason) }));
    }
    if (kind === "page" && data.row) {
      items.push(item("page-pull-out-of-db", "Pull out of database…", "Context", ["pull", "database", "row", "page", "move"], "Keep this page's content and take it out of its database", "", { icon: "arrow-up", ...blocked(writeReason) }));
    }
    if (gitStatus && gitStatus.repo) {
      items.push(item("element-history", revisionActive ? "Exit revision history" : "Revision history", "Context", ["history", "revisions", "versions", "git", "restore"], revisionActive ? "Leave revision history for this item" : "Browse and restore saved Git revisions", "", { icon: "history" }));
    }
    items.push(item("element-properties-panel", propsPanelOpen ? "Hide properties panel" : "Show properties panel", "Context", ["properties", "panel", "inspector", "info", "details"], propsPanelOpen ? "Hide the right-side properties panel" : "Show locked properties in the right-side panel", "", { icon: "layout-sidebar-right" }));
    items.push(item("element-toggle-toc", viewNow.toc ? "Hide table of contents" : "Show table of contents", "View", ["toc", "table of contents", "outline", "headings", "layout"], viewNow.toc ? "Hide the page table of contents" : "Show the page table of contents", "", { icon: "list-details", ...blocked(writeReason) }));
    items.push(item("element-max-width", viewNow.maxWidth ? `Change max width (${viewNow.maxWidth}px)…` : "Set max width…", "View", ["width", "max width", "layout", "size", "narrow", "wide"], "Set a custom content width in pixels", "", { icon: "resize", ...blocked(writeReason) }));
    for (const d of DENSITIES) {
      items.push(item(`element-density-${d.value}`, `Density: ${d.label}`, "View", ["density", "spacing", "compact", "normal", "comfy", d.value], `Use ${d.label.toLowerCase()} spacing`, "", { icon: "adjustments", active: viewNow.density === d.value, ...blocked(writeReason) }));
    }
    for (const f of FONTS) {
      items.push(item(`element-font-${f.value}`, `Font: ${f.label}`, "View", ["font", "typeface", "serif", "sans", "mono", f.value], `Use ${f.label} font`, "", { icon: "typography", active: viewNow.font === f.value, ...blocked(writeReason) }));
    }
    if (kind === "database") {
      const rowLimit = viewNow.rowLimit ?? null;
      const customLimit = rowLimit != null && ![50, 200].includes(rowLimit);
      items.push(item("db-row-limit-50", "Page limit: 50 pages", "View", ["page limit", "row limit", "rows", "limit", "50"], "Load 50 database pages at a time", "", { icon: "list-details", active: rowLimit === 50, ...blocked(writeReason) }));
      items.push(item("db-row-limit-200", "Page limit: 200 pages", "View", ["page limit", "row limit", "rows", "limit", "200"], "Load 200 database pages at a time", "", { icon: "list-details", active: rowLimit === 200, ...blocked(writeReason) }));
      items.push(item("db-row-limit-unlimited", "Page limit: Unlimited", "View", ["page limit", "row limit", "rows", "unlimited", "all"], "Load all database pages as needed", "", { icon: "list-details", active: rowLimit == null, ...blocked(writeReason) }));
      items.push(item("db-row-limit-custom", customLimit ? `Page limit: Custom (${rowLimit})…` : "Page limit: Custom…", "View", ["page limit", "row limit", "rows", "custom", "limit"], "Set a custom page limit", "", { icon: "list-details", active: customLimit, ...blocked(writeReason) }));
      const tabsTop = data.view_tabs_position === "top";
      items.push(item("db-view-tabs-left", "Use left view tabs", "View", ["view tabs", "view list", "left", "sidebar", "layout"], "Show database view tabs on the left", "", { icon: "layout-sidebar-right", active: !tabsTop, ...blocked(writeReason) }));
      items.push(item("db-view-tabs-top", "Use top view tabs", "View", ["view tabs", "view list", "top", "horizontal", "layout"], "Show database view tabs along the top", "", { icon: "tabs", active: tabsTop, ...blocked(writeReason) }));
      const showRowCounts = data.show_view_counts !== false;
      items.push(item("db-toggle-page-counts", showRowCounts ? "Hide page counts" : "Show page counts", "View", ["page counts", "view counts", "counts", "badges", "view list"], showRowCounts ? "Hide page counts on view tabs" : "Show page counts on view tabs", "", { icon: "list", ...blocked(writeReason) }));
      const hideAllRows = !!data.hide_all_rows;
      items.push(item("db-toggle-all-pages-tab", hideAllRows ? "Show “All pages” tab" : "Hide “All pages” tab", "View", ["all pages", "tab", "view list", "rows"], hideAllRows ? "Show the All pages view tab" : "Hide the All pages view tab", "", { icon: "tabs", ...blocked(writeReason) }));
    }
    if (kind === "page") {
      items.push(item("page-toggle-full-width", fullWidth ? "Turn off full width" : "Enable full width", "View", ["full width", "width", "wide", "layout"], fullWidth ? "Return this page to the default or custom width" : "Let this page use the full window width", "", { icon: "arrows-maximize", ...blocked(writeReason) }));
      items.push(item("page-type-document", "Page type: Document", "View", ["page type", "document", "normal", "layout"], "Use standard document layout", "", { icon: "file-text", active: !pageTypeSlides, ...blocked(writeReason) }));
      items.push(item("page-type-slides", "Page type: Slides", "View", ["page type", "slides", "presentation", "deck"], "Split blocks on --- into presentation slides", "", { icon: "presentation", active: pageTypeSlides, ...blocked(writeReason) }));
    }
    items.push(item("workspace-clean-assets", "Clean unused assets", "Workspace", ["clean", "unused", "orphaned", "assets", "media", "files"], "Delete assets that are no longer referenced anywhere", "", { icon: "trash", ...blocked(readonlyReason) }));
  }

  if (kind === "library") {
    items.push(item("library-tab-pages", "Library: Pages & databases", "Library", ["library", "pages", "databases", "tab"], "Show pages and databases in the Library", "", { icon: "books", active: libraryTab !== "ai" }));
    if (aiEnabled) {
      items.push(item("library-tab-ai", "Library: AI workspace", "Library", ["library", "ai", "workspace", "files", "instructions", "memory"], "Show assistant workspace files in the Library", "", { icon: "sparkles", active: libraryTab === "ai" }));
    }
    items.push(item("library-refresh", "Refresh Library", "Library", ["library", "refresh", "reload", "sync"], "Re-read all pages and databases into the Library", "", { icon: "refresh" }));
    items.push(item("library-search", "Search the Library", "Library", ["library", "search", "find", "filter"], "Focus the Library search box", "", { icon: "search" }));
  }

  if (kind === "media") {
    items.push(item("media-add", "Add media…", "Media", ["media", "add", "upload", "image", "video", "audio", "file"], "Add an image, video, audio or file to the media library", "", { icon: "photo", ...blocked(readonlyReason) }));
    items.push(item("media-refresh", "Refresh media", "Media", ["media", "refresh", "reload", "scan"], "Rescan media files and references", "", { icon: "refresh" }));
    items.push(item("media-toggle-view", mediaView === "list" ? "Switch media to card view" : "Switch media to list view", "Media", ["media", "view", "cards", "list", "layout"], "Change the media layout", "", { icon: "layout-grid" }));
    items.push(item("media-show-orphans", "Show orphaned media", "Media", ["media", "orphans", "unused", "filter"], "Filter the media library to unreferenced files", "", { icon: "filter" }));
    items.push(item("media-delete-orphans", orphans ? `Delete orphaned media (${orphans})…` : "Delete orphaned media", "Media", ["media", "orphans", "delete", "cleanup", "trash"], orphans ? "Delete all unreferenced media files" : "No orphaned media files to delete", "", { icon: "trash", ...blocked(readonlyReason || (!orphans ? "No orphaned media" : "")) }));
    items.push(item("media-toggle-git", mediaGitIgnored ? "Include media in Git" : "Keep media out of Git", "Media", ["media", "git", "gitignore", "assets", "track"], mediaGitIgnored ? "Stop excluding media from Git" : "Exclude assets/ and attachments/ from Git", "", { icon: "brand-git", ...blocked(readonlyReason) }));
    if (mediaSelected && typeof mediaSelected === "object" && mediaSelected.path) {
      const name = mediaSelected.name || String(mediaSelected.path).split("/").pop() || "media";
      const selGroup = "Selected media";
      const selKeywords = ["media", "selected", "file"];
      items.push(item("media-selected-copy-path", `Copy path of “${name}”`, selGroup, [...selKeywords, "copy", "path"], "Copy this media file's workspace path", "", { icon: "link" }));
      if (mediaSelected.remote && !mediaSelected.local) {
        items.push(item("media-selected-download", `Download “${name}” from S3`, selGroup, [...selKeywords, "download", "s3", "remote"], "Download this remote media file locally", "", { icon: "download" }));
      }
      if (mediaSelected.remote && mediaSelected.local) {
        items.push(item("media-selected-remove-local", `Remove local copy of “${name}”`, selGroup, [...selKeywords, "remove", "local", "s3"], "Delete the local copy; keep the S3 copy", "", { icon: "x", ...blocked(readonlyReason) }));
      }
      if (mediaSelected.remote) {
        items.push(item("media-selected-remove-s3", `Remove “${name}” from S3…`, selGroup, [...selKeywords, "remove", "s3", "remote", "delete"], "Delete this media file's remote S3 copy", "", { icon: "trash", ...blocked(readonlyReason) }));
      }
      if (mediaSelected.orphan) {
        items.push(item("media-selected-delete", `Delete “${name}”…`, selGroup, [...selKeywords, "delete", "orphan", "trash"], "Delete this unreferenced media file", "", { icon: "trash", ...blocked(readonlyReason) }));
      }
    }
  }

  if (kind === "calendar") {
    items.push(item("calendar-today", "Go to today", "Calendar", ["calendar", "today", "now", "month"], "Jump the calendar to the current month", "", { icon: "calendar-event" }));
    items.push(item("calendar-prev-month", "Previous month", "Calendar", ["calendar", "previous", "month", "back"], "Show the previous month", "", { icon: "chevron-left" }));
    items.push(item("calendar-next-month", "Next month", "Calendar", ["calendar", "next", "month", "forward"], "Show the next month", "", { icon: "chevron-right" }));
    items.push(item("calendar-sources", "Choose calendar databases & date properties…", "Calendar", ["calendar", "sources", "databases", "fields", "dates", "filter"], "Open the calendar source picker", "", { icon: "filter" }));
    items.push(item("calendar-goto-month", "Go to month…", "Calendar", ["calendar", "go to", "month", "year", "jump", "date"], "Jump the calendar to a specific month and year", "", { icon: "calendar-event" }));
  }

  items.push(item("new-page", "New page", "Create", ["new", "page", "create", "add"], "Create a blank page in this workspace", "", { icon: "file-plus", ...blocked(readonlyReason) }));
  items.push(item("new-database", "New database", "Create", ["new", "database", "table", "create", "add"], "Create a database in this workspace", "", { icon: "database-plus", ...blocked(readonlyReason) }));

  items.push(item("search-pages", "Search pages & databases…", "Go", ["search", "find", "fuzzy", "go to", "open", "jump"], "Find and open a page or database", formatShortcut("P", platform), { icon: "search" }));
  if (homeEnabled) items.push(item("home", "Open Home", "Go", ["home", "overview", "recent", "upcoming", "workspace"], "Open the dynamic workspace Home overview", "", { icon: "home" }));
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
  items.push(item("check-updates", "Check for updates…", "Help", ["update", "upgrade", "version", "release", "check"], "Check GitHub Releases for a newer version of Baseless", "", { icon: "rocket" }));
  if (hasRecentActions) items.push(item("palette-clear-recents", "Clear recent actions", "Palette", ["recent", "clear", "reset", "history", "palette"], "Forget the recently used actions list", "", { icon: "trash" }));
  if (hasFrequencyStats) items.push(item("palette-reset-frequency", "Reset action usage stats", "Palette", ["frequency", "usage", "stats", "reset", "palette"], "Clear how often actions were used to rank results", "", { icon: "refresh" }));
  items.push(item("settings", "Open Settings", "Settings", ["preferences", "settings", "config"], "Open Settings", "", { icon: "settings" }));
  items.push(item("settings-regional", "Settings: Regional", "Settings", ["settings", "regional", "language", "date", "time", "week"], "Open regional and formatting preferences", "", { icon: "language" }));
  items.push(item("settings-themes", "Settings: Themes", "Settings", ["settings", "theme", "themes", "appearance", "font", "color"], "Open theme and font settings", "", { icon: "palette" }));
  items.push(item("settings-application", "Settings: Application", "Settings", ["settings", "application", "menu bar", "startup", "window"], "Open application preferences", "", { icon: "adjustments" }));
  items.push(item("settings-ai", "Settings: AI", "Settings", ["settings", "ai", "assistant", "provider", "api key"], "Open assistant settings", "", { icon: "robot" }));
  items.push(item("settings-maintenance", "Settings: Maintenance", "Settings", ["settings", "maintenance", "backup", "update", "repair"], "Open maintenance and workspace tools", "", { icon: "tool" }));
  items.push(item("settings-about", "Settings: About", "Settings", ["settings", "about", "version", "update", "credits"], "Open About and update information", "", { icon: "info-circle" }));
  items.push(item("theme-change", "Change color theme…", "Appearance", ["theme", "color", "colour", "scheme", "dark", "light"], "Pick a color scheme", "", { icon: "palette" }));
  items.push(item("zoom-in", "Zoom in", "Appearance", ["zoom", "bigger", "magnify", "larger"], "", formatShortcut("=", platform), { icon: "zoom-in" }));
  items.push(item("zoom-out", "Zoom out", "Appearance", ["zoom", "smaller", "shrink"], "", formatShortcut("-", platform), { icon: "zoom-out" }));
  items.push(item("zoom-reset", "Reset zoom", "Appearance", ["zoom", "100%", "default"], "", formatShortcut("0", platform), { icon: "zoom-reset" }));
  items.push(item("toggle-sidebar", "Cycle sidebar", "View", ["sidebar", "rail", "hide", "show", "expand", "compact"], "Switch sidebar between expanded, compact and hidden", formatShortcut("Shift+B", platform), { icon: "layout-sidebar-right" }));
  items.push(item("reload", "Reload workspace", "Workspace", ["refresh", "sync", "reload"], "Re-read files in this folder", "", { icon: "refresh" }));
  items.push(item("optimize-database", "Optimize database", "Workspace", ["optimize", "database", "vacuum", "compact", "tidy", "sqlite", "cache", "performance", "maintenance"], "Compact the local search cache and refresh query planner statistics", "", { icon: "bolt" }));
  items.push(item("rebuild-search-index", "Rebuild search index", "Workspace", ["rebuild", "search", "index", "reindex", "repair", "cache", "maintenance"], "Re-read every page and database into the search index", "", { icon: "manage_search" }));
  items.push(item("switch-workspace", "Switch workspace…", "Workspace", ["workspace", "open", "recent", "folder"], "Choose or create another workspace", "", { icon: "folder-open" }));
  items.push(item("workspace-reveal", "Open workspace folder", "Workspace", ["workspace", "folder", "open", "reveal", "finder", "explorer"], "Show this workspace folder in the file browser", "", { icon: "folder-open" }));
  items.push(item("workspace-backup", "Back up workspace…", "Workspace", ["backup", "export", "copy", "save", "workspace"], "Save a full copy of this workspace folder next to it", "", { icon: "archive" }));
  items.push(item("workspace-restore-backup", "Restore workspace from backup…", "Workspace", ["restore", "import", "backup", "workspace", "recover"], "Restore a workspace copy from a backup folder into an empty folder", "", { icon: "restore" }));
  items.push(item("documentation", "Open Documentation", "Workspace", ["guide", "help", "docs", "manual"], "Open the bundled read-only guide", "", { icon: "book" }));
  items.push(item("pull-article", "Pull article from URL…", "Web", ["article", "url", "web", "clip", "import", "website"], "Fetch an article page (with images) and save it as a page", "", { icon: "world" }));

  if (gitStatus && gitStatus.repo) {
    const conflicts = Array.isArray(gitStatus.conflicts) ? gitStatus.conflicts.length : (Number(gitStatus.conflicts) || 0);
    if (conflicts > 0) {
      items.push(item("git-resolve-conflicts", "Resolve Git conflicts…", "Git", ["git", "conflict", "conflicts", "merge", "resolve"], `${conflicts} conflicted file${conflicts === 1 ? "" : "s"} need attention`, "", { icon: "git-merge" }));
    }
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
  } else if (gitStatus && !gitStatus.repo) {
    items.push(item("git-enable", "Enable Git hosting…", "Git", ["git", "enable", "init", "version", "history", "hosting"], "Create a Git repository with optional remote hosting", "", { icon: "brand-git" }));
    items.push(item("git-clone", "Clone from Git…", "Git", ["git", "clone", "remote", "import", "hosting"], "Clone a remote Git repository as a workspace", "", { icon: "download" }));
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

function expandToken(token) {
  const list = [token];
  const mapped = SUPER_MENU_ALIASES[token];
  if (Array.isArray(mapped)) {
    for (const alt of mapped) if (alt && !list.includes(alt)) list.push(alt);
  }
  return list;
}

function frequencyBoost(frequencies, id) {
  if (!frequencies || typeof frequencies !== "object") return 0;
  const n = Number(frequencies[id]);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(18, Math.log2(n + 1) * 6);
}

/** Fuzzy-filter and rank Super menu items. Results are copies that carry the
 *  matched character positions for the label (empty when only another field
 *  matched). Recent ids float to a "Recent" group while browsing and boost
 *  equal-scoring matches while searching; frequency counts order items within
 *  a group and add a smaller ranking boost. */
export function filterSuperMenuItems(items = [], query = "", options = {}) {
  const list = Array.isArray(items) ? items : [];
  const recentIds = Array.isArray(options && options.recentIds) ? options.recentIds.filter(Boolean) : [];
  const frequencies = options && options.frequencies && typeof options.frequencies === "object" ? options.frequencies : null;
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
    const rest = list.filter((it) => it && !used.has(it));
    if (!frequencies) return [...out, ...rest.map((it) => ({ ...it }))];
    // Keep group order contiguous while ordering items inside each group by frequency.
    const groupOrder = [];
    const byGroup = new Map();
    rest.forEach((it, order) => {
      const g = it.group || "";
      if (!byGroup.has(g)) { byGroup.set(g, []); groupOrder.push(g); }
      byGroup.get(g).push({ it, order, boost: frequencyBoost(frequencies, it.id) });
    });
    for (const g of groupOrder) {
      const rows = byGroup.get(g).sort((a, b) => (b.boost - a.boost) || (a.order - b.order));
      for (const row of rows) out.push({ ...row.it });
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
      for (const form of expandToken(token)) {
        for (const field of SEARCH_FIELDS) {
          const m = fuzzyScore(form, fieldText(it, field.key));
          if (!m) continue;
          matched = true;
          const weighted = m.score * field.weight;
          if (weighted > best) best = weighted;
          if (field.positions) for (const p of m.positions) labelPositions.add(p);
        }
      }
      if (!matched) { allMatched = false; break; }
      total += best;
    }
    if (!allMatched) return;
    if (recentSet.has(it.id)) total += 25;
    total += frequencyBoost(frequencies, it.id);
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

/** Bump an action's usage count and keep the most-used entries within limit. */
export function recordSuperFrequency(counts = {}, id = "", limit = 40) {
  const src = counts && typeof counts === "object" && !Array.isArray(counts) ? counts : {};
  const key = typeof id === "string" ? id.trim() : "";
  const next = {};
  for (const [k, v] of Object.entries(src)) {
    const n = Number(v);
    if (k && Number.isFinite(n) && n > 0) next[k] = Math.min(999, Math.floor(n));
  }
  if (!key) return next;
  next[key] = Math.min(999, (next[key] || 0) + 1);
  const max = Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : 40;
  const entries = Object.entries(next).sort((a, b) => (b[1] - a[1]) || a[0].localeCompare(b[0])).slice(0, max);
  return Object.fromEntries(entries);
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

/** Fallback actions shown when nothing matches: search pages, plus Ask AI. */
export function superMenuFallbackItems(query = "", { aiEnabled = false, aiConfigured = false } = {}) {
  const search = superMenuFallbackItem(query);
  if (!search) return [];
  const out = [search];
  if (aiEnabled) {
    const q = String(query || "").trim();
    const shown = q.length > 48 ? `${q.slice(0, 45).trimEnd()}…` : q;
    const aiDisabled = !aiConfigured;
    out.push(item("fallback-ai", aiDisabled ? `Ask AI about “${shown}” (needs setup)` : `Ask AI about “${shown}”`, "Search", ["ai", "assistant", "ask", "search"], aiDisabled ? "Configure AI in Settings → AI first" : "Ask the assistant about this query", "", { icon: "sparkles", query: q, ...(aiDisabled ? { disabled: true, reason: "AI needs setup" } : {}) }));
  }
  return out;
}

/** Draft for creating a page from selected text (derives a readable title). */
export function selectionPageDraft(text = "") {
  const markdown = String(text || "").trim();
  if (!markdown) return null;
  const firstLine = markdown.split(/\r?\n/).find((line) => line.trim()) || "";
  const cleaned = firstLine
    .trim()
    .replace(/^#{1,6}\s*/, "")
    .replace(/^[>*\-+]\s+/, "")
    .replace(/[*_`~]/g, "")
    .trim();
  const title = (cleaned || "Untitled").slice(0, 80);
  return { title, markdown };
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
