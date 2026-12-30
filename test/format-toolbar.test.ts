import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const formatBar = readFileSync(new URL("../electron/renderer/features/format-bar.ts", import.meta.url), "utf8");
const blockInteractions = readFileSync(new URL("../electron/renderer/features/block-interactions.ts", import.meta.url), "utf8");

test("selection formatting uses monochrome Material icons for link, highlight and text color", () => {
  const bar = /function renderFormatBar\(rect(?:: any)?\)[\s\S]*?\n  \}/.exec(formatBar)?.[0] ?? "";
  assert.ok(bar, "found renderFormatBar");
  for (const icon of ["link", "ink_highlighter", "format_color_text"]) {
    assert.ok(bar.includes(`"${icon}"`), `format bar uses monochrome icon ${icon}`);
  }
  assert.doesNotMatch(bar, /🔗|🖍/);
  const colorRule = /\.fmt-color\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.doesNotMatch(colorRule, /text-decoration-color:\s*var\(--hl-/, "text color button must not use a colored underline");
});

test("split default/dropdown buttons share a grouped outline", () => {
  const bar = /function renderFormatBar\(rect(?:: any)?\)[\s\S]*?\n  \}/.exec(formatBar)?.[0] ?? "";
  assert.ok(bar, "found renderFormatBar");
  assert.match(bar, /class: "fmt-split"[\s\S]*fmt-hl[\s\S]*fmt-hl-more|fmt-hl[\s\S]*fmt-hl-more[\s\S]*class: "fmt-split"/);
  const fmtSplit = /\.fmt-split\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.match(fmtSplit, /border:\s*1px solid var\(--line\)/);
  const addSplit = /\.add-row-split\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.match(addSplit, /border:\s*1px solid var\(--accent\)/);
});

test("clear formatting unwraps every inline wrapper inside the selected range", () => {
  assert.match(formatBar, /range\.extractContents\(\)/);
  assert.match(formatBar, /unwrapInlineFormatting\(frag\)/);
  assert.match(formatBar, /range\.insertNode\(frag\)/);
  assert.match(formatBar, /function unwrapInlineFormatting\(root: any\)[\s\S]*?querySelectorAll\(INLINE_FORMAT_TAGS\)/);
  assert.match(formatBar, /function liftOutOfFormatting\(node: any, editable: any\)/);
  assert.match(formatBar, /for \(const node of inserted\) liftOutOfFormatting\(node, editable\)/);
  assert.doesNotMatch(app, /const text = document\.createTextNode\(f\.textContent \|\| ""\)/);
});

test("highlight and text color palettes offer a Default option to remove formatting", () => {
  const palette = /function toggleHighlightPalette\(bar: any, mode: any = "highlight"\)[\s\S]*?\n  \}/.exec(formatBar)?.[0] ?? "";
  assert.ok(palette, "found toggleHighlightPalette");
  assert.match(palette, /Default/);
  assert.match(palette, /applyInlineFormat\(mode,\s*""\)/);
  // Single-block default unwraps the existing mark/color span.
  assert.match(formatBar, /if \(!value\)[\s\S]{0,600}replaceWith/);
  // Multi-block default removes the format instead of writing an empty color.
  assert.match(blockInteractions, /if \(!value\) add = false/);
  assert.match(blockInteractions, /if \(add && value\) t\.highlight = value/);
  assert.match(blockInteractions, /if \(add && value\) t\.color = value/);
});
