// Drawing colours are linked to Baseless's highlight palette. Elements store
// colour ids (or legacy hex values); rendering resolves them against the
// current highlight palette so changing the highlight palette restyles drawings.
import { HIGHLIGHT_PALETTES } from "./themes.js";

export const DRAWING_COLOR_IDS = ["yellow", "orange", "red", "pink", "purple", "blue", "cyan", "green", "gray", "brown"];
export const DRAWING_DEFAULT_INK = "#1e1e1e";

export function drawingPalette(palette) {
  if (Array.isArray(palette)) return palette;
  if (typeof palette === "string" && HIGHLIGHT_PALETTES[palette]) return HIGHLIGHT_PALETTES[palette];
  return HIGHLIGHT_PALETTES.default;
}
export function isDrawingColorId(ref) {
  return typeof ref === "string" && DRAWING_COLOR_IDS.includes(ref);
}
function hexToRgb(hex) {
  const h = String(hex || "").replace(/^#/, "");
  if (!/^[0-9a-f]{6}$/i.test(h)) return null;
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbToHex(r, g, b) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}
export function luminance(hex) {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0;
  const c = rgb.map((v) => v / 255).map((v) => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
export function contrastRatio(a, b) {
  const la = luminance(a), lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
export function mixHex(a, b, t) {
  const ca = hexToRgb(a), cb = hexToRgb(b);
  if (!ca || !cb) return a;
  return rgbToHex(ca[0] + (cb[0] - ca[0]) * t, ca[1] + (cb[1] - ca[1]) * t, ca[2] + (cb[2] - ca[2]) * t);
}
export function resolveDrawingStroke(ref, palette = HIGHLIGHT_PALETTES.default, ink = DRAWING_DEFAULT_INK) {
  const defaultInk = ink || DRAWING_DEFAULT_INK;
  if (!ref || ref === "default" || ref === "ink") return defaultInk;
  // Legacy drawings stored the old fixed dark ink; keep them theme-aware.
  if (ref === DRAWING_DEFAULT_INK && ink) return defaultInk;
  const pal = drawingPalette(palette);
  const entry = pal.find((c) => c.id === ref);
  if (entry) return entry.hex;
  return String(ref);
}
export function resolveDrawingFill(ref, palette = HIGHLIGHT_PALETTES.default, ink = DRAWING_DEFAULT_INK) {
  if (!ref || ref === "transparent" || ref === "none") return "transparent";
  // Fills are a much lighter tint of the stroke colour so shape text and
  // outlines stay readable on top of the fill.
  if (isDrawingColorId(ref)) return mixHex(resolveDrawingStroke(ref, palette, ink), "#ffffff", 0.70);
  return String(ref);
}

/** Pick a readable text colour for shape-owned text against its (lighter) fill. */
export function resolveShapeTextStroke(el, palette = HIGHLIGHT_PALETTES.default, ink = DRAWING_DEFAULT_INK) {
  const stroke = resolveDrawingStroke(el?.stroke, palette, ink);
  const fill = resolveDrawingFill(el?.fill, palette, ink);
  if (fill === "transparent" || fill === "none") return stroke;
  let best = stroke, bestRatio = contrastRatio(stroke, fill);
  for (const candidate of [ink, DRAWING_DEFAULT_INK, "#ffffff"]) {
    if (!candidate) continue;
    const ratio = contrastRatio(candidate, fill);
    if (ratio > bestRatio + 0.05) { best = candidate; bestRatio = ratio; }
  }
  return best;
}
