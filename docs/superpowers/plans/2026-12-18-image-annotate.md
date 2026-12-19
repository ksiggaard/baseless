# Image Annotation (Markup-style) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Annotate an image block with rectangle, ellipse, line, arrow, freehand and text layers in a Markup-like overlay; Apply flattens the layers into a new content-addressed PNG asset and rewrites the block.

**Architecture:** New pure ESM module `electron/renderer/annotate.js` holds layer shape geometry, hit-testing and canvas-drawing helpers (testable in node with stub ctx). `app.js` adds an "Annotate" toolbar button on selected images that mounts a modal editor overlay (image preview + SVG layer preview + floating tool bar) and, on Apply, rasterizes with Canvas 2D at natural visible-region resolution and calls the existing `store_asset` + `formatImageLine`.

**Tech Stack:** Vanilla ESM renderer, SVG preview, Canvas 2D, Electron IPC (existing `store_asset`), node:test + tsx.

**Spec:** `docs/superpowers/specs/2026-12-18-image-annotate-design.md`

## Global Constraints

- No new npm deps; no backend changes (reuse `store_asset { filename, data_base64 }`).
- Layer coords are normalized 0..1 relative to the visible canvas box `{ x, y, w, h }`; color hex string; stroke width number.
- Apply: offscreen canvas at visible-region natural size `floor(natW * cw) × floor(natH * ch)` where `cw=1-l-r, ch=1-t-b` from existing crop; draw source region then layers; `toDataURL("image/png")` → strip `data:image/png;base64,` → `store_asset` with `annotated.png`; rewrite block `formatImageLine({alt, path:newPath, width: info.width, crop: null})`; save block `__prevAnnotatePath = info.path` in memory for an "Undo annotate" block-menu item; `blocksCommit()` + `rerenderMain()`.
- Cancel/Escape closes without modifying the block.
- Reopening Annotate starts with an empty layer list.

## Review Focus

- Annotating a cropped image → flattened result is exactly the visible cropped region with layers on top (not the full source).
- Text layer with empty text or only whitespace → not committed as a layer.
- Drawing a shape starting outside the canvas edge (pointer dragged in/out) → coordinates clamped to 0..1, nothing negative.
- Moving a layer with Select tool then applying → layer appears at moved position on the flattened image.
- Undo annotate restores previous asset path and re-renders; after reload the in-memory previous path is gone (menu item hidden).

---

### Task 1: `annotate.js` pure geometry + drawing helpers

**Files:**
- Create: `electron/renderer/annotate.js`
- Create: `electron/renderer/annotate.d.ts`
- Test: `test/annotate.test.ts`

**Interfaces:**
- `LAYER_KINDS = ["rect","ellipse","line","arrow","pen","text"]`
- `plainLayer(layer)`? not needed.
- `clamp01(n) -> number`
- `layerBounds(layer) -> { x0, y0, x1, y1 }` normalized bbox (for rect/ellipse/line/arrow: min/max of start/end or points; pen: bbox of points; text: `{x, y, x1: x + estWidth, y1: y + estHeight}` where `estWidth = max(charCount, 1) * 0.55 * size` in normalized-relative units? Keep simpler: text layer has `w`, `h` normalized estimated at creation from canvas size; bounds = `{x, y, x1: x + w, y1: y + h}`).
- `hitTestLayer(layer, px, py, tolerance = 0.02) -> boolean` — for rect/ellipse/pen: bounds expanded by tolerance contains point; text: bounds contains point; line/arrow: distance to segment <= tolerance.
- `pointInCanvas(p)` clamp helper `clampPoint(cx, cy, rect) -> {x, y}` normalized.
- `drawLayers(ctx, layers, w, h)` — Canvas 2D: maps normalized to px, applies stroke color/width (`lineWidth = stroke * max(w,h)/400`? No: store stroke in px relative to canvas width: `lineWidth = layer.stroke * w / 100` where stroke is 1..3 in 0.01-of-width units — builder picks; must match SVG preview in app.js), lineCap round, lineJoin round; arrow draws shaft + two head lines at 30° of length min(24, …); pen strokes through points with quadratic smooth or lineTo; text uses `font = 600 ${size*h}px system-ui` with `textBaseline = "top"` where size normalized (e.g. 0.06); rect/ellipse stroke only.
- `toSvgPath(layer, w, h)`? Optional; app.js can build SVG elements directly.

- [ ] **Step 1:** Write tests in `test/annotate.test.ts`: clamp01; layerBounds for each kind; hitTestLayer inside/outside for rect, line (tolerance), text; drawLayers calls stub ctx methods with expected mapped pixel coords for a rect at `{x:0.1,y:0.2,w:0.3,h:0.1}` on 200x100 → strokeRect(20,20,60,10)-equivalent path coordinates; text drawn with fillText at mapped x,y.
- [ ] **Step 2:** `npm run test:ts` → FAIL (module missing).
- [ ] **Step 3:** Implement `annotate.js`.
- [ ] **Step 4:** `npm run test:ts` + `npm run typecheck` → PASS.
- [ ] **Step 5:** Commit.

### Task 2: Annotation editor UI in the renderer

**Files:**
- Modify: `electron/renderer/app.js` (Annotate button in `.image-tools`; `openImageAnnotator(block, uid)`; modal overlay with SVG layer preview, pointer drawing, select/move/delete, text input, toolbar with tools/colors/strokes/undo/clear/cancel/apply; Apply rasterization via canvas + `store_asset`; "Undo annotate" block menu item when `block.__prevAnnotatePath`)
- Modify: `electron/renderer/styles.css` (`.annotate-overlay`, `.annotate-bar`, `.annotate-tool`, `.annotate-swatch`, `.annotate-canvas`, `.annotate-svg`, `.annotate-text-input`)
- Test: `test/annotate.test.ts` extended if pure helpers added (e.g. `arrowHeadPoints(x0,y0,x1,y1,size)`).

**Interfaces:**
- Consumes: Task 1 helpers, `parseImageLine`, `formatImageLine`, `store_asset`, `blocksCommit`, `rerenderMain`, `showToast`.
- Produces: editor state `{ block, uid, info, layers, tool, color, stroke, selectedId, canvasBox }`; modal appended to `document.body`; `data-layers` preview via SVG built from same geometry mapping used by `drawLayers`.

- [ ] **Step 1:** Implement overlay + toolbar + SVG preview + pointer handlers for rect/ellipse/line/arrow/pen/text.
- [ ] **Step 2:** Implement select/move/delete + double-click text edit + Undo/Clear.
- [ ] **Step 3:** Implement Apply rasterization (handle crop source rect from original image via `drawImage(img, sx, sy, sw, sh, 0, 0, cwPx, chPx)` then `drawLayers`), store asset, rewrite block text, set `__prevAnnotatePath`, commit/rerender; Cancel/Escape teardown.
- [ ] **Step 4:** Block menu "Undo annotate" item when `__prevAnnotatePath` (restores path, clears the marker).
- [ ] **Step 5:** `npm run test:ts`, `npm run typecheck`, `node --check electron/renderer/app.js`; relaunch app (`npm start` launcher) and verify manually.
- [ ] **Step 6:** Commit.
