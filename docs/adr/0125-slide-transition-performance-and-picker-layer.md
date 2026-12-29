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

- **Clone the live slide for transition ghosts:** `cloneSlideTransitionGhost`
  deep-clones the current `.slide-canvas` instead of re-rendering blocks. It
  strips `.slide-step-enter`/`.slide-content-enter` animation classes, removes
  `--slide-step-i`, pauses cloned video/audio and removes autoplay/controls.
- **Compositor-friendly motion:** `fade`, `zoom` and `cover` use only
  `transform`/`opacity` (no animated `filter`); `blur` keeps its blur effect
  with a smaller radius. The incoming canvas gets `.slide-transition-active`
  (`will-change: transform, opacity; contain: layout paint`) and the ghost has
  `contain: layout paint style`; both are removed/cleaned after the animation.
  The player control bar no longer uses live `backdrop-filter`. Step reveals
  animate opacity/transform only with `backwards` fill; content choreography
  animates at most 8 direct `.slide-canvas-inner` children and cancels its
  Web Animations on finish. Presenter state pushes are coalesced into the next
  animation frame instead of serializing snapshots synchronously on each draw.
- **Media picker layering:** `.media-picker-overlay` gets `z-index: 600`, above
  the slide settings popover (500), so choosing a slide background is never
  obscured by settings.
- **Docs/tests:** guide updated; `test/slide-transition-perf.test.ts` pins
  picker stacking, clone-based ghosts, compositor-only branches, cleanup and
  capped choreography; this ADR is indexed.

## Consequences

- Positive: transitions avoid expensive re-rendering and full-slide filter
  repaints, so motion stays smooth while retaining direction-aware push,
  fade, zoom, cover, flip, blur, rise, wipe and staggered entrances; the media
  picker is usable from the settings popover.
- Negative / costs: cloned ghosts share a static snapshot of the old slide
  (animated GIF/video frame is frozen, matching prior `noAutoplay` behavior);
  blur remains intentionally slightly costlier only when explicitly selected.
- Invariants: reduced-motion still skips transitions/entrances; ghost clones
  never play audio/video; settings popover still closes after applying a
  background pick.
