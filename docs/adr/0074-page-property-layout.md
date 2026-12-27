# ADR-0074: Database-wide row-page property layout

- **Status:** accepted
- **Date:** 2026-12-27
- **Deciders:** Baseless maintainers

## Context

Row page properties are currently one flat list in column order. Users want
to group properties into custom sections, place sections in tabs inside the
page, and make some properties larger or use different page display modes.
These changes should apply to all pages of the same database, while the
default remains exactly the current flat property list.

## Decision

- **Storage:** database-wide config on the table entity/op-log field
  `page_layout` persisted in `tables.page_layout_json` (disposable index
  schema auto-adds the column). It is returned by `set_view_options` (kind
  `database`), `table` and row/template `page` responses; `null` clears it.
  Shape:
  `{ v?, tabs?: [{ id, name, ... }], sections?: [{ id, name, tab?: tabId|null,
  properties?: [{ key, size?: "normal"|"large"|"full", mode?:
  "default"|"compact"|"card"|"stat"|"callout"|"meter", ... }] }] }`.
- **Validation:** `validate_page_layout_config` caps tabs at 20, sections at
  100 and properties at 500; ids must be unique/non-empty when present,
  property keys must be non-empty and unique across sections, sizes/modes must
  be in the allowed sets, and unknown keys are preserved for forward
  compatibility. Writes respect database locks and workspace read-only mode.
- **Default/forward compatibility:** no layout or a missing/empty layout
  normalizes to one default `Properties` section in column order with normal
  size/default mode; its heading is hidden so rendering matches the existing
  property list. New columns are appended to the first section; deleted
  columns are dropped. `reset to default` stores `null`.
- **Renderer/model:** `property-layout-model.js` owns normalization and layout
  mutations (add/update/remove tabs and sections, move/reorder properties,
  update size/mode). `renderProperties` in row mode renders sections, tab bar
  (active tab session-scoped per database), and per-row classes
  `prop-size-*` / `prop-mode-*`. An **Organize properties** button opens a
  layout dialog; changes call `set_view_options` on the database so every row
  page uses them. Tab pages within a tab show only sections assigned to the
  active tab; untabbed sections render above the tabs.
- **Type-aware presentation:** row-page properties render URL/email/phone as
  clickable `http(s)`/`mailto`/`tel` links (the main-process link opener
  accepts those schemes and rejects control characters), Person values as
  icon chips with a comma-separated edit popover, Place values with the map
  picker chip, and date ranges as a start → end range control. Presentation
  modes apply on top of these renderers.
- **Display modes:** size normal/large/full and mode
  default/compact/card/stat/callout/meter are CSS presentation variants;
  meter adds a rendered track/fill derived from a number, percentage string or
  formula result (`pagePropertyMeterPercent`, clamped 0–100). Stored values
  and property editors are unchanged.

## Consequences

- Positive: one database-wide organization without per-page duplication;
  custom sections/tabs and larger/card properties are optional; existing
  databases render unchanged by default.
- Negative / costs: changing layout affects every page in the database;
  active tab is session-only; layout config references column keys and is
  normalized against the live schema when rendered.
- Invariants/tests: `core/tests/page_layout.rs` pins persistence, clearing,
  validation, locks/readonly, table/page projection and replay;
  `test/property-layout.test.ts` pins normalization/mutations, UI/CSS/guide/ADR
  wiring.

## Alternatives considered

- **Per-page layout stored in each row page frontmatter.** Rejected: the
  request is database-wide; per-page copies drift and require touch-every-row
  updates when a section changes.
- **Store layout only as per-column config.** Rejected: ordering, sections,
  tabs and property presentation are database-level organization rather than
  column definitions.
- **Replace the default flat list with a mandatory layout.** Rejected: the
  default must remain the current behavior and existing databases need no
  migration.
