import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeViewOptions, viewClasses, DENSITIES, FONTS, densityLabel, fontLabel } from "../electron/renderer/view-options.js";

test("defaults: normal density, sans font, toc on", () => {
  assert.deepEqual(normalizeViewOptions({}), { density: "normal", font: "sans", toc: true });
  assert.deepEqual(normalizeViewOptions(null), { density: "normal", font: "sans", toc: true });
});

test("reads and validates stored values", () => {
  assert.deepEqual(normalizeViewOptions({ density: "compact", font: "serif", toc: false }), { density: "compact", font: "serif", toc: false });
  assert.deepEqual(normalizeViewOptions({ density: "bogus", font: "comic", toc: "no" }), { density: "normal", font: "sans", toc: true });
  assert.deepEqual(normalizeViewOptions({ density: "comfy", font: "mono", toc: 0 }), { density: "comfy", font: "mono", toc: false });
});

test("option lists and labels", () => {
  assert.deepEqual(DENSITIES.map((d: any) => d.value), ["compact", "normal", "comfy"]);
  assert.deepEqual(DENSITIES.map((d: any) => d.label), ["Compact", "Normal", "Comfy"]);
  assert.deepEqual(FONTS.map((f: any) => f.value), ["sans", "serif", "mono"]);
  assert.deepEqual(FONTS.map((f: any) => f.label), ["Sans Serif", "Serif", "Monospace"]);
  assert.equal(densityLabel("comfy"), "Comfy");
  assert.equal(fontLabel("mono"), "Monospace");
});

test("viewClasses returns the CSS classes to put on main", () => {
  assert.deepEqual(viewClasses({ density: "comfy", font: "serif", toc: true }), ["density-comfy", "font-serif"]);
  assert.deepEqual(viewClasses({ density: "compact", font: "mono", toc: false }), ["density-compact", "font-mono", "toc-hidden"]);
  // tolerant of raw/un-normalized input
  assert.deepEqual(viewClasses({}), ["density-normal", "font-sans"]);
});
