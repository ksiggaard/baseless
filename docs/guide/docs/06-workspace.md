---
id: DOC-GUIDE-WORKSPACE
title: Workspace & files
parent: DOC-GUIDE-WELCOME
order: 6
icon: "material:folder_open"
---
# Workspace & files

A workspace is just a folder. Inside it:

```text
workspace.json        pretty name, readonly flag, version
docs/*.md             pages (markdown + YAML frontmatter)
log/*.ndjson          checksummed operation segments (databases)
assets/               content-addressed files (images, covers)
attachments/          uploaded attachment bytes
local/                disposable SQLite index (never synced)
.baseless/            node identity + segment heads (never synced)
```

## `workspace.json`

```json
{ "name": "Acme Research", "readonly": false, "version": "0.1.0" }
```

- `name` — the pretty name shown in the sidebar footer and the workspace
  menu. Missing `workspace.json` falls back to the folder name.
- `readonly: true` — every mutating core command is rejected with a
  `read-only` error. Reads, search, export and ingest still work. This is
  how the bundled **Documentation** workspace is locked.
- `version` — the app/guide version the workspace was initialised with
  (used by the future update check).

## Workspace menu

Click the workspace name in the sidebar footer:

- **Settings** — workspace folder, name and about info.
- **Switch workspace…** — open any folder as the workspace.
- **New workspace…** — pick a folder, give it a name; `workspace.json`,
  `docs/` and `log/` are created there and it is opened.
- **Documentation** — open the bundled read-only guide workspace (a copy
  of `docs/guide` kept in sync with the app version).

## Locking

- **Whole workspace**: `readonly: true` in `workspace.json`.
- **One page**: `locked: true` frontmatter (page `⋯` menu → Lock page).
- **One database**: `locked` column via `set_locked` (database `⋯` menu →
  Lock database).

Locks are per element; children of a locked page stay editable. A locked
element still allows `set_locked` (unlock), reads, search and duplication
(copies are unlocked). Every other mutation is rejected by the core with an
error mentioning `locked`.

## Operation log

Each database edit writes an immutable NDJSON segment: a header line
(`segment_id`, `origin_node`, `created_at`, `prev_segment_ids`, `sha256`)
and one JSON operation per line. Operations are HLC-ordered and commute, so
segments can be ingested in any order. `compact` collapses a node's
segments into one `CMP-*` segment; `export_snapshot` produces a read-only
mobile snapshot (`manifest.json`, `snapshot.sqlite`, referenced `blobs/`).
