// Keep fixed-position menus and popovers inside the viewport.
//
// Menus are placed at a pointer or anchor with a preferred direction; they
// flip to the other side when they don't fit, are clamped so they never leave
// the viewport on any edge, and the CSS `max-height` + `overflow` keeps a menu
// taller than the window usable by scrolling.

export const MENU_MARGIN = 8;

/** Clamp `start` so a span of `size` starting at `start` stays inside
 *  [margin, limit - margin]. A span larger than the space pins to `margin`. */
export function clampAxis(start, size, limit, margin = MENU_MARGIN) {
  const s = Number(start) || 0;
  const z = Math.max(0, Number(size) || 0);
  const lim = Number(limit) || 0;
  const m = Number(margin) || 0;
  if (z >= lim - m * 2) return m;
  return Math.min(Math.max(m, s), lim - m - z);
}

/**
 * Place a menu of `size` at preferred `(x, y)` inside a viewport.
 *
 * - Horizontally: if it overflows the right edge it flips to `x - width - gap`
 *   (e.g. a submenu opening to the right of its parent), otherwise clamps.
 * - Vertically: if it overflows the bottom it opens upward from the anchor
 *   (`anchorBottom - height`), otherwise clamps. `anchorBottom` defaults to
 *   `y` (the pointer/anchor edge the menu opened from).
 *
 * @param {number} x
 * @param {number} y
 * @param {number} width
 * @param {number} height
 * @param {{ vw?: number, vh?: number, margin?: number, gap?: number, anchorBottom?: number }} [opts]
 * @returns {{ left: number, top: number, placement: "below" | "above" }}
 */
export function placeMenu(x, y, width, height, { vw, vh, margin = MENU_MARGIN, gap = 4, anchorBottom } = {}) {
  const m = margin;
  const w = Math.max(0, Number(width) || 0);
  const h = Math.max(0, Number(height) || 0);
  const bottom = anchorBottom ?? y;
  const W = Number(vw) || 0;
  const H = Number(vh) || 0;

  let left = Number(x) || 0;
  if (W && left + w > W - m) {
    const flipped = left - w - gap;
    left = flipped >= m ? flipped : W - m - w;
  }
  if (W) left = clampAxis(left, w, W, m);

  let top = Number(y) || 0;
  let placement = "below";
  if (H && top + h > H - m) {
    const above = bottom - h;
    if (above >= m) {
      top = above;
      placement = "above";
    } else {
      // Fits on neither side: pin to the edge with more room.
      const roomUp = bottom - m;
      const roomDown = H - m - top;
      if (roomUp >= roomDown) top = above;
      else top = Math.max(m, top - h);
    }
  }
  if (H) top = clampAxis(top, h, H, m);
  return { left: Math.round(left), top: Math.round(top), placement };
}

/** CSS cap so menus scroll instead of running past the window edge. */
export const MENU_MAX_HEIGHT = "calc(100vh - 16px)";

/** Apply `maxHeight` + `overflow-y: auto` once so a menu taller than the
 *  window stays scrollable. */
export function makeScrollable(elv) {
  if (!elv || !elv.style) return;
  elv.style.maxHeight = MENU_MAX_HEIGHT;
  elv.style.overflowY = "auto";
}

/**
 * Fit an already-appended fixed element into the viewport. Uses its measured
 * rect (so right-aligned or inline-positioned styles still work): flips up
 * when it would overflow the bottom edge, flips left when it would overflow
 * the right, clamps both axes to the margin, and makes it scroll if taller
 * than the window.
 *
 * @param {HTMLElement} elv
 * @param {{ vw?: number, vh?: number, margin?: number, gap?: number, anchorTop?: number, anchorRight?: number, rightAligned?: boolean }} [opts]
 *   Pass `anchorTop` (the anchor's top edge) so an overflowing menu flips
 *   above the anchor; pass `rightAligned` when the menu was placed by its
 *   right edge so a right-edge flip keeps it left of the anchor.
 */
export function fitMenuInViewport(elv, { vw, vh, margin = MENU_MARGIN, gap = 4, anchorTop, anchorRight, rightAligned = false } = {}) {
  if (!elv || !elv.getBoundingClientRect) return;
  const W = vw ?? (typeof window !== "undefined" ? window.innerWidth : 0);
  const H = vh ?? (typeof window !== "undefined" ? window.innerHeight : 0);
  makeScrollable(elv);
  const r = elv.getBoundingClientRect();
  const w = r.width || elv.offsetWidth || 0;
  const h = r.height || elv.offsetHeight || 0;
  if (!w && !h) return;
  const m = margin;
  let left = r.left;
  if (W) {
    if (left + w > W - m) {
      // Submenus / right-opening popovers flip to the left of their parent
      // (anchorRight) when there is room; otherwise clamp to the right edge.
      const leftOfAnchor = rightAligned && Number.isFinite(Number(anchorRight)) ? Number(anchorRight) - w - gap : NaN;
      left = Number.isFinite(leftOfAnchor) ? leftOfAnchor : W - m - w;
    }
    if (left < m) left = m;
    if (left + w > W - m) left = W - m - w;
  }
  let top = r.top;
  if (H && top + h > H - m) {
    // Opened below an anchor (anchorTop given): flip above it; if it still
    // doesn't fit, pin to the top edge so the first items show and scroll.
    const above = Number.isFinite(Number(anchorTop)) ? Number(anchorTop) - h - gap : top - h - gap;
    top = above >= m ? above : m;
  }
  if (H) {
    if (top < m) top = m;
    if (top + h > H - m) top = H - m - h;
  }
  if (W) left = clampAxis(left, w, W, m);
  if (H) top = clampAxis(top, h, H, m);
  elv.style.left = `${Math.round(left)}px`;
  elv.style.top = `${Math.round(top)}px`;
}
