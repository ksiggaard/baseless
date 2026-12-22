// Pure geometry for the narrow-window assistant bottom sheet.
export const AI_SHEET_BREAKPOINT = 900;
export const AI_SHEET_MAX_FRACTION = 0.75;
export const AI_SHEET_DEFAULT_FRACTION = 0.6;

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
