import { readCssSource } from "./css-source.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { existsSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  MERMAID_LANG, isMermaidLang, mermaidThemeVariables, mermaidErrorText, MERMAID_TEMPLATE,
  MERMAID_MIN_ZOOM, MERMAID_MAX_ZOOM, clampMermaidZoom, mermaidSvgIntrinsicSize,
  mermaidFitView, mermaidZoomView, mermaidPanView, mermaidExportFileName, mermaidSvgForExport,
  mermaidBackgroundColor,
} from "../electron/renderer/mermaid-block.js";
import { themeCssVars } from "../electron/renderer/themes.js";
import { readRendererSource } from "./renderer-source.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const app = readRendererSource();
const diagramBlocks = readFileSync(join(root, "electron/renderer/features/diagram-blocks.ts"), "utf8");
const codeBlocks = readFileSync(join(root, "electron/renderer/features/code-blocks.ts"), "utf8");
const blockControls = readFileSync(join(root, "electron/renderer/features/block-controls.ts"), "utf8");
const blockInteractions = readFileSync(join(root, "electron/renderer/features/block-interactions.ts"), "utf8");
const featureBlocks = diagramBlocks + codeBlocks;
const revisionView = readFileSync(join(root, "electron/renderer/features/revision-view.ts"), "utf8");
const css = readCssSource();
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const credits = readFileSync(join(root, "electron/renderer/credits-data.js"), "utf8");
const creditsMd = readFileSync(join(root, "CREDITS.md"), "utf8");
const guidePages = readFileSync(join(root, "docs/guide/docs/02-pages.md"), "utf8");
const guideCommands = readFileSync(join(root, "docs/guide/docs/07-commands.md"), "utf8");
const adrIndex = readFileSync(join(root, "docs/adr/README.md"), "utf8");
const adrMermaid = readFileSync(join(root, "docs/adr/0038-mermaid-diagram-blocks.md"), "utf8");
const adrViewer = join(root, "docs/adr/0047-mermaid-svg-export-code-hide-and-fullscreen-viewer.md");
const main = readFileSync(join(root, "electron/main.js"), "utf8");
const preload = readFileSync(join(root, "electron/preload.cjs"), "utf8");

test("mermaid block helpers identify the language, theme and friendly errors", () => {
  assert.equal(MERMAID_LANG, "mermaid");
  assert.equal(isMermaidLang("mermaid"), true);
  assert.equal(isMermaidLang("Mermaid"), true);
  assert.equal(isMermaidLang("shell"), false);
  assert.equal(isMermaidLang(""), false);
  const lightSettings = { general: "solarized-light", highlightColor: "green", highlightPalette: "colorblind", contrast: 100 };
  const lightCss = themeCssVars(lightSettings);
  const lightVars = mermaidThemeVariables(lightSettings);
  assert.equal(lightVars.darkMode, false);
  assert.equal(lightVars.background, lightCss["--bg"]);
  assert.equal(lightVars.primaryColor, "#009e73", "uses the selected color-blind highlight color");
  assert.equal(lightVars.mainBkg, "#009e73");
  assert.equal(lightVars.textColor, lightCss["--text"]);
  assert.equal(lightVars.primaryTextColor, lightCss["--text"]);
  assert.equal(lightVars.primaryBorderColor, lightVars.nodeTextColor);
  assert.equal(lightVars.clusterBkg, lightCss["--panel-alt"]);
  assert.equal(lightVars.clusterBorder, lightCss["--text"]);
  assert.equal(lightVars.titleColor, lightCss["--text"], "cluster/section titles use readable theme text");
  assert.equal(lightVars.cScale.length, 10);
  assert.ok(lightVars.cScale.every((c: string) => c !== lightVars.primaryColor), "cluster palette uses theme-tinted highlight surfaces");
  assert.equal(lightVars.edgeLabelBackground, lightCss["--panel"]);
  assert.equal(lightVars.lineColor, lightCss["--text"], "dark ink gives readable lines on light themes");
  assert.equal(lightVars.actorTextColor, lightVars.nodeTextColor);
  assert.equal(lightVars.classText, lightVars.nodeTextColor);
  assert.equal(lightVars.signalColor, lightVars.lineColor);
  assert.equal(lightVars.pieSectionTextColor, "#111111");
  assert.equal(lightVars.taskTextColor, lightVars.nodeTextColor);
  assert.equal(lightVars.seriesColorArray.length, 10);
  assert.equal(lightVars.seriesColorArray[0], "#009e73", "charts start with the selected highlight color");
  assert.ok(lightVars.seriesColorArray.includes("#f0e442"));
  assert.deepEqual(lightVars.plotColorArray, lightVars.seriesColorArray);
  assert.equal(lightVars.pie1, "#009e73", "pie slices use the rotated highlight palette");
  const darkVars = mermaidThemeVariables({ general: "baseless", highlightColor: "yellow", highlightPalette: "default", contrast: 100 });
  assert.equal(darkVars.darkMode, true);
  assert.equal(darkVars.background, "#12141a");
  assert.equal(darkVars.primaryColor, "#ffe57a");
  assert.equal(darkVars.nodeTextColor, "#111111", "dark ink on bright highlight nodes");
  assert.equal(darkVars.lineColor, "#8b90a0", "muted theme ink is readable on dark backgrounds");
  assert.equal(darkVars.primaryBorderColor, darkVars.nodeTextColor);
  assert.match(mermaidErrorText(new Error("Parse error on line 2")), /Parse error on line 2/);
  assert.doesNotMatch(mermaidErrorText(new Error("bad\n    at foo (x.js:1:2)")), /at foo/);
  assert.match(mermaidErrorText(""), /diagram/i);
  assert.match(MERMAID_TEMPLATE, /graph (TD|LR|TB)/);
});

test("Mermaid is bundled locally and added to language picker and slash menu", () => {
  assert.ok(pkg.dependencies.mermaid, "mermaid is an npm dependency");
  assert.ok(pkg.scripts["build:mermaid"], "has a build:mermaid bundle script");
  const entry = join(root, "electron/renderer/mermaid-entry.js");
  const bundle = join(root, "electron/renderer/mermaid.bundle.js");
  assert.ok(existsSync(entry), "mermaid-entry.js exists");
  assert.ok(existsSync(bundle), "mermaid.bundle.js is committed");
  assert.ok(statSync(bundle).size > 100_000, "mermaid bundle is not an empty placeholder");
  assert.match(featureBlocks, /from "\.\.\/mermaid-block\.js"/);
  assert.match(diagramBlocks, /import\("\.\.\/mermaid\.bundle\.js"\)/);
  assert.match(codeBlocks, /\["mermaid", "Mermaid"\]/);
  assert.match(app, /type: "__mermaid"/);
  assert.match(app, /MERMAID_TEMPLATE/);
});

test("code blocks render a sanitized Mermaid preview, live update and friendly errors", () => {
  const render = /function renderCodeBlock\([^)]*\)[\s\S]*?\n  \}/.exec(blockControls)?.[0] ?? "";
  assert.ok(render, "found renderCodeBlock");
  assert.match(render, /isMermaidLang\(lang\)/);
  assert.match(render, /mermaid-preview/);
  assert.match(render, /scheduleMermaidRender/);
  assert.match(render, /scheduleCodeHighlight\(codeBlockEl, newText, block\.lang\)/);
  const codeHighlight = /function scheduleCodeHighlight\([\s\S]*?\n  \}/.exec(codeBlocks)?.[0] ?? "";
  assert.match(codeHighlight, /updateCodeHighlight\(/);
  assert.match(codeBlocks, /function updateCodeHighlight\([\s\S]*?scheduleMermaidRender\(mermaidHost, text\)/);
  assert.match(diagramBlocks, /function scheduleMermaidRender\(/);
  assert.match(diagramBlocks, /function renderMermaidPreview\(/);
  assert.match(diagramBlocks, /securityLevel:\s*"strict"/);
  assert.match(diagramBlocks, /mermaid\.parse\(/);
  assert.match(diagramBlocks, /mermaid\.render\(/);
  assert.match(diagramBlocks, /suppressErrorRendering:\s*true/);
  assert.match(diagramBlocks, /mermaid-error/);
  assert.match(diagramBlocks, /mermaidThemeVariables\(/);
  assert.match(diagramBlocks, /theme:\s*"base"/);
  assert.match(diagramBlocks, /themeVariables:\s*mermaidThemeVariables\(themeForSlot\(state\.theme, "graph"\), state\.fontOptions\)/);
  assert.match(diagramBlocks, /host\.__mermaidText\s*=\s*text/);
  const applyTheme = /function applyTheme\(\)[\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.match(applyTheme, /\.mermaid-preview/);
  assert.match(applyTheme, /scheduleMermaidRender/);
  // Revision history previews support Mermaid code blocks too.
  const rev = /function renderRevisionDocument\(sel: any, rev: any\)[\s\S]*?\n  \}/.exec(revisionView)?.[0] ?? "";
  assert.match(rev, /isMermaidLang\(b\.lang\)/);
  for (const sel of [".mermaid-preview", ".mermaid-diagram", ".mermaid-error", ".mermaid-loading"]) {
    assert.ok(css.includes(sel), `styles.css defines ${sel}`);
  }
  assert.match(css, /\.code-block\.is-mermaid/);
  assert.match(css, /\.mermaid-diagram \.edgeTerminals\s*\{\s*fill:\s*var\(--text\)/);
});

test("guide, credits and ADR document Mermaid support and the bundled dependency", () => {
  assert.match(guidePages, /Mermaid/);
  assert.match(guidePages, /```mermaid|Mermaid diagram/);
  assert.match(guidePages, /security|untrusted|click/i);
  assert.match(guidePages, /Diagram colours\s+follow the active theme/i);
  assert.match(guideCommands, /mermaid/i);
  assert.match(credits, /mermaid/i);
  assert.match(creditsMd, /mermaid/i);
  assert.match(adrIndex, /Mermaid/i);
});

test("Mermaid SVG export is standalone, themed, named safely and sized from its viewBox", () => {
  const raw = '<svg id="mermaid-diagram-1" width="100%" viewBox="0 0 200 100"><style>.x{}</style><g/></svg>';
  const out = mermaidSvgForExport(raw, { background: "#12141a" });
  assert.match(out, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(out, /<svg[^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.match(out, /<svg[^>]*width="200"[^>]*height="100"/);
  assert.match(out, /<rect[^>]*data-mermaid-export-bg="true"[^>]*fill="#12141a"/);
  assert.match(out, /<style>\.x\{\}<\/style><g\/>/);
  assert.deepEqual(mermaidSvgIntrinsicSize(raw), { width: 200, height: 100 });
  assert.equal(mermaidExportFileName("My Chart / 2026"), "My-Chart-2026.svg");
  assert.equal(mermaidExportFileName("  "), "diagram.svg");
  assert.equal(mermaidSvgForExport("", { background: "#000" }), "");
});

test("Mermaid fullscreen view helpers fit, zoom around a point and pan with clamped zoom", () => {
  assert.equal(MERMAID_MIN_ZOOM, 0.1);
  assert.equal(MERMAID_MAX_ZOOM, 8);
  assert.equal(clampMermaidZoom(0.001), MERMAID_MIN_ZOOM);
  assert.equal(clampMermaidZoom(100), MERMAID_MAX_ZOOM);
  assert.equal(clampMermaidZoom("nope"), 1);
  const fit = mermaidFitView({ contentWidth: 800, contentHeight: 400, viewportWidth: 1000, viewportHeight: 600, padding: 50 });
  assert.equal(fit.scale, 1.125);
  assert.equal(fit.tx, 50);
  assert.equal(fit.ty, 75);
  const zoomed = mermaidZoomView({ scale: 1, tx: 0, ty: 0 }, 2, { x: 100, y: 50 });
  assert.deepEqual(zoomed, { scale: 2, tx: -100, ty: -50 });
  assert.equal(mermaidZoomView({ scale: MERMAID_MAX_ZOOM, tx: 0, ty: 0 }, 2, { x: 0, y: 0 }).scale, MERMAID_MAX_ZOOM);
  assert.deepEqual(mermaidPanView(zoomed, 12, -7), { scale: 2, tx: -88, ty: -57 });
});

test("Mermaid code blocks expose hide-code, save-SVG and fullscreen buttons plus a zoom/pan viewer", () => {
  const render = /function renderCodeBlock\([^)]*\)[\s\S]*?\n  \}/.exec(blockControls)?.[0] ?? "";
  assert.ok(render, "found renderCodeBlock");
  assert.match(render, /preview_only/);
  assert.match(render, /code-hidden/);
  assert.match(render, /mermaid-toggle-code|Hide code and show only the diagram/);
  assert.match(render, /Save diagram as SVG/);
  assert.match(render, /View diagram full screen/);
  assert.match(render, /exportMermaidSvg\(/);
  assert.match(render, /openMermaidFullscreen\(/);
  const full = /function openMermaidFullscreen\([\s\S]*?\n  \}/.exec(diagramBlocks)?.[0] ?? "";
  assert.ok(full, "found openMermaidFullscreen");
  assert.match(full, /mermaid-fullscreen-overlay/);
  assert.match(full, /mermaid-fullscreen-viewport/);
  assert.match(full, /mermaidZoomView\(/);
  assert.match(full, /mermaidPanView\(/);
  assert.match(full, /pointerdown/);
  assert.match(full, /pointermove/);
  assert.match(full, /wheel/);
  assert.match(full, /Escape/);
  assert.match(full, /exportMermaidSvg\(/);
  assert.match(diagramBlocks, /function exportMermaidSvg\(/);
  assert.match(diagramBlocks, /mermaidSvgForExport\(/);
  assert.match(diagramBlocks, /api\.exportDiagramSvg/);
  const clip = /function blockMarkdownForClipboard\([^)]*\)[\s\S]*?\n  \}/.exec(blockInteractions)?.[0] ?? "";
  assert.match(clip, /preview/);
  const snap = /function snapshotBlocks\([^)]*\)[\s\S]*?\n  \}/.exec(blockInteractions)?.[0] ?? "";
  assert.match(snap, /preview_only/);
  assert.ok(main.includes("diagram:export-svg"), "main has SVG save dialog IPC");
  assert.ok(preload.includes("exportDiagramSvg"), "preload exposes exportDiagramSvg");
  for (const sel of [".code-block.code-hidden", ".mermaid-fullscreen-overlay", ".mermaid-fullscreen-viewport", ".mermaid-fullscreen-stage", ".mermaid-fullscreen-toolbar"]) {
    assert.ok(css.includes(sel), `styles.css defines ${sel}`);
  }
  assert.match(guidePages, /Hide code/);
  assert.match(guidePages, /Save SVG/);
  assert.match(guidePages, /full screen/i);
  assert.match(guidePages, /zoom/i);
  assert.match(guidePages, /pan/i);
  assert.ok(existsSync(adrViewer), "ADR for Mermaid export/hide/fullscreen exists");
  assert.match(adrIndex, /0047/);
  assert.match(adrMermaid, /preview/i);
});

test("code-block and Mermaid actions use icon buttons with accessible titles, not text labels", () => {
  const render = /function renderCodeBlock\([^)]*\)[\s\S]*?\n  \}/.exec(blockControls)?.[0] ?? "";
  assert.ok(render, "found renderCodeBlock");
  for (const glyph of ["content_copy", "code_off", "code", "download", "fullscreen"]) {
    assert.ok(render.includes(`"${glyph}"`), `code toolbar uses the ${glyph} icon glyph`);
  }
  assert.doesNotMatch(render, /"⧉ Copy"|\)\s*,\s*"Hide code"\)|\)\s*,\s*"Show code"\)/);
  const full = /function openMermaidFullscreen\([\s\S]*?\n  \}/.exec(diagramBlocks)?.[0] ?? "";
  assert.ok(full, "found openMermaidFullscreen");
  for (const glyph of ["zoom_out", "zoom_in", "fit_screen", "view_real_size", "download", "close"]) {
    assert.ok(full.includes(`"${glyph}"`), `fullscreen toolbar uses the ${glyph} icon glyph`);
  }
  assert.doesNotMatch(full, /btn\("(?:−|\+|Fit|100%|Save SVG|Close)"/, "fullscreen controls are icon buttons, not text buttons");
  assert.match(css, /\.code-copy[^{]*\.mi|code-copy[^}]*\.mi/s);
  assert.match(css, /\.mermaid-fullscreen-btn[^{]*\.mi|mermaid-fullscreen-btn[^}]*\.mi/s);
});

test("Mermaid charts use a background dropdown with light, dark and default modes and a checkmark", () => {
  assert.equal(mermaidBackgroundColor("light"), "#ffffff");
  assert.equal(mermaidBackgroundColor("dark"), "#000000");
  assert.equal(mermaidBackgroundColor("default", "#123456"), "#123456");
  assert.equal(mermaidBackgroundColor("", "#123456"), "#123456");
  assert.equal(mermaidBackgroundColor("purple", "#abcdef"), "#abcdef");
  const render = /function renderCodeBlock\([^)]*\)[\s\S]*?\n  \}/.exec(blockControls)?.[0] ?? "";
  assert.ok(render, "found renderCodeBlock");
  assert.ok(render.includes('"format_color_fill"'), "block toolbar uses the background icon");
  assert.doesNotMatch(render, /"light_mode"|"dark_mode"/, "block toolbar has no sun/moon icons");
  assert.match(render, /Background color/);
  assert.match(render, /openMermaidBgMenu\(/);
  const full = /function openMermaidFullscreen\([\s\S]*?\n  \}/.exec(diagramBlocks)?.[0] ?? "";
  assert.ok(full, "found openMermaidFullscreen");
  assert.ok(full.includes('"format_color_fill"'), "fullscreen toolbar uses the background icon");
  assert.doesNotMatch(full, /"light_mode"|"dark_mode"/, "fullscreen toolbar has no sun/moon icons");
  assert.match(full, /Background color/);
  assert.match(full, /openMermaidBgMenu\(/);
  const menu = /function openMermaidBgMenu\([\s\S]*?\n  \}/.exec(diagramBlocks)?.[0] ?? "";
  assert.ok(menu, "found openMermaidBgMenu");
  for (const label of ["Light", "Dark", "Default"]) assert.ok(menu.includes(`"${label}"`), `background menu offers ${label}`);
  assert.match(menu, /role:\s*"menuitemradio"/);
  assert.match(menu, /aria-checked/);
  assert.match(menu, /"✓"/);
  assert.match(menu, /mermaidBgMenuClose === close/);
  assert.match(menu, /mermaidBgMenuAnchor === anchor/);
  const exp = /async function exportMermaidSvg\([\s\S]*?\n  \}/.exec(diagramBlocks)?.[0] ?? "";
  assert.ok(exp, "found exportMermaidSvg");
  assert.match(exp, /mermaidBackgroundColor\(/);
  assert.match(css, /\[data-mermaid-bg="light"\]/);
  assert.match(css, /\[data-mermaid-bg="dark"\]/);
  assert.match(css, /\.mermaid-bg-menu\b/);
  assert.match(css, /\.mermaid-bg-menu-item\b/);
  assert.match(css, /\.mermaid-bg-menu-check\b/);
  assert.match(guidePages, /Light/);
  assert.match(guidePages, /Dark/);
  assert.match(guidePages, /Default/);
  assert.match(guidePages, /checkmark/i);
});
