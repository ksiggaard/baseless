# Database relations with a synced reverse column — Design

**Date:** 2026-12-20
**Size:** project (core write path + protocol + renderer + guide + ADR)
**Deciders:** Kasper (project owner), implementation agent
**Approach:** B — two real `edge_ref` columns kept in sync on every write
(owner picked B over "one canonical edge + derived reverse", and over a
read-only mirror).

## Intent

Let a database column carry a link to row(s) of **another database** the way
Notion's relation property does:

- **Projects.team** → rows of **Employees** (many team members).
- **Projects.client** → rows of **Clients** (one client).

A relation column is configured with a **target database** and a
**cardinality** (`one` or `many`). The link is also **visible and editable on
the linked item** — a real reverse column on the target database ("Projects"
on an Employee), not just a read-only mirror.

## What exists today

- `edge_ref` columns store target ids in `row_field_set` (same storage as
  `set`) and mirror every live member into `edges` (`EDGE-{row}-{key}-{target}`,
  `relation = <column key>`). `set_cell` diffs members into
  `add_element`/`remove_element` ops; `unset` tombstones every member.
- `refs` is the unified namespace of active rows/pages; `resolve_ref_title`
  resolves a target id to its title (raw id fallback when dangling).
- Rollups aggregate inbound `edges` by `relation = <column key>`.
- The **Add column** / **Change type** picker lists Relation as disabled
  ("soon") even though `columnSpecFor("relation")` maps to `edge_ref`.
- `openRefPicker` lists every active row and page; no target filter, no
  one-vs-many, no reverse side.
- `row_properties` (row page properties) gives `edge_ref` columns type
  `multi_select` and raw member-id arrays as `value`.
- `hlc_now()` has a process-wide monotonic counter (create.rs:42), so two
  `hlc_now()` calls always differ.

## Approaches considered

### A. One canonical edge; reverse column derived at read, writes forward
Reverse column is a computed view over forward edges. Rejected by the owner
(they want a real second column with its own stored data).

### B. Two real `edge_ref` columns kept in sync on every write (chosen)
Both sides are ordinary `edge_ref` columns with their own `row_field_set`
members and `edges` rows, tied by config. `set_cell` emits **paired ops** for
the other side in the same segment.
- Pros: both sides first-class; no schema change; existing edges/rollups/
  table rendering reuse.
- Cons: paired-write helper in `create.rs`; pair consistency rules for
  config changes and deletes (below).

### C. Read-only mirrored property on the target page
Rejected by the owner (they want to edit from the linked item too).

## Decisions

### 1. Column config encoding (`columns.config_json` on disk / in the log)

A relation column is `field_type: "edge_ref"`, `config.prop_type: "relation"`:

```json
{
  "prop_type": "relation",
  "relation": {
    "target_table": "TBL-…",        // database whose rows are targets
    "cardinality": "one" | "many",   // default "many" when absent
    "paired_column": "COL-…"        // optional: id of the partner column
  }
}
```

- **Pairing is symmetric**: forward column `COL-a` has
  `paired_column: COL-b`; reverse column `COL-b` (on `target_table`) has
  `paired_column: COL-a` and `target_table` pointing back at the source
  table. No separate `reverse_of` flag.
- **Cardinality is per-column and independent**; no automatic inversion.
  The relation setup dialog sets forward cardinality (`one`/`many`) and the
  reverse column defaults to `many` (the common Notion case: one client ↔
  many projects → `client` forward is `one`, `projects` reverse is `many`).
  The user may pick either value for the reverse column. A write on a `one`
  column replaces what that cell held (see §3); it never re-writes other
  rows. So a `one` reverse column means "each Employee belongs to at most
  one Project", enforced only when that Employee's cell is written.
- **Legacy**: an `edge_ref` column with `config.prop_type: "relation"` and
  no `relation` block (or no `target_table`) keeps the old behaviour: picker
  offers all rows/pages, no pairing, no cardinality limit.
- **Validation** (`create::validate_relation_config(cfg, table_id, column_id?)`,
  called from `add_column`/`update_column` after `validate_date_config`):
  - `relation` must be an object if present; legacy `{prop_type: relation}`
    allowed;
  - `cardinality` defaults to `"many"`; values other than `one`/`many` are
    rejected;
  - `target_table` (when present) must be an existing non-deleted table;
  - `paired_column` (when present): not self; exists, is `edge_ref` (not
    deleted), lives on `target_table`, its `relation.target_table` equals
    the current column's `table_id`, and it is not already paired with a
    different column (`paired_column` back-pointer must match or be absent);
  - `paired_column` without `target_table` is rejected;
  - self-relations (same table) are allowed; a reverse column on the same
    table is then a separate column on the same table.

### 2. Creating and editing relations (protocol)

`add_column` gains optional args (forwarded by `protocol.rs` to `create`):

```
add_column { tableId, key, label,
             field_type: "edge_ref",
             config: { prop_type: "relation",
                       relation: { target_table, cardinality } },
             create_reverse_column?: bool,   // default false
             reverse_label?: string,         // default = source database name
             reverse_key?: string,           // default = core column_key_for(reverse_label)
             reverse_cardinality?: "one"|"many" }  // default "many"
```

- Response stays `{id, table_id, key}` and **adds** `"reverse": {id,
  table_id, key} | null` (new key only — existing tests asserting `id`
  keep passing; add a test pinning the new key).
- When `create_reverse_column` is true: validate target table is not locked
  (`ensure_table_unlocked` on the target as well as the source), pick
  `reverse_key` (default from the source table's `name`; if it collides with
  a key on the target table, suffix `_2`, `_3`, … like `columnKeyFor`), and
  write **one segment** containing two `column` upsert ops: forward
  `COL-a` and reverse `COL-b` with mutually-paired config.
- `update_column` relation edits: the caller passes the full new `config`
  (`config` already replaces config_json). For pair management:
  - **pair**: pass `config.relation.paired_column = COL-b` on the relation
    column; the core validates (above) and, in the same segment as the
    column upsert, updates `COL-b`'s config to set its own
    `paired_column = COL-a`, `target_table = <source table>`, and
    `prop_type = "relation"`/`field_type` stays `edge_ref` (if `COL-b` was
    not already configured, it is configured now with `cardinality` default
    `many`).
  - **unpair**: pass config without `paired_column` (or `config: null`); the
    core clears `paired_column` on the partner in the same segment. Stored
    members on both sides stay as independent data.
  - **change target_table** while paired: rejected while the paired column
    exists ("unpair first") — simpler and avoids dangling pair config.
  - **clear relation config**: `config: null` clears the column's relation
    metadata (keeps column + members); partner (if any) is unpaired.
- `create_constraint`: a column can be paired with at most one other
  column; `duplicate_column` copies the config verbatim **except** it
  strips `relation.paired_column` from the copy (a duplicate is a new
  unpaired relation to the same target table).
- `delete_column` on a paired column: one segment with the `del` op plus a
  `column` upsert on the partner preserving its config but removing
  `relation.paired_column` (`target_table` kept). The partner table's lock
  is checked too: if locked, `delete_column` is rejected with `locked`.
- Deleting a **database** (cascade or orphan) marks its tables/columns/
  rows deleted as today; partner columns keep `paired_column` pointing at a
  deleted column. Reads treat a missing/deleted partner column as unpaired
  (no paired writes); picker with missing `target_table` falls back to the
  legacy all-refs picker. No explicit unlink ops on database delete.

### 3. Paired writes (the sync rule)

All inside `create::set_cell` for `edge_ref` columns, using one `hlc` per
logical membership change (see below) and a single segment per `set_cell`
call:

1. Compute current live member ids from `row_field_set` and the desired
   list (`null`/`[]` → empty; a bare string → `[s]`; array → ids).
2. **Cardinality `one`**: the desired list must have ≤ 1 id; passing 2+ ids
   is rejected with `"relation column '<key>' holds a single item"`. Setting
   a new single id therefore removes the previous member on both sides (the
   delta in step 3 does the replace). The UI always sends one id or none.
3. `to_remove` = current − desired; `to_add` = desired − current.
4. Resolve the paired column when `config.relation.paired_column` names a
   live `edge_ref` column on a live table (`(p_table, p_key)`); if missing,
   pairing is inert.
5. Build ops: for each removed id `t` (sorted): forward `remove_element
   {field: key, element: t}` on `row_id`; if paired, paired `remove_element
   {field: p_key, element: row_id}` on `t`. For each added id `t` (sorted):
   forward `add_element`; if paired, paired `add_element` on `t` with
   `element: row_id`.
6. **HLC rule**: each *logical link change* (one add or one remove, both
   directions) shares **one** `hlc_now()` value (and the node id); distinct
   links get distinct HLCs (the counter is monotonic). This guarantees no
   `(hlc,node)` tie on the same `(entity, field, element)`, so LWW
   `add_hlc/tomb_hlc` and `entity_state` edge rows converge deterministically
   on replay. Order in the segment: forward ops then paired ops (or paired
   after each forward op), all same `op_id`-unique.
7. If `to_add`/`to_remove` are empty, no segment is written.
8. `unset`/null/[] goes through the same path: desired = empty → all current
   members removed on both sides.
9. Writing from the reverse column is identical: it is just another
   `edge_ref` column with its own `paired_column` → the forward side gets the
   mirrored ops. Re-entrancy is not an issue (ops are plain data; ingest
   applies them to both sides' tables).
10. **Rollups unchanged** (inbound `edges` by column key). Each side has its
    own edges, so a rollup defined on either table works.

### 4. Read path / protocol shapes

- `table`/`execute_ast`: unchanged — relation values are resolved title
  arrays (raw id fallback for missing targets).
- `row_properties` (row page properties): a relation column returns
  `type: "relation"`, `value`: raw member ids `[id, …]` (existing raw-id
  behaviour), **plus** `titles`: `[resolved title or raw id, …]` in the same
  order, for display. Exact entry keys: existing `id, name, label, type,
  value, field_type, config, show` + `titles` only for relation columns.
  For `cardinality: "one"`, `value` is still an array (0 or 1 ids).
- `set_row_property` accepts relation values as an array of ids or a single
  id string (same as `set_cell`); the row page editor sends ids.
- `table`'s `column_defs` already carry `config` → relation config reaches
  the renderer. `tables` lists databases for the target picker (no new
  command).

### 5. Renderer

- `properties-model.js`: remove `disabled` from the `relation` entry in
  `PROPERTY_TYPES`; new pure helpers (tested in `test/relation-model.test.ts`):
  - `relationConfig(def)` → `{ target_table, cardinality, paired_column } | null`
    (normalises: cardinality default `many`; null when no relation block);
  - `relationTargets(candidates, config)` → candidates filtered by
    `table_id === config.target_table` (all for legacy);
  - `relationSetValue(currentIds, nextIds, cardinality)` → array to send:
    for `one`, `nextIds.slice(0,1)`; deduped.
  - `relationDefaultReverseKey(name)`? (core computes the key; renderer just
    suggests the label).
- **Add column → Relation**: after choosing Relation, show the relation
  setup inside the same dialog flow: *Related database* (select from
  `tables`, excluding none — self allowed), *Limit to one item* checkbox
  (`cardinality: one`), *Show on the linked item* checkbox (default on) with
  reverse property name input (default = current database name) and reverse
  `one` checkbox (default off → `many`). Calls `add_column` with
  `create_reverse_column`, `reverse_label`, `reverse_key` (via
  `columnKeyFor(reverse_label, targetKeys)`, reusing the existing retry on
  "already exists" only as a fallback — core also suffixes).
  **Change type → Relation** uses the same setup; it creates an unpaired
  configured relation (target table + cardinality) via `update_column` — the
  reverse column is created from **Relation options…** afterwards.
- **Column menu → Relation options…** (relation columns only): edit target
  database, cardinality, paired column ("Show on the linked item" +
  reverse name, or "Remove from linked item"). No new command: `update_column`
  gains the optional args `{ create_reverse_column, reverse_label,
  reverse_key, reverse_cardinality }` handled like `add_column` (creates the
  reverse column in the same segment and pairs both). "Remove from linked
  item" passes config without `paired_column` and the core unlinks the
  partner.
- **Ref picker**: `openRefPicker(anchor, onPick, { tableId, excludeIds,
  single })`: when `tableId` is set, query `refs` with `WHERE active = 1 AND
  deleted = 0 AND table_id = ?` (legacy: unfiltered); filter out
  `excludeIds`; `single` hides extra selection (pick closes and replaces).
- **Table cell** (`renderEditableCell` for `edge_ref`): chips use resolved
  values from the row; a relation cell with `one` shows at most one chip;
  chips get a hover `×` to remove (via `set_cell` with the remaining ids,
  `[]`/null when none) and the existing `+` opens the picker with
  `tableId = relation.target_table`, `excludeIds = current ids`, `single =
  cardinality === one`. Current ids are read from `row_field_set` via the
  existing `setCellMembers`-style query; `setCellMembers` gains a
  single/replace helper (`setRelationValue`).
- **Row page property editor** (`propertyValueElement`): `relation` branch —
  chips from `entry.titles` (missing → raw id, warn class), `+` picker with
  the column's relation config, remove `×`; writes via
  `savePageProperties` → `set_row_property` with id arrays.
- Row page hidden/visibility logic unchanged (`config.show`).

### 6. Guide + ADR + version

- Guide: `03-databases.md` (creating relation columns, target database,
  one/many, reverse column), `04-relations-rollups.md` (paired relations,
  reverse column, cardinality, rollup from either side), `07-commands.md`
  (`add_column`/`update_column` relation args + semantics, `row_properties`
  relation shape).
- ADR `0012-database-relations-and-reverse-columns.md` (approaches A/B/C,
  chosen B, config shape, paired-write + HLC rule, cardinality rule, delete/
  duplicate/unpair rulings) + index row in `docs/adr/README.md`.
- Version bump `0.1.51` → `0.1.52` in `package.json` and
  `docs/guide/workspace.json`.

## Tests (TDD, written first)

- Rust `core/tests/relation_columns.rs`:
  1. config validation: rejects unknown `target_table`, bad cardinality,
     self/non-edge_ref/already-paired `paired_column`; accepts valid config
     and round-trips it in `table` `column_defs`; legacy `{prop_type:
     relation}` accepted.
  2. `add_column` with `create_reverse_column` creates both columns in one
     segment with mutually-paired config and symmetric target tables
     (`reverse` in response); rejects when target table is locked.
  3. `set_cell` forward relation writes paired members/edges on the target
     side with the same HLC per link; both `row_field_set` and `edges`
     checked on both sides.
  4. remove/unset mirrors on both sides; re-add revives edges.
  5. `cardinality: one`: second target replaces the first on both sides;
     passing 2 ids rejected.
  6. write from the reverse column mirrors to the forward column.
  7. `update_column` pair/unpair/create_reverse_column; `delete_column`
     unlinks the partner in the same segment; `duplicate_column` copies the
     relation but strips `paired_column`.
  8. fresh index replay / re-ingest idempotency of paired ops; op-log
     contains forward + paired ops.
  9. `row_properties` exposes `type: "relation"`, `value` ids, `titles`
     (resolved; raw id fallback for missing target).
  10. `set_row_property` with relation ids writes through and mirrors.
- TS `test/relation-model.test.ts`: `relationConfig`,
  `relationTargets`, `relationSetValue`.

## Out of scope / non-goals

- Arbitrary page targets for a *configured* relation (targets are rows of
  the configured table; legacy unconfigured `edge_ref` keeps all refs).
- 3+ way junctions; dedicated rollup UI over the reverse column (existing
  rollup spec works via either side's edges).
- Sync conflict resolution beyond per-edge LWW (paired ops share HLC/node,
  replay deterministic).
- Changing the rollup spec format.
