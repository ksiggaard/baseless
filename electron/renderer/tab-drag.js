// Pure helpers for tab drag-and-drop reordering (no DOM access).
// Tabs are `{ kind, id, title }` objects; `activeIndex` tracks the active tab.

/**
 * Move the tab at `from` to `to` (final index in the resulting list).
 * Returns `{ tabs, activeIndex }` where `activeIndex` still points at the
 * same active tab as before the move.
 */
export function moveTab(tabs, from, to, activeIndex) {
  const list = Array.isArray(tabs) ? tabs.slice() : [];
  if (from < 0 || from >= list.length || to < 0 || to >= list.length || from === to) {
    return { tabs: list, activeIndex };
  }
  const moved = list.splice(from, 1)[0];
  list.splice(to, 0, moved);
  // Which tab was active? Find the same object/id in the new list.
  const activeId = tabs[activeIndex];
  let next = list.indexOf(activeId);
  if (next < 0) next = activeIndex;
  return { tabs: list, activeIndex: next };
}

/**
 * Insertion index for a dragged tab at pointer x. `rects` are the tab
 * bounding boxes in display order (including the dragged tab). Dropping over
 * the left half of a tab inserts before it, the right half after it; the
 * dragged tab's own slot is excluded from the resulting index.
 */
export function tabDropIndex(rects, x, from) {
  const n = Array.isArray(rects) ? rects.length : 0;
  if (n === 0) return 0;
  // Slot = number of tab midpoints left of the pointer (0..n).
  let slot = 0;
  for (const r of rects) {
    const mid = (r.left + r.right) / 2;
    if (x > mid) slot++;
  }
  // The dragged tab occupies `from`; remove it before interpreting `slot`.
  // If the slot is after the dragged tab, shift left by one so `to` is the
  // final index in the list without the dragged tab.
  if (slot > from) slot--;
  return Math.max(0, Math.min(n - 1, slot));
}
