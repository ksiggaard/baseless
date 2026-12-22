---
id: DOC-GUIDE-ARCHITECTURE
title: Architecture
order: 8
icon: "material:account_tree"
---
# Architecture

```text
electron/         Electron shell: main process spawns the core, preload bridge
  main.js         window, IPC (workspace, assets, links), bundled guide copy
  renderer/       vanilla-JS UI (app.js) + small pure modules
core/             Rust core: the load-bearing asset
  src/reducer.rs  in-memory reference reducer (pure, commutative)
  src/db.rs       SQLite materializer + schema + ingest
  src/create.rs   write paths, pages, mutation commands, locks
  src/frontmatter.rs  YAML frontmatter parse/emit (yaml-rust2)
  src/node.rs     per-install node id + segment heads
  src/compact.rs  explicit log compaction
  src/snapshot.rs read-only mobile snapshot export
  src/workspace.rs workspace.json meta + read-only flag
  src/migrations.rs versioned workspace database migrations
  src/protocol.rs NDJSON dispatch + read-only/overlay gates
src/core/         TypeScript conformance oracle (reducer) — not production
test/             node:test tests (renderer helpers + reducer oracle)
docs/guide/       this guide (bundled read-only workspace)
docs/adr/         architecture decision records
```

## Sources of truth

- `log/*.ndjson` — structured entities (databases, rows, edges, views).
- `docs/*.md` — pages (markdown + frontmatter).
- Everything else (`local/index.sqlite`, `refs`, `row_field_rollup`) is a
  **disposable read model** rebuilt from the files. `refs`, `edges` and
  rollups are never written into the operation log as computed values.

## Concurrency model

Operations carry an HLC timestamp and a node id; scalars resolve
last-writer-wins by `(hlc, node_id)`, sets are add-wins against tombstones.
Segment `prev_segment_ids` chain a node's writes; `applied_segments` is keyed
by `segment_id`.

## Read-only & locks

- `workspace.json` `readonly: true` gates every mutating command in
  `protocol.rs::dispatch`.
- `locked` on a page (frontmatter) or database (`tables.locked`) is checked
  in `create.rs` before mutations; `set_locked` toggles it.

## Working agreement

`docs/how-we-work.md` explains TDD, ADRs (`docs/adr/`) and the maintenance
rule: any change to commands, file formats, UI features or locking rules
must update this guide in `docs/guide` in the same change (a Rust test
checks that the command reference covers every protocol command).
