// How opening a database row/card presents the row's page.
export const OPEN_MODES = ["page", "modal", "panel"];

const LABELS = { page: "Page", modal: "Modal", panel: "Side panel" };

export function normalizeOpenMode(value) {
  return typeof value === "string" && OPEN_MODES.includes(value) ? value : null;
}

/** Effective open mode: an explicit setting wins; otherwise Table/List open
 *  pages and Board keeps its modal default. */
export function resolveOpenMode(stored, layout) {
  return normalizeOpenMode(stored) || (layout === "board" ? "modal" : "page");
}

export function openModeLabel(mode) {
  return LABELS[normalizeOpenMode(mode)] || "Page";
}
