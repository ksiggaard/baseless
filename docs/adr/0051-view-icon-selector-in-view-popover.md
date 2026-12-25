# ADR-0051: View icon selector sits before the view name input

- **Status:** accepted
- **Date:** 2026-12-25
- **Deciders:** Kasper (project owner)

## Context

ADR-0048 placed a small checkmark button after the View name input in the
View popover to commit a rename. The checkmark looked like a status indicator
and duplicated Enter/blur saving; the view icon was only changeable from the
view tab context menu.

## Decision

- Replace the checkmark save button in the View popover's name row with the
  active view's **icon selector** button (`views-settings-icon-btn`), shown
  before the name input. It renders `viewIconEl(activeView)` and opens the
  existing `openViewIconPicker(activeView, tableId, anchorEl)` anchored to that
  button. Locked/read-only views show a static icon before the read-only name.
- View renaming continues to save on input `change` (blur) and `Enter`; no
  separate save button is shown. The tab context menu still offers Rename and
  Change icon.

## Consequences

- Positive: the View popover matches the tab's icon-then-name arrangement,
  removes an ambiguous checkmark button, and makes the icon editable in the
  same place as the name.
- Negative / costs: none significant; changing the icon closes the View
  popover while the icon picker is open (same as the tab menu flow).
- Invariants/tests: `test/filter-view-save.test.ts` pins the icon selector
  before `views-view-name-input`, the absence of the checkmark save button,
  and `openViewIconPicker`'s optional anchor element.

## Alternatives considered

- **Keep the checkmark and add an icon selector elsewhere:** rejected; the
  checkmark duplicated blur/Enter and the name row is the natural icon spot.
- **Open the icon picker in a modal:** rejected; the existing anchored picker
  already supports Material icons, emoji and Default.
