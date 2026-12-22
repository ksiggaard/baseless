# ADR-0032: Inline database blocks with page-local views

- **Status:** accepted
- **Date:** 2026-12-22
- **Deciders:** Kasper (project owner)

## Context

Pages should be able to embed a database directly (via `/inline-database`),
choosing either an existing database or a newly created one. The embedded
database must support every database view and stay editable, but its views
belong to the page rather than being saved onto the real database. Inline
databases should appear in the sidebar under their page (with their local
views), and clicking those links should open the full database view outside
the page.

## Decision

- **Block format:** the inline database is a first-class block type
  `inlinedb` in `core/src/blocks.rs`, stored on disk as a fenced markdown
  block:
  ````markdown
  ```inline-database
  { "v": 1, "id": "INL-…", "table_id": "TBL-…", "views": [...], "active_view_id": null }
  ```
  ````
  The core parses/serializes the fence and maps the block type to JSON
  `"type": "inlinedb"`; the JSON payload is owned by the renderer helper
  `electron/renderer/inline-database.js`.
- **Page-local views:** `views` in the block payload holds full local view
  definitions (same shape as saved database views: layout, filter, columns,
  sort, grouping, list/board config, icon). They are never written to the
  database's `views` log. The block also holds the All rows layout and view
  list options (`layout`, `list_items`, `board`, `view_tabs_position`,
  `show_view_counts`, `hide_all_rows`, `row_limit`). Row/column mutations still
  use the normal database commands and update the real database.
- **Synthetic view keys:** the renderer addresses an inline database with
  `inline:<pageId>:<inlineId>`. Existing database rendering/edit dialogs are
  reused with this key: table state, filters/sorts/grouping, row selection,
  and view settings are isolated per inline block. Core-facing commands map
  back to the real `table_id`; view/key operations (`upsert_view`, `set_view`,
  `delete_view`, `reorder_views`, `set_view_options`) intercept the synthetic
  key and persist the block's config by saving the page.
- **Insertion and full view:** `/inline-database` opens a chooser to use an
  existing database or create a new child database. Each inline block shows
  an **Open** button that opens the full database view scoped to that inline
  block's local views; `openInlineDatabase` supports opening on a specific
  local view. Inline tables/lists/boards reuse `renderEditableTable` and
  `renderDbViewTabs`.
- **Sidebar exposure:** `sidebar` (core) parses inline blocks in each page
  and exposes `inline_databases: [{id, table_id, active_view_id, views}]` on
  the page element. The sidebar renders the inline database under its page
  (merging local views into a child database row when the database is already
  a child of that page, or as an inline database row otherwise) and lists the
  page-local views as children. Clicking the database or a local view opens
  the full inline-scoped database view on that view.
- **No new core protocol commands or workspace migrations:** only the block
  parser/serializer and sidebar read shape change; existing `save_page` and
  `table` commands carry the data. The bundled guide documents the feature.

## Consequences

- Positive: pages can compose live database views without duplicating data;
  page-local views are portable with the page and sync through Git; inline
  tables stay fully interactive using existing database code.
- Negative / costs: inline rendering fetches the source database raw (all
  rows) rather than a server-paged view; view config changes save the whole
  page block; extra block JSON can be large for many local views.
- Invariants/tests: `core/tests/inline_database.rs` pins block parsing,
  round-trip and sidebar summaries; `test/inline-database.test.ts` pins local
  view edits and table-data overlay; renderer UI guards live in the same
  test.

## Alternatives considered

- Store inline views as database saved views with a page tag: rejected —
  would leak page-private views into the shared database and collide across
  pages.
- Store inline config in `.baseless/` or a separate file: rejected — the
  layout belongs with the page so it syncs with the page and survives copying
  the workspace.
- Make inline databases read-only previews: rejected — the idea calls for
  full view support and editing.
