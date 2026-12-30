import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { horizontalDragScrollVelocity, BOARD_DRAG_SCROLL_EDGE, BOARD_DRAG_SCROLL_MAX_SPEED } from "../electron/renderer/drag-autoscroll.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/03-databases.md", import.meta.url), "utf8");

test("horizontalDragScrollVelocity scrolls towards the nearest edge with a speed ramp", () => {
  const rect = { left: 100, right: 700 };
  assert.equal(horizontalDragScrollVelocity(400, rect), 0, "center does not scroll");
  assert.ok(horizontalDragScrollVelocity(110, rect) < 0, "left edge scrolls left");
  assert.ok(horizontalDragScrollVelocity(690, rect) > 0, "right edge scrolls right");
  assert.equal(horizontalDragScrollVelocity(100, rect), -BOARD_DRAG_SCROLL_MAX_SPEED);
  assert.equal(horizontalDragScrollVelocity(700, rect), BOARD_DRAG_SCROLL_MAX_SPEED);
  assert.equal(horizontalDragScrollVelocity(700 - BOARD_DRAG_SCROLL_EDGE / 2, rect), Math.round(BOARD_DRAG_SCROLL_MAX_SPEED / 2));
  assert.equal(horizontalDragScrollVelocity(50, rect), -BOARD_DRAG_SCROLL_MAX_SPEED, "outside the edge still scrolls at max speed");
  assert.equal(horizontalDragScrollVelocity(NaN, rect), 0);
  assert.equal(horizontalDragScrollVelocity(300, null), 0);
});

test("dragging a board card over the gradient or arrow starts continuous horizontal scrolling", () => {
  assert.match(app, /import \{[^}]*horizontalDragScrollVelocity[^}]*\} from "\.\/drag-autoscroll\.js"/);
  assert.match(app, /function startBoardDragAutoScroll\(/);
  assert.match(app, /function stopBoardDragAutoScroll\(/);
  assert.match(app, /document\.body\.classList\.add\("dragging-board-card"\)/);
  assert.match(app, /document\.body\.classList\.remove\("dragging-board-card"\)/);
  assert.match(app, /state\.onDragOver = \(e\) => \{ state\.x = e\.clientX; \};/);
  assert.match(app, /document\.addEventListener\("dragover", state\.onDragOver, true\)/);
  assert.match(app, /scroll\.scrollLeft\s*=/);
  assert.match(app, /state\.onDragEnd = \(\) => stopBoardDragAutoScroll\(\)/);
  assert.match(app, /document\.addEventListener\("dragend", state\.onDragEnd, true\)/);
  assert.match(css, /\.dragging-board-card \.db-scroll-btn[^{]*\{[^}]*pointer-events:\s*none/);
});

test("guide explains dragging board cards to the edge to scroll", () => {
  assert.match(guide, /board/i);
  assert.match(guide, /drag.*edge|edge.*scroll/i);
});
