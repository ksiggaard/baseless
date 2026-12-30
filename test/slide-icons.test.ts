import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { tablerIconName } from "../electron/renderer/tabler-icons.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const slidesAccordion = readFileSync(new URL("../electron/renderer/features/slides-accordion.ts", import.meta.url), "utf8");

test("slide accordion icons resolve to clear Tabler chevrons and arrows, never fallback help circles", () => {
  const expected: Array<[string, string]> = [
    ["expand_more", "chevron-down"],
    ["expand_less", "chevron-up"],
    ["keyboard_arrow_down", "chevron-down"],
    ["keyboard_arrow_left", "chevron-left"],
    ["keyboard_arrow_right", "chevron-right"],
    ["keyboard_arrow_up", "chevron-up"],
    ["tune", "adjustments"],
    ["arrow_upward", "arrow-up"],
    ["arrow_downward", "arrow-down"],
  ];
  for (const [material, tabler] of expected) {
    assert.equal(tablerIconName(material), tabler, `${material} should be ${tabler}`);
  }
  const accordion = /function renderSlidesAccordion\([\s\S]*?\n  \}/.exec(slidesAccordion)?.[0] ?? "";
  assert.ok(accordion, "found renderSlidesAccordion");
  for (const token of ["expand_more", "arrow_upward", "arrow_downward", "tune"]) {
    assert.ok(accordion.includes(`"${token}"`), `slide header uses ${token}`);
  }
  assert.doesNotMatch(accordion, /"keyboard_arrow_down"/, "move-down uses a distinct arrow icon");
});
