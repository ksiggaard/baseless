// Pure model for database-wide row-page property organization (ADR-0074):
// custom sections, optional tabs, per-property size/display/style options,
// section columns/collapse, and layout copy/merge helpers.
// Shape: { v:1, tabs:[{id,name}], sections:[{id,name,tab,columns,collapsed,properties:[{key,size,mode,style?}]}] }
// A missing/empty layout normalizes to one default "Properties" section that
// renders identically to the legacy flat property list.

export const PAGE_PROPERTY_SIZES = [
  { id: "normal", label: "Normal" },
  { id: "large", label: "Large" },
  { id: "full", label: "Full width" },
];

export const PAGE_PROPERTY_MODES = [
  { id: "default", label: "Default" },
  { id: "compact", label: "Compact" },
  { id: "card", label: "Card" },
  { id: "stat", label: "Stat tile" },
  { id: "callout", label: "Callout" },
  { id: "meter", label: "Meter" },
  { id: "records", label: "Linked records" },
];

export const PAGE_STYLE_COLORS = ["red", "orange", "yellow", "green", "blue", "purple", "pink", "cyan", "gray", "brown"];
export const PAGE_STYLE_OPS = [
  { id: ">", label: "greater than" },
  { id: ">=", label: "at least" },
  { id: "<", label: "less than" },
  { id: "<=", label: "at most" },
  { id: "=", label: "equal to" },
  { id: "!=", label: "not equal to" },
  { id: "contains", label: "contains" },
];

const SIZES = new Set(PAGE_PROPERTY_SIZES.map((s) => s.id));
const MODES = new Set(PAGE_PROPERTY_MODES.map((m) => m.id));
const STYLE_COLORS = new Set(PAGE_STYLE_COLORS);
const STYLE_OPS = new Set(PAGE_STYLE_OPS.map((o) => o.id));
const NUMERIC_OPS = new Set([">", ">=", "<", "<="]);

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

export function generatePageLayoutId(prefix, taken = new Set()) {
  const ids = taken instanceof Set ? taken : new Set(Array.isArray(taken) ? taken : []);
  for (let i = 0; i < 40; i++) {
    const id = `${prefix}-${randHex(4)}`;
    if (!ids.has(id)) return id;
  }
  return `${prefix}-${randHex(4)}`;
}

/** Normalize a property's style block: `{ rules: [{ op, value, color, ... }] }`.
 *  Unknown keys on the style/rules are preserved for forward compatibility. */
export function normalizePagePropertyStyle(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const out = clone(raw) || {};
  const rules = [];
  for (const rr of (Array.isArray(raw.rules) ? raw.rules.slice(0, 50) : [])) {
    if (!rr || typeof rr !== "object" || Array.isArray(rr)) continue;
    const op = typeof rr.op === "string" ? rr.op.trim() : "";
    if (!STYLE_OPS.has(op)) continue;
    const color = typeof rr.color === "string" ? rr.color.trim().toLowerCase() : "";
    if (!STYLE_COLORS.has(color)) continue;
    let value;
    if (NUMERIC_OPS.has(op)) {
      if (rr.value === "" || rr.value === null || rr.value === undefined) continue;
      const n = Number(rr.value);
      if (!Number.isFinite(n)) continue;
      value = n;
    } else if (op === "contains") {
      if (typeof rr.value !== "string" || !rr.value.trim()) continue;
      value = rr.value.trim();
    } else {
      if (typeof rr.value === "number" && Number.isFinite(rr.value)) value = rr.value;
      else if (typeof rr.value === "string" && rr.value.trim()) value = rr.value.trim();
      else if (typeof rr.value === "boolean") value = rr.value ? "true" : "false";
      else continue;
    }
    const rule = clone(rr);
    rule.op = op;
    rule.value = value;
    rule.color = color;
    if (rule.id !== undefined) {
      if (typeof rule.id === "string" && rule.id.trim()) rule.id = rule.id.trim();
      else delete rule.id;
    }
    rules.push(rule);
  }
  out.rules = rules;
  return out;
}

function normalizePropOption(raw, seenKeys, allowedKeys) {
  const obj = typeof raw === "string" ? { key: raw } : (raw && typeof raw === "object" && !Array.isArray(raw) ? clone(raw) : null);
  if (!obj) return null;
  const key = typeof obj.key === "string" ? obj.key.trim() : "";
  if (!key || seenKeys.has(key)) return null;
  if (allowedKeys && !allowedKeys.has(key)) return null;
  seenKeys.add(key);
  obj.key = key;
  obj.size = SIZES.has(obj.size) ? obj.size : "normal";
  obj.mode = MODES.has(obj.mode) ? obj.mode : "default";
  if (obj.pinned === true) obj.pinned = true;
  else delete obj.pinned;
  if (obj.style !== undefined) {
    const style = normalizePagePropertyStyle(obj.style);
    if (style) obj.style = style;
    else delete obj.style;
  }
  return obj;
}

/** Normalize a layout config against the current column keys. Missing config
 *  becomes the default single "Properties" section in column order. */
export function normalizePageLayout(raw, keys = null) {
  const r = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const out = clone(r) || {};
  out.v = 1;
  const allowedKeys = Array.isArray(keys) ? new Set(keys.filter((k) => typeof k === "string" && k)) : null;

  const tabIds = new Set();
  const tabs = [];
  for (const [i, rt] of (Array.isArray(r.tabs) ? r.tabs.slice(0, 20) : []).entries()) {
    if (!rt || typeof rt !== "object" || Array.isArray(rt)) continue;
    const tab = clone(rt);
    let id = typeof rt.id === "string" && rt.id.trim() ? rt.id.trim() : "";
    if (!id || tabIds.has(id)) id = generatePageLayoutId("PT", tabIds);
    tabIds.add(id);
    tab.id = id;
    tab.name = typeof rt.name === "string" && rt.name.trim() ? rt.name.trim() : `Tab ${i + 1}`;
    tabs.push(tab);
  }
  out.tabs = tabs;

  const sectionIds = new Set();
  const seenProps = new Set();
  const sections = [];
  for (const [i, rs] of (Array.isArray(r.sections) ? r.sections.slice(0, 100) : []).entries()) {
    if (!rs || typeof rs !== "object" || Array.isArray(rs)) continue;
    const sec = clone(rs);
    let id = typeof rs.id === "string" && rs.id.trim() ? rs.id.trim() : "";
    if (!id || sectionIds.has(id)) id = generatePageLayoutId("PS", sectionIds);
    sectionIds.add(id);
    sec.id = id;
    sec.name = typeof rs.name === "string" && rs.name.trim() ? rs.name.trim() : `Section ${i + 1}`;
    sec.tab = typeof rs.tab === "string" && tabIds.has(rs.tab) ? rs.tab : null;
    sec.columns = rs.columns === 2 ? 2 : 1;
    sec.collapsed = rs.collapsed === true;
    const props = [];
    for (const rp of Array.isArray(rs.properties) ? rs.properties : []) {
      const p = normalizePropOption(rp, seenProps, allowedKeys);
      if (p) props.push(p);
    }
    sec.properties = props;
    sections.push(sec);
  }
  if (!sections.length) {
    sections.push({
      id: "PS-default", name: "Properties", tab: null, columns: 1, collapsed: false,
      properties: (keys || []).map((key) => ({ key, size: "normal", mode: "default" })),
    });
    for (const p of sections[0].properties) seenProps.add(p.key);
  }
  if (allowedKeys) {
    const missing = [...allowedKeys].filter((k) => !seenProps.has(k));
    if (missing.length) {
      for (const key of missing) {
        sections[0].properties.push({ key, size: "normal", mode: "default" });
        seenProps.add(key);
      }
    }
  }
  out.sections = sections;
  return out;
}

export function addPageLayoutTab(layout, name = "") {
  const next = normalizePageLayout(layout, null);
  const ids = new Set(next.tabs.map((t) => t.id));
  const id = generatePageLayoutId("PT", ids);
  const tab = { id, name: String(name || "").trim() || `Tab ${next.tabs.length + 1}` };
  next.tabs.push(tab);
  return next;
}

export function updatePageLayoutTab(layout, tabId, patch = {}) {
  const next = normalizePageLayout(layout, null);
  const tab = next.tabs.find((t) => t.id === tabId);
  if (!tab) return next;
  if (typeof patch.name === "string" && patch.name.trim()) tab.name = patch.name.trim();
  for (const [k, v] of Object.entries(patch)) if (k !== "id" && k !== "name") tab[k] = clone(v);
  return next;
}

export function removePageLayoutTab(layout, tabId) {
  const next = normalizePageLayout(layout, null);
  next.tabs = next.tabs.filter((t) => t.id !== tabId);
  for (const sec of next.sections) if (sec.tab === tabId) sec.tab = null;
  return next;
}

/** Move a tab to an absolute index (clamped). */
export function movePageLayoutTab(layout, tabId, index) {
  const next = normalizePageLayout(layout, null);
  const from = next.tabs.findIndex((t) => t.id === tabId);
  if (from < 0) return next;
  const at = Number.isFinite(index) ? Math.max(0, Math.min(next.tabs.length - 1, Math.trunc(index))) : next.tabs.length - 1;
  if (at === from) return next;
  const [tab] = next.tabs.splice(from, 1);
  next.tabs.splice(at, 0, tab);
  return next;
}

export function reorderPageLayoutTab(layout, tabId, delta) {
  const next = normalizePageLayout(layout, null);
  const from = next.tabs.findIndex((t) => t.id === tabId);
  if (from < 0) return next;
  const to = Math.max(0, Math.min(next.tabs.length - 1, from + (Number.isFinite(delta) ? Math.trunc(delta) : 0)));
  if (to === from) return next;
  const [tab] = next.tabs.splice(from, 1);
  next.tabs.splice(to, 0, tab);
  return next;
}

export function addPageLayoutSection(layout, name = "", tab = null) {
  const next = normalizePageLayout(layout, null);
  const ids = new Set(next.sections.map((s) => s.id));
  const id = generatePageLayoutId("PS", ids);
  const tabId = typeof tab === "string" && next.tabs.some((t) => t.id === tab) ? tab : null;
  next.sections.push({ id, name: String(name || "").trim() || `Section ${next.sections.length + 1}`, tab: tabId, columns: 1, collapsed: false, properties: [] });
  return next;
}

export function updatePageLayoutSection(layout, sectionId, patch = {}) {
  const next = normalizePageLayout(layout, null);
  const sec = next.sections.find((s) => s.id === sectionId);
  if (!sec) return next;
  if (typeof patch.name === "string" && patch.name.trim()) sec.name = patch.name.trim();
  if ("tab" in patch) sec.tab = typeof patch.tab === "string" && next.tabs.some((t) => t.id === patch.tab) ? patch.tab : null;
  if ("columns" in patch) sec.columns = patch.columns === 2 ? 2 : 1;
  if ("collapsed" in patch) sec.collapsed = patch.collapsed === true;
  for (const [k, v] of Object.entries(patch)) if (!["id", "name", "tab", "columns", "collapsed"].includes(k)) sec[k] = clone(v);
  return next;
}

export function removePageLayoutSection(layout, sectionId) {
  const next = normalizePageLayout(layout, null);
  const idx = next.sections.findIndex((s) => s.id === sectionId);
  if (idx < 0) return next;
  const [removed] = next.sections.splice(idx, 1);
  if (!next.sections.length) {
    next.sections.push({ id: "PS-default", name: "Properties", tab: null, columns: 1, collapsed: false, properties: [] });
  }
  if (removed && Array.isArray(removed.properties) && removed.properties.length) {
    const target = next.sections[Math.max(0, idx - 1)] || next.sections[0];
    const existing = new Set(next.sections.flatMap((s) => s.properties.map((p) => p.key)));
    for (const p of removed.properties) if (!existing.has(p.key)) { target.properties.push(p); existing.add(p.key); }
  }
  return next;
}

/** Move a section to an absolute index (clamped). */
export function movePageLayoutSection(layout, sectionId, index) {
  const next = normalizePageLayout(layout, null);
  const from = next.sections.findIndex((s) => s.id === sectionId);
  if (from < 0) return next;
  const at = Number.isFinite(index) ? Math.max(0, Math.min(next.sections.length - 1, Math.trunc(index))) : next.sections.length - 1;
  if (at === from) return next;
  const [sec] = next.sections.splice(from, 1);
  next.sections.splice(at, 0, sec);
  return next;
}

export function reorderPageLayoutSection(layout, sectionId, delta) {
  const next = normalizePageLayout(layout, null);
  const from = next.sections.findIndex((s) => s.id === sectionId);
  if (from < 0) return next;
  const to = Math.max(0, Math.min(next.sections.length - 1, from + (Number.isFinite(delta) ? Math.trunc(delta) : 0)));
  if (to === from) return next;
  const [sec] = next.sections.splice(from, 1);
  next.sections.splice(to, 0, sec);
  return next;
}

export function movePageLayoutProperty(layout, key, targetSectionId, index = null) {
  const next = normalizePageLayout(layout, null);
  let prop = null;
  for (const sec of next.sections) {
    const i = sec.properties.findIndex((p) => p.key === key);
    if (i >= 0) { prop = sec.properties.splice(i, 1)[0]; break; }
  }
  if (!prop) return next;
  const target = next.sections.find((s) => s.id === targetSectionId);
  if (!target) {
    // Put it back in the first section if the target disappeared.
    next.sections[0].properties.push(prop);
    return next;
  }
  const at = index == null || !Number.isFinite(index)
    ? target.properties.length
    : Math.max(0, Math.min(target.properties.length, Math.trunc(index)));
  target.properties.splice(at, 0, prop);
  return next;
}

/** Insert a (possibly new) property key into a chosen section at an index. */
export function insertPageLayoutProperty(layout, key, sectionId, index = null) {
  const next = normalizePageLayout(layout, null);
  const k = String(key ?? "").trim();
  if (!k) return next;
  let prop = null;
  for (const sec of next.sections) {
    const i = sec.properties.findIndex((p) => p.key === k);
    if (i >= 0) { prop = sec.properties.splice(i, 1)[0]; break; }
  }
  if (!prop) prop = { key: k, size: "normal", mode: "default" };
  const target = next.sections.find((s) => s.id === sectionId) || next.sections[0];
  const at = index == null || !Number.isFinite(index)
    ? target.properties.length
    : Math.max(0, Math.min(target.properties.length, Math.trunc(index)));
  target.properties.splice(at, 0, prop);
  return next;
}

export function reorderPageLayoutProperty(layout, key, delta) {
  const next = normalizePageLayout(layout, null);
  for (const sec of next.sections) {
    const i = sec.properties.findIndex((p) => p.key === key);
    if (i < 0) continue;
    const to = Math.max(0, Math.min(sec.properties.length - 1, i + (Number.isFinite(delta) ? Math.trunc(delta) : 0)));
    if (to !== i) {
      const [p] = sec.properties.splice(i, 1);
      sec.properties.splice(to, 0, p);
    }
    return next;
  }
  return next;
}

export function updatePageLayoutProperty(layout, key, patch = {}) {
  const next = normalizePageLayout(layout, null);
  for (const sec of next.sections) {
    const prop = sec.properties.find((p) => p.key === key);
    if (!prop) continue;
    if ("size" in patch) prop.size = SIZES.has(patch.size) ? patch.size : "normal";
    if ("mode" in patch) prop.mode = MODES.has(patch.mode) ? patch.mode : "default";
    if ("pinned" in patch) {
      if (patch.pinned === true) prop.pinned = true;
      else delete prop.pinned;
    }
    if ("style" in patch) {
      if (patch.style == null) delete prop.style;
      else {
        const style = normalizePagePropertyStyle(patch.style);
        if (style) prop.style = style; else delete prop.style;
      }
    }
    for (const [k, v] of Object.entries(patch)) if (!["key", "size", "mode", "style", "pinned"].includes(k)) prop[k] = clone(v);
    return next;
  }
  return next;
}

/** Numeric 0–100 percentage for the meter display mode. Accepts raw numbers,
 *  strings / formula text containing a leading number (percent understood
 *  when a `%` follows or the number config has a `%` suffix), and numeric
 *  number-column configs with a `max` (min defaults to 0). Returns null when
 *  no meaningful number is present. */
export function pagePropertyMeterPercent(value, config = null) {
  let raw = value;
  let explicitPercent = false;
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    if (raw.text != null) raw = raw.text;
    else if (raw.value != null) raw = raw.value;
  }
  let num = null;
  if (typeof raw === "number") {
    num = Number.isFinite(raw) ? raw : null;
  } else if (typeof raw === "string") {
    const m = raw.match(/^\s*(-?\d+(?:[.,]\d+)?)\s*%?/);
    if (m) {
      const txt = m[0];
      explicitPercent = txt.trim().endsWith("%");
      const n = Number(txt.replace("%", "").trim().replace(",", "."));
      if (Number.isFinite(n)) num = n;
    }
  }
  if (num === null) return null;
  const cfg = config && typeof config === "object" ? config : {};
  const numCfg = cfg.number && typeof cfg.number === "object" ? cfg.number : {};
  const max = Number(numCfg.max);
  const min = Number.isFinite(Number(numCfg.min)) ? Number(numCfg.min) : 0;
  let pct;
  if (Number.isFinite(max) && max > min) {
    pct = ((num - min) / (max - min)) * 100;
  } else if (explicitPercent || numCfg.suffix === "%") {
    pct = num;
  } else {
    pct = ((num - min) / (100 - min)) * 100;
  }
  if (!Number.isFinite(pct)) return null;
  return Math.max(0, Math.min(100, Math.round(pct * 10) / 10));
}

function styleNumericValue(value) {
  let raw = value;
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    if (raw.text != null) raw = raw.text;
    else if (raw.value != null) raw = raw.value;
  }
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  if (typeof raw === "string") {
    const m = raw.match(/^\s*(-?\d+(?:[.,]\d+)?)/);
    if (!m) return null;
    const n = Number(m[1].replace(",", "."));
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function styleDisplayText(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") {
    if (Array.isArray(value)) return value.map(styleDisplayText).filter(Boolean).join(", ");
    if (value.text != null) return String(value.text).trim();
    if (value.value != null) return styleDisplayText(value.value);
    return "";
  }
  if (typeof value === "boolean") return value ? "true" : "false";
  return String(value).trim();
}

/** First matching conditional-style rule color for a page property value. */
export function pagePropertyStyleColor(value, style) {
  const s = normalizePagePropertyStyle(style);
  if (!s || !s.rules.length) return null;
  const text = styleDisplayText(value);
  const num = styleNumericValue(value);
  for (const r of s.rules) {
    if (NUMERIC_OPS.has(r.op)) {
      if (num === null) continue;
      if ((r.op === ">" && num > r.value) || (r.op === ">=" && num >= r.value)
        || (r.op === "<" && num < r.value) || (r.op === "<=" && num <= r.value)) return r.color;
      continue;
    }
    if (r.op === "contains") {
      if (!text) continue;
      if (text.toLowerCase().includes(String(r.value).toLowerCase())) return r.color;
      continue;
    }
    if (r.op === "=" || r.op === "!=") {
      if (typeof r.value === "number") {
        if (num === null) continue;
        if ((r.op === "=" && num === r.value) || (r.op === "!=" && num !== r.value)) return r.color;
      } else {
        if (!text) continue;
        const eq = text.toLowerCase() === String(r.value).toLowerCase();
        if ((r.op === "=" && eq) || (r.op === "!=" && !eq)) return r.color;
      }
    }
  }
  return null;
}

function normalizeColumnList(cols) {
  return (Array.isArray(cols) ? cols : [])
    .map((c) => (typeof c === "string" ? { key: c, label: c } : (c && typeof c === "object" ? { key: String(c.key ?? c.name ?? "").trim(), label: String(c.label ?? c.key ?? c.name ?? "").trim() } : null)))
    .filter((c) => c && c.key);
}

/** Copy a layout from another database onto target columns. Matches columns by
 *  key first, then case-insensitive key/label; drops source-only columns,
 *  regenerates tab/section ids and appends extra target columns to section 1. */
export function mergePageLayoutFrom(sourceLayout, sourceColumns, targetColumns) {
  const srcCols = normalizeColumnList(sourceColumns);
  const dstCols = normalizeColumnList(targetColumns);
  const src = normalizePageLayout(sourceLayout, srcCols.map((c) => c.key));
  const dstByKey = new Map(dstCols.map((c) => [c.key, c]));
  const dstByKeyLower = new Map(dstCols.map((c) => [c.key.toLowerCase(), c]));
  const dstByLabelLower = new Map();
  for (const c of dstCols) {
    const label = (c.label || "").trim().toLowerCase();
    if (label && !dstByLabelLower.has(label)) dstByLabelLower.set(label, c);
  }
  const keyMap = new Map();
  for (const c of srcCols) {
    const label = (c.label || "").trim().toLowerCase();
    const match = dstByKey.get(c.key)
      || dstByKeyLower.get(c.key.toLowerCase())
      || (label ? dstByKeyLower.get(label) : null)
      || (label ? dstByLabelLower.get(label) : null);
    if (match && !keyMap.has(c.key)) keyMap.set(c.key, match.key);
  }

  const takenTabs = new Set();
  const tabMap = new Map();
  const tabs = src.tabs.map((t) => {
    const id = generatePageLayoutId("PT", takenTabs);
    takenTabs.add(id);
    tabMap.set(t.id, id);
    const copy = clone(t);
    copy.id = id;
    return copy;
  });
  const takenSections = new Set();
  const seen = new Set();
  const sections = src.sections.map((s) => {
    const id = generatePageLayoutId("PS", takenSections);
    takenSections.add(id);
    const sec = clone(s);
    sec.id = id;
    sec.tab = s.tab && tabMap.has(s.tab) ? tabMap.get(s.tab) : null;
    sec.properties = [];
    for (const p of (s.properties || [])) {
      const mapped = keyMap.get(p.key);
      if (!mapped || seen.has(mapped)) continue;
      seen.add(mapped);
      const copy = clone(p);
      copy.key = mapped;
      sec.properties.push(copy);
    }
    return sec;
  });
  if (!sections.length) {
    sections.push({ id: "PS-default", name: "Properties", tab: null, columns: 1, collapsed: false, properties: [] });
  }
  for (const c of dstCols) {
    if (seen.has(c.key)) continue;
    seen.add(c.key);
    sections[0].properties.push({ key: c.key, size: "normal", mode: "default" });
  }
  const out = clone(src) || {};
  out.v = 1;
  out.tabs = tabs;
  out.sections = sections;
  return normalizePageLayout(out, null);
}

/** Map of property key → its `{ size, mode, style }` options for rendering. */
export function pageLayoutPropertyOptions(layout) {
  const map = new Map();
  for (const sec of (layout && Array.isArray(layout.sections) ? layout.sections : [])) {
    for (const p of (sec.properties || [])) {
      if (p && p.key && !map.has(p.key)) {
        map.set(p.key, {
          size: SIZES.has(p.size) ? p.size : "normal",
          mode: MODES.has(p.mode) ? p.mode : "default",
          pinned: p.pinned === true,
          style: normalizePagePropertyStyle(p.style),
        });
      }
    }
  }
  return map;
}
