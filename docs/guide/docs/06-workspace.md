---
id: DOC-GUIDE-WORKSPACE
title: Workspace & files
order: 6
icon: "material:folder_open"
---
# Workspace & files

A workspace is just a folder. Inside it:

```text
workspace.json        pretty name, readonly flag, version, schema_version
docs/*.md             pages (markdown + YAML frontmatter)
log/*.ndjson          checksummed operation segments (databases)
assets/               content-addressed files (images, covers)
attachments/          uploaded attachment bytes
local/                disposable SQLite index (never synced)
.baseless/            node identity + segment heads (never synced)
```

## `workspace.json`

```json
{ "name": "Acme Research", "readonly": false, "version": "0.1.0", "schema_version": 0, "last_client": "0.1.1" }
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
- `schema_version` — highest workspace database migration version already
  applied (missing = `0`). New builds bundle every migration, so skipping
  app releases still applies all newer migrations in order.

## Database migrations

When a release changes the workspace database format, the latest build
carries the migration(s). On opening a stale workspace that is behind,
Baseless shows a blocking warning before loading it: it tells you the
workspace was last used by an older app version, asks whether to upgrade it,
lists each pending migration and warns that a migration can potentially cause
**data loss**. The dialog offers **Back up workspace** (copies the workspace
next to itself as `<name>-backup-YYYYMMDD-HHMMSS`, skipping the disposable
`local/` index), **Dry run** (applies the migrations to a temporary copy and
leaves the original untouched), **Upgrade workspace** (applies them) and
**Quit Baseless**. If the release has no pending migrations, no warning is
shown. A failed migration stops at the last successful version and can be
retried; a workspace stamped newer than the running app needs a newer
Baseless release. The local `local/` SQLite index is disposable and its
automatic schema updates are not user migrations.

From the command line you can also check/migrate a workspace with
`npm run migrate:workspace -- --root /path/to/workspace` (dry run by default)
or `-- --root /path/to/workspace --apply` (creates a backup first unless
`--no-backup`).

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

The sidebar has three display modes, cycled by `Ctrl/Cmd + Shift + B` (or
`Ctrl/Cmd + \` where the keyboard has a backslash key) or the sidebar button in
the top bar (and remembered per install):

- **Expanded** — the full tree with section headers, labels, drag/drop and
  the resize handle.
- **Compact** — a narrow VS Code–style icon rail with the brand mark (click to
  pin the sidebar expanded), search, new page/database, Library and the
  workspace menu. Below those it shows the **most recently opened pages and
  databases**, newest on top, with 1–5 items depending on the window height;
  below them is a small chevron button. Clicking that button slides the full
  sidebar out as a floating overlay over the rail and content (pages, sections,
  Customize sidebar and all), hiding the rail while open. Clicking outside the
  overlay, choosing a page/database/action in it or pressing `Escape` slides it
  back to the rail. No layout shift.
- **Hidden** — the sidebar is removed entirely to give the main area the full
  window width.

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
(number separators, date/time formats, first day of week), **Themes**
(colors, syntax highlighting, default highlight color, fonts, saved themes),
**Application** (hide the native application menu bar on Linux/Windows),
**Maintenance** (stats, **Optimize database**, **Rebuild search index**) and
**About** (version, updates, credits). Workspace details (name, icon,
read-only, folder, switching and creating workspaces, recent workspaces) live
in the separate **Workspace** view.

- **Themes** (Settings → Themes) is stored on this computer and applies to
  every workspace. **General color scheme** picks the app palette from editor
  favourites (Baseless, One Dark, Dracula, Nord, Tokyo Night, Catppuccin Mocha
  / Latte, Gruvbox Dark, Solarized Dark / Light, Monokai, GitHub Dark / Light,
  Rosé Pine, Everforest Dark, Ayu Mirage, Night Owl). **Code color scheme** independently
  picks the code-block surface and syntax tokens (same familiar roster, plus
  a live code preview). The **Contrast** slider (70%–140%, default 100%) nudges
  text, muted text, borders, accents and syntax tokens away from (or toward)
  the active scheme's background; backgrounds themselves stay fixed.
  **Default highlight color** chooses the color applied
  by the highlight button and plain marks (the ▾ palette still offers all ten
  highlight colors). **Highlight palette** switches between the default hues
  and a **Color-blind friendly** palette (same ten color names — yellow,
  orange, red, pink, purple, blue, cyan, green, gray, brown — but
  Okabe–Ito-inspired hues applied to highlights, text colors and icon colors).
  **Typography** sets the font family and size in pixels
  for Monospace (code blocks, inline code, formulas), Serif and Sans Serif
  (app UI + pages using those view fonts). Font choices are the font families
  actually installed on this system (enumerated via fontconfig `fc-list` on
  Linux, classified into monospace/serif/sans, plus the System defaults); if
  enumeration is unavailable the curated font stacks are shown instead.
  **Save current theme** stores the
  current configuration under a name; saved themes can be loaded or deleted.
  **Return to default** restores the Baseless defaults without removing saved
  themes. Accent buttons (primary/save actions, filter counts, checkmarks)
  pick black or white text automatically with CSS `contrast-color()` so labels
  stay readable on every scheme's accent color.
- **Welcome page theme previews**: when nothing is open, the welcome page shows
  the default **Baseless** theme plus three random themes in small preview
  boxes (always including at least one light theme). Click a preview to switch
  theme instantly; **Theme settings…** jumps directly to Settings → Themes.

- **Hide the application menu bar** (Settings → Application) hides the
  Electron menu bar at the top of the window on Linux and Windows. Press
  `Ctrl/Cmd + Shift + M` to show or hide the menu bar at any time; the
  checkbox and the shortcut update each other. The menu commands stay
  available through their keyboard shortcuts (Ctrl/Cmd+N new page,
  Ctrl/Cmd+P go to page, Ctrl/Cmd+W close tab) and the in-app controls.
  The View menu also has **Zoom In** (`Ctrl/Cmd + =` or `+`), **Zoom Out**
  (`Ctrl/Cmd + -`) and **Reset Zoom** (`Ctrl/Cmd + 0`), stepped 50–300% and
  persisted per install.
  This is a per-install preference (stored outside any workspace, in
  `<userData>/baseless/ui-prefs.json`). On macOS the menu lives in the system
  menu bar, so the option is disabled there.

**Updates** (Settings → About): "Check for updates" asks the GitHub release
feed for a newer version (also checked quietly at startup). On a Linux
**AppImage** and on **macOS** the downloaded build is verified against
`SHA256SUMS.txt` and installed in place: the running AppImage is replaced, or
the macOS `.zip` is extracted, its `com.apple.quarantine` attribute is
cleared and the installed `.app` bundle is replaced; **Restart & update**
relaunches into the new version (the downloaded file stays in
`Downloads/baseless-update/` as a fallback, and **Show in folder** reveals
it). On Windows, or if Baseless cannot replace the running app (for example
it was launched from a read-only macOS disk image or a directory you cannot
write to), the verified download is saved to `Downloads/baseless-update/` —
**Show in folder** reveals it; install it manually to update.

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

## Display scaling and zoom

On Linux Wayland sessions (including Omarchy/Hyprland), Baseless starts with
native Wayland so fractional display scaling from the compositor is honored;
KDE Wayland with NVIDIA stays on X11 for reliability, and
`BASELESS_OZONE_PLATFORM=x11|wayland` overrides the backend. You can also zoom
the interface in-app with `Ctrl/Cmd + =` (zoom in), `Ctrl/Cmd + -` (zoom out)
and `Ctrl/Cmd + 0` (actual size); the same commands are in the **View** menu.
The zoom factor (50–300%) is a per-install preference stored outside workspace
data in `<userData>/baseless/zoom.json`.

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
