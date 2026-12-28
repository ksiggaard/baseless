# ADR-0084: Throw-away extended databases bound to a source database

- **Status:** accepted
- **Date:** 2026-12-27
- **Deciders:** Baseless maintainers

## Context

Teams often want a yearly or campaign-specific set of extra properties on an
existing database without changing the source database's schema or values.
For example, an **Employees** database stays the single source of truth for
people, while **Performance Review 2025** and **Performance Review 2026** each
add their own review fields (performance descriptor, growth potential, impact
of loss, retention risk). The annual reviews share the employee rows and must
stay disposable, independent siblings.

A copied/synced database would duplicate row identities, drift when the source
changes, and make deletion ambiguous. We need one canonical row set with
extension-owned schema and values stored outside the source schema.

## Decision

### Model and storage

- An **extension** is a `tables` row with non-empty `source_table_id` pointing
  at its source table. Source and extension rows are both persisted as table
  `upsert` fields (`source_table_id`); `db::open` migrates older SQLite indexes
  by adding the column. Extension creation also sets `parent_id` to the source
  so the sidebar nests it under the source. `overlay` is untouched.
- An extension shares the source's row set: its rows are the source table's
  `rows` (same `ROW-*` ids and row pages), ordered by the source's row order.
  It never creates its own row identities or row pages.
- Extension-owned columns live in `columns` with `table_id = extension_id`.
  Source columns are read through from the source table and are read-only in
  the extension.
- Extension-owned values are row ops on the canonical source row id, stored
  under qualified field keys `__ext__/<extension_id>/<local_key>`. Existing op
  types (`upsert`, `unset`, `add_element`, `remove_element`, `del`) and
  reducers/sync are unchanged. The `__ext__/` prefix is reserved for all
  user-visible column keys.
- At most one level: an extension cannot itself be extended. Multiple named
  sibling extensions of the same source are supported and fully isolated
  (their columns and qualified values are keyed by extension id).
- Extra columns do not initially support `formula` or `rollup` types/configs
  and do not create reverse relation columns; relation targets pointing at an
  extension are rejected. Normal relation targets from extensions are allowed.
  These limits keep computed read models and paired writes on source tables
  unambiguous and can be lifted later.

### Collision rules

- Reject any column key beginning with `__ext__/` on every table.
- Reject an extension column key or label that collides (key exact; label
  case-insensitive/trimmed) with a live source column.
- Reject a source column key or label that collides with any live extension
  column of that source.
- `apply_row_fields` resolves a qualified key's field type from the extension
  column named in `__ext__/<id>/<key>`, so set/edge_ref/ordered_list ops work
  in any segment replay order.

### Reads and mutations

- `table`, `view`, `execute_ast`, `views`, `tables`, `table_column_defs`, and
  row counts treat an extension as "source columns + extension columns" over
  the source rows. Source column defs in an extension response carry
  `read_only: true`/`inherited: true`; extension defs carry `read_only: false`.
  Labels stay a stable display key because collisions are rejected.
- Read-through shows source row additions, edits and deletions immediately.
- `add_column`/`update_column`/`delete_column` work on extension columns;
  extension guards enforce the limits above.
- `add_row` with an extension `tableId` creates a canonical source row (and
  source row page); known extension-column fields are routed to qualified keys,
  other fields initialise source cells. The result reports the source
  `table_id`.
- `set_cell` accepts optional `tableId`. With an extension id, a local
  extension-column key is qualified for storage; writing an inherited source
  column through an extension is rejected as read-only. Raw `__ext__/` keys are
  rejected from public mutations.
- `move_row` reorders the shared source row order and accepts optional
  `tableId` for extension lock checks.
- `delete_row` accepts optional `tableId` and `confirm`. Deleting from an
  extension context, or deleting a source row that has extension data across
  siblings, returns `{needs_confirmation: true, row_id, table_id, extensions?}`
  without deleting unless `confirm: true`. Confirmed deletion removes the one
  canonical source row (so all siblings lose it). Existing source deletes of
  rows without extension data keep their previous result shape.
- `delete_element` on an extension (database) discards it: tombstone its extra
  values, delete its columns, delete its views, then delete its table. Source
  rows/columns/values are untouched and sibling extensions are unaffected.
  Discarding is not available to a locked extension. Deleting a source
  database discards all its live extensions (even in orphan mode) so no
  orphaned extension metadata/values remain.
- A source/extension lock blocks mutations through the locked table; source
  and extension locks both block merge.

### Merge (explicit escape hatch)

- `merge_extension { extensionId, dryRun? }` moves an extension into its source.
  Locks block merge. It rejects collisions with source columns/labels.
- `dryRun: true` returns a preview (`extension_id`, `source_table_id`,
  `dry_run: true`, `can_merge`, `columns`, `conflicts`, value/row counts)
  without writing anything.
- Actual merge writes one op segment in order: move extension column defs to
  source with the same column ids, copy live qualified values into plain source
  keys (scalar/set/edge_ref/ordered_list), tombstone the qualified values,
  delete the extension's views and delete the extension table (the moved column
  entities now belong to the source and must not be deleted).

## Consequences

- Positive: source databases stay pristine; annual extensions are cheap,
  isolated siblings; row identity is unambiguous and deletion has one meaning;
  ops remain compatible with existing reducers, snapshots and compaction.
- Negative / costs: extension columns carry qualified keys in the op-log and
  need extension-aware read/write paths; source and extension namespaces must
  stay collision-free; row pages show source properties only (extension cells
  are edited in the extension table view); search indexing and formula/rollup
  relations do not yet traverse extensions.
- Invariants pinned by `core/tests/extensions.rs`: extension reads source rows;
  source schema/values stay clean; sibling isolation; warnings on row delete;
  discard removes only extension state; merge is previewable/reversible by
  declining the dry run and preserves column ids/values.

## Alternatives considered

- **Copy/sync the source database**: duplicates row ids, drifts, and makes row
  deletion and merge ambiguous. Rejected.
- **Store extension columns/values in page frontmatter**: breaks relational
  queries/views and violates ADR-0001/0005 read-model boundaries. Rejected.
- **Reuse `overlay` for extensions**: overlays are reserved for writable
  branching and have composite-key semantics tied to entire entities; an
  extension is a first-class table with shared rows, not an overlay. Rejected.
- **Separate extension tables with copied rows**: loses canonical identity and
  automatic source change propagation. Rejected.
