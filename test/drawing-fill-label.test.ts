import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { emptyDrawing, addShape, addArrow, addLine } from "../electron/renderer/drawing-model.js";
import { renderDrawingSvg } from "../electron/renderer/drawing-svg.js";

const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0037-drawing-blocks.md", import.meta.url), "utf8");

test("shape fills are always slightly transparent and transparent fills remain possible", () => {
  const scene = emptyDrawing();
  addShape(scene, "rect", { x: 10, y: 10, w: 100, h: 60, fill: "blue" });
  addShape(scene, "ellipse", { x: 150, y: 10, w: 80, h: 60, fill: "green" });
  addShape(scene, "diamond", { x: 260, y: 10, w: 80, h: 60, fill: "red" });
  const none = addShape(scene, "rect", { x: 360, y: 10, w: 80, h: 60 });
  const svg = renderDrawingSvg(scene, { ink: "#111111", background: "#ffffff", resolveLink: () => null });
  const fills = [...svg.matchAll(/<(?:rect|ellipse|polygon)[^>]*fill="#[0-9a-f]{6}"[^>]*fill-opacity="0\.55"/gi)];
  assert.equal(fills.length, 3, "all three colored shape fills are 55% opaque");
  const noneGroup = new RegExp(`<g data-element-id="${none.id}"[^>]*>([\\s\\S]*?)<\\/g>`).exec(svg)?.[1] ?? "";
  assert.doesNotMatch(noneGroup, /fill-opacity="0\.55"/, "default transparent fill has no fill shape");
});

test("connector labels mask the line behind them and are visible in the inline editor", () => {
  const scene = emptyDrawing();
  addArrow(scene, { from: { x: 20, y: 100 }, to: { x: 260, y: 100 }, text: "Label here", fontSize: 18 });
  addLine(scene, { from: { x: 20, y: 180 }, to: { x: 260, y: 180 }, text: "Line label", fontSize: 18 });
  const svg = renderDrawingSvg(scene, { ink: "#111111", background: "#ffffff", resolveLink: () => null });
  const mask = /class="drawing-connector-text-bg"[^>]*fill="#ffffff"/;
  assert.match(svg, mask);
  assert.match(svg, /<rect class="drawing-connector-text-bg"[^>]*fill="#ffffff"[^>]*\/><text class="drawing-connector-text"/);
  assert.doesNotMatch(svg, /class="drawing-connector-text"[^>]*stroke="#ffffff"/, "no glyph halo needed once the line is masked");
  const inputRule = /\.drawing-connector-text-input\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
  assert.ok(inputRule, "connector text input CSS exists");
  assert.match(inputRule, /background:\s*var\(--drawing-bg/);
  assert.match(inputRule, /color:\s*var\(--drawing-ink/);
  assert.match(inputRule, /-webkit-text-fill-color:\s*var\(--drawing-ink/);
  assert.doesNotMatch(inputRule, /color:\s*transparent/);
  assert.match(guide, /55%|semi[- ]transparent|slightly transparent/i);
  assert.match(guide, /mask|hidden behind|behind the label/i);
  assert.match(adr, /fill-opacity|semi[- ]transparent|55%/i);
});
