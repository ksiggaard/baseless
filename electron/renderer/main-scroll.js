// Pure scroll-anchor math for preserving main-panel scroll across rerenders.
// A rerender rebuilds the page DOM; async blocks (charts, diagrams, images)
// can render shorter at first and grow later, which would clamp a plain
// scrollTop restore to a smaller maximum. Tracking a visible block anchor lets
// the renderer restore the same viewport offset once layout settles.

/** First block row visible in the main viewport, with its offset from the
 *  viewport's top edge. Rows are { uid, top, bottom } in client coordinates. */
export function pickScrollAnchor(rows, viewportTop, viewportBottom) {
  if (!Array.isArray(rows)) return null;
  for (const row of rows) {
    if (!row || row.uid == null) continue;
    if (row.bottom > viewportTop + 1 && row.top < viewportBottom - 1) {
      return { uid: String(row.uid), offset: row.top - viewportTop };
    }
  }
  return null;
}

/** Scroll position that keeps the anchor at anchorOffset, clamped to the
 *  current scrollable range. currentOffset is the anchor's current offset
 *  from the viewport top. */
export function scrollTopForAnchor({ scrollTop, currentOffset, anchorOffset, maxScroll }) {
  const base = Number.isFinite(scrollTop) ? scrollTop : 0;
  const cur = Number.isFinite(currentOffset) ? currentOffset : 0;
  const want = Number.isFinite(anchorOffset) ? anchorOffset : cur;
  const max = Math.max(0, Number.isFinite(maxScroll) ? maxScroll : 0);
  return Math.max(0, Math.min(max, base + (cur - want)));
}
