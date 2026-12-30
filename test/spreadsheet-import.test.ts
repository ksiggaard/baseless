import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { buildImportConfig, buildImportPlan, buildExportMatrix, convertCellValue } from "../electron/renderer/spreadsheet-import.js";

test("import config infers column types and picks a title source", () => {
  const sheet = {
    name: "Sheet1",
    rows: [
      ["Name", "Age", "Active", "Joined"],
      ["Alice", 30, true, "2026-01-02"],
      ["Bob", 42, false, "2026-02-03"],
    ],
  };
  const defs = [
    { id: "COL-t", key: "title", label: "Name", field_type: "scalar", config: { prop_type: "text" } },
    { id: "COL-a", key: "age", label: "Age", field_type: "scalar", config: { prop_type: "number" } },
  ];
  const cfg = buildImportConfig(sheet, defs);
  assert.equal(cfg.headerRow, 1);
  assert.equal(cfg.firstDataRow, 2);
  assert.equal(cfg.lastDataRow, 3);
  assert.equal(cfg.titleMode, "column");
  assert.equal(cfg.titleColumn, 0);
  assert.deepEqual(cfg.columns.map((c: any) => c.header), ["Name", "Age", "Active", "Joined"]);
  assert.deepEqual(cfg.columns.map((c: any) => c.type), ["text", "number", "checkbox", "date"]);
  assert.equal(cfg.columns[1]?.existingKey, "age");
  assert.equal(cfg.columns[0]?.existingKey, "title");
});

test("import plan maps existing/new columns, converts cells and reports conflicts", () => {
  const sheet = {
    name: "Sheet1",
    rows: [
      ["Name", "Age", "Active", "Joined", "Tags"],
      ["Alice", 30, "yes", "2026-01-02", "a, b"],
      ["Bob", "notnum", "no", "bad-date", "c"],
    ],
  };
  const defs = [
    { id: "COL-t", key: "title", label: "Name", field_type: "scalar", config: { prop_type: "text" } },
    { id: "COL-a", key: "age", label: "Age", field_type: "scalar", config: { prop_type: "number" } },
  ];
  const cfg = buildImportConfig(sheet, defs);
  cfg.titleMode = "column";
  cfg.titleColumn = 0;
  cfg.columns[2]!.type = "checkbox";
  cfg.columns[3]!.type = "date";
  cfg.columns[4]!.type = "multi_select";
  const plan = buildImportPlan(sheet, cfg, defs, []);
  const byHeader = Object.fromEntries(plan.columns.map((c: any) => [c.header, c]));
  assert.equal(byHeader.Name.action, "title");
  assert.equal(byHeader.Age.action, "existing");
  assert.equal(byHeader.Age.targetKey, "age");
  assert.equal(byHeader.Active.action, "new");
  assert.equal(byHeader.Active.type, "checkbox");
  assert.equal(byHeader.Active.field_type, "scalar");
  assert.equal(byHeader.Tags.action, "new");
  assert.equal(byHeader.Tags.field_type, "set");
  assert.deepEqual(byHeader.Tags.config.options.map((o: any) => o.name), ["a", "b", "c"]);
  assert.equal(plan.rows.length, 2);
  assert.equal(plan.rows[0]?.title, "Alice");
  assert.equal(plan.rows[0]?.fields.title, "Alice");
  assert.equal(plan.rows[0]?.fields.age, 30);
  assert.equal(plan.rows[0]?.fields.active, true);
  assert.equal(plan.rows[0]?.fields.tags?.length, 2);
  assert.equal(plan.rows[1]?.title, "Bob");
  assert.equal(plan.rows[1]?.fields.age, undefined);
  assert.ok(plan.warnings.some((w: any) => /notnum|number/i.test(w.message)), "invalid number warning");
  assert.ok(plan.warnings.some((w: any) => /date/i.test(w.message)), "invalid date warning");
});

test("title pattern concatenation and unique id modes avoid empty titles", () => {
  const sheet = {
    name: "S",
    rows: [
      ["First", "Last"],
      ["Ada", "Lovelace"],
      ["", ""],
    ],
  };
  const cfg = buildImportConfig(sheet, []);
  cfg.titleMode = "concat";
  cfg.titlePattern = "{First} {Last}";
  const plan = buildImportPlan(sheet, cfg, [], []);
  assert.equal(plan.rows.length, 1, "blank row skipped");
  assert.equal(plan.rows[0]?.title, "Ada Lovelace");

  const cfg2 = buildImportConfig(sheet, []);
  cfg2.titleMode = "unique";
  cfg2.idPrefix = "IMP";
  const plan2 = buildImportPlan(sheet, cfg2, [], []);
  assert.equal(plan2.rows[0]?.title, "IMP 1");
});

test("cell conversion handles numbers, booleans, dates and invalid values", () => {
  assert.deepEqual(convertCellValue("1,234.5", "number"), { value: 1234.5, problem: null });
  assert.equal(convertCellValue("nope", "number").problem !== null, true);
  assert.equal(convertCellValue("yes", "checkbox").value, true);
  assert.equal(convertCellValue("no", "checkbox").value, false);
  assert.equal(convertCellValue("2026-01-02T10:30:00Z", "date").value, "2026-01-02T10:30");
  assert.equal(convertCellValue("a; b, c", "multi_select").value.length, 3);
});

test("export matrix uses column labels and all rows", () => {
  const matrix = buildExportMatrix({
    name: "Tasks",
    column_defs: [
      { key: "title", label: "Name" },
      { key: "score", label: "Score" },
      { key: "tags", label: "Tags" },
    ],
    rows: [
      { id: "R1", Name: "One", Score: 10, Tags: ["a", "b"] },
      { id: "R2", Name: "Two", Score: null, Tags: [] },
    ],
  });
  assert.deepEqual(matrix[0], ["Name", "Score", "Tags"]);
  assert.deepEqual(matrix[1], ["One", 10, "a, b"]);
  assert.deepEqual(matrix[2], ["Two", "", ""]);
});

test("renderer and main expose spreadsheet import/export wiring and guide docs", () => {
  const main = readFileSync(new URL("../electron/main.js", import.meta.url), "utf8");
  const preload = readFileSync(new URL("../electron/preload.cjs", import.meta.url), "utf8");
  const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");
  const pageMenu = readFileSync(new URL("../electron/renderer/features/page-menu.ts", import.meta.url), "utf8");
  const guide = readFileSync(new URL("../docs/guide/docs/03-databases.md", import.meta.url), "utf8");
  for (const token of ['spreadsheet:import', 'spreadsheet:export']) assert.ok(main.includes(token), token);
  for (const token of ['pickSpreadsheetImport', 'exportSpreadsheet']) assert.ok(preload.includes(token), token);
  for (const token of ["Import spreadsheet", "Export", "buildImportPlan", "buildImportConfig", "buildExportMatrix"]) {
    assert.ok(app.includes(token), token);
  }
  assert.match(guide, /Excel/i);
  assert.match(guide, /xlsx/i);
  assert.match(guide, /ods/i);
  assert.match(guide, /dry run|dry-run/i);
});

test("spreadsheet import and export live in the database menu, not the view toolbar", () => {
  const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");
  const pageMenu = readFileSync(new URL("../electron/renderer/features/page-menu.ts", import.meta.url), "utf8");
  const guide = readFileSync(new URL("../docs/guide/docs/03-databases.md", import.meta.url), "utf8");
  const viewBar = /function renderDbViewBar\(tableId, data, addRow = null\)[\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(viewBar, "found renderDbViewBar");
  assert.doesNotMatch(viewBar, /db-import-btn|db-export-btn|openSpreadsheetImport\(tableId|openSpreadsheetExportMenu/);
  assert.doesNotMatch(app, /function openSpreadsheetExportMenu|function closeSpreadsheetExportMenu/);
  const menu = /function renderPageMenu\(\)[\s\S]*?\n  \}/.exec(pageMenu)?.[0] ?? "";
  assert.ok(menu, "found renderPageMenu");
  assert.match(menu, /Import data…/);
  assert.match(menu, /Export data/);
  assert.match(menu, /const renderExportSubmenu = \(\) =>/);
  assert.match(menu, /Excel workbook \(\.xlsx\)/);
  assert.match(menu, /OpenDocument spreadsheet \(\.ods\)/);
  assert.match(menu, /openSpreadsheetImport\(/);
  assert.match(menu, /exportDatabaseSpreadsheet\(/);
  assert.match(guide, /Open the database's `⋯` menu and choose \*\*Import data…\*\*\s+or \*\*Export data\*\*\./);
  assert.doesNotMatch(guide, /Import.*Export.*database toolbar/i);
});
