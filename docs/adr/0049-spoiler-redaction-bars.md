# ADR-0049: Spoiler blocks hide text with redaction bars

- **Status:** accepted (selection and creation behaviour superseded by ADR-0072)
- **Date:** 2026-12-25
- **Deciders:** Kasper (project owner)

## Context

ADR-0042 rendered hidden spoiler text with a CSS `blur` and reduced opacity.
Blurred text can still hint at word shapes and looks inconsistent with the
app's crisp, flat surfaces (and is awkward on e-ink/low-end rendering).

## Decision

- **Redaction bars instead of blur:** when a spoiler is hidden, its editable
  area contains `.spoiler-redacted` with one `.spoiler-redact-line` per line;
  each line holds `.spoiler-redact-bar` spans with varying widths expressed in
  CSS `ch` units (`style="width:<n>ch"`). Bars use `background: currentColor`
  so they match the block's text colour, and lines use the same 1.7em
  min-height as editable text. The editable remains non-editable,
  non-selectable and pointer-events-none while hidden; eye reveal, copy button
  and session-only reveal state are unchanged.
- **Deterministic "random" lengths:** `electron/renderer/spoiler-block.js`
  exports `spoilerRedactionLines(text)`, which hashes the text into a small
  PRNG and groups each line into bars of 1–14 `ch`, separated by an
  approximate 1ch gap. The same text always produces the same bar layout
  (stable across re-renders), while different lines/text vary in length.
  Empty lines stay as empty line containers so multiline spacing is kept.
- **Revision view:** revision history keeps its muted spoiler-styled text
  block (read-only snapshot); the redaction bar treatment is for editable
  hidden spoiler blocks.

## Consequences

- Positive: hidden content is fully opaque at a glance, matches the text
  colour, and no blur/filter is needed; deterministic widths avoid flicker
  when blocks rerender; line count and approximate width still preserve page
  spacing.
- Negative / costs: wrapping is approximate because bar widths are in `ch`
  rather than measured glyphs; very long lines may wrap slightly differently
  than the hidden text; hidden text is still in the source/page file (not
  encryption).
- Invariants/tests: `test/spoiler-block.test.ts` pins deterministic varied
  widths in `ch`, the redaction DOM/CSS, absence of blur, eye/copy controls,
  guide/ADR mentions; `core/tests/spoiler.rs` still pins fence round-trips.

## Alternatives considered

- **Keep blur and tweak opacity/blur radius:** rejected — still looks blobby
  and hints at word shapes.
- **Use a solid block per line (one bar):** rejected; varying blocks better
  suggest redacted text and match the requested look.
- **Use JavaScript-measured pixel widths from actual glyphs:** rejected for
  now; `ch` widths need no measurement/reflow and are simple and stable.
