# ADR-0006: Per-install node identity, segment chaining, segment_id-keyed applied_segments

- **Status:** accepted
- **Date:** 2026-12-19
- **Deciders:** Kasper, implementation agent

## Context

Prep for future multi-device sync: segments were stamped `node_id: "local"`,
`prev_segment_ids: []`, and `applied_segments` was keyed by `sha256` (which
breaks once compaction rewrites bodies/checksums).

## Decision

**Node identity.** `<sync_root>/.baseless/node.json` holds
`{"node_id": "<32 hex chars>", "created_at": "<UTC>"}`. Generated once from 16
random bytes (`core/src/node.rs`), cached in-process per sync root. Never
synced. All op `node_id`s, segment `origin_node`s, and segment filenames use
it: `<ts_ms>-<node_id>-<rand>.ndjson`; no new file or op says `"local"`.

**Chaining.** `<sync_root>/.baseless/heads.json` maps `origin_node -> last
segment_id`. `write_segment_ops_returning` sets
`prev_segment_ids: [last]` (or `[]`), and updates `heads.json` atomically
(temp file + fsync + rename).

**applied_segments.** Re-keyed by `segment_id`:
`(segment_id PK, origin_node, sha256, op_count, applied_at)`. Legacy
sha-keyed tables are migrated in place on `db::open`. Ingest:
- same `segment_id` + same sha → skipped;
- same `segment_id` + different sha → file quarantined with reason
  `segment_id_conflict:different sha256` and a warning; not applied;
- otherwise the segment is applied and recorded with `op_count = ops.len()`.

## Consequences

- Sync can later diff per-node chains; segment identity survives compaction.
- `.baseless/` is local-only (added to `.gitignore`).
- Tests: `core/tests/sync_prep.rs` — node json creation/reuse, no `"local"`,
  chaining + heads, applied_segments PK/op_count, skip vs quarantine.

## Alternatives considered

- **Key applied_segments by (segment_id, sha256)**: still ambiguous for
  same-id different-body; rejected.
- **Random `node_id` per process**: heads chaining would break; persisted file
  + cache chosen.
