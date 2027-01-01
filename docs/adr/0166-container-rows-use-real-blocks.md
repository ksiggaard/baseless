# ADR-0166: Column cells and boxes render from the real block objects

- **Status:** accepted
- **Date:** 2027-01-01
- **Deciders:** Kasper (project owner), implementation agent
- **Relates:** ADR-0159 (markdown containers), ADR-0163 (box editor controls), ADR-0165 (typed container markdown)

## Context

`renderBlockRowsForList` (ADR-0159) rendered the blocks of a `::: columns`
row's cells and of a `::: box` from shallow **copies** with the container
metadata stripped (`{ ...block, columns: 0, column: 0, column_group:
undefined, column_weight: undefined, box_group: undefined, … }`). That hid the
metadata from the renderer but broke identity everywhere the editor uses the
block object:

- `onBlockInput` wrote `block.text` on the copy, so typing in a column cell
  or a box was **not saved** (the markdown kept the old text).
- `blocks.indexOf(block)` was `-1` for a cell/box block: the `+` button
  (`insertBlockBelow`) spliced the new block at index 0 (**top of the page**),
  which made the active block's slide index 0 — the slide preview jumped to
  "Slide 1 of N" and the columns/content were not shown.
- Enter splits and Backspace/Delete merges operated with index `-1` or across
  the container boundary.

## Decision

- **Render real blocks** (`slides-accordion.ts::renderBlockRowsForList`): the
  column-cell and box recursions receive the real blocks from `blocks`; an
  extra `ctx` describes container metadata already rendered by an outer call:
  - `plainColumns`: the set of blocks of the column row being rendered — their
    `columns`/`column` fields are ignored inside the cells (they still group
    into boxes that live inside a column).
  - `skipBoxGroups`: box groups already wrapped by the outer call (the
    row-level box of `::: box` around `::: columns`). A `::: box` inside a cell
    still renders through the box branch.
  The row branch still computes the row with `columnRowOf(b, blocks)` (real
  blocks, so the group check works), reads `rowBox` and the column weights
  from real blocks, and the box branch groups consecutive blocks with the
  same `box_group`.
- **New blocks inherit the container** (`inheritContainerFields(to, from)` in
  `block-controls.ts`, exported and passed to `block-row-view.ts`):
  - `insertBlockBelow` (`+` button and its callers) copies `columns`,
    `column`, `column_group`, `column_weight` and `box_group`, `box_variant`,
    `box_title` onto the new paragraph, so it stays inside the column/box
    (the page re-renders the cell; the preview stays on the same slide).
  - The Enter split in `onBlockKeydown` copies the same fields onto the
    block after the caret.
- **No merging across container boundaries** (`block-row-view.ts`): a
  Backspace/Delete `merge-prev`/`merge-next` intent is dropped unless the
  neighbour is in the same cell (same `columns`/`column`/`column_group` and
  same `box_group`).
- **Editor `Columns ▸` / `Box ▸` menus** now act on the real cell block
  (`block.columns >= 2`, `box_group` present), so columns actions operate on
  the row (per ADR-0165's "a row is one unit" rule) instead of no-ops on a
  copy.

## Consequences

- Positive: text edits inside columns and boxes persist; the `+` button adds
  the block inside the cell and no longer resets the preview; the active
  block, undo/redo, box menu and columns menu all see the same objects.
- Negative / costs: the renderer must pass context instead of stripped copies;
  a `::: box` inside a column keeps its `box_group` on blocks that also carry
  the row's `columns` metadata (already true in the data).
- Invariants: no shallow block copies are created for rendering; edits mutate
  `blocks` directly; `renderBlockRowsForList` remains a pure render step.
  Tests: `test/e2e/container-edits.e2e.ts` (cell edit persists, `+` stays in
  the column and preview stays on the slide, box edit persists), plus
  `test/e2e/box-controls.e2e.ts`, `test/slides.test.ts`.

## Alternatives considered

- **Sync copies back to the real block after edits / wrap blocks in mutable
  proxies**: rejected — many handlers mutate `block` directly; a proxy or
  copy-sync layer would have to intercept every field and is easy to miss.
- **Keep copies and pass a `source` lookup for index-based helpers**: rejected
  — every `blocks.indexOf`, `splice`, merge and menu handler would need the
  mapping, which is exactly where the bugs were.
