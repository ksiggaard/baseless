# ADR-0013: Rollup property: direction, list default, inline / multi-line display

- **Status:** accepted
- **Date:** 2026-12-20
- **Deciders:** Kasper (project owner), implementation agent

## Context

Rollups existed as a read-model feature (ADR-0005): a `config.rollup = {
relation, aggregate, target_field }` on a column, computed into
`row_field_rollup` on ingest. But the engine only aggregated **inbound**
(rows pointing at this row), `relation` was looked up by column key
unscoped, the property picker showed Rollup as a disabled "soon" stub, the
only UI was a free-text dialog asking for column keys, and rollup cells
were not rendered as read-only computed values.

The owner asked for a selectable Rollup property configured by **picking**
the relation property to source from and the property to get; **List** as
the default aggregate; and for lists an **inline** or **multiple lines**
display.

## Decision

**Config shape** (`columns.config_json`):

```json
{ "prop_type": "rollup",
  "rollup": { "relation": "project", "direction": "forward"|"inbound",
              "target_field": "budget", "aggregate": "list"|"count"|"sum"|"min"|"max"|"avg",
              "display": "inline"|"lines" } }
```

- **Direction.** `forward`: `relation` is an `edge_ref` column on this table;
  the rollup reads `target_field` on the live targets of this row's members
  in that relation. `inbound` (legacy): `relation` names a column key on
  other tables pointing at this row; the rollup aggregates that field on the
  live rows pointing here. When `direction` is absent, `db::parse_rollup_spec`
  infers `forward` only if this table has an `edge_ref` column of that key
  and no other table does; otherwise `inbound` (existing behaviour). The UI
  always writes `direction` explicitly.
- **Aggregate** defaults to `list`. `count` ignores `target_field`; other
  aggregates require it. **Display** (`inline` default, or `lines`) applies to
  `list` and is stored on the config; computation is unaffected.
- **Validation** (`create::validate_rollup_config` on `add_column`/
  `update_column` when a `rollup` object is present): unknown aggregate
  `"unknown rollup aggregate '<a>'"`, unknown display `"unknown rollup display
  '<d>'"`, unknown direction `"unknown rollup direction '<x>'"`, empty
  relation `"rollup relation is required"`, missing target_field for non-count
  `"rollup target_field is required"`, forward relation naming a non-`edge_ref`
  local column `"rollup relation column must be a relation"`. `prop_type` is
  not required (legacy scalar columns with `config.rollup` stay valid); a
  rollup whose relation/target no longer resolves is inert (value null),
  never an error.
- **Columns and storage.** New rollup columns use `field_type: "rollup"`
  (`"rollup"` added to `COLUMN_PROPERTY_TYPES`); a legacy scalar column with
  a `config.rollup` still computes and is treated as a rollup by
  `propTypeForColumn` (the `config.rollup` check precedes `prop_type`).
  Computed values stay in the read-model table `row_field_rollup` only.
  `target_scalar` reads `row_field_rollup` when no scalar/set value exists
  (rollup-of-rollup reads a computed target value).
- **`tables` payload** gains `columns` (live `column_defs` per database) so
  the renderer builds the picker sources and target-field lists from one
  payload; `row_properties` reports rollup columns as `type: "rollup"` with
  the computed value.
- **UI.** Rollup is enabled in the property type picker. Picking it (Add
  column, Add property on a row page, Change type, column-menu setType,
  row-page Edit property) or **Configure rollup…** opens a dialog: *Relation
  property* (this table's forward relations + inbound relations from other
  tables), *Property to get* (related table's columns, hidden for count),
  *Aggregate* (List default), *Display* (Inline / Multiple lines). Rollup
  cells and row-page properties render read-only: list inline (comma-joined)
  or one value per line (`display: lines`); empty list renders empty, sum of
  nothing is `0`, avg of nothing is null.

## Consequences

- Existing inbound rollup configs and tests (`core/tests/rollups.rs`,
  `guide_docs`) keep working unchanged (inference falls back to inbound).
- A forward rollup on a table reads the linked row's property directly;
  edits to links or target values recompute on ingest.
- `rollupSources` skips forward `edge_ref` columns without a configured
  `target_table` (no related table to pick fields from).
- Invariants pinned by `core/tests/rollup_property.rs` (forward/inbound,
  list default and ordering, count/sum/avg/min/max, set target field,
  dangling targets, inferred direction, validation messages, legacy compat,
  `tables.columns`, `row_properties` rollup type) and
  `test/rollup-model.test.ts` (helpers, display formatting, type precedence).

## Alternatives considered

- **Keep the free-text stub and only enable the type** — rejected: the
  owner asked to pick relation + property from lists.
- **Require explicit `direction` always** — rejected: legacy configs and
  existing tests have none; inference keeps them working.
- **Direct relation lookup (relation chip shows a target field without a
  column)** — considered and not chosen; the rollup column is the standard
  shape and reuses the existing engine.
- **Enforce cardinality on rollups** — not applicable; the aggregate handles
  any number of linked rows.
