# ADR-0004: Unified `refs` table and `edges` materialization for `edge_ref`

- **Status:** accepted
- **Date:** 2026-12-19
- **Deciders:** Kasper, implementation agent

## Context

Relations need to target both database rows and `.md` pages. Before this
change there was no shared lookup: `doc_ref` holds pages and `rows` holds rows,
and the `edges` table + `edge_ref` field type existed only as scaffolding
(`edge_ref` columns were stored exactly like `set` members).

## Decision

- New SQLite table `refs`, keyed `PRIMARY KEY (entity_id, overlay)` to match
  every other table in `db.rs` (future overlays don't collide):
  `entity_id, overlay, entity_type, kind ('page'|'row'), table_id, title,
  active, deleted, last_hlc, last_node`.
  - `scan_docs` refreshes active page refs from `doc_ref` winners.
  - row apply upserts row refs (`active=1`) and soft-marks them
    `deleted=1, active=0` on a `del` op.
  - row titles: inline `title`/`name` from upsert fields, else resolved lazily
    from the row's scalar `title`/`name` column (or its first scalar string
    column) in `db::resolve_ref_title`.
- `edge_ref` fields keep storing member ids in `row_field_set` (same storage
  as `set`) **and** additionally mirror into `edges`:
  - deterministic edge id `EDGE-{row_id}-{field_key}-{target}` makes replay
    idempotent;
  - `apply_edge_add` / `apply_edge_del` are LWW by `(hlc, node_id)` via
    `entity_state`, matching row field semantics;
  - `upsert` with array values, `add_element`, `remove_element`, and `unset`
    all sync the edge.
- Table/`execute_ast` rendering resolves `edge_ref` members to target titles
  via `resolve_ref_title`, falling back to the raw id for dangling/deleted
  targets ("Missing reference" in the UI is the raw id fallback).
- Field-type resolution in `apply_row_fields` uses the first definition
  (`ORDER BY rowid LIMIT 1`) and falls back to array→`set` so replay order
  cannot change semantics.

## Consequences

- Relations can point to pages and rows; dangling targets are allowed (no FK
  constraint) and handled gracefully at read time.
- Deleting a row/page does not delete inbound edges; they resolve as missing.
- Tests: `core/tests/relations.rs` (5 tests) pin `refs` shape, overlay PK,
  delete handling, edge add/remove/re-add, title resolution, idempotent
  re-ingest.

## Alternatives considered

- **Separate page_ref/row_ref tables**: extra joins and no shared picker
  query; rejected in favour of one `refs` namespace.
- **FK constraints**: would reject dangling targets from concurrent/offline
  writers; soft resolution chosen.
