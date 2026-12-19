import assert from "node:assert/strict";
import { test } from "node:test";
import { parseImageLine, formatImageLine, cropGeometry } from "../electron/renderer/image-block.js";

test("parses a plain image line", () => {
  const p = parseImageLine("![a.png](assets/ab/abc_a.png)");
  assert.deepEqual(p, { alt: "a.png", path: "assets/ab/abc_a.png", width: null, crop: null, fill: null });
});

test("parses width attribute", () => {
  const p = parseImageLine("![a.png](assets/ab/abc_a.png){width=320}");
  assert.equal(p?.width, 320);
  assert.equal(p?.crop, null);
});

test("parses crop attribute", () => {
  const p = parseImageLine("![a.png](assets/ab/abc_a.png){crop=0.1,0.2,0.3,0.4}");
  assert.deepEqual(p?.crop, [0.1, 0.2, 0.3, 0.4]);
  assert.equal(p?.width, null);
});

test("parses both attributes in any order", () => {
  const a = parseImageLine("![a](assets/ab/x.png){width=120 crop=0.100,0.000,0.000,0.000}");
  const b = parseImageLine("![a](assets/ab/x.png){crop=0.100,0.000,0.000,0.000 width=120}");
  assert.equal(a?.width, 120);
  assert.deepEqual(a?.crop, [0.1, 0, 0, 0]);
  assert.deepEqual(b, a);
});

test("rejects non-asset or malformed lines", () => {
  assert.equal(parseImageLine("![a](https://x/y.png)"), null);
  assert.equal(parseImageLine("hello ![a](assets/ab/x.png)"), null);
  assert.equal(parseImageLine("[a](assets/ab/x.png)"), null);
  assert.equal(parseImageLine(""), null);
});

test("format round-trips canonical lines", () => {
  const cases = [
    "![a.png](assets/ab/abc_a.png)",
    "![a.png](assets/ab/abc_a.png){width=320}",
    "![a.png](assets/ab/abc_a.png){crop=0.100,0.050,0.100,0.050}",
    "![a.png](assets/ab/abc_a.png){width=320 crop=0.100,0.050,0.100,0.050}",
  ];
  for (const line of cases) {
    const parsed = parseImageLine(line);
    assert.ok(parsed, line);
    assert.equal(formatImageLine(parsed), line);
  }
});

test("format omits default attributes and rounds crops to 3 decimals", () => {
  assert.equal(formatImageLine({ alt: "x", path: "assets/aa/x.png", width: null, crop: null }), "![x](assets/aa/x.png)");
  assert.equal(
    formatImageLine({ alt: "x", path: "assets/aa/x.png", width: 200, crop: [0, 0.12345, 0.5, 0] }),
    "![x](assets/aa/x.png){width=200 crop=0.000,0.123,0.500,0.000}",
  );
});

test("width clamps to >= 40 and integer", () => {
  assert.equal(formatImageLine({ alt: "x", path: "assets/aa/x.png", width: 10.7, crop: null }), "![x](assets/aa/x.png){width=40}");
});

test("crop geometry places source (l,t) at the viewport's top-left", () => {
  // 200x100 source, crop l=0.1 t=0.2 r=0.3 b=0.1 → visible 120x70
  const g = cropGeometry([0.1, 0.2, 0.3, 0.1], 200, 100);
  assert.equal(g.aspectRatio, `${200 * 0.6} / ${100 * 0.7}`);
  assert.ok(Math.abs(g.imgWidthPct - 100 / 0.6) < 1e-9);
  assert.ok(Math.abs(g.translateXPct - -10) < 1e-9);
  assert.ok(Math.abs(g.translateYPct - -20) < 1e-9);
  // px check at viewport width 300: imgW = 300/0.6 = 500; shift = -0.1*500 = -50 = -0.1*500 ✓
  const viewW = 300, imgW = (viewW * g.imgWidthPct) / 100;
  assert.ok(Math.abs((imgW * g.translateXPct) / 100 - -0.1 * imgW) < 1e-9);
});

test("fill=container round-trips and omits width", () => {
  const line = "![a.png](assets/ab/abc_a.png){fill=container}";
  const p = parseImageLine(line);
  assert.equal(p?.fill, "container");
  assert.equal(p?.width, null);
  assert.equal(formatImageLine({ alt: "a.png", path: "assets/ab/abc_a.png", width: 320, crop: null, fill: "container" }), line);
  const both = parseImageLine("![a](assets/ab/x.png){width=320 crop=0.100,0.000,0.000,0.000 fill=container}");
  assert.equal(both?.fill, "container");
  assert.equal(both?.width, 320);
});
