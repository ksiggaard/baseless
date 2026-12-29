// Pure model for the dynamic Workspace Home space: config normalization,
// pin toggles, recent opened/edited items, upcoming database dates, pinned
// items and workspace-size insights. Shared by the renderer and node:test.
import { addCalendarDays, eventsForDay } from "./calendar-model.js";
import { rowValue } from "./row-value.js";
import { overallCalendarSources, buildOverallCalendarEvents } from "./overall-calendar-model.js";

export const HOME_DATE_PAST_DAYS = 7;
export const HOME_DATE_FUTURE_DAYS = 14;
export const HOME_RECENT_LIMIT = 8;

const PIN_KINDS = new Set(["page", "database", "row"]);

/** Normalize a workspace.json `home` object into a stable config shape. */
export function normalizeHomeConfig(raw) {
  const src = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const flag = (key, fallback) => (typeof src[key] === "boolean" ? src[key] : fallback);
  const pinned = [];
  const seen = new Set();
  for (const item of Array.isArray(src.pinned) ? src.pinned : []) {
    if (!item || typeof item !== "object") continue;
    const kind = typeof item.kind === "string" ? item.kind : "";
    const id = typeof item.id === "string" ? item.id.trim() : "";
    if (!PIN_KINDS.has(kind) || !id) continue;
    const table_id = kind === "row" && typeof item.table_id === "string" && item.table_id.trim() ? item.table_id.trim() : "";
    const out = { kind, id, ...(table_id ? { table_id } : {}) };
    const key = homePinKey(out);
    if (seen.has(key)) continue;
    seen.add(key);
    pinned.push(out);
  }
  return {
    enabled: flag("enabled", false),
    show_recent: flag("show_recent", true),
    show_dates: flag("show_dates", true),
    show_insights: flag("show_insights", true),
    show_pinned: flag("show_pinned", true),
    pinned,
  };
}

/** Stable key for a pin entry. */
export function homePinKey(entry) {
  if (!entry || typeof entry !== "object") return "";
  const kind = String(entry.kind || "");
  const id = String(entry.id || "");
  if (!kind || !id) return "";
  if (kind === "row") return `row:${String(entry.table_id || "")}:${id}`;
  return `${kind}:${id}`;
}

export function isPinnedToHome(config, entry) {
  const key = homePinKey(entry);
  if (!key) return false;
  return normalizeHomeConfig(config).pinned.some((p) => homePinKey(p) === key);
}

/** Return a new home config with `entry` pinned or unpinned. */
export function toggleHomePin(config, entry) {
  const base = normalizeHomeConfig(config);
  const key = homePinKey(entry);
  if (!key) return base;
  const exists = base.pinned.some((p) => homePinKey(p) === key);
  let pinned = exists ? base.pinned.filter((p) => homePinKey(p) !== key) : [...base.pinned, {
    kind: entry.kind,
    id: String(entry.id || "").trim(),
    ...(entry.kind === "row" && entry.table_id ? { table_id: String(entry.table_id).trim() } : {}),
  }];
  pinned = normalizeHomeConfig({ pinned }).pinned;
  return { ...base, pinned };
}

/** Human relative timestamp for Home cards. */
export function homeRelativeTime(ts, now = Date.now()) {
  const value = typeof ts === "number" ? ts : Date.parse(String(ts ?? ""));
  if (!Number.isFinite(value) || value <= 0) return "";
  const diff = Math.max(0, Number(now) - value);
  const min = Math.floor(diff / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.floor(h / 24)} d ago`;
}

/** Page subtype from page data: Slides, standalone Drawing, or ordinary Page. */
export function homePageSubtype(pageData) {
  const data = pageData && typeof pageData === "object" ? pageData : {};
  if (data.properties && data.properties.page_type === "slides") return "slides";
  const blocks = Array.isArray(data.blocks) ? data.blocks : [];
  if (blocks.length && blocks[0] && blocks[0].type === "drawing") return "drawing";
  return "page";
}

function subtypeLabel(kind, id, element, subtypes) {
  if (kind === "database") return "Database";
  const sub = (subtypes && (subtypes instanceof Map ? subtypes.get(id) : subtypes[id])) || element?.page_type || "page";
  if (sub === "slides") return "Slides";
  if (sub === "drawing") return "Drawing";
  return "Page";
}

function iconFields(src) {
  const s = src && typeof src === "object" ? src : {};
  return {
    icon: s.icon || s.page_icon || null,
    icon_image: s.icon_image || s.page_icon_image || null,
    icon_color: s.icon_color || s.page_icon_color || null,
  };
}

function toMs(value) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (!value) return 0;
  const n = Date.parse(String(value));
  return Number.isFinite(n) ? n : 0;
}

function rowTitle(row, defs, fallback = "") {
  const titleDef = (Array.isArray(defs) ? defs : []).find((d) => d && (d.key === "title" || d.key === "name"));
  const label = titleDef ? (titleDef.label || titleDef.key) : (row && Object.prototype.hasOwnProperty.call(row, "Name") ? "Name" : "title");
  const v = row && ((titleDef ? rowValue(row, titleDef) : rowValue(row, label)) ?? row.title ?? row.Name);
  return v == null || v === "" ? (fallback || "Untitled") : String(v);
}

function resolvePinned(rawPinned, elements, tables, subtypes) {
  const pinned = Array.isArray(rawPinned) ? normalizeHomeConfig({ pinned: rawPinned }).pinned : normalizeHomeConfig(rawPinned).pinned;
  const byKindId = new Map();
  for (const e of Array.isArray(elements) ? elements : []) {
    if (!e || !e.kind || !e.id) continue;
    byKindId.set(`${e.kind}:${e.id}`, e);
  }
  const out = [];
  for (const entry of pinned) {
    const key = homePinKey(entry);
    if (entry.kind === "page" || entry.kind === "database") {
      const e = byKindId.get(`${entry.kind}:${entry.id}`);
      if (!e) continue;
      out.push({
        key, kind: entry.kind, id: entry.id,
        title: e.title || entry.id,
        ...iconFields(e),
        typeLabel: subtypeLabel(entry.kind, entry.id, e, subtypes),
        containerTitle: null,
        target: { kind: entry.kind, id: entry.id },
      });
      continue;
    }
    if (entry.kind === "row") {
      const list = Array.isArray(tables) ? tables : [];
      const table = (entry.table_id ? list.find((t) => t && String(t.id) === String(entry.table_id)) : null)
        || list.find((t) => Array.isArray(t?.rows) && t.rows.some((r) => r && String(r.id) === String(entry.id)));
      if (!table) continue;
      const row = (Array.isArray(table.rows) ? table.rows : []).find((r) => r && String(r.id) === String(entry.id));
      if (!row) continue;
      const title = rowTitle(row, table.defs || table.column_defs || [], entry.id);
      out.push({
        key, kind: "row", id: entry.id, table_id: String(table.id),
        title,
        ...iconFields(row),
        typeLabel: "Database row",
        containerTitle: String(table.name || table.id),
        target: row.page ? { kind: "page", id: String(row.page) } : { kind: "database", id: String(table.id) },
      });
    }
  }
  return out;
}

function buildRecent(elements, activity, subtypes, now, limit) {
  const opened = new Map();
  for (const item of Array.isArray(activity) ? activity : []) {
    if (!item || (item.kind !== "page" && item.kind !== "database") || !item.id) continue;
    const ts = toMs(item.ts);
    if (!ts) continue;
    const key = `${item.kind}:${item.id}`;
    const cur = opened.get(key);
    if (!cur || ts > cur.ts) opened.set(key, { ts, action: item.action === "edited" ? "edited" : "opened" });
  }
  const items = [];
  for (const e of Array.isArray(elements) ? elements : []) {
    if (!e || (e.kind !== "page" && e.kind !== "database") || !e.id) continue;
    const act = opened.get(`${e.kind}:${e.id}`);
    const openedTs = act ? act.ts : 0;
    const editedTs = e.kind === "page" ? toMs(e.updated_at) : 0;
    const ts = Math.max(openedTs, editedTs);
    if (!ts) continue;
    const reason = editedTs > 0 && editedTs >= openedTs || (act && act.action === "edited" && openedTs >= editedTs) ? "edited" : "opened";
    items.push({
      kind: e.kind, id: e.id,
      title: e.title || e.id,
      ...iconFields(e),
      typeLabel: subtypeLabel(e.kind, e.id, e, subtypes),
      reason, ts,
      updatedAt: e.updated_at || null,
      relative: homeRelativeTime(ts, now),
    });
  }
  items.sort((a, b) => b.ts - a.ts || String(a.title).localeCompare(String(b.title)));
  return items.slice(0, Math.max(1, limit));
}

function buildUpcoming(tables, today, pastDays, futureDays) {
  const sources = overallCalendarSources(Array.isArray(tables) ? tables.map((t) => ({
    id: t.id,
    name: t.name || t.elementName || t.id,
    defs: t.defs || t.column_defs || [],
    rows: t.rows || [],
  })) : []);
  const events = buildOverallCalendarEvents(sources);
  if (!events.length) return [];
  const past = Math.max(0, Math.trunc(Number(pastDays) || 0));
  const future = Math.max(0, Math.trunc(Number(futureDays) || 0));
  const seen = new Set();
  const out = [];
  const daysBetween = (a, b) => {
    const [ya, ma, da] = a.split("-").map(Number);
    const [yb, mb, db] = b.split("-").map(Number);
    return Math.round((Date.UTC(yb, mb - 1, db) - Date.UTC(ya, ma - 1, da)) / 86400000);
  };
  for (let offset = -past; offset <= future; offset++) {
    const day = addCalendarDays(today, offset);
    for (const ev of eventsForDay(events, day)) {
      const start = ev.start || day;
      const end = ev.end || start;
      const key = `${ev.sourceTableId || ""}|${ev.fieldKey || ""}|${ev.page || ev.row || ""}|${ev.title || ""}|${start}|${end}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const labelDay = start <= today && today <= end ? today : start;
      const diff = daysBetween(today, labelDay);
      const dateLabel = diff === 0 ? "Today" : diff === 1 ? "Tomorrow" : diff === -1 ? "Yesterday"
        : diff > 1 ? `In ${diff} days` : `${Math.abs(diff)} days ago`;
      out.push({
        key, title: ev.title || "Untitled",
        tableName: ev.sourceTableName || ev.sourceTableId || "Database",
        fieldLabel: ev.fieldLabel || "",
        time: ev.time || "",
        start, end, isRange: !!ev.isRange,
        recurring: !!(ev.recurring || ev.recurrence),
        date: labelDay, dateLabel, diff,
        page: ev.page || null, row: ev.row || null,
        sourceTableId: ev.sourceTableId || "",
      });
    }
  }
  out.sort((a, b) => {
    const af = a.diff >= 0, bf = b.diff >= 0;
    if (af !== bf) return af ? -1 : 1;
    if (af) return a.diff - b.diff || String(a.time || "").localeCompare(String(b.time || "")) || a.title.localeCompare(b.title);
    return b.diff - a.diff || String(a.time || "").localeCompare(String(b.time || "")) || a.title.localeCompare(b.title);
  });
  return out;
}

function buildInsights(stats, elements, subtypes) {
  const s = stats && typeof stats === "object" ? stats : {};
  let drawings = 0;
  let slides = 0;
  for (const e of Array.isArray(elements) ? elements : []) {
    if (!e || e.kind !== "page") continue;
    const sub = (subtypes && (subtypes instanceof Map ? subtypes.get(e.id) : subtypes[e.id])) || e.page_type || "page";
    if (sub === "drawing") drawings++;
    else if (sub === "slides") slides++;
  }
  const mediaFiles = (Number(s.assets) || 0) + (Number(s.attachments) || 0);
  const mediaBytes = (Number(s.asset_bytes) || 0) + (Number(s.attachment_bytes) || 0);
  return {
    pages: Number.isFinite(Number(s.pages)) ? Number(s.pages) : 0,
    databases: Number.isFinite(Number(s.databases)) ? Number(s.databases) : 0,
    rows: Number.isFinite(Number(s.rows)) ? Number(s.rows) : 0,
    columns: Number.isFinite(Number(s.columns)) ? Number(s.columns) : 0,
    drawings, slides, mediaFiles, mediaBytes,
  };
}

/** Build the complete dynamic Home model from workspace data. */
export function buildHomeModel({
  elements = [], stats = null, tables = [], activity = [], pinned = [], subtypes = {},
  today = "", now = Date.now(),
  recentLimit = HOME_RECENT_LIMIT,
  datePastDays = HOME_DATE_PAST_DAYS,
  dateFutureDays = HOME_DATE_FUTURE_DAYS,
} = {}) {
  const day = /^\d{4}-\d{2}-\d{2}$/.test(String(today)) ? String(today) : "";
  return {
    recent: buildRecent(elements, activity, subtypes, now, recentLimit),
    pinned: resolvePinned(pinned, elements, tables, subtypes),
    upcoming: day ? buildUpcoming(tables, day, datePastDays, dateFutureDays) : [],
    insights: buildInsights(stats, elements, subtypes),
  };
}
