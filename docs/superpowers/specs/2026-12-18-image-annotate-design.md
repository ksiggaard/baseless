# Image annotation (Markup-style) — Design

**Date:** 2026-12-18
**Scope:** Renderer-only feature (new `annotate.js` pure-geometry module + `app.js` UI + CSS). No backend changes: Apply reuses `store_asset` with a PNG data URL base64.

## Intent

On top of an image block, let the user draw annotations — rectangle, ellipse, line, arrow, freehand, text box — as editable layers (like macOS Markup), then flatten them into the image on Apply.

## Goals

- Selected image toolbar gains **Annotate** (next to Crop). Opens the annotation editor over the image.
- Canvas shows the image's currently visible region (crop applied) scaled to fit the column (max width, e.g. min(natural, column width, 900px)).
- Floating toolbar: tools (Select, Rectangle, Ellipse, Line, Arrow, Pen, Text), color swatches (red default, white, black, yellow, blue, green), stroke width (3 choices), Undo (remove last layer), Clear, Cancel, Apply.
- Shapes are layers held in an in-memory array `{ id, kind, ...normalized coords 0..1 relative to the canvas box, color, stroke }`; text layers `{ kind:"text", x, y, text, color, size }`.
- Select tool: click a layer to select it (outline); Delete/Backspace removes it; drag moves it. Text layers are editable by double-click (overlay input).
- Apply: draw the image's visible region (respecting `crop`) plus layers onto an offscreen canvas at natural resolution of the visible region; export PNG → base64 → `store_asset` → update block markdown to new path, `crop: null`, keep `width`; store `previousPath` on the block object (in-memory, for "undo annotate" menu item) → `blocksCommit` + rerender. Old asset is removed by orphan cleanup eventually.
- Cancel/Escape closes editor without changing the block.
- Reopening Annotate after Apply starts with an empty layer list on the new flattened asset.

## Non-goals

- Persistent layers (annotations are flattened on Apply).
- Shape resize handles (select/move/delete only).
- Rotation, blur, magnifier, lens shapes.

## Approaches

- **Rasterize via offscreen canvas** (chosen): DOM SVG preview for crisp editing layers; on Apply, draw source + layers with Canvas 2D at natural size. Deterministic, no deps.
- Alternative: SVG-overlay persisted in markdown (layers stay editable) — rejected by user: "stored into the image on apply".
- Alternative: HTML canvas for both preview and output — editing crispness and text input awkward.

## Constraints

- No new npm deps; vanilla JS ESM; pure geometry helpers testable in node (`test/annotate.test.ts`).
- Data URLs from `canvas.toDataURL("image/png")` → strip prefix for `store_asset` (filename e.g. `annotated.png`); `store_asset` dedupes by bytes, so identical results reuse the file.
- PNG output loses JPEG compression — acceptable.
- Must keep existing crop render working: visible region = crop fractions of source; canvas size = floor(natW * cw), floor(natH * ch).

## Left to the builder

- Layer hit-testing/move math (bounding boxes for shapes, distance for line/arrow/pen points, text box bounds), arrowhead drawing, text rendering (`font: 600 {size}px system-ui`, size ~ max(14, canvasHeight*0.045)).
- Toolbar layout/visuals consistent with `.image-tools` pill style.
- Whether stroke width is px in canvas space scaled by display scale.
- Undo semantics: remove last added layer; Clear empties list.
