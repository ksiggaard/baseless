import assert from "node:assert/strict";
import { test } from "node:test";
import { launchApp, sampleWorkspace, sleep } from "./harness.ts";

// The slide preview header's help (?) button explains slide syntax: dividers,
// steps, boxes, columns, nesting and the Cards grouping rule, with an example.
test("slide syntax help popover opens from the preview header and closes on Escape/outside click", async () => {
  const app = await launchApp({ workspace: sampleWorkspace() });
  try {
    await app.clickText("Slides — every layout", { selector: ".sidebar .item" });
    await sleep(500);
    await app.waitFor('!!document.querySelector(".slides-preview-canvas") && !!document.querySelector(".slides-help-btn")');
    await app.click(".slides-help-btn");
    await app.waitFor('!!document.querySelector(".slides-help-popover")');
    const info = await app.eval<any>(`(() => {
      const pop = document.querySelector(".slides-help-popover");
      const btn = document.querySelector(".slides-help-btn");
      const preview = document.querySelector("[data-slides-preview]");
      const p = pop.getBoundingClientRect();
      const pv = preview.getBoundingClientRect();
      const overlap = p.left < pv.right && p.right > pv.left && p.top < pv.bottom && p.bottom > pv.top;
      const cols = pop.querySelector(".slides-help-columns");
      return {
        text: pop.innerText,
        role: pop.getAttribute("role"),
        label: pop.getAttribute("aria-label"),
        btnLabel: btn.getAttribute("aria-label"),
        inViewport: p.left >= 0 && p.top >= 0 && p.right <= window.innerWidth + 0.5 && p.bottom <= window.innerHeight + 0.5,
        overlap,
        examples: pop.querySelectorAll(".slides-help-code").length,
        width: Math.round(p.width),
        columnCount: cols ? getComputedStyle(cols).columnCount : "none",
        height: Math.round(p.height),
        scrolls: pop.scrollHeight > pop.clientHeight + 4,
      };
    })()`);
    const text = String(info.text).toLowerCase();
    for (const token of ["slide syntax", "---", "+++", "::: box", "::: columns", "::: column 2", "cards layout", "box ▸", "nest"]) {
      assert.ok(text.includes(token), `help popover mentions ${token}`);
    }
    assert.equal(info.role, "dialog");
    assert.equal(info.label, "Slide syntax");
    assert.match(info.btnLabel, /Slide syntax help/);
    assert.ok(info.examples >= 4, "syntax snippets are shown");
    assert.ok(info.width >= 600, `help popover is wide: ${info.width}`);
    assert.equal(info.columnCount, "2", "sections flow in two columns");
    assert.ok(info.inViewport, "popover stays inside the window");
    // Beside the preview when there is room; otherwise it may cover the
    // preview, but then the whole cheat sheet must be readable without scrolling.
    assert.ok(!info.overlap || !info.scrolls, "the help stays readable (no cramped scroll when covering the preview)");
    // Escape closes it.
    await app.key("Escape");
    await sleep(150);
    assert.equal(await app.eval<boolean>('!!document.querySelector(".slides-help-popover")'), false, "Escape closes the help popover");
    // The button toggles: open, click again closes.
    await app.click(".slides-help-btn");
    await app.waitFor('!!document.querySelector(".slides-help-popover")');
    await app.click(".slides-help-btn");
    await sleep(150);
    assert.equal(await app.eval<boolean>('!!document.querySelector(".slides-help-popover")'), false, "clicking the help button again closes it");
    // Clicking outside closes it.
    await app.click(".slides-help-btn");
    await app.waitFor('!!document.querySelector(".slides-help-popover")');
    await app.eval('document.querySelector(".slides-preview-counter")?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, view: window }))');
    await sleep(150);
    assert.equal(await app.eval<boolean>('!!document.querySelector(".slides-help-popover")'), false, "outside click closes the help popover");
    assert.deepEqual(app.errors, []);
  } finally {
    await app.close();
  }
});
