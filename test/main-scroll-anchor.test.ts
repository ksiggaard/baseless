import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { pickScrollAnchor, scrollTopForAnchor } from "../electron/renderer/main-scroll.js";

test("pickScrollAnchor chooses the first visible block row and records its viewport offset", () => {
  const rows = [
    { uid: "above", top: -80, bottom: -50 },
    { uid: "partial", top: -10, bottom: 20 },
    { uid: "middle", top: 60, bottom: 90 },
  ];
  assert.deepEqual(pickScrollAnchor(rows, 0, 200), { uid: "partial", offset: -10 });
  assert.equal(pickScrollAnchor(rows, 200, 400), null);
  assert.deepEqual(pickScrollAnchor([{ uid: 7, top: 0, bottom: 20 }], 5, 10), { uid: "7", offset: -5 });
  assert.equal(pickScrollAnchor(null, 0, 100), null);
});

test("scrollTopForAnchor keeps the anchor's offset when content above resizes", () => {
  // Charts collapsed on rerender: scroll could only reach 1296 and the anchor
  // was suddenly 210px lower in the viewport. After the chart loads, maxScroll
  // grows and the scroll is corrected back to the same anchor offset.
  assert.equal(scrollTopForAnchor({ scrollTop: 1296, currentOffset: 332, anchorOffset: 122, maxScroll: 2200 }), 1506);
  assert.equal(scrollTopForAnchor({ scrollTop: 1500, currentOffset: 122, anchorOffset: 122, maxScroll: 2200 }), 1500);
  // Clamp to the scrollable range and never go negative.
  assert.equal(scrollTopForAnchor({ scrollTop: 1296, currentOffset: 332, anchorOffset: 122, maxScroll: 1296 }), 1296);
  assert.equal(scrollTopForAnchor({ scrollTop: 0, currentOffset: 0, anchorOffset: 80, maxScroll: 500 }), 0);
  assert.equal(scrollTopForAnchor({ scrollTop: 100, currentOffset: 50, anchorOffset: 100, maxScroll: 500 }), 50);
});

test("rerenderMain restores block-anchored scroll after async layout changes", () => {
  const appShell = readFileSync(new URL("../electron/renderer/features/app-shell.ts", import.meta.url), "utf8");
  assert.match(appShell, /import \{ pickScrollAnchor, scrollTopForAnchor \} from "\.\.\/main-scroll\.js"/);
  assert.match(appShell, /function captureMainScrollAnchor\(/);
  assert.match(appShell, /function restoreMainScroll\(/);
  const rerender = /function rerenderMain\(\)[\s\S]*?\n  \}/.exec(appShell)?.[0] ?? "";
  assert.ok(rerender, "found rerenderMain");
  assert.match(rerender, /captureMainScrollAnchor\(old\)/);
  assert.match(rerender, /restoreMainScroll\(fresh, scroll, anchor\)/);
  const restore = /function restoreMainScroll\([^)]*\)[\s\S]*?\n  \}/.exec(appShell)?.[0] ?? "";
  assert.match(restore, /new ResizeObserver/);
  assert.match(restore, /requestAnimationFrame/);
  assert.match(restore, /wheel/);
  assert.match(restore, /touchmove/);
  assert.match(restore, /scrollTopForAnchor\(/);
});
