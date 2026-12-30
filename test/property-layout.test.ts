import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  PAGE_PROPERTY_SIZES, PAGE_PROPERTY_MODES,
  normalizePageLayout, addPageLayoutTab, updatePageLayoutTab, removePageLayoutTab,
  addPageLayoutSection, updatePageLayoutSection, removePageLayoutSection,
  movePageLayoutProperty, reorderPageLayoutProperty, updatePageLayoutProperty,
  pagePropertyMeterPercent,
} from "../electron/renderer/property-layout-model.js";
import { readRendererSource } from "./renderer-source.ts";

const keys = ["status", "notes", "priority", "due"];

test("default layout matches the existing flat property list", () => {
  const layout = normalizePageLayout(null, keys);
  assert.equal(layout.v, 1);
  assert.deepEqual(layout.tabs, []);
  assert.equal(layout.sections.length, 1);
  assert.equal(layout.sections[0].name, "Properties");
  assert.equal(layout.sections[0].tab, null);
  assert.deepEqual(layout.sections[0].properties, keys.map((key) => ({ key, size: "normal", mode: "default" })));
  assert.deepEqual(PAGE_PROPERTY_SIZES.map((x: any) => x.id), ["normal", "large", "full"]);
  assert.deepEqual(PAGE_PROPERTY_MODES.map((x: any) => x.id), ["default", "compact", "card", "stat", "callout", "meter", "records"]);
});

test("meter mode derives a clamped percentage from numbers, percents, strings and formula text", () => {
  assert.equal(pagePropertyMeterPercent(40, { number: { max: 100 } }), 40);
  assert.equal(pagePropertyMeterPercent(120, { number: { max: 100 } }), 100);
  assert.equal(pagePropertyMeterPercent(-5, { number: { max: 100 } }), 0);
  assert.equal(pagePropertyMeterPercent("37.6% (raw 45.3, conf 30)"), 37.6);
  assert.equal(pagePropertyMeterPercent({ text: "61.7% · blend" }), 61.7);
  assert.equal(pagePropertyMeterPercent("Overdue 11d"), null);
  assert.equal(pagePropertyMeterPercent(null), null);
});

test("normalizePageLayout cleans tabs/sections/options, preserves extras and appends new columns", () => {
  const raw = {
    v: 9, future: true,
    tabs: [
      { id: "T1", name: "Overview", future: 1 },
      { name: "", future: 2 },
    ],
    sections: [
      { id: "S1", name: "Main", tab: "T1", future: 1, properties: [
        { key: "status", size: "large", mode: "card", future: 3 },
        { key: "notes", size: "huge", mode: "sparkle" },
      ] },
      { id: "S2", name: "", tab: "T-missing", properties: [
        { key: "status", size: "full" },
        { key: "gone" },
      ] },
      "junk",
    ],
  };
  const n = normalizePageLayout(raw, keys);
  assert.equal(n.v, 1);
  assert.equal(n.future, true);
  assert.equal(n.tabs.length, 2);
  assert.equal(n.tabs[0].id, "T1");
  assert.equal(n.tabs[0].future, 1);
  assert.ok(/^PT-[0-9a-f]{8}$/.test(n.tabs[1].id));
  assert.notEqual(n.tabs[1].id, "T1");
  assert.equal(n.sections.length, 2);
  assert.deepEqual(n.sections[0].properties, [
    { key: "status", size: "large", mode: "card", future: 3 },
    { key: "notes", size: "normal", mode: "default" },
    { key: "priority", size: "normal", mode: "default" },
    { key: "due", size: "normal", mode: "default" },
  ]);
  assert.equal(n.sections[0].tab, "T1");
  assert.equal(n.sections[0].future, 1);
  assert.equal(n.sections[1].tab, null);
  assert.equal(n.sections[1].properties.length, 0);
  assert.ok(n.sections[1].name.length > 0);
  assert.equal(normalizePageLayout({ sections: "bad" }, keys).sections.length, 1);
});

test("tabs and sections can be added, edited and removed safely", () => {
  let l = normalizePageLayout(null, keys);
  l = addPageLayoutTab(l, "Details");
  const tab = l.tabs[0];
  assert.equal(tab.name, "Details");
  l = updatePageLayoutTab(l, tab.id, { name: "More" });
  assert.equal(l.tabs[0].name, "More");
  l = addPageLayoutSection(l, "Core", tab.id);
  const sec = l.sections[l.sections.length - 1];
  assert.equal(sec.name, "Core");
  assert.equal(sec.tab, tab.id);
  l = updatePageLayoutSection(l, sec.id, { name: "Essentials", tab: null });
  assert.equal(l.sections[l.sections.length - 1].name, "Essentials");
  assert.equal(l.sections[l.sections.length - 1].tab, null);
  l = updatePageLayoutSection(l, sec.id, { tab: tab.id });
  l = removePageLayoutTab(l, tab.id);
  assert.equal(l.tabs.length, 0);
  assert.equal(l.sections[l.sections.length - 1].tab, null);

  // Removing a section moves its properties into the remaining section.
  l = addPageLayoutSection(l, "Second", null);
  const second = l.sections[l.sections.length - 1];
  l = movePageLayoutProperty(l, "status", second.id, 0);
  l = removePageLayoutSection(l, second.id);
  assert.equal(l.sections.length, 2);
  assert.ok(l.sections.some((s: any) => s.properties.some((p: any) => p.key === "status")));
});

test("properties can move between sections, reorder and change size/mode", () => {
  let l = normalizePageLayout(null, keys);
  l = addPageLayoutSection(l, "Second", null);
  const second = l.sections[1];
  l = updatePageLayoutProperty(l, "notes", { size: "full", mode: "card" });
  assert.deepEqual(l.sections[0].properties.find((p: any) => p.key === "notes"), { key: "notes", size: "full", mode: "card" });
  l = movePageLayoutProperty(l, "notes", second.id);
  assert.equal(l.sections[0].properties.some((p: any) => p.key === "notes"), false);
  assert.deepEqual(l.sections[1].properties[0], { key: "notes", size: "full", mode: "card" });
  l = movePageLayoutProperty(l, "status", second.id, 0);
  assert.deepEqual(l.sections[1].properties.map((p: any) => p.key), ["status", "notes"]);
  l = reorderPageLayoutProperty(l, "status", 1);
  assert.deepEqual(l.sections[1].properties.map((p: any) => p.key), ["notes", "status"]);
  l = updatePageLayoutProperty(l, "status", { size: "large", mode: "compact" });
  assert.deepEqual(l.sections[1].properties.find((p: any) => p.key === "status"), { key: "status", size: "large", mode: "compact" });
  // No duplicate keys are ever created.
  l = movePageLayoutProperty(l, "notes", second.id);
  const all = l.sections.flatMap((s: any) => s.properties.map((p: any) => p.key));
  assert.equal(all.length, new Set(all).size);
  assert.equal(all.length, keys.length);
});

test("row pages render organized property sections, tabs, sizes and display modes", () => {
  const app = readRendererSource();
  const propertyPopovers = readFileSync(new URL("../electron/renderer/features/property-popovers.ts", import.meta.url), "utf8");
  const renderer = app + propertyPopovers;
  const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
  const guide = readFileSync(new URL("../docs/guide/docs/03-databases.md", import.meta.url), "utf8");
  const adr = readFileSync(new URL("../docs/adr/0074-page-property-layout.md", import.meta.url), "utf8");
  const adrIndex = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");
  for (const token of [
    "property-layout-model.js", "normalizePageLayout", "PAGE_PROPERTY_SIZES", "PAGE_PROPERTY_MODES",
    "openPageLayoutDialog", "savePageLayout", "view-props-organize-btn",
    "prop-page-tabs", "prop-page-tab", "prop-section", "prop-section-title",
    "prop-size-", "prop-mode-", "page_layout",
    "prop-meter-track", "prop-meter-fill",
  ]) {
    assert.ok(renderer.includes(token) || css.includes(token), `renderer/css includes ${token}`);
  }
  assert.match(css, /\.prop-page-tabs\s*\{/);
  assert.match(css, /\.prop-page-tab\.active\s*\{/);
  assert.match(css, /\.prop-section-title\s*\{/);
  assert.match(css, /\.prop-row\.prop-size-large\s*\{/);
  assert.match(css, /\.prop-row\.prop-size-full\s*\{/);
  assert.match(css, /\.prop-row\.prop-mode-card\s*\{/);
  assert.match(css, /\.prop-row\.prop-mode-compact\s*\{/);
  assert.match(css, /\.prop-row\.prop-mode-stat\s*\{/);
  assert.match(css, /\.prop-row\.prop-mode-callout\s*\{/);
  assert.match(css, /\.prop-row\.prop-mode-meter\s*\{/);
  assert.match(css, /\.prop-meter-track\s*\{/);
  assert.match(css, /\.prop-meter-fill\s*\{/);
  assert.match(guide, /Organize properties/i);
  assert.match(guide, /section/i);
  assert.match(guide, /tab/i);
  assert.match(guide, /Full width/i);
  assert.match(guide, /Card/i);
  assert.match(guide, /database/i);
  assert.match(adr, /page_layout/);
  assert.match(adr, /section/i);
  assert.match(adr, /tab/i);
  assert.match(adrIndex, /0074-page-property-layout\.md/);
});
