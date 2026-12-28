# ADR-0100: Slides editor accordion and whole-slide reordering

- **Status:** accepted
- **Date:** 2026-12-28
- **Deciders:** Kasper Siggaard (project owner)
- **Extends:** ADR-0094 (slides page type), ADR-0098 (new slide + fullscreen overview), ADR-0099 (steps/settings/transitions)

## Context

Slides are stored as ordinary blocks split by `---` divider blocks, and the
editor rendered those dividers as thin plain rules. The step break (`+++`) had
a much clearer labeled rule style, and editing multi-slide decks meant scrolling
through a long flat list without a way to collapse slides or move an entire
slide without moving its blocks one by one and manually repairing dividers.

## Decision

- **Accordion by slide:** On Slides pages the editor renders one collapsible
  `.slide-section` per slide (`renderSlidesAccordion`) instead of flat block
  rows. Each section has a header styled like the step break: a chevron
  collapse button, a dashed `.slide-section-rule` with a **Slide N** pill
  (`.slide-section-label`), an optional short content summary
  (`.slide-section-summary`), and hover tools (move up, move down, drag
  handle). Clicking the header or chevron toggles collapse; collapsed state is
  per page in `slidesCollapsedByPage` and hides the body with CSS
  (`.slide-section.collapsed .slide-section-body { display: none }`). The
  editor preview still shows the full slide for that header (clicking a header
  also updates the preview via `state.slidesHeaderIndex`).
- **Structural dividers stay in the model:** `---` divider blocks are still
  the on-disk separator and are still omitted from slide content. They are no
  longer rendered as standalone `.block-row` rows on Slides pages; the
  accordion headers represent them. Empty pages still render one empty slide
  section.
- **Whole-slide reordering:** `slides-model.js` exports `reorderSlides(blocks,
  fromIndex, toIndex)` and `moveSlide(blocks, index, delta)`. Both move a
  slide's full block list (settings block, steps, columns, etc.) by reference
  and rebuild canonical separators between slides; they do not mutate their
  input. The editor exposes HTML5 drag-and-drop from the header's
  `.slide-drag-handle` (drop before/after sections with `.slide-drop-before` /
  `.slide-drop-after` marks), plus `.slide-move-up` / `.slide-move-down`
  buttons. Drops are resolved as an insertion slot and mapped to a final
  index before calling `reorderSlides`; collapse state shifts with the moved
  slides (`shiftCollapsedSlides`). Read-only pages keep collapse but hide
  reorder tools.
- **Editor plumbing:** `renderBlocksForEditor` delegates to
  `renderSlidesAccordion` on Slides pages and `renderBlockRowsForList`
  elsewhere (column rows remain grouped inside each slide).
  `appendBlockRowToEditor` appends new blocks into the last slide section and
  expands it; `appendNewSlideToEditor` re-renders the accordion and focuses the
  new paragraph. Block drag/drop and file-drop insertion map DOM rows back to
  block-array indices (so hidden dividers do not skew insertion indices), and
  arrow navigation skips divider blocks while the accordion is active.
  Clicking slide headers is excluded from marquee selection.
- **Docs/tests:** slides guide updated; `test/slides.test.ts` pins the pure
  reorder helpers and the accordion markup/CSS/wiring.

## Consequences

- Positive: slide boundaries are obvious and match step-break styling; long
  decks can be folded; entire slides can be dragged or nudged in order without
  touching their internals; dividers remain ordinary markdown on disk.
- Negative / costs: divider blocks have no standalone row on Slides pages, so
  structural editing happens through slide-level affordances; the accordion
  re-renders the page on reorder (planned), and empty slide sections show a
  short placeholder.
- Invariants: `---` still splits slides and `+++` still splits steps within a
  slide; reordering preserves block object identity for content settings/steps
  and keeps one canonical divider between adjacent slides; slide content
  blocks remain ordinary blocks; read-only slides cannot reorder.

## Alternatives considered

- **Keep flat rows and only restyle divider rows:** rejected — does not give
  collapse/expand or whole-slide dragging without moving each block manually.
- **Introduce a new slide container block/schema:** rejected — breaks the
  existing markdown/block model and compatibility; the accordion is a view over
  existing divider-separated blocks.
- **Move dividers with content blocks using existing block drag:** rejected —
  selecting and dropping divider rows across slides is fiddly and error-prone;
  a slide-level reorder helper guarantees canonical separators.
