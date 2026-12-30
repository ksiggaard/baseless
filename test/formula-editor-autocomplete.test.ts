import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  indentFormula, autoIndentEnter, autocompleteFormula, inferFormulaType,
} from "../electron/renderer/formula-editor-model.js";
import { readRendererSource } from "./renderer-source.ts";

const defs = [
  { key: "title", label: "Name", field_type: "scalar", config: { prop_type: "text" } },
  { key: "budget", label: "Budget", field_type: "scalar", config: { prop_type: "number" } },
  { key: "team", label: "Team", field_type: "set", config: { prop_type: "multi_select" } },
  { key: "due_date", label: "Due Date", field_type: "scalar", config: { prop_type: "date", date: { format: "date" } } },
  { key: "done", label: "Done", field_type: "scalar", config: { prop_type: "checkbox" } },
  { key: "project", label: "Project", field_type: "edge_ref", config: { prop_type: "relation" } },
  { key: "calc", label: "Calc", field_type: "formula", config: { prop_type: "formula", formula: { expr: "1" } } },
];

test("indentFormula inserts spaces on Tab, indents selections and outdents lines", () => {
  assert.deepEqual(indentFormula("foo", 3, 3, false, "  "), { value: "foo  ", start: 5, end: 5 });
  assert.deepEqual(indentFormula("  foo", 5, 5, true, "  "), { value: "foo", start: 3, end: 3 });
  const sel = indentFormula("a\nb", 0, 3, false, "  ");
  assert.equal(sel.value, "  a\n  b");
  assert.equal(sel.start, 0);
  assert.equal(sel.end, 7);
  const out = indentFormula("  a\n  b", 0, 7, true, "  ");
  assert.equal(out.value, "a\nb");
  assert.equal(out.start, 0);
  assert.equal(out.end, 3);
});

test("autoIndentEnter preserves indentation and indents inside open groups", () => {
  let r = autoIndentEnter("lets(", 5, 5, "  ");
  assert.equal(r.value, "lets(\n  ");
  assert.equal(r.start, 8);
  r = autoIndentEnter("  burn, foo()", 13, 13, "  ");
  assert.equal(r.value, "  burn, foo()\n  ");
  assert.equal(r.start, 16);
  r = autoIndentEnter("lets(\n  [1,", 12, 12, "  ");
  assert.equal(r.value, "lets(\n  [1,\n    ");
});

test("inferFormulaType reads properties, prop(), literals and chained method return types", () => {
  assert.equal(inferFormulaType("Budget", defs), "number");
  assert.equal(inferFormulaType('prop("due date")', defs), "list<text>".slice(0, 4) === "list" ? "date" : "date");
  assert.equal(inferFormulaType("Team", defs), "list<text>");
  assert.equal(inferFormulaType("Project", defs), "list<row>");
  assert.equal(inferFormulaType("Done", defs), "boolean");
  assert.equal(inferFormulaType("42", defs), "number");
  assert.equal(inferFormulaType('"hello"', defs), "text");
  assert.equal(inferFormulaType("Budget.round(1)", defs), "number");
  assert.equal(inferFormulaType("Name.upper()", defs), "text");
  assert.equal(inferFormulaType("Team.first()", defs), "text");
  assert.equal(inferFormulaType("Team.join(', ')", defs), "text");
  assert.equal(inferFormulaType("prop(\"Due Date\").dateAdd(1, 'day')", defs), "date");
});

test("autocomplete suggests properties, functions and context-specific methods", () => {
  let r = autocompleteFormula("Bud", 3, defs, { explicit: true });
  assert.equal(r.context.kind, "property");
  assert.equal(r.from, 0);
  assert.equal(r.to, 3);
  const prop = r.items.find((i: any) => i.label === "Budget");
  assert.ok(prop, "property suggested by prefix");
  assert.equal(prop.kind, "property");
  assert.equal(prop.detail, "Number");
  assert.equal(prop.insertText, 'prop("Budget")');

  r = autocompleteFormula("Budget.", 7, defs);
  assert.equal(r.context.kind, "method");
  assert.equal(r.context.receiverType, "number");
  const numberMethods = r.items.map((i: any) => i.label);
  for (const m of ["round", "abs", "floor", "sqrt", "min", "max", "format"]) assert.ok(numberMethods.includes(m), `number method ${m}`);
  assert.ok(!numberMethods.includes("upper"), "text-only methods not offered on numbers");
  const round = r.items.find((i: any) => i.label === "round");
  assert.equal(round!.kind, "method");
  assert.match(round!.detail, /Round/i);
  assert.equal(round!.insertText, "round()");
  assert.equal(round!.cursorOffset, 6);

  r = autocompleteFormula("Budget.r", 8, defs);
  assert.equal(r.from, 7);
  assert.equal(r.to, 8);
  assert.deepEqual(r.items.map((i: any) => i.label), ["round"]);

  r = autocompleteFormula("Name.", 5, defs);
  assert.equal(r.context.receiverType, "text");
  for (const m of ["upper", "lower", "trim", "split", "replaceAll"]) assert.ok(r.items.some((i: any) => i.label === m), `text method ${m}`);
  assert.ok(!r.items.some((i: any) => i.label === "round"));

  r = autocompleteFormula("Team.", 5, defs);
  assert.equal(r.context.receiverType, "list<text>");
  for (const m of ["map", "filter", "join", "length", "first"]) assert.ok(r.items.some((i: any) => i.label === m), `list method ${m}`);
  const first = r.items.find((i: any) => i.label === "first");
  assert.equal(first!.returnType, "text");

  r = autocompleteFormula("Team.first().", 13, defs);
  assert.equal(r.context.receiverType, "text");
  assert.ok(r.items.some((i: any) => i.label === "upper"));

  r = autocompleteFormula("Project.first().", 16, defs);
  assert.equal(r.context.receiverType, "row");
  assert.ok(r.items.some((i: any) => i.label === "prop"));

  r = autocompleteFormula('prop("Due Date").', 18, defs);
  assert.equal(r.context.receiverType, "date");
  for (const m of ["dateAdd", "dateSubtract", "dateBetween", "formatDate", "year"]) assert.ok(r.items.some((i: any) => i.label === m), `date method ${m}`);

  r = autocompleteFormula("Done.", 5, defs);
  assert.equal(r.context.receiverType, "boolean");
  assert.ok(r.items.some((i: any) => i.label === "equal"));
});

test("autocomplete handles functions, prop() string properties and explicit suggestions", () => {
  let r = autocompleteFormula("rou", 3, defs, { explicit: true });
  const fn = r.items.find((i: any) => i.label === "round");
  assert.ok(fn, "function suggested");
  assert.equal(fn.kind, "function");
  assert.equal(fn.insertText, "round()");
  assert.equal(fn.cursorOffset, 6);

  r = autocompleteFormula('prop("Bu', 8, defs);
  assert.equal(r.context.kind, "prop-string");
  assert.equal(r.from, 6);
  assert.equal(r.to, 8);
  assert.equal(r.items.find((i: any) => i.label === "Budget")?.insertText, "Budget");

  r = autocompleteFormula("", 0, defs, { explicit: true });
  assert.ok(r.items.some((i: any) => i.kind === "property"));
  assert.ok(r.items.some((i: any) => i.kind === "function"));
  assert.ok(r.items.some((i: any) => i.label === "lets"));

  assert.deepEqual(autocompleteFormula("", 0, defs).items, []);
});

test("formula editor has a line-number gutter, indentation keys and autocomplete popup wiring", () => {
  const app = readRendererSource();
  const columnDialogs = readFileSync(new URL("../electron/renderer/features/column-dialogs.ts", import.meta.url), "utf8");
  const renderer = app + columnDialogs;
  const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
  for (const token of [
    "formula-editor-model.js", "autocompleteFormula", "indentFormula", "autoIndentEnter",
    "formula-gutter", "formula-autocomplete", "updateFormulaGutter", "updateFormulaAutocomplete",
    "applyFormulaCompletion", "formula-ac-item",
  ]) {
    assert.ok(renderer.includes(token) || css.includes(token), `app/css includes ${token}`);
  }
  assert.match(renderer, /exprInput\.addEventListener\("keydown"[\s\S]{0,2500}indentFormula\(/);
  assert.match(renderer, /e\.key === "Tab"[\s\S]{0,400}indentFormula\(/);
  assert.match(renderer, /e\.key === "Enter"[\s\S]{0,400}autoIndentEnter\(/);
  assert.match(renderer, /ArrowDown[\s\S]{0,400}ArrowUp|ArrowUp[\s\S]{0,400}ArrowDown/);
  assert.match(renderer, /e\.ctrlKey \|\| e\.metaKey[\s\S]{0,200}updateFormulaAutocomplete\(true\)/);
  assert.match(css, /\.formula-gutter\s*\{[^}]*text-align:\s*right/);
  assert.match(css, /\.formula-gutter\s*\{[^}]*user-select:\s*none/);
  assert.match(css, /\.formula-autocomplete\s*\{[^}]*position:\s*fixed/);
  assert.match(css, /\.formula-ac-item\.active\s*\{/);
});
