import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  MAX_ZOOM,
  MIN_ZOOM,
  nextZoomFactor,
  normalizeZoomFactor,
  readZoomFactor,
  writeZoomFactor,
  zoomAction,
} from "../electron/zoom.js";

const input = (over: Record<string, unknown> = {}) => ({
  type: "keyDown",
  key: "=",
  code: "Equal",
  control: false,
  meta: false,
  alt: false,
  shift: false,
  ...over,
});

test("zoomAction recognizes in/out/reset shortcuts with the platform primary modifier", () => {
  assert.equal(zoomAction(input({ key: "=", code: "Equal", control: true }), "linux"), "in");
  assert.equal(zoomAction(input({ key: "+", code: "Equal", control: true, shift: true }), "linux"), "in");
  assert.equal(zoomAction(input({ key: "-", code: "Minus", control: true }), "linux"), "out");
  assert.equal(zoomAction(input({ key: "_", code: "Minus", control: true, shift: true }), "linux"), "out");
  assert.equal(zoomAction(input({ key: "0", code: "Digit0", control: true }), "linux"), "reset");
  assert.equal(zoomAction(input({ key: "=", code: "Equal", meta: true }), "darwin"), "in");
  assert.equal(zoomAction(input({ key: "-", code: "Minus", meta: true }), "darwin"), "out");
  assert.equal(zoomAction(input({ key: "0", code: "Digit0", meta: true }), "darwin"), "reset");
});

test("zoomAction ignores releases, other keys, missing modifiers and Alt combinations", () => {
  assert.equal(zoomAction(input({ type: "keyUp", control: true }), "linux"), null);
  assert.equal(zoomAction(input({ key: "1", control: true }), "linux"), null);
  assert.equal(zoomAction(input({ control: false }), "linux"), null);
  assert.equal(zoomAction(input({ control: true, alt: true }), "linux"), null);
  assert.equal(zoomAction(input({ control: true }), "darwin"), null);
  assert.equal(zoomAction(input({ meta: true }), "linux"), null);
});

test("nextZoomFactor steps through standard levels and clamps at the limits", () => {
  assert.equal(nextZoomFactor(1, "in"), 1.1);
  assert.equal(nextZoomFactor(1, "out"), 0.9);
  assert.equal(nextZoomFactor(1.5, "reset"), 1);
  assert.equal(nextZoomFactor(0.85, "in"), 0.9);
  assert.equal(nextZoomFactor(0.85, "out"), 0.8);
  assert.equal(nextZoomFactor(MAX_ZOOM, "in"), MAX_ZOOM);
  assert.equal(nextZoomFactor(MIN_ZOOM, "out"), MIN_ZOOM);
});

test("zoom factor persistence defaults on missing/corrupt files and round-trips clamped factors", () => {
  const dir = mkdtempSync(join(tmpdir(), "zoom-prefs-"));
  const file = join(dir, "zoom.json");
  assert.equal(readZoomFactor(file), 1);
  assert.equal(writeZoomFactor(file, 1.25), 1.25);
  assert.equal(readZoomFactor(file), 1.25);
  const corrupt = join(dir, "corrupt.json");
  writeFileSync(corrupt, "{oops");
  assert.equal(readZoomFactor(corrupt), 1);
  assert.equal(normalizeZoomFactor(99), MAX_ZOOM);
  assert.equal(normalizeZoomFactor(0.01), MIN_ZOOM);
  assert.equal(normalizeZoomFactor("nope"), 1);
  assert.equal(writeZoomFactor(file, 9), MAX_ZOOM);
  assert.equal(readZoomFactor(file), MAX_ZOOM);
});
