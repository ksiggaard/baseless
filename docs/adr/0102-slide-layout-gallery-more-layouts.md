# ADR-0102: More slide layouts and a visual layout picker with live preview

- **Status:** accepted
- **Date:** 2026-12-28
- **Deciders:** Kasper Siggaard (project owner)
- **Extends:** ADR-0099 (slides settings), ADR-0100 (slides accordion/reordering)

## Context

Authors had eight layout choices exposed only through a plain text dropdown,
and a few common presentation arrangements (multi-column text, media on the
left, edge-to-edge images, pull quotes) required manual `::: columns` blocks or
hacks. Choosing a layout meant applying it, closing the popover and seeing the
result, so comparing layouts was slow.

## Decision

- **Expanded layout set:** `slides-model.js` exports `SLIDE_LAYOUT_INFO`
  (`{ id, label, hint }`) and derives `SLIDE_LAYOUTS` from it. The supported
  layouts are: `auto`, `title`, `section`, `content`, `media`, `split`
  (Text + media), `media-left` (Media + text), `columns-2`, `columns-3`,
  `cards`, `image-grid`, `full-image`, `quote`, `cover`.
- **Renderer behavior:**
  - `split` puts non-media groups left and media groups right; `media-left`
    swaps the sides (both fall back to an even split when one side is empty).
  - `columns-2` / `columns-3` keep headings full-width and distribute the
    remaining groups into 2 or 3 equal `.slide-column` columns inside a
    `.slide-columns.slide-columns-fill` grid.
  - `full-image` renders media edge-to-edge (`.slide-full-image-has-media`,
    zero inner padding, cover fit) and pins any remaining headings/text into a
    `.slide-full-image-caption` gradient overlay at the bottom.
  - `quote` centers content and styles `.slide-quote` as a large italic pull
    quote with a decorative opening quote; headings become muted attribution.
  - Step visibility markup continues to work inside all new layouts.
- **Visual layout picker:** The slide settings popover replaces the Layout
  `<select>` with a 3-column `.slides-layout-picker` of `.slides-layout-option`
  buttons. Each button shows a small CSS wireframe (`slideLayoutMini`, classes
  `slide-layout-mini`, `slm-line`, `slm-box`, `slm-row`, `slm-col`) plus its
  label, with the option's hint in the title/aria-label. Hovering or focusing
  an option swaps the actual editor preview canvas via `previewLayoutCanvas`
  (rendering the current slide with that layout override); leaving the picker
  or closing the popover restores the saved layout. Clicking an option
  persists it through `patchSlideSettings` and updates the preview.
- **Docs/tests:** guide updated and `test/slides.test.ts` pins the layout info
  list/order, renderer branches/CSS, picker markup/wiring and this ADR.

## Consequences

- Positive: common deck layouts are one click away with a visual schematic and
  real live preview before committing; multi-column text, full-bleed images and
  pull quotes no longer need manual column blocks or CSS.
- Negative / costs: more layout CSS to maintain; columns split groups by
  contiguous chunks (not duplicating content); future step markup must keep
  working across each layout branch.
- Invariants: unknown layout ids normalize away; `auto` still adapts from
  content; layout picks remain stored in the slide's ```slide JSON block;
  preview-on-hover never mutates slide data until click.

## Alternatives considered

- **Keep a dropdown but add more options:** rejected — harder to tell what
  each layout looks like and slow to compare.
- **Render separate large preview thumbnails in a modal:** rejected — live
  preview on the actual slide canvas is faster and uses the real content.
- **Introduce editable freeform text boxes/absolute positioning:** rejected —
  outside the block-based slide model; explicit layouts plus columns cover the
  common presentation patterns.
