# Rollup Property Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Rollup a real, selectable property type configured by picking a relation property + a property to get, defaulting to List with an Inline / Multiple-lines display, rendered read-only.

**Architecture:** Extend the existing read-model rollup engine: `RollupSpec` gains `direction` (forward/inbound, inferred) and `display`; `recompute_rollups_for_table` branches on direction; config validation and a `tables.columns` payload feed a picker-based renderer dialog. Rollup columns get `field_type: "rollup"` and render read-only via a pure `rollup-model.js`.

**Tech Stack:** Rust (rusqlite, serde_json), vanilla-JS Electron renderer (`app.js`, `properties-model.js`, new `rollup-model.js`), node:test TS tests.

**Spec:** `docs/superpowers/specs/2026-12-20-rollup-property-design.md`

## Global Constraints

- TDD mandatory: failing test first, watched fail for the right reason; full suites green (`cargo test --manifest-path core/Cargo.toml`, `npm run test:ts`, `npm run typecheck`, `node --check electron/renderer/app.js`).
- Update `docs/guide/docs/` in the same change (guide_docs test must stay green); bump `package.json` and `docs/guide/workspace.json` `0.1.52` → `0.1.53`; ADR `docs/adr/0013-rollup-property-and-display.md` + index row.
- Config shape: `{"prop_type":"rollup","rollup":{"relation":"<key>","direction"?: "forward"|"inbound","target_field"?: "<key>","aggregate"?: "list"(default)|"count"|"sum"|"min"|"max"|"avg","display"?: "inline"(default)|"lines"}}`.
- Direction inference when `direction` absent: `forward` only if this table has an `edge_ref` column with key `relation` AND no other table has an `edge_ref` column with that key; otherwise `inbound` (legacy behaviour, unscoped inbound query unchanged).
- Validation errors (exact): `"unknown rollup aggregate '<a>'"`, `"unknown rollup display '<d>'"`, `"rollup relation column must be a relation"`, `"rollup target_field is required"`, `"rollup relation is required"`, `"unknown rollup direction '<x>'"`. `prop_type` is NOT required on a rollup config; a rollup whose relation/target no longer resolves is inert (value null), never an error.
- Legacy inbound rollup configs (scalar column, `config.rollup` with no direction/display/prop_type) must keep computing and validating.
- Existing inbound rollup behaviour/tests (`core/tests/rollups.rs`, `guide_docs.rs`) stay green unchanged.
- Read-only rollup rendering; list default; empty list `[]`, sum of nothing `0`, avg of nothing `null`; list order is core order (numeric-then-string).
- Do not commit `core/target/`, `node_modules/`, `*.sqlite*`, `.baseless/`, `dist/`, `samples/acme/local`, or the pre-existing uncommitted `samples/acme` files.

## Review Focus

- **Legacy config re-sent while editing another setting:** `update_column` sending a stored rollup config with no `direction`/`display`/`prop_type` (e.g. changing overflow) must still succeed.
- **Relation/target deleted:** a rollup whose relation or target field was deleted renders null, no panic, and can still be edited.
- **Forward vs inbound key collision:** a forward rollup configured on a table where another table has an edge_ref of the same key behaves per the inference rule.
- **Empty results:** list with no links → `[]` (renders empty), sum with no links → `0` (renders "0"), avg with no links → `null`.
- **One-cardinality forward relation:** a `one` relation yields a one-element list / single value from the linked row.
- **Rollup over a relation/set target field:** target_field that is a `set`/`edge_ref` column flattens its live members.

---

### Task 1: Core rollup direction + display (`db.rs`)

**Files:**
- Modify: `core/src/db.rs` (`RollupSpec`, new `parse_rollup_spec(config_json, table_id, conn)`, `recompute_rollups_for_table` forward/inbound branches, `target_scalar` rollup fallback)
- Test: `core/tests/rollup_property.rs` (new)

**Interfaces:**
- Consumes: existing `aggregate_rows(conn, &[String], &RollupSpec)`, `row_field_set`, `edges`, `rows`, `columns`, `row_field_rollup`.
- Produces:
  - `pub struct RollupSpec { pub relation: String, pub direction: String /* "forward"|"inbound" */, pub aggregate: String, pub target_field: Option<String>, pub display: String }`
  - `pub fn rollup_spec(config_json: Option<&str>) -> Option<RollupSpec>` keeps working (direction `""`/absent, display `"inline"`, aggregate default `"list"`).
  - `pub fn parse_rollup_spec(config_json: Option<&str>, table_id: &str, conn: &Connection) -> Option<RollupSpec>` resolves direction: explicit `direction` if `forward|inbound`; else `forward` if `table_id` has an `edge_ref` column `relation` and no other table has an `edge_ref` column of that key; else `inbound`.
  - `pub fn validate_rollup_config(cfg: &Value, table_id: &str, conn: &Connection) -> Result<(), String>` in `create.rs` (Task 2) — this task adds the `db.rs` parse + compute.
  - `recompute_rollups_for_table` uses `parse_rollup_spec`: `forward` reads live `row_field_set` values of `(row_id, relation)` (edges fallback), filters live rows, `aggregate_rows`; `inbound` uses the existing query unchanged. `target_scalar` falls back to `row_field_rollup` value when no scalar/set exists.

- [ ] **Step 1: Write failing tests** in `core/tests/rollup_property.rs` (helpers like `core/tests/rollups.rs`: `tmp_root`, `call`, `ok`, `table`, `row_by_id`). Setup: Employees/Projects-style workspace: `Projects` table (rows p1/p2, scalar `budget` 5000/3000, scalar `title`), `Tasks` table with relation `project` → Projects (config `{prop_type:"relation", relation:{target_table: projects, cardinality:"many"}}`) and a rollup column `budget` (`add_column {tableId: tasks, key: "project_budget", label: "Budget", field_type: "rollup", config: {prop_type: "rollup", rollup: {relation: "project", direction: "forward", target_field: "budget", aggregate: "list", display: "inline"}}}`); add rows t1 (project=[p1]), t2 (project=[p2]), t3 (project=[]).

```rust
#[test]
fn forward_rollup_reads_the_linked_rows_property() { /* t1.project_budget == [5000]; t2 == [3000]; t3 == []; set p1.budget=7000 → t1 == [7000]; set t1.project=[p2] → t1 == [3000]; empty forward sum → 0 and avg → null (configure sum and avg rollups) */ }

#[test]
fn forward_rollup_many_returns_list_in_core_sort_order() { /* t1 linked to p1(5000) and p2(3000) → [3000, 5000] numeric-then-string */ }

#[test]
fn inbound_rollup_legacy_config_still_works() { /* Projects.total scalar column with config {"rollup":{"relation":"project","aggregate":"sum","target_field":"budget"}} (no direction/display/prop_type, as rollups.rs does) → totals 5000/3000 and follow edits */ }

#[test]
fn forward_rollup_count_sum_avg_min_max() { /* on Tasks with project → p1,p2: count=2, sum=8000, avg=4000, min=3000, max=5000 for t1 linked to both */ }

#[test]
fn rollup_over_a_set_target_field_flattens_members_and_dangling_targets_are_ignored() { /* target_field that is a set column: list flattens; deleted target row dropped */ }

#[test]
fn forward_rollup_inferred_when_direction_absent_and_unambiguous() { /* rollup config without direction on Tasks (local edge_ref project, no other table has edge_ref project) → forward semantics; with another table also having an edge_ref 'project' → inbound semantics */ }
```

- [ ] **Step 2: Run tests → fail** — `cargo test --manifest-path core/Cargo.toml --test rollup_property` → forward rollups empty / missing field.

- [ ] **Step 3: Implement** `db.rs`: extend `RollupSpec` with `direction`/`display`; default aggregate `"list"` in `rollup_spec`; add `parse_rollup_spec` with the inference rule; in `recompute_rollups_for_table` branch on `spec.direction` (forward: read this row's live members in `row_field_set` `field_key = relation`, edges fallback; filter live `rows`; `aggregate_rows`; inbound: existing code); `target_scalar`: after set lookup is empty, query `row_field_rollup` `value_json` for `(row_id, key)`.

- [ ] **Step 4: Run → pass**; full `cargo test --manifest-path core/Cargo.toml` (rollups.rs + guide_docs still green).

- [ ] **Step 5: Commit** — `feat(rollup): forward/inbound rollup direction, list default, display field`.

---

### Task 2: Core validation, `tables.columns`, `row_properties` rollup type (`create.rs`, `protocol.rs`)

**Files:**
- Modify: `core/src/create.rs` (`validate_rollup_config`; call from `add_column`/`update_column`; `COLUMN_PROPERTY_TYPES` + `"rollup"`; `row_properties` rollup type)
- Modify: `core/src/protocol.rs` (`tables` includes `columns`)
- Test: `core/tests/rollup_property.rs` (append)

**Interfaces:**
- Consumes: Task 1 `parse_rollup_spec`; existing `column_row`, `field_type_of`, `table_column_defs`.
- Produces:
  - `pub fn validate_rollup_config(cfg: &Value, table_id: &str, conn: &Connection) -> Result<(), String>` — errors exactly per Global Constraints; no-op when `cfg.rollup` absent/null.
  - `tables` response entries gain `"columns": column_defs_of_table` (live `column_defs` array, same shape as `table`).
  - `row_properties`: a column with `field_type == "rollup"` OR `config.rollup` object returns `type: "rollup"`, `value` from `row_field_rollup` (array for list, scalar otherwise; null when absent), `config` raw column config. `COLUMN_PROPERTY_TYPES` includes `"rollup"`.

- [ ] **Step 1: Write failing tests**:

```rust
#[test]
fn rollup_config_validation_and_legacy_compat() { /* unknown aggregate → Err "unknown rollup aggregate 'bogus'"; unknown display → Err "unknown rollup display 'weird'"; forward rollup naming a non-edge_ref local column → Err "rollup relation column must be a relation"; non-count without target_field → Err "rollup target_field is required"; empty relation → Err "rollup relation is required"; legacy {"rollup":{"relation":"project","aggregate":"sum","target_field":"budget"}} accepted; update_column changing config.overflow while re-sending a legacy rollup config succeeds */ }

#[test]
fn tables_lists_each_databases_columns() { /* tables → each table has columns array with key/label/field_type/config incl. relation config */ }

#[test]
fn row_properties_expose_rollup_type_and_computed_value() { /* page(pid) for a Task row: project_budget type "rollup", value [5000]; config.rollup.display "inline"; legacy scalar rollup column also type "rollup" */ }
```

- [ ] **Step 2: Run → fail.**

- [ ] **Step 3: Implement**: `validate_rollup_config` in `create.rs` called from `add_column` (before write) and `update_column` (when config is an object; `null` allowed); add `"rollup"` to `COLUMN_PROPERTY_TYPES`; `row_properties` rollup detection + value; `protocol.rs` `tables` add `columns` via a helper (reuse `table_column_defs`-like query per table).

- [ ] **Step 4: Run → pass**; full suite.

- [ ] **Step 5: Commit** — `feat(rollup): rollup config validation, tables.columns, row_properties rollup type`.

---

### Task 3: TS pure helpers (`rollup-model.js`, `properties-model.js`)

**Files:**
- Create: `electron/renderer/rollup-model.js`, `electron/renderer/rollup-model.d.ts`
- Modify: `electron/renderer/properties-model.js` (`PROPERTY_TYPES` rollup enabled; `columnSpecFor("rollup")`; `propTypeForColumn` precedence) + `.d.ts`
- Test: `test/rollup-model.test.ts` (new)

**Interfaces:**
- Produces:
  - `rollupConfig(def) -> { relation: string, direction: "forward"|"inbound"|null, target_field: string|null, aggregate: "list"|"count"|"sum"|"min"|"max"|"avg", display: "inline"|"lines" } | null` (null unless `def.config.rollup` is an object; aggregate default `"list"`, display default `"inline"`).
  - `rollupSources(tableId, tables) -> Source[]` where `Source = { key, label, direction: "forward"|"inbound", targetTable: string|null, tableId: string }`; `tables` entries `{id, name, columns: column_defs[]}` (Task 2). Forward = `tableId`'s `edge_ref` columns (targetTable = `column.config.relation.target_table` or null). Inbound = other tables' `edge_ref` columns whose `config.relation.target_table === tableId`, with `targetTable = other table id`. Dedupe by `direction+tableId+key`.
  - `rollupFieldOptions(source, tables) -> Array<{key, label, field_type}>` — columns of the related table: forward → `tables` entry `id === source.targetTable`; inbound → `id === source.tableId`; excludes nothing (caller may hide for count).
  - `formatRollupValue(value, config) -> { text: string, lines: string[] }` — list: lines = `value.map(String)`, text = `lines.join(config.display === "lines" ? "\n" : ", ")`; scalar/number → `{text: String(value), lines: [String(value)]}`; null → `{text:"", lines:[]}`; `0` → `{text:"0", lines:["0"]}`; `[]` → `{text:"", lines:[]}`.
  - `properties-model.js`: `PROPERTY_TYPES` rollup `disabled` removed; `columnSpecFor("rollup")` → `{ field_type: "rollup", config: { prop_type: "rollup" } }`; `propTypeForColumn(def)` returns `"rollup"` when `config.rollup` is an object FIRST (before `prop_type` branch), then `prop_type` (incl. `"rollup"`), then field_type inference.

- [ ] **Step 1: Write failing tests** `test/rollup-model.test.ts` (with concrete configs from the spec; test `propTypeForColumn({field_type:"scalar", config:{prop_type:"text", rollup:{relation:"x", aggregate:"sum"}}}) === "rollup"`; `rollupSources` with a real tables shape; `formatRollupValue` inline vs lines, empty list, 0, scalar; rollup enabled in `PROPERTY_TYPES`; `columnSpecFor("rollup")`).
- [ ] **Step 2: Run** `npm run test:ts` → fail (module missing, rollup disabled).
- [ ] **Step 3: Implement** `rollup-model.js` (+ `.d.ts`) and `properties-model.js` changes; check `test/properties-model.test.ts` for "rollup disabled" assertions and update.
- [ ] **Step 4: Run** `npm run test:ts`, `npm run typecheck` → pass/clean.
- [ ] **Step 5: Commit** — `feat(rollup): pure rollup model helpers and rollup property type enabled`.

---

### Task 4: Renderer — rollup setup dialog + routing

**Files:**
- Modify: `electron/renderer/app.js` (`openRollupDialog` rewritten as picker dialog; new `openRollupSetupDialog`; route Rollup from `openAddColumnDialog`, `openChangeColumnTypeDialog`, column-menu `setType`, row-page Edit-property submenu; column menu Configure rollup… keeps working)
- Modify: `electron/renderer/styles.css` if needed (`.form-hint`/`.form-label` already exist)

**Interfaces:**
- Consumes: Task 2 `tables.columns`, Task 3 `rollupSources`/`rollupFieldOptions`; `add_column`/`update_column` `{field_type:"rollup", config:{prop_type:"rollup", rollup:{...}}}` with explicit `direction`.
- Produces: `openRollupSetupDialog({ tableId, columnDef = null, label = "", existingKeys = [], onDone = null, onClose = null })`; `openRollupDialog(def, tableId)` = `openRollupSetupDialog({tableId, columnDef: def, onDone: reloadTable})`.
  - *Relation property* select (sources), *Property to get* select (fields of source's related table, hidden when aggregate count), *Aggregate* select (List default, Count, Sum, Min, Max, Avg), *Display* select (Inline default / Multiple lines, shown only for List), error line, Cancel/Save(`Create rollup` for new).
  - Save: existing column → `update_column {columnId, field_type:"rollup", config:{...(def.config||{}), prop_type:"rollup", rollup}}`; new → `add_column {tableId, key: columnKeyFor(label, existingKeys), label, field_type:"rollup", config:{prop_type:"rollup", rollup}}` with the existing key-collision retry.
  - Column menu **Configure rollup…** stays visible for rollup/other columns, opens the dialog (only meaningful when at least one relation source exists; otherwise show a toast "Add a relation column first").

- [ ] **Step 1: Implement** the dialog + routing (no new node tests; pure parts tested in Task 3).
- [ ] **Step 2: Run** `node --check electron/renderer/app.js`; `npm run test:ts`; `npm run typecheck`.
- [ ] **Step 3: Commit** — `feat(rollup): rollup setup dialog with relation/property/aggregate/display pickers`.

---

### Task 5: Renderer — read-only rollup rendering (table cells + row pages)

**Files:**
- Modify: `electron/renderer/app.js` (`renderEditableCell` rollup branch; `propertyValueElement` `type === "rollup"` branch)
- Modify: `electron/renderer/styles.css` (`.rollup-cell-lines` / line styling)
- Test: pure `formatRollupValue` covered in Task 3; renderer check via `node --check`.

**Interfaces:**
- Consumes: Task 3 `rollupConfig`/`formatRollupValue`; `entry.config` raw column config from `row_properties`.
- Produces: in `renderEditableCell` (before the editable branches, after the read-only block) if `rollupConfig(def)` non-null: render read-only — `formatRollupValue(val, cfg)`; if `cfg.display === "lines"` (and aggregate list) render each line in its own `<div class="rollup-line">` inside a wrapping container, else single text node; no input/commit. In `propertyValueElement`, `type === "rollup"`: read-only text from `formatRollupValue(value, rollupConfig(entry) || {display:"inline"})`, lines as separate `<div>`s, no editor.

- [ ] **Step 1: Implement** both rendering branches + styles.
- [ ] **Step 2: Run** `node --check electron/renderer/app.js`; `npm run test:ts`; `npm run typecheck`.
- [ ] **Step 3: Commit** — `feat(rollup): read-only rollup rendering with inline / multi-line list display`.

---

### Task 6: Guide, ADR-0013, version, verification

**Files:**
- Modify: `docs/guide/docs/04-relations-rollups.md`, `03-databases.md` (rollup picker, types, no longer "soon"), `02-pages.md` (rollup no longer "soon"), `07-commands.md` (`tables.columns`, rollup config shape + validation errors, `row_properties` rollup type)
- Create: `docs/adr/0013-rollup-property-and-display.md` + index row in `docs/adr/README.md`; note in `0005-mutation-commands-and-rollups.md` status line
- Modify: `package.json`, `docs/guide/workspace.json` → `0.1.53`

- [ ] **Step 1:** Update guide + ADR + versions.
- [ ] **Step 2:** Verify: `cargo test --manifest-path core/Cargo.toml` (green incl. `guide_docs`), `npm run test:ts`, `npm run typecheck`, `node --check electron/renderer/app.js`; rebuild release core and smoke-run the app against `samples/acme` if a display is available.
- [ ] **Step 3: Commit** — `docs(rollup): guide, ADR-0013, version 0.1.53`.
