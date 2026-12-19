# Database Relations with a Synced Reverse Column — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a database column link to row(s) of another database (target table + one/many), with an optional real reverse column on the target database that stays in sync on every write from either side.

**Architecture:** Two ordinary `edge_ref` columns tied by config (`relation.target_table`, `relation.cardinality`, `relation.paired_column`, symmetric pairing). `create::set_cell` emits paired `add_element`/`remove_element` ops for the partner column in the same segment, sharing one HLC per link change. Read paths reuse existing `refs`/`edges`/title resolution; `row_properties` adds `type: "relation"` + `titles`. Renderer enables the Relation property type, adds a relation setup dialog, a target-aware ref picker, relation chips in table cells and row pages, and a "Relation options…" column menu.

**Tech Stack:** Rust (rusqlite, serde_json, sha2), vanilla JS Electron renderer (`app.js`, `properties-model.js`), node:test TS tests.

**Spec:** `docs/superpowers/specs/2026-12-20-database-relations-design.md`

## Global Constraints

- TDD is mandatory: failing test first (watch it fail for the right reason), minimal code, full suites green (`cargo test --manifest-path core/Cargo.toml`, `npm run test:ts`, `npm run typecheck`).
- `docs/guide/docs/` must be updated in the same change (protocol/features), `core/tests/guide_docs.rs` must stay green; bump `package.json` and `docs/guide/workspace.json` from `0.1.51` to `0.1.52`.
- Add ADR `docs/adr/0012-database-relations-and-reverse-columns.md` and index row; never delete ADRs.
- Op-log writes only via `create::write_and_ingest` / `create::write_segment_ops`; no computed values (rollups, refs, edges stay derived), only real column/row ops.
- Config shape: `field_type: "edge_ref"`, `config.prop_type: "relation"`, `config.relation: { target_table, cardinality: "one"|"many" (default "many"), paired_column? }`; legacy `{prop_type: "relation"}` without a `relation` block is accepted and behaves as before (all-refs picker, no pairing).
- Paired write HLC rule: one `hlc_now()` per logical link change (add or remove), shared by the forward and paired op; distinct links get distinct HLCs; single segment per `set_cell`.
- Cardinality `one`: desired list must have ≤ 1 id; 2+ ids → error `relation column '<key>' holds a single item`.
- Do not commit `core/target/`, `node_modules/`, `*.sqlite*`, `.baseless/`, `dist/`, or `samples/acme/local`.

## Review Focus

- **Stale legacy data / no relation config:** existing `edge_ref` columns without `config.relation` (or with `target_table` missing/deleted) must keep working — picker offers all refs, no cardinality rejection, no pairing.
- **Deleted target / dangling members:** a target row deleted after linking shows the raw id (or a missing chip) in table and row page, and removing it still works; pairing with a missing/deleted partner column is inert (no panic).
- **Locked workspaces/tables:** read-only workspace, locked source table, locked target table (reverse creation), locked partner table on `delete_column` must all be rejected cleanly.
- **Same HLC paired ops:** re-ingest of the same segment must be a no-op (no duplicate edges/members, no tie-break loss); a fresh index replay must match the live index.
- **`one` relation replacement:** setting a second target on a `one` column removes the old target on both sides; `null`/`[]` clears both sides.
- **Self-relation (same table):** a column paired with a column on the same table must not loop or double-apply; writes still converge.

---

### Task 1: Relation config validation + `add_column` reverse creation

**Files:**
- Modify: `core/src/create.rs` (add `validate_relation_config`, `column_key_for`, change `add_column` signature/body and `update_column` validation)
- Modify: `core/src/protocol.rs:164-176` (forward new args for `add_column`/`update_column`)
- Test: `core/tests/relation_columns.rs` (new)

**Interfaces:**
- Consumes: existing `column_row(conn, column_id) -> Option<(table_id, key, label, field_type, config_json, sort_order)>`, `table_exists_id(conn, table_id)`, `ensure_table_unlocked(conn, table_id)`, `field_type_of`, `write_and_ingest`, `local_op_node`, `rand_hex`, `sha2` helpers in tests.
- Produces:
  - `pub fn add_column(sync_root: &Path, conn: &mut Connection, table_id: &str, key: &str, label: Option<&str>, field_type: Option<&str>, config: Option<&Value>, opts: &Value) -> Result<Value, String>` where `opts` may carry `create_reverse_column: bool`, `reverse_label: string`, `reverse_key: string`, `reverse_cardinality: "one"|"many"`; returns `{id, table_id, key, reverse: {id, table_id, key} | null}` (always includes `reverse`).
  - `pub fn validate_relation_config(cfg: &Value, table_id: &str, self_column_id: Option<&str>, conn: &Connection) -> Result<(), String>`
  - `pub fn column_key_for(name: &str, existing: &[String]) -> String` (slug like renderer `columnKeyFor`: lowercase, non-alnum → `_`, trim `_`, fallback `prop`, `_2`, `_3` suffixes).
  - `update_column` gains optional args via a new `opts: &Value` parameter (same opts for `create_reverse_column`, `reverse_label`, `reverse_key`, `reverse_cardinality`).

- [ ] **Step 1: Write the failing tests** in `core/tests/relation_columns.rs` (helpers `tmp_root`, `call`, `ok`, `setup_two_tables` creating `TBL-emp` (Employees) and `TBL-proj` (Projects) via `create`, and adding rows — mirror `core/tests/row_pages.rs` style):

```rust
#[test]
fn relation_config_validation_rejects_bad_and_accepts_valid() { /* add_column with relation.target_table unknown → Err; cardinality "bogus" → Err; valid {target_table, cardinality:"one"} → Ok and table column_defs carry the config; legacy {prop_type:"relation"} without relation → Ok */ }

#[test]
fn add_column_with_reverse_creates_both_columns_paired_in_one_segment() { /* add_column {field_type:"edge_ref", config:{prop_type:"relation", relation:{target_table: TBL-emp, cardinality:"many"}}, create_reverse_column: true, reverse_label: "Projects"}; response.reverse.id exists, table(TBL-emp) column_defs has the reverse key, both configs have paired_column pointing at each other and symmetric target_table; log segment count increased by 1 with 2 column ops */ }

#[test]
fn add_column_reverse_rejects_locked_target_table() { /* set_locked TBL-emp true → add_column create_reverse_column errors containing "locked" */ }

#[test]
fn add_column_reverse_key_collision_gets_suffix() { /* pre-existing column key "projects" on TBL-emp → reverse key becomes projects_2 */ }
```

- [ ] **Step 2: Run the tests to verify they fail for the right reason** — `cargo test --manifest-path core/Cargo.toml --test relation_columns` → compile error on the new `add_column` arg / missing function or assertion failure; not a typo.

- [ ] **Step 3: Implement** `column_key_for` and `validate_relation_config` in `create.rs`; extend `add_column` to validate config (call `validate_date_config` + `validate_relation_config`) and, when `create_reverse_column` is true, check the target table `ensure_table_unlocked`, compute the reverse key/label, and write one `write_and_ingest` segment with two `column` `upsert` ops (forward `COL-a`, reverse `COL-b`; forward config gets `relation.paired_column = COL-b`, reverse config `{prop_type:"relation", relation:{target_table: <source table_id>, cardinality: reverse_cardinality default "many", paired_column: COL-a}}`). Add `opts: &Value` to `add_column` and update existing call sites (`protocol.rs:106` title heal passes `&json!({})`, `protocol.rs:169` passes `args`, `duplicate_column` at `create.rs:2808` passes `&json!({})`). In `protocol.rs` forward args for `add_column`/`update_column`. Also validate in `update_column` (config `null` allowed; otherwise `validate_date_config` + `validate_relation_config` with `Some(column_id)`; when `opts` has `create_reverse_column: true` on an existing column, create the partner column in the same segment and pair both — same helper as `add_column`).

- [ ] **Step 4: Run tests to verify pass** — `cargo test --manifest-path core/Cargo.toml --test relation_columns` → PASS; then `cargo test --manifest-path core/Cargo.toml` (all existing tests still pass; `add_column` response gained a `reverse` key only).

- [ ] **Step 5: Commit** — `feat(relations): relation config validation and reverse column creation on add_column`.

---

### Task 2: Paired writes in `set_cell` (both directions, cardinality, unset)

**Files:**
- Modify: `core/src/create.rs` (`set_cell`, plus helpers `relation_config_of`, `paired_column_of`, `relation_target_ids`)
- Test: `core/tests/relation_columns.rs` (append)

**Interfaces:**
- Consumes: Task 1 `add_column` with `create_reverse_column`; existing `write_and_ingest`, `hlc_now()`, `row_field_set` query in `set_cell`, `crate::node::node_id`.
- Produces: `set_cell` now:
  - rejects >1 ids for `cardinality: one` columns with `relation column '<key>' holds a single item`;
  - when the column has `config.relation.paired_column` resolving to a live `edge_ref` column on a live table, emits for each logical change `(op, target)` a forward op and a paired op on row `target`/field `p_key`/element `row_id` (paired direction: add/remove mirrored) with the **same `hlc`** (one `hlc_now()` per link), same `node_id`, unique `op_id`s, all in one `write_and_ingest` segment; ordering: for each removed target (sorted): forward remove then paired remove; for each added target (sorted): forward add then paired add.
  - `null`/`[]`/string handling unchanged (string → 1 id; for `one` that's the replace).

- [ ] **Step 1: Write the failing tests** in `core/tests/relation_columns.rs`:

```rust
#[test]
fn set_cell_on_forward_relation_writes_paired_members_and_edges() { /* Projects.team ↔ Employees.projects paired; set_cell(projectRow, "team", ["emp1","emp2"]); query row_field_set/edges: forward has both targets, reverse row emp1/emp2 has member=projectRow; edges forward relation="team" from=projectRow to=empN; edges reverse relation="projects" from=empN to=projectRow; the paired ops share hlc (query log segment lines and compare hlc values) */ }

#[test]
fn removing_and_unsetting_relation_mirrors_both_sides_and_revives_on_readd() { /* set_cell ["emp1","emp2"], then ["emp1"] → emp2 reverse member tombstoned + reverse edge deleted=1; set_cell null → all removed both sides; set_cell ["emp2"] again → live again both sides */ }

#[test]
fn cardinality_one_replaces_previous_target_on_both_sides_and_rejects_two_ids() { /* Projects.client one ↔ Clients.projects; set ["c1"]; then set ["c2"] → forward only c2, c1 reverse member gone, c2 reverse member live; set ["c1","c2"] → Err containing "single item" */ }

#[test]
fn writing_from_the_reverse_column_mirrors_to_the_forward_column() { /* set_cell(empRow, "projects", [projectRow]) → Projects.team has empRow and forward edge exists */ }

#[test]
fn paired_ops_are_idempotent_on_reingest_and_match_fresh_replay() { /* after writes: re-ingest → identical row_field_set live counts and edges; fresh db::open on a new index + ingest → same members both sides (query row_field_set live values) */ }

#[test]
fn self_relation_writes_do_not_loop_or_double_apply() { /* one table TBL-p with a relation column "related" paired with another column "related_by" on the same table; set_cell(r1, "related", [r2]) → r2."related_by" has r1 and the opposite edge exists; forward and reverse members each appear once (count = 1); re-ingest stays identical; clearing removes both */ }
```

- [ ] **Step 2: Run tests → fail** (`cargo test --manifest-path core/Cargo.toml --test relation_columns`) — e.g. reverse side gets no members.

- [ ] **Step 3: Implement** in `set_cell`'s `"set" | "edge_ref" | "ordered_list"` branch: after computing `current`/`new_members` and validating cardinality for `edge_ref` relation configs, build `removed`/`added` sorted lists, resolve pair `(p_table, p_key)` from the column's `config_json` (read `relation` block; partner must exist as non-deleted `edge_ref` column on non-deleted table — otherwise no paired ops; a self-relation pair `(p_table == table_id)` is allowed and simply writes the partner's rows, which are different rows, so no infinite loop — the paired op is data only, `apply_row_fields` does not recurse), emit ops per the rule above. Extract a helper `fn relation_pair(conn, table_id, key) -> Option<(String, String)>` reading the column config via `column_config`/`column_row`.

- [ ] **Step 4: Run tests → pass**; run full `cargo test --manifest-path core/Cargo.toml`.

- [ ] **Step 5: Commit** — `feat(relations): paired relation writes in set_cell with cardinality one`.

---

### Task 3: Column lifecycle — unpair, target change, delete, duplicate, update opts

**Files:**
- Modify: `core/src/create.rs` (`update_column`, `delete_column`, `duplicate_column`)
- Test: `core/tests/relation_columns.rs` (append)

**Interfaces:**
- Consumes: Task 1 `validate_relation_config`, Task 2 pair resolution; `column_row`, `ensure_table_unlocked`, `local_op_node`.
- Produces:
  - `update_column(..., opts: &Value)`: caller passes full `config`; when `config.relation.paired_column` names a column: validate (must be `edge_ref`, on `target_table`, target_table back-points to this table, not paired with a different column) and in the same segment as the column upsert also upsert the partner's config with `relation.paired_column = this column id`, `relation.target_table = this table_id`, `prop_type = "relation"` (keep/`many` cardinality for partner if absent); when the old config was paired and the new config lacks `paired_column` (or `config: null`) → unpair the old partner in the same segment (remove its `paired_column`); changing `target_table` while old pairing exists and is not removed in the same call → Err `"unpair the relation before changing its target database"`; `opts.create_reverse_column: true` on a relation column without a partner → create reverse column on `target_table` (label/key/cardinality from opts) and pair both in one segment.
  - `delete_column(column_id)`: when the column is paired, check partner table lock (`ensure_table_unlocked` → `locked` error), then one segment with `column del` for the column + `column upsert` for partner whose config keeps everything except `relation.paired_column`.
  - `duplicate_column`: strip `relation.paired_column` from the copied config.

- [ ] **Step 1: Write failing tests**:

```rust
#[test]
fn update_column_pairs_unpairs_and_rejects_target_change_while_paired() { /* create unpaired Projects.team (relation to TBL-emp, many) and an edge_ref column Employees.projects; update_column team config with paired_column=empColId → partner config gets paired_column=projectColId + target_table=TBL-proj; then update team config with new target TBL-proj while paired → Err "unpair"; then update team config without paired_column → partner paired_column removed; members preserved on both sides */ }

#[test]
fn update_column_create_reverse_column_pairs_existing_relation() { /* update_column team with {create_reverse_column:true, reverse_label:"Projects"} → new reverse column on TBL-emp paired both ways */ }

#[test]
fn delete_column_unlinks_partner_in_same_segment_and_respects_partner_lock() { /* paired team/projects; delete team → projects still exists, config has no paired_column, target_table kept; with TBL-emp locked delete team → Err "locked" */ }

#[test]
fn duplicate_column_strips_pairing() { /* duplicate team (paired) → new column config relation has target_table/cardinality but no paired_column */ }
```

- [ ] **Step 2: Run → fail.**

- [ ] **Step 3: Implement** the three changes in `create.rs` (shared helper `fn column_config_of(conn, column_id) -> Option<Value>` and `fn ops_replace_column_config(...)`). Update `protocol.rs` `update_column` dispatch to pass `args` as `opts`.

- [ ] **Step 4: Run → pass**; full `cargo test --manifest-path core/Cargo.toml`.

- [ ] **Step 5: Commit** — `feat(relations): pair/unpair/delete/duplicate relation columns`.

---

### Task 4: Read path — `row_properties` relation type and titles; `set_row_property`

**Files:**
- Modify: `core/src/create.rs` (`row_properties`, `set_row_property` unchanged aside from accepting single string via `set_cell` — verify)
- Test: `core/tests/relation_columns.rs` (append)

**Interfaces:**
- Consumes: Task 2 paired writes; existing `crate::db::resolve_ref_title(conn, id, "")`, `row_properties` scalar/set queries.
- Produces: `row_properties` entry for a column with `config.prop_type == "relation"` (or `field_type == "edge_ref"` + relation config) returns `"type": "relation"` (not `"multi_select"`), `"value": [ids…]` (raw id array, sorted as today), `"titles": [resolve_ref_title(id).unwrap_or(id)…]` with same order; `cardinality one` still array (0/1). Non-relation `edge_ref` keeps `"multi_select"` + raw ids (no `titles`). `set_row_property` with `["id"]` or `"id"` writes through `set_cell` and mirrors.

- [ ] **Step 1: Write failing tests**:

```rust
#[test]
fn row_properties_expose_relation_type_ids_and_titles() { /* Projects row page: page(pid).row_properties has team with type "relation", value [emp1, emp2] ids, titles ["Ada","Grace"]; dangling/deleted target id keeps raw id in titles; non-relation edge_ref column remains multi_select without titles */ }

#[test]
fn set_row_property_relation_writes_through_and_mirrors() { /* set_row_property(pageId=projectPage, name="team", value=["emp1"]) → forward + reverse members exist and page row_properties titles updated */ }
```

- [ ] **Step 2: Run → fail.**

- [ ] **Step 3: Implement** in `row_properties`: determine relation-ness from `cfg_ptype` (`"relation"`) or `ftype == "edge_ref"` with `config.relation`; set `ptype` accordingly; when relation, compute `titles`. In `set_row_property` nothing to change if `set_cell` handles arrays/strings (verify; add single-string test).

- [ ] **Step 4: Run → pass**; full Rust suite.

- [ ] **Step 5: Commit** — `feat(relations): row_properties relation type with resolved titles`.

---

### Task 5: TS pure helpers + tests (`relation-model.js`)

**Files:**
- Create: `electron/renderer/relation-model.js`, `electron/renderer/relation-model.d.ts`
- Test: `test/relation-model.test.ts` (new)
- Modify: `electron/renderer/properties-model.js` (relation type: remove `disabled: true` from `PROPERTY_TYPES` relation entry; `columnSpecFor("relation")` stays `{ field_type: "edge_ref", config: { prop_type: "relation" } }`; `rowPropertyEntries` adds `titles` passthrough), `electron/renderer/properties-model.d.ts` (`titles?: string[] | null` on the row entry type)

**Interfaces:**
- Produces:
  - `relationConfig(def) -> { target_table: string|null, cardinality: "one"|"many", paired_column: string|null } | null` (null when `def.config.prop_type !== "relation"` and `def.field_type !== "edge_ref"`; normalises missing cardinality → `"many"`; legacy relation without `relation` block → `{target_table:null, cardinality:"many", paired_column:null}`).
  - `relationTargets(candidates, config) -> candidates` filtered by `candidate.table_id === config.target_table` when `target_table` set, else all; excludes candidates whose `kind !== "row"` when target_table is set.
  - `relationSetValue(currentIds, nextIds, cardinality) -> string[]`: dedupe, `one` → `nextIds.slice(0,1)`, else all.

- [ ] **Step 1: Write failing test** `test/relation-model.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { relationConfig, relationTargets, relationSetValue } from "../electron/renderer/relation-model.js";
import { PROPERTY_TYPES } from "../electron/renderer/properties-model.js";

test("relationConfig normalises config and nulls non-relations", () => { ... });
test("relationTargets filters by target table; legacy returns all", () => { ... });
test("relationSetValue dedupes and clamps one-cardinality to a single id", () => { ... });
test("relation property type is enabled in PROPERTY_TYPES", () => { assert.equal(PROPERTY_TYPES.find(t => t.id === "relation")?.disabled, undefined); });
test("rowPropertyEntries carries relation titles", () => {
  const [e] = rowPropertyEntries([{ id: "COL-1", name: "team", label: "Team", type: "relation", value: ["R1"], titles: ["Ada"], field_type: "edge_ref", config: { prop_type: "relation" }, show: "always" }]);
  assert.deepEqual(e.titles, ["Ada"]);
  assert.equal(e.value[0], "R1");
});
```

- [ ] **Step 2: Run** `npm run test:ts` → fail (module missing / disabled true).

- [ ] **Step 3: Implement** `relation-model.js` (+ `.d.ts`) and update `PROPERTY_TYPES`.

- [ ] **Step 4: Run** `npm run test:ts` and `npm run typecheck` → pass/clean.

- [ ] **Step 5: Commit** — `feat(relations): pure relation model helpers`.

---

### Task 6: Renderer — target-aware ref picker + relation setup dialogs

**Files:**
- Modify: `electron/renderer/app.js` (`refCandidates`, `openRefPicker`, `openAddColumnDialog`, `openChangeColumnTypeDialog`, new `openRelationSetupDialog`, new `openRelationOptionsDialog`, column menu entry "Relation options…")
- Test: covered through pure helpers (Task 5) + existing test patterns; renderer JS checked via `node --check`.

**Interfaces:**
- Consumes: Task 1 `add_column`/`update_column` args (`create_reverse_column`, `reverse_label`, `reverse_key`, `reverse_cardinality`), Task 5 `relationConfig`/`relationTargets`.
- Produces:
  - `refCandidates(tableId = null)` → queries `refs` `WHERE active = 1 AND deleted = 0` + `AND table_id = '<escaped>'` when `tableId` is set.
  - `openRefPicker(anchor, onPick, opts = {})` with `{ tableId, excludeIds: string[], single: bool }`: filtered candidates, excludes already-picked ids, single mode picks on click/Enter and closes.
  - `openRelationSetupDialog({ tableId, columnDef?, onDone })`: form — *Related database* select (databases from `api.request("tables")`), *Limit to one item* checkbox (`cardinality: one`), *Show on the linked item* checkbox (default checked) + reverse property name input (default = current database name) + reverse one checkbox (default unchecked). Save: for a new column → `add_column` with `{tableId, key, label, field_type:"edge_ref", config:{prop_type:"relation", relation:{target_table, cardinality}}, create_reverse_column, reverse_label, reverse_key}`; for an existing column (change type / relation options) → `update_column` with `{columnId, field_type:"edge_ref", config, create_reverse_column, ...}` (no reverse creation when column is already paired; when unchecking "Show on the linked item" send config without `paired_column`).
  - Column menu (`openColumnMenu`): for relation property type add `item("Relation options…", () => openRelationOptionsDialog(def, tableId), { icon: "hub" })` reusing the setup dialog prefilled.
  - `openAddColumnDialog`: when picking `relation`, instead of calling `add_column` directly, open the relation setup dialog (keep name input value as label).
  - `openChangeColumnTypeDialog`: when picking `relation`, open the relation setup dialog for the existing column.

- [ ] **Step 1: (No new node tests needed; pure parts are tested in Task 5.)** Implement `refCandidates`/`openRefPicker` options, relation setup dialog, and wire into add-column / change-type / column-menu.
- [ ] **Step 2: Run** `node --check electron/renderer/app.js` and `npm run test:ts`.
- [ ] **Step 3: Commit** — `feat(relations): relation setup dialog, relation options menu, target-aware ref picker`.

---

### Task 7: Renderer — relation cells (table) and relation properties (row page)

**Files:**
- Modify: `electron/renderer/app.js` (`renderEditableCell` `edge_ref` branch, `setCellMembers`/new `setRelationValue`, `propertyValueElement` add `relation` branch, `openRowPropertyMenu` unaffected)
- (Task 5 already adds the `titles` passthrough to `rowPropertyEntries` and its test.)
- Modify: `electron/renderer/styles.css` (chip remove button `.chip-x`, relation chip missing style)

**Interfaces:**
- Consumes: Task 5 helpers, Task 6 `openRefPicker` opts, Task 4 `row_properties` `titles`; `set_cell`, `set_row_property`.
- Produces:
  - Table cell relation: chips from row resolved values; `cardinality one` shows ≤1 chip; each chip has `×` (calls `set_cell` with remaining ids; `null`/`[]` when none); `+` opens picker with `{ tableId: relation.target_table, excludeIds: currentIds, single: cardinality === "one" }`; current ids read via SQL over `row_field_set` (helper `liveSetMembers(rowId, key)`; `setRelationValue(tableId, rowId, key, mode, id/removedId, cardinality)`).
  - Row page `propertyValueElement` `type === "relation"`: chips from `entry.titles` (fallback raw id; missing style if id not resolvable), `+` picker (target table from `entry.config.relation`), `×` removes, writes via `savePageProperties(pageId, { [name]: ids })` → `set_row_property`.
  - Styles: `.chip-x { margin-left:4px; opacity:.6; cursor:pointer } .chip-x:hover{opacity:1} .chip.missing { ...warn }`.

- [ ] **Step 1: Implement** table cell + row page relation rendering and editing.
- [ ] **Step 2: Run** `node --check electron/renderer/app.js`; `npm run test:ts`; `npm run typecheck`.
- [ ] **Step 3: Commit** — `feat(relations): editable relation chips in table cells and row pages`.

---

### Task 8: Guide, ADR, version bump, verification

**Files:**
- Modify: `docs/guide/docs/03-databases.md` (Relation column creation: target database, one/many, reverse column; Relation options…)
- Modify: `docs/guide/docs/04-relations-rollups.md` (paired relation columns, cardinality, reverse column, rollup from either side)
- Modify: `docs/guide/docs/07-commands.md` (`add_column`/`update_column` relation args, `row_properties` relation shape)
- Create: `docs/adr/0012-database-relations-and-reverse-columns.md` (copy `docs/adr/TEMPLATE.md`; approaches A/B/C, chosen B, config shape, paired-write HLC rule, cardinality rule, delete/duplicate/unpair rulings)
- Modify: `docs/adr/README.md` (index row 0012)
- Modify: `package.json`, `docs/guide/workspace.json` version `0.1.51` → `0.1.52`

- [ ] **Step 1:** Update guide pages + ADR + index + versions.
- [ ] **Step 2:** Run verification: `cargo test --manifest-path core/Cargo.toml` (all green incl. `guide_docs`), `npm run test:ts`, `npm run typecheck`, `node --check electron/renderer/app.js`.
- [ ] **Step 3:** Smoke-run the app against `samples/acme` if a display is available (`BASELESS_ROOT=$(pwd)/samples/acme npm start -- --prod` after `cargo build --release --manifest-path core/Cargo.toml`); if headless, report the commands run and their results honestly.
- [ ] **Step 4: Commit** — `docs(relations): guide, ADR-0012, version 0.1.52`.
