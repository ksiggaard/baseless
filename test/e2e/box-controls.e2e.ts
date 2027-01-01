import assert from "node:assert/strict";
import { test } from "node:test";
import { launchApp, sleep, type AppSession } from "./harness.ts";

// Slides box grouping (ADR-0163): the Cards layout makes one card per block
// group; Box ▸ wraps blocks into one `::: box` card, the inline title field
// edits the box title, and pasted `::: box` markdown stays grouped on save.
test("slides box controls: wrap in box, edit title, save ::: box, paste keeps grouping", async () => {
  let app: AppSession | null = await launchApp();
  try {
    const created = await app.eval<any>(`(async () => {
      const r = await window.baseless.request("create", { kind: "page", title: "Box test" });
      const id = r.result.id;
      const save = await window.baseless.request("save_page", {
        id, title: "Box test", properties: { page_type: "slides" },
        blocks: [
          { type: "h1", text: "Welcome to your presentation" },
          { type: "paragraph", text: "Intro." },
          { type: "divider", text: "" },
          { type: "h2", text: "Next slide" },
          { type: "bullet", text: "Add bullet points or images" },
          { type: "bullet", text: "Consecutive images become an image grid" },
          { type: "paragraph", text: "Hej" },
          { type: "bullet", text: "Hej" },
          { type: "bullet", text: "Hej" },
          { type: "paragraph", text: "He" },
        ],
      });
      return { id, ok: save.ok };
    })()`);
    assert.ok(created.ok, "saved slides page");
    await app.eval("window.location.reload()");
    await sleep(2500);
    await app.waitFor('!!document.querySelector(".sidebar .item")');
    await app.clickText("Box test", { selector: ".sidebar .item" });
    await app.waitFor('!!document.querySelector(".slides-preview-canvas")');
    await sleep(800);

    // Focus a block on slide 2 so the live preview shows slide 2.
    assert.ok(await app.eval<boolean>(`(() => {
      const rows = [...document.querySelectorAll(".slide-section-body .block-row")];
      const target = rows.find((r) => (r.textContent || "").trim() === "+Hej");
      if (!target) return false;
      const ed = target.querySelector(".block-editable") || target;
      const r = ed.getBoundingClientRect();
      ed.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, view: window, clientX: r.left + 4, clientY: r.top + 8, button: 0 }));
      return true;
    })()`), "focused the Hej block on slide 2");
    await sleep(800);
    const cardsBefore = await app.eval<number>('document.querySelectorAll(".slides-preview-canvas .slide-card, .slides-preview-canvas .slide-card-box").length');
    assert.equal(cardsBefore, 4, "the slide with a list + 3 blocks shows 4 cards");
    assert.equal(await app.eval<string>('document.querySelector(".slides-preview-canvas")?.dataset.slideLayout || ""'), "cards");

    // Right-click "Hej" → Box ▸ → Wrap in box.
    assert.ok(await app.eval<boolean>(`(() => {
      const rows = [...document.querySelectorAll(".slide-section-body .block-row")];
      const target = rows.find((r) => (r.textContent || "").trim() === "+Hej");
      if (!target) return false;
      const r = target.getBoundingClientRect();
      target.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, view: window, clientX: r.left + 20, clientY: r.top + 8 }));
      return true;
    })()`), "opened the block menu on Hej");
    await app.waitFor('!!document.querySelector(".block-menu")');
    await app.clickText("Box ▸", { selector: ".block-menu-item" });
    await app.waitFor('!!document.querySelector(".block-submenu")');
    const subText = await app.eval<string>('document.querySelector(".block-submenu")?.innerText || ""');
    for (const label of ["Wrap in box", "Note", "Tip", "Warning", "Success", "Danger", "Title"]) {
      assert.ok(subText.includes(label), `box submenu has ${label}`);
    }
    await app.clickText("Wrap in box", { selector: ".block-submenu .block-menu-item" });
    await sleep(700);
    assert.equal(await app.eval<number>('document.querySelectorAll(".slide-section-body .block-box").length'), 1, "editor shows a box card");
    assert.equal(await app.eval<number>('document.querySelectorAll(".slides-preview-canvas .slide-box").length'), 1, "preview shows the slide box");
    assert.equal(await app.eval<string>('document.querySelector(".slides-preview-canvas")?.dataset.slideLayout || ""'), "content", "a box keeps the content layout unless cards is chosen");

    // Give the box a title through the inline input; the preview title follows.
    assert.ok(await app.eval<boolean>(`(() => {
      const inp = document.querySelector(".slide-section-body .block-box-title-input");
      if (!inp) return false;
      inp.value = "Grouped";
      inp.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: "Grouped" }));
      inp.dispatchEvent(new Event("blur"));
      return true;
    })()`), "box title input present");
    await sleep(900);
    assert.equal(await app.eval<string>('document.querySelector(".slides-preview-canvas .slide-box-title")?.textContent || ""'), "Grouped");

    // The save writes `::: box` metadata (round-trips to markdown).
    const readBody = () => app!.eval<string>(`(async () => (await window.baseless.request("page", { id: ${JSON.stringify(created.id)} })).result?.body || "")()`);
    let saved = "";
    for (let i = 0; i < 30; i++) { saved = await readBody(); if (saved.includes("::: box")) break; await sleep(200); }
    assert.match(saved, /::: box (?:note )?Grouped\nHej\n:::/, `saved body keeps the box:\n${saved}`);

    // Pasting a `::: box` markdown block into an empty paragraph keeps it grouped.
    const pasted = await app.eval<boolean>(`(() => {
      const ed = document.querySelector(".slide-section-body .block-row.block-paragraph .block-editable");
      if (!ed) return false;
      ed.focus();
      const dt = new DataTransfer();
      dt.setData("text/plain", "::: box tip Pasted\\nPasted line\\n:::");
      ed.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: dt }));
      return true;
    })()`);
    assert.ok(pasted, "pasted markdown into a paragraph");
    await sleep(1200);
    let bodyAfterPaste = "";
    for (let i = 0; i < 30; i++) { bodyAfterPaste = await readBody(); if (bodyAfterPaste.includes("Pasted")) break; await sleep(200); }
    assert.match(bodyAfterPaste, /::: box tip Pasted\nPasted line\n:::/, `pasted box stays grouped on disk:\n${bodyAfterPaste}`);
    assert.deepEqual(app.errors, []);
  } finally {
    await app?.close();
  }
});
