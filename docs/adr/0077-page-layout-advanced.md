# ADR-0077: Advanced page-property layouts and rollup formatting

- **Status:** accepted
- **Date:** 2026-12-27
- **Deciders:** Baseless maintainers

## Context

ADR-0074 introduced database-wide page property sections, tabs, sizes and
display modes. Seven follow-up improvements were refined before
implementation: drag ordering, section columns/collapse, conditional styling,
linked-record cards, adding properties into a chosen section, copying/importing
layouts, and number formatting for numeric rollups.

## Decision

- **Layout model:** section entries gain `columns: 1|2` and `collapsed: bool`
  (defaults `1`/`false`); property entries gain optional `style: { rules:
  [{ id?, op, value, color, ... }] }`. Unknown keys are preserved; core
  validation accepts `records` as a display mode and validates columns/
  collapsed/style ops/colors/values forward-compatibly.
- **Organizer UX:** Organize properties supports drag-and-drop reordering of
  tabs, sections and properties with drop highlighting and auto-scroll while
  keeping arrow/move-select fallbacks. It also exposes per-section columns and
  collapsed-default controls, a per-property Styling… rule dialog, Copy from
  database… (matches columns by key then case-insensitive key/label, drops
  missing columns, regenerates ids and appends target-only columns), and
  clipboard Export/Import JSON. All changes remain draft until Save.
- **On-page behavior:** clicking a section chevron toggles collapse for the
  session; the saved default applies on load. Two-column sections use a
  responsive grid; full-width and callout/meter properties span both columns
  and narrow containers fall back to one column. Sections expose a hover `+`
  that adds a column and places it at the end of that section, saving the
  database page layout. Conditional style rules evaluate first-match on
  numbers, leading-percent formula strings and text/status values, applying
  a color to Stat/Callout/Meter and a Card accent with theme-accent fallback.
- **Linked records mode:** `records` renders relation properties and formula
  `$row` results as responsive cards (icon/title/secondary details); relation
  cards keep edit access and formula cards are read-only. Missing refs render
  as muted missing cards.
- **Rollup number formatting:** numeric rollup aggregates reuse the existing
  `config.number` format helper (`rollupNumberFormat`) in table/list/timeline/
  row-page rendering; List rollups stay text and raw values remain numeric for
  filters/sorts/formulas. `Number format…` is offered for numeric rollups.

## Consequences

- Positive: richer page layouts with discoverable controls, no new workspace
  format migration (optional JSON fields only), accessible fallbacks and safe
  defaults.
- Negative / costs: core has more page_layout validation surface; drag-and-drop
  is a UI convenience with arrows still needed for keyboard/mobile; style
  rules attach to layout entries rather than column definitions.
- Invariants/tests: `core/tests/page_layout.rs` pins advanced validation;
  `test/property-layout-advanced.test.ts` pins model helpers/merge/style
  evaluation and UI/docs wiring; `test/rollup-format.test.ts` pins rollup
  number format selection.

## Alternatives considered

- **Store style rules on column configs.** Rejected: page presentation varies
  by page layout mode and should stay database-layout scoped.
- **New workspace schema migration.** Rejected: additions are optional fields
  in existing `page_layout` JSON and old clients can ignore them.
- **Separate rollup format schema.** Rejected: `config.number` already has the
  needed formatter, dialog and validation.
