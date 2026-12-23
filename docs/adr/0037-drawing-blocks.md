# ADR-0037: Own SVG drawing blocks with compact compressed markdown payload

- **Status:** accepted
- **Date:** 2026-12-23
- **Deciders:** Kasper (project owner)

## Context

Baseless should include a lightweight inspired drawing tool: shapes, text,
bound arrows, freehand strokes and link cards to pages/databases, with an
infinite-canvas feel and SVG export for sharing without Baseless installed.
Excalidraw's editor library and the Obsidian Excalidraw plugin are not used;
we build our own tool and on-disk format.

Drawings need to fit Baseless's markdown-first model and stay compact in Git
and search, while being usable both as a standalone document and as an
inline block (`/inline-drawing`).

## Decision

- **Block type:** new `drawing` block serialized as a fenced
  ```` ```baseless-drawing ```` block in page markdown (`core/src/blocks.rs`).
  Standalone drawings are normal pages whose body contains a drawing block;
  inline drawings are the same block inside any page.
- **Compact payload:** our own versioned scene JSON
  `{v:1,type:"drawing",elements:[...]}` serialized with LZString
  `compressToBase64` and chunked into 256-character lines separated by blank
  lines, matching the compact/diff-friendly pattern of the Obsidian Excalidraw
  plugin without copying its AGPL code. Raw JSON is accepted as a fallback
  when parsing. Coordinates are rounded to one decimal for compactness and
  deterministic output.
- **Own element schema:** `rect`, `ellipse`, `diamond`, `text`, `arrow`,
  `line`, `freehand`, `link`. Shapes may own optional `text`, `fontSize` and
  `fontWeight`: double-clicking a shape edits this textbox. It wraps to the
  shape's available width, stays at a fixed font size when the shape is
  resized, rotates with the shape, and grows the shape downwards (`y`/`w`
  unchanged) when more lines are needed. Shapes/text/links have `x,y,w,h`; arrows bind via
  `from`/`to` anchors (`{id,side}` or `{x,y}`) resolved at render time so they
  follow moved/resized shapes without rewriting endpoint coordinates;
  freehand stores point arrays; link cards store only target `kind`/`target`
  plus a fallback label (titles resolve live from the workspace).
- **Renderer:** pure SVG renderer (`electron/renderer/drawing-svg.js`) with a
  hand-drawn sketch style (subtle wobbly subdivided double strokes for shapes, arrows
  and connector lines (Excalidraw-like mid-ground roughness), hand-drawn
  double-stroke arrowheads, smooth freehand paths), rotated element groups,
  link cards, and drawing text uses the locally embedded **Architects Daughter**
  font (SIL OFL 1.1, `electron/assets/fonts/`, credited in Credits; export mode
  inlines the @font-face data URI so shared SVGs keep the look). Selected
  arrows/lines expose draggable **endpoint handles**
  (`data-endpoint`) that detach to free points or rebind to shapes via
  `setConnectorEndpoint`. The editor lives in the renderer
  (`renderDrawingBlock`) with compact icon toolbar + keyboard shortcuts
  (V/R/O/D/A/T/P/L), drag creation, move, eight resize handles and a rotate
  handle (element `rotation` in degrees; resizing is done in the rotated
  local frame so the opposite corner stays fixed; `Shift` snaps rotation to
  15°), wheel zoom, Alt/middle-drag pan, text editing overlay, link picker and
  SVG export (`exportMode` adds the paper background and strips editor-only
  selection handles/attributes and rotates world bounds). Drawing blocks also
  have an **Open** action that switches the current page to full editing mode
  (`state.drawingFocus`): it takes over the entire app frame — the sidebar,
  tab strip and page topbar are hidden and the canvas fills the whole window —
  with a compact **Back to page** button (not a browser fullscreen overlay).
- **Persistence:** every mutation re-serializes the scene into the block and
  uses the existing debounced `blocksCommit()` page save; runtime view/tool/
  selection state is not persisted. Read-only workspaces/pages render a
  non-editable drawing; link cards still open targets.
- **No logical semantics:** page/database link cards are navigational; they
  do not create relations, backlinks or rollups. Embedded database views are
  deliberately deferred to a future element type.

## Consequences

- Positive: complete control of UX, no React/runtime dependency, compact
  markdown storage, Git-friendly chunks, plain SVG export, bound arrows that
  follow shapes, and drawing blocks usable standalone or inline.
- Negative / costs: own editor lacks Excalidraw's feature depth (images,
  libraries, frames, rich arrow routing); hand-drawn shapes are simpler; labels
  inside compressed payloads are not indexed by core search yet; SVG export is
  static (link cards show live-resolved titles at export time but do not
  navigate elsewhere).
- Invariants/tests: `core/tests/drawing_blocks.rs` pins fenced parsing and
  round-trip; `test/drawing-model.test.ts` pins LZString compatibility,
  serialization/chunking, bound-arrow movement, resize/hit-testing and delete
  cascade; `test/drawing-svg.test.ts` pins SVG output, selection handles vs
  export mode and export bounds; `test/drawing-ui.test.ts` pins slash command,
  standalone drawing creation, toolbar/tool wiring, link picker and CSS.
