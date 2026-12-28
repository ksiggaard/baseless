# ADR-0093: Export pages as PDF

- **Status:** accepted
- **Date:** 2026-12-28
- **Deciders:** Kasper (project owner)
- **Extends:** ADR-0008 (mobile snapshot), page block rendering

## Context

Users need to export a page as a PDF file including its text, formatting,
tables, embedded images and other page content. The app already renders pages
in Chromium (Electron), which provides a print-to-PDF engine that preserves
loaded images and styled content.

## Decision

- **Renderer:** the page `⋯` menu and the Super tool menu on a page expose
  **Export as PDF…**. `exportPagePdf` waits for page images and fonts to settle,
  then calls the new `page:export-pdf` IPC with the page title.
- **Main process:** `page:export-pdf` opens a native save dialog with a safe
  default filename from `electron/pdf-export.js` (`pdfFileName`: sanitizes
  invalid filename characters, removes duplicate `.pdf`, caps length). It calls
  `webContents.printToPDF({ printBackground: true, preferCSSPageSize: true })`
  and writes the PDF bytes to the chosen path.
- **Print styling:** a dedicated `@media print` stylesheet in
  `electron/renderer/styles.css` hides app chrome (sidebar, top strip, view
  topbar, menus, block controls, recording bars, preview/player controls) and
  lays out the open page on a white sheet with readable colors and page margins.
  Page blocks, images, tables, code, drawings and cards print without clipping.
  Both normal pages and pages opened in the card modal are supported.
- **Tests/docs:** `test/page-pdf-export.test.ts` pins filename sanitizing,
  renderer/main/preload wiring, super-menu item, print CSS tokens, guide and
  this ADR. `docs/guide/docs/02-pages.md` documents Export as PDF.

## Consequences

- Positive: one-click PDF export with local images and all rendered page
  blocks; no extra PDF library or network dependency; read-only/locked pages
  can still be exported.
- Negative / costs: PDF uses Chromium print layout rather than a bespoke
  paginating layout engine; interactive elements (video controls, AI buttons)
  are not interactive in the PDF; images that are not loaded within the wait
  window may be omitted.
- Invariants: export writes only the selected path; no workspace files are
  modified; print layout never includes app chrome.

## Alternatives considered

- **Generate PDF from markdown with a JS library** — rejected: would need to
  reimplement page block rendering and image handling and adds a heavy
  dependency; Electron already renders the exact page.
- **Use the operating system print dialog** — rejected as the primary flow for
  a direct PDF save; `printToPDF` gives a predictable file result.
