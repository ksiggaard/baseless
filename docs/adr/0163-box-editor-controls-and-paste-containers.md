# ADR-0163: In-editor box controls and container-preserving markdown paste

- **Status:** accepted
- **Date:** 2027-01-01
- **Deciders:** Kasper (project owner), implementation agent
- **Relates:** ADR-0159 (markdown containers for columns and boxes), ADR-0102 (slide layout gallery)

## Context

ADR-0159 added `::: columns` / `::: column N` / `::: box` markdown containers
and slide/editor rendering. Two gaps made them effectively invisible to users:

- Pasting markdown that contains `:::` containers into the editor parsed the
  blocks but dropped the container metadata (`columns`, `column`,
  `column_group`, `column_weight`, `box_group`, `box_variant`, `box_title`)
  because the paste handler rebuilt each block from `{type, text, checked,
  depth}`, and `looksLikeMarkdown` did not recognise a leading `:::` line. The
  pasted content became plain paragraphs, so the grouping "never got
  implemented".
- The block menu only offered **Columns ▸**; there was no way to create,
  unwrap or colour a box or edit its title without writing markdown.

## Decision

- **Paste** (`electron/renderer/md-blocks.js`, `features/block-row-view.ts`):
  `parsedBlockToEditor(parsed)` copies a parsed markdown block into an editor
  block, keeping optional fields (`checked`, `depth`, `lang`, `line_numbers`,
  `preview_only`, `caption`) and container metadata. The markdown paste path
  uses it, and `looksLikeMarkdown` recognises a leading `:::` line.
- **Box model** (`electron/renderer/box-model.js`, pure, typed by
  `box-model.d.ts`):
  - `boxRunOf(block, blocks)` → the contiguous run of blocks sharing the
    block's `box_group` (null when unboxed).
  - `boxTargetBlocks(block, blocks, selection)` → the box's blocks, else the
    block's column row (a box wraps a whole `::: columns` row), else the
    multi-selection when more than one block is selected, else the block.
  - `boxOp(block, blocks, op, { newGroupId, selection })` applies
    `"wrap"`, `"unwrap"`, `"variant:<note|tip|warn|success|danger>"` or
    `"title:<text>"`. Wrap assigns a new `box_group` with variant `note` and
    empty title and is a no-op on already boxed blocks; unwrap deletes only the
    three box fields (columns metadata stays); variant/title apply to every
    block of the box and are no-ops when unboxed. Returns `{ focusUid }` when
    changed, null otherwise.
  - **Semantics ruling:** a single selected block wraps only itself; selecting
    several blocks wraps exactly those blocks as one box; a block inside a
    column row wraps the whole row; a member of a box edits the whole box.
- **Editor UI** (`features/block-controls.ts`, `features/slides-accordion.ts`,
  `app.js`): the block handle menu gains **Box ▸** (Wrap in box / Remove box,
  the five variant choices, and a Title field) calling `boxOp` through
  `slides-accordion` (new id generator `bg-<time>-<n>`). Box cards in the
  editor render the title as an input (`block-box-title-input`) that updates
  `box_title` on every block of the box on input and commits on blur.
- **Docs**: bundled guide (`02-pages.md`) and site guides (`slides.md`,
  `block-types.md`) explain that the Cards layout makes one card per group
  (list, image run, single block or `::: box`) and how `::: box` / **Box ▸**
  control it.

## Consequences

- Positive: pasted/imported markdown keeps columns and boxes; boxes can be
  created, coloured, titled and removed without markdown; the Cards grouping
  rule is documented where users look for it.
- Negative / costs: the editor box title input adds a focusable control inside
  box cards; block-menu code grows one submenu.
- Invariants: `parsedBlockToEditor` round-trips container metadata from
  `parseMarkdownBlocks`; `boxOp` never changes `columns`/`column_group`
  metadata; variant/title/unwrap act on the full box run; tests in
  `test/box-model.test.ts` and `test/md-blocks.test.ts`.

## Alternatives considered

- **Leave `:::` as markdown-only and just document it**: rejected — the paste
  bug silently discarded containers, and discoverability inside the editor
  stays poor without **Box ▸**.
- **A dedicated "box" block type holding inner blocks**: rejected in
  ADR-0159 (grouping metadata on inner blocks keeps editing, columns, steps
  and moves working).
- **Prompt dialog for the box title**: rejected — the app avoids
  `window.prompt`; the inline title input on the box card matches other
  inline-edited fields.
