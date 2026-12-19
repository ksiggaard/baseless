import assert from "node:assert/strict";
import { test } from "node:test";
import { parsePlace, formatPlace, parseCoords, formatCoords, clampLat, clampLng, tileFor, tileView, metersPerPixel } from "../electron/renderer/place.js";

test("parsePlace reads 'lat,lng' and 'Label @ lat,lng' strings", () => {
  assert.deepEqual(parsePlace("55.6761,12.5683"), { lat: 55.6761, lng: 12.5683, label: "" });
  assert.deepEqual(parsePlace("Café @ 55.6761, 12.5683"), { lat: 55.6761, lng: 12.5683, label: "Café" });
  assert.deepEqual(parsePlace("  -33.9 , 151.2 "), { lat: -33.9, lng: 151.2, label: "" });
  assert.equal(parsePlace("nope"), null);
  assert.equal(parsePlace(""), null);
  assert.equal(parsePlace(null), null);
  assert.equal(parsePlace("91, 10"), null, "lat out of range");
  assert.equal(parsePlace("10, 181"), null, "lng out of range");
});

test("formatPlace keeps the label and rounds coordinates", () => {
  assert.equal(formatPlace({ lat: 55.6761234, lng: 12.5683456, label: "Café" }), "Café @ 55.67612,12.56835");
  assert.equal(formatPlace({ lat: 55.6761234, lng: 12.5683456, label: "" }), "55.67612,12.56835");
  assert.equal(formatPlace(null), "");
  // round-trip
  const v = formatPlace({ lat: 55.67612, lng: 12.56835, label: "Home @ work" });
  const p = parsePlace(v);
  assert.equal(p?.label, "Home @ work");
  assert.equal(p?.lat, 55.67612);
});

test("parseCoords accepts typed coordinates in common forms", () => {
  assert.deepEqual(parseCoords("55.67, 12.56"), { lat: 55.67, lng: 12.56, label: "" });
  assert.deepEqual(parseCoords("55.67 12.56"), { lat: 55.67, lng: 12.56, label: "" });
  assert.deepEqual(parseCoords("55.67;-12.56"), { lat: 55.67, lng: -12.56, label: "" });
  assert.deepEqual(parseCoords("N55.67 E012.56"), { lat: 55.67, lng: 12.56, label: "" });
  assert.deepEqual(parseCoords("55°40'34.0\"N 12°34'06.0\"E"), { lat: 55.676111, lng: 12.568333, label: "" });
  assert.equal(parseCoords("hello"), null);
  assert.equal(parseCoords("95, 10"), null);
  assert.equal(formatCoords({ lat: 55.6761, lng: 12.5683, label: "" }), "55.6761, 12.5683");
});

test("clamping", () => {
  assert.equal(clampLat(95), 85.05112878);
  assert.equal(clampLat(-95), -85.05112878);
  assert.equal(clampLng(190), -170);
  assert.equal(clampLng(-190), 170);
});

test("slippy-map tile math", () => {
  // z0: one tile
  assert.deepEqual(tileFor(0, 0, 0), { x: 0, y: 0, z: 0 });
  // equator/prime meridian at z1 → x=1,y=1
  assert.deepEqual(tileFor(0, 0, 1), { x: 1, y: 1, z: 1 });
  // Copenhagen (55.6761, 12.5683) at z10: known tile
  const t = tileFor(55.6761, 12.5683, 10);
  assert.equal(t.z, 10);
  assert.ok(t.x >= 500 && t.x <= 560, `x=${t.x}`);
  assert.ok(t.y >= 270 && t.y <= 320, `y=${t.y}`);
  // tileView covers a 512x512 viewport around the center
  const g = tileView(55.6761, 12.5683, 10, 512, 512);
  assert.ok(g.tiles.length >= 9, `${g.tiles.length}`);
  assert.ok(g.tiles.every((q: any) => q.z === 10 && q.x >= 0 && q.y >= 0));
  assert.ok(metersPerPixel(0, 55.6761) > metersPerPixel(10, 55.6761), "zooming in = fewer meters per px");
});
