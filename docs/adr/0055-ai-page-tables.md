# ADR-0055: AI page writes convert Markdown pipe tables into Baseless table blocks

- **Status:** accepted
- **Date:** 2026-12-25
- **Deciders:** Kasper (project owner)

## Context

Baseless pages have a first-class interactive table block stored as a fenced
`table` block with a JSON body (`columns`, `rows`, `cells`, `headerRow`,
merges and widths), parsed in `core/src/blocks.rs` and rendered/edited by the
table editor. The AI assistant naturally writes GitHub-flavored Markdown pipe
tables, which page markdown parsing does not treat as a table block, so tables
requested from the assistant appeared as plain pipe text instead of proper
tables.

## Decision

- **Pure converter:** `electron/renderer/ai-page-tables.js` scans Markdown
  outside fenced code blocks for GFM pipe tables (header row + delimiter row
  of `:?-{3,}:?` cells + data rows, with optional outer pipes and `\|`
  escapes). Each table is converted into the exact fenced `table` JSON shape
  used by the page table editor, with `headerRow: true` and inline Markdown
  preserved in cells (including links, bold, etc.), capped to the table model
  limits.
- **Automatic on AI page writes:** `create_page` and `update_page` run
  `convertMarkdownTables` on their Markdown before `save_page` in every mode.
  Existing fenced `table` JSON blocks are left untouched, so editing pages
  that already contain table blocks does not corrupt them.
- **Prompt/tool guidance:** `create_page`/`update_page` descriptions and the
  Build/Web mode prompts tell the assistant to write normal GFM pipe tables and
  not hand-write fenced table JSON; Baseless handles the conversion. The guide
  documents the behaviour and ADR-0054's page-writing workflow now includes
  tables.
- **No core format change:** the conversion targets the existing table block
  format, so no Rust protocol or migration changes are needed.

## Consequences

- Positive: assistant-written tables render as real editable Baseless tables
  with header styling, and users can keep using familiar Markdown table syntax
  in prompts. Links and inline formatting inside cells survive conversion.
- Negative / costs: Markdown pipe tables do not express merged cells, column
  widths or column types; those remain editable afterwards in the table block.
  The converter is Markdown subset based (no multi-line cells/HTML tables) and
  caps very large tables to the table model's 40×20 limits.
- Invariants/tests: `test/ai-page-tables.test.ts` pins conversion, cell
  formatting, multiple tables, escaped pipes, code-fence preservation and
  parsing as `table` blocks; `test/ai-modes.test.ts`, `test/ai-tools.test.ts`
  and `test/ai-ui.test.ts` pin prompt/tool/app wiring.

## Alternatives considered

- **Ask the model to hand-write fenced `table` JSON:** rejected; error-prone
  and token-heavy, especially with IDs for every row and column.
- **Teach a Markdown pipe table renderer in `blocks.rs`:** rejected as a
  format change; Baseless already chose fenced JSON for lossless merges,
  widths and column types (ADR/spec 2026-12-19-table-block).
- **Add a separate `create_table` AI tool:** rejected for simplicity; the
  assistant already writes Markdown tables and the conversion applies to both
  `create_page` and `update_page` without extra tool steps.
