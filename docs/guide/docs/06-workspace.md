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

## Workspace menu & the Workspace view

Click the workspace button (icon + name) in the sidebar footer — the whole
row is clickable with a hover background — to open the workspace menu
(positioned to match the button's width):

- **Workspace** — opens the **Workspace** view (a place of its own, separate
  from Settings). It shows the **current workspace** — change its name and
  icon, toggle **read-only**, see the folder path, and **Choose folder…**,
  **New workspace…** or open the **Documentation** — and lists the **other
  workspaces** opened previously on this computer (missing folders are
  hidden; existing-but-broken ones are flagged): click one to switch to it,
  the folder button opens its location in the default file browser, or `×`
  removes it from the list.
- **Settings** — application preferences: **Regional** (number separators,
  date/time formats, first day of week), **Maintenance** (stats, database
  health, **Optimize database**, **Rebuild search index**) and **About**
  (version, updates, credits).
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

## Settings

Settings (workspace menu → **Settings**) is organized in tabs: **Regional**
(number separators, date/time formats, first day of week), **Maintenance**
(stats, **Optimize database**, **Rebuild search index**) and **About**
(version, updates, credits). Workspace details (name, icon, read-only,
folder, switching and creating workspaces, recent workspaces) live in the
separate **Workspace** view.

**Updates** (Settings → About): "Check for updates" asks the GitHub release
feed for a newer version (also checked quietly at startup). On a Linux
**AppImage** the downloaded build is verified against `SHA256SUMS.txt`,
replaces the running AppImage in place and **Restart & update** relaunches
into the new version (the next launch runs it even without restarting). On
macOS/Windows the verified download is saved to `Downloads/baseless-update/`
and **Show in folder** reveals it — run the downloaded installer/dmg to
update.

- **Database health** (top of Maintenance) shows a score gauge and badge —
  **Optimized** (green, ≥ 80), **Needs a tune-up** (amber, ≥ 50) or **Messy**
  (red) — with the score out of 100, the **last optimized** date (in the
  regional date/time format, e.g. "2026-12-20 20:23 · just now", or "Never
  optimized"), a list of issues (never optimized, last optimized N days ago,
  fragmented free pages worth reclaiming) and index size / free pages / WAL
  size. The score drops as time passes since the last optimize and when the
  index has free pages; clicking Optimize refreshes it to 100.
- **Optimize database** runs `PRAGMA optimize`, `ANALYZE` and `VACUUM` on the
  local SQLite index — compacts it and refreshes query-planner statistics.
  The result panel shows size before → after, bytes saved (and % smaller),
  page count before → after, analyzed tables and elapsed time (plus a toast
  with the headline). Workspace files are untouched (works in a read-only
  workspace).
- **Rebuild search index** re-reads every page and database into the search
  cache (`search_docs`); it also happens automatically on ingest, so search
  stays fast without re-reading files on every keystroke. The result panel
  shows entries indexed (pages incl. row pages, databases), indexed text
  size and elapsed time.

## Regional formatting

**Settings → Regional formatting** sets how the workspace displays numbers,
dates and times (stored in `workspace.json` as `regional`):

- **Decimal separator** — `.` (dot) or `,` (comma); switching swaps a
  conflicting thousands separator automatically.
- **Thousands separator** — comma, dot, space or none (e.g. `1,234,567` or
  `1.234.567`).
- **Default date format** — ISO (`2026-12-19`), European (`19/12/2026`), US
  (`12/19/2026`) or human readable (`Dec 19, 2026`).
- **First day of week** — Monday or Sunday.
- **Time format** — 24-hour (`14:05`) or 12-hour (`2:05 PM`).

Number columns can also carry their own display format (column menu →
**Number format…**): decimal places (auto, 0–6), thousands separator on/off,
**Number** or **Percentage (%)** style, and a custom **prefix** and
**suffix** (e.g. `$`, ` DKK`). The format only affects display (list layout
views, formatted values) — stored values are unchanged.
