# ADR-0116: Block context menu Move to page and Copy to page

- **Status:** accepted
- **Date:** 2026-12-29
- **Deciders:** Kasper (project owner)
- **Extends:** ADR-0071 (drag a block onto a sidebar page)

## Context

ADR-0071 added drag-to-sidebar-page moving but rejected copying. Users also
need a discoverable block context-menu action for moving or copying one block
(or a multi-block selection) to another page, with the block appended to the
target page's document.

## Decision

- **Pure copy model:** `electron/renderer/block-move-model.js` exports
  `planBlockCopyToPage(sourceBlocks, copiedUids, targetBlocks)`. It appends
  plain copies (runtime `__uid` stripped, column placement stripped) of the
  selected blocks in source order to the target while leaving both inputs
  untouched and returning `null` when no ids match.
- **Context actions:** the block handle menu lists **Move to page…** and
  **Copy to page…** for the single block or selected block group. A searchable
  page picker (`chooseBlockTargetPage`) excludes the current page, supports
  filtering, arrow focus and Escape/Enter, and returns the chosen page id.
- **Persistence:** moving reuses `moveBlocksToSidebarPage` (target-first save
  with source rollback/compaction). Copying fetches the target page, saves it
  with `planBlockCopyToPage` appended blocks, clears cached target drawing
  refs, refreshes the sidebar and leaves the source editor/history untouched.
  Copy is blocked in read-only workspaces; move is blocked on read-only
  workspaces and locked pages.

## Consequences

- Positive: moving/copying blocks between pages works from the mouse/keyboard
  block menu without drag precision; multi-block selections follow source
  order; copy never risks source data.
- Negative / costs: copy is a single target page save with no atomic protocol
  command (same two-page constraint as ADR-0071); target page picker lists
  sidebar pages (not database row pages).
- Invariants: moved/copied blocks are appended at the end of the target;
  runtime ids and column placement never persist; source untouched by copy.

## Alternatives considered

- Reuse the slash `/link-to-page` picker: tied to inserting a slash block and
  lacks move/copy semantics; a dedicated dialog is clearer.
- Add a core command for atomic copy/move: deferred for the same reason as
  ADR-0071; single-page saves preserve existing serialization/index behavior.
