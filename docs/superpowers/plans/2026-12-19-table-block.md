# Table Block Implementation Plan

> **For agentic workers:** Use `superpowers:executing-plans` (inline) or subagent-driven-development. Steps use checkbox syntax. TDD is mandatory (see `docs/how-we-work.md`).

**Goal:** A `table` page block: interactive table editor (rows/cols, add/remove, header row/col, column widths, row heights, merged cells, inline formatting + page refs) stored as a fenced JSON block.

**Architecture:** Pure model + ops in `electron/renderer/table-block.js` (node:test); `BlockType::Table` in `core/src/blocks.rs`; `md-blocks.js` recognizes the ` ```table ` fence; `app.js` renders/edits via `renderTableBlock`, slash `/table` chooser, block menu items, selection + context menu; CSS in `styles.css`.

**Spec:** `docs/superpowers/specs/2026-12-19-table-block-design.md`

## Global Constraints

- Fence info string is exactly `table`; body is JSON: `{columns:[{key,width?}], rows:[{id,height?}], headerRow, headerCol, cells:{"<rowId>|<colKey>": text}, merges:[{row,col,rowspan,colspan}]}`.
- `blocks.rs` keeps unknown/invalid table JSON as `Table` text (renderer tolerates → blank table). Round-trip byte-stable.
- Read-only / locked pages: render only (no editing controls).
- No new dependencies. Existing suites stay green.

---

### Task 1: Pure table model (`table-block.js`) + tests

**Files:** Create `electron/renderer/table-block.js`, `table-block.d.ts`, `test/table-block.test.ts`.

- [ ] Tests for: `createTable(rows, cols)` keys/ids; `parseTable`/`serializeTable` round-trip incl. merges/widths/headers; `parseTable` tolerant of garbage (→ default 3×3); `insertRow(model, at)`, `deleteRow(model, at)` (fixes merges at/after index, drops cells), `insertCol`, `deleteCol`; `setCellText(model, rowId, colKey, text)`; `setColWidth`, `setRowHeight`; `toggleHeaderRow`/`toggleHeaderCol`; `mergeCells(model, r0, c0, r1, c1)` (normalize, reject if any cell already merged, cover cells → clear their text, clamp to grid), `splitCell(model, r, c)`; `cellCoverage(model)` → map of top-left cell → {rowspan, colspan} and covered cells; `edgeCells`.
- [ ] Implement minimal pure functions; run `npm run test:ts`.

### Task 2: Core block type + md-blocks fence

**Files:** Modify `core/src/blocks.rs` (`BlockType::Table`, parse ` ```table ` fence, serialize, `block_to_json`/`block_from_json`), `electron/renderer/md-blocks.js` + `.d.ts` (fence → `{type:"table", text}`).
**Tests:** `core/tests/table_blocks.rs` (parse/serialize round-trip, table fence recognized, invalid JSON stays Table), `test/md-blocks.test.ts` additions.

- [ ] Failing tests first; run `cargo test --test table_blocks`, `npm run test:ts`.
- [ ] Implement: in the fenced-block branch, `info == "table"` → `BlockType::Table` with body in `text`; serialize ` ```table\n{text}\n``` `. `as_str`/`from_str` `"table"`.
- [ ] In `md-blocks.js` parseMarkdownBlocks: ` ```table ` fence → `{ type: "table", text: body }`.

### Task 3: Renderer rendering + editing (`app.js` + CSS)

**Files:** Modify `electron/renderer/app.js`, `electron/renderer/styles.css`.
- [ ] `renderTableBlock(block, uid, blocks)`: builds model via `parseTable(block.text)`, renders `<table>` with colgroup widths, cells contenteditable (or not when readonly) using `renderInlineHtml`; cell input → `setCellText` + `block.text = serializeTable(model)` + debounced `blocksCommit()` (for formatting re-render the cell HTML like text blocks: immediate inline-html refresh and caret at end if text changed formatting).
- [ ] Header classes on first row / first column; merged cells with `rowspan`/`colspan`; hide covered cells.
- [ ] Cell keyboard: Tab/Shift+Tab move, Enter moves down (Shift+Enter newline), Escape blurs; arrows inside cell text stay native; at edges maybe move (keep simple: Tab/Enter handled).
- [ ] Selection: mousedown on a cell starts a range selection (drag across cells highlights `.cell-selected`); Shift+Arrow extends; context menu (right-click) → insert row above/below, insert column left/right, delete row, delete column, merge cells (if >1 selected), split cell (if merged), toggle header row/col. Also hover "+" buttons (right of header row adds column; bottom adds row) and drag resizers for column width (header) and row height (left/row handle).
- [ ] Block menu (handle): Header row ✓, Header column ✓, Add row, Add column, Delete table.
- [ ] `renderBlockRow`: `type === "table"` branch → `renderTableBlock`; non-text block keyboard selection: treat `table` as "select" (add `table` type in block-nav `SELECT_TYPES`, plus tests) and block selected → arrow nav; `blockMarkdownForClipboard` for table; `newBlock` default text; `case "table"` in turn-into.
- [ ] Slash menu: `{ type: "table", keywords:["table","grid","spreadsheet"], label:"Table", hint:"Insert a table" }` → opens chooser dialog (rows/cols inputs, default 3×3) → inserts table block with `createTable` after current block.
- [ ] CSS: `.table-block` wrapper, table borders (`--line`), cell padding, header bg (`#171a21`/chip), selected cell outline accent, resize handle hover, hover add-row/col buttons, context menu (reuse `.page-menu`); density/font inherited by `main.main` rules.
- [ ] Read-only: no contenteditable, no controls/context menu/resizers.

### Task 4: Guide + version + verification

- [ ] `docs/guide/docs/02-pages.md`: mention table block (slash `/table`, headers, resize, merge, formatting).
- [ ] Bump app+guide version to `0.1.7`.
- [ ] Run: `cargo test`, `npm run test:ts`, `npm run typecheck`, `node --check electron/renderer/app.js`; rebuild release core; restart app.
