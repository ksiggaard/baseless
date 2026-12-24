// Pure geometry for the narrow-window assistant bottom sheet.
export const AI_SHEET_BREAKPOINT = 900;
export const AI_SHEET_MAX_FRACTION = 0.75;
export const AI_SHEET_DEFAULT_FRACTION = 0.6;
export const AI_PANEL_DEFAULT_WIDTH = 360;
export const AI_PANEL_MIN_WIDTH = 260;
export const AI_PANEL_MAX_WIDTH = 760;
export const AI_PANEL_MAX_VIEWPORT_FRACTION = 0.6;

export function isNarrowAiViewport(width) {
  return Number(width || 0) <= AI_SHEET_BREAKPOINT;
}

/** Resolve the assistant placement: right side or bottom sheet. */
export function resolveAiPanelPlacement(setting, width) {
  if (setting === "right" || setting === "bottom") return setting;
  return isNarrowAiViewport(width) ? "bottom" : "right";
}

function sheetLimits(viewportHeight) {
  const vh = Math.max(1, Number(viewportHeight) || 0);
  const max = vh * AI_SHEET_MAX_FRACTION;
  const min = Math.min(max, Math.max(220, vh * 0.3));
  return { min, max };
}

export function clampAiSheetHeight(height, viewportHeight) {
  const { min, max } = sheetLimits(viewportHeight);
  const h = Number.isFinite(Number(height)) ? Number(height) : min;
  return Math.round(Math.min(max, Math.max(min, h)));
}

export function aiSheetHeightToFraction(height, viewportHeight) {
  const vh = Math.max(1, Number(viewportHeight) || 0);
  return clampAiSheetHeight(height, vh) / vh;
}

/** Clamp the right-sidebar assistant width to a usable range (at most 60% of
 *  the viewport, capped at 760px; tiny viewports keep at least 220px). */
export function clampAiPanelWidth(width, viewportWidth) {
  const vw = Math.max(1, Number(viewportWidth) || 1400);
  const max = Math.max(220, Math.min(AI_PANEL_MAX_WIDTH, Math.round(vw * AI_PANEL_MAX_VIEWPORT_FRACTION)));
  const min = Math.min(AI_PANEL_MIN_WIDTH, max);
  const w = Number.isFinite(Number(width)) ? Number(width) : AI_PANEL_DEFAULT_WIDTH;
  return Math.round(Math.min(max, Math.max(min, w)));
}
