# ADR-0159: Markdown containers for columns and boxes (weighted columns, nested boxes)

- **Status:** accepted
- **Date:** 2027-01-01
- **Deciders:** Kasper (project owner), implementation agent
- **Relates:** ADR-0094 (slides page type), ADR-0102 (slide layout gallery), ADR-0095 (feature playbook)

## Context

Slides and pages can lay blocks out in equal-width columns (`::: columns` with
`::: column` sections, stored as `columns` / `column` / `column_group` block
metadata) and slide cards group body blocks automatically. Users want more
control over groupings in slides: boxes (a bordered card grouping blocks,
with an optional title and accent colour) and columns with uneven widths,
usable together (boxes side by side in columns; a box framing a column row;
a column row inside a box).

## Decision

- **Markdown containers** (`core/src/blocks/markdown.rs`, mirrored by the
  renderer paste parser `electron/renderer/md-blocks.js`):
  - `::: columns` holds two to four `::: column [weight]` sections, each
    closed by `:::`. The optional weight after `column` (1–4, default 1)
    makes a column wider relative to the others. Canonical output omits
    weight 1 (`::: column`), and an empty column keeps the legacy blank form.
  - `::: box [variant] [title]` … `:::` groups its inner blocks into a card.
    Variants: `note` (default, omitted in canonical output), `tip`, `warn`,
    `success`, `danger` (aliases hint/warning/caution/ok/done/error/important
    normalize to them); the remaining words on the header line are the title.
    Unknown first words are treated as the title with variant `note`.
  - Containers nest: a box may wrap a column row and a column row may hold
    boxes (one per column or a box in some columns). Unterminated containers
    are kept as plain text.
  - Every container's blocks carry metadata fields on `Block`:
    `column_weight: u8` (1..=4, omitted from JSON when 1) and `box_group:
    Option<String>`, `box_variant: String`, `box_title: String` (JSON:
    `box_group`, `box_variant`, `box_title?`). Container group ids come from a
    process-wide counter (`col-N` / `box-N`) so nested parses never collide.
    Existing JSON without these fields reads unchanged.
- **Slide model** (`electron/renderer/slides-model.js`):
  - `groupSlideBlocks` produces `{kind:"columns", columns, columnsCount,
    weights}` (weights from `column_weight`) and `{kind:"box", variant, title,
    blocks, children}` groups. A box wrapping a whole column row is the outer
    group (its child is the columns group); a box inside one column is a box
    group within that column. A slide containing a `::: box` is not
    auto-converted to the cards layout (it would wrap the box in another
    card); an explicit `layout:"cards"` renders a box group as its own card
    (`.slide-card-box`) instead of wrapping it.
- **Rendering**:
  - Slides (`electron/renderer/features/slides-pages.ts`): weighted columns
    use `minmax(0,Nfr)` grid tracks; boxes render as `.slide-box
    .slide-box-<variant>` with `.slide-box-title` and `.slide-box-body`
    (styles in `styles/slides.css`, including background-image variants).
  - Editor (`electron/renderer/features/slides-accordion.ts`):
    `renderBlockRowsForList` wraps box blocks in `.block-box
    .block-box-<variant>` (`.block-box-title`, `.block-box-body`) and uses
    weighted grid tracks for column rows (`styles/base.css`). Adding a column
    to a box-wrapped row keeps the new column inside the box.
  - Moving/copying blocks to another page (`block-move-model.js`) drops
    container metadata (`column_weight`, `box_*`) like the other column
    fields.
- **Guidance/docs**: `docs/guide/docs/02-pages.md` (Columns/Boxes section),
  the AI feature guide (`pages-blocks`, `slides`; shared JSON regenerated),
  and the `update_page` tool description.

## Consequences

- Positive: slides and pages gain real grouped cards (`::: box`) with
  variant colours/titles, uneven columns (`::: column 2`), and nesting; the
  on-disk markdown stays readable and round-trips exactly (canonical form);
  existing `::: columns` content is unchanged.
- Negative / costs: more block metadata fields to carry through copy/move and
  editor operations; nested containers add parser complexity (a single
  stack-based scanner in core and renderer must stay in sync).
- Invariants: `markdown_to_blocks` / `blocks_to_markdown` round-trip all
  container shapes (including nesting and empty columns); JSON omits default
  weight and default `note` variant; plain blocks carry no container JSON
  fields; unterminated containers remain paragraphs.

## Alternatives considered

- **Slide-only syntax (a custom ` ```box ` fence or slide settings)**: rejected —
  containers are useful on ordinary pages too, and the existing `::: columns`
  fence is already the markdown container syntax.
- **A separate `box` block type holding raw inner markdown**: rejected —
  grouping metadata on inner blocks lets existing block editing, columns,
  moving and steps keep working unchanged.
- **Per-column weights on a `::: columns 2 1` header**: rejected — ambiguous
  with implicit first sections and harder to edit; weights live on the
  `::: column N` header where the column starts.
