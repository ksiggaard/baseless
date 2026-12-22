import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");

test("narrow main containers turn left view tabs into a horizontal row", () => {
  assert.match(css, /\.main\s*\{[^}]*container-type:\s*inline-size/, ".main is a query container");
  const start = css.indexOf("@container main (max-width: 780px)");
  assert.ok(start >= 0, "responsive container query exists");
  const block = css.slice(start, css.indexOf("\n}", start));
  assert.match(block, /\.db-with-views:not\(\.top\)\s*\{[^}]*flex-direction:\s*column/, "stack views above the database on narrow widths");
  assert.match(block, /\.db-view-tabs\.left\s*\{[^}]*flex-direction:\s*row/, "left tabs become a horizontal row");
  assert.match(block, /\.db-view-tabs\.left\s*\{[^}]*width:\s*auto/, "horizontal bar stretches to available width");
});
