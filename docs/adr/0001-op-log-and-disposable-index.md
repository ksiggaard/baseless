# ADR-0001: Op-log is the source of truth; SQLite is disposable

- **Status:** accepted
- **Date:** 2026-12-19
- **Deciders:** Kasper (project owner), implementation agent

## Context

Baseless is a local-first, file-driven database. Data must survive the app
crashing, be human-inspectable, and be diffable/syncable later. Querying and
UI rendering need indexes and joins.

## Decision

- `log/*.ndjson` segments are the source of truth for structured data
  (tables, columns, rows, edges, views, attachments). Each segment is a
  checksummed header line plus one JSON op per line.
- `docs/*.md` files (YAML frontmatter + markdown body) are the source of
  truth for pages. Identity is the required `id` frontmatter key; the filename
  (`<id>.md`) never changes when the title changes.
- SQLite (`local/index.sqlite`) is a **disposable read model** rebuilt from
  the above. It is never synced and may be deleted at any time.
- `.git` / Git LFS are not used for sync between devices.

## Consequences

- Every structured write must go through an op segment; no direct SQL writes
  to tables/rows as the source of truth.
- `ingest_log` must be idempotent and order-independent (HLC ordering, set
  add-wins tombstones) so replaying segments in any order converges.
- Rollups, refs, and any derived data live only in SQLite and may be recomputed.
- Tests pin: conformance replay (TS oracle vs Rust reducer), fresh-replay
  equality, and that no derived values leak into the op-log.

## Alternatives considered

- **SQLite as primary storage**: rejected — not human-editable, not
  sync-friendly, and would make the file format opaque.
- **CRDT library**: not used; the op model is a small hand-rolled LWW +
  add/remove-element set reducer, already conformance-tested.
