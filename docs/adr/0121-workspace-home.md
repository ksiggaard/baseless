# ADR-0121: Dynamic Workspace Home space

- **Status:** accepted
- **Date:** 2026-12-29
- **Deciders:** Kasper (project owner)
- **Extends:** ADR-0009 (workspace.json meta), ADR-0066 (overall calendar)

## Context

The Ideas Board asked for a configurable, non-editable **Home** space that
welcomes users to a workspace with a live overview: recently opened/edited
pages, databases, drawings and slides; workspace-size insights; database
entries with dates today, recently or in the near future; and pages/database
rows pinned by right-click. It must remain dynamic (not a Markdown page) and
be configured from workspace settings.

## Decision

- Store Home configuration in `workspace.json` under `home`:
  `{enabled, show_recent, show_dates, show_insights, show_pinned, pinned}`.
  Home defaults to off; section toggles default true. `pinned` is a
  de-duplicated array of `{kind: "page"|"database"|"row", id, table_id?}`.
  `workspace_info` exposes the normalized config and a new
  `workspace_set_home` command applies validated partial updates (workspace
  meta command, allowed in read-only workspaces like other workspace settings).
- Add a pure `electron/renderer/home-model.js` that normalizes config, toggles
  pins, classifies page subtypes, and builds the Home model:
  - **Recent:** merge per-workspace locally stored open activity with library
    `updated_at` timestamps; label each item Page/Database/Drawing/Slides and
    Opened/Edited, newest first.
  - **Upcoming dates:** reuse the Overall calendar date discovery/event stream
    across all databases and keep events covering today or within 7 days past
    to 14 days future, with Today/Tomorrow/In N days labels and recurring
    occurrence handling.
  - **Pinned:** resolve page/database pins from the Library and row pins from
    live table data (title, container database, row page target); missing
    targets are skipped.
  - **Insights:** pages, databases, database pages, columns, drawings, slides
    and media file count/bytes from workspace stats.
- Renderer adds `renderHomeView` as a dynamic selection (`kind: "home"`, not
  directly editable) with a welcoming hero, quick actions, pinned cards,
  recent cards, upcoming-date list and insight tiles. When enabled, Home
  appears in the expanded and compact sidebars, opens as the initial view of
  the workspace, and can be opened from the Super tool menu. Workspace
  settings → This workspace exposes the enable/section toggles and pinned
  list.
- Right-click menus on sidebar pages/databases and on database rows (table,
  list and board card menus) toggle **Pin to Home** / **Unpin from Home**.

## Consequences

- Positive: a warm, useful landing space derived from live workspace data;
  no extra Markdown file or sync conflicts; pins and config sync via
  workspace.json; recent opens are per-install activity while edits come from
  document metadata.
- Negative / costs: opening Home fetches the Library, workspace stats and all
  database tables (same pattern as the Overall calendar) and a handful of page
  headers to classify drawings/slides; pins to deleted rows are skipped until
  cleaned.
- Invariants: Home is not directly editable; enabling/section toggles/pins
  live only in workspace.json (or local activity); dates use existing date
  property semantics; no new file format is written for Home.

## Alternatives considered

- **A real Markdown page named Home:** simple, but would be editable and
  static, duplicating dynamic content and requiring manual updates; rejected.
- **Store pinned items in localStorage only:** avoids workspace.json changes
  but loses pins across machines and Git-synced workspaces; rejected.
- **Separate Home database/log format:** unnecessary; existing library,
  workspace stats, calendar events and table reads already provide all data.
