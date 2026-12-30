import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, existsSync } from "node:fs";
import { pdfFileName } from "../electron/pdf-export.js";
import { superMenuItems } from "../electron/renderer/super-menu.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const pageMenu = readFileSync(new URL("../electron/renderer/features/page-menu.ts", import.meta.url), "utf8");
const main = readFileSync(new URL("../electron/main.js", import.meta.url), "utf8");
const preload = readFileSync(new URL("../electron/preload.cjs", import.meta.url), "utf8");
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0093-page-pdf-export.md", import.meta.url), "utf8");
const adrIndex = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");

test("pdfFileName produces a safe .pdf filename from a page title", () => {
  assert.equal(pdfFileName("My Page"), "My Page.pdf");
  assert.equal(pdfFileName('  Plan: Q1/Q2?  '), "Plan Q1 Q2.pdf");
  assert.equal(pdfFileName(""), "page.pdf");
  assert.equal(pdfFileName("   "), "page.pdf");
  assert.equal(pdfFileName("report.pdf"), "report.pdf");
  assert.equal(pdfFileName("a".repeat(300)).length <= 124, true);
});

test("page PDF export is wired through the page menu, super menu, preload and print IPC", () => {
  assert.match(main, /import \{ pdfFileName \} from "\.\/pdf-export\.js"/);
  assert.match(main, /ipcMain\.handle\("page:export-pdf"/);
  assert.match(main, /printToPDF\(\{\s*printBackground:\s*true/);
  assert.match(main, /showSaveDialog/);
  assert.match(preload, /exportPagePdf:\s*\(payload\)\s*=>\s*ipcRenderer\.invoke\("page:export-pdf"/);
  assert.match(app, /api\.exportPagePdf\?\.\(/);
  assert.match(app, /function exportPagePdf\(/);
  assert.match(pageMenu, /Export as PDF/);
  const items = superMenuItems({ selection: { kind: "page", id: "DOC-1", data: { title: "My page" } } });
  assert.ok(items.some((it: any) => it.id === "page-export-pdf" && /PDF/i.test(it.label)));
  const dbItems = superMenuItems({ selection: { kind: "database", id: "TBL-1", data: { name: "DB" } } });
  assert.ok(!dbItems.some((it: any) => it.id === "page-export-pdf"));
  assert.match(css, /@media print/);
  for (const sel of [".sidebar", ".topstrip", ".fmt-bar", ".block-controls", ".audio-bar", ".video-bar", ".card-modal-toolbar"]) {
    assert.ok(css.includes(sel), `print styles mention ${sel}`);
  }
  assert.match(css, /@page/);
  assert.ok(existsSync(new URL("../electron/pdf-export.d.ts", import.meta.url)));
  assert.match(guide, /PDF/i);
  assert.match(guide, /Export as PDF/i);
  assert.match(adr, /PDF/i);
  assert.match(adr, /image/i);
  assert.match(adrIndex, /0093-page-pdf-export\.md/);
});
