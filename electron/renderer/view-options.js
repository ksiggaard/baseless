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

/** Normalise stored/raw options to { density, font, toc } with defaults. */
export function normalizeViewOptions(raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  const density = DENSITY_VALUES.includes(r.density) ? r.density : "normal";
  const font = FONT_VALUES.includes(r.font) ? r.font : "sans";
  let toc = true;
  if (r.toc === false || r.toc === 0 || r.toc === "false" || r.toc === "0") toc = false;
  return { density, font, toc };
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
