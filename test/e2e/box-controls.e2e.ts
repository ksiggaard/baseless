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

// Typed container markdown (ADR-0165): typing `::: box` …, content, `:::` in
// the editor converts the typed range into a real box when the closing `:::`
// line is typed; the slide preview shows the box and the saved markdown is canonical.
test("typing ::: box and a closing ::: in the editor converts the typed lines into a box", async () => {
  const app = await launchApp();
  const typeInto = (uid: string, text: string) => app.eval<boolean>(`(() => {
    const row = document.querySelector('.slide-section-body .block-row[data-block-uid="${uid}"]');
    const ed = row?.querySelector(".block-editable");
    if (!ed) return false;
    ed.focus();
    ed.textContent = ${JSON.stringify(text)};
    ed.__raw = ${JSON.stringify(text)};
    ed.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: ${JSON.stringify(text)} }));
    return true;
  })()`);
  const plusBelow = (uid: string) => app.eval<boolean>(`(() => {
    const btn = document.querySelector('.slide-section-body .block-row[data-block-uid="${uid}"] .block-plus');
    if (!btn) return false;
    btn.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, view: window }));
    return true;
  })()`);
  const activeUid = () => app.eval<string>('document.activeElement?.closest?.(".block-row")?.dataset.blockUid || ""');
  try {
    const created = await app.eval<any>(`(async () => {
      const r = await window.baseless.request("create", { kind: "page", title: "Typed box" });
      const id = r.result.id;
      await window.baseless.request("save_page", {
        id, title: "Typed box", properties: { page_type: "slides" },
        blocks: [{ type: "h2", text: "Next slide" }, { type: "paragraph", text: "" }],
      });
      return { id };
    })()`);
    await app.eval("window.location.reload()");
    await sleep(2500);
    await app.waitFor('!!document.querySelector(".sidebar .item")');
    await app.clickText("Typed box", { selector: ".sidebar .item" });
    await app.waitFor('!!document.querySelector(".slides-preview-canvas")');
    await sleep(700);
    // Typed `::: box tip Typed` header in the empty paragraph.
    const headerUid = await app.eval<string>('document.querySelector(".slide-section-body .block-row.block-paragraph")?.dataset.blockUid || ""');
    assert.ok(await typeInto(headerUid, "::: box tip Typed"), "typed the box header");
    await sleep(200);
    assert.equal(await app.eval<number>('document.querySelectorAll(".slide-section-body .block-box").length'), 0, "header alone does not convert yet");
    // Content blocks below it: a bullet list item and a paragraph.
    assert.ok(await plusBelow(headerUid));
    await sleep(250);
    assert.ok(await typeInto(await activeUid(), "- Add bullet points or images"));
    await sleep(250);
    const bulletUid = await app.eval<string>('document.querySelector(".slide-section-body .block-row.block-bullet")?.dataset.blockUid || ""');
    assert.ok(await plusBelow(bulletUid));
    await sleep(250);
    assert.ok(await typeInto(await activeUid(), "Consecutive images become an image grid"));
    await sleep(250);
    const lastUid = await activeUid();
    assert.ok(await plusBelow(lastUid));
    await sleep(250);
    // Typing the closing ::: line converts the typed range above it.
    assert.ok(await typeInto(await activeUid(), ":::"));
    await sleep(900);
    const state = await app.eval<any>(`({
      boxes: document.querySelectorAll(".slide-section-body .block-box").length,
      boxTitle: document.querySelector(".slide-section-body .block-box-title-input")?.value || "",
      rows: [...document.querySelectorAll(".slide-section-body .block-row")].map((r) => (r.textContent || "").trim()),
      previewBox: document.querySelectorAll(".slides-preview-canvas .slide-box").length,
      previewCards: document.querySelectorAll(".slides-preview-canvas .slide-card, .slides-preview-canvas .slide-card-box").length,
      previewBoxTitle: document.querySelector(".slides-preview-canvas .slide-box-title")?.textContent || "",
    })`);
    assert.equal(state.boxes, 1, "the typed range became a box");
    assert.equal(state.boxTitle, "Typed", "box variant/title parsed from the typed header");
    assert.ok(!state.rows.some((t: string) => t === "+:::" || t === "+::: box tip Typed"), `delimiter rows are gone: ${JSON.stringify(state.rows)}`);
    assert.equal(state.previewBox, 1, "the slide preview shows one box");
    assert.equal(state.previewBoxTitle, "Typed");
    assert.equal(state.previewCards, 0, "the box slide uses the content layout");
    const readBody = () => app.eval<string>(`(async () => (await window.baseless.request("page", { id: ${JSON.stringify(created.id)} })).result?.body || "")()`);
    let body = "";
    for (let i = 0; i < 30; i++) { body = await readBody(); if (body.includes("::: box")) break; await sleep(200); }
    assert.match(body, /::: box tip Typed\n- Add bullet points or images\n\nConsecutive images become an image grid\n:::/, `saved markdown:\n${body}`);
    assert.deepEqual(app.errors, []);
  } finally {
    await app.close();
  }
});

// Editing any block of a typed container range converts once it is valid: fix
// a typo in the header (or fill in content) after the closing ::: was typed.
test("fixing a typed header in the editor converts the already-typed range", async () => {
  const app = await launchApp();
  const typeInto = (uid: string, text: string) => app.eval<boolean>(`(() => {
    const row = document.querySelector('.slide-section-body .block-row[data-block-uid="${uid}"]');
    const ed = row?.querySelector(".block-editable");
    if (!ed) return false;
    ed.focus();
    ed.textContent = ${JSON.stringify(text)};
    ed.__raw = ${JSON.stringify(text)};
    ed.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: ${JSON.stringify(text)} }));
    return true;
  })()`);
  const plusBelow = (uid: string) => app.eval<boolean>(`(() => {
    const btn = document.querySelector('.slide-section-body .block-row[data-block-uid="${uid}"] .block-plus');
    if (!btn) return false;
    btn.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, view: window }));
    return true;
  })()`);
  const activeUid = () => app.eval<string>('document.activeElement?.closest?.(".block-row")?.dataset.blockUid || ""');
  try {
    await app.eval(`(async () => {
      const r = await window.baseless.request("create", { kind: "page", title: "Typo box" });
      await window.baseless.request("save_page", {
        id: r.result.id, title: "Typo box", properties: { page_type: "slides" },
        blocks: [{ type: "h2", text: "Slide Three" }, { type: "paragraph", text: "" }],
      });
    })()`);
    await app.eval("window.location.reload()");
    await sleep(2500);
    await app.waitFor('!!document.querySelector(".sidebar .item")');
    await app.clickText("Typo box", { selector: ".sidebar .item" });
    await app.waitFor('!!document.querySelector(".slides-preview-canvas")');
    await sleep(700);
    // Type the whole range with a typo in the header, including the closing :::.
    const headerUid = await app.eval<string>('document.querySelector(".slide-section-body .block-row.block-paragraph")?.dataset.blockUid || ""');
    const lines = ["::: columms", "::: column", "column", ":::", "::: column 2", "Column 2", ":::", ":::"];
    let uid = headerUid;
    for (let i = 0; i < lines.length; i++) {
      if (i > 0) { assert.ok(await plusBelow(uid)); await sleep(200); uid = await activeUid(); }
      assert.ok(await typeInto(uid, lines[i]!));
      await sleep(120);
    }
    await sleep(400);
    assert.equal(await app.eval<number>('document.querySelectorAll(".slide-section-body .column-row").length'), 0, "a typo in the header keeps the lines as text");
    // Fix the typo in the header: the typed range is valid now and converts.
    assert.ok(await typeInto(headerUid, "::: columns"));
    await sleep(800);
    const state = await app.eval<any>(`({
      columnRows: document.querySelectorAll(".slide-section-body .column-row").length,
      rows: [...document.querySelectorAll(".slide-section-body .block-row")].map((r) => (r.textContent || "").trim()),
      previewCols: document.querySelectorAll(".slides-preview-canvas .slide-columns").length,
    })`);
    assert.equal(state.columnRows, 1, "fixing the header converts the typed range into columns");
    assert.ok(!state.rows.some((t: string) => t === "+:::" || t === "+::: columms"), `delimiter rows are gone: ${JSON.stringify(state.rows)}`);
    assert.equal(state.previewCols, 1, "the slide preview shows columns");
    assert.deepEqual(app.errors, []);
  } finally {
    await app.close();
  }
});
