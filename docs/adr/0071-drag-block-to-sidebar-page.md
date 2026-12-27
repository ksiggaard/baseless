# ADR-0071: Drag a block onto a sidebar page to move it between pages

- **Status:** accepted
- **Date:** 2026-12-26
- **Deciders:** Baseless maintainers

## Context

Block handles already support dragging blocks to reorder them, create column
rows, and stack blocks within a column on the current page. Users also want to
move a block from one page to another without cutting and pasting: drag a
block's handle onto another page row in the sidebar. The expected result is
for the block to be removed from the source page and appended to the end of
the target page's document.

Pages are separate Markdown files written through `save_page`; the core has no
single atomic "move block between pages" command. Moving therefore needs a
clear failure order so a failed save does not silently lose the block.

## Decision

- **Pure model:** `electron/renderer/block-move-model.js` exports
  `planBlockMoveToPage(sourceBlocks, movedUids, targetBlocks)`. It removes the
  dragged blocks (in source order) from the source, keeps their runtime
  `__uid` fields only on the open source editor's remaining blocks, strips
  runtime keys from the transferred blocks, resets their column-row placement
  (moved blocks are appended as plain blocks), and appends them to the end of
  the target block array. If the source becomes empty it keeps one empty
  paragraph so the editor remains usable. Column rows left behind in the
  source are compacted (2-column rows stay 2 columns; single leftovers become
  plain blocks).
- **Drag interaction:** dragging a block handle tracks the sidebar page row
  under the pointer (`sidebarPageDropTarget`), highlights it with
  `.block-page-target`, and suppresses the editor drop indicators while over a
  valid target. Dropping on the current page row is ignored; dropping on a
  different page row calls `moveBlocksToSidebarPage`. Multi-block selections
  move together through the existing drag group.
- **Persistence and failure handling:** the renderer fetches the target page
  (`page`), saves the target first (`save_page` with the existing target blocks
  plus appended moved blocks), then saves the source with the remaining
  blocks. If the target save fails, the source is untouched. If the source
  save fails, the target is restored to its previous blocks and a toast reports
  the failure. On success the open source editor's blocks are replaced in
  place, the selection is cleared, page history records the source snapshot,
  and the sidebar/page rerender.
- **Limits:** only sidebar page rows are targets (not databases or non-page
  rows). The feature respects read-only workspaces and page locks through the
  existing controls and `save_page` validation.

## Consequences

- Positive: moving blocks between pages is a direct drag gesture; source and
  target stay consistent on ordinary failures via target-first save + rollback;
  no protocol or on-disk format change is needed.
- Negative / costs: cross-page moves are two sequential file saves rather than
  a single atomic core operation; a rollback can also fail (reported to the
  user, leaving the moved block in both pages rather than losing it). The
  target is reloaded from disk per drop.
- Invariants: moved blocks are appended at the very end of the target
  document; runtime ids are not persisted to the target; source column rows
  are compacted; empty source keeps one empty paragraph; `planBlockMoveToPage`
  never mutates its inputs.

## Alternatives considered

- **Add a core `move_block` protocol command writing both pages atomically.**
  Deferred: both pages are single Markdown files and the existing `save_page`
  path already owns serialization/index refresh; a renderer two-save plan with
  rollback satisfies the feature without expanding the protocol. A future core
  command can replace `moveBlocksToSidebarPage` if cross-file transactions are
  needed.
- **Copy instead of move.** Rejected: the requested behaviour is moving — the
  block disappears from the source page.
- **Preserve column layout in the target.** Rejected: a moved block is a
  single appended block at document end; preserving a partial column row would
  either orphan columns or create a new grid row unexpectedly.
