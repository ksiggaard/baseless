# ADR-0099: Slides steps, settings block, transitions, inline databases and hideable controls

- **Status:** accepted
- **Date:** 2026-12-28
- **Deciders:** Kasper Siggaard (project owner)
- **Extends:** ADR-0094 (slides page type), ADR-0098 (new slide + fullscreen overview)

## Context

Slides worked as a basic presentation, but authors asked for more expressive
decks and presenter control:

1. Revealing content in steps within one slide (like `---` splits slides).
2. Per-slide background images, layout/alignment control, and manual
   side-by-side layouts.
3. More interesting slide-to-slide transitions with a page default and
   per-slide overrides.
4. Rendering inline database views on slides (previously they fell through to
   plain fallback text).
5. Hiding the presenter's bottom control line for a clean stage.

## Decision

- **Steps (`+++`):** `+++` on its own line is a real `step` block in core and
  the renderer (`BlockType::Step`, `as_str() == "step"`), parsed/serialized as
  `+++` and converted instantly by the markdown input rule like `---`. In
  `slides-model.js`, `splitSlideSteps(blocks)` splits a slide on step blocks
  (filtering settings/dividers and empty leading/trailing steps),
  `slideStepCount` and `slideBlocksUpToStep(blocks, stepIndex)` drive the
  presenter. The presenter shows only blocks up to the current step; Next /
  ArrowRight / Space / click advances a step first, then the next slide;
  Previous / ArrowLeft goes back a step, then to the previous slide's last
  step. The counter shows `Slide X / N · Step Y / M` when a slide has steps.
  The newest step group gets `.slide-step-enter` for a subtle enter animation
  (disabled under `prefers-reduced-motion`). The editor preview and overview
  thumbnails always show the complete slide.
- **Slide settings block:** a fenced ```slide JSON code block at the top of a
  slide configures it:

  ```slide
  {
    "background": "assets/photo.webp",
    "backgroundFit": "cover",
    "backgroundPosition": "center",
    "backgroundDim": 45,
    "layout": "cover",
    "align": "center",
    "transition": "zoom"
  }
  ```

  `slides-model.js` exposes `isSlideSettingsBlock`, `parseSlideSettings`,
  `normalizeSlideSettings`, `serializeSlideSettings`, `mergeSlideSettings`,
  `slideSettingsFor` and `slideBlockRange`. Unknown/invalid fields and
  defaults are dropped; an empty settings object removes the block.
  `layout` accepts `auto` (default), `title`, `section`, `content`, `media`,
  `image-grid`, `cards`, `split` and `cover`; `align` accepts `left`/`center`.
  Settings blocks are not rendered as slide content. The preview header has a
  gear button (`.slides-settings-btn`) opening a `.slides-settings-popover`
  to edit layout, alignment, background image/fit/position/dim (`cover`,
  `contain`, position presets, 0–100% darkening scrim), this slide's
  transition, and the page-wide default transition (`properties.slide_transition`),
  so authors normally do not hand-write JSON. Background images are stored as
  workspace assets via the existing image picker/compression/store path and
  rendered behind a dimming scrim; slides with a background use light text.
- **Manual layouts / columns:** existing `::: columns` rows (blocks carrying
  `columns`/`column`/`column_group`) are grouped as a `columns` group and
  rendered as `.slide-columns` inside slides. The explicit `split` layout
  places non-media groups and media groups side by side (or splits evenly).
- **Slide transitions:** `resolveSlideTransition(slideBlocks, pageDefault)`
  picks the incoming slide's `transition` setting, else the page's
  `slide_transition`, else the default `"slide"`. Transitions: `slide`
  (direction-aware push + crossfade), `fade`, `zoom` and `none`. The presenter
  renders a fixed ghost of the outgoing slide (`.slide-transition-ghost`) and
  animates via the Web Animations API, skipping animation for reduced motion
  and cancelling/finishing cleanly on rapid navigation (`transitionAnimating`).
- **Inline databases on slides:** `inlinedb` blocks render a read-only,
  `inert` snapshot (`.slide-inline-db`) through `renderSlideInlineDatabase`
  using the same page-local inline scope (`ensureInlineScope`,
  `loadInlineTable`, `buildInlineTableData`) and `renderEditableTable` under a
  forced-readonly render flag (`forceReadonlyRender`), respecting the active
  view's layout (table/list/board/calendar/dashboard/timeline), filter, sort
  and columns. Data loads asynchronously and refreshes the editor preview and
  open presenter via `refreshSlideInlineViews`. Compact CSS scales table/list/
  board/calendar text to slide container units and hides interactive chrome.
- **Hide/show controls:** `H` toggles a `controls-hidden` state on the player
  overlay, fading/sliding the bottom control bar and overview button away;
  moving the mouse to the bottom edge (within 90px) or pressing `H` again
  brings them back. A visibility button in the control bar hides them
  directly. Escape still exits, and the overview layer still covers controls.
- **Docs/tests:** `docs/guide/docs/02-pages.md` documents steps, the settings
  block, backgrounds, columns, transitions, inline databases and controls.
  `test/slides.test.ts`, `test/block-nav.test.ts` and core input/page block
  tests pin the new behavior.

## Consequences

- Positive: authors can build richer decks without leaving the markdown/block
  editor; the gear overlaps the hand-written `slide` block so both stay in
  sync; existing Slides and ordinary pages are unaffected (`+++` is harmless
  on normal pages and rendered as a labelled "Step break" separator).
- Negative / costs: inline database snapshots reuse the full database
  renderers, so slide thumbnails/ghosts instantiate their DOM while inert and
  rely on CSS scaling to fit; very large views are clipped by the slide frame.
  Background assets count against workspace assets like any image.
  Transition ghosts clone slide canvases (videos suppressed).
- Invariants: `---` still splits slides, `+++` only splits steps within a
  slide; overview and editor preview show full slides; settings blocks and
  step blocks never count as slide content; reduced-motion skips slide
  transitions and step animations; slides never mutate databases.

## Alternatives considered

- **Use a custom block type or front-matter for slide settings:** rejected —
  a fenced ```slide JSON block matches existing chart/summary/button blocks
  and lives beside the slide it configures; front-matter would only cover
  whole pages.
- **Separate per-slide metadata in page properties:** rejected — slides are
  derived from blocks, so block-local settings stay portable and survive
  copy/move.
- **Animate transitions with CSS classes only:** rejected — the outgoing
  slide needs a snapshot at its exact stage rect for push/zoom, and WAAPI
  lets animations be cancelled/finished reliably on rapid input.
- **Make inline database snapshots editable during presentation:** rejected —
  presentation mode should never mutate data; the snapshot is inert.
- **Auto-hide controls on idle:** deferred — manual `H`/button hiding plus
  bottom-edge reveal is predictable; auto-hide can be added later.
