# ADR-0046: Empty paragraph marker in page markdown

- **Status:** accepted
- **Date:** 2026-12-24
- **Deciders:** Kasper (project owner)

## Context

The block editor keeps virtual spacing blocks as empty `paragraph` blocks, and
`save_page` serializes those blocks back to markdown on disk. Non-empty blocks
are separated by a single blank line, while an empty paragraph serialized to an
empty string and blank lines were skipped by `markdown_to_blocks` (and stripped
at the start/end of a body). Leaving and returning to a page therefore dropped
empty spacing paragraphs, even though the editor deliberately created them.

## Decision

- **On-disk form:** serialize an empty `Paragraph` block as a standalone
  `<!-- Space -->` line in page markdown (`EMPTY_PARAGRAPH_MARKER` in
  `core/src/blocks.rs`). `markdown_to_blocks` maps a line whose trimmed text is
  that marker (case-insensitively, plus the legacy `<!-- empty -->` spelling
  from earlier dev builds) back to `BlockType::Paragraph` with empty text.
- **Parser scope:** only exact marker lines are interpreted; ordinary blank
  lines keep their existing separator behaviour, and other empty block types
  keep their existing markdown forms (`- `, `1. `, `> `, `# `, fenced blocks).
- **Renderer parity:** `electron/renderer/md-blocks.js` recognizes the same
  marker for pasted/revision markdown, and `blockMarkdownForClipboard` emits it
  for an empty paragraph so copy/paste preserves spacing blocks too.
- **Compatibility:** this extends the existing markdown format; existing pages
  need no migration and a page with no empty paragraphs is written exactly as
  before.

## Consequences

- Positive: spacing paragraphs and runs of empty blocks round-trip through
  save/reload and copy/paste; the marker is an invisible HTML comment in
  ordinary markdown renderers and one readable line in Git diffs.
- Negative / costs: a page that intentionally contains a literal standalone
  `<!-- Space -->` (or legacy `<!-- empty -->`) line is now parsed as an empty
  paragraph instead of text.
- Invariants: `core/tests/blocks.rs` and `core/tests/page_blocks.rs` pin the
  markdown and protocol round-trips; `test/md-blocks.test.ts` pins the renderer
  parser. The bundled guide documents the marker.

## Alternatives considered

- **Preserve runs of multiple blank lines:** rejected because blank lines are
  ordinary markdown formatting, leading/trailing newlines are trimmed, and
  existing documents would gain unintended empty blocks.
- **Zero-width space or nbsp:** rejected as invisible, fragile to trimming, and
  indistinguishable from real text.
- **Persist block IDs/JSON in markdown:** rejected as a much larger on-disk
  format change requiring a migration for a spacing-only fix.
