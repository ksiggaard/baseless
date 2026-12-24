# ADR-0043: Excel / ODS database import and export

- **Status:** accepted
- **Date:** 2026-12-23
- **Deciders:** Kasper (project owner)

## Context

Users want to bring spreadsheet data into databases and take database data
back out to Excel (`.xlsx`) and OpenDocument (`.ods`) files. Import must handle
multiple sheets, row/column selection, per-column types, a required title
for every row (including deriving one when the sheet has no title column), and
a dry run that surfaces conflicting fields before writing anything.

## Decision

- **Library:** use the SheetJS `xlsx` package (added as a runtime dependency)
  in the Electron main process only (`electron/spreadsheet.js`). It reads and
  writes both `.xlsx` and `.ods`; the renderer never parses workbook bytes.
  Values are converted to plain JSON-safe cell values (dates as ISO strings).
- **IPC:** `spreadsheet:import` opens a file dialog, parses the workbook and
  returns `{ fileName, sheets: [{ name, rows }] }`; `spreadsheet:export` takes
  `{ format, fileName, sheets }`, opens a save dialog and writes the workbook.
  Preload exposes `pickSpreadsheetImport` / `exportSpreadsheet`.
- **Pure import model:** `electron/renderer/spreadsheet-import.js` owns the
  deterministic planning: `buildImportConfig` infers column types and a title
  source; `buildImportPlan` maps columns to existing/new database columns,
  converts cell values by type (numbers, checkboxes, dates, selects,
  multi-selects), creates select options from imported values, derives titles
  (`column`, `concat` pattern or `unique` prefix), and reports conflicts as
  warnings; `buildExportMatrix` turns a full `table` response into header +
  rows using column labels.
- **UI:** database toolbar **Import** opens a two-step wizard (configure sheet,
  header/data row range, columns/types, title source → dry-run preview with
  conflicts and confirm) and **Export** opens a menu for `.xlsx` or `.ods`.
  Import is hidden in read-only/locked databases; export stays available.
  Writes use existing core commands (`add_column`, `add_row` with
  `templateId: ""`), so no new protocol commands or workspace format changes
  are needed.
- **Docs/tests:** update the bundled guide; tests cover xlsx/ods round-trip
  (`test/spreadsheet.test.ts`) and the pure import/export model plus UI wiring
  (`test/spreadsheet-import.test.ts`).

## Consequences

- Positive: works offline with no server; the dry run makes type/title/data
  conflicts explicit before mutation; selected spreadsheets round-trip through
  both formats; no workspace migration is required.
- Negative / costs: adds a runtime dependency with known audit findings in
  the npm 0.18.5 release; import performs one `add_row` op per row, so very
  large sheets may be slow and create many small log segments. Formulas,
  relations, rollups and attachments are imported as plain values (formula
  formulas are not executed).
- Invariants/tests: workbook read/write keeps sheet names and cell values;
  existing columns keep their type; invalid cells/titles become dry-run
  warnings; workbook parsing stays out of the renderer.
