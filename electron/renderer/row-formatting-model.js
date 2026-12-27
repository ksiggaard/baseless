// Pure helpers for database row conditional formatting (Table and List).
import { normalizeFilter, filterIsEmpty, applyFilter, KNOWN_OPS } from "./filter-model.js";
import { todayIso } from "./calendar-model.js";

export const ROW_FORMAT_COLORS = ["red", "orange", "yellow", "green", "blue", "purple", "pink", "cyan", "gray", "brown"];

function clone(v) {
  if (v === undefined) return undefined;
  try { return structuredClone(v); } catch { return JSON.parse(JSON.stringify(v)); }
}

function randHex(bytes = 4) {
  let out = "";
  try {
    if (globalThis.crypto?.getRandomValues) {
      const arr = new Uint8Array(bytes);
      globalThis.crypto.getRandomValues(arr);
      for (const b of arr) out += b.toString(16).padStart(2, "0");
      if (out) return out;
    }
  } catch { /* fall through */ }
  for (let i = 0; i < bytes; i++) out += Math.floor(Math.random() * 256).toString(16).padStart(2, "0");
  return out;
}

export function generateRowFormatId(existingIds = new Set()) {
  const taken = existingIds instanceof Set ? existingIds : new Set(Array.isArray(existingIds) ? existingIds : []);
  for (let i = 0; i < 32; i++) {
    const id = `RF-${randHex(4)}`;
    if (!taken.has(id)) return id;
  }
  return `RF-${randHex(4)}`;
}

export function normalizeRowFormattingConfig(raw) {
  const r = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const out = clone(r) || {};
  out.v = 1;
  const ids = new Set();
  const source = Array.isArray(r.rules) ? r.rules.slice(0, 100) : [];
  const rules = [];
  for (const rawRule of source) {
    if (!rawRule || typeof rawRule !== "object" || Array.isArray(rawRule)) continue;
    const base = clone(rawRule) || {};
    let id = typeof rawRule.id === "string" ? rawRule.id.trim() : "";
    if (!id || ids.has(id)) id = generateRowFormatId(ids);
    ids.add(id);
    const color = ROW_FORMAT_COLORS.includes(rawRule.color) ? rawRule.color : "red";
    const enabled = rawRule.enabled !== false;
    const filter = normalizeFilter(rawRule.filter);
    rules.push({ ...base, id, color, enabled, filter });
  }
  out.rules = rules;
  return out;
}

export function defaultRowFormattingConfig(patch = {}) {
  return normalizeRowFormattingConfig({
    v: 1, rules: [],
    ...(patch && typeof patch === "object" && !Array.isArray(patch) ? patch : {}),
  });
}

export function createRowFormatRule(patch = {}) {
  const p = patch && typeof patch === "object" && !Array.isArray(patch) ? patch : {};
  const id = typeof p.id === "string" && p.id.trim() ? p.id.trim() : generateRowFormatId();
  const color = ROW_FORMAT_COLORS.includes(p.color) ? p.color : "red";
  const filter = p.filter && typeof p.filter === "object" && !Array.isArray(p.filter)
    ? clone(p.filter)
    : { combinator: "and", children: [{ field: "", op: "=", value: "" }] };
  return { ...clone(p), id, color, enabled: p.enabled !== false, filter };
}

function evalOpts(opts) {
  return {
    today: opts && typeof opts.today === "string" && opts.today ? opts.today : todayIso(),
    emptyMatchesNotEqual: true,
  };
}

/** True when a filter tree has at least one rule over a known column key.
 *  Missing-column and blank-field rules stay visibly editable but inert so
 *  an incomplete rule never paints every row. */
export function rowFormattingFilterHasConditions(filterInput, defs) {
  const filter = normalizeFilter(filterInput);
  if (filterIsEmpty(filter)) return false;
  const known = new Set((Array.isArray(defs) ? defs : []).filter((d) => d && d.key).map((d) => d.key));
  const walk = (node) => {
    if (!node || typeof node !== "object") return false;
    if (Array.isArray(node.children)) return node.children.some(walk);
    return typeof node.field === "string" && known.has(node.field) && KNOWN_OPS.has(node.op || "=");
  };
  return walk(filter);
}

export function rowFormattingRuleMatches(row, rule, defs, opts = {}) {
  if (!row || !rule || rule.enabled === false) return false;
  const filter = normalizeFilter(rule.filter);
  if (!rowFormattingFilterHasConditions(filter, defs)) return false;
  return applyFilter([row], filter, defs, evalOpts(opts)).length > 0;
}

/** Compute the first matching rule colour per row id (first rule wins). */
export function rowFormattingColorMap(rows, configInput, defs, opts = {}) {
  const config = normalizeRowFormattingConfig(configInput);
  const active = config.rules.filter((r) => r.enabled !== false && rowFormattingFilterHasConditions(r.filter, defs));
  const map = new Map();
  if (!active.length) return map;
  const o = evalOpts(opts);
  let remaining = (Array.isArray(rows) ? rows : []).filter((r) => r && typeof r === "object");
  for (const rule of active) {
    if (!remaining.length) break;
    const matched = new Set(applyFilter(remaining, rule.filter, defs, o).map((r) => r.id));
    if (!matched.size) continue;
    for (const row of remaining) if (matched.has(row.id)) map.set(row.id, rule.color);
    remaining = remaining.filter((r) => !matched.has(r.id));
  }
  return map;
}

export function rowFormattingColorFor(row, configInput, defs, opts = {}) {
  const id = row && row.id;
  return rowFormattingColorMap([row], configInput, defs, opts).get(id) || null;
}

export function rowFormattingBackground(color) {
  const c = ROW_FORMAT_COLORS.includes(color) ? color : "red";
  return `color-mix(in srgb, var(--hl-${c}) 18%, transparent)`;
}
