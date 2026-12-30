import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { launchApp, sleep, type AppSession } from "./harness.ts";

let app: AppSession;

async function newFromMenu(label: string): Promise<void> {
  const before = await app.eval<number>('document.querySelectorAll(".sidebar .sidebar-row").length');
  await app.eval(`(() => {
    const el = document.querySelector(".newpage-item");
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, view: window, clientX: r.left + 5, clientY: r.top + 5 }));
  })()`);
  await app.waitFor('!!document.querySelector(".new-page-menu")');
  await app.clickText(label, { selector: ".new-page-menu button" });
  await app.waitFor(`document.querySelectorAll(".sidebar .sidebar-row").length > ${before}`);
  await sleep(250);
}

async function openSidebar(label: string): Promise<void> {
  await app.clickText(label, { selector: ".sidebar .item" });
  await sleep(400);
}

async function setTitle(title: string): Promise<void> {
  await app.setInput(".page-title.view-title", title);
  await app.blur(".page-title.view-title");
  await sleep(500);
}

before(async () => { app = await launchApp(); });
after(async () => { await app?.close(); });

test("page CRUD: create, edit title/body, navigate away/back, delete", async () => {
  await newFromMenu("Page");
  await app.waitFor('document.querySelector(".page-title")?.value === "Untitled"');
  await setTitle("E2E Page");
  await app.waitForText("E2E Page");
  await app.eval(`(() => {
    const ed = document.querySelector(".block-editable");
    ed.focus();
    ed.textContent = "E2E page body";
    ed.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: "E2E page body" }));
  })()`);
  await sleep(800);
  // Create a second page so navigation really leaves and reloads the first.
  await newFromMenu("Page");
  await app.waitFor('document.querySelector(".page-title")?.value === "Untitled"');
  await app.clickText("E2E Page", { selector: ".sidebar .item" });
  await app.waitForText("E2E page body");
  const tabs = await app.eval<string[]>('[...document.querySelectorAll(".tab")].map((t) => t.textContent.trim())');
  assert.ok(tabs.some((t) => t.includes("E2E Page")), `opened tab: ${tabs.join(", ")}`);
  // Delete the page from the sidebar context menu.
  await app.eval(`(() => {
    const row = [...document.querySelectorAll(".sidebar .sidebar-row")].find((el) => el.querySelector(".item-label")?.textContent.trim() === "E2E Page");
    if (!row) throw new Error("sidebar row not found");
    const dots = row.querySelector(".sidebar-dots");
    const r = dots.getBoundingClientRect();
    dots.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, view: window, clientX: r.left + 3, clientY: r.top + 3 }));
  })()`);
  await app.waitFor('!!document.querySelector(".sidebar-menu")');
  const menuText = await app.eval<string>('document.querySelector(".sidebar-menu")?.innerText || ""');
  assert.match(menuText, /Delete/i);
  await app.clickText("Delete", { selector: ".sidebar-menu-item" });
  await sleep(300);
  if (await app.eval<boolean>('!!document.querySelector(".confirm-dialog")')) {
    await app.clickText("Delete", { selector: ".confirm-dialog button" });
  }
  await app.waitFor('![...document.querySelectorAll(".sidebar .sidebar-row .item-label")].some((e) => e.textContent.trim() === "E2E Page")');
});

test("database CRUD: create, rename, add row, open add-column type list", async () => {
  await newFromMenu("Database");
  await app.waitFor('!!document.querySelector(".db-grid")');
  await setTitle("E2E Database");
  await app.waitForText("E2E Database");
  await app.click(".add-row-btn");
  // Creating a page from the database New page button opens the new page.
  await app.waitFor('!!document.querySelector(".page-title.view-title") && document.querySelector(".page-title.view-title")?.value === "Untitled"');
  await app.waitForText("New block");
  await openSidebar("E2E Database");
  await app.waitFor('!!document.querySelector(".db-grid") && document.querySelectorAll(".db-grid tbody tr").length >= 1');
  await app.click(".th-add-btn");
  await app.waitFor('!!document.querySelector(".prop-type-list, .column-type-list, .confirm-dialog, .prop-popover")');
  const text = await app.eval<string>('document.querySelector(".prop-type-list, .column-type-list, .confirm-dialog, .prop-popover")?.innerText || ""');
  for (const label of ["Text", "Number", "Select", "Multi-select", "Date", "Files", "Checkbox", "URL", "Email", "Phone", "Long text", "Relation", "Place", "Rollup", "Formula", "Button", "ID"]) {
    assert.ok(text.toLowerCase().includes(label.toLowerCase()), `add-column dialog lists ${label}\n${text}`);
  }
  await app.key("Escape");
  // Delete the database from the sidebar context menu.
  await app.eval(`(() => {
    const row = [...document.querySelectorAll(".sidebar .sidebar-row")].find((el) => el.querySelector(".item-label")?.textContent.trim() === "E2E Database");
    if (!row) throw new Error("database sidebar row not found");
    const dots = row.querySelector(".sidebar-dots");
    const r = dots.getBoundingClientRect();
    dots.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, view: window, clientX: r.left + 3, clientY: r.top + 3 }));
  })()`);
  await app.waitFor('!!document.querySelector(".sidebar-menu")');
  await app.clickText("Delete", { selector: ".sidebar-menu-item" });
  await sleep(300);
  if (await app.eval<boolean>('!!document.querySelector(".confirm-dialog")')) {
    await app.clickText("Delete", { selector: ".confirm-dialog button" });
  }
  await app.waitFor('![...document.querySelectorAll(".sidebar .sidebar-row .item-label")].some((e) => e.textContent.trim() === "E2E Database")');
});

test("drawing and slides pages can be created from the New page menu", async () => {
  await newFromMenu("Drawing");
  await app.waitFor('!!document.querySelector(".drawing-toolbar, .drawing-block")');
  const tools = await app.eval<number>('document.querySelectorAll(".drawing-tool-btn[data-tool]").length');
  assert.equal(tools, 11);
  await newFromMenu("Slides");
  await app.waitFor('!!document.querySelector(".slides-preview-panel, [data-slides-preview]")');
  assert.match(await app.bodyText(), /Slide 1 of/);
});

test("page slash menu exposes every block command", async () => {
  await newFromMenu("Page");
  await app.waitFor('!!document.querySelector(".block-editable")');
  await app.eval(`(() => {
    const ed = document.querySelector(".block-editable");
    ed.focus();
    ed.textContent = "/";
    ed.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: "/" }));
  })()`);
  await app.waitFor('document.querySelectorAll(".slash-item").length > 20');
  const labels = await app.eval<string[]>('[...document.querySelectorAll(".slash-item .slash-label")].map((e) => e.textContent.trim())');
  for (const label of [
    "Page", "Link to page", "Database", "Inline database", "Drawing", "Existing drawing",
    "Text", "Heading 1", "Heading 2", "Heading 3", "Heading 4", "Bulleted list", "Numbered list",
    "To-do list", "Quote", "Spoiler", "Code", "Chart", "Formula summary / sparkline", "Button",
    "Mermaid diagram", "Math", "Graphing calculator", "Divider", "Step break", "Image", "Audio", "Video", "Table",
  ]) {
    assert.ok(labels.includes(label), `slash menu missing ${label}; got ${labels.join(", ")}`);
  }
});

test("page blocks insert from the slash menu and special blocks open their editors", async () => {
  await newFromMenu("Page");
  await app.waitFor('!!document.querySelector(".block-editable")');

  const pickSlash = async (label: string): Promise<void> => {
    await app.eval(`(() => {
      const rows = [...document.querySelectorAll(".block-row")];
      const ed = rows[rows.length - 1]?.querySelector(".block-editable");
      if (!ed) throw new Error("no last block editable");
      ed.focus();
      ed.textContent = "/";
      ed.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: "/" }));
    })()`);
    try {
      await app.waitFor('document.querySelectorAll(".slash-item").length > 10');
    } catch (e) {
      const state = await app.eval(`(() => ({ rows: [...document.querySelectorAll(".block-row")].map(r => r.className), active: document.activeElement?.className, slash: document.querySelectorAll(".slash-item").length, overlays: [...document.querySelectorAll(".confirm-overlay")].map(o => o.innerText.slice(0,50)) }))()`);
      throw new Error(`slash menu did not open for ${label}: ${JSON.stringify(state)}`);
    }
    await app.eval(`(() => {
      const label = ${JSON.stringify(label)};
      const btn = [...document.querySelectorAll(".slash-item")].find((b) => b.querySelector(".slash-label")?.textContent.trim() === label);
      if (!btn) throw new Error("missing slash command: " + label);
      const r = btn.getBoundingClientRect();
      const init = { bubbles: true, cancelable: true, view: window, clientX: r.left + 5, clientY: r.top + 5, button: 0 };
      btn.dispatchEvent(new MouseEvent("mousedown", init));
      btn.dispatchEvent(new MouseEvent("mouseup", init));
      btn.dispatchEvent(new MouseEvent("click", init));
    })()`);
    await app.waitFor('!document.querySelector(".slash-item")');
    await sleep(80);
  };

  const blocks: Array<[string, string]> = [
    ["Heading 1", ".block-h1"],
    ["Heading 2", ".block-h2"],
    ["Heading 3", ".block-h3"],
    ["Heading 4", ".block-h4"],
    ["Bulleted list", ".block-bullet"],
    ["Numbered list", ".block-numbered"],
    ["To-do list", ".block-todo"],
    ["Quote", ".block-quote"],
    ["Spoiler", ".block-spoiler"],
    ["Code", ".block-code"],
    ["Divider", ""],
    ["Step break", ".block-step"],
    ["Math", ".block-math"],
    ["Graphing calculator", ".block-graph"],
    ["Mermaid diagram", ".block-code"],
  ];
  for (const [label, selector] of blocks) {
    const before = await app.eval<number>('document.querySelectorAll(".block-row").length');
    if (before > 0) {
      await app.eval(`(() => {
        const rows = [...document.querySelectorAll(".block-row")];
        const last = rows[rows.length - 1];
        const btn = last?.querySelector(".block-plus");
        if (!btn) throw new Error("missing block plus");
        const r = btn.getBoundingClientRect();
        btn.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, view: window, clientX: r.left + 2, clientY: r.top + 2, button: 0 }));
      })()`);
      await app.waitFor('document.activeElement && document.activeElement.classList.contains("block-editable")');
    }
    await pickSlash(label);
    if (label !== "Divider") {
      await app.waitFor(`document.querySelectorAll(".block-row").length > ${before}`);
      assert.ok(await app.eval<boolean>(`!!document.querySelector(${JSON.stringify(selector)})`), `block ${label} rendered as ${selector}`);
    }
  }

  // Special block editors open from the slash menu too.
  await app.eval(`(() => {
    const rows = [...document.querySelectorAll(".block-row")];
    const btn = rows[rows.length - 1]?.querySelector(".block-plus");
    const r = btn.getBoundingClientRect();
    btn.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, view: window, clientX: r.left + 2, clientY: r.top + 2, button: 0 }));
  })()`);
  await app.waitFor('document.activeElement && document.activeElement.classList.contains("block-editable")');
  await pickSlash("Table");
  await app.waitFor('!!document.querySelector(".table-chooser-grid")');
  await app.eval(`(() => {
    const cell = document.querySelector('.table-chooser-cell[data-r="3"][data-c="3"]');
    if (!cell) throw new Error("missing table chooser cell");
    const r = cell.getBoundingClientRect();
    cell.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, view: window, clientX: r.left + 3, clientY: r.top + 3, button: 0 }));
  })()`);
  await app.waitFor('!!document.querySelector(".block-table .table-cell, .block-table table")');
  await sleep(180);

  // Chart opens its configuration dialog.
  await app.eval(`(() => {
    const rows = [...document.querySelectorAll(".block-row")];
    const btn = rows[rows.length - 1]?.querySelector(".block-plus");
    const r = btn.getBoundingClientRect();
    btn.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, view: window, clientX: r.left + 2, clientY: r.top + 2, button: 0 }));
  })()`);
  await app.waitFor('!![...document.querySelectorAll(".block-row")].pop()?.querySelector(".block-editable")');
  await pickSlash("Chart");
  await app.waitFor('!!document.querySelector(".chart-config-overlay, .chart-config-dialog")');
  await app.key("Escape");
  await sleep(150);
  if (await app.eval<boolean>('!!document.querySelector(".chart-config-overlay")')) {
    const cancel = await app.eval<boolean>(`(() => {
      const b = [...document.querySelectorAll(".chart-config-dialog button, .confirm-dialog button")].find((x) => /cancel/i.test(x.textContent));
      if (!b) return false;
      const r = b.getBoundingClientRect();
      const init = { bubbles: true, cancelable: true, view: window, clientX: r.left + 2, clientY: r.top + 2, button: 0 };
      b.dispatchEvent(new MouseEvent("mousedown", init)); b.dispatchEvent(new MouseEvent("mouseup", init)); b.dispatchEvent(new MouseEvent("click", init));
      return true;
    })()`);
    if (cancel) await app.waitFor('!document.querySelector(".chart-config-overlay")');
  }
});
