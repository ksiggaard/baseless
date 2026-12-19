# ADR-0002: Non-empty overlays rejected at the write boundary until branching exists

- **Status:** accepted
- **Date:** 2026-12-19
- **Deciders:** Kasper, implementation agent

## Context

Every table in SQLite carries an `overlay` column with composite keys
`(id, overlay)`, and the reducer keys state by `(entity_id, overlay)`. The
read/write paths filtered `overlay = ''` everywhere, so a non-empty overlay
written through the protocol would silently land in a dimension reads never
see. Overlays are reserved for future branching/forking.

## Decision

- Only the default overlay `''` is writable today.
- `protocol.rs::is_read_only(cmd)` lists read-only commands (`ping`, `ingest`,
  `query`, `view`, `tables`, `views`, `table`, `sidebar`, `page`, `search`,
  `export_snapshot`); every mutating command rejects a non-empty `overlay`
  argument with an explicit error.
- `ingest` still accepts overlay-tagged ops: the reducer already keys on
  overlay and is conformance-tested with it, so gating happens only at the
  local write boundary.
- Documented in the module doc of `core/src/db.rs`.

## Consequences

- No silent writes into an invisible overlay dimension.
- Threading a real overlay through reads/writes is deferred to whenever
  branching is built (it will touch ~15 query sites in `db.rs`/`protocol.rs`/
  `create.rs`).
- Tests: `mutating_commands_reject_non_empty_overlay`,
  `ingest_still_accepts_overlay_tagged_ops` in `core/tests/protocol.rs`.

## Alternatives considered

- **Thread overlay through all reads now**: larger diff and API change with
  no current consumer; deferred.
- **Leave as-is**: would make overlay writes silently invisible.
