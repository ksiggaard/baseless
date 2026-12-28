// Page-local inline database blocks: config stored as JSON inside an
// `inlinedb` block (fenced ```inline-database in markdown). The source
// database rows/columns live in the core; views belong only to this block.
import { normalizeFilter, filterIsEmpty, applyFilter } from "./filter-model.js";
import { normalizeSummaries } from "./table-summary-model.js";

const LAYOUTS = new Set(["table", "list", "board", "calendar", "dashboard", "timeline"]);
const OPEN_MODES = new Set(["page", "modal", "panel"]);

function randHex(bytes = 4) {
  let out = "";
  try {
    const arr = new Uint8Array(bytes);
    globalThis.crypto?.getRandomValues?.(arr);
    for (const b of arr) out += b.toString(16).padStart(2, "0");
    if (out) return out;
  } catch { /* fall through to Math.random */ }
  for (let i = 0; i < bytes; i++) out += Math.floor(Math.random() * 256).toString(16).padStart(2, "0");
  return out;
}

export function newInlineId() {
  return `INL-${randHex(4)}`;
}

export function newInlineViewId() {
  return `IV-${randHex(4)}`;
}

function clone(v) {
  if (v === undefined) return undefined;
  try { return structuredClone(v); } catch { return JSON.parse(JSON.stringify(v)); }
}

function normalizeView(v, tableId, index = 0) {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const id = typeof v.id === "string" && v.id.trim() ? v.id.trim() : newInlineViewId();
  const name = typeof v.name === "string" && v.name.trim() ? v.name.trim() : `View ${index + 1}`;
  const layout = LAYOUTS.has(v.layout) ? v.layout : "table";
  const visible = Array.isArray(v.visible_columns) && v.visible_columns.length ? v.visible_columns.map(String) : null;
  return {
    id,
    table_id: tableId,
    name,
    layout,
    filter: normalizeFilter(v.filter),
    visible_columns: visible,
    hidden_columns: Array.isArray(v.hidden_columns) ? v.hidden_columns.map(String) : [],
    sort: Array.isArray(v.sort) ? clone(v.sort) : null,
    group_by: v.group_by && typeof v.group_by === "object" && !Array.isArray(v.group_by) ? clone(v.group_by) : null,
    hidden_groups: Array.isArray(v.hidden_groups) ? v.hidden_groups.map(String) : [],
    hide_ungrouped: v.hide_ungrouped === true,
    group_order: Array.isArray(v.group_order) ? v.group_order.map(String) : [],
    icon: typeof v.icon === "string" && v.icon ? v.icon : null,
    list_items: Array.isArray(v.list_items) ? clone(v.list_items) : null,
    board: v.board && typeof v.board === "object" && !Array.isArray(v.board) ? clone(v.board) : null,
    calendar: v.calendar && typeof v.calendar === "object" && !Array.isArray(v.calendar) ? clone(v.calendar) : null,
    dashboard: v.dashboard && typeof v.dashboard === "object" && !Array.isArray(v.dashboard) ? clone(v.dashboard) : null,
    timeline: v.timeline && typeof v.timeline === "object" && !Array.isArray(v.timeline) ? clone(v.timeline) : null,
    row_formatting: v.row_formatting && typeof v.row_formatting === "object" && !Array.isArray(v.row_formatting) ? clone(v.row_formatting) : null,
    summaries: normalizeSummaries(v.summaries),
    open_mode: OPEN_MODES.has(v.open_mode) ? v.open_mode : null,
  };
}

export function normalizeInlineConfig(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const tableId = typeof raw.table_id === "string" ? raw.table_id.trim() : "";
  if (!tableId) return null;
  const id = typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : newInlineId();
  const views = Array.isArray(raw.views)
    ? raw.views.map((v, i) => normalizeView(v, tableId, i)).filter(Boolean)
    : [];
  let active = typeof raw.active_view_id === "string" && raw.active_view_id ? raw.active_view_id : null;
  if (active && !views.some((v) => v.id === active)) active = null;
  const rowLimit = Number.isFinite(raw.row_limit) && raw.row_limit > 0 ? Math.floor(raw.row_limit) : null;
  return {
    v: 1,
    id,
    table_id: tableId,
    views,
    active_view_id: active,
    layout: LAYOUTS.has(raw.layout) ? raw.layout : "table",
    list_items: Array.isArray(raw.list_items) ? clone(raw.list_items) : null,
    board: raw.board && typeof raw.board === "object" && !Array.isArray(raw.board) ? clone(raw.board) : null,
    calendar: raw.calendar && typeof raw.calendar === "object" && !Array.isArray(raw.calendar) ? clone(raw.calendar) : null,
    dashboard: raw.dashboard && typeof raw.dashboard === "object" && !Array.isArray(raw.dashboard) ? clone(raw.dashboard) : null,
    timeline: raw.timeline && typeof raw.timeline === "object" && !Array.isArray(raw.timeline) ? clone(raw.timeline) : null,
    row_formatting: raw.row_formatting && typeof raw.row_formatting === "object" && !Array.isArray(raw.row_formatting) ? clone(raw.row_formatting) : null,
    summaries: normalizeSummaries(raw.summaries),
    open_mode: OPEN_MODES.has(raw.open_mode) ? raw.open_mode : null,
    view_tabs_position: raw.view_tabs_position === "top" ? "top" : "left",
    view_tabs_visibility: typeof raw.view_tabs_visibility === "string" ? raw.view_tabs_visibility : "visible",
    hide_all_rows: raw.hide_all_rows === true,
    show_view_counts: raw.show_view_counts !== false,
    row_limit: rowLimit,
    full_width: raw.full_width === true,
  };
}

export function newInlineConfig(tableId, opts = {}) {
  return normalizeInlineConfig({ v: 1, id: opts.id, table_id: tableId, views: [], active_view_id: null });
}

export function parseInlineConfig(text) {
  if (typeof text !== "string" || !text.trim()) return null;
  try {
    return normalizeInlineConfig(JSON.parse(text));
  } catch {
    return null;
  }
}

export function serializeInlineConfig(config) {
  const normalized = normalizeInlineConfig(config);
  return JSON.stringify(normalized || config, null, 2);
}

function withViewPayload(view, payload) {
  const next = { ...view };
  if (typeof payload.name === "string" && payload.name.trim()) next.name = payload.name.trim();
  if (LAYOUTS.has(payload.layout)) next.layout = payload.layout;
  if ("filter" in payload) next.filter = payload.filter == null ? normalizeFilter(null) : normalizeFilter(payload.filter);
  if ("visible_columns" in payload) {
    next.visible_columns = Array.isArray(payload.visible_columns) && payload.visible_columns.length
      ? payload.visible_columns.map(String)
      : null;
  }
  if ("hidden_columns" in payload) next.hidden_columns = Array.isArray(payload.hidden_columns) ? payload.hidden_columns.map(String) : [];
  if ("sort" in payload) next.sort = Array.isArray(payload.sort) ? clone(payload.sort) : null;
  if ("group_by" in payload) next.group_by = payload.group_by && typeof payload.group_by === "object" && !Array.isArray(payload.group_by) ? clone(payload.group_by) : null;
  if ("hidden_groups" in payload) next.hidden_groups = Array.isArray(payload.hidden_groups) ? payload.hidden_groups.map(String) : [];
  if ("hide_ungrouped" in payload) next.hide_ungrouped = payload.hide_ungrouped === true;
  if ("group_order" in payload) next.group_order = Array.isArray(payload.group_order) ? payload.group_order.map(String) : [];
  if ("icon" in payload) next.icon = typeof payload.icon === "string" && payload.icon ? payload.icon : null;
  if ("list_items" in payload) next.list_items = Array.isArray(payload.list_items) ? clone(payload.list_items) : null;
  if ("board" in payload) next.board = payload.board && typeof payload.board === "object" && !Array.isArray(payload.board) ? clone(payload.board) : null;
  if ("calendar" in payload) next.calendar = payload.calendar && typeof payload.calendar === "object" && !Array.isArray(payload.calendar) ? clone(payload.calendar) : null;
  if ("dashboard" in payload) next.dashboard = payload.dashboard && typeof payload.dashboard === "object" && !Array.isArray(payload.dashboard) ? clone(payload.dashboard) : null;
  if ("timeline" in payload) next.timeline = payload.timeline && typeof payload.timeline === "object" && !Array.isArray(payload.timeline) ? clone(payload.timeline) : null;
  if ("row_formatting" in payload) next.row_formatting = payload.row_formatting && typeof payload.row_formatting === "object" && !Array.isArray(payload.row_formatting) ? clone(payload.row_formatting) : null;
  if ("summaries" in payload) next.summaries = normalizeSummaries(payload.summaries);
  if ("open_mode" in payload) next.open_mode = OPEN_MODES.has(payload.open_mode) ? payload.open_mode : null;
  return next;
}

export function upsertInlineView(config, payload = {}) {
  const base = normalizeInlineConfig(config);
  if (!base) return { config: null, view: null };
  const views = base.views.slice();
  const at = payload.id ? views.findIndex((v) => v.id === payload.id) : -1;
  let view;
  if (at >= 0) {
    view = withViewPayload(views[at], payload);
    views[at] = view;
  } else {
    const fresh = normalizeView({
      ...payload,
      id: payload.id || newInlineViewId(),
      name: payload.name || "New view",
      layout: payload.layout || "table",
    }, base.table_id, views.length);
    view = fresh;
    views.push(view);
  }
  return { config: { ...base, views }, view };
}

export function deleteInlineView(config, id) {
  const base = normalizeInlineConfig(config);
  if (!base) return { config: null, deleted: id };
  const views = base.views.filter((v) => v.id !== id);
  const active = base.active_view_id === id ? null : base.active_view_id;
  return { config: { ...base, views, active_view_id: active }, deleted: id };
}

export function setInlineActiveView(config, viewId) {
  const base = normalizeInlineConfig(config);
  if (!base) return { config: null, active_view_id: null };
  const active = viewId && base.views.some((v) => v.id === viewId) ? viewId : null;
  return { config: { ...base, active_view_id: active }, active_view_id: active };
}

export function reorderInlineViews(config, ids) {
  const base = normalizeInlineConfig(config);
  if (!base) return { config: null, ids: [] };
  const wanted = Array.isArray(ids) ? ids.map(String) : [];
  const ordered = [];
  for (const id of wanted) {
    const hit = base.views.find((v) => v.id === id);
    if (hit && !ordered.includes(hit)) ordered.push(hit);
  }
  for (const v of base.views) if (!ordered.includes(v)) ordered.push(v);
  return { config: { ...base, views: ordered }, ids: ordered.map((v) => v.id) };
}

export function updateInlineViewOptions(config, patch = {}) {
  const base = normalizeInlineConfig(config);
  if (!base) return null;
  const next = { ...base };
  if (LAYOUTS.has(patch.layout)) next.layout = patch.layout;
  if ("open_mode" in patch) next.open_mode = OPEN_MODES.has(patch.open_mode) ? patch.open_mode : null;
  if ("list_items" in patch) next.list_items = Array.isArray(patch.list_items) ? clone(patch.list_items) : null;
  if ("board" in patch) next.board = patch.board && typeof patch.board === "object" && !Array.isArray(patch.board) ? clone(patch.board) : null;
  if ("calendar" in patch) next.calendar = patch.calendar && typeof patch.calendar === "object" && !Array.isArray(patch.calendar) ? clone(patch.calendar) : null;
  if ("dashboard" in patch) next.dashboard = patch.dashboard && typeof patch.dashboard === "object" && !Array.isArray(patch.dashboard) ? clone(patch.dashboard) : null;
  if ("timeline" in patch) next.timeline = patch.timeline && typeof patch.timeline === "object" && !Array.isArray(patch.timeline) ? clone(patch.timeline) : null;
  if ("row_formatting" in patch) next.row_formatting = patch.row_formatting && typeof patch.row_formatting === "object" && !Array.isArray(patch.row_formatting) ? clone(patch.row_formatting) : null;
  if ("summaries" in patch) next.summaries = normalizeSummaries(patch.summaries);
  if (patch.view_tabs_position === "left" || patch.view_tabs_position === "top") next.view_tabs_position = patch.view_tabs_position;
  if (typeof patch.view_tabs_visibility === "string") next.view_tabs_visibility = patch.view_tabs_visibility;
  if ("hide_all_rows" in patch) next.hide_all_rows = patch.hide_all_rows === true;
  if ("show_view_counts" in patch) next.show_view_counts = patch.show_view_counts !== false;
  if ("row_limit" in patch) next.row_limit = Number.isFinite(patch.row_limit) && patch.row_limit > 0 ? Math.floor(patch.row_limit) : null;
  return next;
}

export function inlineViewOptions(config) {
  const base = normalizeInlineConfig(config);
  if (!base) return {};
  return {
    layout: base.layout,
    list_items: base.list_items,
    board: base.board,
    calendar: base.calendar,
    dashboard: base.dashboard,
    timeline: base.timeline,
    row_formatting: base.row_formatting,
    summaries: base.summaries,
    open_mode: base.open_mode,
    row_limit: base.row_limit,
    view_tabs_position: base.view_tabs_position,
    view_tabs_visibility: base.view_tabs_visibility,
    hide_all_rows: base.hide_all_rows,
    show_view_counts: base.show_view_counts,
  };
}

/** Merge the core's raw database response with this block's local views. */
export function buildInlineTableData(raw, config) {
  const base = normalizeInlineConfig(config);
  const src = raw && typeof raw === "object" ? raw : {};
  if (!base) return src;
  const defs = Array.isArray(src.column_defs) ? src.column_defs : [];
  const allRows = Array.isArray(src.rows) ? src.rows : [];
  const views = base.views.map((v) => ({
    ...clone(v),
    count: filterIsEmpty(v.filter) ? allRows.length : applyFilter(allRows, v.filter, defs).length,
  }));
  const activeView = views.find((v) => v.id === base.active_view_id) || null;
  return {
    ...src,
    table_id: base.table_id,
    inline_id: base.id,
    views,
    active_view_id: base.active_view_id,
    layout: activeView ? activeView.layout : base.layout,
    list_items: activeView ? activeView.list_items : base.list_items,
    board: activeView ? activeView.board : base.board,
    calendar: activeView ? activeView.calendar : base.calendar,
    dashboard: activeView ? activeView.dashboard : base.dashboard,
    timeline: activeView ? activeView.timeline : base.timeline,
    row_formatting: activeView ? activeView.row_formatting : base.row_formatting,
    summaries: activeView ? activeView.summaries : base.summaries,
    open_mode: (activeView && activeView.open_mode) || base.open_mode,
    view_tabs_position: base.view_tabs_position,
    view_tabs_visibility: base.view_tabs_visibility,
    hide_all_rows: base.hide_all_rows,
    show_view_counts: base.show_view_counts,
    row_limit: base.row_limit,
    all_rows_count: allRows.length,
    total: allRows.length,
    loaded: allRows.length,
    has_more: false,
  };
}
