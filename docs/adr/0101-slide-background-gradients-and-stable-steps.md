# ADR-0101: Slide background gradient overlays and stable step reveal

- **Status:** accepted
- **Date:** 2026-12-28
- **Deciders:** Kasper Siggaard (project owner)
- **Extends:** ADR-0099 (slides steps/settings/transitions)

## Context

Two readability issues showed up while polishing Slides:

1. A flat dark scrim (`backgroundDim`) is not always enough to keep text
   readable over busy background photos, and light backgrounds need the
   opposite treatment (a lighter gradient with dark text).
2. Revealing `+++` steps re-rendered the slide with only the blocks up to the
   current step, changing layout/group heights and causing already visible text
   to jump when the next step entered.

## Decision

- **Gradient overlays:** The ```slide settings block accepts
  `backgroundGradient` (`"dark"` or `"light"`) and
  `backgroundGradientStrength` (0–100, default 65 when rendered).
  `normalizeSlideSettings` validates/clamps them; `mergeSlideSettings` and the
  settings popover expose **Gradient overlay** (None / Darker gradient /
  Lighter gradient) and **Gradient strength**. `renderSlideCanvas` renders a
  `.slide-background-gradient.slide-background-gradient-dark|light` layer over
  the image/flat dim, with a top-to-bottom CSS linear-gradient and opacity
  from the strength. A light gradient adds `.slide-bg-light` on the canvas so
  slide text, cards and quotes switch to dark ink; dark/default backgrounds
  keep light text with a shadow. Removing the background clears gradient
  fields too.
- **Stable step layout:** For slides with steps, `renderSlideCanvas` always
  renders all blocks/layout (never slices blocks to the current step). Each
  step-bearing node gets `data-slide-step`; nodes after the current step are
  hidden with `.slide-step-future { opacity: 0; visibility: hidden }` so they
  still reserve their exact layout space. Nodes are marked at a fine grain:
  list rows individually, images individually, cards as a unit when their
  blocks are in one step, and columns per nested group.
- **In-place step reveal:** The presenter keeps the current slide canvas and
  updates step visibility in place with `updateStepsInPlace(revealStep,
  direction)` instead of redrawing for a step change. Advancing steps removes
  `.slide-step-future` from the new step's nodes and restarts
  `.slide-step-enter` only on those new nodes; existing visible nodes are not
  touched, so their text cannot jump or reflow and videos are not restarted.
  Backward steps simply toggle visibility; slide changes still use the
  existing transition/draw path and initialize visibility for the target step.

## Consequences

- Positive: authors can add a dark or light gradient for contrast over any
  photo; step reveals are smooth and stable with no layout jump; existing text
  keeps its exact position.
- Negative / costs: future step nodes occupy invisible space while presenting
  (intentional trade-off for stability); layout is computed from the complete
  slide, which can leave blank space for not-yet-revealed steps.
- Invariants: `.slide-step-future` must not use `display: none` (would change
  layout); overview thumbnails and editor previews render without step hiding;
  gradients only apply when a background image is configured; step navigation
  and counters are unchanged.

## Alternatives considered

- **Animate layout/height changes when content enters:** rejected — complex
  and still makes text move; reserving space is predictable and rock-solid.
- **Keep re-rendering the whole canvas but add CSS transitions:** rejected —
  re-render loses DOM state (videos) and can still shift geometry; in-place
  class updates avoid both.
- **Single radial/one-size scrim:** rejected — the user asked for explicit
  darker/lighter gradient choices; a configurable overlay covers both light
  and dark backgrounds.
