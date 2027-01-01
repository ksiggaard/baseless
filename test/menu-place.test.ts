import assert from "node:assert/strict";
import { test } from "node:test";
import { placeMenu, clampAxis, fitMenuInViewport, MENU_MARGIN } from "../electron/renderer/menu-place.js";

const W: number = 1000, H: number = 600;

test("placeMenu opens below the pointer when it fits and clamps to the left/top margin", () => {
  assert.deepEqual(placeMenu(100, 100, 190, 200, { vw: W, vh: H }), { left: 100, top: 100, placement: "below" });
  assert.deepEqual(placeMenu(-50, -20, 190, 200, { vw: W, vh: H }), { left: MENU_MARGIN, top: MENU_MARGIN, placement: "below" });
});

test("placeMenu flips upward when the menu would go past the bottom edge", () => {
  // e.g. the block menu opened from the bottom-right context near the window bottom
  const p = placeMenu(300, 520, 190, 300, { vw: W, vh: H, anchorBottom: 520 });
  assert.equal(p.placement, "above");
  assert.equal(p.top, 520 - 300);
  assert.ok(p.top >= MENU_MARGIN && p.top + 300 <= H - MENU_MARGIN);
});

test("placeMenu flips to the left edge when it would go past the right edge (submenus)", () => {
  const p = placeMenu(900, 100, 190, 200, { vw: W, vh: H, gap: 4 });
  assert.equal(p.left, 900 - 190 - 4, "opens to the left of its origin");
  assert.ok(p.left >= MENU_MARGIN && p.left + 190 <= W - MENU_MARGIN);
});

test("placeMenu keeps a menu that fits on neither side fully inside the viewport", () => {
  const p = placeMenu(300, 200, 400, 500, { vw: W, vh: H });
  assert.ok(p.left >= MENU_MARGIN && p.left + 400 <= W - MENU_MARGIN);
  assert.ok(p.top >= MENU_MARGIN && p.top + 500 <= H - MENU_MARGIN);
});

test("clampAxis pins oversized spans to the top margin", () => {
  assert.equal(clampAxis(50, 700, 600), MENU_MARGIN);
  assert.equal(clampAxis(-50, 100, 600), MENU_MARGIN);
  assert.equal(clampAxis(10, 100, 600), 10);
  assert.equal(clampAxis(550, 100, 600), 600 - 8 - 100);
});

// Minimal DOM stand-in for the fit helper.
function fakeEl({ left, top, width, height }: { left: number; top: number; width: number; height: number }) {
  const style: Record<string, string> = { left: `${left}px`, top: `${top}px` };
  const el: any = {
    style,
    get offsetWidth() { return width; },
    get offsetHeight() { return height; },
    getBoundingClientRect() {
      const l = parseFloat(style.left ?? "0"), t = parseFloat(style.top ?? "0");
      return { left: l, top: t, width, height, right: l + width, bottom: t + height };
    },
  };
  el.style = style;
  return el;
}

test("fitMenuInViewport flips an overflowing menu up, caps its height and scrolls", () => {
  const m = fakeEl({ left: 300, top: 520, width: 190, height: 200 });
  fitMenuInViewport(m, { vw: W, vh: H, anchorTop: 520 });
  assert.equal(m.style.top, "316px");
  assert.equal(m.style.left, "300px");
  assert.equal(m.style.overflowY, "auto");
  assert.match(m.style.maxHeight, /100vh/);
});

test("fitMenuInViewport clamps left/right within the viewport", () => {
  // Overflowing the right edge clamps back inside the margin.
  const right = fakeEl({ left: W - 190 + 30, top: 100, width: 190, height: 100 });
  fitMenuInViewport(right, { vw: W, vh: H, anchorTop: 100 });
  assert.equal(right.style.left, `${W - 190 - MENU_MARGIN}px`);
  // Wider-than-room also lands inside the right margin.
  const wide = fakeEl({ left: 950, top: 100, width: 190, height: 100 });
  fitMenuInViewport(wide, { vw: W, vh: H, anchorTop: 100 });
  assert.equal(wide.style.left, `${W - 190 - MENU_MARGIN}px`);
  // A submenu opened to the right of its parent flips to the parent's left edge.
  const sub = fakeEl({ left: 900, top: 100, width: 190, height: 100 });
  fitMenuInViewport(sub, { vw: W, vh: H, anchorTop: 100, anchorRight: 880, rightAligned: true });
  assert.equal(sub.style.left, `${880 - 190 - 4}px`);
  const left = fakeEl({ left: -40, top: 100, width: 190, height: 100 });
  fitMenuInViewport(left, { vw: W, vh: H, anchorTop: 100 });
  assert.equal(left.style.left, `${MENU_MARGIN}px`);
});

test("CSS caps floating menus at the viewport height with scrolling", async () => {
  const { readCssSource } = await import("./css-source.ts");
  const css = readCssSource();
  for (const sel of ["block-menu", "sidebar-menu", "page-menu"]) {
    const rule: string = new RegExp(`\\.${sel}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? "";
    assert.match(rule, /max-height:\s*calc\(100vh - 16px\)/, `.${sel} is capped to the viewport height`);
    assert.match(rule, /overflow-y:\s*auto/, `.${sel} scrolls when taller than the window`);
  }
});

test("every floating menu is positioned through the shared viewport-aware helper", async () => {
  const { readFileSync } = await import("node:fs");
  const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  // The block context menu (the reported case) uses placeMenu.
  const blocks = read("electron/renderer/features/block-controls.ts");
  assert.match(blocks, /placeMenu\(/, "block menu positioned with placeMenu");
  assert.match(blocks, /fitMenuInViewport\(sub,/, "block submenu fitted in viewport");
  // Sidebar context menu and page menu use the shared fit helper instead of
  // their hand-rolled right/bottom-only nudges.
  for (const f of [
    "electron/renderer/features/sidebar-feature.ts",
    "electron/renderer/features/page-menu.ts",
    "electron/renderer/features/database-row-menus.ts",
    "electron/renderer/features/property-popovers.ts",
    "electron/renderer/features/app-runtime.ts",
    "electron/renderer/features/column-dialogs.ts",
  ]) {
    assert.match(read(f), /fitMenuInViewport|placeMenu/, `${f} uses the shared helper`);
  }
});
