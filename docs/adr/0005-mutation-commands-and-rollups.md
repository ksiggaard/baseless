# ADR-0005: Database mutations are command→ops; rollups are read-model-only

- **Status:** accepted (rollup direction/display extended by ADR-0013)
- **Date:** 2026-12-19
- **Deciders:** Kasper, implementation agent

## Context

The UI could create and read databases but not edit columns, rows, or cells.
Separately, rollups (aggregate values over a relation) are wanted, but the
op-log must not contain derived values — replay and diffs must stay pure.

## Decision

**Mutations.** New protocol commands in `protocol.rs`, implemented in
`create.rs`, each appending one short op segment via a shared
`write_and_ingest(sync_root, conn, ops)` helper and immediately ingesting:

| Command | Effect |
|---|---|
| `add_column {tableId, key, label?, field_type?, config?}` | `COL-<hex>` column upsert; rejects duplicate key / unknown table |
| `update_column {columnId, label?, field_type?, config?}` | column upsert; `config: null` clears |
| `delete_column {columnId}` | column `del` op |
| `add_row {tableId, fields?}` | `ROW-<hex>` row upsert (`table_id` always set) |
| `delete_row {rowId}` | row `del` op |
| `set_cell {rowId, key, value}` | scalar: upsert with `field_hlcs` (or `unset` for null); set/edge_ref/ordered_list: diff against live members → `remove_element`/`add_element` ops |

`table` responses include `column_defs` (`id, key, label, field_type,
config`) and each row's `id` so the renderer can address columns/rows. Rows
project `id` alongside column-label keys (outside `columns`).

**Rollups.** A rollup is a column whose `config_json` carries
`{"rollup": {"relation": "<edge_ref column key>", "aggregate":
"count"|"sum"|"min"|"max"|"avg"|"list", "target_field"?: "<key>"}}`.
- Definitions are written through `update_column`/`add_column` (op-log).
- Computed values live only in read-model table
  `row_field_rollup(row_id, overlay, field_key, value_json, computed_at)`,
  recomputed on `ingest` whenever a row/column op is present and any rollup
  exists (`recompute_all_rollups`, or per table). Never written to `log/`.
- **Relation direction:** a rollup on row R aggregates rows that point *at*
  R through the relation field (incoming live `row_field_set` members where
  `value = R.id`, mirrored by `edges` `to_id = R.id`); deleted/dangling
  targets are ignored.
- `list` results are sorted numerically-then-string for deterministic output
  independent of member-id hash order.
- `execute_ast` projects rollup values from `row_field_rollup`.

## Consequences

- Every UI edit is a small immutable segment; no direct index mutation paths.
- Rollup recompute is currently a full pass whenever a row/column op lands;
  acceptable at current scale, may become per-affected-column later.
- Tests: `core/tests/mutations.rs` (9), `core/tests/rollups.rs` (3, incl.
  op-log cleanliness and fresh-replay equality).

## Alternatives considered

- **Incremental rollup deltas on each op**: rejected — drift-prone with
  set tombstones/unset/delete; full recompute is correct by construction.
- **Store rollup values in `row_field_scalar`**: rejected — would leak
  derived data into op-log replay.
