import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { writeSpreadsheetFile, readSpreadsheetFile } from "../electron/spreadsheet.js";

test("writes and reads xlsx and ods workbooks with multiple sheets", () => {
  const dir = join(process.env.TMPDIR || "/tmp", `baseless-spreadsheet-${process.pid}`);
  mkdirSync(dir, { recursive: true });
  try {
    const sheets = [
      { name: "People", rows: [["Name", "Age"], ["Alice", 30], ["Bob", 42]] },
      { name: "Notes", rows: [["Note"], ["Hello"]] },
    ];
    for (const format of ["xlsx", "ods"] as const) {
      const path = join(dir, `test.${format}`);
      const res = writeSpreadsheetFile(path, { format, sheets });
      assert.equal(res.ok, true, `wrote ${format}`);
      const read = readSpreadsheetFile(path);
      assert.equal(read.sheets.length, 2, `${format} sheet count`);
      assert.equal(read.sheets[0]?.name, "People");
      assert.deepEqual(read.sheets[0]?.rows[0], ["Name", "Age"]);
      assert.equal(read.sheets[0]?.rows[1]?.[1], 30);
      assert.equal(read.sheets[1]?.rows[1]?.[0], "Hello");
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
