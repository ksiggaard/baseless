import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  PAGE_PROPERTY_MODES, PAGE_STYLE_COLORS, PAGE_STYLE_OPS,
  normalizePageLayout, addPageLayoutTab, addPageLayoutSection,
  updatePageLayoutSection, updatePageLayoutProperty,
  movePageLayoutProperty, insertPageLayoutProperty,
  movePageLayoutTab, reorderPageLayoutTab, movePageLayoutSection, reorderPageLayoutSection,
  normalizePagePropertyStyle, pagePropertyStyleColor, mergePageLayoutFrom,
  pageLayoutPropertyOptions,
} from "../electron/renderer/property-layout-model.js";
import { readRendererSource } from "./renderer-source.ts";

const keys = ["status", "notes", "priority", "due"];

test("advanced layout modes, sections and style normalization", () => {
  assert.deepEqual(PAGE_PROPERTY_MODES.map((x: any) => x.id), ["default", "compact", "card", "stat", "callout", "meter", "records"]);
  assert.ok(PAGE_STYLE_COLORS.includes("green"));
  assert.ok(PAGE_STYLE_COLORS.includes("red"));
  assert.ok(PAGE_STYLE_OPS.some((x: any) => x.id === ">="));
  assert.ok(PAGE_STYLE_OPS.some((x: any) => x.id === "contains"));
  const n = normalizePageLayout({
    sections: [
      { id: "S1", name: "One", columns: 2, collapsed: true, properties: [
        { key: "status", mode: "stat", style: { future: true, rules: [
          { id: "r1", op: ">=", value: "60", color: "green", extra: 1 },
          { op: "<", value: 40, color: "red" },
          { op: "contains", value: " risk ", color: "orange" },
          { op: "=", value: "Active", color: "blue" },
          { op: ">", value: "bad", color: "red" },
          { op: "??", value: 1, color: "red" },
          { op: "=", value: "", color: "red" },
          { op: "=", value: "x", color: "sparkle" },
        ] } },
      ] },
      { id: "S2", name: "Two", columns: 9, collapsed: "yes", properties: [{ key: "notes" }] },
    ],
  }, keys);
  assert.equal(n.sections[0].columns, 2);
  assert.equal(n.sections[0].collapsed, true);
  assert.equal(n.sections[1].columns, 1);
  assert.equal(n.sections[1].collapsed, false);
  const style = n.sections[0].properties[0].style;
  assert.equal(style.future, true);
  assert.deepEqual(style.rules.map((r: any) => [r.op, r.value, r.color]), [
    [">=", 60, "green"],
    ["<", 40, "red"],
    ["contains", "risk", "orange"],
    ["=", "Active", "blue"],
  ]);
  assert.equal(style.rules[0].id, "r1");
  assert.equal(style.rules[0].extra, 1);
  assert.equal(normalizePageLayout(null, keys).sections[0].columns, 1);
  assert.equal(normalizePageLayout(null, keys).sections[0].collapsed, false);
});

test("property style rules evaluate numeric, formula text and status values first-match-wins", () => {
  const style = normalizePagePropertyStyle({ rules: [
    { op: ">=", value: 70, color: "green" },
    { op: "<", value: 40, color: "red" },
    { op: "=", value: "at risk", color: "orange" },
    { op: "contains", value: "risk", color: "yellow" },
  ] });
  assert.equal(pagePropertyStyleColor(72, style), "green");
  assert.equal(pagePropertyStyleColor("37.6% (raw 45)", style), "red");
  assert.equal(pagePropertyStyleColor({ text: "61.7% · blend" }, style), null);
  assert.equal(pagePropertyStyleColor("At Risk", style), "orange");
  assert.equal(pagePropertyStyleColor("At Risk!!", style), "yellow");
  assert.equal(pagePropertyStyleColor("Done", style), null);
  assert.equal(pagePropertyStyleColor(null, style), null);
  assert.equal(pagePropertyStyleColor("", { rules: [{ op: "!=", value: "x", color: "red" }] }), null);
  assert.equal(normalizePagePropertyStyle(null), null);
});

test("layout mutations reorder tabs/sections and insert properties into sections", () => {
  let l = normalizePageLayout(null, keys);
  l = addPageLayoutTab(l, "One");
  l = addPageLayoutTab(l, "Two");
  l = addPageLayoutTab(l, "Three");
  const ids = l.tabs.map((t: any) => t.id);
  l = reorderPageLayoutTab(l, ids[0], 1);
  assert.deepEqual(l.tabs.map((t: any) => t.name), ["Two", "One", "Three"]);
  l = movePageLayoutTab(l, ids[2], 0);
  assert.deepEqual(l.tabs.map((t: any) => t.name), ["Three", "Two", "One"]);

  l = addPageLayoutSection(l, "A");
  l = addPageLayoutSection(l, "B");
  l = addPageLayoutSection(l, "C");
  const sids = l.sections.map((s: any) => s.id);
  l = reorderPageLayoutSection(l, sids[1], 1);
  assert.deepEqual(l.sections.map((s: any) => s.name), ["Properties", "B", "A", "C"]);
  l = movePageLayoutSection(l, sids[3], 0);
  assert.deepEqual(l.sections.map((s: any) => s.name), ["C", "Properties", "B", "A"]);
  l = updatePageLayoutSection(l, sids[0], { columns: 2, collapsed: true });
  const updatedSec = l.sections.find((s: any) => s.id === sids[0]);
  assert.equal(updatedSec.columns, 2);
  assert.equal(updatedSec.collapsed, true);

  l = insertPageLayoutProperty(l, "priority", sids[2], 0);
  assert.equal(l.sections.find((s: any) => s.id === sids[2]).properties[0].key, "priority");
  assert.equal(l.sections.filter((s: any) => s.properties.some((p: any) => p.key === "priority")).length, 1);
  l = movePageLayoutProperty(l, "priority", sids[3], 0);
  assert.ok(l.sections.find((s: any) => s.id === sids[3]).properties.some((p: any) => p.key === "priority"));

  l = updatePageLayoutProperty(l, "status", { style: { rules: [{ op: ">=", value: 50, color: "green" }] } });
  assert.equal(pageLayoutPropertyOptions(l).get("status")?.style?.rules?.[0]?.color, "green");
  l = updatePageLayoutProperty(l, "status", { style: null });
  assert.equal(pageLayoutPropertyOptions(l).get("status")?.style, null);
});

test("mergePageLayoutFrom copies settings by key/label, drops missing, appends target columns and regenerates ids", () => {
  const sourceCols = [
    { key: "a", label: "Alpha" }, { key: "only", label: "Only" }, { key: "src", label: "Renamed" },
  ];
  const targetCols = [
    { key: "a", label: "Different label" }, { key: "dst", label: "Renamed" }, { key: "extra", label: "Extra" },
  ];
  const sourceLayout = {
    v: 1,
    tabs: [{ id: "PT-one", name: "Overview" }],
    sections: [
      { id: "PS-main", name: "Main", tab: "PT-one", columns: 2, collapsed: true, properties: [
        { key: "a", size: "large", mode: "stat", style: { rules: [{ op: ">=", value: 10, color: "green" }] } },
        { key: "only", size: "full", mode: "card" },
        { key: "src", size: "normal", mode: "compact" },
      ] },
    ],
  };
  const before = JSON.stringify(sourceLayout);
  const merged = mergePageLayoutFrom(sourceLayout, sourceCols, targetCols);
  assert.equal(JSON.stringify(sourceLayout), before);
  assert.equal(merged.tabs.length, 1);
  assert.equal(merged.tabs[0].name, "Overview");
  assert.notEqual(merged.tabs[0].id, "PT-one");
  assert.equal(merged.sections.length, 1);
  assert.equal(merged.sections[0].name, "Main");
  assert.notEqual(merged.sections[0].id, "PS-main");
  assert.equal(merged.sections[0].tab, merged.tabs[0].id);
  assert.equal(merged.sections[0].columns, 2);
  assert.equal(merged.sections[0].collapsed, true);
  assert.deepEqual(merged.sections[0].properties.map((p: any) => p.key), ["a", "dst", "extra"]);
  assert.deepEqual(merged.sections[0].properties[0], { key: "a", size: "large", mode: "stat", style: { rules: [{ op: ">=", value: 10, color: "green" }] } });
  assert.equal(merged.sections[0].properties[1].mode, "compact");
  assert.equal(merged.sections[0].properties[2].mode, "default");
  // No source layout: merge produces a safe default layout for the target columns.
  const plain = mergePageLayoutFrom(null, sourceCols, targetCols);
  assert.deepEqual(plain.sections[0].properties.map((p: any) => p.key), ["a", "dst", "extra"]);
  assert.equal(plain.tabs.length, 0);
});

test("advanced property layout UI and rollup formatting hooks are wired", () => {
  const app = readRendererSource();
  const propertyPopovers = readFileSync(new URL("../electron/renderer/features/property-popovers.ts", import.meta.url), "utf8");
  const renderer = app + propertyPopovers;
  const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
  const guide = readFileSync(new URL("../docs/guide/docs/03-databases.md", import.meta.url), "utf8");
  for (const token of [
    "reorderPageLayoutSection", "movePageLayoutTab", "normalizePagePropertyStyle", "pagePropertyStyleColor",
    "mergePageLayoutFrom", "insertPageLayoutProperty", "prop-style-rules", "prop-linked-records",
    "prop-section-columns-2", "prop-section-collapsed", "prop-section-toggle",
    "Copy from database", "Export JSON", "Import JSON", "page-layout-copy", "page-layout-section-plus",
    "openPropertyStyleDialog", "rollupNumberFormat", "Number format…",
  ]) {
    assert.ok(renderer.includes(token) || css.includes(token) || guide.includes(token), `renderer/css/guide includes ${token}`);
  }
  assert.match(css, /\.prop-linked-records\s*\{/);
  assert.match(css, /\.prop-linked-card\s*\{/);
  assert.match(css, /\.prop-section-columns-2\s*\{[^}]*grid-template-columns/);
  assert.match(css, /\.prop-row\.prop-style-red\s*\{|--prop-style/);
  assert.match(css, /\.page-layout-drag-over\s*\{/);
  assert.match(guide, /Linked records/i);
  assert.match(guide, /two columns|2 columns/i);
  assert.match(guide, /Copy.*layout|Copy from database/i);
  assert.match(guide, /conditional styling|style rules/i);
  assert.match(guide, /rollup.*format|Format.*rollup/i);
});
