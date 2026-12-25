# ADR-0057: AI assistant creates inline drawings from grouped nodes and connections

- **Status:** accepted
- **Date:** 2026-12-25
- **Deciders:** Kasper (project owner)
- **Extends:** ADR-0037 (drawing block format/renderer) and ADR-0054/0056 (Web mode additive writes)

## Context

Baseless has editable SVG drawing blocks (ADR-0037) stored as compressed
`baseless-drawing` fenced blocks. The AI assistant could write pages, tables
and databases but could not draw. The definition of done is: the assistant
creates a new page describing an advanced e-commerce architecture and can draw
that architecture as an inline drawing on the same page. Asking the model to
emit the compressed drawing JSON directly would be brittle and token-heavy.

## Decision

- **High-level `create_drawing` tool:** accepts `pageId` (defaults to the open
  page), optional `title`, `nodes` (`{id?, label, group?, shape?, color?, x?,
  y?, w?, h?}`), `connections` (`{from, to, label?, style?, route?, color?,
  bidirectional?}`), `fullWidth` (default true) and `grid`. It appends a
  fenced `baseless-drawing` block containing `serializeDrawingBlock(scene)` to
  the page body via `save_page`; the block is normal editable Baseless drawing
  content, not an image.
- **Pure layout builder:** `electron/ai-drawing.js::buildAiDrawing` uses the
  drawing model (`addShape`, `addText`, `addArrow`, `setDrawingFullWidth`,
  `setDrawingGrid`) to create a layered diagram. Nodes keep first-seen group
  order; groups become rows stacked top-to-bottom (wrapped at 6 nodes per row),
  rows are horizontally centred with generous spacing, and each node gets a
  typed shape (`rect` default, `ellipse`, `diamond`, `text`), wrapped label,
  group color (overridable with `color`) and a light tinted fill. Group names
  and an optional title are added as drawing text. Connections bind arrows to
  node ids with facing anchors chosen from relative positions, default
  orthogonal routing with optional straight/curved, solid/dashed/dotted line
  styles, labels and bidirectional heads; missing endpoints are skipped and
  reported. The scene is serialized through the existing LZString chunking.
- **Page workflow:** the assistant creates the page with `create_page` (title +
  architecture description/headings), then calls `create_drawing` with that
  page's id and the architecture layers/connections, then opens the page with
  `open_item`. Build mode can target any page; Web mode may add a drawing only
  to the currently open page (`aiWebDrawingAllowed`); Plan remains read-only.
- **Prompts/tools/guide:** `create_drawing` schema/description tells the model
  to use nodes/groups/connections and that the output is an editable drawing
  block; Build/Web prompts describe the page-plus-drawing workflow; the AI
  guide documents it.

## Consequences

- Positive: architecture/flow diagrams are produced as structured editable
  Baseless drawings with bound arrows, labels and theme-following colors; the
  model only needs a simple node/edge list; no new runtime dependency or core
  format change.
- Negative / costs: auto-layout is layered/grid-based rather than a general
  graph layout engine; very dense graphs or many cross-layer edges can overlap
  or require manual editing afterwards; drawings cannot currently embed
  images; node labels are inside compressed payloads and not full-text indexed
  by core search (as with ADR-0037).
- Invariants/tests: `test/ai-drawing.test.ts` pins layered layout, shapes,
  colors, bound arrows/labels/styles/routes, skipped connections, manual
  coordinates, serialization round-trip and SVG rendering; `test/ai-modes.test.ts`,
  `test/ai-tools.test.ts` and `test/ai-ui.test.ts` pin allowlists, prompt/tool
  wiring, Web mode current-page gating and guide/ADR coverage.

## Alternatives considered

- **Let the model emit compressed drawing block payloads:** rejected; the
  LZString payload and element ids/anchors are not practical for an LLM.
- **Render a diagram to a static SVG/image and insert an image block:**
  rejected; the user expects a real inline Baseless drawing that can be edited,
  panned/zoomed and exported later.
- **Add arbitrary raw drawing elements (freehand/link/etc.) to the tool:**
  rejected for now; groups/nodes/connections cover architecture and flow
  diagrams with a small reliable schema. A raw element escape hatch can be
  added later if needed.
- **Create a standalone drawing page instead of inlining:** rejected for the
  definition of done; the drawing belongs in the same page as the description,
  and existing drawings remain available via `/existing drawing`.
