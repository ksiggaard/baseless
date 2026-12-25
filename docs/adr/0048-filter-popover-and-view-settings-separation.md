# ADR-0048: Filter popover vs View settings ownership

- **Status:** accepted (name-row icon selector refined by ADR-0051)
- **Date:** 2026-12-25
- **Deciders:** Kasper (project owner)

## Context

ADR-0017 introduced named database views and combined the filter editor with
view metadata in a single popover: view name, filter rules, multi-column sort
and group-by all lived under the Filter button. That made the Filter button
look like the owner of the whole view, even though view name, sort order and
grouping are properties of the view tab; the View popover only handled layout
and page-opening options.

## Decision

- **Filter popover owns only the filter tree.** `openFilterPopover` contains
  the recursive AND/OR editor, live match count, **Apply temporarily**, Cancel
  and a primary action: **Save view** when a saved view is active (writes only
  `filter` via `upsert_view`, preserving its sort/group/name), or
  **New view…** when on All pages (closes Filter and opens
  `openNewViewDialog(tableId, data, { filter })` with the current draft).
  No view name, sort list or group-by control appears in Filter.
- **View popover owns view metadata.** `openViewsSettingsPopover` (the
  **View** button) now also includes:
  - **View name** input for the active saved view (with a check icon button /
    Enter to rename; hidden/read-only on a locked database).
  - **Sort** section: the multi-column sort list (column, direction, reorder,
    remove, **+ Sort column**).
  - **Group by** section: column picker with number range/distinct or date
    bucket options.
  Changes save immediately: on an active saved view via `upsert_view`
  (sending `null` to clear sort/group), on **All pages** into the session
  `tempSort` / `tempGroupBy` state (shown as Temporary in the view bar). Layout
  and open-page controls keep their existing behaviour.
- **New view dialog** stays the place where a new view is named and created;
  it accepts an optional `opts.filter` draft so Filter's **New view…** action
  carries the rules forward. Grouping prefill remains there, and current sort
  is still preserved.
- **Clear** in the view bar still clears temporary filter/sort/group state
  (and returns to All pages when a saved view was active).

## Consequences

- Positive: Filter is a focused rule builder; view name, sort and grouping are
  found under View with the other per-view settings; fewer accidental sort or
  group changes when applying a filter; no duplicate view-name field.
- Negative / costs: sort/group edits in View save immediately rather than
  through Filter's Apply/Cancel, so users cannot cancel them from the popover;
  All pages sort/group remains session-temporary (same as before).
- Invariants/tests: `test/filter-view-save.test.ts` pins that Filter contains
  only filter rules, saves only `filter` to an active view, opens the new-view
  dialog with the draft filter, and that View owns View name, Sort and Group
  by. `test/database-menu-options.test.ts` keeps database-wide options in the
  database menu.

## Alternatives considered

- **Keep sort/group in Filter but hide them when not editing a view:** still
  conflates filtering with view definition; rejected.
- **Move everything into a separate full-page view editor dialog:** heavy for
  quick changes and inconsistent with the existing instant-saving View
  popover; rejected for now.
- **Require naming a new view inside Filter:** rejected because the Filter
  popover should not collect view metadata; the new-view dialog already owns
  naming and layout.
