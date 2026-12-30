import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { highlightFormula, FORMULA_DOC_SECTIONS } from "../electron/renderer/formula-highlight.js";
import { readRendererSource } from "./renderer-source.ts";

const defs = [
  { key: "title", label: "Name", field_type: "scalar", config: { prop_type: "text" } },
  { key: "budget", label: "Budget", field_type: "scalar", config: { prop_type: "number" } },
  { key: "spent", label: "Spent", field_type: "scalar", config: { prop_type: "number" } },
  { key: "due_date", label: "Due Date", field_type: "scalar", config: { prop_type: "date", date: { format: "date" } } },
  { key: "status", label: "Status", field_type: "scalar", config: { prop_type: "select" } },
  { key: "team", label: "Team", field_type: "set", config: { prop_type: "multi_select" } },
  { key: "depends_on", label: "Depends On", field_type: "edge_ref", config: { prop_type: "relation" } },
];

test("highlightFormula highlights syntax, functions, strings, numbers and recognised properties", () => {
  const expr = 'lets(\n  burn, if(Budget > 0, Spent / Budget, 0),\n  days, dateBetween(prop("Due Date"), today(), "day"),\n  if(empty(prop("Unknown")), style(Name, "bold", "red"), "x")\n)';
  const html = highlightFormula(expr, defs);
  assert.match(html, /formula-hl-kw[^>]*>lets</);
  assert.match(html, /formula-hl-kw[^>]*>if</);
  assert.match(html, /formula-hl-fn[^>]*>dateBetween</);
  assert.match(html, /formula-hl-fn[^>]*>today</);
  assert.match(html, /formula-hl-fn[^>]*>prop</);
  assert.match(html, /formula-hl-fn[^>]*>style</);
  assert.match(html, /formula-hl-prop[^>]*>Budget</);
  assert.match(html, /formula-hl-prop[^>]*>Spent</);
  assert.match(html, /formula-hl-prop[^>]*>Name</);
  assert.match(html, /formula-hl-prop[^>]*>"Due Date"</, "prop() strings matching a property label/type are property-highlighted");
  assert.match(html, /formula-hl-num[^>]*>0</);
  assert.match(html, /formula-hl-str[^>]*>"day"</);
  assert.match(html, /formula-hl-op[^>]*>&gt;</);
  assert.doesNotMatch(html, /formula-hl-prop[^>]*>"Unknown"/, "unrecognised prop() strings stay ordinary strings");
  assert.match(html, /\n  burn/, "newlines and indentation are preserved");
  assert.equal((html.match(/\n/g) || []).length, (expr.match(/\n/g) || []).length);
});

test("property matching is case-insensitive by key and label and escapes HTML", () => {
  const html = highlightFormula('upper(budget) + prop("due date") + prop("DEPENDS ON") + "a < b & c"', defs);
  assert.match(html, /formula-hl-prop[^>]*>budget</);
  assert.match(html, /formula-hl-prop[^>]*>"due date"</);
  assert.match(html, /formula-hl-prop[^>]*>"DEPENDS ON"</);
  assert.match(html, /"a &lt; b &amp; c"/);
  assert.equal(html.includes("< b"), false);
});

test("formula documentation sections cover the editor reference", () => {
  assert.ok(Array.isArray(FORMULA_DOC_SECTIONS));
  assert.ok(FORMULA_DOC_SECTIONS.length >= 6);
  const titles = FORMULA_DOC_SECTIONS.map((s: any) => s.title).join(" | ");
  for (const t of ["Operators", "Properties", "Logic", "Text", "Math", "Lists", "Dates", "Styling"]) {
    assert.match(titles, new RegExp(t, "i"), `docs include ${t}`);
  }
  const text = JSON.stringify(FORMULA_DOC_SECTIONS);
  assert.match(text, /prop\(\\"Name\\"\)/);
  assert.match(text, /dateBetween/);
  assert.match(text, /lets/);
  assert.match(text, /style/);
});

test("formula editor uses the highlighted code editor, hoverable typed properties, expanded props and docs column", () => {
  const app = readRendererSource();
  const columnDialogs = readFileSync(new URL("../electron/renderer/features/column-dialogs.ts", import.meta.url), "utf8");
  const renderer = app + columnDialogs;
  const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
  const guide = readFileSync(new URL("../docs/guide/docs/04-relations-rollups.md", import.meta.url), "utf8");
  for (const token of [
    "formula-highlight.js", "highlightFormula", "FORMULA_DOC_SECTIONS",
    "formula-hl", "formula-code", "formula-docs", "formula-doc-list",
    "refreshFormulaHighlight", "data-type", "typeLabel",
  ]) {
    assert.ok(renderer.includes(token) || css.includes(token), `app/css includes ${token}`);
  }
  assert.match(renderer, /rows: "12"/);
  assert.match(renderer, /formula-prop-btn[\s\S]{0,600}typeLabel/);
  assert.match(css, /\.formula-dialog\s*\{[^}]*width:\s*min\(1180px/);
  assert.match(css, /\.formula-layout\s*\{[^}]*grid-template-columns:[^}]*minmax\(0,\s*1fr\)/);
  assert.match(css, /\.formula-layout\s*\{[^}]*align-items:\s*stretch/);
  assert.match(css, /\.formula-prop-list\s*\{[^}]*flex:\s*1[^}]*overflow-y:\s*auto/);
  assert.match(css, /\.formula-prop-list\s*\{[^}]*max-height:\s*none/);
  assert.match(css, /\.formula-code\s*\{[^}]*position:\s*relative/);
  assert.match(css, /\.formula-hl\s*\{[^}]*position:\s*absolute/);
  assert.match(css, /\.formula-input\s*\{[^}]*color:\s*transparent[^}]*caret-color/);
  assert.match(css, /\.formula-hl-prop\s*\{[^}]*color:/);
  assert.match(css, /@media\s*\(min-width:\s*1100px\)\s*\{[\s\S]{0,500}\.formula-docs\s*\{[^}]*display:\s*flex/);
  assert.match(guide, /highlight/i);
  assert.match(guide, /type/i);
  assert.match(guide, /documentation/i);
});
