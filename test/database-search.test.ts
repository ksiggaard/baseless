import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { filterRowsBySearch, searchableText } from "../electron/renderer/database-search.js";
import { readRendererSource } from "./renderer-source.ts";

const defs = [
  { key: "title", label: "Name" },
  { key: "status", label: "Status" },
  { key: "budget", label: "Budget" },
  { key: "tags", label: "Tags" },
  { key: "done", label: "Done" },
  { key: "hidden", label: "Hidden" },
];
const rows = [
  { id: "r1", Name: "Alpha launch", Status: "Active", Budget: 1200, Tags: ["web", "urgent"], Done: true, Hidden: "secret-one" },
  { id: "r2", Name: "Beta launch", Status: "Paused", Budget: 450, Tags: ["mobile"], Done: false, Hidden: "secret-two" },
  { id: "r3", Name: "Gamma", Status: "Active", Budget: null, Tags: [], Done: false, Hidden: "alpha" },
];

test("database search matches text across only the visible columns", () => {
  const visible = ["title", "status", "budget", "tags", "done"];
  assert.deepEqual(filterRowsBySearch(rows, defs, visible, "").map((r: any) => r.id), ["r1", "r2", "r3"]);
  assert.deepEqual(filterRowsBySearch(rows, defs, visible, "   ").map((r: any) => r.id), ["r1", "r2", "r3"]);
  assert.deepEqual(filterRowsBySearch(rows, defs, visible, "alpha").map((r: any) => r.id), ["r1"]);
  assert.deepEqual(filterRowsBySearch(rows, defs, visible, "ALPHA").map((r: any) => r.id), ["r1"]);
  assert.deepEqual(filterRowsBySearch(rows, defs, visible, "launch").map((r: any) => r.id), ["r1", "r2"]);
  assert.deepEqual(filterRowsBySearch(rows, defs, visible, "active").map((r: any) => r.id), ["r1", "r3"]);
  assert.deepEqual(filterRowsBySearch(rows, defs, visible, "1200").map((r: any) => r.id), ["r1"]);
  assert.deepEqual(filterRowsBySearch(rows, defs, visible, "urgent").map((r: any) => r.id), ["r1"]);
  assert.deepEqual(filterRowsBySearch(rows, defs, visible, "active launch").map((r: any) => r.id), ["r1"],
    "terms must all match somewhere across the visible columns");
  assert.deepEqual(filterRowsBySearch(rows, defs, visible, "secret").map((r: any) => r.id), [],
    "hidden columns are not searched");
  // Column labels also work as visible column identifiers.
  assert.deepEqual(filterRowsBySearch(rows, defs, ["Name", "Status"], "beta").map((r: any) => r.id), ["r2"]);
  assert.equal(searchableText(true), "true");
  assert.equal(searchableText(false), "false");
  assert.equal(searchableText(["a", "b"]), "a b");
  assert.equal(searchableText(null), "");
});

test("temporary table search UI is wired into the database view bar and rows", () => {
  const app = readRendererSource();
  const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
  const guide = readFileSync(new URL("../docs/guide/docs/03-databases.md", import.meta.url), "utf8");
  for (const token of [
    "database-search.js", "filterRowsBySearch", "visibleSearchColumns", "tempSearch",
    "db-search-box", "db-search-input", "db-search-clear",
    "Search visible columns", "Temporary search",
  ]) {
    assert.ok(app.includes(token), `app includes ${token}`);
  }
  const displayFn = /function displayTableRows\(tableId, data\)[\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.match(displayFn, /filterRowsBySearch/, "display rows apply the temporary search");
  assert.match(displayFn, /visibleSearchColumns/, "search uses the view's visible columns");
  const viewBar = /function renderDbViewBar\([\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.match(viewBar, /db-search-input/);
  assert.match(viewBar, /tempSearch/);
  assert.match(app, /st\.tempSearch = ""/, "switching views clears the temporary search");
  for (const sel of [".db-search-box", ".db-search-input", ".db-search-clear"]) {
    assert.ok(css.includes(sel), `styles.css defines ${sel}`);
  }
  assert.match(guide, /Search visible columns/i);
  assert.match(guide, /temporary/i);
  assert.match(guide, /visible columns/i);
});
