// Pure helpers for per-view layout options (density, font family, TOC).
// Stored on pages as frontmatter properties (density, font, toc) and on
// databases as table columns of the same names.

export const DENSITIES = [
  { value: "compact", label: "Compact" },
  { value: "normal", label: "Normal" },
  { value: "comfy", label: "Comfy" },
];

export const FONTS = [
  { value: "sans", label: "Sans Serif" },
  { value: "serif", label: "Serif" },
  { value: "mono", label: "Monospace" },
];

const DENSITY_VALUES = DENSITIES.map((d) => d.value);
const FONT_VALUES = FONTS.map((f) => f.value);

export const MAX_WIDTH_MIN = 320;

/** Normalise stored/raw options to { density, font, toc, maxWidth }. */
export function normalizeViewOptions(raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  const density = DENSITY_VALUES.includes(r.density) ? r.density : "normal";
  const font = FONT_VALUES.includes(r.font) ? r.font : "sans";
  let toc = true;
  if (r.toc === false || r.toc === 0 || r.toc === "false" || r.toc === "0") toc = false;
  const rawW = r.max_width ?? r.maxWidth;
  const w = Number(rawW);
  const maxWidth = Number.isFinite(w) && w >= MAX_WIDTH_MIN ? Math.round(w) : null;
  // Database row limit: a positive integer, or null/0 = unlimited.
  const rawLimit = r.row_limit ?? r.rowLimit;
  const limit = Number(rawLimit);
  const rowLimit = Number.isInteger(limit) && limit > 0 ? limit : null;
  return { density, font, toc, maxWidth, rowLimit };
}

/**
 * Validate a typed max-width value. Empty input means "use the default"
 * (value null). Returns { ok, value, error }: ok=false with a user-facing
 * error when invalid (e.g. not a number, or below the minimum width).
 */
export function validateMaxWidth(raw) {
  const text = String(raw ?? "").trim();
  if (text === "") return { ok: true, value: null, error: null };
  const n = Number(text);
  if (!Number.isFinite(n)) return { ok: false, value: null, error: `Enter a width in pixels (e.g. 1200).` };
  if (!Number.isInteger(n) && !/^\d+(\.\d+)?$/.test(text)) return { ok: false, value: null, error: `Enter a width in pixels (e.g. 1200).` };
  const v = Math.round(n);
  if (v < MAX_WIDTH_MIN) return { ok: false, value: null, error: `Too narrow — the minimum width is ${MAX_WIDTH_MIN}px.` };
  return { ok: true, value: v, error: null };
}

/**
 * Effective max content width (px) for the view container, or null for none.
 * Pages default to 920 (narrow); databases default to full width. `fullWidth`
 * (page "Full width" toggle) removes any max width. A manual max_width sets
 * the container width.
 */
export function containerMaxWidth(kind, raw, fullWidth = false) {
  const o = normalizeViewOptions(raw);
  // Pages: default narrow (920px), "Full width" disables the max, a manual
  // max_width overrides the default. Databases are always full width.
  if (kind === "page") {
    if (fullWidth) return null;
    return o.maxWidth ?? 920;
  }
  return null;
}

export function densityLabel(v) {
  return (DENSITIES.find((d) => d.value === v) || DENSITIES[1]).label;
}

export function fontLabel(v) {
  return (FONTS.find((f) => f.value === v) || FONTS[0]).label;
}

/** CSS classes for `<main class="main ...">` implementing the options. */
export function viewClasses(raw) {
  const o = normalizeViewOptions(raw);
  const cls = [`density-${o.density}`, `font-${o.font}`];
  if (!o.toc) cls.push("toc-hidden");
  return cls;
}
