---
id: DOC-GUIDE-WORKSPACE
title: Workspace & files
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
{ "name": "Acme Research", "readonly": false, "version": "0.1.0", "last_client": "0.1.1" }
```

- `name` — the pretty name shown in the sidebar footer and the workspace
  menu. Missing `workspace.json` falls back to the folder name.
- `readonly: true` — every mutating core command is rejected with a
  `read-only` error. Reads, search, export and ingest still work. This is
  how the bundled **Documentation** workspace is locked.
- `version` — the app/guide version the workspace was initialised with
  (used by the future update check).
- `icon`, `icon_color`, `icon_image` — optional workspace icon (emoji,
  `material:<name>` icon or uploaded image); set from the workspace button
  in the sidebar footer or the settings view.
- `last_client` — the app version that last opened the workspace. A newer
  `last_client` than the running app marks the workspace **broken** for this
  client (a simple check: it can't be opened by an older version).

## Workspace menu

Click the workspace name in the sidebar footer:

- **Settings** — for normal workspaces: rename the workspace, toggle
  read-only, see the folder path and workspace **stats** (pages, databases,
  rows, assets, log segments, node id). The **About** card has a **Credits**
  button that opens the in-app attribution list (libraries and external
  services with their licences; also in `CREDITS.md` in the repository), and
  a quiet **Check for updates** control: the app checks GitHub Releases once
  at startup (silently, skipped offline) and on demand; when a newer version
  exists it offers to download the build for your platform, verifies its
  SHA-256 against the release's `SHA256SUMS.txt`, and reveals it (or opens
  the release page). For the bundled Documentation it shows a read-only note
  instead (no rename/edit).
- **Switch workspace…** — pick from **recent workspaces** (missing folders
  are hidden; existing-but-broken ones are flagged) or **Choose folder…**
  to open any folder.
- **New workspace…** — pick a folder, give it a name; `workspace.json`,
  `docs/` and `log/` are created there and it is opened.
- **Documentation** — open the bundled read-only guide workspace (a copy
  of `docs/guide` kept in sync with the app version).

## Sidebar sections & search

The sidebar header has a **search icon** button (next to the reload workspace
button) that opens the fuzzy finder (also `Ctrl/Cmd+P`) to search pages and
databases; the **reload** button re-scans the workspace files from disk. **Customize sidebar** creates
collapsible custom sections (drag a row or use ↑/↓ to change their order); drag a root-level page or database onto a
section (or its header) to move it there, and drag it onto the Pages header
to put it back. Each section header has a **+** button to create a page or
database directly in it. A section's membership is stored as a hidden
`section` property on the page (frontmatter) or database (`tables.section`);
deleting a section moves its members back into the Pages category, which
only appears while it has content.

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
