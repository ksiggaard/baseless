# ADR-0037: Own SVG drawing blocks with compact compressed markdown payload

- **Status:** accepted (custom multi-elbow connector waypoints added by ADR-0058)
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
  `line`, `freehand`, `link`. Shapes may own optional `text`, `fontSize`,
  `fontWeight` and `textAlign` (`left`/`center`/`right`): double-clicking a
  shape edits this textbox. It wraps to the shape's available width, stays at a
  fixed font size when the shape is resized, rotates with the shape, aligns
  left/center/right inside the shape, and grows the shape downwards (`y`/`w`
  unchanged) when more lines are needed. Shapes/text/links have `x,y,w,h`; arrows bind via
  `from`/`to` anchors (`{id,side}` or `{x,y}`) resolved at render time so they
  follow moved/resized shapes without rewriting endpoint coordinates;
  freehand stores point arrays; link cards store only target `kind`/`target`
  plus a fallback label (titles resolve live from the workspace). The scene
  may also persist an optional `crop: {x,y,w,h}` frame (rounded like other
  coordinates) that defines the inline viewport when the drawing is embedded
  in a page; focused editing and SVG export still use the whole scene. For
  inlining an **existing drawing** (`/existing drawing` chooser), a drawing
  block may instead store a compact `ref: {pageId, blockIndex}` reference to a
  source drawing block; the renderer resolves the source page live, shows its
  cropped preview (read-only), and Edit/double-click opens the source block in
  drawing mode. Drawing scenes also persist optional `colorMode` (`light` or
  `dark`; omitted = follow app theme) and `grid`/`snap` booleans: the renderer
  draws a subtle 20-unit blueprint-style fine grid aligned to world coordinates
  (with small intersection marks), and snap rounds creation/move/resize/text and
  connector points to that grid. Style
  properties are stored compactly and only when non-default: `stroke`/`fill`
  color ids (or legacy hex values) resolved against the active Baseless
  highlight palette; the canvas background and default ink follow the active
  app theme, fills are a much lighter tint of the stroke color for text
  contrast, `strokeWidth` (three presets: 1.5/2.5/4), `strokeStyle`
  (`solid`/`dashed`/`dotted`), `sloppiness` (`0` clean/`1` sketchy/`2` loose),
  `rounded` for rectangles, `route` (`straight`/`curved`/`orthogonal`) and
  `headStart`/`headEnd` for arrows, `text`/`fontSize`/`fontWeight` edge labels
  for arrows/lines, and `opacity` (0–1) on every element. Shape fills default
  to transparent (`transparent` is an explicit fill choice).
- **Renderer:** pure SVG renderer (`electron/renderer/drawing-svg.js`) with a
  hand-drawn sketch style (subtle wobbly subdivided double strokes for shapes, arrows
  and connector lines (Excalidraw-like mid-ground roughness), hand-drawn
  double-stroke arrowheads configurable as none/end/both, dashed/dotted line
  styles, three sloppiness levels, rounded rectangle corners (real curved arc
  strokes sampled along quarter circles to match the rounded fill), direct/arched/
  elbow connector geometry with midpoint edge labels, per-element opacity, and
  smooth freehand paths), rotated element groups, palette-resolved colors with
  lighter fill tints rendered at 55% opacity (`fill-opacity="0.55"`) so grid and
  background lines show through, connector labels on a canvas-colored mask
  that hides the line behind the text (and a visible inline editor overlay),
  link cards, and drawing text uses the locally embedded **Architects Daughter**
  font (SIL OFL 1.1, `electron/assets/fonts/`, credited in Credits; export mode
  inlines the @font-face data URI so shared SVGs keep the look). Selected
  arrows/lines expose draggable **endpoint handles**
  (`data-endpoint`) that detach to free points or rebind to shapes via
  `setConnectorEndpoint`. The editor lives in the renderer
  (`renderDrawingBlock`) with a tools-only top icon toolbar + keyboard
  shortcuts (V/H/R/O/D/A/T/P/L) shown as small **shortcut letter badges** on
  each icon, a visible **crosshair/text cursor** for the active keyboard-selected
  tool, a **Crop tool** (`C`) that drags a frame for the inline viewport (with
  a dimmed guide in the full view and a Clear crop action), a **Hand tool**
  (`H`, grab cursor) that drags to pan smoothly via direct
  SVG viewBox updates (no per-frame re-render jitter), a temporary hand by
  holding **Space** while dragging (returns to the current tool on release),
  **two-finger trackpad scrolling** to pan (pinch/ctrl-wheel zooms around the
  pointer), multi-selection with a
  **marquee selection square** and `Shift`-click toggling of selected elements
  (group move/delete), a right-click **Arrange** context menu
  (**Bring to Front**, **Bring Forward**, **Send Backward**, **Send to Back**)
  that reorders shapes, lines, arrows, text and other elements on the z-axis
  (scene-array paint order; multi-selection preserves relative order), and a
  left-side contextual **properties panel**
  for the selected element (palette stroke/fill swatches, transparent fill,
  three line widths, solid/dashed/dotted line style, three sloppiness levels,
  hard/rounded corners, arrowhead modes, routing modes, edge label, S/M/L text
  size + bold, shape text alignment, 0–100% opacity range slider, delete).
  The Pen tool uses a Tabler **ballpen** icon, and freehand strokes are not
  auto-selected while the Pen tool remains active so no bounding box appears
  during drawing — select them with the Select tool.
  Embedded drawings outside drawing mode are read-only previews (no
  pan/zoom/edit; links still navigate and double-click opens drawing mode).
  Drawing mode shows bottom-left **zoom controls**: the current percentage
  button opens a menu with Zoom in, Zoom out, **Zoom to fit**, **Zoom to
  selection**, and Reset zoom to 100%. Canvas-level export/open actions float
  at the top-right. Double-clicking an arrow/line edits its edge label inline. Also drag creation, move, eight resize handles and a rotate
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
  standalone drawing creation, toolbar/tool wiring, link picker and CSS;
  `test/drawing-style.test.ts` pins palette-linked colors, styles, routes,
  edge labels, three widths/sloppiness levels, opacity, shape text alignment,
  the tools-only top bar and left properties panel; `test/drawing-arrange.test.ts`
  pins z-order arrangement model operations, right-click Arrange menu wiring and
  SVG paint order.
