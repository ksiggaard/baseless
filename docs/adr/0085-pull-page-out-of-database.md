# ADR-0085: Pull a database page out of its database

- **Status:** accepted
- **Date:** 2026-12-28
- **Deciders:** Baseless maintainers

## Context

Database rows are represented by pages (ADR-0010): a row page has frontmatter
`row` + `parent` pointing at its database, and its property section is the
database's columns. Users sometimes write substantial content on a row page
and later want to keep that page as a normal page in the sidebar or under
another page, without keeping it in the database.

Leaving the row attached would keep showing database properties on a page
that is no longer meant to belong to the database, and keeping column values
would require deciding how they map to ordinary page properties. The simplest
honest behaviour is to move the page out and drop the database properties,
with a clear warning.

## Decision

- **Protocol command `detach_row_page`** (`pageId`, optional `parentId`):
  - validates that the page exists and is a live database row page;
  - rejects locked pages/databases (including live extension tables of the
    source), missing destination pages, self/descendant destinations and
    read-only workspaces (the general mutation gate);
  - appends the page to the end of the destination's siblings (`parentId`
    omitted/null = root sidebar, otherwise a child of that page);
  - removes the backing row with a soft `del` op (so all extension siblings
    lose the canonical row and its values), clears `row` + sets `parent` in
    the page frontmatter, and keeps the page's title, body and other metadata;
  - re-indexes docs and returns `{page_id, previous_table_id,
    previous_row_id, parent_id, index}`.
- **UI**: **Pull out of database…** is available from the page `⋯` menu for
  row pages and from the database row and board-card menus. A dialog warns:
  *“Its database properties and values will be lost; the page content is
  kept.”* The user chooses **Sidebar (top level)** or **Inside a page** (with
  a searchable page list that excludes the page and its descendants). The
  dialog flushes any pending body save first.
- **Guide**: document the action and warning in the Pages and Databases
  guides and add `detach_row_page` to the protocol command reference.

## Consequences

- Positive: users can keep a database page's content as an ordinary page
  without copying it; the result is a normal sidebar/Library page with no
  stale database property panel.
- Negative: database property values are intentionally not converted to page
  frontmatter properties — they are lost, as the warning states.
- Deleting a row still deletes its page (existing `delete_row`); pulling a
  page out is the non-destructive-to-content alternative.

## Alternatives considered

- **Keep the row as a shell with no page** — rejected: the page leaves the
  database, so a dangling row would be confusing and still show in views.
- **Convert database columns into page frontmatter properties** — rejected:
  typed database values (relations, rollups, formulas, sets, buttons) do not
  map cleanly to plain page properties and would leave a confusing property
  panel. The warning makes the trade-off explicit.
- **Only support root/sidebar destination** — rejected: moving under a page is
  just as natural and reuses the existing sibling ordering rules.
