# ADR-0042: Spoiler block

- **Status:** accepted (hidden visual superseded by ADR-0049; creation/selection rules superseded by ADR-0072)
- **Date:** 2026-12-23
- **Deciders:** Kasper (project owner)

## Context

Users want to write notes that are hidden by default until deliberately
revealed, without moving the content into a private or locked item. The
hidden text should still occupy the same space in the page so revealing it
does not reflow the surrounding document, and once revealed it should be easy
to copy.

## Decision

- **Storage:** add `BlockType::Spoiler` (`"spoiler"` in the protocol/JSON),
  stored in page markdown as a fenced ```` ```spoiler ```` block. The body is
  preserved verbatim, including multiple lines.
- **Renderer:** spoiler blocks render like text blocks with inline formatting,
  but are collapsed by default (`blur` + non-editable + non-selectable) so the
  text is unreadable while keeping its line height/space. A monochrome eye
  button toggles visibility in the current session (`state.revealedSpoilers`);
  when revealed the block is editable and a copy button copies the plain text
  to the clipboard. Reveal state is intentionally not persisted.
- **Editing:** available from the slash menu and block **Turn into** menu as
  **Spoiler**; the clipboard markdown form uses a `spoiler` fence and revision
  view shows the content as a spoiler-styled block.
- **Docs/tests:** update the bundled guide; add core round-trip tests
  (`core/tests/spoiler.rs`) and renderer/UI tests
  (`test/spoiler-block.test.ts`).

## Consequences

- Positive: hidden text keeps layout stable; no new workspace schema or
  migration is needed because it is ordinary markdown; the hidden flag is
  visual, not a security boundary.
- Negative / costs: spoiler content is still in the page file and visible to
  search/AI/Git just like any other text; hiding is a display preference, not
  encryption. Reveal state resets when the page/workspace is reopened.
- Invariants/tests: spoiler fences round-trip through core and renderer;
  hidden blocks are non-editable and blurred; eye/copy controls exist; guide
  and ADR describe the behavior.
