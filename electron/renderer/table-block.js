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
  return {
    columns,
    rows: rowList,
    headerRow: raw.headerRow === true,
    headerCol: raw.headerCol === true,
    cells,
    merges,
    full_width: raw.full_width === true,
  };
}

export function serializeTable(model) {
  const clean = {
    columns: model.columns.map((c) => (c.width !== undefined ? { key: c.key, width: c.width } : { key: c.key })),
    rows: model.rows.map((r) => (r.height !== undefined ? { id: r.id, height: r.height } : { id: r.id })),
    headerRow: !!model.headerRow,
    headerCol: !!model.headerCol,
    cells: { ...model.cells },
    merges: model.merges.map((m) => ({ row: m.row, col: m.col, rowspan: m.rowspan, colspan: m.colspan })),
    ...(model.full_width ? { full_width: true } : {}),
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
  rows.splice(idx, 0, { id: uid("r") });
  return { ...model, rows, merges: rowsChanged(model.merges, idx, +1) };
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
  return { ...model, rows, cells, merges: rowsChanged(model.merges, at, -1) };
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
  return { ...model, rows, cells, merges: rowsChanged(model.merges, at + 1, +1) };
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
