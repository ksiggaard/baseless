# ADR-0106: Incremental database table editing and large-database rendering

- **Status:** accepted
- **Date:** 2026-12-29
- **Deciders:** Kasper Siggaard (project owner)

## Context

Database table editing was expensive on both the renderer and core sides:

1. Every scalar/select/date/number/place/multi-select cell commit sent
   `set_cell`, then called `reloadTable(tableId)`, which re-fetched the whole
   table from the core and rebuilt the entire main DOM (every row/cell) even
   when the edit could not change row membership/order. Checkboxes were already
   optimistic, but even they reloaded for some dependencies and did not update
   summary footers.
2. Large tables with no `row_limit` rendered every row and every cell (inputs
   with event handlers) synchronously in one DOM build, and autofit column
   sizing measured every rendered row/cell via forced layout (`scrollWidth`).
   Opening or editing a multi-hundred/thousand-row table could freeze the UI.
3. Core table reads ran per-row/per-cell SQLite queries for title
   reconciliation (including reading every row page file), scalar/set/list/
   rollup/formula fields, row page metadata and relation-title resolution
   (≈2.2 s for 369 rows).
4. Core mutations synchronously rebuilt the entire workspace search index
   (`rebuild_search_index`) and re-read all historical log segments on every
   `write_and_ingest`, and any row edit triggered recomputation of every
   formula/rollup table in the workspace (≈380 ms `set_cell`, ≈1.7 s
   `add_row`).

## Decision

- **Pure edit dependency model:** `electron/renderer/database-perf-model.js`
  exports `cellEditNeedsReload(...)` and `tableChunkEnd(...)` plus
  `TABLE_RENDER_CHUNK = 120` and `TABLE_AUTOFIT_ROW_CAP = 80`.
  `cellEditNeedsReload` returns true when the edited column (`key` or `label`)
  participates in the active filter, view/temp sort, session sort, group-by,
  temporary search, when the table has computed columns (formula/rollup),
  conditional row-formatting rules, or the layout is not `table`.
- **In-place cell commits:** `commitTableCellValue(tableId, row, def, value)`
  optimistically updates every local row copy (`rows` and paged `groups[].rows`)
  via `setLocalTableRowValue`, re-renders only that cell via
  `patchTableCellDom` (cells carry `data-col-key`), and refreshes summary footer
  cells via `refreshTableSummaryCells` (grids keep their full row list on
  `table.__dbRows`). It then persists `set_cell`; on failure it restores local
  values + cell/summaries. On success it only calls `reloadTable` when
  `tableCellEditNeedsReload` says a structural reload is required; otherwise
  the table stays put (title edits also update sidebar row/page tab metadata
  without touching the grid). All inline editors (scalar text/title, number,
  select, multi-select, date, place, checkbox) route through this helper; list
  /board/calendar/dashboard/timeline reload as before. Relation/set helpers
  still reload because resolving member titles needs server data.
- **Chunked large-table rendering:** each `.db-grid` renders at most
  `TABLE_RENDER_CHUNK` rows initially and appends a sentinel
  `.db-more-rows-row` with a `.db-more-rows-btn` (`Show more rows (rendered of
  total)`). `observeDbRenderMore` uses a shared IntersectionObserver
  (`rootMargin: 400px`) to append the next chunk automatically as the sentinel
  nears the viewport; clicking the button appends too. Once all rows are
  rendered the sentinel is removed/unobserved. The observer is disconnected on
  full `render()`/`rerenderMain()`. Summaries still compute over all rows via
  `table.__dbRows`; edits/sorting/filtering rely on local data, not only
  rendered DOM.
- **Autofit cap:** `fitResizeColumnsInTable` measures at most
  `TABLE_AUTOFIT_ROW_CAP` rendered rows per autofit column before breaking, so
  forced-layout work stays bounded after opening/updating tables.
- **Core batched table reads:** `ordered_row_ids` loads rows + `position` in one
  LEFT JOIN query; `execute_ast` table hydration bulk-loads scalars, live sets,
  ordered lists, rollups, formulas, row-page metadata/doc properties and
  resolves relation target titles via `resolve_ref_titles_batch` (chunked `IN`
  queries plus batched row-title lookup). Title/page reconciliation in the
  `table` command similarly batches title/page cells and `doc_ref` titles,
  only writing repairs for actual mismatches. Projection/filter/sort/grouping
  semantics stay unchanged.
- **Lazy search index + faster ingest:** `write_and_ingest` and `scan_docs` no
  longer rebuild `search_docs` synchronously; they mark `local_meta
  search_dirty` via `mark_search_dirty`. `search_elements_filtered` rebuilds
  when the index is empty or dirty, and `rebuild_search_index` clears the flag.
  `applied_segment_files` remembers applied log filenames so repeated ingests
  skip reading historical segments (still counting them as skipped). Rollups
  and formulas recompute only for tables/fields affected by the ops
  (`recompute_dependents_for_ops`): column ops and deletes still force a full
  pass, new rows force their table, rollups match changed relation/target
  fields, and formula tables match changed field keys/labels referenced in
  their expressions (plus tables whose rollups changed). `write_and_ingest`
  keeps search lazy as before.
- **Measured results:** on the 369-row sample database, core `table` went from
  ≈2.07 s to ≈32 ms, `set_cell` from ≈380 ms to ≈7 ms, opening the table in
  Electron from ≈2.35 s to ≈147 ms, and cell edits kept the same table DOM
  node with summary footers updating in place.
- **Docs/tests:** guide updated; `test/database-perf.test.ts` pins pure
  dependency/chunk model behavior plus renderer wiring, and
  `core/tests/maintenance.rs` pins lazy search indexing. Existing Rust formula/
  rollup/relation/extension suites cover the batched hydration and scoped
  recompute behavior.

## Consequences

- Positive: editing cells in ordinary table views updates one cell and
  summaries immediately without refetching/rebuilding the grid; large tables
  open with a bounded DOM and rows stream in on scroll/click; autofit
  measurement stays bounded.
- Negative / costs: inline edits in tables with computed columns or conditional
  formatting still trigger a full reload for correctness; very large ungrouped
  tables still transfer all rows from the core (the DOM/measurement work is
  bounded); grouped tables render a chunk per group.
- Invariants: failed saves roll back optimistic local state; filter/sort/group
  changes and computed columns stay consistent with the core; only rendered
  chunks live in DOM while summaries use the full grid row array; existing
  server-side `row_limit` / Load more paging still works alongside client
  chunking; read-only/locked tables never commit.

## Alternatives considered

- **Always reload the table on cell edits:** rejected — the dominant
  source of edit latency on large tables.
- **Virtualize rows with absolute positioning:** rejected — variable row
  heights and sticky headers/menus make it complex; chunked DOM + sentinel
  auto-load gives most of the benefit with much lower risk.
- **Add a new default server row limit:** deferred — would change how many rows
  users see by default; client chunking preserves full data access while
  keeping initial DOM work bounded.
