// Pure helpers for Mermaid code-block previews (no DOM, no Mermaid import so
// node:test can use them; the renderer lazily loads the bundled library).
import { generalScheme, normalizeThemeSettings, themeCssVars, highlightPaletteFor } from "./themes.js";

export const MERMAID_LANG = "mermaid";

/** True when a code block language (case-insensitive) requests a Mermaid diagram. */
export function isMermaidLang(lang) {
  return String(lang ?? "").trim().toLowerCase() === MERMAID_LANG;
}

/** Mermaid theme name matching the app's light/dark general scheme. */
export function mermaidThemeName(dark) {
  return dark ? "dark" : "default";
}

function hexRgb(hex) {
  const h = String(hex || "").replace(/^#/, "");
  if (!/^[0-9a-f]{6}$/i.test(h)) return null;
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function relLuminance(hex) {
  const rgb = hexRgb(hex);
  if (!rgb) return 0.5;
  const chan = rgb.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * chan[0] + 0.7152 * chan[1] + 0.0722 * chan[2];
}

function contrastRatio(a, b) {
  const la = relLuminance(a);
  const lb = relLuminance(b);
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

function readableInk(background) {
  return contrastRatio(background, "#111111") >= contrastRatio(background, "#f5f5f5") ? "#111111" : "#f5f5f5";
}

function pickReadable(background, candidates, min = 3) {
  const list = candidates.filter(Boolean);
  const passing = list.find((c) => contrastRatio(background, c) >= min);
  if (passing) return passing;
  return list.reduce((best, c) => (contrastRatio(background, c) > contrastRatio(background, best) ? c : best), list[0] || "#111111");
}

function bestInkForColors(colors) {
  const choices = ["#111111", "#f5f5f5"].map((ink) => ({
    ink,
    score: Math.min(...colors.map((c) => contrastRatio(c, ink))),
  }));
  choices.sort((a, b) => b.score - a.score);
  return choices[0].ink;
}

function mixHex(from, to, t) {
  const a = hexRgb(from);
  const b = hexRgb(to);
  if (!a || !b) return to;
  const k = Math.max(0, Math.min(1, t));
  const c = a.map((v, i) => Math.round(v + (b[i] - v) * k));
  return `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

/** A highlight-tinted surface that keeps `ink` readable on top of it. */
function tintedSurface(highlight, background, ink) {
  for (let t = 0.55; t >= 0.05; t -= 0.05) {
    const c = mixHex(background, highlight, t);
    if (contrastRatio(c, ink) >= 4.5) return c;
  }
  return background;
}

/** Mermaid `base` theme variables derived from the app theme (surfaces, text,
 *  borders, contrast) and the configured highlight palette/colors. */
export function mermaidThemeVariables(themeSettings, fontOptions = null) {
  const s = normalizeThemeSettings(themeSettings, fontOptions);
  const css = themeCssVars(s, fontOptions || undefined);
  const dark = generalScheme(s.general).dark;
  const paletteDef = highlightPaletteFor(s, fontOptions);
  const palette = paletteDef.map((h) => h.hex);
  const selectedIdx = Math.max(0, paletteDef.findIndex((h) => h.id === s.highlightColor));
  const rotated = palette.map((_, i) => palette[(selectedIdx + i) % palette.length]);
  const highlight = css["--hl-default-bg"] || rotated[0];
  const bg = css["--bg"];
  const panel = css["--panel"];
  const panelAlt = css["--panel-alt"];
  const text = css["--text"];
  const muted = css["--muted"];
  const line = css["--line"];
  const accent = css["--accent"];
  const chip = css["--chip"];
  const bgDeep = css["--bg-deep"];
  const danger = css["--danger"];
  const nodeInk = readableInk(highlight);
  const lineInk = contrastRatio(bg, muted) >= 4.5 ? muted : text;
  const accentInk = contrastRatio(bg, accent) >= 3 ? accent : lineInk;
  const nodeBorder = pickReadable(highlight, [accent, nodeInk], 3);
  const panelInk = pickReadable(panel, [text, muted], 4.5);
  // Keep actor/note/task fills in the same ink group as the primary highlight
  // so one text color stays readable across all of them.
  const sameInk = rotated.filter((c) => readableInk(c) === nodeInk);
  const pool = sameInk.length ? sameInk : rotated;
  const pick = (n) => pool[n % pool.length];
  const secondary = pick(1);
  const tertiary = pick(2);
  const noteBkg = pick(3);
  const doneBkg = pick(4);
  const clustered = rotated.map((c) => tintedSurface(c, bg, text));
  const pie = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`pie${i + 1}`, rotated[i % rotated.length]]));
  return {
    darkMode: dark,
    background: bg,
    primaryColor: highlight,
    primaryTextColor: text,
    primaryBorderColor: nodeBorder,
    secondaryColor: secondary,
    secondaryTextColor: nodeInk,
    tertiaryColor: tertiary,
    tertiaryTextColor: nodeInk,
    textColor: text,
    mainBkg: highlight,
    nodeBorder,
    nodeTextColor: nodeInk,
    clusterBkg: panelAlt,
    clusterBorder: lineInk,
    titleColor: text,
    edgeLabelBackground: panel,
    lineColor: lineInk,
    arrowheadColor: lineInk,
    defaultLinkColor: accentInk,
    border1: nodeBorder,
    border2: lineInk,
    softBorder: lineInk,
    frameBorder: lineInk,
    noteBkgColor: noteBkg,
    noteTextColor: nodeInk,
    noteBorderColor: lineInk,
    errorBkgColor: panelAlt,
    errorTextColor: danger,
    actorBkg: highlight,
    actorBorder: nodeBorder,
    actorTextColor: nodeInk,
    actorLineColor: lineInk,
    signalColor: lineInk,
    signalTextColor: text,
    labelBoxBkgColor: panelAlt,
    labelBoxBorderColor: lineInk,
    labelTextColor: panelInk,
    loopTextColor: panelInk,
    activationBkgColor: secondary,
    activationBorderColor: nodeBorder,
    sequenceNumberColor: nodeInk,
    rectBkgColor: panelAlt,
    classText: nodeInk,
    classEdgeLabelBackground: panel,
    classEdgeLabelColor: panelInk,
    flowchartEdgeLabelBackground: panel,
    flowchartEdgeLabelColor: panelInk,
    flowchartSymbolColor: lineInk,
    rowBkg: panelAlt,
    rowAltBkg: panel,
    linkLabelBkg: panel,
    nestedBkg: panelAlt,
    embedBkg: bg,
    canvasBkg: bg,
    canvasLineColor: lineInk,
    canvasTextColor: text,
    canvasItemBkg: highlight,
    canvasItemBkg3: tertiary,
    canvasNodeBkg: highlight,
    guideLineColor: lineInk,
    mutedBkg: panelAlt,
    mutedBorder: lineInk,
    linkInkColor: accentInk,
    lineTextColor: text,
    headingTextColor: text,
    seriesTextColor: text,
    scaleLabelColor: text,
    badgeBkg: secondary,
    badgeTextColor: nodeInk,
    calloutBkg: highlight,
    calloutTextColor: nodeInk,
    calloutBorder: nodeBorder,
    plotColorArray: rotated,
    seriesColorArray: rotated,
    cScale: clustered,
    borderColorArray: clustered,
    bkgColorArray: clustered,
    ...pie,
    pieTitleTextColor: text,
    pieSectionTextColor: bestInkForColors(rotated),
    pieLegendTextColor: text,
    pieStrokeColor: bg,
    pieOuterStrokeColor: lineInk,
    sectionBkgColor: panelAlt,
    altSectionBkgColor: panel,
    sectionBkgColor2: chip,
    excludeBkgColor: bgDeep,
    gridColor: line,
    todayLineColor: accentInk,
    vertLineColor: lineInk,
    taskBkgColor: highlight,
    taskBorderColor: nodeBorder,
    activeTaskBkgColor: secondary,
    activeTaskBorderColor: nodeBorder,
    doneTaskBkgColor: doneBkg,
    doneTaskBorderColor: nodeBorder,
    critBkgColor: tertiary,
    critBorderColor: nodeBorder,
    taskTextColor: nodeInk,
    taskTextOutsideColor: text,
    taskTextDarkColor: nodeInk,
  };
}

/** Turn a Mermaid parse/render error into a short, user-facing message. */
export function mermaidErrorText(error) {
  const raw = error && typeof error === "object" && "message" in error
    ? String(error.message || "")
    : String(error ?? "");
  const msg = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !/^at\s/.test(line) && !/^\s*at\s/.test(line))
    .slice(0, 4)
    .join(" ")
    .trim();
  return msg ? `Could not render diagram: ${msg}` : "Could not render diagram.";
}

/** Starter diagram inserted by the /mermaid slash command. */
export const MERMAID_TEMPLATE = "graph TD\n  A[Start] --> B[End]";
