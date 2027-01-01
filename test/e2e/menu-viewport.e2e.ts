import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { launchApp, sampleWorkspace, sleep, type AppSession } from "./harness.ts";

let app: AppSession;

/** Open the block context menu for the last block on the page at (x, y)
 *  (relative to the current window) and report the resulting geometry. */
async function openBlockMenuAt(x: number, y: number) {
  return app.eval<any>(`(async () => {
    const rows = [...document.querySelectorAll(".block-row")];
    const row = rows[rows.length - 1];
    if (!row) return { error: "no rows" };
    row.scrollIntoView({ block: "end" });
    await new Promise(r => setTimeout(r, 150));
    const editable = row.querySelector(".block-editable, .block-input, [contenteditable]") || row;
    editable.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: ${x}, clientY: ${y} }));
    await new Promise(r => setTimeout(r, 300));
    const menu = document.querySelector(".block-menu:not(.block-submenu)");
    if (!menu) return { error: "no menu" };
    const mr = menu.getBoundingClientRect();
    return {
      vw: innerWidth, vh: innerHeight, x: ${x}, y: ${y},
      left: mr.left, right: mr.right, top: mr.top, bottom: mr.bottom,
      scrollH: menu.scrollHeight, clientH: menu.clientHeight,
      overflowY: getComputedStyle(menu).overflowY, maxH: getComputedStyle(menu).maxHeight,
    };
  })()`);
}

/** Make every block-menu item very tall so the menu exceeds the window
 *  height — exercises the scrolling fallback in the real app. */
async function addTallMenuStyle() {
  await app.eval(`(() => {
    if (document.getElementById("e2e-tall-menu")) return;
    const style = document.createElement("style");
    style.id = "e2e-tall-menu";
    style.textContent = ".block-menu .block-menu-item { min-height: 90px; }";
    document.head.append(style);
  })()`);
}

async function removeTallMenuStyle() {
  await app.eval(`document.getElementById("e2e-tall-menu")?.remove()`);
}

// 7.5 rather than 8: layout rounds to fractions of a CSS pixel near the edge.
const assertInside = (m: any, label: string) => {
  assert.ok(m.left >= 7.5, `${label}: left inside (${m.left})`);
  assert.ok(m.right <= m.vw - 7.5, `${label}: right inside (${m.right} <= ${m.vw - 7.5})`);
  assert.ok(m.top >= 7.5, `${label}: top inside (${m.top})`);
  assert.ok(m.bottom <= m.vh - 7.5, `${label}: bottom inside (${m.bottom} <= ${m.vh - 7.5})`);
};

before(async () => {
  app = await launchApp({ workspace: sampleWorkspace() });
  await app.eval(`(async () => {
    const items = [...document.querySelectorAll(".sidebar .sidebar-row .item")];
    items.find(i => /Getting Started|Welcome|Baseless/i.test(i.textContent || ""))?.click();
    await new Promise(r => setTimeout(r, 800));
  })()`);
  await sleep(500);
});
after(async () => { await app?.close(); });

test("block context menu near the bottom edge flips up instead of running off the window", async () => {
  const info = await openBlockMenuAt(400, 900);
  assert.ok(!info.error, JSON.stringify(info));
  console.log("MENU", JSON.stringify(info));
  assertInside(info, "block menu");
  // Pointer is 900px down in a 921px window: the menu opens above it.
  assert.ok(info.bottom <= 900, `flipped above the pointer (bottom=${info.bottom})`);
});

test("block context menu near the top edge opens downward", async () => {
  const info = await openBlockMenuAt(400, 120);
  assert.ok(!info.error, JSON.stringify(info));
  console.log("MENU-TOP", JSON.stringify(info));
  assertInside(info, "block menu top");
  assert.ok(info.top >= 120, `opened below the pointer (top=${info.top})`);
});

test("block context menu near the right edge stays inside the right margin", async () => {
  const info = await openBlockMenuAt(755, 400);
  assert.ok(!info.error, JSON.stringify(info));
  console.log("MENU-RIGHT", JSON.stringify(info));
  assertInside(info, "block menu right");
});

test("a block menu taller than the window is capped to the window and scrolls", async () => {
  await addTallMenuStyle();
  await app.eval(`resizeTo(700, 420)`);
  await sleep(300);
  try {
    const info = await openBlockMenuAt(300, 200);
    assert.ok(!info.error, JSON.stringify(info));
    console.log("MENU-TALL", JSON.stringify(info));
    assertInside(info, "tall block menu");
    assert.equal(info.overflowY, "auto", "tall menu is scrollable");
    assert.ok(info.scrollH > info.clientH, `content exceeds the capped height (${info.scrollH} > ${info.clientH})`);
    // The last item is reachable by scrolling.
    const reachable = await app.eval<boolean>(`(() => {
      const menu = document.querySelector(".block-menu:not(.block-submenu)");
      menu.scrollTop = menu.scrollHeight;
      const items = [...menu.querySelectorAll(".block-menu-item")];
      const last = items[items.length - 1].getBoundingClientRect();
      return last.bottom <= innerHeight && last.top >= 0;
    })()`);
    assert.ok(reachable, "scrolling the menu brings the last item into view");
  } finally {
    await removeTallMenuStyle();
    await app.eval(`resizeTo(1280, 800)`);
    await sleep(300);
  }
});

test("block submenus flip left and stay inside the viewport", async () => {
  // Open near the right edge so the submenu has to flip to the left.
  const s = await app.eval<any>(`(async () => {
    for (let i = 0; i < 3; i++) document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    const rows = [...document.querySelectorAll(".block-row")];
    const row = rows[rows.length - 1];
    row.scrollIntoView({ block: "end" });
    await new Promise(r => setTimeout(r, 150));
    const editable = row.querySelector(".block-editable, .block-input, [contenteditable]") || row;
    editable.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: innerWidth - 20, clientY: Math.round(innerHeight * 0.55) }));
    await new Promise(r => setTimeout(r, 300));
    const menu = document.querySelector(".block-menu:not(.block-submenu)");
    if (!menu) return { error: "no menu" };
    const findSubItem = () => [...menu.querySelectorAll(".block-menu-item")].find(b => /Turn into/.test(b.textContent || "")) || [...menu.querySelectorAll(".block-menu-item")].find(b => /Columns/.test(b.textContent || ""));
    let subItem = findSubItem();
    if (!subItem) return { error: "no submenu item", labels: [...menu.querySelectorAll(".block-menu-item")].map(b => b.textContent) };
    subItem.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    await new Promise(r => setTimeout(r, 250));
    // The block control re-renders the main menu when a submenu opens; grab the connected pair.
    const m2 = document.querySelector(".block-menu:not(.block-submenu)") || menu;
    const sub = document.querySelector(".block-submenu");
    if (!sub) return { error: "no submenu after click", labels: [...m2.querySelectorAll(".block-menu-item")].map(b => b.textContent) };
    const mr = m2.getBoundingClientRect(), sr = sub.getBoundingClientRect();
    return { vw: innerWidth, vh: innerHeight, menuRight: mr.right, subLeft: sr.left, subRight: sr.right, subTop: sr.top, subBottom: sr.bottom };
  })()`);
  assert.ok(!s.error, JSON.stringify(s));
  console.log("SUB", JSON.stringify(s));
  assert.ok(s.subLeft >= 7.5 && s.subRight <= s.vw - 7.5, `submenu horizontally inside ${JSON.stringify(s)}`);
  assert.ok(s.subTop >= 7.5 && s.subBottom <= s.vh - 7.5, `submenu vertically inside ${JSON.stringify(s)}`);
  assert.ok(s.subRight <= s.menuRight, `submenu flipped to the left of the menu (${s.subRight} <= ${s.menuRight})`);
});

test("sidebar context menu opened at the bottom flips up and stays inside the viewport", async () => {
  const res = await app.eval<any>(`(async () => {
    for (let i = 0; i < 3; i++) document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    const container = document.querySelector(".sidebar-sections");
    if (container) container.scrollTop = container.scrollHeight;
    await new Promise(r => setTimeout(r, 200));
    const rows = [...document.querySelectorAll(".sidebar-row")];
    const row = rows[rows.length - 1];
    if (!row) return { error: "no rows" };
    const r = row.getBoundingClientRect();
    const y = Math.min(innerHeight - 2, r.bottom);
    row.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: r.left + 30, clientY: y }));
    await new Promise(r => setTimeout(r, 300));
    const menu = document.querySelector(".sidebar-menu");
    if (!menu) return { error: "no menu" };
    const mr = menu.getBoundingClientRect();
    return { vw: innerWidth, vh: innerHeight, y, left: mr.left, right: mr.right, top: mr.top, bottom: mr.bottom };
  })()`);
  assert.ok(!res.error, JSON.stringify(res));
  console.log("SIDEBAR", JSON.stringify(res));
  assertInside(res, "sidebar menu");
  assert.ok(res.bottom <= res.y, `sidebar menu flipped above the pointer (bottom=${res.bottom}, y=${res.y})`);
});
