# ADR-0007: Explicit compaction per origin node; quarantine untouched

- **Status:** accepted
- **Date:** 2026-12-19
- **Deciders:** Kasper, implementation agent

## Context

Each mutation is its own tiny segment; `ingest_log` reads every file on each
ingest. Logs grow unbounded. Compaction must never change the state a fresh
replay produces, and must never touch quarantined/malformed files.

## Decision

`compact { min_segments? }` (default 50) → `{ compacted_nodes,
removed_files, created_files }`; implemented in `core/src/compact.rs`.

- Ingest first so the live index reflects every source segment before removal.
- Read only **valid** `*.ndjson` segments (header parses, body sha matches,
  ops parse); invalid files are skipped and left on disk. `quarantine/` is
  never touched.
- Group by `origin_node`; only groups with `>= max(min_segments, 2)` segments
  are collapsed.
- Collect ops, dedupe by `op_id` (first occurrence wins), sort deterministically
  by `(hlc, node_id, op_id)`.
- Emit one `CMP-<ts>-<node>-<rand>.ndjson` segment (body sha recomputed,
  `prev_segment_ids` = the node's previous head if it was in the batch, else
  the lexically last source id).
- Write to a temp file in `log/`, fsync, atomic rename; record the compacted
  segment in `applied_segments` (with `op_count`) **before** deleting source
  segments; update `heads.json` when compacting the local node.
- Invariant: fresh replay before vs after `compact` yields identical `tables`,
  `columns`, `rows`, `edges`, `refs`, `row_field_rollup`.

## Consequences

- Log size stays bounded when explicitly invoked; no scheduler (out of scope).
- Dedupe by `op_id` is safe because ops are idempotent; first occurrence kept
  and identical duplicates dropped.
- Tests: `core/tests/sync_prep.rs` — reduction + replay equality + quarantine
  untouched, dedupe/sort order, below-threshold no-op, compact-before-ingest
  safety.

## Alternatives considered

- **Background/automatic compaction**: deferred per spec; explicit command
  only.
- **Compaction across nodes**: rejected — chain identity is per origin node.
