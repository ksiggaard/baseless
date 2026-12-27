// Pure model for Button properties and Button blocks (ADR-0081):
// appearance (label/size/color), temporary flow variables and action trees
// with nested branches. Property buttons store config in the database column
// config.button; block buttons store config as a fenced ```button code block.

export const BUTTON_SIZES = [
  { id: "small", label: "Small" },
  { id: "medium", label: "Medium" },
  { id: "large", label: "Large" },
];

export const BUTTON_COLORS = [
  { id: "accent", label: "Accent" },
  { id: "neutral", label: "Neutral" },
  { id: "green", label: "Green" },
  { id: "blue", label: "Blue" },
  { id: "orange", label: "Orange" },
  { id: "red", label: "Red" },
  { id: "purple", label: "Purple" },
];

export const BUTTON_ACTION_TYPES = [
  { id: "open", label: "Open page / database" },
  { id: "dialog", label: "Dialog / modal" },
  { id: "set", label: "Set variable" },
  { id: "if", label: "If / else branch" },
  { id: "create_row", label: "Create database entry" },
  { id: "set_props", label: "Set page properties" },
  { id: "query", label: "Query rows" },
  { id: "batch_update", label: "Batch update rows" },
  { id: "batch_delete", label: "Batch delete rows" },
  { id: "append_blocks", label: "Append blocks" },
  { id: "prepend_blocks", label: "Prepend blocks" },
];

export const BUTTON_DIALOG_FIELD_TYPES = [
  { id: "text", label: "Text" },
  { id: "long_text", label: "Long text" },
  { id: "number", label: "Number" },
  { id: "checkbox", label: "Checkbox" },
  { id: "date", label: "Date" },
  { id: "select", label: "Select" },
  { id: "url", label: "URL" },
  { id: "email", label: "Email" },
];

export const BUTTON_OPEN_TARGETS = [
  { id: "page", label: "Page" },
  { id: "database", label: "Database" },
  { id: "current_page", label: "Current page" },
];

export const BUTTON_OPEN_MODES = [
  { id: "navigate", label: "Navigate to" },
  { id: "new_tab", label: "New tab" },
  { id: "modal", label: "Modal" },
  { id: "side", label: "Side panel" },
];

export const BUTTON_FILTER_OPS = [
  { id: "=", label: "=" },
  { id: "!=", label: "!=" },
  { id: "contains", label: "contains" },
  { id: "not_contains", label: "not contains" },
  { id: ">", label: ">" },
  { id: ">=", label: ">=" },
  { id: "<", label: "<" },
  { id: "<=", label: "<=" },
  { id: "is_empty", label: "is empty" },
  { id: "is_not_empty", label: "is not empty" },
];

export const BUTTON_BLOCK_TYPES = [
  { id: "paragraph", label: "Paragraph" },
  { id: "h2", label: "Heading 2" },
  { id: "h3", label: "Heading 3" },
  { id: "bullet", label: "Bulleted list" },
  { id: "numbered", label: "Numbered list" },
  { id: "todo", label: "To-do" },
  { id: "quote", label: "Quote" },
  { id: "divider", label: "Divider" },
];

const SIZE_IDS = new Set(BUTTON_SIZES.map((s) => s.id));
const COLOR_IDS = new Set(BUTTON_COLORS.map((c) => c.id));
const ACTION_IDS = new Set(BUTTON_ACTION_TYPES.map((a) => a.id));
const FIELD_TYPE_IDS = new Set(BUTTON_DIALOG_FIELD_TYPES.map((f) => f.id));
const OPEN_TARGET_IDS = new Set(BUTTON_OPEN_TARGETS.map((t) => t.id));
const OPEN_MODE_IDS = new Set(BUTTON_OPEN_MODES.map((m) => m.id));
const FILTER_OPS = new Set(BUTTON_FILTER_OPS.map((o) => o.id));
const BLOCK_TYPE_IDS = new Set(BUTTON_BLOCK_TYPES.map((b) => b.id));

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

function genActionId(seen) {
  for (let i = 0; i < 50; i++) {
    const id = `BA-${randHex(4)}`;
    if (!seen.has(id)) { seen.add(id); return id; }
  }
  const id = `BA-${randHex(6)}`;
  seen.add(id);
  return id;
}

function str(v, def = "") {
  return typeof v === "string" ? v : def;
}
function trimStr(v, def = "") {
  return typeof v === "string" ? v.trim() : def;
}
function strList(raw) {
  if (Array.isArray(raw)) return raw.map((x) => trimStr(x)).filter(Boolean);
  if (typeof raw === "string") return raw.split(/[\n,]/).map((s) => s.trim()).filter(Boolean);
  return [];
}

function normalizeMappingList(raw, { allowEmptyKey = true } = {}) {
  const out = [];
  const seen = new Set();
  for (const item of (Array.isArray(raw) ? raw : [])) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const copy = clone(item);
    copy.key = trimStr(item.key);
    if (!copy.key && !allowEmptyKey) continue;
    if (copy.key && seen.has(copy.key)) continue;
    if (copy.key) seen.add(copy.key);
    copy.expr = str(item.expr);
    out.push(copy);
  }
  return out;
}

function normalizeDialogFields(raw) {
  const out = [];
  const seen = new Set();
  for (const [i, item] of (Array.isArray(raw) ? raw : []).entries()) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const f = clone(item);
    let key = trimStr(item.key) || `field_${i + 1}`;
    while (seen.has(key)) key = `${key}_${i + 1}`;
    seen.add(key);
    f.key = key;
    f.label = trimStr(item.label) || key;
    f.type = FIELD_TYPE_IDS.has(item.type) ? item.type : "text";
    f.description = str(item.description);
    f.defaultValue = str(item.defaultValue);
    f.required = item.required === true;
    f.options = f.type === "select" ? strList(item.options) : [];
    out.push(f);
  }
  return out;
}

function normalizeFilters(raw) {
  const out = [];
  for (const item of (Array.isArray(raw) ? raw : [])) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const f = clone(item);
    f.field = trimStr(item.field);
    f.op = FILTER_OPS.has(item.op) ? item.op : "=";
    f.valueExpr = str(item.valueExpr);
    out.push(f);
  }
  return out;
}

function normalizeBlocks(raw) {
  const out = [];
  for (const item of (Array.isArray(raw) ? raw : [])) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const b = clone(item);
    b.type = BLOCK_TYPE_IDS.has(item.type) ? item.type : "paragraph";
    b.text = str(item.text);
    out.push(b);
  }
  return out;
}

function normalizeAction(raw, seen) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const type = trimStr(raw.type);
  if (!ACTION_IDS.has(type)) return null;
  const a = clone(raw);
  let id = trimStr(raw.id);
  if (!id || seen.has(id)) id = genActionId(seen);
  else seen.add(id);
  a.id = id;
  a.type = type;
  switch (type) {
    case "open":
      a.target = OPEN_TARGET_IDS.has(raw.target) ? raw.target : "page";
      a.targetId = trimStr(raw.targetId);
      a.openCurrentPage = raw.openCurrentPage === true;
      a.mode = OPEN_MODE_IDS.has(raw.mode) ? raw.mode : "navigate";
      if (raw.viewId !== undefined) a.viewId = trimStr(raw.viewId);
      break;
    case "dialog":
      a.title = trimStr(raw.title) || "Dialog";
      a.description = str(raw.description);
      a.fields = normalizeDialogFields(raw.fields);
      break;
    case "set":
      a.name = trimStr(raw.name);
      a.expr = str(raw.expr);
      break;
    case "if":
      a.condition = str(raw.condition);
      a.then = normalizeActions(raw.then, seen);
      a.else = normalizeActions(raw.else, seen);
      break;
    case "create_row":
      a.tableId = trimStr(raw.tableId);
      a.fields = normalizeMappingList(raw.fields);
      break;
    case "set_props":
      a.values = normalizeMappingList(raw.values);
      break;
    case "query":
      a.tableId = trimStr(raw.tableId);
      a.filters = normalizeFilters(raw.filters);
      a.varName = trimStr(raw.varName) || "rows";
      a.display = raw.display === true;
      a.displayColumns = strList(raw.displayColumns);
      break;
    case "batch_update":
      a.tableId = trimStr(raw.tableId);
      a.filters = normalizeFilters(raw.filters);
      a.values = normalizeMappingList(raw.values);
      break;
    case "batch_delete":
      a.tableId = trimStr(raw.tableId);
      a.filters = normalizeFilters(raw.filters);
      break;
    case "append_blocks":
    case "prepend_blocks":
      a.target = raw.target === "page" ? "page" : "current";
      a.pageId = trimStr(raw.pageId);
      a.blocks = normalizeBlocks(raw.blocks);
      break;
  }
  return a;
}

function normalizeActions(raw, seen = new Set()) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const item of raw) {
    const a = normalizeAction(item, seen);
    if (a) out.push(a);
  }
  return out;
}

export function defaultButtonConfig(patch = {}) {
  return normalizeButtonConfig({
    v: 1, label: "Button", size: "medium", color: "accent", actions: [],
    ...patch,
  });
}

export function normalizeButtonConfig(raw) {
  const r = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const out = clone(r) || {};
  out.v = 1;
  out.label = trimStr(r.label) || "Button";
  out.size = SIZE_IDS.has(r.size) ? r.size : "medium";
  out.color = COLOR_IDS.has(r.color) ? r.color : "accent";
  out.actions = normalizeActions(r.actions);
  return out;
}

export function parseButtonConfig(text) {
  const src = String(text ?? "").trim();
  if (!src) return { ok: true, config: defaultButtonConfig() };
  let obj;
  try { obj = JSON.parse(src); } catch { return { ok: false, error: "Button settings are not valid JSON." }; }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return { ok: false, error: "Button settings must be a JSON object." };
  return { ok: true, config: normalizeButtonConfig(obj) };
}

export function serializeButtonConfig(config) {
  return JSON.stringify(normalizeButtonConfig(config), null, 2);
}

export function createButtonAction(type, patch = {}) {
  const base = { type };
  switch (type) {
    case "open": Object.assign(base, { target: "page", targetId: "", openCurrentPage: false, mode: "navigate" }); break;
    case "dialog": Object.assign(base, { title: "Dialog", description: "", fields: [] }); break;
    case "set": Object.assign(base, { name: "", expr: "" }); break;
    case "if": Object.assign(base, { condition: "", then: [], else: [] }); break;
    case "create_row": Object.assign(base, { tableId: "", fields: [] }); break;
    case "set_props": Object.assign(base, { values: [] }); break;
    case "query": Object.assign(base, { tableId: "", filters: [], varName: "rows", display: true, displayColumns: [] }); break;
    case "batch_update": Object.assign(base, { tableId: "", filters: [], values: [] }); break;
    case "batch_delete": Object.assign(base, { tableId: "", filters: [] }); break;
    case "append_blocks":
    case "prepend_blocks": Object.assign(base, { target: "current", pageId: "", blocks: [{ type: "paragraph", text: "" }] }); break;
    default: break;
  }
  Object.assign(base, patch);
  const seen = new Set();
  return normalizeAction(base, seen) || normalizeAction({ type: "set" }, seen);
}

/** Deep-clone an action list tree. */
function cloneActions(actions) {
  return clone(Array.isArray(actions) ? actions : []) || [];
}

export function updateButtonAction(actions, id, patch = {}) {
  const walk = (list) => {
    let changed = false;
    const out = list.map((a) => {
      if (!a || typeof a !== "object") return a;
      let next = a;
      if (a.id === id) {
        const merged = { ...clone(a), ...clone(patch), id: a.id, type: a.type };
        if (a.type === "if") {
          merged.then = Array.isArray(patch.then) ? clone(patch.then) : clone(a.then || []);
          merged.else = Array.isArray(patch.else) ? clone(patch.else) : clone(a.else || []);
        }
        next = normalizeAction(merged, new Set()) || a;
        changed = true;
      } else if (a.type === "if") {
        const then = walk(a.then || []);
        const els = walk(a.else || []);
        if (then !== a.then || els !== a.else) { next = { ...a, then, else: els }; changed = true; }
      }
      return next;
    });
    return changed ? out : list;
  };
  const base = cloneActions(actions);
  const result = walk(base);
  return result === base ? base : result;
}

export function removeButtonAction(actions, id) {
  let removed = null;
  const walk = (list) => {
    const out = [];
    for (const a of Array.isArray(list) ? list : []) {
      if (!a || typeof a !== "object") continue;
      if (a.id === id && !removed) { removed = a; continue; }
      if (a.type === "if") {
        const then = walk(a.then || []);
        const els = walk(a.else || []);
        out.push({ ...a, then, else: els });
      } else {
        out.push(a);
      }
    }
    return out;
  };
  const next = walk(cloneActions(actions));
  return { actions: next, removed };
}

export function insertButtonAction(actions, target = {}, action) {
  if (!action || typeof action !== "object") return cloneActions(actions);
  const parentId = target && target.parentId ? String(target.parentId) : null;
  const branch = target && target.branch === "else" ? "else" : "then";
  const index = target && target.index != null && Number.isFinite(Number(target.index)) ? Math.trunc(Number(target.index)) : null;
  const insertAt = (list) => {
    const out = Array.isArray(list) ? list.slice() : [];
    const at = index == null ? out.length : Math.max(0, Math.min(out.length, index));
    out.splice(at, 0, clone(action));
    return out;
  };
  if (!parentId) return insertAt(cloneActions(actions));
  let found = false;
  const walk = (list) => (Array.isArray(list) ? list : []).map((a) => {
    if (!a || typeof a !== "object") return a;
    if (a.id === parentId && a.type === "if") {
      found = true;
      const next = { ...a, [branch]: insertAt(a[branch] || []) };
      return next;
    }
    if (a.type === "if") return { ...a, then: walk(a.then || []), else: walk(a.else || []) };
    return a;
  });
  const base = cloneActions(actions);
  const next = walk(base);
  return found ? next : base;
}

function actionContainsId(action, id) {
  if (!action || typeof action !== "object" || !id) return false;
  if (action.id === id) return true;
  if (action.type === "if") {
    return (action.then || []).some((a) => actionContainsId(a, id))
      || (action.else || []).some((a) => actionContainsId(a, id));
  }
  return false;
}

export function moveButtonAction(actions, draggedId, target = {}) {
  if (!draggedId || draggedId === target?.parentId) return cloneActions(actions);
  const removed = removeButtonAction(actions, draggedId);
  if (!removed.removed) return cloneActions(actions);
  // Moving an action into its own branch would orphan it; ignore that drop.
  if (target?.parentId && actionContainsId(removed.removed, target.parentId)) return cloneActions(actions);
  const inserted = insertButtonAction(removed.actions, target, removed.removed);
  return inserted;
}
