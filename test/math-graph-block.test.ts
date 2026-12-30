import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import katex from "../electron/renderer/math.bundle.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const slidesPages = readFileSync(new URL("../electron/renderer/features/slides-pages.ts", import.meta.url), "utf8");
const editorCommands = readFileSync(new URL("../electron/renderer/features/editor-commands.ts", import.meta.url), "utf8");
const renderer = app + slidesPages + editorCommands;
const diagramBlocks = readFileSync(new URL("../electron/renderer/features/diagram-blocks.ts", import.meta.url), "utf8");
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0111-math-and-graphing-calculator-blocks.md", import.meta.url), "utf8");
const credits = readFileSync(new URL("../CREDITS.md", import.meta.url), "utf8");
const creditsData = readFileSync(new URL("../electron/renderer/credits-data.js", import.meta.url), "utf8");

test("bundled KaTeX renders math blocks to MathML without external assets", () => {
  const html = katex.renderToString("\\frac{a}{b} = \\sqrt{x}", { output: "mathml", displayMode: true, throwOnError: true });
  assert.match(html, /<math /);
  assert.match(html, /<mfrac>/);
  assert.match(html, /<msqrt>/);
  assert.doesNotMatch(html, /(?:src|href)=["']https?:/);
});

test("renderer wires math and graphing calculator blocks, slash commands, slides and styles", () => {
  for (const token of [
    "renderMathBlock", "renderGraphBlock", "renderMathPreview", "renderGraphPreview",
    "scheduleMathRender", "loadKatexLib", "math.bundle.js", "math-preview", "graph-preview",
    "Graphing calculator", "sampleGraph", "graphNiceTicks",
    "math-source-toggle", "graph-source-toggle", "source-hidden", "Show formula", "Hide formula",
  ]) {
    assert.ok((app + diagramBlocks).includes(token), `renderer includes ${token}`);
  }
  assert.match(renderer, /type: "__math"/);
  assert.match(renderer, /type: "__graph"/);
  assert.match(renderer, /b\.type = type === "__math" \? "math" : "graph"/);
  assert.match(renderer, /b\.type === "math"/);
  assert.match(renderer, /b\.type === "graph"/);
  assert.match(renderer, /scheduleMathRender\(host, b\.text \|\| "", true\)/);
  assert.match(renderer, /renderGraphPreview\(host, \{ text: b\.text \|\| "", __graphZoom: 1 \}\)/);
  assert.match(css, /\.math-block/);
  assert.match(css, /\.graph-svg\s*\{[^}]*width:\s*100%/);
  assert.match(css, /\.graph-axis-line/);
  assert.match(css, /\.math-source/);
  assert.match(css, /\.math-block\.source-hidden \.math-source/);
  assert.match(diagramBlocks, /block\.preview_only = block\.preview_only !== true/);
  assert.match(guide, /hide\/show formula toggle/i);
  assert.match(guide, /```math preview/);
  assert.match(guide, /## Math blocks/);
  assert.match(guide, /Graphing calculator/);
  assert.match(adr, /KaTeX/);
  assert.match(credits, /KaTeX/);
  assert.match(creditsData, /name: "KaTeX"/);
});
