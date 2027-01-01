import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { SLIDE_SYNTAX_HELP, SLIDE_SYNTAX_EXAMPLE } from "../electron/renderer/slide-help-model.js";
import { readCssSource } from "./css-source.ts";
import { readRendererSource } from "./renderer-source.ts";

const slidesPages = readFileSync(new URL("../electron/renderer/features/slides-pages.ts", import.meta.url), "utf8");
const css = readCssSource();
const renderer = readRendererSource() + slidesPages;

test("slide syntax help explains dividers, steps, boxes, columns, nesting and the Cards rule", () => {
  assert.ok(Array.isArray(SLIDE_SYNTAX_HELP));
  const allText = JSON.stringify(SLIDE_SYNTAX_HELP);
  const allSyntax = SLIDE_SYNTAX_HELP.map((g: any) => g.items.map((i: any) => i.syntax).join("\n")).join("\n");
  // Slide and step syntax.
  assert.match(allSyntax, /^---$/m);
  assert.match(allSyntax, /^\+\+\+$/m);
  assert.match(allText, /new slide/i);
  assert.match(allText, /step/i);
  // Boxes with variants + title.
  assert.match(allSyntax, /::: box/);
  assert.match(allText, /note.*tip.*warn.*success.*danger/i);
  assert.match(allText, /title/i);
  // Columns with weights.
  assert.match(allSyntax, /::: columns/);
  assert.match(allSyntax, /::: column 2/);
  assert.match(allText, /weight|twice as wide/i);
  // The grouping rule: one card per group, a box is one card.
  assert.match(allText, /one card per group|one card\b/i);
  assert.match(allText, /Cards layout/i);
  // Nesting and the editor menu.
  assert.match(allText, /nest/i);
  assert.match(allText, /Box ▸/);
  // Typing the syntax in the editor converts at the closing ::: line.
  assert.match(allText, /typ(e|ing).*:::( close| closer| line)?/i);
  assert.match(allText, /convert/i);
});

test("slide syntax help is wide and flows into two columns instead of one tall list", () => {
  assert.match(css, /\.slides-help-popover\s*\{[^}]*width:\s*7[0-9]{2}px/);
  assert.match(css, /\.slides-help-popover\s*\{[^}]*max-height:\s*calc\(100vh - 24px\)/);
  // Sections flow in CSS columns (so the popover is not one tall stack).
  assert.match(css, /\.slides-help-columns\s*\{[^}]*column-count:\s*2|\.slides-help-columns\s*\{[^}]*columns:\s*2/);
  assert.match(css, /\.slides-help-section\s*\{[^}]*break-inside:\s*avoid/);
  assert.match(slidesPages, /slides-help-columns/);
});

test("slide syntax example is valid markdown containers the renderer parser understands", async () => {
  const { parseMarkdownBlocks } = await import("../electron/renderer/md-blocks.js");
  const { groupSlideBlocks } = await import("../electron/renderer/slides-model.js");
  const blocks = parseMarkdownBlocks(SLIDE_SYNTAX_EXAMPLE);
  const kinds = groupSlideBlocks(blocks).map((g: any) => g.kind);
  assert.ok(kinds.includes("columns"), `example parses to columns: ${JSON.stringify(kinds)}`);
  const cols = groupSlideBlocks(blocks).find((g: any) => g.kind === "columns")!;
  assert.ok(cols.columns!.length >= 2);
  assert.ok(cols.columns!.some((c: any) => c.some((g: any) => g.kind === "box")), "example puts a box in a column");
});

test("the preview panel has a Slide syntax help button and popover", () => {
  assert.match(slidesPages, /slides-help-btn/);
  assert.match(slidesPages, /function openSlideHelpPopover/);
  assert.match(slidesPages, /function closeSlideHelpPopover/);
  assert.match(slidesPages, /slides-help-popover/);
  assert.match(slidesPages, /aria-label": "Slide syntax"|aria-label.*Slide syntax/);
  assert.match(slidesPages, /SLIDE_SYNTAX_HELP/);
  assert.match(slidesPages, /SLIDE_SYNTAX_EXAMPLE/);
  // The help button is in the preview header next to Present/Second screen.
  const panel = /function renderSlidesPreviewPanel\([\s\S]*?\n  \}/.exec(slidesPages)?.[0] ?? "";
  assert.match(panel, /slides-help-btn/);
  // Closes on outside click and Escape like the settings popover.
  const openFn = /function openSlideHelpPopover\([\s\S]*?\n  \}/.exec(slidesPages)?.[0] ?? "";
  assert.match(openFn, /Escape/);
  assert.match(openFn, /document\.addEventListener\("mousedown"/);
  // Styled like the settings popover with help-specific classes.
  assert.match(css, /\.slides-help-btn\s*\{/);
  assert.match(css, /\.slides-help-popover\s*\{/);
  assert.match(css, /\.slides-help-code\s*\{/);
  // Guide mentions the same syntax (kept in sync).
  const guide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
  assert.match(guide, /Box ▸/);
  assert.match(guide, /::: box/);
  // Renderer includes the popover chrome.
  assert.match(renderer, /slides-help-popover/);
});
