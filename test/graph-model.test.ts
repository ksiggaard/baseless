import assert from "node:assert/strict";
import { test } from "node:test";
import {
  compileGraphExpression,
  evaluateGraphExpression,
  parseGraphSource,
  sampleGraph,
  graphNiceTicks,
  graphZoomWindow,
} from "../electron/renderer/graph-model.js";

test("graph expressions support arithmetic, powers, functions, constants and implicit multiplication", () => {
  const evalAt = (expr: string, x: number) => evaluateGraphExpression(compileGraphExpression(expr), x);
  assert.equal(evalAt("x^2 + 2x + 1", 3), 16);
  assert.equal(evalAt("2(x - 1)(x + 2)", 3), 20);
  assert.ok(Math.abs(evalAt("-x^2", 3) + 9) < 1e-9, "unary minus applies after power");
  assert.ok(Math.abs(evalAt("2^3^2", 0) - 512) < 1e-9, "powers are right-associative");
  assert.ok(Math.abs(evalAt("sin(pi/2)", 0) - 1) < 1e-9);
  assert.ok(Math.abs(evalAt("cos(0) + ln(e)", 0) - 2) < 1e-9);
  assert.ok(Math.abs(evalAt("sqrt(abs(-16))", 0) - 4) < 1e-9);
  assert.equal(evalAt("log(1000)", 0), 3);
  assert.equal(evalAt("max(2, 7)", 0), 7);
  assert.equal(evalAt("mod(7, 3)", 0), 1);
});

test("compileGraphExpression reports syntax errors without throwing", () => {
  const bad = compileGraphExpression("x + ");
  assert.match(bad.error || "", /unexpected|expected/i);
  assert.ok(Number.isNaN(evaluateGraphExpression(bad, 2)));
  assert.match(compileGraphExpression("nope(x)").error || "", /unknown|x/i);
});

test("parseGraphSource reads expressions comments and calculator window settings", () => {
  const parsed = parseGraphSource("# comment\ny = sin(x)\ny2 = x^2 - 2\nxmin = -6\nxmax = 6\nymin=-4\nymax=4\ngrid=off\n");
  assert.equal(parsed.expressions.length, 2);
  assert.equal(parsed.expressions[0]!.source, "y = sin(x)");
  assert.equal(parsed.expressions[0]!.rhs, "sin(x)");
  assert.equal(parsed.expressions[1]!.rhs, "x^2 - 2");
  assert.deepEqual(parsed.window, { xmin: -6, xmax: 6, ymin: -4, ymax: 4 });
  assert.equal(parsed.grid, false);
  assert.deepEqual(parsed.errors, []);
  assert.deepEqual(parseGraphSource("").window, { xmin: -10, xmax: 10, ymin: -10, ymax: 10 });
});

test("parseGraphSource rejects bad windows and non-y equations cleanly", () => {
  const parsed = parseGraphSource("x = 2\ny = x\nxmax = -20\ny = x + 1");
  assert.ok(parsed.errors.length >= 2, JSON.stringify(parsed.errors));
  assert.ok(parsed.errors.some((e: string) => /y =/i.test(e)));
  assert.ok(parsed.errors.some((e: string) => /xmin/i.test(e)));
  assert.equal(parsed.expressions.length, 2);
  assert.equal(parsed.expressions[0]!.rhs, "x");
  assert.equal(parsed.expressions[1]!.rhs, "x + 1");
});

test("sampleGraph samples curves, splits discontinuities and supports zoom/reset windows", () => {
  const s = sampleGraph("y = 1/x\nxmin=-2\nxmax=2\nymin=-2\nymax=2", { samples: 80 });
  assert.equal(s.ok, true);
  assert.equal(s.curves.length, 1);
  assert.ok(s.curves[0]!.segments.length >= 2, "1/x splits around x=0");
  assert.ok(s.curves[0]!.segments.every((seg: any[]) => seg.length > 1));
  assert.ok(s.curves[0]!.segments.every((seg: any[]) => seg.every((p: any) => Number.isFinite(p.x) && Number.isFinite(p.y))));
  const zoomed = graphZoomWindow({ xmin: -10, xmax: 10, ymin: -10, ymax: 10 }, 2);
  assert.deepEqual(zoomed, { xmin: -5, xmax: 5, ymin: -5, ymax: 5 });
  assert.deepEqual(graphZoomWindow(zoomed, 0.5), { xmin: -10, xmax: 10, ymin: -10, ymax: 10 });
  assert.deepEqual(graphNiceTicks(-10, 10, 8), [-10, -5, 0, 5, 10]);
});
