# ADR-0119: Block captions under media and diagram blocks

- **Status:** accepted
- **Date:** 2026-12-29
- **Deciders:** Kasper (project owner)
- **Extends:** ADR-0003 (frontmatter), ADR-0067 (chart blocks)

## Context

Image, video, drawing, chart and Mermaid blocks are visual content that often
needs a short explanatory caption underneath. Blocks are the editing model and
page Markdown remains the on-disk source of truth, so a caption must belong to
its block (move, undo, copy and concurrent-merge with it) while keeping the
page file valid, readable Markdown.

## Decision

- Add an optional single-line `caption` field to the block model
  (`core/src/blocks.rs` JSON and the renderer's plain block objects). Only
  captionable blocks use it: `image`, `video`, `drawing`, and `code` blocks
  whose language is `chart` or `mermaid` (case-insensitive).
- Persist a caption as an adjacent HTML comment line immediately after the
  block:
  `<!-- baseless-caption: A short caption -->`.
  It is invisible in ordinary Markdown renderers and moves with the block.
  Ampersands and HTML comment terminators are escaped (`&amp;`, `--&gt;`) and
  decoded on parse so arbitrary text stays safe and byte-round-trips. Newlines
  become spaces because captions are single-line.
- Core `markdown_to_blocks` attaches a marker only when the previous block is
  captionable and no paragraph is pending; otherwise it stays a paragraph. Core
  `blocks_to_markdown` emits the marker after captionable blocks with a
  non-empty caption. Bytecode JSON includes `caption` only when non-empty.
- Renderer parses captions for pasted Markdown (`md-blocks.js`), renders a
  muted editable caption line under each captionable block, shows it on
  hover/focus while empty (`Add a caption…`), always shows non-empty captions,
  and saves edits through the normal block autosave path. Clipboard
  copy/cut/paste and block moves carry `caption`; read-only/revision views show
  existing captions but cannot edit them.

## Consequences

- Positive: captions look and behave like part of the visual block, survive
  undo/redo, cross-page move/copy, concurrent merge and session reloads, and
  remain unobtrusive in the raw Markdown file.
- Negative / costs: captions add one HTML comment line per captioned block;
  captions are plain single-line text (no rich formatting); switching a
  code block away from chart/mermaid stops rendering/emitting its caption.
- Invariants: empty captions emit no marker; caption markers never attach to
  paragraphs or unsupported blocks; serialized captions cannot break out of
  their HTML comment.

## Alternatives considered

- **Markdown image/link titles (`![alt](url "caption")`):** standard for images
  and videos, but there is no equivalent for fenced drawing/chart/Mermaid
  blocks, so it would split the format by block type and alter existing image
  line parsing.
- **Separate caption paragraph block:** easy to render but not attached to its
  media block; deleting, moving, copying or merging the block would leave or
  lose captions independently.
- **Fence info/attribute token (`caption=…`):** needs URL/quote escaping in
  info strings and image attr braces, and reads poorly in raw files.
