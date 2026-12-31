// Pure drop-target math for sidebar tree drag & drop.
// No DOM access — rows are plain objects with client-coordinate rects:
//   { id, kind: "page"|"database", depth, parent, top, height }
// See docs/superpowers/specs/2026-12-18-sidebar-drag-ghost-design.md

export const ZONE = 0.25; // top/bottom edge fraction that means above/below
const INDENT = 16; // px per tree depth level

function isDescendant(rows, candidateId, ancestorId) {
  let cur = rows.find((r) => r.id === candidateId);
  let guard = 0;
  while (cur && guard++ < 1000) {
    if (cur.id === ancestorId) return true;
    const p = cur.parent;
    if (!p) return false;
    cur = rows.find((r) => r.id === p);
  }
  return false;
}

function subtreeEnd(rows, targetIdx) {
  const base = rows[targetIdx].depth;
  let last = targetIdx;
  for (let i = targetIdx + 1; i < rows.length; i++) {
    if (rows[i].depth > base) last = i;
    else break;
  }
  return last;
}

/**
 * Drop decoration for dropping an element onto a page row: the middle band of
 * a page row (not the top/bottom reorder edges) appends a page link to that
 * page's document content instead of changing the sidebar tree.
 * Returns null when the normal tree drop should handle it.
 * @returns {{kind:"append-page-link", mode:"append", targetId:string,
 *   parentId:string, index:number, depth:number, x:number, y:number,
 *   left:number, width:number} | null}
 */
export function sidebarDropDecoration({ y, rect, kind, id, draggedId, depth = 0 }) {
  if (!rect || kind !== "page" || !id || id === draggedId) return null;
  const h = Number(rect.height) || 0;
  if (h <= 0) return null;
  const rel = (y - rect.top) / h;
  if (rel < ZONE || rel > 1 - ZONE) return null;
  const left = rect.left + (depth + 1) * INDENT;
  return {
    kind: "append-page-link", mode: "append",
    targetId: id, parentId: id, index: 0, depth: depth + 1,
    x: rect.left, y: rect.bottom, left, width: Math.max(40, rect.right - left - 4),
  };
}

/**
 * @returns {{mode:"child"|"before"|"after", parentId:string|null, index:number,
 *   depth:number, y:number, left:number, width:number, targetId:string|null} | null}
 */
export function computeSidebarDrop({ x, y, rows, dragged, treeRect }) {
  if (!rows || rows.length === 0) return null;
  const firstTop = rows[0].top;
  const last = rows[rows.length - 1];
  const lastBottom = last.top + last.height;
  if (y < firstTop || y > lastBottom) return null;
  if (x < treeRect.left || x > treeRect.right) return null;

  // Which row is the pointer over? (last row whose top is <= y)
  let idx = 0;
  for (let i = 0; i < rows.length; i++) {
    if (y >= rows[i].top) idx = i;
    else break;
  }
  // Pointer in the gap below `idx` belongs to the next row's top zone.
  const cur = rows[idx];
  if (idx + 1 < rows.length && y > cur.top + cur.height) idx++;
  const target = rows[idx];
  const rel = (y - target.top) / target.height;
  const isTargetInvalidChild =
    target.kind !== "page" ||
    target.id === dragged.id ||
    isDescendant(rows, target.id, dragged.id);

  const geo = (depth, ghostY) => {
    const left = treeRect.left + depth * INDENT;
    const width = Math.max(40, treeRect.right - left - 4);
    return { left, width, y: ghostY };
  };

  if (!isTargetInvalidChild && rel >= ZONE && rel <= 1 - ZONE) {
    // Child drop: end of the target's visible subtree.
    const endIdx = subtreeEnd(rows, idx);
    const endRow = rows[endIdx];
    const depth = target.depth + 1;
    const children = rows.filter((r, i) => i > idx && i <= endIdx && r.depth === depth && (r.parent || "") === target.id);
    return {
      mode: "child",
      parentId: target.id,
      index: children.length,
      depth,
      targetId: target.id,
      ...geo(depth, endRow.top + endRow.height),
    };
  }

  // Before/after as a sibling of the hovered row.
  const before = isTargetInvalidChild ? rel < 0.5 : rel < ZONE;
  const parentId = target.parent || null;
  const depth = target.depth;
  const index = computeSiblingIndex(rows, dragged.id, parentId, depth, target.id, before);
  return {
    mode: before ? "before" : "after",
    parentId,
    index,
    depth,
    targetId: target.id,
    ...geo(depth, before ? target.top : target.top + target.height),
  };
}

// Count siblings (excluding the dragged row itself) that come before the drop
// position in the row's parent list, regardless of whether the dragged row is
// currently among them.
function computeSiblingIndex(rows, draggedId, parentId, depth, targetId, before) {
  const isSib = (r) => r.depth === depth && (r.parent || "") === (parentId || "") && r.id !== draggedId;
  let index = 0;
  for (const r of rows) {
    if (r.id === targetId) {
      if (!before && isSib(r)) index++;
      break;
    }
    if (isSib(r)) index++;
  }
  return index;
}
