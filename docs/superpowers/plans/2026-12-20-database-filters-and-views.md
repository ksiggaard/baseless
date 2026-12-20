# Database Filters and Named Views Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Filter database tables with nested AND/OR rule groups, save filters as named views on the database, allow temporary filters and a Clear filters button, and show the active view above the table.

**Architecture:** A pure Rust filter evaluator (`core/src/filters.rs`) validates and evaluates filter trees; `table` gains `viewId` / `filter` / `raw` args and returns `views` + `active_view_id`; saved views are `views` entities with `table_id` managed by `upsert_view` / `delete_view` / `set_view` (op-log persisted like other table fields). The renderer loads raw rows, stores per-table view state, applies filters locally with a mirrored pure JS module (`electron/renderer/filter-model.js`), and renders a view bar + filter popover.

**Tech Stack:** Rust (rusqlite, serde_json), vanilla JS Electron renderer, node:test + tsx for TS tests.

**Spec:** `docs/superpowers/specs/2026-12-20-database-filters-and-views-design.md`

## Global Constraints

- TDD mandatory: failing test first, watch it fail for the right reason, minimal code, full suites green, commit per logical change.
- ADR `docs/adr/0017-database-filters-and-views.md` + index row; guide updates in `docs/guide/docs/03-databases.md` and `07-commands.md`; version `0.2.2` in `package.json` and `docs/guide/workspace.json`.
- Do not commit `samples/acme` changes, build artifacts, or `scripts/gen-staffing.mjs` (pre-existing user work).
- Never silently break existing tests (`core/tests/protocol.rs` `VIEW-1` must keep rendering via `view`).

## Review Focus

- A rule on a deleted/missing column must not hide rows (inert rule, both AND and OR groups), and an unknown op in raw AST filters is inert rather than hiding everything.
- Negated ops on NULL/empty fields (`!=`, `not_contains`, `not_in`) must not match empty rows (SQL-like).
- A saved view with `visible_columns` must still return `id`, `page`, `page_icon*` per row so rows stay editable.
- Switching to a saved view, clearing filters, and temporary filters must never double-filter or lose rows (renderer uses `raw: true` and filters locally).
- Locked/readonly databases must reject view writes with the locked/readonly error, while temporary filtering still works in the renderer.

---

### Task 1: Filter evaluator (`core/src/filters.rs`)

**Files:**
- Create: `core/src/filters.rs`
- Modify: `core/src/lib.rs` (add `pub mod filters;`)
- Test: `core/tests/filters.rs`

**Interfaces:**
- Produces: `filters::validate_filter(&Value) -> Result<(), String>`, `filters::matches_filter(row: &Value, filter: &Value, known_fields: &std::collections::HashSet<String>) -> bool`, `filters::is_empty_group(&Value) -> bool`.

- [ ] **Step 1: Write failing Rust tests** in `core/tests/filters.rs` covering: all ops across text/number/bool/set/relation-title values; nested AND/OR groups; empty group true; unknown field inert (AND and OR); unknown op inert; legacy flat rule `{field,op,value}`; negated ops on null -> false; `in []` false / `not_in []` true for non-empty; `is_empty` whitespace-only; `validate_filter` errors for unknown op, bad combinator, depth > 16.
- [ ] **Step 2: Run** `cargo test --manifest-path core/Cargo.toml --test filters` and see it fail (module missing).
- [ ] **Step 3: Implement `filters.rs`** per the spec operator table and rules.
- [ ] **Step 4: Run** the test and confirm pass.
- [ ] **Step 5: Commit** `feat(core): filter tree evaluator (AND/OR groups, SQL-like ops)`.

### Task 2: `table` command filters, views metadata, `active_view_id` persistence

**Files:**
- Modify: `core/src/db.rs` (add `active_view_id TEXT` to `tables` schema + migration; add `table_id TEXT` to `views` schema + migration; `apply_op` "table" upsert handles `active_view_id`; "view" upsert fills `table_id` from `fields.table_id` or `query.ast.source.table_id`; backfill legacy views in `open`).
- Modify: `core/src/create.rs` (`set_view(sync_root, conn, table_id, view_id: Option<&str>) -> Result<Value,String>`; `table_view` includes `active_view_id`; `list_table_views(conn, table_id)`).
- Modify: `core/src/protocol.rs` (`table`: `viewId`, `filter`, `raw` args; `views` `tableId` arg + `table_id`/`query` fields; `execute_ast` accepts `filter` object and uses `filters::matches_filter`; response gains `views`, `active_view_id`; keep `table` projecting `id/page/page_icon*` even with `visible_columns`).
- Test: `core/tests/filters.rs` (extend) or new `core/tests/table_views.rs`.

**Interfaces:**
- Consumes: Task 1 evaluator.
- Produces: `set_view`, `table_view` with `active_view_id`, `single_view` shape `{id, table_id, name, filter, visible_columns, sort}`.

- [ ] **Step 1: Write failing tests**: `table` with `args.filter` filters; `viewId` applies saved filter + visible columns while keeping row ids/page; `args.filter` overrides view filter; `raw: true` returns all rows; `active_view_id` round-trip persisted through fresh replay; `views` returned in `table` sorted by name; `views {tableId}` filters; missing/mismatched `viewId` errors.
- [ ] **Step 2: Run and watch fail.**
- [ ] **Step 3: Implement** schema/migration, `set_view`, `table`/`views`/`execute_ast` changes.
- [ ] **Step 4: Run tests** (including `protocol`, `table`, `rollup_property` tests).
- [ ] **Step 5: Commit.**

### Task 3: View CRUD commands (`upsert_view`, `delete_view`, `set_view`)

**Files:**
- Modify: `core/src/create.rs` (`upsert_view`, `delete_view`), `core/src/protocol.rs` (dispatch, not read-only).
- Test: `core/tests/view_crud.rs`.

**Interfaces:**
- Consumes: Task 2 `set_view` + schema.
- Produces: commands `upsert_view {id?, tableId, name, filter?, visible_columns?, sort?}`, `delete_view {id}`, `set_view {tableId, viewId|null}`.

- [ ] **Step 1: Write failing tests**: create (server-generated `VIEW-hex` id), update, validation errors (empty name, unknown op, deep nesting, bad sort), `upsert_view` writes both `visible_columns_json` and `ast.select`, delete clears `active_view_id` when active, locked DB rejects all three with `database <id> is locked: unlock it first`, readonly rejects, fresh replay sees views; search/fuzzy still finds a filtered-out row and `view` unaffected.
- [ ] **Step 2: Run and watch fail.**
- [ ] **Step 3: Implement** commands using `write_segment_ops` / `write_table_fields_segment` precedent, respect `parent_id`/`section` null pattern in `db.rs`.
- [ ] **Step 4: Run Rust suite.**
- [ ] **Step 5: Commit.**

### Task 4: Renderer filter model (`electron/renderer/filter-model.js` + `.d.ts`)

**Files:**
- Create: `electron/renderer/filter-model.js`, `electron/renderer/filter-model.d.ts`
- Test: `test/filter-model.test.ts`

**Interfaces:**
- Produces: `emptyGroup()`, `emptyRule()`, `normalizeFilter(f)`, `filterIsEmpty(f)`, `countRules(f)`, `describeFilter(f, defs)`, `describeRule(rule, defs)`, `opsForColumn(def)`, `applyFilter(rows, filter, defs)`, `applyViewColumns(rows, columns, defs)`, `effectiveFilter(tableViewState, views)`.

- [ ] **Step 1: Write failing TS tests** covering normalization, counts, descriptions, op list by property type, `applyFilter` parity cases matching the Rust tests (nested AND/OR, sets, relations by title, null negation, empties).
- [ ] **Step 2: Run** `npm run test:ts` and see fail.
- [ ] **Step 3: Implement** the module.
- [ ] **Step 4: Run** `npm run test:ts` and `npm run typecheck`.
- [ ] **Step 5: Commit.**

### Task 5: Renderer view bar + filter popover

**Files:**
- Modify: `electron/renderer/app.js` (`state.tableView`, `loadTable` uses `table` `raw: true`, view bar above `db-sort-bar`, `renderEditableTable` applies effective filter + visible columns, filter popover, rename/delete, clear filters, drag gate check) and `electron/renderer/styles.css` (bar + popover + group styles).
- Test: pure helpers already tested; add any new pure helper to `filter-model.js` with a test in `test/filter-model.test.ts`.

**Interfaces:**
- Consumes: Task 3 commands, Task 4 helpers.

- [x] **Step 1: Add any failing pure-helper test** for new state logic (`effectiveFilter` temp/draft precedence, `applyViewColumns` preserving row metadata) — covered in `test/filter-model.test.ts` Task 4 (ruling: state logic lives in `filter-model.js` and was tested there).
- [ ] **Step 2: Implement UI** per spec section 4: view `<select>`, Filter button + popover editor (AND/OR, add rule/group, per-type ops/inputs, Apply / Apply temporarily / Cancel, name prompt), Clear filters, Rename/Delete, temp badge, drag gate.
- [ ] **Step 3: Verify:** `npm run test:ts`, `npm run typecheck`, `node --check electron/renderer/app.js`.
- [ ] **Step 4: Commit.**

### Task 6: Guide, ADR, version

**Files:**
- Create: `docs/adr/0017-database-filters-and-views.md`; update `docs/adr/README.md`.
- Modify: `docs/guide/docs/03-databases.md`, `docs/guide/docs/07-commands.md`, `docs/guide/workspace.json`, `package.json`.
- Test: `cargo test --manifest-path core/Cargo.toml --test guide_docs`.

- [ ] **Step 1: Write docs/ADR/version.**
- [ ] **Step 2: Run full verification:** `cargo test --manifest-path core/Cargo.toml`, `npm run test:ts`, `npm run typecheck`, `node --check electron/renderer/app.js`, `cargo test --test guide_docs`.
- [ ] **Step 3: Commit.**

---

## Group-by and multi-sort (spec §6)
### Task 7: Core `group_rows` / `sort_rows` + `upsert_view` group_by + `table` groups

**Files:**
- Modify: `core/src/filters.rs` (`sort_rows`, `group_rows`, `validate_group_by`), `core/src/create.rs` (`upsert_view` accepts `group_by`, validates), `core/src/protocol.rs` (`execute_ast` multi-sort; `table` returns `groups`; `list_views`/`views` include `group_by`).
- Test: `core/tests/group_by.rs`

**Interfaces:**
- Produces: `filters::validate_group_by(&Value) -> Result<(), String>`, `filters::group_rows(rows: &[Value], group_by: &Value, defs: &[(String,String)]) -> Vec<Value>` returning `[{key,label,rows}]`, `filters::sort_rows_multi(rows: &mut Vec<Value>, sort: &Value, defs)`.

- [ ] Step 1: Failing tests: distinct text/select grouping with "No value" last; date buckets hour/day/month/year/decade/century; number distinct + range interval; sort within groups (multi-column); validate_group_by errors; `upsert_view` group_by round-trip; `table` returns `groups` when grouped and `sort` applied server-side.
- [ ] Step 2: Run and watch fail.
- [ ] Step 3: Implement.
- [ ] Step 4: Run tests, full Rust suite.
- [ ] Step 5: Commit.

### Task 8: Renderer grouping/sort helpers (`filter-model.js`)

**Files:**
- Modify: `electron/renderer/filter-model.js`, `.d.ts`; Test: `test/filter-model.test.ts`.

- [ ] Step 1: Failing tests: `normalizeGroupBy`, `describeGroupBy`, `groupRows` (text/select, date buckets, number distinct/range, "No value" last, relation/set member grouping), `sortRows` (multi-column within groups, asc/desc, empties last).
- [ ] Step 2: Watch fail.
- [ ] Step 3: Implement mirroring core.
- [ ] Step 4: Run `npm run test:ts` + typecheck.
- [ ] Step 5: Commit.

### Task 9: Renderer view settings popover + grouped table rendering + header sort edits view sort

**Files:**
- Modify: `electron/renderer/app.js`, `electron/renderer/styles.css`.

- [ ] Step 1: Extend `loadTable` state (`groupBy`, `sorts` in `tableView`), `displayTableRows` → grouped sections; render one `db-grid` per group with a headline (`label · n rows`); drag gated; header click with active view edits its sort (`upsert_view`), else session sort; popover gets Sort list + Group by controls (date bucket, number mode/interval).
- [ ] Step 2: `node --check`, `npm run test:ts`, `npm run typecheck`.
- [ ] Step 3: Commit.

### Task 10: Guide/ADR/version for grouping + multi-sort

- [ ] Update `docs/adr/0017-database-filters-and-views.md` (append group_by/multi-sort decision), guide `03-databases.md` + `07-commands.md`, version `0.2.3`.
- [ ] Run `cargo test --test guide_docs`, full suites; commit.

## Group display: hide/unhide groups, hide ungrouped, group order (spec §7)
### Task 11: Core group display fields (`hidden_groups`, `hide_ungrouped`, `group_order`)

- [ ] Tests (`core/tests/group_by.rs`): upsert_view accepts/validates the three fields; `views`/`table.views` expose them; `table` marks hidden groups `hidden: true` and emits groups in `group_order` first; raw still all rows; fresh replay.
- [ ] Implement in `filters.rs` (order/hidden helpers), `create.rs` (`upsert_view`), `protocol.rs` (`list_views`, `table`).
- [ ] Run tests; commit.

### Task 12: Renderer display helpers (`filter-model.js`)

- [ ] Failing tests in `test/filter-model.test.ts`: `normalizeGroupDisplay`, `groupKeyString`, `applyGroupDisplay` (hidden + ungrouped + order), `reorderGroups`.
- [ ] Implement; run TS suite + typecheck; commit.

### Task 13: Renderer UI: bigger headlines/margins, Groups button + overlay, drag-drop order

- [ ] `app.js` + `styles.css`: larger headline, more top margin; Groups button (badge) + popover (checklist, Hide ungrouped toggle, Show all, order list with ⋮⋮ drag); apply via `upsert_view` or temporary state; Clear filters resets; hidden-all message; `node --check`, suites; commit.

### Task 14: Guide/ADR/version (0.2.4)

- [ ] Update ADR-0017, guide `03-databases.md` + `07-commands.md`, version; run guide_docs + full suites; commit.

## Row limit and Load more (spec §8)
### Task 15: Core row_limit setting and table paging

- [x] Failing tests in `core/tests/paging.rs`: set_view_options row_limit (50/200/null/custom/invalid); table_view returns it; table `limit`/`offset` paging after filter/sort; `total`/`loaded`/`has_more`; grouped paging with `group_counts` + `total_rows`; raw default all rows unless limit; fresh replay.
- [x] Implement in `db.rs` (tables.row_limit column + upsert), `create.rs` (set_view_options arg, table_view), `protocol.rs` (paging after execute_ast/group, group_counts).
- [x] Run tests; commit.

### Task 16: Renderer pagination, Load more, Row limit menu

- [x] `state.tablePage`, `loadTable` paging path (raw:false + view/temp args + limit/offset), Load more button appending pages, filter/sort/group change resets to page 1, Row limit submenu in database `⋯` menu, popover preview note; `node --check`, suites; commit.

### Task 17: Guide/ADR/version 0.2.5

- [x] ADR-0018 row limit + load more (or extend ADR-0017), guide `03-databases.md`/`07-commands.md`, version; verify; commit.
