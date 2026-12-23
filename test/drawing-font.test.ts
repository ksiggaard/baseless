import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, statSync } from "node:fs";
import { emptyDrawing, addShape, addText, addLink, setShapeText } from "../electron/renderer/drawing-model.js";
import { renderDrawingSvg } from "../electron/renderer/drawing-svg.js";
import { DRAWING_FONT_CSS } from "../electron/renderer/drawing-font.js";
import { creditItems } from "../electron/renderer/credits-data.js";

const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0037-drawing-blocks.md", import.meta.url), "utf8");
const creditsMd = readFileSync(new URL("../CREDITS.md", import.meta.url), "utf8");

test("Architects Daughter is embedded locally with its SIL OFL license and attribution", () => {
  const latin = new URL("../electron/assets/fonts/architects-daughter-latin.woff2", import.meta.url);
  const latinExt = new URL("../electron/assets/fonts/architects-daughter-latin-ext.woff2", import.meta.url);
  assert.ok(statSync(latin).size > 1000);
  assert.ok(statSync(latinExt).size > 1000);
  assert.equal(readFileSync(latin).subarray(0, 4).toString("ascii"), "wOF2");
  const ofl = readFileSync(new URL("../electron/assets/fonts/ArchitectsDaughter-OFL.txt", import.meta.url), "utf8");
  assert.match(ofl, /SIL OPEN FONT LICENSE Version 1\.1/);
  assert.match(ofl, /Copyright \(c\) 2010, Kimberly Geswein/);
  assert.match(css, /@font-face\s*\{[^}]*font-family:\s*["']Architects Daughter["'][^}]*url\(["']?\.\.\/assets\/fonts\/architects-daughter-latin\.woff2["']?\)\s*format\(["']woff2["']\)/);
  const credit = creditItems().find((i) => /architects daughter/i.test(i.name));
  assert.ok(credit, "credits-data includes Architects Daughter");
  assert.match(credit!.license, /OFL/i);
  assert.match(credit!.copyright || "", /Kimberly Geswein/);
  assert.match(creditsMd, /Architects Daughter/);
  assert.match(creditsMd, /OFL/);
  assert.match(DRAWING_FONT_CSS, /@font-face/);
  assert.match(DRAWING_FONT_CSS, /data:font\/woff2;base64,/);
  assert.match(DRAWING_FONT_CSS, /Architects Daughter/);
});

test("drawing text and shape text use Architects Daughter and SVG export embeds the font", () => {
  const scene = emptyDrawing();
  const shape = addShape(scene, "rect", { x: 20, y: 20, w: 180, h: 80 });
  setShapeText(scene, shape.id, "Shape label", { fontSize: 18 });
  addText(scene, { x: 40, y: 150, text: "Separate text", fontSize: 20 });
  addLink(scene, { x: 40, y: 220, kind: "page", target: "DOC-1", label: "Linked" });
  const svg = renderDrawingSvg(scene, { resolveLink: () => ({ title: "Linked page" }) });
  const matches = svg.match(/font-family="Architects Daughter, Segoe Print, Comic Sans MS, cursive"/g) || [];
  assert.ok(matches.length >= 3, `shape text, text and link title use the hand font: ${matches.length}`);
  const exported = renderDrawingSvg(scene, { exportMode: true, resolveLink: () => ({ title: "Linked page" }) });
  assert.match(exported, /<style[^>]*>[\s\S]*@font-face[\s\S]*Architects Daughter[\s\S]*data:font\/woff2;base64,/);
  assert.match(exported, /font-family="Architects Daughter, Segoe Print, Comic Sans MS, cursive"/);
  assert.match(guide, /Architects Daughter/);
  assert.match(guide, /OFL|Open Font License|Credits/i);
  assert.match(adr, /Architects Daughter/);
});
