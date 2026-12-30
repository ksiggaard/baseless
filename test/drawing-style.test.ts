import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { HIGHLIGHT_PALETTES } from "../electron/renderer/themes.js";
import {
  resolveDrawingStroke, resolveDrawingFill, DRAWING_COLOR_IDS,
} from "../electron/renderer/drawing-colors.js";
import {
  emptyDrawing, addShape, addArrow, addLine, addText, addFreehand, setShapeText,
  connectorPoints, connectorTextMidpoint, elementBounds, hitTest, shapeTextLayout,
  serializeDrawingBlock, parseDrawingBlock,
} from "../electron/renderer/drawing-model.js";
import { renderDrawingSvg } from "../electron/renderer/drawing-svg.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const drawingBlock = readFileSync(new URL("../electron/renderer/features/drawing-block-view.ts", import.meta.url), "utf8");
const renderer = app + drawingBlock;
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0037-drawing-blocks.md", import.meta.url), "utf8");

function ramps(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return ((n >> 16) & 255) + ((n >> 8) & 255) + (n & 255);
}
function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const c = [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255].map((v) => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
}
function contrastRatio(a: string, b: string): number {
  const la = luminance(a), lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
function pathPoints(d: string): Array<[number, number]> {
  const nums = (d.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
  const out: Array<[number, number]> = [];
  for (let i = 0; i + 1 < nums.length; i += 2) out.push([nums[i]!, nums[i + 1]!]);
  return out;
}

test("drawing colors are linked to the active Baseless highlight palette and fills are lighter", () => {
  const def = HIGHLIGHT_PALETTES.default!;
  const cb = HIGHLIGHT_PALETTES.colorblind!;
  assert.deepEqual(DRAWING_COLOR_IDS, ["yellow", "orange", "red", "pink", "purple", "blue", "cyan", "green", "gray", "brown"]);
  assert.equal(resolveDrawingStroke("blue", def), "#8fb8ff");
  assert.equal(resolveDrawingStroke("blue", cb), "#0072b2");
  assert.equal(resolveDrawingStroke("gray", cb), "#999999");
  assert.equal(resolveDrawingStroke("default", def), "#1e1e1e");
  assert.equal(resolveDrawingStroke("#123456", def), "#123456");
  const fill = resolveDrawingFill("blue", def);
  assert.ok(fill.startsWith("#"));
  assert.ok(ramps(fill) > ramps("#8fb8ff"), `fill is lighter: ${fill}`);
  assert.equal(resolveDrawingFill("blue", cb), resolveDrawingFill("blue", cb));
  assert.equal(resolveDrawingFill("transparent", def), "transparent");
  assert.equal(resolveDrawingFill("none", def), "transparent");
});

test("shape, line and arrow style properties round-trip in compact drawing storage", () => {
  const scene = emptyDrawing();
  const rect = addShape(scene, "rect", {
    x: 10, y: 20, w: 140, h: 80,
    stroke: "blue", fill: "green", strokeStyle: "dashed", sloppiness: 2, rounded: true,
  });
  assert.equal(rect.stroke, "blue");
  assert.equal(rect.fill, "green");
  assert.equal(rect.strokeStyle, "dashed");
  assert.equal(rect.sloppiness, 2);
  assert.equal(rect.rounded, true);
  const arrow = addArrow(scene, {
    from: { x: 200, y: 20 }, to: { x: 380, y: 60 },
    stroke: "red", strokeStyle: "dotted", sloppiness: 0, route: "curved",
    headStart: true, headEnd: false, text: "middle label", fontSize: 26, fontWeight: "bold",
  });
  const line = addLine(scene, {
    from: { x: 200, y: 120 }, to: { x: 380, y: 140 },
    stroke: "purple", strokeStyle: "dashed", sloppiness: 2, route: "orthogonal",
    text: "line text", fontSize: 14,
  });
  const text = addText(scene, { x: 20, y: 200, text: "Hello", stroke: "cyan", fontSize: 18 });
  setShapeText(scene, rect.id, "Inside", { fontSize: 18 });
  const round = parseDrawingBlock(serializeDrawingBlock(scene))!;
  const r2 = round.elements.find((e) => e.id === rect.id)!;
  assert.deepEqual(
    { stroke: r2.stroke, fill: r2.fill, strokeStyle: r2.strokeStyle, sloppiness: r2.sloppiness, rounded: r2.rounded },
    { stroke: "blue", fill: "green", strokeStyle: "dashed", sloppiness: 2, rounded: true },
  );
  const a2 = round.elements.find((e) => e.id === arrow.id)!;
  assert.deepEqual(
    { stroke: a2.stroke, strokeStyle: a2.strokeStyle, sloppiness: a2.sloppiness, route: a2.route, headStart: a2.headStart, headEnd: a2.headEnd, text: a2.text, fontSize: a2.fontSize, fontWeight: a2.fontWeight },
    { stroke: "red", strokeStyle: "dotted", sloppiness: 0, route: "curved", headStart: true, headEnd: false, text: "middle label", fontSize: 26, fontWeight: "bold" },
  );
  const l2 = round.elements.find((e) => e.id === line.id)!;
  assert.deepEqual(
    { stroke: l2.stroke, strokeStyle: l2.strokeStyle, sloppiness: l2.sloppiness, route: l2.route, text: l2.text, fontSize: l2.fontSize },
    { stroke: "purple", strokeStyle: "dashed", sloppiness: 2, route: "orthogonal", text: "line text", fontSize: 14 },
  );
  assert.equal(round.elements.find((e) => e.id === text.id)!.stroke, "cyan");
});

test("connector routes generate direct, arched and orthogonal geometry with midpoints", () => {
  const scene = emptyDrawing();
  const straight = addLine(scene, { from: { x: 0, y: 0 }, to: { x: 300, y: 80 } });
  const curved = addArrow(scene, { from: { x: 0, y: 0 }, to: { x: 300, y: 80 }, route: "curved" });
  const elbow = addLine(scene, { from: { x: 0, y: 0 }, to: { x: 300, y: 80 }, route: "orthogonal" });
  const sp = connectorPoints(scene, straight);
  const cp = connectorPoints(scene, curved);
  const ep = connectorPoints(scene, elbow);
  assert.equal(sp.length, 2);
  assert.ok(cp.length >= 8, "curved route sampled");
  assert.ok(cp.some((p) => p[1] < -10), "arched route rises above the straight chord");
  assert.ok(ep.length >= 3);
  for (let i = 1; i < ep.length; i++) {
    assert.ok(ep[i - 1]![0] === ep[i]![0] || ep[i - 1]![1] === ep[i]![1], "elbow segments are horizontal or vertical");
  }
  const mid = connectorTextMidpoint(scene, curved);
  assert.ok(mid.x > 0 && mid.x < 300);
  const b = elementBounds(scene, curved);
  assert.ok(b.y < -10, "curved bounds include the arch");
  assert.ok(hitTest(scene, mid.x, mid.y, 30)?.id, "curved connector is hit-testable");
});

test("renderer applies palette colors, line styles, sloppiness, rounded corners, arrowheads, routes and connector text", () => {
  const palette = HIGHLIGHT_PALETTES.colorblind!;
  const scene = emptyDrawing();
  const rect = addShape(scene, "rect", { x: 40, y: 40, w: 160, h: 90, stroke: "blue", fill: "green", strokeStyle: "dashed", sloppiness: 2, rounded: true });
  setShapeText(scene, rect.id, "Rounded", { fontSize: 18 });
  addArrow(scene, { from: { x: 40, y: 200 }, to: { x: 340, y: 220 }, stroke: "red", strokeStyle: "dotted", route: "curved", headStart: true, headEnd: true, text: "Both ends", fontSize: 18 });
  addLine(scene, { from: { x: 40, y: 300 }, to: { x: 340, y: 300 }, stroke: "purple", strokeStyle: "dashed", route: "orthogonal", headEnd: true, headStart: false });
  const svg = renderDrawingSvg(scene, { palette, resolveLink: () => null });
  assert.match(svg, /stroke="#0072b2"/, "shape stroke uses colorblind blue");
  assert.ok(svg.includes(`fill="${resolveDrawingFill("green", palette)}"`), "shape fill uses lighter palette green");
  assert.match(svg, /class="drawing-sketch[^"]*"[^>]*stroke="#0072b2"[^>]*stroke-dasharray="8 6"/, "dashed shape path");
  assert.match(svg, /class="drawing-sketch[^"]*drawing-connector[^"]*"[^>]*stroke="#d55e00"[^>]*stroke-dasharray="1 8"/, "dotted arrow shaft");
  assert.match(svg, /fill="none" stroke="#0072b2" stroke-width="1.6"|rx="\d+(\.\d+)?"[^>]*fill="/, "rounded rect fill");
  assert.match(svg, /data-route="curved"/);
  assert.match(svg, /data-route="orthogonal"/);
  assert.match(svg, /data-arrow-head="start"/);
  assert.match(svg, /data-arrow-head="end"/);
  assert.match(svg, /class="drawing-connector-text"/);
  assert.match(svg, /Both ends/);
  assert.match(svg, /font-family="Architects Daughter, Segoe Print, Comic Sans MS, cursive"/);
  assert.match(svg, /stroke="#7570b3"[^>]*stroke-dasharray="8 6"/, "line uses colorblind purple dashed");
});

test("sloppiness has three visibly different levels while staying deterministic", () => {
  const deviations = [0, 1, 2].map((level) => {
    const scene = emptyDrawing();
    addShape(scene, "rect", { id: `el-slop-${level}`, x: 20, y: 20, w: 180, h: 100, sloppiness: level });
    const svg = renderDrawingSvg(scene, { resolveLink: () => null });
    const d = /<path class="drawing-sketch" d="([^"]+)"/.exec(svg)?.[1] ?? "";
    const pts = pathPoints(d);
    return Math.max(...pts.map(([px, py]) => Math.min(Math.abs(px - 20), Math.abs(px - 200), Math.abs(py - 20), Math.abs(py - 120))));
  });
  assert.ok(deviations[0]! < deviations[1]!, `clean < sketchy: ${deviations}`);
  assert.ok(deviations[1]! < deviations[2]!, `sketchy < loose: ${deviations}`);
});

test("UI moves properties into a left-side panel, keeps top bar tools-only and wires connector text editing", () => {
  assert.match(renderer, /drawing-properties-panel/);
  assert.match(renderer, /function renderDrawingProps|renderDrawingProps\(/);
  assert.match(renderer, /Stroke|stroke color|drawing-prop-label/);
  assert.match(renderer, /Fill/);
  assert.match(renderer, /highlightPaletteFor\(themeForSlot\(state\.theme, "drawing"\)\)/);
  assert.match(renderer, /resolveDrawingStroke|resolveDrawingFill/);
  assert.match(renderer, /sloppiness/);
  assert.match(renderer, /strokeStyle/);
  assert.match(renderer, /rounded/);
  assert.match(renderer, /headStart/);
  assert.match(renderer, /headEnd/);
  assert.match(renderer, /route/);
  assert.match(renderer, /type: "range"/);
  assert.match(renderer, /opacity/);
  assert.match(renderer, /DRAWING_STROKE_WIDTHS/);
  assert.match(renderer, /textAlign/);
  assert.match(renderer, /drawing-prop-align|Left|Center|Right/);
  assert.match(renderer, /editConnectorText\(/);
  assert.match(renderer, /dblclick|onCanvasDblClick/);
  const drawingFn = drawingBlock.slice(drawingBlock.indexOf("function renderDrawingBlock("));
  const topbar = /const toolBtns = new Map\(\);[\s\S]*?toolbar\.append\(el\("span", \{ class: "drawing-toolbar-spacer" \}\)/.exec(drawingFn)?.[0] ?? "";
  assert.ok(topbar, "found top toolbar construction");
  assert.doesNotMatch(topbar, /textSizeBtns|boldBtn|drawing-text-btn/, "properties are not in the top bar");
  assert.match(css, /\.drawing-properties-panel\s*\{[^}]*position:\s*absolute/);
  assert.match(css, /\.drawing-properties-panel\s*\{[^}]*left:/);
  assert.match(css, /\.drawing-prop-swatch/);
  assert.match(css, /\.drawing-prop-range\s*\{[^}]*width/);
  assert.match(guide, /opacity/i);
  assert.match(guide, /alignment|align/i);
  assert.match(adr, /opacity/i);
  assert.match(guide, /properties panel|Properties panel/);
  assert.match(guide, /sloppiness|slant/i);
  assert.match(guide, /dashed|dotted/);
  assert.match(guide, /rounded/i);
  assert.match(guide, /arrowhead/i);
  assert.match(guide, /arched|elbow/i);
  assert.match(adr, /properties panel/i);
});


test("elements support opacity, three stroke widths, transparent default fills and shape text alignment", () => {
  const scene = emptyDrawing();
  const rect = addShape(scene, "rect", { x: 10, y: 10, w: 160, h: 80, strokeWidth: 4, opacity: 0.45 });
  assert.equal(rect.fill, "transparent", "shape fill defaults to transparent");
  assert.equal(rect.opacity, 0.45);
  const arrow = addArrow(scene, { from: { x: 10, y: 120 }, to: { x: 200, y: 120 }, strokeWidth: 1.5, opacity: 0.3 });
  const text = addText(scene, { x: 10, y: 160, text: "Faded", opacity: 0.5 });
  const free = addFreehand(scene, { points: [[0, 0], [20, 10]], strokeWidth: 4, opacity: 0.2 });
  setShapeText(scene, rect.id, "Left aligned", { fontSize: 18, textAlign: "left" });
  assert.equal(shapeTextLayout(rect).textAlign, "left");
  const round = parseDrawingBlock(serializeDrawingBlock(scene))!;
  const r2 = round.elements.find((e) => e.id === rect.id)!;
  const a2 = round.elements.find((e) => e.id === arrow.id)!;
  const t2 = round.elements.find((e) => e.id === text.id)!;
  const f2 = round.elements.find((e) => e.id === free.id)!;
  assert.deepEqual(
    { strokeWidth: r2.strokeWidth, opacity: r2.opacity, fill: r2.fill, textAlign: r2.textAlign },
    { strokeWidth: 4, opacity: 0.45, fill: "transparent", textAlign: "left" },
  );
  assert.deepEqual({ strokeWidth: a2.strokeWidth, opacity: a2.opacity }, { strokeWidth: 1.5, opacity: 0.3 });
  assert.equal(t2.opacity, 0.5);
  assert.deepEqual({ strokeWidth: f2.strokeWidth, opacity: f2.opacity }, { strokeWidth: 4, opacity: 0.2 });
  // Center is the default and omitted for compact storage.
  const centered = addShape(scene, "rect", { x: 300, y: 20, w: 120, h: 60 });
  setShapeText(scene, centered.id, "Centered", { fontSize: 18 });
  const c2 = parseDrawingBlock(serializeDrawingBlock(scene))!.elements.find((e) => e.id === centered.id)!;
  assert.equal(c2.textAlign, undefined);
  assert.equal(shapeTextLayout(c2).textAlign, "center");

  const svg = renderDrawingSvg(round, { resolveLink: () => null });
  assert.match(svg, /class="drawing-opacity-group" opacity="0.45"|opacity="0.45"/);
  assert.match(svg, /stroke-width="4"/);
  assert.match(svg, /stroke-width="1.5"/);
  assert.match(svg, /text-anchor="start"[^>]*font-family="Architects Daughter/);
  const centeredSvg = renderDrawingSvg({ v: 1, type: "drawing", elements: [centered] }, { resolveLink: () => null });
  assert.match(centeredSvg, /text-anchor="middle"/);
  setShapeText(scene, centered.id, "Right aligned", { fontSize: 18, textAlign: "right" });
  const rightSvg = renderDrawingSvg({ v: 1, type: "drawing", elements: [centered] }, { resolveLink: () => null });
  assert.match(rightSvg, /text-anchor="end"/);
  assert.match(rightSvg, new RegExp(`<tspan x="${(centered.x || 0) + (centered.w || 0) - 10}"`));
});


test("shape fills are a substantially lighter tint than strokes for text contrast", () => {
  const cb = HIGHLIGHT_PALETTES.colorblind!;
  for (const id of ["blue", "purple", "red", "green"]) {
    const stroke = resolveDrawingStroke(id, cb);
    const fill = resolveDrawingFill(id, cb);
    assert.ok(contrastRatio(stroke, fill) >= 2.0, `${id} stroke/fill contrast: ${contrastRatio(stroke, fill)}`);
    assert.ok(ramps(fill) > ramps(stroke) + 200, `${id} fill is well lighter than stroke: ${stroke} -> ${fill}`);
  }
  const scene = emptyDrawing();
  const rect = addShape(scene, "rect", { x: 10, y: 10, w: 160, h: 80, stroke: "blue", fill: "blue" });
  setShapeText(scene, rect.id, "Readable", { fontSize: 22 });
  const svg = renderDrawingSvg(scene, { palette: HIGHLIGHT_PALETTES.default, ink: "#e6e8ee", background: "#12141a", resolveLink: () => null });
  const textFill = /<text class="drawing-shape-text"[^>]*fill="(#[0-9a-f]{6})"/.exec(svg)?.[1] || "";
  const fillHex = resolveDrawingFill("blue", HIGHLIGHT_PALETTES.default);
  assert.ok(textFill && contrastRatio(textFill, fillHex) >= 4.5, `shape text is readable on its fill: ${textFill} on ${fillHex} (${contrastRatio(textFill, fillHex)})`);
});

test("canvas background and default ink follow the active app theme", () => {
  assert.match(css, /\.drawing-canvas-wrap\s*\{[^}]*background:\s*var\(--bg\)/);
  assert.match(css, /\.drawing-svg\s*\{[^}]*background:\s*var\(--bg\)/);
  assert.match(css, /\.drawing-text-input\s*\{[^}]*background:\s*var\(--panel\)/);
  assert.match(renderer, /themeCssVars\(state\.theme, state\.fontOptions\)/);
  assert.match(renderer, /background:\s*[^,\n]*background/);
  assert.match(renderer, /ink:/);
  assert.match(renderer, /renderDrawingSvg\(scene, \{[\s\S]{0,260}background:/);
  assert.match(guide, /theme/i);
  assert.match(adr, /theme/i);

  const scene = emptyDrawing();
  addShape(scene, "rect", { x: 20, y: 20, w: 120, h: 60, stroke: "default", fill: "blue" });
  addArrow(scene, { from: { x: 20, y: 120 }, to: { x: 220, y: 120 }, text: "Edge" });
  const dark = renderDrawingSvg(scene, { palette: HIGHLIGHT_PALETTES.default, ink: "#e6e8ee", background: "#12141a", resolveLink: () => null });
  assert.match(dark, /stroke="#e6e8ee"/, "default stroke uses theme ink");
  assert.match(dark, /class="drawing-connector-text-bg"[^>]*fill="#12141a"/, "connector label mask uses theme canvas background");
  assert.match(dark, /fill="#e6e8ee"/, "text uses theme ink");
  const exported = renderDrawingSvg(scene, { exportMode: true, background: "#12141a", ink: "#e6e8ee", resolveLink: () => null });
  assert.match(exported, /<rect[^>]*fill="#12141a"/, "export background follows theme background");
  const light = renderDrawingSvg(scene, { palette: HIGHLIGHT_PALETTES.default, ink: "#4c4f69", background: "#eff1f5", resolveLink: () => null });
  assert.match(light, /stroke="#4c4f69"/, "default stroke uses light theme ink");
});
