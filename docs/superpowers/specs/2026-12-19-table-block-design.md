# Page Table Editor Block — Design

**Date:** 2026-12-19
**Scope:** A new page block type `table` (interactive grid editor) — pure model/helpers
(`electron/renderer/table-block.js` + tests), block parsing/serialization in
`core/src/blocks.rs` and `electron/renderer/md-blocks.js`, rendering + editing in
`app.js` + CSS, docs. No server/database changes — the table is a self-contained block
stored in the page markdown.

## Intent

Pages need a real table editor (like a simple rich-text table / a sheets-lite grid) for
structured content that is not a database: initial rows/columns, add/remove rows and
columns, optional header row / header column, per-column width and per-row height,
merged cells, rich inline content (basic formatting + page links).

## Goals

- Insert via `/table` (opens a small "Rows × Columns" chooser, default 3×3) and via
  the block "turn into" menu.
- Cell editing inline: click to edit, Tab / Shift+Tab moves between cells, Enter moves
  down (Shift+Enter inserts a newline), Escape leaves the cell. Basic inline markdown
  formatting (bold, italic, underline, strike, code, highlight/color links) through the
  existing inline tokenizer; `[[page-id]]` page references and `baseless://page/…` links
  render as page-ref chips.
- Add/remove rows and columns: hover "+" handles at the right/bottom edge, and a cell
  context menu (right-click) with insert above/below/left/right, delete row/column.
- Header row / header column: independent booleans (`headerRow`, `headerCol`), toggled
  from the block menu; headers get distinct styling (bold, tinted background).
- Column widths (px, drag handle in the header) and row heights (px, drag handle on the
  row edge); stored per column / per row.
- Merge cells: select a rectangular range (drag mouse over cells, or Shift+Arrow) and
  merge from the context menu / block menu; split a merged cell. A merged cell spans its
  columns/rows; text lives in the top-left cell.
- Very nice UX: selection highlight, keyboard navigation, hover controls, subtle borders,
  resizable columns/rows, undo via the existing block save flow (debounced `save_page`).

## Non-goals

- No formulas/spreadsheet evaluation.
- No embedded images/blocks inside cells (text + inline formatting + page refs only).
- No multi-table nesting.

## Storage format (markdown)

The table is one fenced block with the info string `table` and a JSON body:

````markdown
```table
{"columns":[{"key":"c0","width":160},{"key":"c1","width":160}],"rows":[{"id":"r0","height":36},{"id":"r1"}],"headerRow":true,"headerCol":false,"cells":{"r0|c0":"**Name**","r0|c1":"Value"},"merges":[{"row":0,"col":0,"rowspan":1,"colspan":2}]}
```
````

- `columns`: ordered array `{key, width?}`; `rows`: ordered array `{id, height?}`.
- `cells`: map `"<rowId>|<colKey>" → markdown text` (sparse; missing = empty).
- `merges`: array `{row, col, rowspan, colspan}` in grid coordinates (row/column indices).
- `headerRow` / `headerCol`: booleans.
- `blocks.rs`: new `BlockType::Table`; a fenced block whose info string is `table` is
  parsed as `Table` with the JSON body verbatim in `text` (unknown/invalid JSON is
  still kept as `Table` text — the renderer tolerates and falls back to a blank 2×2).
  Serialized back as the same fence. `md-blocks.js` (paste) recognizes the fence too.
- The pure model helpers live in `electron/renderer/table-block.js`:
  `parseTable(text)`, `serializeTable(model)`, `createTable(rows, cols)`, structural
  operations `insertRow/deleteRow/insertCol/deleteCol/toggleHeaderRow/toggleHeaderCol/
  mergeCells/splitCell/setCellText/setColWidth/setRowHeight`, and queries for rendering
  (which cells are covered by merges, etc.). All unit-tested with node:test.

## Rendering

- `renderTableBlock(block, uid, blocks)`: a `.table-block` wrapper containing a real
  `<table>` with `<colgroup>` (column widths), cells as `contenteditable` divs using
  `renderInlineHtml` (same tokenizer as paragraphs, so bold/italic/code/highlight/page
  refs render identically), `oninput` updates the cell in the model and schedules the
  debounced save (re-render only the edited cell's inline HTML like text blocks do).
- Row heights via `<tr style="height: …px">`; header row/col classes on cells.
- Cell selection: click + drag across cells highlights a rectangle (`.cell-selected`);
  Shift+Arrow extends the selection. Context menu on a selected cell: Insert row above/
  below, Insert column left/right, Delete row, Delete column, Merge cells (when >1
  selected), Split cell (on a merged cell), header row/column toggles.
- Hover controls: "+" button on the right of the header row adds a column at the end;
  "+" at the bottom adds a row at the end; column resize handles on the header row
  (drag → width px, min 40); row resize handles on the left edge (drag → height px,
  min 24).
- Block menu (handle ⋯ / right-click on the block handle): Header row ✓, Header column
  ✓, Insert row, Insert column, Delete table (turns back into an empty paragraph).
- Slash menu command `table` → opens a small chooser (rows / columns number inputs,
  default 3×3) and inserts the block after the current one; typing `/table` directly in
  an empty block offers it.

## Constraints

- No new dependencies. All state lives in the block's JSON `text` → saved with the
  page via the normal `save_page` flow; no core/runtime database changes.
- Works in read-only/locked pages (renders but is not editable — contenteditable off and
  controls hidden), consistent with other blocks.
- Keep `blocks.rs` ↔ `md-blocks.js` parsing in sync (existing test suites).

## Approaches

- **Fenced `table` block with JSON body** (chosen): exact round-trip of merges/widths/
  headers; renders like other blocks; valid markdown (fenced code block is still
  readable). Alternative: markdown pipe tables — rejected (no merges/widths/heights and
  header style is lossy).
- **New `BlockType::Table` in core** (chosen) vs leaving it `Raw`: proper type lets the
  block menu/slash menu treat it as a first-class block and lets the core round-trip
  structured JSON without falling back to raw. Alternative `Raw` — rejected.
- **Real HTML `<table>` + contenteditable cells** (chosen): natural semantics, easy
  resize/merge layout, reuses inline renderer; alternative: CSS grid of divs — more
  layout work for colspan/rowspan. Rejected.
- **Model operations as pure functions in `table-block.js`** (chosen): testable; the
  renderer only binds events.

## Left to the builder

- Exact cell padding / colors per theme (reuse `--line`, `--panel`, `--accent`, `--chip`).
- Resize handle thickness/visibility (show on hover), context menu styling (reuse
  `.page-menu`/`.block-menu` look), chooser dialog styling (reuse `.confirm-dialog`).
- Keyboard details inside cells (Tab wraps to next row; Tab at last cell adds a row).
- Whether the chooser also offers preset sizes (3×3, 4×4).
