import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  chooseSlideSettingsPlacement, rectsOverlap,
} from "../electron/renderer/slide-popover-model.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const slidesPages = readFileSync(new URL("../electron/renderer/features/slides-pages.ts", import.meta.url), "utf8");
const renderer = app + slidesPages;
const guide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");

const rect = (left: number, top: number, width: number, height: number) => ({ left, top, right: left + width, bottom: top + height, width, height });
const norm = (r: any) => ({ left: r.left, top: r.top, right: r.left + r.width, bottom: r.top + r.height, width: r.width, height: r.height });

test("slide settings placement stays to the left of a right-side preview pane", () => {
  const preview = rect(900, 100, 400, 320);
  const anchor = rect(1210, 112, 30, 28);
  const placement = chooseSlideSettingsPlacement({
    popover: { width: 360, height: 600 },
    anchor,
    preview,
    viewport: { width: 1400, height: 900 },
    gap: 12, margin: 12,
  });
  assert.equal(placement.placement, "left");
  const placed = norm({ left: placement.left, top: placement.top, width: 360, height: 600 });
  assert.equal(rectsOverlap(placed, preview), false, "popover does not cover the preview pane");
  assert.ok(placement.left + 360 <= 900 - 12 + 0.5, "right edge stops before preview gap");
  assert.ok(placement.left >= 12);
  assert.ok(placement.top >= 12 && placement.top + 600 <= 900 - 12);
  assert.ok(placement.maxHeight > 0);
});

test("slide settings placement moves below or above the preview when there is no horizontal room", () => {
  const preview = rect(300, 60, 580, 260);
  const placement = chooseSlideSettingsPlacement({
    popover: { width: 360, height: 500 },
    anchor: rect(820, 72, 30, 28),
    preview,
    viewport: { width: 900, height: 700 },
    gap: 12, margin: 12,
  });
  assert.equal(placement.placement, "below");
  assert.ok(placement.top >= preview.bottom + 12);
  assert.ok(placement.maxHeight <= 700 - 12 - placement.top + 1);
  const placed = norm({ left: placement.left, top: placement.top, width: 360, height: Math.min(500, placement.maxHeight) });
  assert.equal(rectsOverlap(placed, preview), false);

  const stacked = rect(20, 60, 960, 400);
  const below = chooseSlideSettingsPlacement({
    popover: { width: 360, height: 400 },
    anchor: rect(500, 482, 220, 30),
    preview: stacked,
    viewport: { width: 1000, height: 900 },
    gap: 12, margin: 12,
  });
  assert.equal(below.placement, "below");
  assert.ok(below.top >= stacked.bottom + 12);
  const placedStacked = norm({ left: below.left, top: below.top, width: 360, height: Math.min(400, below.maxHeight) });
  assert.equal(rectsOverlap(placedStacked, stacked), false);
});

test("slide settings placement falls back safely when there is no preview or no viewport", () => {
  const fallback = chooseSlideSettingsPlacement({
    popover: { width: 360, height: 400 },
    anchor: rect(100, 100, 30, 28),
    preview: null,
    viewport: { width: 1000, height: 800 },
    gap: 12, margin: 12,
  });
  assert.equal(fallback.placement, "floating");
  assert.ok(fallback.left >= 12 && fallback.left + 360 <= 1000 - 12);
  assert.ok(fallback.top >= 12);
  assert.equal(rectsOverlap(rect(0, 0, 10, 10), rect(5, 5, 10, 10)), true);
  assert.equal(rectsOverlap(rect(0, 0, 10, 10), rect(10, 0, 10, 10)), false);
});

test("slide settings popover uses collision-aware placement and live preview for ranges", () => {
  assert.match(renderer, /import \{[^}]*chooseSlideSettingsPlacement[^}]*\} from "\.\/slide-popover-model\.js"/);
  assert.match(renderer, /chooseSlideSettingsPlacement\(/);
  const pos = /function positionSlidesSettingsPopover\([\s\S]*?\n(?:  )?\}/.exec(renderer)?.[0] ?? "";
  assert.ok(pos, "found positionSlidesSettingsPopover");
  assert.match(pos, /data-slides-preview/);
  assert.match(pos, /chooseSlideSettingsPlacement\(/);
  assert.match(renderer, /previewSettingsCanvas/);
  assert.match(renderer, /oninput:[\s\S]{0,220}previewSettingsCanvas\(/);
  assert.match(guide, /not cover|never cover|outside the preview|beside the preview/i);
});
