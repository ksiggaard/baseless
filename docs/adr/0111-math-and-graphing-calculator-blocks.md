# ADR-0111: Math blocks and graphing-calculator blocks

- **Status:** accepted
- **Date:** 2026-12-29
- **Deciders:** Kasper Siggaard (project owner)

## Context

Pages needed to render advanced mathematical notation and function graphs
similar to a TI-style graphing calculator. Existing `code` fences with a
`math` or `graph` language were only syntax-highlighted code, with no math
rendering and no coordinate-plane plotting. Both need first-class blocks that
round-trip cleanly through markdown, work in columns, and render in Slides.

## Decision

- **First-class core block types:** `core/src/blocks.rs` gains `BlockType::Math`
  (` ```math `) and `BlockType::Graph` (` ```graph `), serialized back as the
  same fenced blocks and exposed through block JSON as `math` / `graph`
  (aliases `latex`/`equation`, `plot`/`calculator` are accepted when parsing).
  Blocks preserve text verbatim and work inside `::: columns` rows.
- **Math block:** slash command `/math` (or Turn into → Math) inserts a math
  block with an editable LaTeX source textarea and live rendered preview.
  Rendering is bundled locally with KaTeX (`npm run build:math` →
  `electron/renderer/math.bundle.js`, lazy-loaded on first math block) using
  `output: "mathml"` so no external font files, stylesheet or network request
  are required. Render is debounced 120 ms while typing; parse errors show a
  readable inline message instead of breaking the page. KaTeX 0.19.4 (MIT) is
  credited in `CREDITS.md` and Settings → About → Credits.
- **Graphing-calculator block:** slash command `/graph` inserts a graph block
  with editable calculator-style source and live SVG coordinate-plane preview.
  `electron/renderer/graph-model.js` parses lines:
  - `y = f(x)` (also `y1`, `y2`, `f(x) =`, or bare right-hand expressions),
    multiple lines/curves, `#`/`//` comments and `;` separators;
  - optional window lines `xmin`, `xmax`, `ymin`, `ymax` and `grid=on|off`
    (TI-style default window -10..10 both axes).
  Expressions use a safe recursive-descent parser/evaluator (no `eval`):
  arithmetic, right-associative powers, unary minus, implicit multiplication
  (`2x`, `2(x+1)`), `pi`/`e`, and functions `sin/cos/tan/asin/acos/atan`,
  `sinh/cosh/tanh`, `sqrt/cbrt/abs/ln/log/log10/log2/exp`, `floor/ceil/round/
  sign/trunc`, `min/max/pow/atan2/mod`. Invalid syntax/windows show inline
  errors while valid curves still render.
  Sampling splits curves at non-finite values and steep asymptote jumps; SVG
  draws grid lines, zero axes, nice tick labels and colored curves with a
  legend. Zoom −/+/Reset scales the window around its center (session state).
- **Editor chrome:** math/graph blocks render in the page editor with copy
  action, auto-sized source textarea, a hide/show formula toggle
  (`.source-hidden`) so only the rendered result is visible, keyboard focus
  support and editable source commits through normal autosave. Hidden state is
  persisted on the block as the `preview` fence token (` ```math preview ` /
  ` ```graph preview `) and `preview_only` JSON field. Slides render math/graph
  previews with the same renderers; `math` and `graph` are included in block
  menus and slide summaries.
- **Docs/tests:** `core/tests/math_graph_blocks.rs` pins markdown/JSON/columns
  round-trip; `test/graph-model.test.ts` covers parsing/evaluation/sampling/
  zoom/ticks; `test/math-graph-block.test.ts` covers KaTeX MathML output,
  renderer wiring, styles, credits, guide and this ADR. Guide pages document
  both blocks in `02-pages.md`.

## Consequences

- Positive: advanced LaTeX math and multi-curve function graphs work offline
  as real blocks, editable in the page, reusable in columns/slides, with no
  external assets. KaTeX is lazy-loaded so pages without math pay no startup
  cost.
- Negative / costs: math bundle adds ~263 KB to the app bundle and MathML
  styling depends on Chromium's native MathML renderer; graph expressions are
  `y = f(x)` functions only (no implicit 2D equations or polar/parametric
  modes yet); graph zoom resets on reload.
- Invariants: fenced markdown stays ` ```math ` / ` ```graph `; existing
  ` ```chart ` database chart blocks and ` ```mermaid ` blocks are unchanged;
  no workspace format migration is needed (previously these fences parsed as
  code blocks and now parse as math/graph blocks).
