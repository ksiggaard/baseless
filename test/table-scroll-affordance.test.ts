import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { scrollAffordanceState } from "../electron/renderer/scroll-affordance.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");

test("scrollAffordanceState reports scrollable sides", () => {
  assert.deepEqual(scrollAffordanceState({ scrollLeft: 0, clientWidth: 400, scrollWidth: 400 }), { left: false, right: false });
  assert.deepEqual(scrollAffordanceState({ scrollLeft: 0, clientWidth: 400, scrollWidth: 700 }), { left: false, right: true });
  assert.deepEqual(scrollAffordanceState({ scrollLeft: 120, clientWidth: 400, scrollWidth: 700 }), { left: true, right: true });
  assert.deepEqual(scrollAffordanceState({ scrollLeft: 300, clientWidth: 400, scrollWidth: 700 }), { left: true, right: false });
  assert.deepEqual(scrollAffordanceState({ scrollLeft: 0, clientWidth: 0, scrollWidth: 0 }), { left: false, right: false });
});

test("database tables get left/right scroll fades and clickable arrows", () => {
  assert.match(app, /import \{[^}]*scrollAffordanceState[^}]*\} from "\.\/scroll-affordance\.js"/);
  assert.match(app, /class: "db-scroll-area"/);
  assert.match(app, /`db-scroll-btn \$\{side\} mi`/);
  assert.match(app, /arrow\("left"\)/);
  assert.match(app, /arrow\("right"\)/);
  assert.match(app, /scrollAffordanceState\(/);
  assert.match(app, /scrollBy\(/);
  assert.match(css, /\.db-scroll-area\s*\{[^}]*position:\s*relative/);
  assert.match(css, /\.db-scroll-area::before\s*\{[^}]*linear-gradient\(to right/);
  assert.match(css, /\.db-scroll-area::after\s*\{[^}]*linear-gradient\(to left/);
  assert.match(css, /\.db-scroll-area\.can-scroll-left::before/);
  assert.match(css, /\.db-scroll-area\.can-scroll-right::after/);
  assert.match(css, /\.db-scroll-area\.can-scroll-left \.db-scroll-btn\.left/);
  assert.match(css, /\.db-scroll-area\.can-scroll-right \.db-scroll-btn\.right/);
});
