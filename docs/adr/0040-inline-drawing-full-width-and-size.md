# ADR-0040: Inline drawing full-width toggle and compact sizes

- **Status:** accepted
- **Date:** 2026-12-23
- **Deciders:** Kasper (project owner)

## Context

Drawing blocks were always rendered with the near-full-width layout (`blockIsFullWidth`
returned true for drawings), even when embedded inline inside a page. That
made them break out of the normal text column and prevented small inline
drawings (for example inside columns or narrow layouts) from sitting comfortably
alongside other content. Tables and inline databases already have an opt-in
**Full width** toggle in the block handle menu.

## Decision

- **Optional persisted flag:** drawing scenes accept an optional top-level
  `full_width: true` in the compact drawing payload
  (`electron/renderer/drawing-model.js`, enforced by
  `setDrawingFullWidth(scene, on)`). Omitted/false is the default and is not
  serialized, keeping existing drawings and payloads unchanged. The flag is
  preserved through edit/commit round-trips like `grid`, `snap`, `crop` and
  `colorMode`.
- **Default is normal width:** `blockIsFullWidth` reads the drawing scene's
  `full_width` flag instead of forcing `true`. Inline drawings now use the
  normal page content width and scale down into columns/narrow containers.
- **Block menu toggle:** drawing blocks get the same **Full width** item in the
  block handle menu as tables and inline databases; toggling it updates the
  drawing payload and re-renders the block row with/without
  `block-full-width`.
- **Compact sizing:** drawing blocks use inline-size container queries; below
  480px the toolbar gaps/buttons shrink, floating canvas actions tighten, the
  properties/options panels fit the available width and the hint is hidden so
  inline drawings remain usable in smaller columns and narrow windows. The
  canvas keeps its fluid aspect ratio (`width: 100%`, `min-width: 0`).
- **Guide/ADR updates:** document the toggle and smaller-size behavior in the
  bundled Pages guide and note `full_width` in the drawing payload reference.

## Consequences

- Positive: inline drawings no longer dominate every page by default; users can
  opt into full width per block just like tables/inline databases; drawings can
  be placed in columns and narrow pages without overflowing; existing drawings
  keep working with no migration.
- Negative / costs: editing a full-width setting rewrites the compressed
  drawing payload (same as other drawing mutations); only full width vs normal
  width is persisted (no arbitrary pixel width setting).
- Invariants/tests: `test/drawing-full-width.test.ts` pins the model
  round-trip, default-off behavior, block-menu toggle, responsive CSS and docs;
  existing drawing tests pin the rest of the payload and renderer.
