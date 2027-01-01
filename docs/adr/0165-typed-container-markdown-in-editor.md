# ADR-0165: Typed container markdown in the editor and list-run box wrapping

- **Status:** accepted
- **Date:** 2027-01-01
- **Deciders:** Kasper (project owner), implementation agent
- **Relates:** ADR-0159 (markdown containers), ADR-0163 (box editor controls and paste), ADR-0164 (slide syntax help popover)

## Context

The slide syntax help (ADR-0164) shows `::: box … :::` and `::: columns … :::`
as markdown. Users typed those lines directly into the block editor: they
became plain paragraphs (`::: box`, the bullets, `:::`), so the Cards layout
rendered three cards instead of one box. Container syntax was only applied on
file load and markdown paste.

Separately, **Box ▸ → Wrap in box** on a bullet wrapped only that single list
item, splitting the list — even though a consecutive list run is one layout
group (one card) in `groupSlideBlocks`, like a column row.

## Decision

- **Typed container conversion** (`electron/renderer/typed-container-model.js`,
  typed by `.d.ts`): `typedContainerConversion(closer, blocks)` scans
  backwards from a closing `:::` block with a closer/opener balance
  (`::: box`, `::: columns`, `::: column` openers); when the balance returns
  to 0 at a `::: box` or `::: columns` opener, the typed range
  `[opener..closer]` is rebuilt as markdown lines (`blockMarkdownForContainer`
  serializes block types; typed `:::` lines stay verbatim) and re-parsed
  through `parseMarkdownBlocks` (the same paste parser). The parsed blocks
  (with container metadata and fresh `__uid`s) replace the range.
  `typedContainerForEdit(editedBlock, blocks)` is the editor trigger: on any
  input in a text block (`onBlockInput` in `block-row-view.ts`) it scans
  forward (up to 200 blocks, stopping at a divider/step) for a `:::` closer
  whose converted span contains the edited block. So the conversion fires
  whether the closing `:::` was just typed, a pre-typed skeleton is filled
  in, or a typo in the header is fixed. The page re-renders and the caret
  lands on the last block inside the container. An empty box (`::: box` then
  `:::`, which parses to no blocks) becomes one empty paragraph carrying the
  box metadata; the opener's variant/title come from `parseBoxHeader`
  (exported from `md-blocks.js`). Malformed typed ranges (no opener, a lone
  `::: column` section, ranges containing existing containers) are left as
  text. `::: columns` with `::: column [N]` sections and nesting convert the
  same way because the parser handles them.
- **List-run wrapping** (`box-model.js`): `boxTargetBlocks` targets, in
  order: the whole box run → the whole column row → an explicit multi-selection
  → the whole contiguous list run (bullet/numbered/todo) for a list item →
  the block itself. So **Wrap in box** on a bullet boxes the whole list.
- **Help popover layout** (`slides-pages.ts`, `styles/slides.css`,
  `slide-help-model.js`): the popover is 760px wide with its sections in a
  two-column CSS flow (`.slides-help-columns`, one column on narrow screens),
  and it mentions that typed lines convert at the closing `:::` and that
  `::: column` sections convert too. When avoiding the preview would force a
  cramped internal scroll, the help (unlike the settings popover) re-positions
  with `avoidPreview: false`, covering the preview rather than scrolling; the
  natural height is measured before placement (`maxHeight: none`).

## Consequences

- Positive: typing the documented container syntax in the editor works like
  the other markdown input rules (`---`, `+++`, headings, lists); wrapping a
  list item keeps the list in one card; the help sheet is shorter and wider.
- Negative / costs: another input path mutates a block range; the backwards
  balance is deliberately simple (text-block `:::` lines only, no sections
  without `::: columns`).
- Invariants: `typedContainerConversion` returns null on non-closer blocks and
  malformed ranges; `typedContainerForEdit` only converts spans containing the
  edited block and never crosses a slide divider; converted blocks carry the
  parser's container metadata;
  a box with bullets saves as `::: box …\n- …\n:::`; tests in
  `test/typed-container.test.ts`, `test/box-model.test.ts`,
  `test/slide-help.test.ts` and `test/e2e/box-controls.e2e.ts`.

## Alternatives considered

- **Add `::: box` / `:::` as new container-delimiter block types**:
  rejected — the block model stores container metadata on the inner blocks;
  delimiter block types would touch core serialization and every editing flow.
- **Only document Box ▸ and remove syntax from the help**: rejected — typing
  markdown is the fastest path for authors who know it, and the syntax is the
  on-disk format; the input rule makes the documented syntax true in the editor.
- **Wrap only the single list item**: rejected — a list is one card group in
  every slide layout; wrapping one item silently split the list.
