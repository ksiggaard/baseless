import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeViewOptions, viewClasses, DENSITIES, FONTS, densityLabel, fontLabel } from "../electron/renderer/view-options.js";

test("defaults: normal density, sans font, toc on", () => {
  assert.deepEqual(normalizeViewOptions({}), { density: "normal", font: "sans", toc: true, maxWidth: null, rowLimit: null });
  assert.deepEqual(normalizeViewOptions(null), { density: "normal", font: "sans", toc: true, maxWidth: null, rowLimit: null });
});

test("reads and validates stored values", () => {
  assert.deepEqual(normalizeViewOptions({ density: "compact", font: "serif", toc: false }), { density: "compact", font: "serif", toc: false, maxWidth: null, rowLimit: null });
  assert.deepEqual(normalizeViewOptions({ density: "bogus", font: "comic", toc: "no" }), { density: "normal", font: "sans", toc: true, maxWidth: null, rowLimit: null });
  assert.deepEqual(normalizeViewOptions({ density: "comfy", font: "mono", toc: 0 }), { density: "comfy", font: "mono", toc: false, maxWidth: null, rowLimit: null });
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

import { MAX_WIDTH_MIN, containerMaxWidth, validateMaxWidth } from "../electron/renderer/view-options.js";
test("normalizeViewOptions carries maxWidth with validation", () => {
  assert.equal(normalizeViewOptions({}).maxWidth, null);
  assert.equal(normalizeViewOptions({ max_width: 1200 }).maxWidth, 1200);
  assert.equal(normalizeViewOptions({ maxWidth: 1000 }).maxWidth, 1000);
  assert.equal(normalizeViewOptions({ max_width: 50 }).maxWidth, null, "too small ignored");
  assert.equal(normalizeViewOptions({ max_width: 99999 }).maxWidth, 99999, "no arbitrary upper cap");
  assert.equal(MAX_WIDTH_MIN, 320);
});

test("containerMaxWidth: page default 920, full width none, custom max_width; database default none", () => {
  assert.equal(containerMaxWidth("page", {}), 920);
  assert.equal(containerMaxWidth("page", {}, true), null, "full width → no max");
  assert.equal(containerMaxWidth("page", { max_width: 1200 }), 1200);
  assert.equal(containerMaxWidth("page", { max_width: 1200 }, true), null, "full_width overrides custom");
  assert.equal(containerMaxWidth("database", {}), null, "databases default full width");
  assert.equal(containerMaxWidth("database", { max_width: 1100 }), null, "databases are always full width (no max width)");
});


test("validateMaxWidth enforces rules before apply (empty = default, min width, numbers only)", () => {
  assert.deepEqual(validateMaxWidth(""), { ok: true, value: null, error: null });
  assert.deepEqual(validateMaxWidth("  "), { ok: true, value: null, error: null });
  assert.deepEqual(validateMaxWidth("1200"), { ok: true, value:1200, error: null });
  assert.deepEqual(validateMaxWidth(8000), { ok: true, value: 8000, error: null }, "no upper limit");
  assert.equal(validateMaxWidth("100").ok, false);
  assert.equal(validateMaxWidth("0").ok, false);
  assert.equal(validateMaxWidth("-20").ok, false);
  assert.equal(validateMaxWidth("abc").ok, false);
  assert.deepEqual(validateMaxWidth("1200.5"), { ok: true, value: 1201, error: null });
  assert.ok(validateMaxWidth("100").error?.includes("320"), "error mentions the minimum");
  assert.ok((validateMaxWidth("abc").error?.length ?? 0) > 0);
});

test("normalizeViewOptions carries rowLimit (positive integer or null)", () => {
  assert.equal(normalizeViewOptions({}).rowLimit, null);
  assert.equal(normalizeViewOptions({ row_limit: 50 }).rowLimit, 50);
  assert.equal(normalizeViewOptions({ row_limit: 200 }).rowLimit, 200);
  assert.equal(normalizeViewOptions({ row_limit: null }).rowLimit, null);
  assert.equal(normalizeViewOptions({ row_limit: 0 }).rowLimit, null, "zero means unlimited");
  assert.equal(normalizeViewOptions({ row_limit: -3 }).rowLimit, null);
  assert.equal(normalizeViewOptions({ row_limit: 12.5 }).rowLimit, null);
});
