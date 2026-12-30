import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { applyFilter, describeRule } from "../electron/renderer/filter-model.js";
import {
  ROW_FORMAT_COLORS, defaultRowFormattingConfig, normalizeRowFormattingConfig,
  createRowFormatRule, generateRowFormatId,
  rowFormattingRuleMatches, rowFormattingColorFor, rowFormattingColorMap, rowFormattingBackground,
} from "../electron/renderer/row-formatting-model.js";
import { readRendererSource } from "./renderer-source.ts";

const defs = [
  { key: "title", label: "Name", config: { prop_type: "text" } },
  { key: "deadline", label: "Deadline", config: { prop_type: "date", date: { format: "date" } } },
  { key: "progress", label: "Progress", config: { prop_type: "select", options: [{ name: "Done", color: "green" }, { name: "Doing", color: "blue" }] } },
  { key: "price", label: "Price", config: { prop_type: "number" } },
  { key: "type", label: "Type", config: { prop_type: "multi_select", options: [{ name: "bug", color: "red" }, { name: "ui", color: "blue" }] } },
  { key: "fte", label: "FTE", config: { prop_type: "formula", formula: { expr: "1" } } },
];
const rows = [
  { id: "r1", Name: "Overdue doing", Deadline: "2027-01-10", Progress: "Doing", Price: 150, Type: ["bug", "ui"], FTE: null },
  { id: "r2", Name: "Future done", Deadline: "2027-02-01", Progress: "Done", Price: 50, Type: ["ui"], FTE: 1 },
  { id: "r3", Name: "Past done", Deadline: "2026-01-01", Progress: "Done", Price: 250, Type: ["bug"], FTE: 0.5 },
  { id: "r4", Name: "No date bug", Deadline: null, Progress: "Doing", Price: null, Type: ["bug"], FTE: 2 },
];

test("filter evaluator supports the today sentinel and formatting-style !=", () => {
  const today = "2026-12-26";
  const dateRule = { combinator: "and", children: [{ field: "deadline", op: ">", value: { today: true } }] };
  assert.deepEqual(applyFilter(rows, dateRule, defs, { today }).map((r: any) => r.id), ["r1", "r2"]);
  assert.match(describeRule(dateRule.children[0], defs), /Deadline > today/);

  const combined = {
    combinator: "and",
    children: [
      { field: "deadline", op: ">", value: { today: true } },
      { field: "progress", op: "!=", value: "Done" },
    ],
  };
  assert.deepEqual(applyFilter(rows, combined, defs, { today, emptyMatchesNotEqual: true }).map((r: any) => r.id), ["r1"]);
  assert.deepEqual(applyFilter(rows, combined, defs, { today }).map((r: any) => r.id), ["r1"]);

  const multiselect = { combinator: "and", children: [{ field: "type", op: "=", value: "bug" }] };
  assert.deepEqual(applyFilter(rows, multiselect, defs).map((r: any) => r.id), ["r1", "r3", "r4"]);

  const fteNotOne = { combinator: "and", children: [{ field: "fte", op: "!=", value: 1 }] };
  assert.deepEqual(applyFilter(rows, fteNotOne, defs, { emptyMatchesNotEqual: true }).map((r: any) => r.id), ["r1", "r3", "r4"]);
  assert.deepEqual(applyFilter(rows, fteNotOne, defs).map((r: any) => r.id), ["r3", "r4"],
    "regular filters keep SQL-like null != semantics unless opted in");
});

test("row formatting config normalizes colors, ids and filters", () => {
  assert.deepEqual(ROW_FORMAT_COLORS, ["red", "orange", "yellow", "green", "blue", "purple", "pink", "cyan", "gray", "brown"]);
  assert.deepEqual(defaultRowFormattingConfig(), { v: 1, rules: [] });
  assert.deepEqual(normalizeRowFormattingConfig(null), { v: 1, rules: [] });
  const n = normalizeRowFormattingConfig({
    v: 9, future: true,
    rules: [
      { id: "RF-a", color: "red", filter: { combinator: "and", children: [{ field: "price", op: ">", value: 100 }] } },
      { id: "RF-a", color: "nope", enabled: false, filter: { combinator: "and", children: [{ field: "type", op: "=", value: "bug" }] } },
      { color: "blue", filter: { combinator: "and", children: [{ field: "deadline", op: ">", value: { today: true } }] } },
      { color: "green", filter: { combinator: "and", children: [] } },
      "junk",
    ],
  });
  assert.equal(n.v, 1);
  assert.equal(n.future, true);
  assert.equal(n.rules.length, 4);
  assert.equal(n.rules[0].id, "RF-a");
  assert.equal(n.rules[1].color, "red");
  assert.equal(n.rules[1].enabled, false);
  assert.notEqual(n.rules[1].id, "RF-a");
  assert.ok(/^RF-[0-9a-f]{8}$/.test(n.rules[2].id));
  assert.deepEqual(n.rules[2].filter.children[0].value, { today: true });
  assert.equal(n.rules[3].filter.children.length, 0);
  const made = createRowFormatRule();
  assert.ok(/^RF-[0-9a-f]{8}$/.test(made.id));
  assert.ok(ROW_FORMAT_COLORS.includes(made.color));
  assert.equal(made.enabled, true);
  assert.equal(made.filter.children[0].field, "");
  assert.match(generateRowFormatId(new Set([made.id])), /^RF-[0-9a-f]{8}$/);
});

test("row formatting rules match rows with first-match-wins colours", () => {
  const today = "2026-12-26";
  const config = {
    v: 1,
    rules: [
      { id: "RF-overdue", color: "red", filter: { combinator: "and", children: [
        { field: "deadline", op: ">", value: { today: true } },
        { field: "progress", op: "!=", value: "Done" },
      ] } },
      { id: "RF-price", color: "blue", filter: { combinator: "and", children: [{ field: "price", op: ">", value: 100 }] } },
      { id: "RF-bug", color: "orange", filter: { combinator: "and", children: [{ field: "type", op: "=", value: "bug" }] } },
      { id: "RF-fte", color: "green", filter: { combinator: "and", children: [{ field: "fte", op: "!=", value: 1 }] } },
      { id: "RF-disabled", color: "purple", enabled: false, filter: { combinator: "and", children: [{ field: "title", op: "contains", value: "No date" }] } },
      { id: "RF-empty", color: "gray", filter: { combinator: "and", children: [] } },
    ],
  };
  assert.equal(rowFormattingColorFor(rows[0], config, defs, { today }), "red");
  assert.equal(rowFormattingColorFor(rows[1], config, defs, { today }), null, "FTE = 1 does not match FTE != 1");
  assert.equal(rowFormattingColorFor(rows[2], config, defs, { today }), "blue", "price rule before bug rule");
  assert.equal(rowFormattingColorFor(rows[3], config, defs, { today }), "orange", "bug rule before FTE rule; null FTE matches != 1");
  const map = rowFormattingColorMap(rows, config, defs, { today });
  assert.deepEqual([...map.entries()], [["r1", "red"], ["r3", "blue"], ["r4", "orange"]]);
  const missing = { combinator: "and", children: [{ field: "gone", op: "=", value: "x" }] };
  assert.equal(rowFormattingRuleMatches(rows[0], { id: "RF-x", color: "red", filter: missing }, defs, { today }), false, "missing field rule is inert");
  assert.equal(rowFormattingColorMap(rows, { v: 1, rules: [{ id: "RF-x", color: "red", filter: missing }] }, defs, { today }).size, 0);
  assert.equal(rowFormattingColorFor({ id: "x", Name: "Other", Deadline: null, Progress: "Done", Price: 1, Type: [], FTE: 1 }, config, defs, { today }), null);
  assert.equal(rowFormattingBackground("red"), "color-mix(in srgb, var(--hl-red) 18%, transparent)");
  assert.equal(rowFormattingBackground("nope"), "color-mix(in srgb, var(--hl-red) 18%, transparent)");
});

test("row formatting UI, CSS, guide and ADR are wired", () => {
  const app = readRendererSource();
  const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
  const guide = readFileSync(new URL("../docs/guide/docs/03-databases.md", import.meta.url), "utf8");
  const adr = readFileSync(new URL("../docs/adr/0070-row-formatting.md", import.meta.url), "utf8");
  const adrIndex = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");
  for (const token of [
    "row-formatting-model.js", "rowFormattingColorMap", "rowFormattingBackground",
    "openRowFormattingPopover", "row-formatting-popover",
    "row-format-rule", "row-format-swatch", "row-format-add",
    "row-formatted", "--row-format-bg", "Conditional formatting",
    "row_formatting", "filter-today-btn", "Today",
    "views-formatting-btn", "Conditional formatting",
  ]) {
    assert.ok(app.includes(token) || css.includes(token), `app/css includes ${token}`);
  }
  assert.doesNotMatch(app, /db-formatting-btn/, "formatting is only in the View popover, not the database toolbar");
  assert.match(css, /\.row-formatted\s*\{[^}]*var\(--row-format-bg\)/);
  assert.match(css, /\.db-list-item\.row-formatted\s*\{/);
  assert.match(css, /\.row-formatting-popover\s*\{/);
  assert.match(guide, /Conditional formatting/i);
  assert.match(guide, /row background/i);
  assert.match(guide, /today/i);
  assert.match(guide, /View\*\* popover/i);
  assert.match(app, /viewFormattingBtn[\s\S]{0,600}openRowFormattingPopover/);
  assert.match(adr, /row_formatting/);
  assert.match(adr, /next|Today|first match/i);
  assert.match(adrIndex, /0070-row-formatting\.md/);
});
