# ADR-0079: Pin properties above tabs

- **Status:** accepted
- **Date:** 2026-12-27
- **Deciders:** Baseless maintainers

## Context

Database-wide page layouts can have tabs and sections, but important fields
(such as a status or a key metric) can end up hidden inside an inactive tab.
Users want to pin a few properties so they stay visible above the tabs on
every page in the database.

## Decision

- Page-layout property entries gain an optional `pinned: true` flag (omitted
  when false to keep existing/default layout JSON unchanged); core
  `page_layout` validation accepts a boolean `pinned` and preserves unknown
  keys.
- `property-layout-model.js` normalizes the flag and exposes pin state in
  `pageLayoutPropertyOptions`; `updatePageLayoutProperty(..., {pinned})`
  toggles it.
- The Organize properties dialog adds a pin button per property (**Pin above
  tabs** / **Unpin property**).
- Row pages render pinned visible properties in a dedicated pinned section
  above the tab bar (and above normal sections when there are no tabs),
  removing them from their normal section so they never duplicate. Hidden
  properties remain governed by column visibility.

## Consequences

- Positive: key properties stay visible across tabs without changing column
  definitions; default flat behavior is unchanged unless a property is pinned.
- Negative / costs: a pinned property occupies space on every tab; only the
  database page layout stores the pin (no per-user pin state).
- Invariants/tests: `test/pinned-properties.test.ts` covers model toggle,
  default preservation and UI/docs wiring; `core/tests/page_layout.rs` pins
  validation.

## Alternatives considered

- **Per-page pinning.** Rejected: the layout is database-wide and applies to
  every page in the database.
- **Duplicate the property in a synthetic top section.** Rejected: the entry
  stays in its section with `pinned` and rendering skips it there; no
  duplicate keys in the layout.
