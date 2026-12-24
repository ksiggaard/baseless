// Builds the always-current app context snapshot sent with every AI request.
// Pure (no DOM) so node:test can verify what the assistant knows.

const MAX_MARKDOWN_CHARS = 12000;
const MAX_CONTEXT_ROWS = 30;
const MAX_SIDEBAR_ITEMS = 400;
const MAX_SELECTION_TEXT_CHARS = 4000;
const MAX_SELECTION_BLOCKS = 200;
const MAX_SELECTION_ROWS = 100;

export function clipText(text, max = MAX_MARKDOWN_CHARS) {
  const s = typeof text === "string" ? text : String(text ?? "");
  if (s.length <= max) return s;
  const suffix = "\n… [truncated]";
  return s.slice(0, Math.max(0, max - suffix.length)) + suffix;
}

function isPrivateEl(el) {
  if (!el) return false;
  return el.private === true || el.private === 1;
}

function pageContext(sel) {
  const d = sel.data || {};
  if (d.private === true || d.private === 1) return { kind: "page", id: sel.id, private: true };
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
  if (d.private === true || d.private === 1) return { kind: "database", id: sel.id, private: true };
  const allRows = (Array.isArray(d.rows) ? d.rows : []).filter((r) => !isPrivateEl(r));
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
  if (sel.kind === "library") return { kind: "library", count: Array.isArray(library?.elements) ? library.elements.filter((e) => !isPrivateEl(e)).length : null };
  if (sel.kind === "settings") return { kind: "settings", tab: settingsTab || "regional" };
  if (sel.kind === "workspace") return { kind: "workspace" };
  if (sel.kind === "credits") return { kind: "credits" };
  if (sel.kind === "query") return { kind: "query" };
  return { kind: "welcome" };
}


/** Summarize highlighted text, marquee-selected blocks and selected database
 *  rows into a compact, clipped context payload. */
function userSelectionContext(userSelection) {
  const u = userSelection && typeof userSelection === "object" ? userSelection : {};
  const text = typeof u.text === "string" ? u.text.trim() : "";
  const rawBlocks = Array.isArray(u.blocks) ? u.blocks : [];
  const rawRows = Array.isArray(u.rows) ? u.rows : [];
  const safeRows = rawRows.filter((r) => !isPrivateEl(r));
  const blocks = rawBlocks.slice(0, MAX_SELECTION_BLOCKS)
    .filter((b) => b && typeof b === "object")
    .map((b) => {
      const out = { type: b.type || "paragraph", text: clipText(b.text || "", 2000) };
      if (Number.isInteger(b.index)) out.index = b.index;
      if (b.checked) out.checked = true;
      if (b.depth) out.depth = b.depth;
      return out;
    });
  const rows = safeRows.slice(0, MAX_SELECTION_ROWS)
    .map((r) => (r && typeof r === "object" && !Array.isArray(r) ? r : { value: r }));
  if (!text && !blocks.length && !rows.length) return null;
  return {
    text: text ? clipText(text, MAX_SELECTION_TEXT_CHARS) : null,
    blocks,
    blocks_truncated: rawBlocks.length > MAX_SELECTION_BLOCKS,
    rows,
    rows_truncated: safeRows.length > MAX_SELECTION_ROWS,
  };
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
  userSelection = null,
} = {}) {
  const allElements = Array.isArray(elements) ? elements : [];
  const privateIds = new Set(allElements.filter(isPrivateEl).map((e) => e.id));
  const selObj = selection && typeof selection === "object" ? selection : null;
  const currentPrivate = !!(selObj && isPrivateEl(selObj.data));
  if (selObj && currentPrivate) privateIds.add(selObj.id);
  const items = allElements.filter((e) => !isPrivateEl(e));
  const sidebar = items.slice(0, MAX_SIDEBAR_ITEMS).map((e) => ({
    kind: e.kind, id: e.id, title: e.title || e.name || "",
    parent_id: e.parent_id ?? null, section: e.section ?? null,
    favorite: !!e.favorite, locked: !!e.locked,
  }));
  const openTabs = (Array.isArray(tabs) ? tabs : []).filter((t) => !t.private && !privateIds.has(t.id)).map((t, i) => ({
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
    library: library && Array.isArray(library.elements) ? { count: library.elements.filter((e) => !isPrivateEl(e)).length } : null,
    git,
    revision: revision && typeof revision === "object"
      ? { kind: revision.kind, id: revision.id, selected: revision.selected || "", viewTab: revision.viewTab || "diff" }
      : null,
    selection: currentPrivate ? null : userSelectionContext(userSelection),
    context_redacted: currentPrivate,
  };
}

export function aiContextLabel(ctx) {
  const cur = ctx && ctx.current ? ctx.current : (ctx && ctx.kind ? ctx : null);
  if (!cur) return "Workspace";
  if (cur.private) return `Private ${cur.kind === "database" ? "database" : "page"} · hidden from AI`;
  let base = "Welcome";
  if (cur.kind === "page") base = `Page · ${cur.title || cur.id || "Untitled"}`;
  else if (cur.kind === "database") base = `Database · ${cur.title || cur.id || "Untitled"}`;
  else if (cur.kind === "settings") {
    const tab = String(cur.tab || "regional");
    const label = tab === "ai" ? "AI" : `${tab.charAt(0).toUpperCase()}${tab.slice(1)}`;
    base = `Settings · ${label}`;
  } else if (cur.kind === "library") base = "Library";
  else if (cur.kind === "workspace") base = "Workspace";
  else if (cur.kind === "credits") base = "Credits";
  else if (cur.kind === "query") base = "SQL console";
  const selected = ctx && ctx.selection;
  if (!selected) return base;
  const parts = [];
  if (selected.text) parts.push("text selected");
  const blocks = Array.isArray(selected.blocks) ? selected.blocks.length : 0;
  if (blocks) parts.push(`${blocks} block${blocks === 1 ? "" : "s"} selected`);
  const rows = Array.isArray(selected.rows) ? selected.rows.length : 0;
  if (rows) parts.push(`${rows} page${rows === 1 ? "" : "s"} selected`);
  return parts.length ? `${base} · ${parts.join(" · ")}` : base;
}
