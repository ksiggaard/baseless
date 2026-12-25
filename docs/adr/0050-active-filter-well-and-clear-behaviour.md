# ADR-0050: Active filter well and clear-filter confirmation

- **Status:** accepted
- **Date:** 2026-12-25
- **Deciders:** Kasper (project owner)

## Context

The view bar merged the active filter description with sort/group summaries
and showed a separate clear button that removed filters, sort and grouping at
once (and returned to All pages). Active filters were easy to miss, and the
destructive effect of clearing a saved view's filter was not called out.

## Decision

- **Filter well:** when the effective filter is non-empty, the view bar renders
  a distinct accent-tinted `.db-filter-well` containing a clickable main area
  (filter icon, description, and a **Temporary** badge when the filter comes
  from session state) plus an inline `.db-filter-well-clear` /
  `.db-filter-clear` icon button (`filter_alt_off`). Clicking the main area
  opens the Filter popover. Sort/group summaries remain in their own
  `.db-filter-summary` area and no longer include the filter description.
- **Clear filter semantics:**
  - If `state.tableView[tableId].tempFilter` is set, clearing removes only the
    temporary filter immediately (no confirmation); any saved view filter
    underneath becomes effective again.
  - Otherwise, if the active saved view has a filter, clearing asks via
    `confirmDialog` ("Clear filter from this view?") and on confirm calls
    `upsert_view {id, name, filter: emptyGroup()}` so the view's sort, grouping,
    layout and other settings are preserved. On a locked/read-only database
    the clear button is disabled and a toast explains to unlock first.
  - Clearing the well only clears filters; sort and group-by are cleared in the
    View popover.
- **No separate toolbar clear button:** the clear action lives inside the
  filter well so it is visible exactly when a filter is active.

## Consequences

- Positive: active filters stand out and their clear action is adjacent and
  contextual; accidental destructive clearing of saved view filters requires
  confirmation; temporary filters remain one-click removable.
- Negative / costs: the old combined "clear filters, sort and grouping" action
  is gone; clearing sort/group is now done in View (matching ADR-0048's
  ownership split).
- Invariants/tests: `test/database-filter-well.test.ts` pins the well markup,
  CSS, clear-button ownership, temp-vs-saved branches, confirmation and guide/
  ADR references; `test/board-card-ux.test.ts` keeps the icon-only clear
  button check.

## Alternatives considered

- **Keep the separate clear button:** rejected; it did not make the active
  filter prominent and mixed filter/sort/group clearing.
- **Confirm every clear including temporary filters:** rejected; temporary
  filters are easy to reapply and should clear immediately.
- **Switch to All pages when clearing a saved filter:** rejected; clearing a
  filter should edit the current view in place and keep its identity.
