# ADR-0012: Database relations with a synced reverse column

- **Status:** accepted
- **Date:** 2026-12-20
- **Deciders:** Kasper (project owner), implementation agent

## Context

`edge_ref` columns already pointed at rows/pages (ADR-0004), but a relation
could not target a specific database, had no one-vs-many concept, the Add
column picker showed Relation as disabled, and there was no way to make the
link visible on the linked item. Database-style relations are: pick a related
database, choose one or many, and optionally a reverse column on the related
database ("Projects" on an Employee, "Team" on a Project).

## Decision

A relation is an `edge_ref` column with `config.prop_type: "relation"` and a
`config.relation` block:

```json
{ "prop_type": "relation",
  "relation": { "target_table": "TBL-…", "cardinality": "one" | "many" (default "many"),
                "paired_column": "COL-…" } }
```

- **Two real columns, paired symmetrically.** A reverse column is an ordinary
  `edge_ref` column on the target table whose `config.relation.paired_column`
  points back at the forward column and whose `target_table` points back at
  the source table (and vice versa). No separate `reverse_of` flag.
- **Cardinality is per-column** (`one` | `many`, default `many`); there is no
  automatic inversion. The reverse column defaults to `many`.
- **Creation.** `add_column`/`update_column` accept
  `create_reverse_column`, `reverse_label`, `reverse_key`,
  `reverse_cardinality`. `add_column` validates the config
  (`validate_relation_config`: target table exists, cardinality valid, paired
  column exists / is `edge_ref` / not self / not paired elsewhere / its
  target_table points back), checks the target table lock, and writes the
  forward + reverse column upserts in **one segment**. The default reverse
  key is a slug of the reverse label (`column_key_for`, `_2`, `_3` on
  collision). `add_column` response adds `reverse: {id, table_id, key} | null`.
- **Paired writes.** `set_cell` on an `edge_ref` column computes the member
  delta and, when `config.relation.paired_column` resolves to a live
  `edge_ref` column on a live table, emits mirrored `add_element`/
  `remove_element` ops on the partner row/field for each link change, in the
  **same segment**, with **one `hlc_now()` per logical link change** shared by
  the forward and paired op (distinct links get distinct HLCs). `null`/`[]`
  removes all members on both sides. Self-relations (same table) are allowed
  and do not recurse (the paired op is data only).
- **Cardinality `one`.** The desired member list must have ≤ 1 id; 2+ ids are
  rejected with `relation column '<key>' holds a single item`. Setting a new
  id removes the previous one on both sides. Writing a `one` cell never
  re-writes other rows.
- **Lifecycle.** `update_column` with a partner id pairs the partner's config
  in the same segment; omitting `paired_column` (or `config: null`) unpairs
  the old partner (members stay on both sides); changing `target_table`
  while still paired is rejected (`unpair the relation before changing its
  target database`); `opts.create_reverse_column` creates + pairs the reverse
  column for an existing relation. `delete_column` on a paired column writes
  `del` + a partner upsert removing `paired_column` in one segment, and
  rejects with `locked` if the partner table is locked. `duplicate_column`
  copies a relation config without `paired_column`.
- **Read path.** `table`/`execute_ast` unchanged (resolved titles, raw-id
  fallback). `row_properties` exposes relation columns as `type: "relation"`,
  `value` = raw member ids, `titles` = resolved titles (raw-id fallback);
  non-relation `edge_ref` stays `multi_select` without `titles`.
- **UI.** Relation is enabled in the property type picker; picking it opens
  the relation setup dialog (related database, limit to one item, show on the
  linked item + reverse name/cardinality). **Relation options…** in the column
  menu edits an existing relation. Relation cells in the table and row pages
  show removable title chips with a `+` picker limited to the target database.

## Consequences

- Both sides are first-class columns: table views, queries, filters and
  rollups work on either side using the existing `edges` table (`relation =
  column key`); no schema change.
- A write from either side converges on replay because paired ops share one
  HLC/node.
- Legacy `edge_ref` columns with no `relation` block keep the old behaviour
  (all-refs picker, no cardinality limit, no pairing); a dangling
  `target_table`/`paired_column` (deleted database/column) is inert.
- Row/page deletion leaves dangling members (ADR-0004); UI falls back to the
  raw id.
- Invariants pinned by `core/tests/relation_columns.rs` (18 tests) and
  `test/relation-model.test.ts`: validation, reverse creation in one segment,
  paired forward/reverse writes with shared HLC, unset/remove/re-add,
  one-cardinality replace + 2-id rejection, self-relation, re-ingest/fresh
  replay equality, pair/unpair/delete/duplicate, row_properties relation shape
  with titles + fallback, set_row_property mirroring.

## Alternatives considered

- **One canonical edge with a derived reverse view** — reverse column is not
  stored data (half-real column for sorting/filtering/sync); rejected by the
  owner, who wanted a real second column.
- **Read-only mirrored property on the target** — rejected: the owner wants
  to edit the link from the linked item too.
- **Separate link table** — no schema needed; reusing `row_field_set`/`edges`
  keeps rollups, `refs` resolution and compaction unchanged.

## Update (0.2.37): picker display properties and filter

`config.relation` gains two optional picker fields, validated in
`validate_relation_config`:
- `display_properties`: array of target column keys (strings) to show next
  to each candidate's title in the relation picker (the title is always
  shown). Rejected: `relation display_properties must be an array of column
  keys`.
- `filter`: a filter tree over the target table's columns (same shape and
  validation as view filters, `crate::filters::validate_filter`); only rows
  matching it are offered as candidates (e.g. `soft_delete = false`). Errors
  are prefixed `relation filter: ...`.

The renderer's relation picker loads the target table (`table` with
`raw: true`), applies the filter with `applyFilter` and renders the chosen
properties (`relationDisplayValue`, e.g. `Level: Senior · Title: …`) under
each title; search matches title and the shown values. The relation setup
dialog ("Relation options…"/new relation) edits both: a "Show in picker"
checklist over the target columns and an embedded filter editor
(`renderFilterEditor`, shared with the view filter popover, supporting
AND/OR groups).
