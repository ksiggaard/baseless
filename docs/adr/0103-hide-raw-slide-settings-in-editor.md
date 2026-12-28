# ADR-0103: Hide the raw slide settings block in the Slides editor

- **Status:** accepted
- **Date:** 2026-12-28
- **Deciders:** Kasper Siggaard (project owner)
- **Extends:** ADR-0099 (slide settings block/popover), ADR-0100 (slides accordion), ADR-0102 (visual layout picker)

## Context

Slide settings are persisted as a hidden-by-convention fenced ```slide JSON
code block at the top of a slide. The block editor still rendered that block as
a visible code block in the Slides accordion, forcing end users to look at JSON
even though the settings popover already offers visual controls (including the
layout gallery, background image/gradient and transitions).

## Decision

- **Never render the settings block in the Slides editor:** `renderSlidesAccordion`
  filters settings blocks out of the accordion body, just as it filters
  `---` dividers out of slide content. The JSON block stays in the page blocks
  and markdown on disk, so settings remain portable and hand-editable, but end
  users do not see it in the editor.
- **Keyboard/editor navigation skips hidden structural blocks:**
  `isSlidesStructuralBlock(block)` treats divider blocks and ```slide settings
  blocks as structural on Slides pages; `applyBlockNav` skips over both while
  the accordion is active, and block drop/navigation math continues to map DOM
  rows back to block-array indices.
- **Visual settings from every slide:** each editable slide accordion header
  gains a tune button (`.slide-section-settings`) that opens the visual
  `openSlideSettingsPopover` for that slide directly. It shows an accent dot
  when the slide has settings (`.has-settings`) and its tooltip summarizes the
  active layout/background/gradient/transition (`slideSettingsTitle`). The
  preview header's settings gear remains available as before; both edit the
  same settings block invisibly.
- **Read-only pages** keep collapse and header labels but hide the settings
  tool along with move/drag tools, matching the preview gear behavior.
- **Docs/tests:** guide updated; `test/slides.test.ts` pins the filtering,
  navigation skip, header settings button, CSS and this ADR.

## Consequences

- Positive: decks look like slides, not JSON; all settings are reachable from
  the visual popover; active settings are signaled by the header dot + tooltip.
- Negative / costs: the ```slide block cannot be edited directly as a code
  block in the editor anymore (change the raw file or use the settings UI);
  hidden structural blocks are not selectable/deletable from the editor as
  ordinary blocks.
- Invariants: settings blocks remain real page blocks serialized as ```slide
  JSON; hiding affects only the Slides editor view and not parsing,
  preview/presentation rendering or reordering.

## Alternatives considered

- **Render the JSON as a collapsible "Slide settings" code card:** rejected —
  still exposes JSON; the visual popover already communicates the settings.
- **Remove settings blocks from the page model entirely:** rejected — breaks
  portability/compatibility with markdown files and ADR-0099; hiding the view
  keeps the on-disk format stable.
- **Only keep the preview header gear:** accepted, but adding a per-slide
  header button makes settings discoverable directly on each accordion card;
  both remain wired to the same popover.
