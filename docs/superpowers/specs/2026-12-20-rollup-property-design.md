# Rollup property: pick relation + property, list by default, inline / multi-line — Design

**Date:** 2026-12-20
**Size:** project (core rollup direction + validation, renderer rollup setup dialog, read-only rendering, guide, ADR-0013)
**Deciders:** Kasper (project owner), implementation agent

## Intent

Make **Rollup** a first-class, selectable property type (it is currently a
disabled "soon" stub in the property picker, and the only UI — the column
menu's *Configure rollup…* — is a free-text stub asking for column keys).

A rollup column is a **computed, read-only property** on a row: its value is
computed from properties of the row(s) reached through a relation column.
The user configures it by **picking** (not typing):

1. the **relation property** to source from;
2. **which property** on the related table to read;
3. an **aggregate** — with **`list` as the default**;
4. for `list`, the **display**: **inline** (comma-joined) or **multiple
   lines** (one value per line).

Example: on Tasks, relation `Project` → pick `Project` and its `Budget` →
rollup shows the budget(s); on Projects, rollup can sum `Points` of the Tasks
that point at the project.

## What exists today

- `columns.config.rollup = { relation: <column key>, aggregate:
  count|sum|min|max|avg|list, target_field?: <key> }`; computed values in the
  read-model table `row_field_rollup` (never in the op-log), recomputed on
  ingest whenever a row/column op is present (`db::recompute_all_rollups`).
- **Direction is inbound only**: a rollup on row R aggregates rows that point
  *at* R through `relation` (live `row_field_set` members with
  `field_key = relation` and `value = R`, edges fallback). `relation` is
  looked up by column key across all tables with no table scoping.
- `aggregate_rows` handles `count/sum/min/max/avg/list`; `list` sorts
  numerically-then-string.
- `table`/`execute_ast` project `row_field_rollup` values already (if the
  column has no set members/scalar); `row_properties` reads
  `row_field_rollup` only when `field_type == "rollup"`.
- Renderer: `PROPERTY_TYPES` has `{ id: "rollup", disabled: true }`;
  `propTypeForColumn` does not map `rollup`; `renderEditableCell` has no
  read-only rollup branch; the *Configure rollup…* dialog is free text; a
  rollup column created today is normally `field_type: "scalar"` and shows
  empty/uneditable.
- No validation of `config.rollup` on `add_column`/`update_column`.

## Decisions

### 1. Rollup config shape (`columns.config_json`)

```json
{
  "prop_type": "rollup",
  "rollup": {
    "relation": "project",         // column key of the relation to follow
    "direction": "forward" | "inbound", // optional; inferred when absent
    "target_field": "budget",      // property key on the other table to read
    "aggregate": "list",           // default "list"; or count|sum|min|max|avg
    "display": "inline" | "lines"  // for list; default "inline"
  }
}
```

- **Direction.** `forward`: `relation` is a column on **this** table; the
  rollup reads `target_field` on the live targets of each of this row's
  members in that relation (outbound, follows this row's own link).
  `inbound` (existing behaviour): `relation` is a column key on another
  table pointing at this table; the rollup aggregates that field on the
  live rows that point at this row.
  - **Inference when `direction` is absent**: `forward` only if this table
    has an `edge_ref` column with key `relation` **and** no other table has
    an `edge_ref` column with that key (unambiguous); otherwise `inbound`
    (the existing behaviour — this preserves legacy configs even when a
    same-named non-relation column exists locally). The UI always writes
    `direction` explicitly.
  - **Validation on inference**: when `direction` is absent or `forward`,
    and a local column with key `relation` exists, it must be `edge_ref`
    (else `"rollup relation column must be a relation"`); when `inbound`
    and no other table has an `edge_ref` `relation`, the config is still
    accepted (inert: value null) rather than rejected, so legacy configs
    and deleted-source cases never block an unrelated `update_column` that
    re-sends the stored config (e.g. changing `config.overflow`).
- **Inbound scoping**: the existing query without table scoping stays (a
  rollup aggregates rows that point at this row through any column named
  `relation`; row ids are globally unique). Explicit `direction: "inbound"` /
  no-`direction` legacy configs keep this exact behaviour — no new filter.
- **`target_field`** is the column key on the other end's table (forward:
  the relation's target table; inbound: the table owning `relation`).
  `count` ignores it (allowed empty). For other aggregates it is required
  by validation (a rollup with an agg other than count and no field is
  rejected).
- **`aggregate`** default `"list"` (spec: list is the default for the UI;
  for configs that omit it, `rollup_spec` defaults to `"list"` too — the
  renderer always writes it explicitly). `count` counts linked rows.
- **`display`** only meaningful for `list`: `inline` (default) or `lines`
  (one value per line). Stored on the config; rendering uses it.
- **Column type.** A rollup column is created with `field_type: "rollup"`
  and `config.prop_type: "rollup"`. A pre-existing rollup config on a
  `scalar` column (legacy tests/docs) keeps working for computation; the
  renderer treats any column with `config.rollup` as read-only rollup
  regardless of `field_type` (`rollupConfig(def)` helper).
- **Validation** (`validate_rollup_config`, called from
  `add_column`/`update_column` only when a `config.rollup` object is
  present): `aggregate` ∈ {list,count,sum,min,max,avg}; `display` ∈
  {inline,lines}; `relation` non-empty; `target_field` required unless
  `aggregate == "count"`; `direction` if present ∈ {forward,inbound}; when
  `direction` is absent or `"forward"` and a local column with key
  `relation` exists, it must be `edge_ref` (error `"rollup relation column
  must be a relation"`). `prop_type` is **not** required on the rollup
  config (legacy `{rollup:{...}}` on a scalar column must stay valid).
  Unknown `aggregate` error: `"unknown rollup aggregate '<a>'"`; unknown
  `display`: `"unknown rollup display '<d>'"`.
- **`tables` payload for the picker**: `tables` gains `"columns"` — an array
  of live `column_defs` (`{id, key, label, field_type, config, sort_order}`,
  same shape as `table`'s `column_defs`) for every database. The renderer
  derives the rollup source options and target field options from this one
  payload (no N+1 `table` calls). Documented in the guide
  (`07-commands.md`) and ADR-0013.

### 2. Computation (core, `db.rs`)

- `RollupSpec` gains `direction` and `display` (display is stored, not used
  in computation).
- `parse_rollup_spec(config_json, table_id, conn)` resolves the direction:
  explicit `direction`, else `forward` if `(table_id has column key
  relation)`, else `inbound`. Keep `rollup_spec` (without connection) for
  display/validation helpers, but `recompute_rollups_for_table` must use the
  table scoping.
- **Forward computation** for row R:
  - live members `T = live row_field_set values of (R, relation)` (edges
    fallback if empty — same as inbound);
  - filter to live rows (`rows.deleted = 0`) — the relation's `target_table`
    is implied by the relation column and its members are already target
    ids; dangling ids are dropped;
  - `value = aggregate_rows(conn, &T, &spec)` (unchanged function).
- **Inbound computation** unchanged — the existing query by `field_key =
  relation, value = R` across tables, edges fallback (see Direction).
- `target_scalar` for a `target_field` that is itself a relation/`edge_ref`
  or `set` column: read its live set members (existing behaviour flattens
  set members). Reading a `rollup` target field: read `row_field_rollup`
  when no scalar/set exists (**ruling:** render-compatible rollup-of-rollup
  is supported this way; if a cycle or missing value, returns none).
- Recompute triggers stay as today: ingest with row/column ops recomputes
  all rollups; `snapshot::export` and `table` read the read model.
- `row_properties`: a rollup column (`field_type == "rollup"` or
  `config.rollup` present) returns `type: "rollup"`, `value` = the computed
  value (list → array of values; count/sum/… → scalar; empty list → `[]`,
  sum of nothing → `0`, avg of nothing → `null`), and `config` = the raw
  column config (`config.rollup.display` etc. live there, not a new
  top-level field). `read-only` in UI. `"rollup"` is added to
  `COLUMN_PROPERTY_TYPES` (16 entries).
- `execute_ast`/`table`: already project the value; for a `list` rollup the
  value is an array (the UI joins/breaks lines by `display`). List order is
  the core order (numeric-then-string sort).

### 3. Renderer

- `properties-model.js`: `PROPERTY_TYPES` rollup entry loses `disabled`;
  `columnSpecFor("rollup")` → `{ field_type: "rollup", config: { prop_type:
  "rollup" } }` (fallback only — never used to create a rollup column
  directly; the dialog always sends the full `rollup` block);
  `propTypeForColumn` precedence: **a `config.rollup` object wins**
  (returns `"rollup"`) before the `config.prop_type` branch, so a legacy
  scalar column carrying `config.rollup` is treated as a rollup; then
  `prop_type` (including `"rollup"`), then `field_type` inference.
- New pure helpers (`electron/renderer/rollup-model.js`, tested in
  `test/rollup-model.test.ts`):
  - `rollupConfig(def)` → `{ relation, direction, target_field, aggregate,
    display }` | null (null unless `def.config.rollup` is an object;
    normalises defaults: aggregate `list`, display `inline`, direction null
    when absent);
  - `rollupSources(tableId, tables)` → list of source options for the
    picker, built from `tables` (now each entry has `columns`): this table's
    `edge_ref` columns as `{key, label, direction: "forward", targetTable}`
    and other tables' `edge_ref` columns pointing at this table (their
    `config.relation.target_table === tableId`, or other-candidate when
    unconfigured) as `{key, label, direction: "inbound", targetTable:
    <this table>}`. Deduped by `direction + key + table`;
  - `rollupFieldOptions(source, tables)` → columns of the related table
    (forward: source.targetTable = relation's target table; inbound: the
    table owning the relation column), excluding the rollup's own key/table
    where sensible; `count` ignores it;
  - `formatRollupValue(value, config)` → `{ text, lines: string[] }`:
    list → `lines` = stringified values, `text` = `lines.join(", ")` when
    inline, `lines.join("\n")` when lines; scalar/number → one line;
    `null`/`[]` → `{text: "", lines: []}`; `0` → `"0"`.
- **Rollup setup dialog** (`openRollupDialog(def, tableId)` replaced by a
  picker dialog; `openRollupSetupDialog({ tableId, columnDef?, label?,
  existingKeys?, onDone })` used for a new column):
  - *Relation property* select (options from `rollupSources`);
  - *Property to get* select (options from `rollupFieldOptions`; hidden
    for `count`);
  - *Aggregate* select: **List (default)**, Count, Sum, Min, Max, Avg;
  - *Display* select (only for List): Inline / Multiple lines;
  - Save → `update_column` (existing column) or `add_column` (new column,
    `field_type: "rollup"`, `config: { prop_type: "rollup", rollup: {...} }`)
    always with an explicit `direction`.
  - Column menu **Configure rollup…** opens the picker dialog prefilled.
  - **Routing**: picking **Rollup** in *every* set-type entry point opens
    the rollup setup dialog instead of writing a bare config:
    `openAddColumnDialog`, `openChangeColumnTypeDialog`, the column-menu
    `setType`, and the row-page Edit-property submenu. The page-level
    (frontmatter) `openAddPropertyDialog` is out of scope (it edits page
    properties, not database columns). Changing a column's type away from
    rollup keeps deleting `cfg.rollup` (existing behaviour).
- **Rendering (read-only)**:
  - table cell: `renderEditableCell` — when the column is a rollup
    (`rollupConfig(def)` non-null), render the computed value as read-only
    using `formatRollupValue`: list inline → comma-joined single line; list
    lines → one value per line (`<div>` per line, cell gets a wrapping
    class); numbers/strings → text. No input, no commit; the column's
    overflow setting still applies to inline/ellipsis cells.
  - row page (`propertyValueElement`): `type === "rollup"` (entry.config
    carries the raw column config; use `rollupConfig`/`formatRollupValue`)
    → read-only text, lines as separate `<div>`s, no editor.
- The column header icon/type: `query_stats` (already the rollup icon).

### 4. Guide + ADR + version

- Guide `04-relations-rollups.md`: rollup setup via pickers, directions,
  aggregates (list default), inline / multiple lines, read-only values.
- `03-databases.md` column types ("Formula and Rollup stubs show as soon"
  → only Formula) and the column-menu Rollup line; `02-pages.md` "Rollup are
  shown as soon" line.
- `07-commands.md`: `tables` now includes `columns`; `add_column`/
  `update_column` rollup config shape (direction, aggregate default list,
  display) + validation errors; `row_properties` rollup type.
- ADR `0013-rollup-property-and-display.md` (config shape, forward/inbound
  inference + inbound scoping, list default, inline/lines display, read-only
  rendering, `tables.columns` payload) + index row; note in ADR-0005's
  status line that ADR-0013 extends rollup direction/display (status stays
  accepted).
- Version 0.1.52 → 0.1.53 (`package.json`, `docs/guide/workspace.json`).

## Tests

- Rust `core/tests/rollup_property.rs` (new; existing `rollups.rs` stays
  green):
  1. forward rollup: Tasks.Project → Project.Budget; each Task's rollup
     reads the linked Project's budget; changing the budget updates the
     Task's value; changing the link updates it; empty forward list → `[]`,
     empty forward sum → `0`, empty avg → `null`.
  2. forward rollup over a many relation returns a list of the linked
     rows' values (default aggregate list), in core sort order
     (numeric-then-string).
  3. inbound rollup still works (existing semantics, no `direction`), and an
     inbound config still validates when `direction`/`display`/`prop_type`
     are absent (legacy `rollups.rs` shape).
  4. `aggregate: count/sum/avg/min/max` forward and inbound.
  5. `display: lines|inline` stored and returned in `column_defs`; not used
     in computation.
  6. validation: unknown aggregate / display rejected (exact messages);
     missing target_field for non-count rejected; rollup `relation` naming a
     non-edge_ref column on this table (forward) rejected; `update_column`
     re-sending a legacy rollup config while changing another key (e.g.
     overflow) succeeds; deleting the target column leaves a rollup inert
     (no panic, value null).
  7. row page `row_properties` exposes rollup type + computed value.
  8. `tables` returns `columns` (live column_defs) for every database.
  9. op-log cleanliness: rollup values never written to the log; fresh
     replay equal.
- TS `test/rollup-model.test.ts`: `rollupConfig`, `rollupSources` (with the
  real `tables` shape with `columns`), `rollupFieldOptions`,
  `formatRollupValue` (inline vs lines, empty list, `0`, scalars),
  `propTypeForColumn` precedence for legacy scalar+`config.rollup`, rollup
  property type enabled, `columnSpecFor("rollup")`; check
  `test/properties-model.test.ts` for any "rollup disabled" assertion to
  update.

## Out of scope

- Rollup of a rollup beyond reading a computed target value if trivial.
- Formula columns.
- Direct "relation shows a target field" lookup (a separate idea, not
  requested as the chosen shape).
- Changing existing inbound rollup behaviour/tests.
