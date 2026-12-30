// Pure model for database-style typed page properties.
// Types are stored in the page frontmatter as `types: {name: type}` and
// per-property visibility/long-text shape as `prop_meta: {name: {...}}`.
import { rowValue } from "./row-value.js";

export const PROPERTY_TYPES = [
  { id: "text", label: "Text", icon: "segment" },
  { id: "number", label: "Number", icon: "numbers" },
  { id: "select", label: "Select", icon: "arrow_drop_down_circle" },
  { id: "multi_select", label: "Multi-select", icon: "format_list_bulleted" },
  { id: "date", label: "Date", icon: "event" },
  { id: "files", label: "Files & media", icon: "attach_file" },
  { id: "checkbox", label: "Checkbox", icon: "check_box" },
  { id: "url", label: "URL", icon: "link" },
  { id: "email", label: "Email", icon: "alternate_email" },
  { id: "phone", label: "Phone", icon: "call" },
  { id: "formula", label: "Formula", icon: "functions" },
  { id: "relation", label: "Relation", icon: "hub" },
  { id: "rollup", label: "Rollup", icon: "query_stats" },
  { id: "created_time", label: "Created time", icon: "schedule" },
  { id: "created_by", label: "Created by", icon: "account_circle" },
  { id: "last_edited_time", label: "Last edited time", icon: "history" },
  { id: "last_edited_by", label: "Last edited by", icon: "account_circle" },
  { id: "button", label: "Button", icon: "buttons_alt" },
  { id: "place", label: "Place", icon: "location_on" },
  { id: "id", label: "ID", icon: "label" },
  { id: "long_text", label: "Long text", icon: "text_fields" },
];

export const TYPE_BY_ID = Object.fromEntries(PROPERTY_TYPES.map((t) => [t.id, t]));

export function isPropertyType(id) {
  const t = TYPE_BY_ID[id];
  return !!t && !t.disabled;
}

const typeOf = (id) => (isPropertyType(id) ? id : "text");

/** Guess a property type from the stored value. */
export function inferType(value) {
  if (typeof value === "boolean") return "checkbox";
  if (typeof value === "number") return "number";
  if (Array.isArray(value)) return "multi_select";
  if (typeof value === "string") {
    const s = value.trim();
    if (/^https?:\/\//i.test(s)) return "url";
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) return "email";
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return "date";
  }
  return "text";
}

export function normalizeTypes(raw) {
  const out = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === "string" && isPropertyType(v)) out[k] = v;
  }
  return out;
}

const SHOW_VALUES = ["always", "empty", "hidden"];
const LONG_VALUES = ["paragraph", "bullets", "oneline"];
export function normalizeMeta(raw) {
  const out = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw)) {
    if (!v || typeof v !== "object" || Array.isArray(v)) continue;
    const m = {};
    if (SHOW_VALUES.includes(v.show)) m.show = v.show;
    if (LONG_VALUES.includes(v.long)) m.long = v.long;
    if (Object.keys(m).length) out[k] = m;
  }
  return out;
}

export const TYPE_DEFAULTS = {
  text: "", number: null, select: "", multi_select: [], date: "",
  files: [], checkbox: false, url: "", email: "", phone: "", long_text: "",
  created_time: "", created_by: "", last_edited_time: "", last_edited_by: "",
  button: "", place: "", id: "",
};

export function isEmptyValue(type, value) {
  if (value == null) return true;
  if (type === "checkbox") return false;
  if (typeof value === "number") return false;
  if (Array.isArray(value)) return value.length === 0;
  return String(value).trim() === "";
}

/**
 * User property entries in insertion order with resolved types + visibility.
 * `locked` is the list of system property names to exclude.
 */
/** Row-page column entries that are hidden by their property visibility
 * setting. `system` properties (never switchable) are excluded. */
export function hiddenRowEntries(entries) {
  return (entries || []).filter((e) => e && !e.system && (e.show === "hidden" || e.show === "empty"));
}
/** Split a row page's property entries into visible + hidden (by visibility
 * setting, ignoring system properties). */
export function rowPropertyVisibility(entries) {
  const list = (entries || []).filter((e) => e && !e.system);
  return {
    visible: list.filter((e) => visibleEntries([e]).length > 0),
    hidden: hiddenRowEntries(list),
  };
}
/** Counts of visible vs hidden column properties for a row page. */
export function rowVisibilitySummary(entries) {
  const list = entries || [];
  const hidden = hiddenRowEntries(list).length;
  return { total: list.length, visible: list.length - hidden, hidden };
}
/** Editable, non-system properties of a database page (the database's own
 * metadata shown in the properties panel): name (title), icon (emoji or
 * material icon), icon colour and cover. Internal bookkeeping fields (id,
 * locked, favorite, section, density, font, toc, max_width, cover_pos, …) are
 * system properties and never listed. */
export function databasePropertyEntries(db) {
  const d = db && typeof db === "object" ? db : {};
  const icon = d.icon == null ? "" : String(d.icon);
  const color = d.icon_color == null ? "" : String(d.icon_color);
  return [
    { name: "name", label: "Name", kind: "title", type: "text", value: d.name == null ? "" : String(d.name) },
    { name: "icon", label: "Icon", kind: "icon", type: "text", value: icon },
    { name: "icon_color", label: "Icon color", kind: "select", type: "select", value: color, options: ["yellow", "orange", "red", "pink", "purple", "blue", "cyan", "green", "gray", "brown"] },
    { name: "cover", label: "Cover", kind: "cover", type: "text", value: d.cover == null ? "" : String(d.cover) },
  ];
}
const ICON_COLOR_NAMES = ["yellow", "orange", "red", "pink", "purple", "blue", "cyan", "green", "gray", "brown"];
/** Validate a single property edit on a database page and describe the
 * request to persist it: { op: "rename", value } | { op: "set_icon", icon_color }
 * | { op: "set_cover", cover }. Returns null for invalid edits or a locked
 * database. */
export function editableDatabasePropsPatch(patch, locked = false) {
  if (locked || !patch || typeof patch !== "object") return null;
  if ("name" in patch) {
    const v = String(patch.name ?? "").trim();
    return v ? { op: "rename", value: v } : null;
  }
  if ("icon_color" in patch) {
    const v = patch.icon_color == null ? "" : String(patch.icon_color);
    if (v === "") return { op: "set_icon", icon_color: null };
    return ICON_COLOR_NAMES.includes(v) ? { op: "set_icon", icon_color: v } : null;
  }
  if ("cover" in patch) {
    const v = patch.cover == null || patch.cover === "" ? null : String(patch.cover);
    return { op: "set_cover", cover: v };
  }
  return null;
}
/** Whether a row page's columns include the required title column. */
export function hasTitleColumn(entries) {
  return (entries || []).some((e) => e && e.name === "title");
}
export function propertyEntries(props, types, meta, locked = []) {
  const tmap = normalizeTypes(types);
  const mmap = normalizeMeta(meta);
  const out = [];
  for (const [name, value] of Object.entries(props || {})) {
    if (locked.includes(name)) continue;
    const type = typeOf(tmap[name] ?? inferType(value));
    const show = mmap[name]?.show || "always";
    const t = TYPE_BY_ID[type];
    out.push({ name, type, value, icon: t.icon, label: t.label, show });
  }
  return out;
}

/** Filter rows per their visibility setting. */
export function visibleEntries(entries) {
  return (entries || []).filter((e) => {
    if (e.show === "hidden") return false;
    if (e.show === "empty" && isEmptyValue(e.type, e.value)) return false;
    return true;
  });
}

function splitList(raw) {
  if (Array.isArray(raw)) return raw.map((x) => String(x).trim()).filter(Boolean);
  return String(raw ?? "").split(",").map((x) => x.trim()).filter(Boolean);
}

/** Best-effort conversion of a stored value when the property type changes. */
export function coerceValue(fromType, toType, value) {
  if (toType === "number") {
    const n = Number(String(value ?? "").trim());
    return String(value ?? "").trim() !== "" && Number.isFinite(n) ? n : null;
  }
  if (toType === "checkbox") return value === true || String(value).toLowerCase() === "true";
  if (toType === "multi_select" || toType === "files") return splitList(value);
  if (toType === "select") return Array.isArray(value) ? String(value[0] ?? "") : String(value ?? "");
  if (toType === "text" || toType === "long_text" || toType === "url" || toType === "email" || toType === "phone" || toType === "date") {
    if (value == null) return "";
    if (Array.isArray(value)) return value.join(", ");
    return String(value);
  }
  return value;
}

/** Parse/validate user input into the stored value for a type. */
export function parsePropertyValue(type, raw) {
  const text = String(raw ?? "").trim();
  switch (type) {
    case "number": {
      if (text === "") return { ok: true, value: null, error: null };
      const n = Number(text);
      if (!Number.isFinite(n)) return { ok: false, value: null, error: "Enter a number." };
      return { ok: true, value: n, error: null };
    }
    case "url": {
      if (text === "") return { ok: true, value: "", error: null };
      if (!/^https?:\/\/[^\s]+$/i.test(text)) return { ok: false, value: "", error: "Enter a URL starting with http:// or https://." };
      return { ok: true, value: text, error: null };
    }
    case "email": {
      if (text === "") return { ok: true, value: "", error: null };
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) return { ok: false, value: "", error: "Enter a valid email address." };
      return { ok: true, value: text, error: null };
    }
    case "date": {
      if (text === "") return { ok: true, value: "", error: null };
      if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return { ok: false, value: "", error: "Use YYYY-MM-DD." };
      return { ok: true, value: text, error: null };
    }
    case "checkbox":
      return { ok: true, value: text === "true" || text === "1" || text === "yes", error: null };
    case "select":
      return { ok: true, value: text, error: null };
    case "multi_select":
    case "files":
      return { ok: true, value: [...new Set(splitList(text))], error: null };
    default:
      return { ok: true, value: String(raw ?? ""), error: null };
  }
}

/** Clickable target + display text for url / email / phone property values. */
export function propertyLinkHref(type, raw) {
  const shown = raw == null ? "" : String(raw).trim();
  if (!shown) return { href: "", text: "" };
  if (type === "url") {
    const href = /^https?:\/\//i.test(shown) ? shown : `https://${shown}`;
    return { href, text: shown.replace(/^https?:\/\//i, "") };
  }
  if (type === "email") return { href: `mailto:${shown}`, text: shown };
  if (type === "phone") return { href: `tel:${shown.replace(/[^\d+]/g, "")}`, text: shown };
  return { href: "", text: shown };
}

/** Value as an editable string. */
export function propertyDraft(type, value) {
  if (value == null) return "";
  if (type === "checkbox") return value ? "true" : "false";
  if (Array.isArray(value)) return value.join(", ");
  return String(value);
}

/**
 * Distinct existing values of same-type properties (option suggestions).
 * `includeOwn` adds the property's own current value(s) first (multi-select
 * needs its selected options in the list to be checkable).
 */
export function optionsFor(props, types, name, type, includeOwn = false) {
  const tmap = normalizeTypes(types);
  const want = type || tmap[name] || inferType((props || {})[name]);
  const out = [];
  if (includeOwn) {
    const own = (props || {})[name];
    for (const x of Array.isArray(own) ? own : (own == null || own === "" ? [] : [own])) {
      const s = String(x); if (s && !out.includes(s)) out.push(s);
    }
  }
  for (const [k, v] of Object.entries(props || {})) {
    if (k === name) continue;
    const t = tmap[k] ?? inferType(v);
    if (t !== want) continue;
    const vals = Array.isArray(v) ? v : (v == null || v === "" ? [] : [v]);
    for (const x of vals) { const s = String(x); if (s && !out.includes(s)) out.push(s); }
  }
  return out;
}

const STATUS_PALETTE = ["gray", "brown", "orange", "yellow", "green", "blue", "purple", "pink"];
/** Deterministic palette index (0..7) for a select option label. */
export function statusColor(label) {
  const s = String(label ?? "");
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h % STATUS_PALETTE.length;
}

const LONG_SHAPES = ["paragraph", "bullets", "oneline"];

/** Long-text shape: paragraph | bullets | oneline. */
export function longShapeOf(meta, name) {
  const m = normalizeMeta(meta)[name];
  return LONG_SHAPES.includes(m?.long) ? m.long : "paragraph";
}

/** Long-text display shape stored on a database column config. */
export function longShapeFromConfig(config) {
  const v = config && typeof config === "object" ? config.long_shape : null;
  return LONG_SHAPES.includes(v) ? v : "paragraph";
}

/**
 * Normalise a row page's `row_properties` (database columns + cell values,
 * from the core's `page` response) into the same entry shape as
 * `propertyEntries`: [{ name, label, type, value, icon, show, fieldType }].
 */
export function rowPropertyEntries(rowProperties) {
  if (!Array.isArray(rowProperties)) return [];
  return rowProperties
    // The title column belongs to the page title at the top of the row page;
    // never repeat it as an editable property.
    .filter((p) => p && typeof p.name === "string" && p.name && p.name !== "title" && p.name !== "name")
    .map((p) => {
      const type = typeOf(p.type);
      const t = TYPE_BY_ID[type];
      const show = ["always", "empty", "hidden"].includes(p.show) ? p.show : "always";
      const config = p.config && typeof p.config === "object" ? p.config : null;
      const customIcon = config && typeof config.icon === "string" && config.icon ? config.icon : null;
      return {
        name: p.name, label: p.label || p.name, type, value: p.value, icon: customIcon || t.icon, show,
        fieldType: p.field_type || "scalar", columnId: p.id || null,
        config, titles: Array.isArray(p.titles) ? p.titles : null,
        longShape: type === "long_text" ? longShapeFromConfig(config) : null,
      };
    });
}

/** A column's property icon: `config.icon` when set, else the type's default. */
export function columnIcon(def) {
  const custom = def && def.config && typeof def.config.icon === "string" && def.config.icon ? def.config.icon : null;
  if (custom) return custom;
  const t = TYPE_BY_ID[propTypeForColumn(def)];
  return t ? t.icon : "segment";
}

/**
 * Database column mapping for the typed property types.
 * `columnSpecFor(propType)` → { field_type, config?: { prop_type } } for
 * `add_column`/`update_column`; `propTypeForColumn(def)` → the property type
 * id a column def exposes to the UI (config.prop_type or inferred).
 */
/** Prefix/suffix affixes for an ID column config (`config.id` or `{prefix,suffix}`). */
export function normalizeIdConfig(raw) {
  const source = raw && typeof raw === "object"
    ? (raw.id && typeof raw.id === "object" ? raw.id : raw)
    : {};
  const text = (v) => (typeof v === "string" ? v : "");
  return { prefix: text(source.prefix), suffix: text(source.suffix) };
}

/** Human preview of the ID affixes: `PRE-{ID}-APP`. */
export function idPreview(raw) {
  const cfg = normalizeIdConfig(raw);
  return `${cfg.prefix}{ID}${cfg.suffix}`;
}

export function columnSpecFor(propType) {
  // Select-like columns always carry a persisted option list (`config.options`),
  // even when empty, so options exist independently of the rows' values.
  const withOptions = (cfg) => (["select", "multi_select"].includes(propType) ? { ...cfg, options: [] } : cfg);
  switch (propType) {
    case "id":
      return { field_type: "scalar", config: { prop_type: "id", id: { prefix: "", suffix: "" } } };
    case "multi_select":
    case "files":
      return { field_type: "set", config: withOptions({ prop_type: propType }) };
    case "relation":
      return { field_type: "edge_ref", config: { prop_type: "relation" } };
    case "rollup":
      return { field_type: "rollup", config: { prop_type: "rollup" } };
    case "formula":
      return { field_type: "formula", config: { prop_type: "formula", formula: { expr: "" } } };
    default:
      return { field_type: "scalar", config: withOptions({ prop_type: propType }) };
  }
}

export function propTypeForColumn(def) {
  // A rollup config wins (a legacy scalar column carrying config.rollup is a
  // rollup regardless of prop_type).
  const rc = def && def.config && def.config.rollup;
  if (rc && typeof rc === "object" && !Array.isArray(rc)) return "rollup";
  const fm = def && def.config && def.config.formula;
  if (fm && typeof fm === "object" && !Array.isArray(fm)) return "formula";
  const pt = def && def.config && def.config.prop_type;
  // Legacy "status" columns are plain selects (the status type was removed).
  if (pt === "status") return "select";
  if (typeof pt === "string" && isPropertyType(pt) && pt !== "relation") return pt;
  const ft = def?.field_type || "scalar";
  if (ft === "formula") return "formula";
  if (ft === "set") return "multi_select";
  if (ft === "edge_ref") return "relation";
  if (ft === "ordered_list") return "files";
  return "text";
}

/** Column keys that name hidden row fields and cannot be used as user keys. */
export const RESERVED_COLUMN_KEYS = new Set(["page", "position", "table_id"]);

/** A column key derived from a property name (unique against existing keys
 *  and reserved row-field keys). */
export function columnKeyFor(name, existingKeys = []) {
  let base = String(name || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  if (!base) base = "prop";
  const taken = new Set((existingKeys || []).map((k) => String(k).toLowerCase()));
  const isTaken = (k) => taken.has(k) || RESERVED_COLUMN_KEYS.has(k);
  if (!isTaken(base)) return base;
  let i = 2;
  while (isTaken(`${base}_${i}`)) i++;
  return `${base}_${i}`;
}

/** Option background colors (mirrors core OPTION_COLORS). */
export const OPTION_COLORS = ["gray", "brown", "orange", "yellow", "green", "blue", "purple", "pink", "red"];

/** Map option name → color from a column's config.options array. */
/** Default color for a new select option: first unused palette color, else
 *  the least-used color (first in palette order on ties). Duplicates allowed. */
export function nextOptionColor(options) {
  const counts = {};
  for (const c of OPTION_COLORS) counts[c] = 0;
  for (const o of Array.isArray(options) ? options : []) {
    if (o && typeof o.color === "string" && OPTION_COLORS.includes(o.color)) counts[o.color] += 1;
  }
  let best = OPTION_COLORS[0];
  for (const c of OPTION_COLORS) if (counts[c] < counts[best]) best = c;
  return best;
}

export function optionColorMap(options) {
  const out = {};
  for (const o of Array.isArray(options) ? options : []) {
    if (o && typeof o.name === "string" && o.name) out[o.name] = typeof o.color === "string" && OPTION_COLORS.includes(o.color) ? o.color : null;
  }
  return out;
}

/** Ordered option names from a config.options array. */
export function optionNames(options) {
  return (Array.isArray(options) ? options : []).filter((o) => o && typeof o.name === "string" && o.name).map((o) => o.name);
}

/**
 * Row values used by a select-like column that are not in its option list
 * (legacy data or values typed before the option list existed). Returns
 * names in first-seen order.
 */
export function unlistedOptionValues(rows, label, options) {
  const known = new Set(optionNames(options));
  const out = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    const v = row ? rowValue(row, label) : null;
    const vals = Array.isArray(v) ? v : (v == null || v === "" ? [] : [v]);
    for (const x of vals) { const s = String(x); if (s && !known.has(s) && !out.includes(s)) out.push(s); }
  }
  return out;
}

/** Column width limits (px) and helpers for the resizable database table. */
export const COLUMN_WIDTH_MIN = 60;
export const COLUMN_WIDTH_MAX = 1600;
export function clampColumnWidth(w) {
  const n = Number(w);
  if (!Number.isFinite(n)) return null;
  return Math.max(COLUMN_WIDTH_MIN, Math.min(COLUMN_WIDTH_MAX, Math.round(n)));
}
/** Width stored on a column (`config.width`), clamped, or null for default. */
export function columnWidth(def) {
  const w = def && def.config ? def.config.width : null;
  return w == null ? null : clampColumnWidth(w);
}

/** Per-column long-content handling: "resize" (grow to fit), "wrap"
 *  (multi-line within the column width), "ellipsis" (single line, clipped).
 *  Stored as `config.overflow`; default is "ellipsis". */
export const COLUMN_OVERFLOWS = ["ellipsis", "wrap", "resize"];
export function columnOverflow(def) {
  const o = def && def.config ? def.config.overflow : null;
  return COLUMN_OVERFLOWS.includes(o) ? o : "ellipsis";
}

/** Date property display formats and dynamic (relative-to-today) defaults. */
export const DATE_FORMATS = [
  { id: "date", label: "Date" },
  { id: "datetime", label: "Date & time" },
  { id: "range", label: "Date range" },
];
export const DATE_DYNAMICS = [
  { id: "today", label: "Today" },
  { id: "tomorrow", label: "Tomorrow" },
  { id: "yesterday", label: "Yesterday" },
  { id: "in_1_week", label: "One week from now" },
  { id: "in_1_month", label: "One month from now" },
  { id: "in_1_year", label: "One year from now" },
];
/** Validate/normalize a column's `config.date = {format, default, value, dynamic}`. */
export const DATE_DISPLAYS = [
  { id: "friendly", label: "Human readable (Dec 19, 2026)" },
  { id: "iso", label: "ISO (2026-12-19 14:30:00)" },
  { id: "pattern", label: "Custom pattern…" },
];
export const DEFAULT_DATE_PATTERN = "YYYY-MM-DD HH:mm:ss";
/** Optional recurring-date rule: repeat from the stored date every N units. */
export const RECURRENCE_UNITS = [
  { id: "day", label: "day", plural: "days" },
  { id: "week", label: "week", plural: "weeks" },
  { id: "month", label: "month", plural: "months" },
  { id: "year", label: "year", plural: "years" },
];
export const MAX_RECURRENCE_EVERY = 9999;
/** Validate/normalize a date recurrence rule, or null when absent/invalid. */
export function normalizeRecurrence(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const unit = RECURRENCE_UNITS.some((u) => u.id === raw.unit) ? raw.unit : "";
  if (!unit) return null;
  const n = typeof raw.every === "string" && raw.every.trim() !== "" ? Number(raw.every) : raw.every;
  const every = Number.isFinite(n) && Number.isFinite(Math.trunc(n)) ? Math.max(1, Math.min(MAX_RECURRENCE_EVERY, Math.trunc(n))) : 1;
  return { every, unit };
}
/** Human summary of a recurrence rule, e.g. "every 2 weeks" or "every year". */
export function recurrenceSummary(raw) {
  const rec = normalizeRecurrence(raw);
  if (!rec) return "";
  const u = RECURRENCE_UNITS.find((x) => x.id === rec.unit);
  if (rec.every === 1) return `every ${u ? u.label : rec.unit}`;
  return `every ${rec.every} ${u ? u.plural : rec.unit}`;
}
export function normalizeDateConfig(raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  const format = DATE_FORMATS.some((f) => f.id === r.format) ? r.format : "date";
  const def = ["none", "static", "dynamic"].includes(r.default) ? r.default : "none";
  const value = def === "static" && typeof r.value === "string" ? r.value : "";
  const dynamic = def === "dynamic" && DATE_DYNAMICS.some((d) => d.id === r.dynamic) ? r.dynamic : "";
  const display = DATE_DISPLAYS.some((d) => d.id === r.display) ? r.display : "friendly";
  const pattern = display === "pattern" && typeof r.pattern === "string" && r.pattern.trim() ? r.pattern : "";
  const recurrence = normalizeRecurrence(r.recurrence);
  const out = { format, default: def, value, dynamic, display, pattern };
  if (recurrence) out.recurrence = recurrence;
  return out;
}
export function dateConfigForColumn(def) {
  return normalizeDateConfig(def && def.config ? def.config.date : null);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function prettyDate(d) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d || ""));
  if (!m) return String(d || "");
  const mi = Number(m[2]) - 1;
  return `${MONTHS[mi] || m[2]} ${Number(m[3])}, ${m[1]}`;
}
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** Parse a stored date/datetime part ("YYYY-MM-DD" or "YYYY-MM-DDTHH:MM[:SS]"). */
function splitDatePart(part) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(String(part || "").trim());
  if (!m) return null;
  return { y: m[1], mo: m[2], d: m[3], h: m[4] || "00", mi: m[5] || "00", s: m[6] || "00" };
}
/** Apply a custom date pattern with tokens YYYY YY MMMM MMM MM M DD D HH mm ss. */
export function formatDatePattern(part, pattern) {
  const p = splitDatePart(part);
  if (!p) return String(part || "");
  const mi = Math.max(0, Math.min(11, Number(p.mo) - 1));
  const tokens = [
    ["YYYY", p.y], ["YY", p.y.slice(2)], ["MMMM", MONTHS_LONG[mi] || p.mo], ["MMM", MONTHS[mi] || p.mo],
    ["MM", p.mo], ["M", String(Number(p.mo))], ["DD", p.d], ["D", String(Number(p.d))],
    ["HH", p.h], ["mm", p.mi], ["ss", p.s],
  ];
  const map = Object.fromEntries(tokens);
  // Tokenize in one pass (longest tokens first) so substituted values (e.g.
  // "Mar") are never re-scanned for single-letter tokens.
  return String(pattern || "").replace(/YYYY|YY|MMMM|MMM|MM|M|DD|D|HH|mm|ss/g, (tok) => map[tok] ?? tok);
}
function formatOneDate(part, format, display, pattern) {
  if (!part) return "";
  if (display === "iso") {
    const p = splitDatePart(part);
    if (!p) return String(part);
    return format === "datetime" ? `${p.y}-${p.mo}-${p.d} ${p.h}:${p.mi}:${p.s}` : `${p.y}-${p.mo}-${p.d}`;
  }
  if (display === "pattern") {
    const pat = pattern && pattern.trim() ? pattern : (format === "datetime" ? DEFAULT_DATE_PATTERN : "YYYY-MM-DD");
    return formatDatePattern(part, pat);
  }
  // friendly (human readable)
  if (format === "datetime") {
    const m = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}))?/.exec(part);
    if (!m) return String(part);
    return m[2] ? `${prettyDate(m[1])}, ${m[2]}` : prettyDate(m[1]);
  }
  return prettyDate(part.slice(0, 10));
}
/** Human display of a stored date value for the column's format + display style. */
export function formatDateDisplay(value, format = "date", display = "friendly", pattern = "") {
  const v = value == null ? "" : String(value).trim();
  if (!v) return "";
  if (format === "range") {
    const [a, b] = v.split("/");
    const sa = formatOneDate(a || "", "date", display, pattern);
    const sb = b ? formatOneDate(b, "date", display, pattern) : "…";
    return `${sa || "…"} → ${sb}`;
  }
  return formatOneDate(v, format, display, pattern);
}
/** Whether date input should follow the custom display pattern (so the user
 * types dates in the same order they are shown). Only for pattern displays. */
export function dateInputFollowsPattern(cfg) {
  const c = normalizeDateConfig(cfg);
  return c.display === "pattern" && c.pattern.trim() !== "";
}

/** The input pattern for a date config: the custom pattern, or a default
 * matching the format (never includes time for `date`). */
export function dateInputPattern(cfg) {
  const c = normalizeDateConfig(cfg);
  if (c.display === "pattern" && c.pattern.trim()) {
    return c.format === "date" ? c.pattern.replace(/\s*HH.*$/, "") : c.pattern;
  }
  return c.format === "datetime" ? "YYYY-MM-DD HH:mm" : c.format === "range" ? "YYYY-MM-DD" : "YYYY-MM-DD";
}

function daysInMonth(y, mo) {
  return new Date(Date.UTC(y, mo, 0)).getUTCDate();
}

/** Lenient two-digit year: 00–69 → 2000s, 70–99 → 1900s. */
function expandYear(tok) {
  const n = Number(tok);
  return tok.length <= 2 ? (n >= 70 ? 1900 + n : 2000 + n) : n;
}

/** Parse user input typed in the column's pattern order (e.g. "19-12-2026"
 * with pattern "DD-MM-YYYY") into a stored value ("2026-12-19" or
 * "2026-12-19T14:30" for datetime). Separators are flexible (any run of
 * non-alphanumerics, or nothing between numeric fields), month names work
 * for MMM/MMMM. Returns "" when the input does not match or is not a real date. */
export function parseDateWithPattern(input, cfg) {
  const c = normalizeDateConfig(cfg);
  const text = String(input == null ? "" : input).trim();
  if (!text) return "";
  const tokens = dateInputPattern(c).match(/YYYY|YY|MMMM|MMM|MM|M|DD|D|HH|mm|ss/g) || [];
  if (!tokens.length) return "";
  const MONTHS_FULL = MONTHS_LONG.map((x) => x.toLowerCase());
  const MONTHS_ABBR = MONTHS.map((x) => x.toLowerCase());
  const isName = (t) => t === "MMMM" || t === "MMM";
  const sepAt = (s, i) => { const m = /^[\s\-./,:T]*/.exec(s.slice(i)); return i + m[0].length; };
  // Recursive matcher over the tokens; tries the single- then double-digit
  // width for flexible numeric fields and both month-name forms, so
  // "5-3-2026" and "05-03-2026" both work with DD-MM-YYYY.
  const rec = (k, pos, acc) => {
    if (k === tokens.length) return pos === text.length ? acc : null;
    const tok = tokens[k];
    let p = pos;
    if (k > 0) {
      // Separator between fields: optional between numbers, required around
      // month names. Also try the alternative split where one digit was taken
      // from a packed run ("19122026" → "19|12|2026" vs "1|91|…") — the
      // shorter-first widths handle that when a separator is present.
      const prev = tokens[k - 1];
      const sep = sepAt(text, pos);
      if ((isName(prev) || isName(tok)) && sep === pos) return null;
      p = sep;
    }
    const rest = text.slice(p);
    if (isName(tok)) {
      const word = /^[A-Za-z]+/.exec(rest)?.[0] || "";
      // try longer names first (December before Dec)
      const forms = [];
      for (let len = Math.min(word.length, 9); len >= 3; len--) forms.push(word.slice(0, len));
      for (const w of forms) {
        const idx = monthIndex(tok, w, MONTHS_FULL, MONTHS_ABBR);
        if (idx < 0) continue;
        const out = rec(k + 1, p + w.length, { ...acc, mo: String(idx + 1).padStart(2, "0") });
        if (out) return out;
      }
      return null;
    }
    let widths;
    if (tok === "YYYY") widths = [4];
    else if (tok === "YY") widths = [2];
    // Fixed two-digit tokens (MM/DD) are lenient about a single digit too:
    // "2026-1-5" is accepted for pattern YYYY-MM-DD.
    else widths = [2, 1];
    const key = tok === "YYYY" || tok === "YY" ? "y" : tok === "M" || tok === "MM" ? "mo"
      : tok === "D" || tok === "DD" ? "d" : tok === "HH" ? "h" : tok === "mm" ? "mi" : "s";
    // When a separator follows a single digit, prefer taking one digit if the
    // remaining fields still parse as two digits ("5-3-2026" = D-M-YYYY).
    const sepAfterOne = rest.length > 1 && /^\d$/.test(rest.slice(0, 1)) && sepAt(text, p + 1) > p + 1;
    if (sepAfterOne) widths = [1, 2];
    for (const w of widths) {
      const rawN = rest.slice(0, w);
      if (rawN.length !== w || !/^\d+$/.test(rawN)) continue;
      // A 1-digit field is fine when a separator or the end of the input
      // follows ("5-3-2026"); when a digit follows directly it would swallow
      // the next field, so skip it and try the 2-digit width.
      if (w === 1 && k + 1 < tokens.length && p + 1 < text.length && sepAt(text, p + 1) === p + 1) continue;
      const val = key === "y" ? String(expandYear(rawN)) : rawN;
      const out = rec(k + 1, p + w, { ...acc, [key]: val });
      if (out) return out;
    }
    return null;
  };
  // normalize the single-digit month/day to two digits after matching
  const res = rec(0, 0, {});
  if (!res) return "";
  const y = Number(res.y), mo = Number(res.mo), d = Number(res.d);
  if (!y || !mo || !d || y < 1000 || y > 9999 || mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo)) return "";
  const date = `${res.y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  if (c.format === "datetime") {
    const h = Number(res.h ?? "0"), mi = Number(res.mi ?? "0"), sec = Number(res.s ?? "0");
    if (h > 23 || mi > 59 || sec > 59) return "";
    return `${date}T${String(h).padStart(2, "0")}:${String(mi).padStart(2, "0")}`;
  }
  return date;
}
/** Index (0-based) of a month name for MMM (3-letter abbr) or MMMM (full). */
function monthIndex(tok, word, full, abbr) {
  const low = word.toLowerCase();
  if (tok === "MMMM") {
    const exact = full.findIndex((x) => x === low);
    if (exact >= 0) return exact;
    return low.length >= 3 ? full.findIndex((x) => x.startsWith(low)) : -1;
  }
  const exactAbbr = abbr.findIndex((x) => x === low);
  if (exactAbbr >= 0) return exactAbbr;
  const exactFull = full.findIndex((x) => x === low);
  if (exactFull >= 0) return exactFull;
  return low.length >= 3 ? full.findIndex((x) => x.startsWith(low)) : -1;
}

/** Format a stored value using a normalized date config ({format, display, pattern}). */
export function formatDateValue(value, cfg) {
  const c = cfg && typeof cfg === "object" ? cfg : {};
  return formatDateDisplay(value, c.format || "date", c.display || "friendly", c.pattern || "");
}
/** Value prepared for an HTML date / datetime-local input. */
export function dateValueForInput(value, format = "date") {
  const v = value == null ? "" : String(value).trim();
  if (!v) return "";
  if (format === "range") return /^\d{4}-\d{2}-\d{2}(\/\d{4}-\d{2}-\d{2})?$/.test(v) ? v : "";
  if (format === "datetime") {
    const m = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}))?/.exec(v);
    return m ? `${m[1]}T${m[2] || "00:00"}` : "";
  }
  return /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : "";
}
