# Sidebar drag: child drop + ghost preview — Design

**Date:** 2026-12-18
**Scope:** Small change, frontend only (`electron/renderer/app.js`, `electron/renderer/styles.css`).

## Intent

Dragging a sidebar element onto the middle of another row should make it a
child of that row; dragging to the top/bottom edge of a row should place it
above/below that row as a sibling. While dragging, a ghost element shows the
element (at the destination depth) so the user sees exactly where it lands
before releasing.

## Goals

- Ghost row (translucent copy of dragged row, same icon + title, indented to
  destination depth) rendered at the drop position.
- Edge zones (top ~25% / bottom ~25% of a row) → above/below that row, as a
  sibling at the hovered row's parent level.
- Middle zone (~50%) → drop as a child of that row (only if the row is a page
  and not the dragged element or its descendant; otherwise fall back to sibling
  position).
- When hovering a row, the target row highlights for "as child" and the ghost
  is placed under the target row's expanded subtree. For "above/below" the ghost
  sits directly in the gap, at the target's sibling indentation. Ghost is the
  single source of truth: x position no longer changes depth.
- Released over nothing (outside tree) → cancel, no change.
- After drop at a parent, expand that parent; refresh + render as today.

## Non-goals

- No backend changes (`move_element { kind, id, parent_id, index }` already
  supports this).
- No change to favorites rows or the other drag systems (blocks, icon drop).

## Approaches considered

- **A. Ghost row in flow (chosen):** one translucent `.sidebar-ghost` row
  positioned absolutely in the tree container at the computed y/depth; the
  existing `.sidebar-drop-line` is replaced by it. Simple, visually honest.
- B. Neutral placeholder outline only: less clear what is moving.
- C. Keep x-based depth + add ghost: contradicts the decision that the ghost
  is authoritative and above/below never reindents.

## Parts decided

- Drop target computation becomes a pure function
  `computeSidebarDrop(pointer, rows, dragged, treeRect)` returning
  `{ mode: "child" | "before" | "after" | null, parentId, index, depth, y, left, width, targetId }`,
  so it can be unit-tested with plain rectangles (node:test, no DOM).
- Zone thresholds: top 25% → before, bottom 25% → after, middle → child.
- When mode is `child`: insert index is end of the target's visible subtree
  rows, depth = target depth + 1, parentId = target id.
- When mode is before/after: parent = target's `data-parent`, depth = target's
  `data-depth`, index = count of siblings above/below target (excluding dragged).
- Invalid child targets (row is a database, or is the dragged element or a
  descendant of it): treat as before/after using vertical midpoint.
- Dragged row in the sidebar keeps the `.sd-dragging` dim class.

## Left to the builder

- Exact ghost styling values (background/border/shadow) consistent with
  `.sidebar-row` look.
- Exact function file location: small pure helpers may live in a new
  `electron/renderer/sidebar-drag.js` (ESM, no DOM) imported by `app.js`, so
  tests can import it; or inline in `app.js` with `export` if the renderer is
  loaded as a module. Check how `app.js` is loaded before choosing; prefer a
  separate small module for testability.
