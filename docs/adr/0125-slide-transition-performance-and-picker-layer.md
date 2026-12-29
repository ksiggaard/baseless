# ADR-0125: Smooth slide transitions and media picker stacking

- **Status:** accepted
- **Date:** 2026-12-29
- **Deciders:** Kasper (project owner)
- **Extends:** ADR-0123 (slide motion)

## Context

Slide-to-slide transitions could stutter on media-heavy slides. Each
transition re-rendered the outgoing slide through `renderSlideCanvas`, then
animated full-slide `filter: blur/brightness` effects while a live
`backdrop-filter` control bar sat over the moving canvas. Content choreography
also animated up to 16 nested nodes and left forward-filling animations alive.
Separately, choosing a slide background opened the media picker under the
slide settings popover because `.confirm-overlay` (z-index 210) sat below
`.slides-settings-popover` (z-index 500).

## Decision

- **Reuse the live slide as the outgoing layer:** `detachSlideTransitionCanvas`
  moves the current `.slide-canvas` into a fixed transition layer instead of
  cloning or re-rendering it. It strips live animation classes and controls
  from any video/audio, then removes the layer once the transition completes.
  The next slide is pre-rendered during idle time (`preloadNextSlide`,
  `requestIdleCallback`) when it has no async media/database blocks, and reused
  directly by `draw({ canvas })` on the next navigation; stale preloads are
  cancelled on refresh/cleanup.
- **Compositor-friendly motion:** `fade`, `zoom` and `cover` use only
  `transform`/`opacity` (no animated `filter`); `blur` keeps its blur effect
  with a smaller radius. The incoming canvas gets `.slide-transition-active`
  (`will-change: transform, opacity; contain: layout paint`) and the ghost has
  `contain: layout paint style`; both are removed/cleaned after the animation.
  Outgoing layers exit quickly (`OUT_MS = 240`) to full opacity 0 and sit
  below the incoming canvas (`z-index` 1 vs active `z-index` 2), while incoming
  slides settle at `IN_MS = 340`, so no outgoing slide lingers over the next
  one. The player control bar no longer uses live `backdrop-filter`. Step
  reveals animate opacity/transform only with `backwards` fill; content choreography
  animates at most 8 direct `.slide-canvas-inner` children and cancels its
  Web Animations on finish. Presenter state pushes are coalesced into the next
  animation frame and deferred while a transition/overview animation is
  running; the current preview reuses the live stage canvas instead of
  re-rendering it.
- **Media picker layering:** `.media-picker-overlay` gets `z-index: 600`, above
  the slide settings popover (500), so choosing a slide background is never
  obscured by settings.
- **Docs/tests:** guide updated; `test/slide-transition-perf.test.ts` pins
  picker stacking, live-canvas outgoing layers, idle pre-rendering, deferred
  presenter snapshots, compositor-only branches, cleanup and capped
  choreography; this ADR is indexed.

## Consequences

- Positive: transitions avoid expensive re-rendering and full-slide filter
  repaints, so motion stays smooth while retaining direction-aware push,
  fade, zoom, cover, flip, blur, rise, wipe and staggered entrances; the media
  picker is usable from the settings popover.
- Negative / costs: idle pre-rendering keeps one detached slide canvas in
  memory (skipped for async inline-database/drawing slides); blur remains
  intentionally slightly costlier only when explicitly selected.
- Invariants: reduced-motion still skips transitions/entrances; the outgoing
  layer is the same DOM node and is removed after the transition; settings
  popover still closes after applying a background pick.
