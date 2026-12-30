import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const propertyPopovers = readFileSync(new URL("../electron/renderer/features/property-popovers.ts", import.meta.url), "utf8");
const propertyEditors = readFileSync(new URL("../electron/renderer/features/property-editors.ts", import.meta.url), "utf8");

test("select and multi-select option pickers render each option name once with its option pill color", () => {
  const openSelect = /function openSelectPopover\([\s\S]*?\n  \}/.exec(propertyPopovers)?.[0] ?? "";
  assert.ok(openSelect, "found openSelectPopover");
  assert.match(openSelect, /propertyPill\(o, colorMap\[o\]\)/);
  assert.doesNotMatch(openSelect, /propertyPill\(o, colorMap\[o\]\), el\("span", \{ class: "prop-pop-label" \}, o\)/, "select option name is not repeated");
  const cellMulti = /function openCellMultiSelectPopover\([\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(cellMulti, "found openCellMultiSelectPopover");
  assert.match(cellMulti, /propertyPill\(o, colorMap\[o\]\)/);
  assert.doesNotMatch(cellMulti, /propertyPill\(o, colorMap\[o\]\), el\("span", \{ class: "prop-pop-label" \}, o\)/, "multi-select option name is not repeated");
});

test("row page select and multi-select values use their configured option color", () => {
  const pve = /function propertyValueElement\([\s\S]*?\n  \}/.exec(propertyEditors)?.[0] ?? "";
  assert.ok(pve, "found propertyValueElement");
  assert.match(pve, /optionColorMap\(entry\.config && Array\.isArray\(entry\.config\.options\) \? entry\.config\.options : \[\]\)/);
  assert.match(pve, /shown \? propertyPill\(shown, colorMap\[shown\]\)/);
  assert.match(pve, /vals\.map\(\(v: any\) => propertyPill\(v, colorMap\[v\]\)\)/);
});
