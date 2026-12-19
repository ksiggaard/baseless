# Sidebar Drag Ghost Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dropping a sidebar element onto the middle of a row makes it a child; dropping on the top/bottom edge places it above/below as a sibling; a ghost row previews the landing spot at the destination depth.

**Architecture:** Extract drop-target math into a pure ESM module `electron/renderer/sidebar-drag.js` (no DOM, unit-testable with fake rects). `app.js` keeps its mousedown handler but calls the pure function and renders a translucent ghost row (`.sidebar-ghost`) instead of the plain drop line.

**Tech Stack:** Vanilla JS ESM in Electron renderer, node:test + tsx for tests (`npm run test:ts`), plain CSS.

**Spec:** `docs/superpowers/specs/2026-12-18-sidebar-drag-ghost-design.md`

## Global Constraints

- No backend changes; keep calling `api.request("move_element", { kind: element.kind, id: element.id, parent_id, index })`.
- Favorites rows (`data-tree` absent) are not drag targets; only `.sidebar-row[data-tree="1"]` participates.
- Existing row attributes `data-id`, `data-kind`, `data-depth`, `data-parent` remain the source of row info.
- Invalid child targets: row kind is not `"page"`, or target is the dragged element or a descendant of it → treat as before/after by vertical midpoint.

## Review Focus

- Pointer leaves the sidebar/tree while dragging → drop cancels, nothing moves, ghost removed.
- Dropping onto a row that is currently collapsed → child lands under it and the row is expanded.
- Dragging a parent onto its own descendant → not allowed as child; falls back to sibling position, never a cycle.
- Ghost position when hovering the last row's bottom half → appears below the last row at root/sibling depth, not clipped off.
- Same-position drop (dropping back where the item already is) → no-op or harmless move.

---

### Task 1: Pure drop-target math module

**Files:**
- Create: `electron/renderer/sidebar-drag.js`
- Test: `test/sidebar-drag.test.ts`

**Interfaces:**
- Produces: `ZONE = 0.25`, `computeSidebarDrop({ x, y, rows, dragged, treeRect }) -> { mode: "child"|"before"|"after"|null, parentId: string|null, index: number, depth: number, y: number, left: number, width: number, targetId: string|null } | null`
  - `rows`: ordered array of `{ id, kind, depth, parent, top, height }` for all visible tree rows (rects in client coords).
  - `dragged`: `{ id }`.
  - `treeRect`: `{ left, right }` of the tree container `.items` (or rows[0] parent) to compute ghost `width`.
  - `left = treeRect.left + depth * 16 + 8` (matching existing 16px indent step; keep whatever constant existing code used — currently 16 and zeroX = icon wrap left).
  - Returns `null` when pointer y is outside the vertical span of rows (cancel).

- [ ] **Step 1: Write failing tests** in `test/sidebar-drag.test.ts` covering: top 25% → before target's parent, depth = target.depth, index excludes dragged; bottom 25% → after; middle of page row → child, depth+1, parentId=target.id, index=count of target's subtree rows ending slot; middle of database row → before/after by midpoint; descendant target → before/after fallback; outside span → null; ghost y/left/width sane.
- [ ] **Step 2: Run** `npm run test:ts` — expect fail (module missing).
- [ ] **Step 3: Implement** `electron/renderer/sidebar-drag.js` exporting `computeSidebarDrop`, `ZONE`.
- [ ] **Step 4: Run** `npm run test:ts` — expect pass.
- [ ] **Step 5: Commit.**

### Task 2: Wire ghost + child drop into `app.js` / `styles.css`

**Files:**
- Modify: `electron/renderer/app.js:716-830` (startSidebarDrag), imports at top
- Modify: `electron/renderer/styles.css:364-369`

**Interfaces:**
- Consumes: `computeSidebarDrop` from Task 1.
- Produces: DOM `.sidebar-ghost` row (fixed-position translucent copy of dragged row: icon + title, `--tree-depth` or inline left) and `.sidebar-row.sd-child-target` highlight class.

- [ ] **Step 1:** In `startSidebarDrag`, replace `computeDrop` internals with collecting rows from `.sidebar-row[data-tree="1"]` rects and calling `computeSidebarDrop`. Keep the 5px drag threshold, `.sd-dragging`, and `sidebarDragJustHappened` guard.
- [ ] **Step 2:** On each move: remove previous ghost; if `mode === "child"`, add `sd-child-target` to `[data-id=targetId][data-tree="1"]` page row and draw ghost below that row's visible subtree (rows list already visible only — collapsed children are not in `rows`, so place at target bottom + 2). If before/after, draw ghost at the gap at sibling depth. Ghost content: dragged row's label text + default icon (clone the row's icon wrap markup or call `defaultTypeIcon`).
- [ ] **Step 3:** Style `.sidebar-ghost` (fixed, pointer-events none, translucent background `rgba(35,42,61,0.75)`, dashed accent border, same height as row, z-index 97, opacity ~0.85) and `.sidebar-row.sd-child-target { background: #2a3350; outline: 1px solid var(--accent); }`. Remove `.sidebar-drop-line` CSS if unused.
- [ ] **Step 4:** On mouseup: if `drop` null → cancel. Else call `move_element` with `parentId, index`, expand `parentId` if set (`state.expanded.add(parentId)` — happens for child drops and when dropping after a nested row), refresh + render.
- [ ] **Step 5:** Cleanup removes ghost + child-target class on mouseup/leave.
- [ ] **Step 6:** Run `npm run test:ts` and `npm run typecheck`; launch app manually per `scripts/launch.mjs` if display available to spot-check drag.
- [ ] **Step 7: Commit.**
