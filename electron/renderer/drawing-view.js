// Pure view/zoom helpers for the drawing canvas.
import { elementWorldBounds } from "./drawing-model.js";

export const DRAWING_DEFAULT_VIEW = Object.freeze({ x: 0, y: 0, w: 1000, h: 620 });
export const DRAWING_MIN_VIEW_WIDTH = 180;
export const DRAWING_MAX_VIEW_WIDTH = 8000;

export function drawingZoomPercent(view) {
  const w = Number(view && view.w) || DRAWING_DEFAULT_VIEW.w;
  return Math.round((DRAWING_DEFAULT_VIEW.w / Math.max(1, w)) * 100);
}

export function resetDrawingView() {
  return { ...DRAWING_DEFAULT_VIEW };
}

/** Zoom around an anchor point (default: view center), preserving aspect ratio. */
export function zoomDrawingView(view, factor, anchor = null) {
  const base = view && Number(view.w) > 0 && Number(view.h) > 0 ? view : DRAWING_DEFAULT_VIEW;
  const f = Number(factor) > 0 ? Number(factor) : 1;
  const nw = Math.max(DRAWING_MIN_VIEW_WIDTH, Math.min(DRAWING_MAX_VIEW_WIDTH, base.w * f));
  const actual = nw / base.w;
  const nh = base.h * actual;
  const ax = anchor && Number.isFinite(anchor.x) ? anchor.x : base.x + base.w / 2;
  const ay = anchor && Number.isFinite(anchor.y) ? anchor.y : base.y + base.h / 2;
  return {
    x: ax - (ax - base.x) * actual,
    y: ay - (ay - base.y) * actual,
    w: nw,
    h: nh,
  };
}

/** Fit a world bounds box into a view with the given aspect ratio (extra padding included). */
export function fitDrawingView(bounds, aspect = DRAWING_DEFAULT_VIEW.w / DRAWING_DEFAULT_VIEW.h, padding = 24) {
  if (!bounds || !Number.isFinite(bounds.x) || !Number.isFinite(bounds.y) || !(bounds.w > 0) || !(bounds.h > 0)) return resetDrawingView();
  const a = Number.isFinite(aspect) && aspect > 0 ? aspect : DRAWING_DEFAULT_VIEW.w / DRAWING_DEFAULT_VIEW.h;
  const bw = Math.max(1, bounds.w + Math.max(0, padding) * 2);
  const bh = Math.max(1, bounds.h + Math.max(0, padding) * 2);
  let w = bw, h = bh;
  if (w / h > a) h = w / a; else w = h * a;
  return {
    x: bounds.x + bounds.w / 2 - w / 2,
    y: bounds.y + bounds.h / 2 - h / 2,
    w,
    h,
  };
}

/** Tight world bounds of the supplied element ids, or null if none exist. */
export function selectionBounds(scene, ids) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const wanted = ids && typeof ids[Symbol.iterator] === "function" ? new Set(ids) : new Set();
  for (const el of scene?.elements || []) {
    if (!wanted.has(el.id)) continue;
    const b = elementWorldBounds(scene, el);
    minX = Math.min(minX, b.x); minY = Math.min(minY, b.y);
    maxX = Math.max(maxX, b.x + b.w); maxY = Math.max(maxY, b.y + b.h);
  }
  if (!Number.isFinite(minX)) return null;
  return { x: minX, y: minY, w: Math.max(1, maxX - minX), h: Math.max(1, maxY - minY) };
}
