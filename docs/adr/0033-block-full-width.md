# ADR-0033: Block-level full-width flag for table and inline database blocks

- **Status:** accepted
- **Date:** 2026-12-22
- **Deciders:** Kasper (project owner)

## Context

Pages normally use a centered narrow reading width. Table blocks and inline
database blocks often need more horizontal room, but making the whole page
full width is too broad. The width choice should belong to the individual
block and survive reloads/Git sync, while still leaving space on the left for
the block handle/plus controls and a little breathing room on the right.

## Decision

- Store a boolean `full_width` inside each block's existing JSON payload:
  `table` block models (parsed/serialized by `table-block.js`) and
  `inlinedb` block configs (parsed/serialized by `inline-database.js`).
  Missing/false is the default, so older files are unchanged.
- Expose a **Full width** item in the block handle menu for `table` and
  `inlinedb` blocks. Toggling updates the block JSON and saves with the page.
- Render the flag as a `.block-full-width` class on `.block-row`. Using
  `main.main`'s container query width, the row becomes
  `width: calc(100cqw - 40px)` with `margin-left: calc(50% - 50cqw + 32px)`,
  leaving 32px on the left for the plus/handle gutter and 8px extra on the
  right beyond the existing main padding. Works with the sidebar and AI panel
  because it tracks the live content width.

## Consequences

- Positive: tables and inline databases can be widened independently and the
  choice travels with the page; no protocol or migration changes.
- Negative / costs: a full-width block no longer lines up with the narrow
  page text column, and very tight viewports gain only a small amount of
  width because the controls still need their gutter.
- Invariants/tests: `test/table-block.test.ts` pins table JSON round-trip;
  `test/inline-database.test.ts` pins inline config round-trip;
  `test/full-width-blocks.test.ts` pins the menu/source hooks and CSS breakout
  values.

## Alternatives considered

- Page-level Full width only: rejected — already exists but makes prose lines
  far too wide just to widen one table.
- Fixed pixel widths on table blocks: rejected — databases/tables should grow
  with the available window/content width.
- Hide the block controls in full-width mode: rejected — the handle and plus
  are needed for moving, adding and deleting blocks.
