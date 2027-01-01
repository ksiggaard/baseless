# ADR-0164: Slide syntax help popover in the slide preview

- **Status:** accepted
- **Date:** 2027-01-01
- **Deciders:** Kasper (project owner), implementation agent
- **Relates:** ADR-0159 (markdown containers for columns and boxes), ADR-0163 (editor box controls), ADR-0102 (slide layout gallery)

## Context

Slides accept markdown syntax that is not visible in the editor UI: `---` for a
new slide, `+++` for a step, `::: columns` / `::: column N` for columns and
`::: box [variant] [title]` for grouped cards. The Cards auto-layout rule (one
card per group: a list, a run of images, a single block or one box) is also
not discoverable while editing, which led users to see "four boxes" instead of
the grouping they meant. The bundled guide documents it, but the slide view
itself gave no hint.

## Decision

- **Help button** (`slides-pages.ts`): the slide preview header (`renderSlidesPreviewPanel`)
  gains a `?` button (`.slides-help-btn`, `aria-label="Slide syntax help"`)
  before the settings button. Clicking it toggles a popover
  `.slides-help-popover` (`role="dialog"`, `aria-label="Slide syntax"`). It
  closes on Escape, on a click outside (not inside the popover or on the
  button), and clicking the button again closes it. Placement reuses the
  existing `chooseSlideSettingsPlacement` model (through
  `positionSlidesSettingsPopover`), so it stays in the viewport and avoids
  covering the live preview.
- **Content model** (`electron/renderer/slide-help-model.js`, typed by
  `.d.ts`): `SLIDE_SYNTAX_HELP` — sections for Slides and steps (`---`,
  `+++`), Boxes (`::: box`, variants `note`/`tip`/`warn`/`success`/`danger`,
  title), Columns (`::: columns`, `::: column`, `::: column 2` weights),
  Nesting, and the box/columns menu (`Box ▸` / `Columns ▸`) — and
  `SLIDE_SYNTAX_EXAMPLE`, a two-columns-of-boxes markdown snippet that the
  renderer parser parses into a columns group containing boxes.
- **Docs**: guide `02-pages.md` mentions the `?` help button next to the
  preview; `web/guides/slides.md` mentions the syntax cheat sheet.

## Consequences

- Positive: users discover slide grouping syntax where they edit slides, with
  a copyable example; the content is plain data and testable
  (`test/slide-help.test.ts`, `test/e2e/slide-help.e2e.ts`).
- Negative / costs: one more popover to keep in sync with the guide text; the
  help copy must be updated if the container syntax changes.
- Invariants: the help text always lists all five box variants and the
  `::: column N` weight syntax; the example parses into a valid columns group
  with a box inside a column.

## Alternatives considered

- **Put the syntax list in the preview hint line**: rejected — the hint is one
  short line; the full syntax would clutter the preview.
- **Link to the bundled Documentation instead**: rejected — docs are a separate
  read-only workspace; an in-place popover keeps the syntax at hand while
  editing, and the popover includes the same content.
