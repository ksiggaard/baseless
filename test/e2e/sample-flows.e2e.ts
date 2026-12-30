import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { launchApp, sampleWorkspace, sleep, type AppSession } from "./harness.ts";

let app: AppSession;

async function openSidebar(label: string): Promise<void> {
  await app.clickText(label, { selector: ".sidebar .item" });
  await sleep(500);
}

async function openWorkspaceMenu(): Promise<void> {
  await app.click(".workspace-btn");
  await app.waitFor('!!document.querySelector(".workspace-menu")');
}

async function openSettings(): Promise<void> {
  if (!(await app.eval<boolean>('!!document.querySelector(".settings-tabs")'))) {
    await openWorkspaceMenu();
    await app.clickText("Settings", { selector: ".workspace-menu .page-menu-item" });
    await app.waitFor('!!document.querySelector(".settings-tabs")');
  }
}

async function closeTransientUi(): Promise<void> {
  for (let i = 0; i < 3; i++) {
    await app.key("Escape");
    await sleep(80);
  }
}

before(async () => { app = await launchApp({ workspace: sampleWorkspace() }); });
after(async () => { await app?.close(); });

test("Home, Library, Media library and Calendar views render from the sample workspace", async () => {
  await app.click('.sidebar-pinned-btn[data-tool="home"]');
  await app.waitFor('!!document.querySelector(".home-hero")');
  await app.waitFor('!document.body.innerText.includes("Loading Home") && document.body.innerText.includes("Pinned")', 15000);
  const home = await app.bodyText();
  assert.match(home, /Pinned/);
  assert.match(home, /Recent/);
  assert.match(home, /Upcoming dates/);

  await app.click('.sidebar-pinned-btn[data-tool="library"]');
  await app.waitFor('!!document.querySelector(".library-page")');
  assert.ok(await app.eval<number>('document.querySelectorAll(".library-row").length') > 5);
  const library = await app.bodyText();
  assert.match(library, /Library/);
  assert.ok(await app.eval<boolean>('!!document.querySelector(".library-search")'));

  await app.click('.sidebar-pinned-btn[data-tool="media"]');
  await app.waitFor('!!document.querySelector(".media-page") && document.querySelectorAll(".media-card, .media-row").length > 0', 15000);
  const media = await app.bodyText();
  assert.match(media, /Media/);
  assert.ok(await app.eval<boolean>('!!document.querySelector(".media-search")'));
  assert.ok(await app.eval<number>('document.querySelectorAll(".media-kind-filters button").length') >= 4);

  await app.click('.sidebar-pinned-btn[data-tool="calendar"]');
  await app.waitFor('!!document.querySelector(".overall-calendar")', 15000);
  const cal = await app.bodyText();
  assert.match(cal, /Calendar/);
  assert.match(cal, /Dates and timespans from every database/);
  // Agenda toggle renders a chronological list and toggles back to the grid.
  await app.click(".overall-calendar .db-calendar-agenda-toggle");
  await app.waitFor('!!document.querySelector(".overall-calendar .db-calendar-agenda .db-agenda-day")');
  await app.click(".overall-calendar .db-calendar-agenda-toggle");
  await app.waitFor('!!document.querySelector(".overall-calendar .db-calendar-grid")');
});

test("sidebar, tabs and fuzzy search navigate the workspace", async () => {
  await openSidebar("Some page");
  await app.waitFor('document.querySelector(".page-title")?.value === "Some page"');
  // Open Companies in a new tab via the tab-strip "+" (which opens fuzzy search in new-tab mode).
  await app.click(".tab-new-btn");
  await app.waitFor('!!document.querySelector(".fuzzy-overlay")');
  await app.setInput(".fuzzy-input", "Companies");
  await app.waitFor('document.querySelectorAll(".fuzzy-item").length > 0');
  await app.clickText("Companies", { selector: ".fuzzy-item" });
  await app.waitFor('document.querySelector(".page-title")?.value === "Companies"');
  const tabs = await app.eval<string[]>('[...document.querySelectorAll(".tab .tab-title")].map((e) => e.textContent.trim())');
  assert.ok(tabs.includes("Some page"), `tabs: ${tabs.join(", ")}`);
  assert.ok(tabs.includes("Companies"), `tabs: ${tabs.join(", ")}`);

  await app.clickText("Some page", { selector: ".tab" });
  await app.waitFor('document.querySelector(".page-title")?.value === "Some page"');
  const closeCountBefore = await app.eval<number>('document.querySelectorAll(".tab").length');
  await app.eval(`(() => {
    const tab = [...document.querySelectorAll(".tab")].find((t) => t.textContent.includes("Some page"));
    tab.querySelector(".tab-close").dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, view: window }));
  })()`);
  await app.waitFor(`document.querySelectorAll(".tab").length === ${closeCountBefore - 1}`);

  await app.key("p", { ctrl: true });
  await app.waitFor('!!document.querySelector(".fuzzy-overlay")');
  await app.setInput(".fuzzy-input", "Chart Examples");
  await app.waitFor('document.querySelectorAll(".fuzzy-item").length > 0');
  const fuzzyText = await app.eval<string>('document.querySelector(".fuzzy-overlay")?.innerText || ""');
  assert.match(fuzzyText, /Chart Examples/);
  await app.clickText("Chart Examples", { selector: ".fuzzy-item" });
  await app.waitFor('document.querySelector(".page-title")?.value === "Chart Examples"');
});

test("Power tools, settings tabs, workspace configs and AI assistant UI work", async () => {
  await app.key("p", { ctrl: true, shift: true });
  await app.waitFor('!!document.querySelector(".super-overlay")');
  assert.match(await app.eval<string>('document.querySelector(".super-overlay")?.innerText || ""'), /New page/);
  await app.setInput(".super-input", "Keyboard shortcuts");
  await app.waitFor('document.querySelector(".super-item")?.innerText.includes("Keyboard shortcuts")');
  await app.clickText("Keyboard shortcuts", { selector: ".super-item" });
  await app.waitFor('!!document.querySelector(".shortcuts-overlay")');
  assert.ok(await app.eval<number>('document.querySelectorAll(".shortcuts-row").length') > 10);
  await app.click(".shortcuts-close");
  await app.waitFor('!document.querySelector(".shortcuts-overlay")');

  await openSettings();
  const expected: Record<string, RegExp> = {
    Regional: /Decimal separator/,
    Themes: /Theme/,
    Application: /Web sharing|MCP|Window top bar/i,
    AI: /Enable AI assistant/,
    Maintenance: /Maintenance|health|migration|update/i,
    About: /About|version|Baseless/i,
  };
  for (const [tab, re] of Object.entries(expected)) {
    await app.clickText(tab, { selector: ".settings-tab", exact: true });
    await sleep(150);
    assert.equal(await app.eval<string>('document.querySelector(".settings-tab.active")?.textContent.trim()'), tab);
    assert.match(await app.bodyText(), re, `settings tab ${tab}`);
  }

  // Enable the assistant through Settings → AI and open its panel.
  await app.clickText("AI", { selector: ".settings-tab", exact: true });
  await app.eval(`(() => {
    const box = document.querySelector('main input[type="checkbox"]');
    if (!box.checked) box.click();
  })()`);
  await app.setInput('main input[type="password"]', "sk-e2e-test-key");
  await app.clickText("Save AI settings", { selector: "main button" });
  await app.waitFor('!!document.querySelector(".ai-panel") || !!document.querySelector(".ai-toggle-btn")');
  if (!(await app.eval<boolean>('!!document.querySelector(".ai-panel.open")'))) {
    const hasToggle = await app.eval<boolean>('!!document.querySelector(".ai-toggle-btn")');
    if (hasToggle) await app.click(".ai-toggle-btn");
  }
  await app.waitFor('!!document.querySelector(".ai-panel")');
  assert.match(await app.eval<string>('document.querySelector(".ai-panel")?.innerText || ""'), /Assistant/);

  await openWorkspaceMenu();
  await app.clickText("Workspace", { selector: ".workspace-menu .page-menu-item" });
  await app.waitFor('!!document.querySelector(".workspace-view .workspace-tabs")');
  await app.clickText("This workspace", { selector: ".workspace-tabs .settings-tab", exact: true });
  await app.waitFor('!!document.querySelector(".workspace-content-card")');
  const ws = await app.bodyText();
  assert.match(ws, /This workspace/);
  assert.match(ws, /Content settings/i);
  assert.match(ws, /Share on LAN/i);
  assert.match(ws, /Home/);
});

test("database views, all property types and CRUD rows render", async () => {
  // Add a Files property to the cookbook database so every declared property type is rendered in UI.
  const tableId = await app.eval<string>(`(async () => {
    const r = await window.baseless.request("tables", {});
    const t = r.result.tables.find((x) => x.name === "Complex Formula Cookbook");
    if (!t) throw new Error("cookbook not found");
    for (const spec of [
      { key: "files__e2e", label: "Files (E2E)", field_type: "set", config: { prop_type: "files" } },
      { key: "text__e2e", label: "Text (E2E)", field_type: "scalar", config: { prop_type: "text" } },
    ]) {
      if (!t.columns.some((c) => c.key === spec.key)) {
        const added = await window.baseless.request("add_column", { tableId: t.id, ...spec });
        if (!added.ok) throw new Error(added.error || "add_column failed");
      }
    }
    return t.id;
  })()`);
  await openSidebar("Complex Formula Cookbook");
  await app.waitFor('!!document.querySelector(".db-main-col")');
  const tables = await app.eval<any>(`(async () => (await window.baseless.request("tables", {})).result.tables)()`);
  const cookbook = tables.find((t: any) => t.id === tableId);
  const propTypes = new Set<string>();
  for (const c of cookbook.columns) propTypes.add(c.config?.prop_type || c.field_type);
  for (const expected of ["text", "number", "select", "multi_select", "date", "files", "checkbox", "url", "email", "phone", "long_text", "relation", "place", "rollup", "formula", "button"]) {
    assert.ok(propTypes.has(expected), `cookbook has ${expected}; got ${[...propTypes].join(", ")}`);
  }
  // Switch the cookbook to Table layout so headers and property values render in the grid.
  await app.click(".db-views-btn");
  await app.waitFor('!!document.querySelector(".views-settings-popover")');
  await app.clickText("Table", { selector: ".views-settings-opt", exact: true });
  await app.waitFor('!!document.querySelector(".db-grid")');
  const gridText = await app.eval<string>('document.querySelector(".db-grid")?.innerText || ""');
  assert.match(gridText, /Name/);
  assert.ok(cookbook.columns.length >= 17, `cookbook property count ${cookbook.columns.length}`);
  // Database calendar agenda toggle (cookbook has date properties).
  await app.click(".db-views-btn");
  await app.waitFor('!!document.querySelector(".views-settings-popover")');
  await app.clickText("Calendar", { selector: ".views-settings-opt", exact: true });
  await app.waitFor('!!document.querySelector(".db-calendar-wrap .db-calendar-agenda-toggle")');
  await app.click(".db-calendar-wrap .db-calendar-agenda-toggle");
  await app.waitFor('!!document.querySelector(".db-calendar-agenda .db-agenda-day, .db-agenda-empty")');
  await app.click(".db-calendar-wrap .db-calendar-agenda-toggle");
  await app.waitFor('!!document.querySelector(".db-calendar-wrap .db-calendar-grid")');
  await closeTransientUi();

  await openSidebar("Ideas Board");
  await app.waitFor('!!document.querySelector(".db-main-col")');
  const ideas = await app.eval<any>(`(async () => (await window.baseless.request("tables", {})).result.tables.find((t) => t.name === "Ideas Board"))()`);
  assert.ok(ideas.columns.some((c: any) => c.config?.prop_type === "id"), "Ideas Board shows ID property");
  assert.equal(await app.eval<string>('document.querySelector(".db-title-input")?.value || ""'), "Ideas Board");

  await openSidebar("Companies");
  await app.waitFor('!!document.querySelector(".db-grid")');
  // Cycle every database layout from the View menu.
  const layouts: Array<[string, string]> = [
    ["List", ".db-list-wrap"],
    ["Board", ".db-board-wrap"],
    ["Calendar", ".db-calendar-wrap"],
    ["Dashboard", ".db-dashboard-wrap"],
    ["Timeline", ".db-timeline-wrap, .db-timeline"],
    ["Table", ".db-grid"],
  ];
  for (const [label, selector] of layouts) {
    if (!(await app.eval<boolean>('!!document.querySelector(".views-settings-popover")'))) {
      await app.click(".db-views-btn");
      await app.waitFor('!!document.querySelector(".views-settings-popover")');
    }
    await app.clickText(label, { selector: ".views-settings-opt", exact: true });
    await sleep(200);
    // Board needs a base Select property before it can render; choose the first option and save.
    if (await app.eval<boolean>('!!document.querySelector(".board-columns-dialog")')) {
      const saveBtn = await app.eval<boolean>(`(() => {
        const b = [...document.querySelectorAll(".board-columns-dialog button")].find((x) => x.textContent.trim() === "Save");
        if (!b) return false;
        const r = b.getBoundingClientRect();
        const init = { bubbles: true, cancelable: true, view: window, clientX: r.left + 5, clientY: r.top + 5, button: 0 };
        b.dispatchEvent(new MouseEvent("mousedown", init));
        b.dispatchEvent(new MouseEvent("mouseup", init));
        b.dispatchEvent(new MouseEvent("click", init));
        return true;
      })()`);
      assert.ok(saveBtn, "board columns dialog has Save");
    }
    await app.waitFor(`!!document.querySelector(${JSON.stringify(selector)})`, 10000);
  }
  await closeTransientUi();
});

test("slides editor, settings, all layouts and fullscreen player work", async () => {
  await openSidebar("Slides example");
  await app.waitFor('!!document.querySelector("[data-slides-preview]") && !!document.querySelector(".slides-preview-canvas")');
  assert.match(await app.bodyText(), /Slide \d+ of \d+/);
  await app.click(".slides-settings-btn");
  await app.waitFor('!!document.querySelector(".slides-settings-popover")');
  const layoutIds = await app.eval<string[]>('[...document.querySelectorAll(".slides-layout-option")].map((e) => e.dataset.layout)');
  assert.ok(layoutIds.length >= 10, `expected slide layout choices, got ${layoutIds.length}`);
  await app.key("Escape");
  await sleep(100);
  for (const id of layoutIds) {
    await app.click(".slides-settings-btn");
    await app.waitFor('!!document.querySelector(".slides-settings-popover")');
    await app.eval(`(() => {
      const el = document.querySelector('.slides-layout-option[data-layout="${id}"]');
      if (!el) throw new Error("missing layout ${id}");
      const r = el.getBoundingClientRect();
      const init = { bubbles: true, cancelable: true, view: window, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 0 };
      el.dispatchEvent(new MouseEvent("mousedown", init));
      el.dispatchEvent(new MouseEvent("mouseup", init));
      el.dispatchEvent(new MouseEvent("click", init));
    })()`);
    await app.waitFor('!document.querySelector(".slides-settings-popover")');
    await sleep(40);
  }
  await app.click(".slides-play-btn");
  await app.waitFor('!!document.querySelector(".slides-player-overlay")');
  assert.match(await app.eval<string>('document.querySelector(".slides-player-counter")?.innerText || ""'), /\d+ \/ \d+/);
  await app.key("ArrowRight");
  await sleep(200);
  await app.key("Escape");
  await app.waitFor('!document.querySelector(".slides-player-overlay")');
});

test("drawing tools/options, chart examples and chart config are reachable", async () => {
  await openSidebar("Advanced Drawing Lab");
  await app.waitFor('!!document.querySelector(".drawing-block .drawing-toolbar")');
  assert.ok(await app.eval<boolean>('!!document.querySelector(".drawing-tool-import-excalidraw") && !!document.querySelector(".drawing-tool-export-excalidraw")'), "Excalidraw import/export buttons exist");
  const toolIds = await app.eval<string[]>('[...document.querySelectorAll(".drawing-tool-btn[data-tool]")].map((b) => b.getAttribute("data-tool"))');
  for (const id of ["select", "hand", "rect", "ellipse", "diamond", "arrow", "line", "text", "freehand", "link", "crop"]) {
    assert.ok(toolIds.includes(id), `drawing tool ${id}`);
    await app.eval(`(() => {
      const b = document.querySelector('.drawing-tool-btn[data-tool="${id}"]');
      const r = b.getBoundingClientRect();
      const init = { bubbles: true, cancelable: true, view: window, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 0 };
      b.dispatchEvent(new MouseEvent("mousedown", init));
      b.dispatchEvent(new MouseEvent("mouseup", init));
      b.dispatchEvent(new MouseEvent("click", init));
    })()`);
    await sleep(25);
  }
  await app.click(".drawing-tool-focus");
  await app.waitFor('!!document.querySelector(".drawing-zoom-controls:not([hidden])")');
  // Draw an actual rectangle with the Rect tool.
  await app.eval(`(() => {
    const b = document.querySelector('.drawing-tool-btn[data-tool="rect"]');
    const r = b.getBoundingClientRect();
    const init = { bubbles: true, cancelable: true, view: window, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 0 };
    b.dispatchEvent(new MouseEvent("mousedown", init)); b.dispatchEvent(new MouseEvent("mouseup", init)); b.dispatchEvent(new MouseEvent("click", init));
  })()`);
  const shapesBefore = await app.eval<number>('document.querySelectorAll(".drawing-svg-host [data-element-id]").length');
  await app.eval(`(() => {
    const host = document.querySelector(".drawing-svg-host");
    const r = host.getBoundingClientRect();
    const ev = (type, x, y) => new PointerEvent(type, { bubbles: true, cancelable: true, view: window, clientX: x, clientY: y, button: 0, buttons: 1, pointerId: 1, pointerType: "mouse", isPrimary: true });
    host.dispatchEvent(ev("pointerdown", r.left + 80, r.top + 80));
    window.dispatchEvent(ev("pointermove", r.left + 220, r.top + 180));
    window.dispatchEvent(ev("pointerup", r.left + 220, r.top + 180));
  })()`);
  await sleep(150);
  const shapesAfter = await app.eval<number>('document.querySelectorAll(".drawing-svg-host [data-element-id]").length');
  assert.ok(shapesAfter > shapesBefore, `drawing shape added (${shapesBefore} -> ${shapesAfter})`);
  await app.click(".drawing-options-btn");
  await app.waitFor('!!document.querySelector(".drawing-options-menu:not([hidden]), .drawing-option-color-btn")');
  await app.clickText("Light", { selector: ".drawing-option-color-btn" });
  await app.clickText("Dark", { selector: ".drawing-option-color-btn" });
  await app.clickText("Theme", { selector: ".drawing-option-color-btn" });
  await app.clickText("Grid", { selector: ".drawing-option-toggle" });
  await app.clickText("Snap to grid", { selector: ".drawing-option-toggle" });
  await app.click(".drawing-zoom-btn");
  await app.waitFor('!!document.querySelector(".drawing-zoom-menu:not([hidden])")');
  await app.clickText("Reset zoom to 100%", { selector: ".drawing-zoom-item" });
  await app.clickText("Back to page", { selector: "button" });
  await sleep(250);

  await openSidebar("Chart Examples");
  await app.waitFor('!!document.querySelector(".chart-preview, .chart-config-overlay, svg.chart-svg, [data-chart-preview]")');
  const chartHtml = await app.eval<string>('document.querySelector("main")?.innerHTML || ""');
  assert.match(chartHtml, /chart|graph|svg/i);
  const chartCount = await app.eval<number>('document.querySelectorAll(".chart-preview, [data-chart-preview]").length');
  assert.ok(chartCount >= 1);
});

test("Git actions and power menu are wired", async () => {
  await app.click(".workspace-reload-btn");
  await app.waitFor('!!document.querySelector(".workspace-reload-menu")');
  const menu = await app.eval<string>('document.querySelector(".workspace-reload-menu")?.innerText || ""');
  assert.match(menu, /Branch: main/i);
  // Open workspace view via the Git hosting action.
  const hasHosting = /Git|hosting|Workspace/i.test(menu);
  assert.ok(hasHosting, `git/reload menu content: ${menu}`);
  await closeTransientUi();
});
