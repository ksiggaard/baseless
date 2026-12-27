// Pure model for database view filters and views (ADR-0017).
// A filter is a group { combinator: "and"|"or", children: [rule|group] };
// a rule is { field: <column key>, op, value }. Rows in the renderer are
// label-keyed (as `table` returns them) and filtered on the client; the
// evaluator mirrors core/src/filters.rs so previews match the core.

import { propTypeForColumn } from "./properties-model.js";
import { todayIso } from "./calendar-model.js";

export function emptyGroup() { return { combinator: "and", children: [] }; }
export function emptyRule() { return { field: "", op: "=", value: "" }; }

export const OPS = [
  { id: "=", label: "is", symbol: "=", structured: true },
  { id: "!=", label: "is not", symbol: "!=", structured: true },
  { id: "contains", label: "contains", symbol: "contains" },
  { id: "not_contains", label: "does not contain", symbol: "not contains" },
  { id: "starts_with", label: "starts with", symbol: "starts with" },
  { id: "ends_with", label: "ends with", symbol: "ends with" },
  { id: ">", label: "is greater than", symbol: ">" },
  { id: ">=", label: "is at least", symbol: ">=" },
  { id: "<", label: "is less than", symbol: "<" },
  { id: "<=", label: "is at most", symbol: "<=" },
  { id: "is_empty", label: "is empty", symbol: "is empty" },
  { id: "is_not_empty", label: "is not empty", symbol: "is not empty" },
  { id: "in", label: "is any of", symbol: "is any of" },
  { id: "not_in", label: "is none of", symbol: "is none of" },
];
const OP_BY_ID = Object.fromEntries(OPS.map((o) => [o.id, o]));
export const KNOWN_OPS = new Set(OPS.map((o) => o.id));

const ANY = ["=", "!=", "is_empty", "is_not_empty", "contains", "not_contains", "in", "not_in"];
const OPTIONS = ["=", "!=", "is_empty", "is_not_empty", "in", "not_in"];
const RANGE = ["=", "!=", ">", ">=", "<", "<=", "is_empty", "is_not_empty"];
const BOOL = ["=", "!="];

/** Operator ids available for a column def (by property type). */
export function opsForColumn(def) {
  const t = def ? propTypeForColumn(def) : "text";
  let ids;
  switch (t) {
    case "number": ids = RANGE; break;
    case "date":
    case "created_time":
    case "last_edited_time": ids = ["=", "!=", ">", ">=", "<", "<=", "is_empty", "is_not_empty"]; break;
    case "checkbox": ids = BOOL; break;
    case "select": ids = ["=", "!=", "is_empty", "is_not_empty"]; break;
    case "multi_select":
    case "files":
    case "relation":
    case "rollup": ids = ["contains", "not_contains", "=", "!=", "is_empty", "is_not_empty"]; break;
    default: ids = ["=", "!=", "contains", "not_contains", "starts_with", "ends_with", "is_empty", "is_not_empty"];
  }
  return ids.map((id) => OP_BY_ID[id] || { id, label: id });
}

/** Normalize a filter tree: fill defaults, drop invalid nodes. */
export function normalizeFilter(f) {
  if (!f || typeof f !== "object" || Array.isArray(f)) return emptyGroup();
  if (Array.isArray(f.children)) {
    const children = [];
    for (const c of f.children) {
      if (!c || typeof c !== "object" || Array.isArray(c)) continue;
      if (Array.isArray(c.children)) children.push(normalizeFilter(c));
      else if (typeof c.field === "string" && c.field.trim()) {
        const op = c.op || "=";
        children.push({ field: c.field, op: KNOWN_OPS.has(op) ? op : "=", value: c.value === undefined ? "" : c.value });
      }
    }
    return { combinator: f.combinator === "or" ? "or" : "and", children };
  }
  // legacy flat rule → one-child AND group
  if (typeof f.field === "string" && f.field.trim()) {
    const op = f.op || "=";
    return { combinator: "and", children: [{ field: f.field, op: KNOWN_OPS.has(op) ? op : "=", value: f.value === undefined ? "" : f.value }] };
  }
  return emptyGroup();
}

/** Drop rules whose op is not a known operator (they are inert in the evaluator). */
function dropUnknownOps(f) {
  if (!f || typeof f !== "object") return { combinator: "and", children: [] };
  if (!Array.isArray(f.children)) return f;
  const children = [];
  for (const c of f.children) {
    if (!c || typeof c !== "object") continue;
    if (Array.isArray(c.children)) children.push(dropUnknownOps(c));
    else if (KNOWN_OPS.has(c.op || "=")) children.push(c);
  }
  return { combinator: f.combinator === "or" ? "or" : "and", children };
}

const VIEW_LAYOUTS = ["table", "list", "board", "calendar", "dashboard", "timeline"];

/** Normalize a saved-view layout choice; unknown/missing falls back to table. */
export function normalizeViewLayout(layout) {
  return VIEW_LAYOUTS.includes(layout) ? layout : "table";
}

/** Strip empty placeholder rules and empty nested groups from a filter draft
 *  before saving as a view; returns an empty AND group when nothing remains. */
export function cleanFilterDraft(group) {
  const strip = (g) => {
    if (!g || typeof g !== "object" || !Array.isArray(g.children)) return emptyGroup();
    const children = [];
    for (const c of g.children) {
      if (!c || typeof c !== "object") continue;
      if (Array.isArray(c.children)) {
        const sub = strip(c);
        if (sub.children.length) children.push(sub);
      } else if (typeof c.field === "string" && c.field.trim()) {
        children.push({ field: c.field, op: c.op || "=", value: c.value === undefined ? "" : c.value });
      }
    }
    return { combinator: g.combinator === "or" ? "or" : "and", children };
  };
  const clean = strip(group);
  return filterIsEmpty(clean) ? emptyGroup() : clean;
}

export function filterIsEmpty(f) {
  if (!f || typeof f !== "object") return true;
  if (!Array.isArray(f.children)) return false;
  return countRules(f) === 0;
}

export function countRules(f) {
  if (!f || typeof f !== "object" || !Array.isArray(f.children)) return 0;
  let n = 0;
  for (const c of f.children) {
    if (!c || typeof c !== "object") continue;
    n += Array.isArray(c.children) ? countRules(c) : 1;
  }
  return n;
}

/** Column keys referenced by any rule in a filter tree. */
export function filterFields(f) {
  const out = new Set();
  const walk = (n) => {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n.children)) { for (const c of n.children) walk(c); return; }
    if (typeof n.field === "string" && n.field) out.add(n.field);
  };
  walk(f);
  return out;
}

function defByKey(defs, key) {
  return (defs || []).find((d) => d && d.key === key) || null;
}
function labelOf(defs, key) {
  const d = defByKey(defs, key);
  return d ? (d.label || d.key) : null;
}
function valueText(v) {
  if (v === null || v === undefined) return "";
  if (typeof v === "object" && !Array.isArray(v) && v.today === true) return "today";
  if (typeof v === "boolean") return v ? "true" : "false";
  if (Array.isArray(v)) return v.map(valueText).join(", ");
  return String(v);
}

export function describeRule(rule, defs) {
  if (!rule || !rule.field) return "";
  const label = labelOf(defs, rule.field);
  if (!label) return `Missing column (${rule.field})`;
  const name = label;
  const op = OP_BY_ID[rule.op || "="] || { id: rule.op, label: rule.op, symbol: rule.op };
  if (op.id === "is_empty" || op.id === "is_not_empty") return `${name} ${op.symbol}`;
  if (op.id === "in" || op.id === "not_in") {
    const arr = Array.isArray(rule.value) ? rule.value : String(rule.value ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    const verb = op.id === "in" ? "is" : "is not";
    return `${name} ${verb} ${arr.map(valueText).join(" or ")}`;
  }
  if (op.id === "=") return typeof rule.value === "boolean" ? `${name} is ${rule.value}` : `${name} = ${valueText(rule.value)}`;
  if (op.id === "!=") return typeof rule.value === "boolean" ? `${name} is not ${rule.value}` : `${name} != ${valueText(rule.value)}`;
  return `${name} ${op.symbol} ${valueText(rule.value)}`;
}

export function describeFilter(f, defs) {
  if (filterIsEmpty(f)) return "";
  const parts = [];
  for (const c of f.children || []) {
    if (!c || typeof c !== "object") continue;
    if (Array.isArray(c.children)) {
      const sub = describeFilter(c, defs);
      if (sub) parts.push(c.combinator === "or" ? `(${sub})` : sub);
    } else parts.push(describeRule(c, defs));
  }
  return parts.join(f.combinator === "or" ? " or " : " and ");
}

// ---- evaluator (mirrors core/src/filters.rs) --------------------------------

function isEmpty(v) {
  if (v === null || v === undefined) return true;
  if (typeof v === "string") return v.trim() === "";
  if (Array.isArray(v)) return v.length === 0;
  return false;
}
function asNumber(v) {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string") {
    const t = v.trim();
    if (t === "") return null;
    const n = Number(t);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}
function isNumeric(v) {
  if (typeof v === "number") return true;
  return typeof v === "string" && asNumber(v) !== null;
}
function asBool(v) {
  if (typeof v === "boolean") return v;
  if (typeof v === "string") {
    const t = v.trim().toLowerCase();
    if (t === "true") return true;
    if (t === "false") return false;
  }
  return null;
}
function stringOf(v) { return typeof v === "string" ? v : String(v); }
function textOf(v) {
  if (v === null || v === undefined) return null;
  if (Array.isArray(v)) return v.map(stringOf).join("\u001f").toLowerCase();
  return stringOf(v).toLowerCase();
}
function eqScalar(cur, target) {
  if (cur === null || cur === undefined || target === null || target === undefined) return false;
  if (typeof cur === "boolean" || typeof target === "boolean") {
    const a = asBool(cur), b = asBool(target);
    if (a !== null && b !== null) return a === b;
    return cur === target;
  }
  if (typeof cur === "number" || typeof target === "number" || isNumeric(cur) || isNumeric(target)) {
    const a = asNumber(cur), b = asNumber(target);
    if (a !== null && b !== null) return a === b;
    if (typeof cur === "number" || typeof target === "number") return false;
  }
  return cur === target;
}
function eqValue(cur, target) {
  if (Array.isArray(cur)) return cur.some((x) => eqScalar(x, target));
  return eqScalar(cur, target);
}
function cmpValues(cur, target) {
  if (cur === null || cur === undefined || target === null || target === undefined) return null;
  if (isNumeric(cur) && isNumeric(target)) {
    const a = asNumber(cur), b = asNumber(target);
    if (a !== null && b !== null) return a < b ? -1 : a > b ? 1 : 0;
  }
  const a = stringOf(cur), b = stringOf(target);
  return a < b ? -1 : a > b ? 1 : 0;
}
function cmpAny(cur, target, pred) {
  const list = Array.isArray(cur) ? cur : [cur];
  return list.some((x) => { const c = cmpValues(x, target); return c !== null && pred(c); });
}
function hasString(hay, needle) {
  if (hay === null || hay === undefined) return false;
  const n = String(needle ?? "").toLowerCase();
  const list = Array.isArray(hay) ? hay : [hay];
  return list.some((x) => { const t = textOf(x); return t !== null && t.includes(n); });
}
function resolveRuleTarget(value, opts) {
  if (value && typeof value === "object" && !Array.isArray(value) && value.today === true) {
    return opts && typeof opts.today === "string" && opts.today ? opts.today : todayIso();
  }
  return value;
}
function matchRuleValue(cur, rule, opts = null) {
  const op = rule.op || "=";
  const target = resolveRuleTarget(rule.value === undefined ? null : rule.value, opts);
  switch (op) {
    case "=": return eqValue(cur, target);
    case "!=":
      if (opts && opts.emptyMatchesNotEqual) return !eqValue(cur, target);
      if (Array.isArray(cur)) return cur.length > 0 && !cur.some((x) => eqScalar(x, target));
      return !isEmpty(cur) && !eqValue(cur, target);
    case "contains": return hasString(cur, Array.isArray(target) ? target.map(stringOf).join(",") : stringOf(target ?? ""));
    case "not_contains": return !isEmpty(cur) && !hasString(cur, Array.isArray(target) ? target.map(stringOf).join(",") : stringOf(target ?? ""));
    case "starts_with":
    case "ends_with": {
      if (cur === null || cur === undefined) return false;
      const n = stringOf(target ?? "").toLowerCase();
      const test = (t) => (op === "starts_with" ? t.startsWith(n) : t.endsWith(n));
      const list = Array.isArray(cur) ? cur : [cur];
      return list.some((x) => { const t = textOf(x); return t !== null && test(t); });
    }
    case ">": return cmpAny(cur, target, (c) => c > 0);
    case ">=": return cmpAny(cur, target, (c) => c >= 0);
    case "<": return cmpAny(cur, target, (c) => c < 0);
    case "<=": return cmpAny(cur, target, (c) => c <= 0);
    case "is_empty": return isEmpty(cur);
    case "is_not_empty": return !isEmpty(cur);
    case "in": return Array.isArray(target) && target.some((t) => eqValue(cur, t));
    case "not_in": return !isEmpty(cur) && (!Array.isArray(target) || !target.some((t) => eqValue(cur, t)));
    default: return true;
  }
}

function isInert(node, knownKeys) {
  if (!node || typeof node !== "object") return true;
  if (Array.isArray(node.children)) return false;
  const field = typeof node.field === "string" ? node.field : "";
  const op = node.op || "=";
  return !field.trim() || !knownKeys.has(field) || !KNOWN_OPS.has(op);
}

/**
 * Filter label-keyed rows by a filter tree. Rules name column keys; the
 * column defs map each key to its label (the row property name).
 */
export function applyFilter(rows, filter, defs, opts = null) {
  const list = Array.isArray(rows) ? rows : [];
  const defsList = Array.isArray(defs) ? defs : [];
  const keyToLabel = new Map();
  for (const d of defsList) if (d && d.key) keyToLabel.set(d.key, d.label || d.key);
  const knownKeys = new Set(keyToLabel.keys());
  // Compile the filter tree once per call (not once per row): drop inert rules
  // and resolve each rule's row-facing column label up front.
  const compile = (node) => {
    if (!node || typeof node !== "object") return null;
    const rawChildren = node.children;
    if (Array.isArray(rawChildren)) {
      const children = [];
      for (const c of rawChildren) {
        const compiled = compile(c);
        if (compiled) children.push(compiled);
      }
      return { combinator: node.combinator === "or" ? "or" : "and", children };
    }
    if (isInert(node, knownKeys)) return null;
    return { rule: node, field: node.field, label: keyToLabel.get(node.field) || node.field };
  };
  const compiled = compile(filter);
  if (!compiled) return list.slice();
  const matchNode = (row, node) => {
    if (node.rule) {
      const has = Object.prototype.hasOwnProperty.call(row, node.label) || Object.prototype.hasOwnProperty.call(row, node.field);
      const cur = has ? (row[node.label] !== undefined ? row[node.label] : row[node.field]) : null;
      return matchRuleValue(cur, node.rule, opts);
    }
    if (!node.children.length) return true;
    if (node.combinator === "or") return node.children.some((c) => matchNode(row, c));
    return node.children.every((c) => matchNode(row, c));
  };
  return list.filter((row) => matchNode(row, compiled));
}

/** Project rows to a view's visible columns (keys) while keeping row metadata. */
export function applyViewColumns(rows, columns, defs) {
  if (!Array.isArray(columns) || columns.length === 0) return rows;
  const labels = new Set();
  for (const k of columns) {
    const d = (defs || []).find((x) => x && x.key === k);
    if (d) labels.add(d.label || d.key);
    else labels.add(k);
  }
  const META = ["id", "page", "page_icon", "page_icon_image", "page_icon_color"];
  return (rows || []).map((row) => {
    const o = {};
    for (const m of META) if (m in row) o[m] = row[m];
    for (const [k, v] of Object.entries(row)) if (labels.has(k)) o[k] = v;
    return o;
  });
}

/** The filter tree that applies right now: temp filter > dirty draft > active view. */
export function effectiveFilter(state, views) {
  if (!state) return emptyGroup();
  if (state.tempFilter) return state.tempFilter;
  if (state.dirty && state.draft) return state.draft;
  if (state.activeViewId) {
    const v = (views || []).find((x) => x && x.id === state.activeViewId);
    if (v) return normalizeFilter(v.filter);
  }
  return emptyGroup();
}

// ---- grouping and multi-column sort (mirror of core/src/filters.rs §6) ------

export const DATE_BUCKETS = [
  { id: "hour", label: "Hour" },
  { id: "day", label: "Day" },
  { id: "month", label: "Month" },
  { id: "year", label: "Year" },
  { id: "decade", label: "Decade" },
  { id: "century", label: "Century" },
];

/** Normalize a group_by config: `{field, date?, number?: {mode, interval?}}` or null. */
export function normalizeGroupBy(g) {
  if (!g || typeof g !== "object" || Array.isArray(g)) return null;
  const field = typeof g.field === "string" ? g.field.trim() : "";
  if (!field) return null;
  const date = DATE_BUCKETS.some((b) => b.id === g.date) ? g.date : null;
  let number = null;
  if (g.number && typeof g.number === "object") {
    if (g.number.mode === "range") {
      const interval = Number(g.number.interval);
      if (Number.isFinite(interval) && interval > 0) number = { mode: "range", interval };
    } else number = { mode: "distinct" };
  }
  return { field, date, number };
}

export function describeGroupBy(g, defs) {
  const n = normalizeGroupBy(g);
  if (!n) return "";
  const name = labelOf(defs, n.field) || n.field;
  if (n.date) {
    const b = DATE_BUCKETS.find((x) => x.id === n.date);
    return `${name} by ${(b ? b.label : n.date).toLowerCase()}`;
  }
  if (n.number && n.number.mode === "range") return `${name} (every ${n.number.interval})`;
  return name;
}

function isDateShaped(s) {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}/.test(s);
}
function parseDateParts(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(String(s).trim());
  if (!m) return null;
  const year = Number(m[1]), month = Number(m[2]), day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const hour = m[4] !== undefined ? Math.min(23, Number(m[4])) : 0;
  return { year, month, day, hour };
}
function dateBucket(parts, bucket) {
  const y = String(parts.year).padStart(4, "0");
  const mo = String(parts.month).padStart(2, "0");
  const d = String(parts.day).padStart(2, "0");
  const h = String(parts.hour).padStart(2, "0");
  switch (bucket) {
    case "hour": return `${y}-${mo}-${d} ${h}:00`;
    case "month": return `${y}-${mo}`;
    case "year": return y;
    case "decade": return `${Math.floor(parts.year / 10) * 10}s`;
    case "century": return `${Math.floor(parts.year / 100) * 100}s`;
    default: return `${y}-${mo}-${d}`;
  }
}
function numLabel(n) {
  return Math.abs(n - Math.round(n)) < 1e-9 ? String(Math.round(n)) : String(n);
}

/**
 * Group label-keyed rows into `[{key, label, rows}]` by a group_by config.
 * `rows` are label-keyed (as `table` returns them); defs map key → label.
 * Optional `sorts` (view sort array) is applied within each group.
 */
export function groupRows(rows, groupBy, defs, sorts = null) {
  const g = normalizeGroupBy(groupBy);
  const list = Array.isArray(rows) ? rows.slice() : [];
  if (!g) return [];
  if (Array.isArray(sorts) && sorts.length) list.splice(0, list.length, ...sortRows(list, sorts, defs));
  const fieldLabel = labelOf(defs, g.field) || g.field;
  const buckets = new Map();
  const order = [];
  const push = (key, label, isUnknown, row) => {
    const mapKey = isUnknown ? "\u0000null" : `v:${String(key)}`;
    if (!buckets.has(mapKey)) {
      buckets.set(mapKey, { key: isUnknown ? null : key, label, isUnknown, rows: [] });
      order.push(mapKey);
    }
    buckets.get(mapKey).rows.push(row);
  };
  for (const row of list) {
    const raw = Object.prototype.hasOwnProperty.call(row, fieldLabel) ? row[fieldLabel] : (Object.prototype.hasOwnProperty.call(row, g.field) ? row[g.field] : null);
    if (Array.isArray(raw)) {
      // set/relation: one group per distinct member value (row appears in each)
      const members = raw.filter((m) => !isEmpty(m));
      if (members.length === 0) { push(null, "No value", true, row); continue; }
      const seen = new Set();
      for (const m of members) {
        const s = stringOf(m);
        if (seen.has(s.toLowerCase())) continue;
        seen.add(s.toLowerCase());
        push(s.toLowerCase(), s, false, row);
      }
      continue;
    }
    if (isEmpty(raw)) { push(null, "No value", true, row); continue; }
    if (g.date || isDateShaped(raw)) {
      const parts = parseDateParts(raw);
      if (parts) {
        const label = dateBucket(parts, g.date || "day");
        push(label, label, false, row);
        continue;
      }
      if (g.date) { push(null, "No value", true, row); continue; }
    }
    if (g.number && g.number.mode === "range") {
      const n = asNumber(raw);
      if (n !== null) {
        const interval = g.number.interval;
        const a = Math.floor(n / interval) * interval;
        const b = a + interval;
        push(a, `${numLabel(a)}–${numLabel(b)}`, false, row);
        continue;
      }
      push(null, "No value", true, row);
      continue;
    }
    const n = asNumber(raw);
    if (n !== null && isNumeric(raw)) push(n, numLabel(n), false, row);
    else { const s = stringOf(raw); push(s.toLowerCase(), s, false, row); }
  }
  const out = order.map((k) => buckets.get(k));
  out.sort((x, y) => {
    if (x.isUnknown !== y.isUnknown) return x.isUnknown ? 1 : -1;
    if (x.isUnknown) return 0;
    if (typeof x.key === "number" && typeof y.key === "number") return x.key - y.key;
    const a = String(x.key), b = String(y.key);
    return a < b ? -1 : a > b ? 1 : 0;
  });
  return out.map((x) => ({ key: x.key, label: x.label, rows: x.rows }));
}

/** Sort label-keyed rows by a multi-column view sort array (empties last, stable). */
export function sortRows(rows, sort, defs) {
  const list = Array.isArray(rows) ? rows.slice() : [];
  if (!Array.isArray(sort) || sort.length === 0) return list === rows ? rows : rows;
  const specs = sort
    .filter((s) => s && typeof s.field === "string" && s.field)
    .map((s) => ({ label: labelOf(defs, s.field) || s.field, key: s.field, desc: s.direction === "desc" }));
  if (specs.length === 0) return rows;
  return list
    .map((row, i) => ({ row, i }))
    .sort((a, b) => {
      for (const s of specs) {
        const av = a.row[s.label] !== undefined ? a.row[s.label] : a.row[s.key];
        const bv = b.row[s.label] !== undefined ? b.row[s.label] : b.row[s.key];
        const ae = isEmpty(av), be = isEmpty(bv);
        if (ae && be) continue;
        if (ae) return 1;
        if (be) return -1;
        let c;
        if (isNumeric(av) && isNumeric(bv)) {
          const x = asNumber(av), y = asNumber(bv);
          c = x < y ? -1 : x > y ? 1 : 0;
        } else {
          const x = stringOf(av).toLowerCase(), y = stringOf(bv).toLowerCase();
          c = x < y ? -1 : x > y ? 1 : 0;
        }
        if (c !== 0) return s.desc ? -c : c;
      }
      return a.i - b.i;
    })
    .map((x) => x.row);
}

// ---- group display: hidden groups, hide ungrouped, custom order (§7) --------

/** String key of a group: "" for the no-value group, label/key otherwise. */
export function groupKeyString(g) {
  if (!g || typeof g !== "object") return "";
  const k = g.key;
  if (k === null || k === undefined) return "";
  if (typeof k === "number") return numLabel(k);
  return String(k);
}

/** Normalize a view's group display settings: `{hidden: Set, hideUngrouped, order}`. */
export function normalizeGroupDisplay(view) {
  const v = view && typeof view === "object" ? view : {};
  const hidden = new Set(Array.isArray(v.hidden_groups) ? v.hidden_groups.filter((x) => typeof x === "string") : []);
  const order = Array.isArray(v.group_order) ? v.group_order.filter((x) => typeof x === "string") : [];
  return { hidden, hideUngrouped: v.hide_ungrouped === true, order };
}

/**
 * Apply display settings (hidden / hide ungrouped / order) to a full group
 * list. Returns `{groups: visible ordered groups, hiddenCount}`.
 */
export function applyGroupDisplay(groups, display) {
  const list = Array.isArray(groups) ? groups.slice() : [];
  const hidden = display && display.hidden ? display.hidden : new Set();
  const hideUngrouped = !!(display && display.hideUngrouped);
  const order = display && Array.isArray(display.order) ? display.order : [];
  const visible = [];
  let hiddenCount = 0;
  for (const g of list) {
    const ks = groupKeyString(g);
    const isNoValue = g && g.key === null;
    if (hidden.has(ks) || (hideUngrouped && isNoValue)) hiddenCount++;
    else visible.push(g);
  }
  const rank = (g) => {
    const i = order.indexOf(groupKeyString(g));
    return i === -1 ? Number.MAX_SAFE_INTEGER : i;
  };
  return { groups: visible.slice().sort((a, b) => rank(a) - rank(b)), hiddenCount, total: list.length };
}

/** Reorder a key list by dragging `fromKey` before/after `toKey`; unlisted keys append. */
export function reorderGroups(order, fromKey, toKey, position = "before") {
  const base = Array.isArray(order) ? order.filter((k) => typeof k === "string") : [];
  const rest = base.filter((k) => k !== fromKey && k !== toKey);
  const hasFrom = base.includes(fromKey) || fromKey;
  if (!toKey || fromKey === toKey) return base.includes(fromKey) ? base : [...base, fromKey].filter(Boolean);
  if (!base.includes(toKey)) {
    // moving a key that isn't in the saved order yet: append order = existing minus from + target
    const i = base.indexOf(toKey);
    void i;
  }
  const out = [];
  // Build result: existing order with fromKey removed; insert around toKey.
  const stripped = base.filter((k) => k !== fromKey);
  const idx = stripped.indexOf(toKey);
  if (idx === -1) {
    out.push(...stripped, ...(hasFrom && !base.includes(fromKey) ? [fromKey] : []));
    if (position === "after") out.push(toKey); else out.unshift(toKey);
    return out.filter((k, i, a) => a.indexOf(k) === i);
  }
  stripped.splice(position === "after" ? idx + 1 : idx, 0, fromKey);
  return stripped;
}

// ---- View column order + visibility divider (ADR-0017 §9) -----------------
// A view's column layout is the ordered list of every column key with a
// divider: keys above the divider are visible (in that order), keys below it
// are hidden (and keep their order). Persisted as `visible_columns` (the
// visible keys, in order — also the view's column projection) plus
// `hidden_columns` (the hidden keys, in order). The title column (key
// `title` / `name`) is locked: it can be reordered within the visible part
// but never moved below the divider.

export function isTitleColumnDef(def) {
  if (!def) return false;
  const key = String(def.key || "");
  return key === "title" || key === "name";
}

function layoutTitleKeys(defs) {
  return (defs || []).filter(isTitleColumnDef).map((d) => d.key);
}

/** Column layout of a view (`{ keys, visibleCount }`). The title columns are
 *  always kept in the visible part. */
export function columnLayout(defs, view) {
  const all = (defs || []).map((d) => d && d.key).filter(Boolean);
  const titles = layoutTitleKeys(defs);
  const vcRaw = view && Array.isArray(view.visible_columns) ? view.visible_columns.filter((k) => all.includes(k)) : null;
  const vc = vcRaw && vcRaw.length ? [...new Set(vcRaw)] : null;
  const hc = view && Array.isArray(view.hidden_columns) ? view.hidden_columns.filter((k) => all.includes(k)) : [];
  let visible, hidden;
  if (!vc) {
    visible = all.slice();
    for (const k of hc) if (!titles.includes(k)) visible = visible.filter((x) => x !== k);
    hidden = all.filter((k) => !visible.includes(k));
  } else {
    visible = vc.slice();
    hidden = [];
    for (const k of hc) if (!visible.includes(k) && !hidden.includes(k)) hidden.push(k);
    for (const k of all) if (!visible.includes(k) && !hidden.includes(k)) hidden.push(k);
  }
  // Title columns are locked visible: any that ended up hidden move to the
  // end of the visible part.
  for (const t of titles) {
    if (hidden.includes(t)) { hidden = hidden.filter((k) => k !== t); visible.push(t); }
    else if (!visible.includes(t)) visible.push(t);
  }
  return { keys: [...visible, ...hidden], visibleCount: visible.length };
}

/** Visible column keys in display order. */
export function layoutDisplayKeys(layout) {
  return layout ? layout.keys.slice(0, layout.visibleCount) : [];
}

/** Hidden column keys in their list order. */
export function layoutHiddenKeys(layout) {
  return layout ? layout.keys.slice(layout.visibleCount) : [];
}

/** Clamp the divider so every title column stays visible. */
export function clampLayoutDivider(layout, defs) {
  const titles = layoutTitleKeys(defs).filter((t) => layout.keys.includes(t));
  if (!titles.length) {
    return { keys: layout.keys.slice(), visibleCount: Math.max(0, Math.min(layout.keys.length, layout.visibleCount)) };
  }
  const visibleCount = Math.max(1, Math.min(layout.keys.length, layout.visibleCount));
  const vis = layout.keys.slice(0, visibleCount);
  const hid = layout.keys.slice(visibleCount);
  for (const t of titles) {
    if (hid.includes(t)) { hid.splice(hid.indexOf(t), 1); vis.push(t); }
  }
  return { keys: [...vis, ...hid], visibleCount: vis.length };
}

/** Move a column to `toIndex` (final index in the full order, 0..n-1) by
 *  dragging. Within the same side of the divider it is a pure reorder; moving
 *  a visible column below the divider hides it, moving a hidden column above
 *  it shows it. A title column cannot cross below the divider (clamped to
 *  the visible part). */
export function moveColumnInLayout(layout, defs, key, toIndex) {
  const { keys, visibleCount: vc } = layout;
  const from = keys.indexOf(key);
  if (from < 0) return layout;
  const n = keys.length;
  const titles = layoutTitleKeys(defs);
  const isTitle = titles.includes(key);
  const wasVisible = from < vc;
  let target = Math.max(0, Math.min(n - 1, toIndex));
  let newVc;
  if (isTitle) {
    // Stay visible: clamp the target to the visible part.
    target = Math.min(target, Math.max(0, vc - 1));
    newVc = vc;
  } else if (wasVisible) {
    newVc = target >= vc ? vc - 1 : vc;
  } else {
    newVc = target < vc ? vc + 1 : vc;
  }
  const next = keys.slice();
  next.splice(from, 1);
  next.splice(target, 0, key);
  return clampLayoutDivider({ keys: next, visibleCount: newVc }, defs);
}

function isTitleKey(defs, key) {
  return layoutTitleKeys(defs).includes(key);
}

/** Move the divider to `visibleCount` (clamped: title columns stay visible). */
export function setLayoutDivider(layout, defs, visibleCount) {
  return clampLayoutDivider({ keys: layout.keys.slice(), visibleCount }, defs);
}

/** Keys hidden by the active view, in list order. */
export function hiddenColumnKeys(defs, activeView) {
  return layoutHiddenKeys(columnLayout(defs, activeView));
}

/** Visible column keys for the active view in display order. */
export function visibleColumnKeys(defs, activeView) {
  return layoutDisplayKeys(columnLayout(defs, activeView));
}

/** Persist form of a layout: `{ visible_columns, hidden_columns }`. Returns
 *  both null when the layout is the default (model order, all visible). */
export function layoutToView(layout, defs) {
  const all = (defs || []).map((d) => d && d.key).filter(Boolean);
  const isDefault = layout.visibleCount === all.length && layout.keys.every((k, i) => k === all[i]);
  if (isDefault) return { visible_columns: null, hidden_columns: null };
  return {
    visible_columns: layout.keys.slice(0, layout.visibleCount),
    hidden_columns: layout.keys.slice(layout.visibleCount),
  };
}

/** Toggle one column hidden/visible, keeping list order. Returns
 *  `{ visible_columns, hidden_columns }` (both null when all visible in
 *  default order). `current` = the view's visible list (or null); `hidden` =
 *  the view's hidden list (or null). */
export function toggleVisibleColumn(defs, current, hidden, key, hide) {
  const layout = columnLayout(defs, { visible_columns: current, hidden_columns: hidden });
  if (isTitleKey(defs, key) && hide) return layoutToView(layout, defs);
  if (!key) return { visible_columns: null, hidden_columns: null };
  const idx = layout.keys.indexOf(key);
  if (idx < 0) return layoutToView(layout, defs);
  const vc = layout.visibleCount;
  const keys = layout.keys.slice();
  let next;
  if (hide) {
    if (idx >= vc) return layoutToView(layout, defs);
    keys.splice(idx, 1);
    // Hide: put it at the top of the hidden part (just below the divider).
    keys.splice(vc - 1, 0, key);
    next = { keys, visibleCount: vc - 1 };
  } else {
    if (idx < vc) return layoutToView(layout, defs);
    keys.splice(idx, 1);
    // Show: put it at the end of the visible part (just above the divider).
    keys.splice(vc, 0, key);
    next = { keys, visibleCount: vc + 1 };
  }
  return layoutToView(clampLayoutDivider(next, defs), defs);
}
