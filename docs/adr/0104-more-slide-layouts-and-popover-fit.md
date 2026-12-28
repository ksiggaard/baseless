# ADR-0104: More slide layouts and a settings popover that fits the window

- **Status:** accepted
- **Date:** 2026-12-28
- **Deciders:** Kasper Siggaard (project owner)
- **Extends:** ADR-0102 (layout picker), ADR-0099 (slide settings popover)

## Context

Two issues surfaced:

1. The slide settings popover was positioned with `top = min(innerHeight - 80,
   anchor.bottom + 8)` while its CSS max-height was `100vh - 24px`. When opened
   from a low anchor (or a short window), the popover extended below the
   program window; body scrolling is disabled, so the lower settings and
   layout options were clipped and could not be reached comfortably.
2. Authors wanted even more layout choices for different presentation
   structures (wider/narrower columns, sidebars, comparisons, centered
   statements).

## Decision

- **Popover fits and scrolls in the viewport:** `openSlideSettingsPopover` now
  appends the popover hidden, caps its `maxHeight` to the window height minus
  margins, measures its rendered size and calls `positionSlidesSettingsPopover`
  to choose a position: below the anchor if it fits, else above it, else
  clamped inside the viewport. If the content is taller than the available
  window height, the popover itself scrolls (`overflow-y: auto;
  overscroll-behavior: contain`) while its box remains fully inside the
  window. The picker uses a 4-column grid (popover width 360px) so more layouts
  fit without excessive scrolling.
- **Additional layouts:** `SLIDE_LAYOUT_INFO`/`SLIDE_LAYOUTS` add:
  - `sidebar-left` / `sidebar-right` — headings stay full-width; media goes in
    a narrow 1fr sidebar with text in a 2fr main column (or first body group
    in the sidebar when there is no media; single groups render full-width).
  - `columns-4` — four equal columns (same group-distribution logic as 2/3).
  - `comparison` — two columns split at the second heading (or evenly), each
    column rendering its heading + following content with a divider between.
  - `statement` — large centered statement text styling.
  - `center` — vertically and horizontally centered default content.
  Each is rendered in `renderSlideCanvas` (or CSS for pure styling layouts),
  has a wireframe schematic in `slideLayoutMini`, and is documented in the
  guide.
- **Docs/tests:** guide updated; `test/slides.test.ts` pins the new layout
  list, renderer/CSS/picker additions, positioning helper tokens and this ADR.

## Consequences

- Positive: settings/layout picker works at any window height and from any
  anchor position; more layouts cover sidebars, 4-column grids, comparisons and
  statement/centered slides.
- Negative / costs: popover positioning measures once after append; tiny
  viewports (< ~100px) still have limited room though content remains
  scrollable; more layout CSS to maintain.
- Invariants: popover box stays within `12px` viewport margins whenever the
  window is larger than ~24px; existing layouts keep their behavior; layout
  values remain stored in the hidden ```slide block.

## Alternatives considered

- **Make the popover a centered modal:** rejected — slower for quick tweaks and
  detaches from the settings button; fixing positioning keeps it lightweight.
- **Keep CSS-only max-height and rely on anchor top:** rejected — it still
  extends offscreen when the anchor is near the bottom.
- **Add user-defined CSS grid layouts:** deferred — explicit curated layouts
  with wireframe previews are easier to understand; manual `::: columns`
  remains available for custom column counts.
