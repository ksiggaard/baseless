// Pure placement model for the slide settings popover. Keeps the popover
// fully inside the viewport and, whenever possible, out of the slide preview
// pane so authors can watch the live preview while adjusting settings.

function toRect(value) {
  if (!value || typeof value !== "object") return null;
  const left = Number(value.left);
  const top = Number(value.top);
  const width = value.width != null ? Number(value.width) : Number(value.right) - left;
  const height = value.height != null ? Number(value.height) : Number(value.bottom) - top;
  if (![left, top, width, height].every(Number.isFinite) || width <= 0 || height <= 0) return null;
  return { left, top, right: left + width, bottom: top + height, width, height };
}

/** True when two rectangles overlap (optionally with a gap between them). */
export function rectsOverlap(a, b, gap = 0) {
  const ra = toRect(a);
  const rb = toRect(b);
  if (!ra || !rb || gap < 0) return false;
  return ra.left < rb.right + gap && ra.right > rb.left - gap
    && ra.top < rb.bottom + gap && ra.bottom > rb.top - gap;
}

/** Choose a viewport-safe popover position that avoids covering `preview`.
 *  Prefers the left side of the preview (matching the editor/preview split),
 *  then the right side, then above/below with a scrollable max height. */
export function chooseSlideSettingsPlacement({
  popover, anchor, preview, viewport, gap = 12, margin = 12,
} = {}) {
  const vw = Math.max(1, Number(viewport?.width) || 1280);
  const vh = Math.max(1, Number(viewport?.height) || 800);
  const rawWidth = Number(popover?.width);
  const rawHeight = Number(popover?.height);
  const width = Math.max(80, Math.min(Number.isFinite(rawWidth) && rawWidth > 0 ? rawWidth : 360, Math.max(80, vw - margin * 2)));
  const height = Math.max(1, Number.isFinite(rawHeight) && rawHeight > 0 ? rawHeight : 1);
  const maxLeft = Math.max(margin, vw - margin - width);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const ar = toRect(anchor);
  const pr = toRect(preview);
  const dockTop = (h) => {
    if (!ar) return margin;
    const below = ar.bottom + gap;
    const above = ar.top - gap - h;
    if (below + h <= vh - margin) return below;
    if (above >= margin) return above;
    return Math.max(margin, Math.min(vh - margin - h, below));
  };
  const floating = () => {
    const desired = (ar ? ar.right : width + margin) - width;
    return {
      left: clamp(desired, margin, maxLeft),
      top: clamp(dockTop(height), margin, Math.max(margin, vh - margin - height)),
      maxHeight: Math.max(60, vh - margin * 2),
      placement: "floating",
    };
  };
  if (!pr) return floating();

  // Left of the preview pane.
  const leftDesired = Math.min((ar ? ar.right : pr.left - gap) - width, pr.left - gap - width);
  const left = Math.max(margin, leftDesired);
  if (left >= margin && left + width <= pr.left - gap + 0.5 && left + width <= vw - margin + 0.5) {
    return {
      left,
      top: clamp(dockTop(height), margin, Math.max(margin, vh - margin - height)),
      maxHeight: Math.max(60, vh - margin * 2),
      placement: "left",
    };
  }

  // Right of the preview pane.
  const rightStart = pr.right + gap;
  const rightDesired = ar ? ar.right - width : rightStart;
  const right = Math.max(rightStart, Math.min(maxLeft, rightDesired));
  if (right >= rightStart - 0.5 && right + width <= vw - margin + 0.5) {
    return {
      left: right,
      top: clamp(dockTop(height), margin, Math.max(margin, vh - margin - height)),
      maxHeight: Math.max(60, vh - margin * 2),
      placement: "right",
    };
  }

  // No horizontal room: stack below or above the preview without covering it.
  const belowTop = pr.bottom + gap;
  const spaceBelow = vh - margin - belowTop;
  const spaceAbove = pr.top - gap - margin;
  const leftBelow = clamp((ar ? ar.right : pr.left) - width, margin, maxLeft);
  if (spaceBelow >= 120 || spaceBelow >= spaceAbove) {
    const top = Math.max(margin, Math.min(vh - margin, belowTop));
    return {
      left: leftBelow,
      top,
      maxHeight: Math.max(60, vh - margin - top),
      placement: "below",
    };
  }
  if (spaceAbove >= 60) {
    const maxH = Math.max(60, spaceAbove);
    const top = Math.max(margin, pr.top - gap - Math.min(height, maxH));
    return { left: leftBelow, top, maxHeight: maxH, placement: "above" };
  }
  // Extremely constrained window: fall back to the floating anchor placement.
  return floating();
}
