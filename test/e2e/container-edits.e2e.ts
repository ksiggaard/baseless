import assert from "node:assert/strict";
import { test } from "node:test";
import { launchApp, sleep, type AppSession } from "./harness.ts";

// Editing inside a rendered column cell or box must act on the real blocks:
// text persists to the saved markdown, and adding a block below a cell keeps
// it inside that column (and keeps the slide preview on the right slide).
async function openPage(app: AppSession, title: string, body: string): Promise<string> {
  const created = await app.eval<any>(`(async () => {
    const r = await window.baseless.request("create", { kind: "page", title: ${JSON.stringify(title)} });
    const id = r.result.id;
    await window.baseless.request("save_page", { id, title: ${JSON.stringify(title)}, properties: { page_type: "slides" }, body: ${JSON.stringify(body)} });
    return { id };
  })()`);
  await app.eval("window.location.reload()");
  await sleep(2500);
  await app.waitFor('!!document.querySelector(".sidebar .item")');
  await app.clickText(title, { selector: ".sidebar .item" });
  await app.waitFor('!!document.querySelector(".slides-preview-canvas")');
  await sleep(800);
  return created.id;
}

test("editing a column cell persists to the saved markdown and keeps the preview on the slide", async () => {
  const app = await launchApp();
  try {
    const id = await openPage(app, "Cell persist", [
      "## Slide one", "", "first body", "", "---", "",
      "## Slide two", "", "::: columns", "::: column", "Left", ":::", "::: column 2", "Right", ":::", ":::", "",
    ].join("\n"));
    const uidOfText = (text: string) => app.eval<string>(`(() => {
      const row = [...document.querySelectorAll(".slide-section-body .column-cell .block-row")].find((r) => (r.textContent || "").trim().endsWith(${JSON.stringify(text)}));
      return row?.dataset.blockUid || "";
    })()`);
    const leftUid = await uidOfText("Left");
    assert.ok(leftUid, "rendered the Left column cell");
    // Click into the Left cell so the preview shows slide 2.
    await app.eval(`(() => {
      const row = document.querySelector('.slide-section-body .block-row[data-block-uid="${leftUid}"]');
      row.scrollIntoView({ block: "center" });
      const ed = row.querySelector(".block-editable");
      const r = ed.getBoundingClientRect();
      ed.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, view: window, clientX: r.left + 6, clientY: r.top + 8, button: 0 }));
    })()`);
    await sleep(600);
    assert.equal(await app.eval<string>('document.querySelector(".slides-preview-counter")?.textContent || ""'), "Slide 2 of 2");
    // Type into the cell.
    await app.eval(`(() => {
      const row = document.querySelector('.slide-section-body .block-row[data-block-uid="${leftUid}"]');
      const ed = row.querySelector(".block-editable");
      ed.focus();
      ed.textContent = "Left edited";
      ed.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: "Left edited" }));
    })()`);
    await sleep(1100);
    const readBody = () => app.eval<string>(`(async () => (await window.baseless.request("page", { id: ${JSON.stringify(id)} })).result?.body || "")()`);
    let body = "";
    for (let i = 0; i < 30; i++) { body = await readBody(); if (body.includes("Left edited")) break; await sleep(200); }
    assert.match(body, /::: column\nLeft edited\n:::/, `cell edit saved to markdown:\n${body}`);
    // A second click on the same (already active) block still keeps the preview.
    await app.eval(`(() => {
      const row = document.querySelector('.slide-section-body .block-row[data-block-uid="${leftUid}"]');
      const ed = row.querySelector(".block-editable");
      const r = ed.getBoundingClientRect();
      ed.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, view: window, clientX: r.left + 6, clientY: r.top + 8, button: 0 }));
    })()`);
    await sleep(400);
    assert.equal(await app.eval<string>('document.querySelector(".slides-preview-counter")?.textContent || ""'), "Slide 2 of 2");
    assert.deepEqual(app.errors, []);
  } finally {
    await app.close();
  }
});

test("the + button in a column cell adds a block inside that column, not at the top of the slide", async () => {
  const app = await launchApp();
  try {
    const id = await openPage(app, "Cell plus", [
      "## Slide one", "", "first body", "", "---", "",
      "## Slide two", "", "::: columns", "::: column", "Left", ":::", "::: column 2", "Right", ":::", ":::", "",
    ].join("\n"));
    const leftUid = await app.eval<string>(`(() => {
      const row = [...document.querySelectorAll(".slide-section-body .column-cell .block-row")].find((r) => (r.textContent || "").trim().endsWith("Left"));
      return row?.dataset.blockUid || "";
    })()`);
    assert.ok(leftUid);
    // Click into the Left cell (preview -> slide 2), then click its + button.
    await app.eval(`(() => {
      const row = document.querySelector('.slide-section-body .block-row[data-block-uid="${leftUid}"]');
      row.scrollIntoView({ block: "center" });
      const ed = row.querySelector(".block-editable");
      const r = ed.getBoundingClientRect();
      ed.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, view: window, clientX: r.left + 6, clientY: r.top + 8, button: 0 }));
    })()`);
    await sleep(500);
    await app.eval(`(() => {
      const btn = document.querySelector('.slide-section-body .block-row[data-block-uid="${leftUid}"] .block-plus');
      btn.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, view: window }));
    })()`);
    await sleep(500);
    const st = await app.eval<any>(`(() => {
      const cells = [...document.querySelectorAll(".slide-section-body .column-row .column-cell")];
      return {
        counter: document.querySelector(".slides-preview-counter")?.textContent || "",
        heading: document.querySelector(".slides-preview-canvas .slide-heading")?.textContent || "",
        firstCellRows: [...(cells[0]?.querySelectorAll(".block-row") || [])].map((r) => (r.textContent || "").trim()),
        active: document.querySelector(".block-row.block-active")?.closest(".column-cell") ? "in-cell" : "outside",
        firstRowText: [...document.querySelectorAll(".slide-section-body .block-row")].slice(0, 4).map((r) => (r.textContent || "").trim()),
      };
    })()`);
    assert.equal(st.firstCellRows.length, 2, `the new block joined the Left column: ${JSON.stringify(st.firstCellRows)}`);
    assert.equal(st.active, "in-cell", "the new block is focused inside the column cell");
    assert.equal(st.counter, "Slide 2 of 2", "the preview stays on slide 2 (not reset to slide 1)");
    assert.ok(!st.firstRowText.some((t: string) => t === "+"), `no stray empty block at the top of the slide: ${JSON.stringify(st.firstRowText)}`);
    // Type into the new block: it persists inside the same ::: column section.
    const newUid = await app.eval<string>('document.activeElement?.closest?.(".block-row")?.dataset.blockUid || ""');
    await app.eval(`(() => {
      const row = document.querySelector('.slide-section-body .block-row[data-block-uid="${newUid}"]');
      const ed = row.querySelector(".block-editable");
      ed.focus();
      ed.textContent = "Left two";
      ed.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: "Left two" }));
    })()`);
    const readBody = () => app.eval<string>(`(async () => (await window.baseless.request("page", { id: ${JSON.stringify(id)} })).result?.body || "")()`);
    let body = "";
    for (let i = 0; i < 30; i++) { body = await readBody(); if (body.includes("Left two")) break; await sleep(200); }
    assert.match(body, /::: column\nLeft\n\nLeft two\n:::[\s\S]*::: column 2\nRight\n:::/, `new block stays in the Left column:\n${body}`);
    assert.deepEqual(app.errors, []);
  } finally {
    await app.close();
  }
});

test("editing a block inside a box persists to the saved markdown", async () => {
  const app = await launchApp();
  try {
    const id = await openPage(app, "Box persist", [
      "## Box slide", "", "::: box tip T", "Box line", ":::", "",
    ].join("\n"));
    const uid = await app.eval<string>(`(() => {
      const row = [...document.querySelectorAll(".slide-section-body .block-box .block-row")].find((r) => (r.textContent || "").trim().endsWith("Box line"));
      return row?.dataset.blockUid || "";
    })()`);
    assert.ok(uid, "rendered the boxed line");
    await app.eval(`(() => {
      const row = document.querySelector('.slide-section-body .block-row[data-block-uid="${uid}"]');
      const ed = row.querySelector(".block-editable");
      ed.focus();
      ed.textContent = "Box edited";
      ed.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: "Box edited" }));
    })()`);
    await sleep(1100);
    const readBody = () => app.eval<string>(`(async () => (await window.baseless.request("page", { id: ${JSON.stringify(id)} })).result?.body || "")()`);
    let body = "";
    for (let i = 0; i < 30; i++) { body = await readBody(); if (body.includes("Box edited")) break; await sleep(200); }
    assert.match(body, /::: box tip T\nBox edited\n:::/, `box edit saved to markdown:\n${body}`);
    assert.deepEqual(app.errors, []);
  } finally {
    await app.close();
  }
});
