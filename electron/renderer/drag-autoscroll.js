// Horizontal auto-scroll ramp for HTML5 drags (board cards dragged to an edge).

export const BOARD_DRAG_SCROLL_EDGE = 64;
export const BOARD_DRAG_SCROLL_MAX_SPEED = 20;

/** Pixels to scroll per animation frame for a pointer x over a scroll rect.
 *  Negative scrolls left, positive scrolls right, 0 means no edge active. */
export function horizontalDragScrollVelocity(clientX, rect, edge = BOARD_DRAG_SCROLL_EDGE, maxSpeed = BOARD_DRAG_SCROLL_MAX_SPEED) {
  const x = Number(clientX);
  if (!rect || !Number.isFinite(x)) return 0;
  const e = Math.max(1, Number(edge) || BOARD_DRAG_SCROLL_EDGE);
  const speed = Math.max(0, Number(maxSpeed) || BOARD_DRAG_SCROLL_MAX_SPEED);
  const leftDist = x - rect.left;
  const rightDist = rect.right - x;
  const ramp = (dist) => (dist < e ? Math.min(1, Math.max(0, 1 - Math.max(0, dist) / e)) : 0);
  const left = ramp(leftDist);
  const right = ramp(rightDist);
  if (left <= 0 && right <= 0) return 0;
  if (left >= right) return -Math.round(left * speed);
  return Math.round(right * speed);
}
