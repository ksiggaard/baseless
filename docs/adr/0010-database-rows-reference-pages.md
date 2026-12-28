# ADR-0010: Every database row references a page; a row page carries the database's column properties

- **Status:** accepted
- **Date:** 2026-12-19
- **Deciders:** Kasper (project owner), implementation agent

## Context

Typed user properties were added to pages (frontmatter `types` / `prop_meta`
sidecars, database-style UI). In database tools properties belong to a *database*: a row
is a page, and that page's property panel shows the database's columns. In
Baseless a database row is an op-log entity (`rows` table, `ROW-…` id) with
cell values in `row_field_scalar` / `row_field_set` / `row_field_list`, and a
page is a `docs/*.md` file (`DOC-…` id). The two were unrelated: pages under
a database parent (`parent: TBL-…`) carried free-form frontmatter properties
that had nothing to do with the table's columns, and rows had no page at all.

## Decision

1. **Every row has a page.** `add_row {tableId}` also creates a page
   (hidden from the sidebar; `parent = tableId`, `row = tableId` in
   frontmatter) and stores the page id in a reserved row field `page`
   (`DOC-…`). The row's `page` is exposed in `table` / `query` results under
   `page` (not a column, not returned in `columns`). Existing pages whose
   frontmatter has `parent: TBL-…` are recognised as row pages of that table
   (legacy/manual rows); on first row edit a missing page is created for a row
   by the renderer via `create` + `set_cell(row, "page", DOC-…)`? No hidden
   write: rows without a page get one created by the core on first `set_cell`
   or `open_row`-like read (`ensure_row_page`).
2. **A row page's properties are the database's columns.** The inline
   property panel of a row page lists the table's `columns` in column order
   with the column `field_type` mapped to a property type (`scalar` → the
   column's inferred/declared type, `set`/`edge_ref` → Multi-select/Person,
   `ordered_list` → Files, rollup → read-only Number/Text), reading the row's
   cell values and writing through `set_cell`. Selecting a value of a
   select/status column picks from the other rows' distinct values.
3. **Plain pages have no user-editable typed property list** (already true
   since 0.1.19): only row pages show it. A page not linked to a row keeps
   only its built-in properties.
3a. **Title sync**: editing the row's `title`/`name` cell renames the row
   page; renaming the row page writes the row's `title`/`name` cell.
3b. **Row titles are required**: every database is created with a default
   first column `title` (label `Name`, scalar); column-less legacy tables are
   healed with it on table read and rows with a null title are backfilled.
   Columns carry a database-style property type in `config.prop_type`
   (set by the **Add column** property picker / **Change type…**):
   text/number/select/status/date/url/email/phone/long_text/checkbox →
   `scalar`, multi_select/person/files → `set`, relation → `edge_ref`;
   `row_properties` and the table cells render/edit by that type (inferred
   from the value when absent).
   The `title`/`name` column is non-nullable —
   `set_cell` rejects null/empty/whitespace, new rows default to "Untitled",
   and the row page title cannot be cleared. The database table's first
   column is an **open-page icon button** that opens the row's page.
4. **Sidebar:** row pages are not listed in the sidebar tree (they are
   reached from the row in the table and the row's `⋯` menu → "Open page" /
   double-click the row's first cell).

5. **Custom row order**: rows carry an optional `position` row field
   (integer, rewritten sequentially by `move_row {rowId, index}`). `table` /
   query results order rows by `position` ascending, then insertion order;
   rows without a position (never reordered) append in insertion order.

## Consequences

- Row cell edits and row page property edits are the same data: no dual
  source of truth. The page file is the row's body; cells stay in the op-log.
- Deleting a row deletes its page (same `delete_row` op cascade: the page
  file is removed / its frontmatter `parent` cleared). Deleting a page that is
  a row page clears the row's `page` field, the row keeps its cells. (In the
  editor, the page menu's **Delete page** on a row page calls `delete_row` so
  the database entry disappears too; see ADR-0063.)
  `delete_element` now offers `mode: "cascade"` (default) or `mode: "orphan"`
  (keep descendants parentless in the Library) — see ADR-0011.
- `rows` stays the owner of column values; frontmatter holds no copies of
  cell values (no duplicate state to conflict).
- Legacy pages with `parent: TBL-…` and their frontmatter properties remain
  readable; the property panel for them reads the table columns instead.
- Invariants pinned by tests: `add_row` returns `page`; `table` rows include
  `page`; a row page's `page` result lists the database columns as
  properties with the row's cell values; property edit on a row page writes
  through `set_cell` (observed in the table).

## Alternatives considered

- **Row id is the page id** — rejected: mixes `ROW-` ids into the docs
  namespace and the `DOC-` id invariant.
- **Read-only mirror on a manually created page** — rejected: split state and
  no way to open a row's page from the table.
- **Store cell values in frontmatter** — rejected: duplicates the op-log's
  source of truth, conflicts on sync.

## Update: title column is locked and page title is canonical

The row page file (`title` frontmatter) is the source of truth for a row's
title. The database keeps a title column cell as a locked, queryable mirror so
filters, sorts and formulas can address it in SQL: the title cell and page
title stay synced on every write (`set_cell`, `save_page`, `rename_element`),
and a table read reconciles stale/empty cells from the page file.

- The title column (key `title`, or legacy `name`) cannot be deleted, hidden,
  or changed to another field type. Its label can be renamed freely; identity
  is by key, not label. The column menu hides delete/change-type for it.
- If an older client deleted the title column, opening the table (or writing
  a title) restores the same column id, key, label and sort position from its
  tombstone and backfills rows from their page titles.
- On a row page the title appears only as the page title at the top; it is
  hidden from the property list so the user never sees two title fields.
