# ADR-0126: Place slide settings outside the slide preview

- **Status:** accepted
- **Date:** 2026-12-29
- **Deciders:** Kasper (project owner)
- **Extends:** ADR-0102 (slide layout picker/live preview), ADR-0104 (popover viewport fit)

## Context

The slide settings popover was positioned relative to its trigger button
(right-aligned above/below the anchor). When opened from the preview header
or on a narrower split layout, it covered much of the slide preview pane,
making live layout/background previews impossible to inspect while adjusting
settings. Range sliders also updated only their numeric label while dragging
and committed after release.

## Decision

- Add pure `chooseSlideSettingsPlacement` + `rectsOverlap` in
  `electron/renderer/slide-popover-model.js`. Given popover, anchor, viewport
  and the `[data-slides-preview]` rect, it chooses:
  1. **left of the preview** when it fits (the normal editor/preview split),
  2. **right of the preview** when space allows,
  3. **below or above the preview** with a scrollable `maxHeight` when stacked,
  4. a viewport-clamped `floating` fallback when no preview/room exists.
- `positionSlidesSettingsPopover` feeds it the live preview rect, sets
  `left`/`top`/`maxHeight` plus `data-placement`, and the popover repositions
  on window resize while open.
- Background darkening and gradient-strength sliders use a shared
  `previewSettingsCanvas(override)` helper to update the preview canvas live
  on `input` while still persisting on `change` (layout hover preview already
  used the same render path).
- **Docs/tests:** guide updated; `test/slide-popover-placement.test.ts` pins
  left/right/below placement, viewport clamping, overlap checks, app wiring
  and live slider preview.

## Consequences

- Positive: the slide preview stays visible while settings are open; live
  layout/background preview is usable; tall popovers scroll instead of
  covering the deck.
- Negative / costs: popover may sit farther from a preview-header gear (left
  side of the preview rather than directly beneath it); on stacked narrow
  layouts its height is constrained by remaining viewport space.
- Invariants: popover stays inside viewport margins; never overlaps the
  preview when a fitting side/stack placement exists; commits still close the
  popover and persist the settings as before.
