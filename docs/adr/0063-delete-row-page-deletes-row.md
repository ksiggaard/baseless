# ADR-0063: Delete page on a database row page deletes the row and returns to the origin view

- **Status:** accepted
- **Date:** 2026-12-25
- **Deciders:** Kasper (project owner)
- **Relates to:** ADR-0010 (row pages), ADR-0044 (row open modes), ADR-0060/0062 (calendar)

## Context

Every database row is backed by a page (`ADR-0010`). The core's
`delete_element {kind:"page"}` on a row page intentionally clears the row's
`page` link and keeps the row's cell values; `delete_row` removes both the row
and its page.

In the editor, the page menu's **Delete page** action called
`delete_element`, so deleting a row page from the page view left the row alive
in the database. In a calendar view the row stayed visible as an event card
whose `page` link was now null, making the card unresponsive. Navigation after
deletion also dropped the replaced tab and fell back to Welcome instead of
returning to the calendar; deleting from a modal/panel row page left the
overlay/state stale.

## Decision

- **Page-menu deletion of a row page deletes the row.** When the current page
  is a database row page (`page.row.row_id`), **Delete page** confirms with a
  message that the page and its database entry will be removed, then calls
  `api.request("delete_row", { rowId })`. This removes the row and page file,
  so the calendar event/card disappears with the row. The core
  `delete_element` semantics (ADR-0010) remain unchanged for direct API use.
- **Cancel pending saves first.** Any debounced `bodySaveTimer` for the page
  is cleared before deletion so the deleted page is not re-saved.
- **Return to origin view.**
  - If the row page was opened in a centered modal or right side panel,
    remove the overlay without saving, restore the previous selection,
    refresh, and reload the underlying database/page (preserving the active
    calendar view and session month).
  - If it was a full page, remove the row page from tabs/history and restore
    the previous history entry (typically the database `calendar` view),
    loading it with `loadTable`/`loadElement` before rendering. If no history
    entry remains, fall back to the remaining tab or Welcome.
- **Docs:** `docs/guide/docs/02-pages.md` documents that deleting a database
  row page also deletes its row and returns to the originating view.

## Consequences

- Positive: deleting a row page from the calendar (or table/board/list) removes
  the database entry and no longer leaves unresponsive cards; the user is
  returned to the calendar with its view/month state intact.
- Negative / costs: row page deletion is destructive to the database row
  (matching the row menu's Delete page); child pages under a row page are not
  reparented by this action. Core API callers using `delete_element` still
  get the historical page-only deletion.
- Invariants/tests: existing `core/tests/row_pages.rs` pins `delete_row`
  removing row+page and `delete_element` clearing only `page`;
  `test/row-page-delete.test.ts` pins the page-menu row detection, `delete_row`
  call, modal/history return flow, guide and this ADR.

## Alternatives considered

- **Change core `delete_element` to delete rows** — rejected: contradicts
  ADR-0010's documented API behavior and existing tests; row deletion already
  has `delete_row`, so the editor should call the right command.
- **Keep the row and offer "restore page"** — rejected: the user pressed
  Delete page intending the row/page to disappear; an orphan row with no page
  produced unresponsive calendar cards.
- **Return to Welcome or just reload tabs** — rejected: loses the calendar
  view the user came from; restoring the previous history entry preserves the
  calendar layout and month.
