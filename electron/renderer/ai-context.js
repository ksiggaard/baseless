// Builds the always-current app context snapshot sent with every AI request.
// Pure (no DOM) so node:test can verify what the assistant knows.

const MAX_MARKDOWN_CHARS = 12000;
const MAX_CONTEXT_ROWS = 30;
const MAX_SIDEBAR_ITEMS = 400;

export function clipText(text, max = MAX_MARKDOWN_CHARS) {
  const s = typeof text === "string" ? text : String(text ?? "");
  if (s.length <= max) return s;
  const suffix = "\n… [truncated]";
  return s.slice(0, Math.max(0, max - suffix.length)) + suffix;
}

function pageContext(sel) {
  const d = sel.data || {};
  return {
    kind: "page",
    id: sel.id,
    title: d.title || "Untitled",
    path: d.path || null,
    locked: !!d.locked,
    properties: d.properties || null,
    markdown: clipText(d.body || ""),
    blocks: Array.isArray(d.blocks)
      ? d.blocks.slice(0, 200).map((b) => ({
          type: b.type, text: clipText(b.text || "", 2000),
          ...(b.checked ? { checked: true } : {}), ...(b.depth ? { depth: b.depth } : {}),
        }))
      : null,
    row: d.row || null,
    row_properties: d.row_properties || null,
  };
}

function databaseContext(sel) {
  const d = sel.data || {};
  const allRows = Array.isArray(d.rows) ? d.rows : [];
  const rows = allRows.slice(0, MAX_CONTEXT_ROWS);
  return {
    kind: "database",
    id: sel.id,
    title: d.name || "Untitled database",
    locked: !!d.locked,
    row_limit: d.row_limit ?? null,
    active_view_id: d.active_view_id ?? null,
    columns: (Array.isArray(d.column_defs) ? d.column_defs : []).map((c) => ({
      id: c.id, key: c.key, label: c.label, field_type: c.field_type, config: c.config ?? null,
    })),
    views: (Array.isArray(d.views) ? d.views : []).map((v) => ({
      id: v.id, name: v.name, layout: v.layout || "table",
      visible_columns: v.visible_columns ?? null, hidden_columns: v.hidden_columns ?? null,
      filter: v.filter ?? null, sort: v.sort ?? null, group_by: v.group_by ?? null,
      board: v.board ?? null, list_items: v.list_items ?? null,
    })),
    rows,
    row_preview_truncated: allRows.length > MAX_CONTEXT_ROWS,
    total: d.total ?? allRows.length,
    loaded: d.loaded ?? allRows.length,
    has_more: !!d.has_more,
  };
}

function currentContext(selection, library, settingsTab) {
  const sel = selection && typeof selection === "object" ? selection : { kind: "welcome" };
  if (sel.kind === "page") return pageContext(sel);
  if (sel.kind === "database") return databaseContext(sel);
  if (sel.kind === "library") return { kind: "library", count: Array.isArray(library?.elements) ? library.elements.length : null };
  if (sel.kind === "settings") return { kind: "settings", tab: settingsTab || "regional" };
  if (sel.kind === "workspace") return { kind: "workspace" };
  if (sel.kind === "credits") return { kind: "credits" };
  if (sel.kind === "query") return { kind: "query" };
  return { kind: "welcome" };
}

export function buildAiContext({
  workspaceName = "",
  platform = "",
  meta = null,
  elements = [],
  tabs = [],
  activeTab = -1,
  selection = null,
  gitStatus = null,
  settingsTab = "regional",
  library = null,
  revision = null,
} = {}) {
  const items = Array.isArray(elements) ? elements : [];
  const sidebar = items.slice(0, MAX_SIDEBAR_ITEMS).map((e) => ({
    kind: e.kind, id: e.id, title: e.title || e.name || "",
    parent_id: e.parent_id ?? null, section: e.section ?? null,
    favorite: !!e.favorite, locked: !!e.locked,
  }));
  const openTabs = (Array.isArray(tabs) ? tabs : []).map((t, i) => ({
    kind: t.kind, id: t.id, title: t.title || "", active: i === activeTab,
  }));
  const git = gitStatus && gitStatus.repo
    ? {
        repo: true,
        branch: gitStatus.branch || "",
        dirty: !!gitStatus.dirty,
        changedCount: Number(gitStatus.changedCount) || 0,
        ahead: Number(gitStatus.ahead) || 0,
        behind: Number(gitStatus.behind) || 0,
        conflicts: Array.isArray(gitStatus.conflicts) ? gitStatus.conflicts.length : 0,
      }
    : { repo: false };
  return {
    workspaceName: workspaceName || (meta && meta.name) || "",
    platform: platform || "",
    readonly: !!(meta && meta.readonly),
    current: currentContext(selection, library, settingsTab),
    sidebar,
    sidebar_count: items.length,
    openTabs,
    library: library && Array.isArray(library.elements) ? { count: library.elements.length } : null,
    git,
    revision: revision && typeof revision === "object"
      ? { kind: revision.kind, id: revision.id, selected: revision.selected || "", viewTab: revision.viewTab || "diff" }
      : null,
  };
}

export function aiContextLabel(ctx) {
  const cur = ctx && ctx.current ? ctx.current : (ctx && ctx.kind ? ctx : null);
  if (!cur) return "Workspace";
  if (cur.kind === "page") return `Page · ${cur.title || cur.id || "Untitled"}`;
  if (cur.kind === "database") return `Database · ${cur.title || cur.id || "Untitled"}`;
  if (cur.kind === "settings") {
    const tab = String(cur.tab || "regional");
    const label = tab === "ai" ? "AI" : `${tab.charAt(0).toUpperCase()}${tab.slice(1)}`;
    return `Settings · ${label}`;
  }
  if (cur.kind === "library") return "Library";
  if (cur.kind === "workspace") return "Workspace";
  if (cur.kind === "credits") return "Credits";
  if (cur.kind === "query") return "SQL console";
  return "Welcome";
}
