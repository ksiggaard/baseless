# ADR-0098: Slides "New slide" button and full-screen zooming overview

- **Status:** accepted
- **Date:** 2026-12-28
- **Deciders:** Kasper Siggaard (project owner)
- **Extends:** ADR-0094 (slides page type); supersedes the lower-right shelf overview presentation part of ADR-0094

## Context

Two Slides editing/presentation gaps surfaced:

1. Adding slides required manually inserting a divider (`---`) block and a new
   paragraph. The editor had a "+ New block" affordance but no direct way to
   add a slide.
2. During the fullscreen presentation, the lower-right All slides button
   opened a small overview shelf (max ~760px wide, limited height) rather than
   covering the screen. Users expected the overview to fill the viewport and
   transition by zooming the current slide out into its grid preview and
   zooming a selected preview back into the stage.

## Decision

- **New slide button:** `slides-model.js` exports `newSlideAppendPlan(blocks)`,
  which returns the blocks to append for a new slide: a divider unless the
  page is empty or already ends in a divider, followed by a fresh empty
  paragraph. The slides block editor renders a `.block-add-row` containing
  the existing "+ New block" affordance and, on editable Slides pages, a
  "+ New slide" button (`.block-add-slide`) next to it. Clicking/Enter/Space
  runs `appendNewSlideToEditor()`, appends the planned rows in place, commits
  the page save, focuses the new paragraph and updates the live slide preview.
  The button is hidden on read-only/locked slides pages.
- **Full-screen overview:** `.slides-player-overview` is now an inset-0
  full-screen layer over the stage (`z-index` below the lower-right overview
  button, above the stage; bottom controls fade out while it is open) with an
  opaque dark background, header (page title, slide count, close button),
  hint and a scrollable responsive thumbnail grid (`minmax(min(240px, 100%),
  1fr)`). Each card is a 16:9 slide preview with slide number and active
  highlight.
- **Zoom transitions (FLIP ghost):** `openSlidesPlayer` builds a fixed
  `.slide-zoom-ghost` rendering of the slide at the destination rectangle and
  animates `translate`/`scale` with the Web Animations API:
  - opening the overview zooms the current stage slide down into its active
    grid card while the overview fades in;
  - selecting another card zooms that card's slide from its thumbnail rect
    into the full stage rect while the overview fades out, then swaps the
    stage to that slide;
  - closing via the grid button, overview close button or `G` zooms the active
    card back into the stage.
  The stage canvas is hidden during the ghost flight to avoid double images;
  `overviewAnimating` guards rapid clicks. With `prefers-reduced-motion:
  reduce`, transitions are skipped and overview/selection swaps happen
  instantly. Escape still exits the presenter.
- **Preview scaling fix:** `.slide-canvas` remains the `container-type:
  inline-size` query container, but padding/gap/typography moved to a
  `.slide-canvas-inner` layer inside it. Container-query units (`cqw`) on a
  container itself resolve against its ancestor viewport, and descendants then
  resolve against the content box left after that oversized padding, making
  small thumbnails/previews look broken. With the inner layer, padding and all
  descendant `cqw` values scale from the full slide width, so editor previews,
  overview thumbnails and the presenter stage render identically at any size.
- **Video autoplay:** slide video blocks render with `autoplay` and `muted`
  attributes (plus existing controls/playsinline) on the editor preview and
  presenter stage so videos start automatically; overview thumbnails and the
  temporary zoom ghost disable autoplay (`thumbnail` / `noAutoplay`) to avoid
  several videos playing or restarting during the overview/zoom transitions.
- **Slide drawings:** drawing blocks on slides render their SVG fitted to the
  slide content area. Embedded drawing references (`scene.ref`, from
  **Existing drawing**) resolve through the existing `state.drawingRefs` cache
  and `loadDrawingRef()`; missing references show a loading placeholder and
  trigger `refreshSlideDrawingViews()` when resolved, which updates both the
  editor preview and an open presenter (including overview thumbnails).
  Direct drawing scenes render immediately; the referencing block/source crop
  frame is respected, and empty/invalid drawings show a clear placeholder
  instead of an empty SVG.
- **Docs/tests:** `docs/guide/docs/02-pages.md` documents the New slide button
  and full-screen zooming overview. `test/slides.test.ts` pins
  `newSlideAppendPlan`, editor wiring/CSS, overview full-screen CSS, zoom
  ghost/transition tokens, guide and this ADR.

## Consequences

- Positive: creating a slide is one click, including the divider and focus
  for typing; the overview uses the whole screen and the zoom-out/zoom-in
  transition makes the relationship between the stage and preview grid clear;
  reduced-motion users still get the full-screen overview without animation.
- Negative / costs: ghost animations clone slide canvases and depend on
  Web Animations API (skipped gracefully if absent); dimensions are measured
  synchronously while opening/closing; CSS layout of thumbnails must remain
  16:9 for zoom accuracy; the old lower-right shelf layout is removed.
- Invariants: slides remain split only by divider blocks; new slide appends a
  divider only when needed; existing editor "+ New block" in-place append and
  auto-save behavior remain; read-only slides cannot add slides; Escape exits
  the presentation.

## Alternatives considered

- **Only add a slide via the slash menu/divider block:** rejected — too many
  steps; a dedicated button next to "+ New block" matches the editor's mental
  model.
- **Keep the lower-right overview shelf and enlarge it:** rejected — still
  feels like a panel; a true fullscreen grid plus zoom transition matches the
  expected presentation overview.
- **CSS-only scale/opacity of the entire overlay:** rejected — does not make
  the current slide visually become its grid card or a selected card become
  the stage; a positioned/scaled ghost provides the seamless FLIP transition.
