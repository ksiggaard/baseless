// Pure model + operations for the page table block. A table is stored as a
// fenced `table` block whose text is JSON:
// { columns:[{key,width?}], rows:[{id,height?}], headerRow, headerCol,
//   cells:{"<rowId>|<colKey>": markdownText},
//   merges:[{row,col,rowspan,colspan}] }  (grid coordinates)
// All operations are immutable (return a new model).

const MIN_COL_WIDTH = 40;
const MIN_ROW_HEIGHT = 24;

let seq = 0;
function uid(prefix) {
  seq += 1;
  return `${prefix}${Date.now().toString(36)}${seq.toString(36)}`;
}

export const TABLE_MAX_ROWS = 40;
export const TABLE_MAX_COLS = 20;
export const TABLE_COLUMN_TYPES = Object.freeze(["text", "select", "multi_select", "date", "number", "url", "email"]);
const COLUMN_TYPE_IDS = new Set(TABLE_COLUMN_TYPES);

/** Split a semicolon-separated option list into trimmed unique option names. */
export function parseColumnOptions(text) {
  const seen = new Set();
  const out = [];
  for (const part of String(text ?? "").split(";")) {
    const opt = part.trim();
    if (!opt || seen.has(opt)) continue;
    seen.add(opt);
    out.push(opt);
  }
  return out;
}

/** Clamp a requested rows/cols pair (grid picker) to sensible bounds. */
export function clampTableSize(rows, cols) {
  const rn = Number(rows), cn = Number(cols);
  const r = Number.isFinite(rn) ? Math.max(1, Math.min(TABLE_MAX_ROWS, Math.floor(rn))) : 3;
  const c = Number.isFinite(cn) ? Math.max(1, Math.min(TABLE_MAX_COLS, Math.floor(cn))) : 3;
  return { rows: r, cols: c };
}

export function createTable(rows = 3, cols = 3) {
  const { rows: r, cols: c } = clampTableSize(rows, cols);
  const columns = [];
  for (let i = 0; i < c; i++) columns.push({ key: uid("c") });
  const rowList = [];
  for (let i = 0; i < r; i++) rowList.push({ id: uid("r") });
  return { columns, rows: rowList, headerRow: false, headerCol: false, cells: {}, merges: [], full_width: false };
}

function numOrUndef(v) {
  return typeof v === "number" && Number.isFinite(v) ? v : undefined;
}

/** Parse the JSON stored in the block text; garbage → a blank 3x3 table. */
export function parseTable(text) {
  let raw;
  try { raw = JSON.parse(String(text ?? "")); } catch { raw = null; }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return createTable(3, 3);
  const cols = Array.isArray(raw.columns) ? raw.columns.filter((c) => c && typeof c === "object" && typeof c.key === "string" && c.key) : [];
  const rows = Array.isArray(raw.rows) ? raw.rows.filter((r) => r && typeof r === "object" && typeof r.id === "string" && r.id) : [];
  if (cols.length === 0 || rows.length === 0) return createTable(3, 3);
  const columns = cols.map((c) => {
    const out = { key: c.key };
    const w = numOrUndef(c.width);
    if (w !== undefined) out.width = Math.max(MIN_COL_WIDTH, w);
    if (COLUMN_TYPE_IDS.has(c.type) && c.type !== "text") out.type = c.type;
    if (out.type === "select" || out.type === "multi_select") {
      out.options = Array.isArray(c.options) ? parseColumnOptions(c.options.filter((x) => typeof x === "string").join(";")) : [];
    }
    if (out.type === "number") {
      const d = Number(c.decimals);
      out.decimals = Number.isFinite(d) ? Math.max(0, Math.min(10, Math.round(d))) : 2;
    }
    if (c.sort === "asc" || c.sort === "desc") out.sort = c.sort;
    return out;
  });
  const rowList = rows.map((r) => {
    const out = { id: r.id };
    const h = numOrUndef(r.height);
    if (h !== undefined) out.height = Math.max(MIN_ROW_HEIGHT, h);
    return out;
  });
  const cells = {};
  if (raw.cells && typeof raw.cells === "object" && !Array.isArray(raw.cells)) {
    for (const [k, v] of Object.entries(raw.cells)) if (typeof v === "string" && v !== "") cells[k] = v;
  }
  const rowIdx = new Map(rowList.map((r, i) => [r.id, i]));
  const colIdx = new Map(columns.map((c, i) => [c.key, i]));
  const merges = [];
  if (Array.isArray(raw.merges)) {
    for (const m of raw.merges) {
      if (!m || typeof m !== "object") continue;
      const row = m.row | 0, col = m.col | 0, rowspan = Math.max(1, m.rowspan | 0), colspan = Math.max(1, m.colspan | 0);
      if (row < 0 || col < 0 || row >= rowList.length || col >= columns.length) continue;
      const rs = Math.min(rowspan, rowList.length - row), cs = Math.min(colspan, columns.length - col);
      if (rs > 1 || cs > 1) merges.push({ row, col, rowspan: rs, colspan: cs });
    }
  }
  void rowIdx; void colIdx;
  const out = {
    columns,
    rows: rowList,
    headerRow: raw.headerRow === true,
    headerCol: raw.headerCol === true,
    cells,
    merges,
    full_width: raw.full_width === true,
  };
  if (Array.isArray(raw.customOrder)) {
    const known = new Set(rowList.map((r) => r.id));
    const order = raw.customOrder.filter((id) => typeof id === "string" && known.has(id));
    if (order.length) out.customOrder = order;
  }
  return out;
}

export function serializeTable(model) {
  const clean = {
    columns: model.columns.map((c) => {
      const out = c.width !== undefined ? { key: c.key, width: c.width } : { key: c.key };
      if (c.type && COLUMN_TYPE_IDS.has(c.type) && c.type !== "text") {
        out.type = c.type;
        if (c.type === "select" || c.type === "multi_select") out.options = Array.isArray(c.options) ? [...c.options] : [];
        if (c.type === "number") out.decimals = Number.isFinite(Number(c.decimals)) ? Math.max(0, Math.min(10, Math.round(Number(c.decimals)))) : 2;
      }
      if (c.sort === "asc" || c.sort === "desc") out.sort = c.sort;
      return out;
    }),
    rows: model.rows.map((r) => (r.height !== undefined ? { id: r.id, height: r.height } : { id: r.id })),
    headerRow: !!model.headerRow,
    headerCol: !!model.headerCol,
    cells: { ...model.cells },
    merges: model.merges.map((m) => ({ row: m.row, col: m.col, rowspan: m.rowspan, colspan: m.colspan })),
    ...(model.full_width ? { full_width: true } : {}),
    ...(Array.isArray(model.customOrder) && model.customOrder.length ? { customOrder: [...model.customOrder] } : {}),
  };
  return JSON.stringify(clean);
}

export function rowIds(model) { return model.rows.map((r) => r.id); }
export function colKeys(model) { return model.columns.map((c) => c.key); }

const key = (rowId, colKey) => `${rowId}|${colKey}`;

export function cellText(model, rowId, colKey) {
  return model.cells[key(rowId, colKey)] || "";
}

export function setCellText(model, rowId, colKey, text) {
  const cells = { ...model.cells };
  const k = key(rowId, colKey);
  if (text === "" || text == null) delete cells[k];
  else cells[k] = String(text);
  return { ...model, cells };
}

export function toggleHeaderRow(model) { return { ...model, headerRow: !model.headerRow }; }
export function toggleHeaderCol(model) { return { ...model, headerCol: !model.headerCol }; }

/** Set a column's value type and type-specific options (options / decimals). */
export function setColumnType(model, colIndex, type, config = {}) {
  if (colIndex < 0 || colIndex >= model.columns.length) return model;
  const nextType = COLUMN_TYPE_IDS.has(type) ? type : "text";
  const columns = model.columns.map((c, i) => {
    if (i !== colIndex) return c;
    const out = { ...c };
    delete out.type;
    delete out.options;
    delete out.decimals;
    if (nextType !== "text") out.type = nextType;
    if (nextType === "select" || nextType === "multi_select") {
      const raw = Array.isArray(config.options) ? config.options : (Array.isArray(c.options) ? c.options : []);
      out.options = parseColumnOptions(raw.map((x) => String(x)).join(";"));
    }
    if (nextType === "number") {
      const d = config.decimals !== undefined ? Number(config.decimals) : (Number.isFinite(Number(c.decimals)) ? Number(c.decimals) : 2);
      out.decimals = Number.isFinite(d) ? Math.max(0, Math.min(10, Math.round(d))) : 2;
    }
    return out;
  });
  return { ...model, columns };
}

function columnCompareValue(text, type) {
  const raw = String(text ?? "").trim();
  if (!raw) return null;
  if (type === "number") {
    const n = Number(raw.replace(",", "."));
    return Number.isFinite(n) ? n : null;
  }
  return raw;
}

function compareColumnCells(model, rowA, rowB, column) {
  const type = column.type || "text";
  const a = columnCompareValue(cellText(model, rowA.id, column.key), type);
  const b = columnCompareValue(cellText(model, rowB.id, column.key), type);
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  if (typeof a === "number" && typeof b === "number") return a < b ? -1 : a > b ? 1 : 0;
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });
}

function baseRowsForSort(model) {
  if (!Array.isArray(model.customOrder) || !model.customOrder.length) return model.rows.slice();
  const byId = new Map(model.rows.map((r) => [r.id, r]));
  const out = [];
  for (const id of model.customOrder) {
    const row = byId.get(id);
    if (row) { out.push(row); byId.delete(id); }
  }
  for (const row of model.rows) if (byId.has(row.id)) out.push(row);
  return out;
}

/** Sort by a column ("asc"/"desc") or restore the saved custom row order (null).
 *  Only one column carries an active sort at a time; a header row stays first. */
export function setColumnSort(model, colIndex, dir) {
  if (colIndex < 0 || colIndex >= model.columns.length) return model;
  if (model.merges.length) return model; // sorting merged spans is ambiguous
  const nextDir = dir === "asc" || dir === "desc" ? dir : null;
  const current = model.columns[colIndex]?.sort || null;
  if (current === nextDir) return model;
  const base = baseRowsForSort(model);
  const columns = model.columns.map((c, i) => {
    const out = { ...c };
    delete out.sort;
    if (i === colIndex && nextDir) out.sort = nextDir;
    return out;
  });
  let rows = base;
  if (nextDir) {
    const column = columns[colIndex];
    const headerCount = model.headerRow ? 1 : 0;
    const head = base.slice(0, headerCount);
    const tail = base.slice(headerCount).map((row, idx) => ({ row, idx }));
    tail.sort((x, y) => {
      const cmp = compareColumnCells(model, x.row, y.row, column);
      if (!cmp) return x.idx - y.idx;
      return nextDir === "desc" ? -cmp : cmp;
    });
    rows = [...head, ...tail.map((x) => x.row)];
  }
  const sorted = columns.some((c) => c.sort);
  const out = { ...model, columns, rows };
  if (sorted) out.customOrder = base.map((r) => r.id);
  else delete out.customOrder;
  return out;
}

export function setColWidth(model, colIndex, width) {
  if (colIndex < 0 || colIndex >= model.columns.length) return model;
  const columns = model.columns.map((c, i) => {
    if (i !== colIndex) return c;
    if (width === null || width === undefined) { const { width: _old, ...rest } = c; return rest; }
    return { ...c, width: Math.max(MIN_COL_WIDTH, Math.round(width)) };
  });
  return { ...model, columns };
}

export function setRowHeight(model, rowIndex, height) {
  if (rowIndex < 0 || rowIndex >= model.rows.length) return model;
  const rows = model.rows.map((r, i) => {
    if (i !== rowIndex) return r;
    if (height === null || height === undefined) { const { height: _old, ...rest } = r; return rest; }
    return { ...r, height: Math.max(MIN_ROW_HEIGHT, Math.round(height)) };
  });
  return { ...model, rows };
}

/** Shift merges when a row is inserted at `at`; adjust/drop when deleted. */
function rowsChanged(merges, at, delta) {
  const out = [];
  for (const m of merges) {
    if (delta > 0) {
      // insert: shifts merges at/after `at` down; a merge spanning across the
      // insert point grows to cover the new row.
      if (m.row >= at) out.push({ ...m, row: m.row + 1 });
      else if (m.row < at && m.row + m.rowspan > at) out.push({ ...m, rowspan: m.rowspan + 1 });
      else out.push(m);
    } else {
      // delete row `at`: merges after shift up; merges covering `at` shrink;
      // a 1-row merge covering it is dropped.
      if (m.row > at) out.push({ ...m, row: m.row - 1 });
      else if (m.row <= at && at < m.row + m.rowspan) {
        if (m.rowspan > 1) out.push({ ...m, rowspan: m.rowspan - 1 });
        else if (m.colspan > 1) out.push({ ...m }); // still a horizontal merge
        // else dropped
      } else out.push(m);
    }
  }
  return out;
}

function colsChanged(merges, at, delta) {
  const out = [];
  for (const m of merges) {
    if (delta > 0) {
      if (m.col >= at) out.push({ ...m, col: m.col + 1 });
      else if (m.col < at && m.col + m.colspan > at) out.push({ ...m, colspan: m.colspan + 1 });
      else out.push(m);
    } else {
      if (m.col > at) out.push({ ...m, col: m.col - 1 });
      else if (m.col <= at && at < m.col + m.colspan) {
        if (m.colspan > 1) out.push({ ...m, colspan: m.colspan - 1 });
        else if (m.rowspan > 1) out.push({ ...m });
      } else out.push(m);
    }
  }
  return out;
}

export function insertRow(model, at) {
  const idx = Math.max(0, Math.min(model.rows.length, at));
  const rows = model.rows.slice();
  const newRow = { id: uid("r") };
  rows.splice(idx, 0, newRow);
  const out = { ...model, rows, merges: rowsChanged(model.merges, idx, +1) };
  if (Array.isArray(model.customOrder)) out.customOrder = [...model.customOrder, newRow.id];
  return out;
}

export function deleteRow(model, at) {
  if (model.rows.length <= 1 || at < 0 || at >= model.rows.length) return model;
  const rows = model.rows.filter((_, i) => i !== at);
  // Drop cells of the removed row.
  const removedId = model.rows[at].id;
  const cells = {};
  for (const [k, v] of Object.entries(model.cells)) {
    if (!k.startsWith(`${removedId}|`)) cells[k] = v;
  }
  const out = { ...model, rows, cells, merges: rowsChanged(model.merges, at, -1) };
  if (Array.isArray(model.customOrder)) out.customOrder = model.customOrder.filter((id) => id !== removedId);
  return out;
}

export function insertCol(model, at) {
  const idx = Math.max(0, Math.min(model.columns.length, at));
  const columns = model.columns.slice();
  columns.splice(idx, 0, { key: uid("c") });
  return { ...model, columns, merges: colsChanged(model.merges, idx, +1) };
}

export function deleteCol(model, at) {
  if (model.columns.length <= 1 || at < 0 || at >= model.columns.length) return model;
  const columns = model.columns.filter((_, i) => i !== at);
  const removedKey = model.columns[at].key;
  const cells = {};
  for (const [k, v] of Object.entries(model.cells)) {
    if (!k.endsWith(`|${removedKey}`)) cells[k] = v;
  }
  return { ...model, columns, cells, merges: colsChanged(model.merges, at, -1) };
}

/** Coverage map: top-left merges and the set of covered (non-top-left) cells. */
export function cellCoverage(model) {
  const byTop = new Map();
  const covered = new Set();
  const top = new Set();
  for (const m of model.merges) {
    byTop.set(`${m.row}|${m.col}`, { rowspan: m.rowspan, colspan: m.colspan });
    top.add(`${m.row}|${m.col}`);
    for (let r = m.row; r < m.row + m.rowspan; r++) {
      for (let c = m.col; c < m.col + m.colspan; c++) {
        const k = `${r}|${c}`;
        if (!(r === m.row && c === m.col)) covered.add(k);
      }
    }
  }
  return { byTop, covered };
}

export function isMerged(model, row, col) {
  return model.merges.some((m) => row >= m.row && row < m.row + m.rowspan && col >= m.col && col < m.col + m.colspan);
}

/**
 * Merge the rectangle (r0,c0)-(r1,c1) into one cell. Rejected when the
 * rectangle overlaps any existing merged cell (or is a single cell). The
 * top-left cell keeps its text; other covered cells are cleared.
 */
export function mergeCells(model, r0, c0, r1, c1) {
  const rowA = Math.max(0, Math.min(model.rows.length - 1, Math.min(r0, r1)));
  const rowB = Math.max(0, Math.min(model.rows.length - 1, Math.max(r0, r1)));
  const colA = Math.max(0, Math.min(model.columns.length - 1, Math.min(c0, c1)));
  const colB = Math.max(0, Math.min(model.columns.length - 1, Math.max(c0, c1)));
  const rowspan = rowB - rowA + 1;
  const colspan = colB - colA + 1;
  if (rowspan === 1 && colspan === 1) return model;
  // Reject if any existing merge intersects the rectangle.
  for (const m of model.merges) {
    const overlapR = m.row < rowB + 1 && m.row + m.rowspan > rowA;
    const overlapC = m.col < colB + 1 && m.col + m.colspan > colA;
    if (overlapR && overlapC) return model;
  }
  const cells = { ...model.cells };
  for (let r = rowA; r <= rowB; r++) {
    for (let c = colA; c <= colB; c++) {
      if (r === rowA && c === colA) continue;
      delete cells[key(model.rows[r].id, model.columns[c].key)];
    }
  }
  const merges = [...model.merges, { row: rowA, col: colA, rowspan, colspan }];
  return { ...model, cells, merges };
}

/** Split the merged cell whose top-left is at (row, col) (if any). */
export function splitCell(model, row, col) {
  const merges = model.merges.filter((m) => !(m.row === row && m.col === col));
  if (merges.length === model.merges.length) return model;
  return { ...model, merges };
}

/** Insert a copy of column `at` right after it (same width and cell values). */
export function duplicateCol(model, at) {
  if (at < 0 || at >= model.columns.length) return model;
  const src = model.columns[at];
  const copy = { key: uid("c") };
  if (src.width !== undefined) copy.width = src.width;
  const columns = model.columns.slice();
  columns.splice(at + 1, 0, copy);
  const cells = { ...model.cells };
  for (const row of model.rows) {
    const v = model.cells[key(row.id, src.key)];
    if (v) cells[key(row.id, copy.key)] = v;
  }
  return { ...model, columns, cells, merges: colsChanged(model.merges, at + 1, +1) };
}

/** Insert a copy of row `at` right after it (same height and cell values). */
export function duplicateRow(model, at) {
  if (at < 0 || at >= model.rows.length) return model;
  const src = model.rows[at];
  const copy = { id: uid("r") };
  if (src.height !== undefined) copy.height = src.height;
  const rows = model.rows.slice();
  rows.splice(at + 1, 0, copy);
  const cells = { ...model.cells };
  for (const col of model.columns) {
    const v = model.cells[key(src.id, col.key)];
    if (v) cells[key(copy.id, col.key)] = v;
  }
  const out = { ...model, rows, cells, merges: rowsChanged(model.merges, at + 1, +1) };
  if (Array.isArray(model.customOrder)) {
    const order = model.customOrder.slice();
    const idx = order.indexOf(src.id);
    order.splice(idx >= 0 ? idx + 1 : order.length, 0, copy.id);
    out.customOrder = order;
  }
  return out;
}

/** Clear all cell text in column `at` (structure and merges untouched). */
export function clearCol(model, at) {
  if (at < 0 || at >= model.columns.length) return model;
  const keyName = model.columns[at].key;
  const cells = {};
  for (const [k, v] of Object.entries(model.cells)) if (!k.endsWith(`|${keyName}`)) cells[k] = v;
  return { ...model, cells };
}

/** Clear all cell text in row `at` (structure and merges untouched). */
export function clearRow(model, at) {
  if (at < 0 || at >= model.rows.length) return model;
  const id = model.rows[at].id;
  const cells = {};
  for (const [k, v] of Object.entries(model.cells)) if (!k.startsWith(`${id}|`)) cells[k] = v;
  return { ...model, cells };
}

/**
 * Direction-aware cell navigation. Returns the target cell's top-left grid
 * position `{r, c}`, `"next-block"` / `"prev-block"` at the vertical edges
 * (table block then hands off to the next/prev page block), or null at the
 * horizontal edges (native caret movement).
 */
export function moveCell(model, r, c, dir) {
  const cov = cellCoverage(model);
  // Find the real cell covering (r,c): a merge's top-left + spans.
  let top = { row: r, col: c, rowspan: 1, colspan: 1 };
  for (const m of model.merges) {
    if (r >= m.row && r < m.row + m.rowspan && c >= m.col && c < m.col + m.colspan) { top = m; break; }
  }
  const at = (rr, cc) => {
    for (const m of model.merges) {
      if (rr >= m.row && rr < m.row + m.rowspan && cc >= m.col && cc < m.col + m.colspan) return { r: m.row, c: m.col };
    }
    return { r: rr, c: cc };
  };
  if (dir === "down") {
    const nr = top.row + top.rowspan;
    if (nr >= model.rows.length) return "next-block";
    return at(nr, top.col);
  }
  if (dir === "up") {
    const nr = top.row - 1;
    if (nr < 0) return "prev-block";
    return at(nr, top.col);
  }
  if (dir === "right") {
    const nc = top.col + top.colspan;
    if (nc >= model.columns.length) return null;
    return at(top.row, nc);
  }
  if (dir === "left") {
    const nc = top.col - 1;
    if (nc < 0) return null;
    return at(top.row, nc);
  }
  void cov;
  return null;
}

/** Distance from a point to a rect (0 when inside). */
function distToRect(x, y, r) {
  if (!r) return Infinity;
  const dx = x < r.left ? r.left - x : x > r.right ? x - r.right : 0;
  const dy = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
  return Math.hypot(dx, dy);
}

/**
 * Which add-row / add-col "+" button should be shown for a pointer position:
 * only the one the pointer is near (within `pad` px), and never both — when
 * both are in range the closer one wins. Returns "row" | "col" | null.
 */
export function nearAddButton(point, rowRect, colRect, pad = 24) {
  const dr = distToRect(point.x, point.y, rowRect);
  const dc = distToRect(point.x, point.y, colRect);
  const nearR = dr <= pad, nearC = dc <= pad;
  if (!nearR && !nearC) return null;
  if (nearR && nearC) return dc < dr ? "col" : "row";
  return nearR ? "row" : "col";
}
