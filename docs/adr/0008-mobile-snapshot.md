# ADR-0008: Read-only mobile snapshot: VACUUM INTO + manifest + referenced blobs

- **Status:** accepted
- **Date:** 2026-12-19
- **Deciders:** Kasper, implementation agent

## Context

Mobile clients need a self-contained read-only view without the op-log or
markdown parsing, and without Git/LFS. They fetch files on demand and cache
them locally.

## Decision

`export_snapshot { dest }` → `{ manifest_path, snapshot_path, blob_count,
total_bytes }`; implemented in `core/src/snapshot.rs`.

1. Make the read model current: `ingest_log` + `scan_docs` + rollup recompute.
2. `VACUUM INTO <dest>/snapshot.sqlite` (clean copy incl. `refs`, `edges`,
   `row_field_rollup`, any future FTS5 tables), then force
   `journal_mode = DELETE` on the copy so it is WAL-free and standalone.
   Existing snapshot at `dest` is replaced.
3. Copy **referenced** files from `assets/` (`source: "asset"`) and
   `attachments/` (`source: "attachment"`) into
   `blobs/<sha[:2]>/<sha><ext>`, deduped by sha256. References are collected
   from `docs/*.md` text, table `cover`/`icon_image`, `attachments.relative_path`,
   and row scalar/set values. Orphans are skipped.
4. Write `manifest.json`:
   `schema_version: 1`, `created_at`, `highest_hlc` (max over
   `entity_state.last_hlc` and row-field HLC columns; `null` if none),
   `snapshot_file`, `snapshot_sha256`, `snapshot_bytes`,
   `blobs [{sha256, path, bytes, source}]`.

Compression (`zstd`) and encryption (`age`) are wrapper concerns outside the
core (documented pipeline: `zstd -T0 -9 export/snapshot.sqlite -o
export/snapshot.sqlite.zst` then `age -r <pubkey> -o
snapshot.sqlite.zst.age snapshot.sqlite.zst`).

## Consequences

- Snapshot is readable with only `sqlite3` + `manifest.json` + `blobs/`.
- `total_bytes` in the response = snapshot bytes + blob bytes.
- Orphan GC / LRU caching are client-side and out of core scope.
- Tests: `core/tests/snapshot.rs` — manifest/sha/integrity/dedup/readable
  refs+rollups without log/docs, missing-dest error + nested dirs + empty
  workspace, repeatable export, orphan exclusion.

## Alternatives considered

- **Copy all files in assets/ and attachments/**: simpler but bloats exports
  with orphans; spec says "referenced", so reference filtering chosen.
- **Unify `attachments/` and `assets/` on disk**: out of scope for v1; export
  handles both trees.
