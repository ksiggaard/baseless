import { readCssSource } from "./css-source.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, existsSync } from "node:fs";
import {
  SLIDES_PAGE_TYPE, isSlidesPageData, defaultSlidesBlocks, splitSlides,
  slideIndexForBlock, groupSlideBlocks, slideLayoutFor, newSlideAppendPlan,
  splitSlideSteps, slideStepCount, slideBlocksUpToStep, isSlideSettingsBlock,
  parseSlideSettings, normalizeSlideSettings, serializeSlideSettings,
  slideSettingsFor, mergeSlideSettings, slideLayoutSettingsFor, resolveSlideTransition,
  slideBlockRange, DEFAULT_SLIDE_TRANSITION, SLIDE_LAYOUTS, SLIDE_TRANSITIONS,
  reorderSlides, moveSlide, SLIDE_LAYOUT_INFO,
} from "../electron/renderer/slides-model.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const slidesPages = readFileSync(new URL("../electron/renderer/features/slides-pages.ts", import.meta.url), "utf8");
const slidesAccordion = readFileSync(new URL("../electron/renderer/features/slides-accordion.ts", import.meta.url), "utf8");
const pageEditor = readFileSync(new URL("../electron/renderer/features/page-editor-view.ts", import.meta.url), "utf8");
const blockControlsFeature = readFileSync(new URL("../electron/renderer/features/block-controls.ts", import.meta.url), "utf8");
const inlineMarkdown = readFileSync(new URL("../electron/renderer/features/inline-markdown.ts", import.meta.url), "utf8");
const blockInteractions = readFileSync(new URL("../electron/renderer/features/block-interactions.ts", import.meta.url), "utf8");
const blockRowView = readFileSync(new URL("../electron/renderer/features/block-row-view.ts", import.meta.url), "utf8");
const editorCommands = readFileSync(new URL("../electron/renderer/features/editor-commands.ts", import.meta.url), "utf8");
const newPageCommands = readFileSync(new URL("../electron/renderer/features/new-page-commands.ts", import.meta.url), "utf8");
const renderer = app + slidesAccordion + slidesPages + pageEditor + blockControlsFeature + inlineMarkdown + blockInteractions + blockRowView + editorCommands + newPageCommands;
const css = readCssSource();
const guide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0094-slides-page-type.md", import.meta.url), "utf8");
const adrOverview = readFileSync(new URL("../docs/adr/0098-slides-new-slide-and-fullscreen-overview.md", import.meta.url), "utf8");
const adrIndex = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");
const adrSteps = readFileSync(new URL("../docs/adr/0099-slides-steps-settings-transitions-inline-db-controls.md", import.meta.url), "utf8");
const adrAccordion = readFileSync(new URL("../docs/adr/0100-slides-editor-accordion-and-reordering.md", import.meta.url), "utf8");
const adrStableSteps = readFileSync(new URL("../docs/adr/0101-slide-background-gradients-and-stable-steps.md", import.meta.url), "utf8");
const adrLayouts = readFileSync(new URL("../docs/adr/0102-slide-layout-gallery-more-layouts.md", import.meta.url), "utf8");
const adrHiddenSettings = readFileSync(new URL("../docs/adr/0103-hide-raw-slide-settings-in-editor.md", import.meta.url), "utf8");
const adrMoreLayouts = readFileSync(new URL("../docs/adr/0104-more-slide-layouts-and-popover-fit.md", import.meta.url), "utf8");

const B = (type: string, text = "", extra: any = {}) => ({ type, text, ...extra });

test("slides model splits blocks on divider lines and ignores empty edge slides", () => {
  assert.equal(SLIDES_PAGE_TYPE, "slides");
  assert.equal(isSlidesPageData({ properties: { page_type: "slides" } }), true);
  assert.equal(isSlidesPageData({ properties: {} }), false);
  assert.equal(isSlidesPageData(null), false);

  const blocks = [
    B("divider"), B("h1", "One"), B("paragraph", "Intro"),
    B("divider"), B("divider"), B("image", "[image](assets/a.png)"), B("image", "[image](assets/b.png)"),
    B("divider"), B("bullet", "Item"), B("divider"),
  ];
  const slides = splitSlides(blocks);
  assert.equal(slides.length, 3);
  assert.deepEqual(slides.map((s: any) => s.blocks.map((b: any) => b.type)), [
    ["h1", "paragraph"], ["image", "image"], ["bullet"],
  ]);
  assert.deepEqual(splitSlides([]), [{ index: 0, blocks: [] }]);
  assert.deepEqual(splitSlides([B("divider"), B("paragraph", "   ")]), [{ index: 0, blocks: [] }]);
  assert.equal(defaultSlidesBlocks().some((b: any) => b.type === "divider"), true);
});

test("slides model maps editor block indices to the active slide", () => {
  const blocks = [
    B("h1", "One"), B("paragraph", "Intro"),
    B("divider"), B("h2", "Two"), B("paragraph", "Body"),
    B("divider"), B("image", "[image](assets/a.png)"),
  ];
  assert.equal(slideIndexForBlock(blocks, 0), 0);
  assert.equal(slideIndexForBlock(blocks, 1), 0);
  assert.equal(slideIndexForBlock(blocks, 2), 1, "divider previews the following slide");
  assert.equal(slideIndexForBlock(blocks, 3), 1);
  assert.equal(slideIndexForBlock(blocks, 5), 2);
  assert.equal(slideIndexForBlock(blocks, 6), 2);
  assert.equal(slideIndexForBlock([], 0), 0);
});

test("slides model groups consecutive images and lists and chooses adaptive layouts", () => {
  const imageBlocks = [B("h2", "Pics"), B("image", "[image](assets/a.png)"), B("image", "[image](assets/b.png)")];
  const groupedImages = groupSlideBlocks(imageBlocks);
  assert.deepEqual(groupedImages.map((g: any) => g.kind), ["h2", "images"]);
  assert.equal(groupedImages[1]!.blocks!.length, 2);
  assert.equal(slideLayoutFor(imageBlocks), "image-grid");

  const listBlocks = [B("bullet", "A"), B("bullet", "B"), B("numbered", "C")];
  assert.deepEqual(groupSlideBlocks(listBlocks).map((g: any) => g.kind), ["list"]);
  assert.equal(groupSlideBlocks(listBlocks)[0]!.blocks!.length, 3);

  assert.equal(slideLayoutFor([B("h1", "Title")]), "title");
  assert.equal(slideLayoutFor([B("h2", "Section")]), "section");
  assert.equal(slideLayoutFor([B("h2", "Cards"), B("paragraph", "One"), B("paragraph", "Two")]), "cards");
  assert.equal(slideLayoutFor([B("h2", "Media"), B("image", "[image](assets/a.png)")]), "media");
  assert.equal(slideLayoutFor([B("h2", "Text"), B("paragraph", "Body")]), "content");
  assert.equal(slideLayoutFor([]), "empty");
});

test("slides model treats YouTube embed link blocks as media", () => {
  const link = (meta: any = {}) => ({ type: "link", text: `[link:embed] https://www.youtube.com/watch?v=dQw4w9WgXcQ ${JSON.stringify({ title: "Video", description: "", site: "YouTube", image: "", videoId: "dQw4w9WgXcQ", fill: "", start: "", end: "", ...meta })}` });
  assert.equal(slideLayoutFor([B("h2", "Watch"), link({ start: "10", end: "30" })]), "media");
  assert.equal(slideLayoutFor([link()]), "media");
});

test("slides page type is wired with new-page item, page-type switch, split editor preview and fullscreen player", () => {
  assert.match(renderer, /import \{[^}]*splitSlides[^}]*\} from "\.\/slides-model\.js"/);
  for (const token of [
    "SLIDES_PAGE_TYPE", "isSlidesPageData", "defaultSlidesBlocks", "splitSlides", "slideIndexForBlock",
    "groupSlideBlocks", "slideLayoutFor", "setPageType", "Page type", "Slides",
    "renderSlidesPreviewPanel", "updateSlidesPreview", "renderSlideCanvas", "openSlidesPlayer",
    "closeSlidesPlayer", "requestFullscreen", "slides-editor-layout", "slides-preview-pane",
    "slides-player-overlay", "slides-player-stage", "slides-player-controls", "slides-player-overview",
    "slides-player-thumb", "slides-play-btn", "slide-canvas", "slide-image-grid", "slide-cards-grid",
    "slide-card", "slide-canvas-inner", "page_type",
  ]) {
    assert.ok(renderer.includes(token), `renderer includes ${token}`);
  }
  assert.match(renderer, /key: "s", label: "Slides"/);
  assert.match(renderer, /properties:\s*\{\s*page_type:/);
  assert.match(newPageCommands, /material:slideshow/);
  const editor = /function renderPageEditor\([^)]*\)[\s\S]*?\n  \}/.exec(pageEditor)?.[0] ?? "";
  assert.ok(editor, "found renderPageEditor");
  assert.match(editor, /isSlidesPageData\(d\)/);
  assert.match(editor, /slides-editor-layout/);
  assert.match(editor, /renderSlidesPreviewPanel\(/);
  for (const sel of [
    ".slides-editor-layout", ".slides-preview-pane", ".slide-canvas", ".slide-layout-title",
    ".slide-layout-cards", ".slide-cards-grid", ".slide-card", ".slide-image-grid",
    ".slides-player-overlay", ".slides-player-stage", ".slides-player-controls",
    ".slides-player-overview", ".slides-player-thumb", ".slides-play-btn",
  ]) {
    assert.ok(css.includes(sel), `styles.css defines ${sel}`);
  }
  assert.ok(existsSync(new URL("../electron/renderer/slides-model.d.ts", import.meta.url)));
  assert.match(guide, /Slides/i);
  assert.match(guide, /---/);
  assert.match(guide, /fullscreen/i);
  assert.match(guide, /preview/i);
  assert.match(guide, /arrow keys/i);
  assert.match(adr, /slides/i);
  assert.match(adr, /---/);
  assert.match(adr, /fullscreen/i);
  assert.match(adrIndex, /0094-slides-page-type\.md/);
});

test("slides model plans a new slide separator and fresh paragraph", () => {
  assert.deepEqual(newSlideAppendPlan([]), [{ type: "paragraph", text: "" }]);
  assert.deepEqual(newSlideAppendPlan([B("h1", "One")]), [
    { type: "divider", text: "" },
    { type: "paragraph", text: "" },
  ]);
  assert.deepEqual(newSlideAppendPlan([B("h1", "One"), B("divider")]), [
    { type: "paragraph", text: "" },
  ]);
  assert.deepEqual(newSlideAppendPlan([B("paragraph", "")]), [
    { type: "divider", text: "" },
    { type: "paragraph", text: "" },
  ]);
});

test("slides editor adds a New slide button next to New block", () => {
  assert.match(renderer, /import \{[^}]*newSlideAppendPlan[^}]*\} from "\.\/slides-model\.js"/);
  assert.ok(renderer.includes('"+ New slide"'), "New slide label exists");
  assert.match(renderer, /function appendNewSlideToEditor\(/);
  assert.match(renderer, /newSlideAppendPlan\(data\.blocks\)/);
  assert.match(renderer, /class: "block-add block-add-slide"/);
  assert.match(renderer, /appendNewSlideToEditor\(\)/);
  assert.match(renderer, /class: "block-add-row"/);
  assert.match(renderer, /appendBlockRowToEditor\(nb, data\.blocks\)/, "existing New block in-place append remains");
  assert.match(css, /\.block-add-row\s*\{[^}]*display:\s*flex/);
  assert.match(css, /\.block-add-slide\s*\{/);
});

test("New slide button rerenders the slide accordion and focuses the fresh slide", () => {
  const controls = readFileSync(new URL("../electron/renderer/features/block-controls.ts", import.meta.url), "utf8");
  const start = controls.indexOf("function appendNewSlideToEditor()");
  const end = controls.indexOf("function insertBlockBelow(", start);
  assert.ok(start >= 0 && end > start, "found appendNewSlideToEditor");
  const fn = controls.slice(start, end);
  assert.match(fn, /blocksCommit\(\)/);
  assert.match(fn, /if \(!inPlace \|\| accordion\) rerenderMain\(\)/);
  assert.match(fn, /requestAnimationFrame\(\(\) => focusBlock\(focusTarget\.__uid, "end"\)\)/, "focus runs after the accordion rerender");
  assert.match(fn, /requestAnimationFrame\(\(\) => updateSlidesPreview\(\)\)/);
  assert.doesNotMatch(fn, /const accordion = !!document\.querySelector\("\.block-editor\.slides-accordion"\)[\s\S]{0,400}focusBlock\(focusTarget\.__uid, "end"\);/);
  const editor = readFileSync(new URL("../electron/renderer/features/page-editor-view.ts", import.meta.url), "utf8");
  const newSlideStart = editor.indexOf("class: \"block-add block-add-slide\"");
  const newSlideEnd = editor.indexOf("}, \"+ New slide\")", newSlideStart);
  assert.ok(newSlideStart >= 0 && newSlideEnd > newSlideStart);
  const newSlideBtn = editor.slice(newSlideStart, newSlideEnd);
  assert.match(newSlideBtn, /onmousedown: \(e: any\) => \{ e\.preventDefault\(\); e\.stopPropagation\(\); appendNewSlideToEditor\(\); \}/);
  assert.match(newSlideBtn, /onclick: \(e: any\) => \{ e\.preventDefault\(\); e\.stopPropagation\(\); appendNewSlideToEditor\(\); \}/);
});

test("slides presentation overview is fullscreen with zoom out/in transitions", () => {
  for (const token of [
    "slides-player-overview-close", "slides-player-overview-hint", "openOverview",
    "closeOverviewWithZoom", "selectSlideFromOverview", "finishOverviewState",
    "slide-zoom-ghost", "animateGhost", "makeGhost", "prefers-reduced-motion",
    "overviewAnimating", "selectSlideFromOverview(i)",
  ]) {
    assert.ok(renderer.includes(token), `renderer includes ${token}`);
  }
  const overviewRule = /\.slides-player-overview\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.ok(overviewRule, "found slides-player-overview rule");
  assert.match(overviewRule, /inset:\s*0/, "overview takes the whole screen");
  assert.doesNotMatch(overviewRule, /right:\s*18px|bottom:\s*70px|width:\s*min\(760px/, "old lower-right panel positioning is gone");
  const gridRule = /\.slides-player-overview-grid\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.match(gridRule, /overflow-y:\s*auto/, "full-screen grid scrolls");
  assert.match(css, /\.slide-zoom-ghost\s*\{[^}]*position:\s*fixed/);
  assert.match(css, /\.slides-player-overview\.open\s*\{[^}]*opacity:\s*1/);
  assert.match(css, /\.slides-player-overlay\.overview-open \.slides-player-controls\s*\{[^}]*opacity:\s*0/);
  assert.match(guide, /New slide/i);
  assert.match(guide, /full.?screen/i);
  assert.match(guide, /zoom/i);
  assert.match(adrOverview, /new slide/i);
  assert.match(adrOverview, /fullscreen|full-screen/i);
  assert.match(adrOverview, /zoom/i);
  assert.match(adrIndex, /0098-slides-new-slide-and-fullscreen-overview\.md/);
});

test("small slide previews scale from their own container and videos autoplay", () => {
  const canvasRule = /\.slide-canvas\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.ok(canvasRule, "found .slide-canvas rule");
  assert.match(canvasRule, /container-type:\s*inline-size/);
  assert.doesNotMatch(canvasRule, /padding:\s*[^;]*cqw/, "padding stays off the query container itself");
  const innerRule = /\.slide-canvas-inner\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.ok(innerRule, "found .slide-canvas-inner rule");
  assert.match(innerRule, /display:\s*flex/);
  assert.match(innerRule, /padding:\s*5cqw 6cqw/);
  assert.match(innerRule, /gap:\s*2\.2cqw/);
  assert.match(css, /\.slide-layout-title > \.slide-canvas-inner/);
  assert.match(css, /\.slide-layout-cards > \.slide-canvas-inner/);
  assert.match(renderer, /const inner = el\("div", \{ class: "slide-canvas-inner" \}\)/);
  assert.match(renderer, /inner\.append\(/);
  const slidesStart = slidesPages.indexOf('if (b.type === "video") {');
  const slidesEnd = slidesPages.indexOf('if (b.type === "audio") {', slidesStart);
  const videoCase = slidesStart >= 0 && slidesEnd > slidesStart ? slidesPages.slice(slidesStart, slidesEnd) : "";
  assert.ok(videoCase, "found slide video renderer");
  assert.match(videoCase, /autoplay/);
  assert.match(videoCase, /muted/);
  assert.match(videoCase, /opts\.thumbnail/);
  assert.match(guide, /autoplay/i);
  assert.match(adrOverview, /autoplay/i);
  assert.match(adrOverview, /slide-canvas-inner|content box|cqw/i);
});

test("slide drawings resolve embedded drawing references and fill the slide area", () => {
  const drawStart = renderer.indexOf('if (b.type === "drawing") {', renderer.indexOf("function renderSlideGroup("));
  const drawEnd = renderer.indexOf('if (b.type === "link") {', drawStart);
  const drawingCase = drawStart >= 0 && drawEnd > drawStart ? renderer.slice(drawStart, drawEnd) : "";
  assert.ok(drawingCase, "found slide drawing renderer");
  for (const token of ["normalizeDrawingRef(", "drawingRefKey(", "state.drawingRefs", "loadDrawingRef(", "refreshSlideDrawingViews", "cached.scene", "DRAWING_DEFAULT_VIEW", "renderDrawingSvg("]) {
    assert.ok(drawingCase.includes(token), `slide drawing renderer handles ${token}`);
  }
  assert.match(renderer, /function refreshSlideDrawingViews\(/);
  assert.match(renderer, /slidesPlayerRefresh/);
  const svgRule = /\.slide-drawing svg\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.ok(svgRule, "found slide drawing svg rule");
  assert.match(svgRule, /width:\s*100%/);
  assert.match(svgRule, /height:\s*100%/);
  assert.match(css, /\.slide-drawing \.drawing-svg\s*\{[^}]*background:\s*transparent/);
  assert.match(guide, /drawing/i);
  assert.match(adrOverview, /drawing/i);
});

test("slide steps split on +++ breaks and reveal incrementally", () => {
  const blocks = [
    B("h2", "Why Baseless?"),
    B("bullet", "Plain files"),
    B("step", ""),
    B("bullet", "Databases beside them"),
    B("step", ""),
    B("bullet", "Works offline"),
  ];
  assert.equal(slideStepCount(blocks), 3);
  const steps = splitSlideSteps(blocks);
  assert.deepEqual(steps.map((s: any) => s.map((b: any) => b.type)), [
    ["h2", "bullet"], ["bullet"], ["bullet"],
  ]);
  assert.deepEqual(slideBlocksUpToStep(blocks, 0).map((b: any) => b.text), ["Why Baseless?", "Plain files"]);
  assert.deepEqual(slideBlocksUpToStep(blocks, 1).map((b: any) => b.text), ["Why Baseless?", "Plain files", "Databases beside them"]);
  assert.equal(slideBlocksUpToStep(blocks, 99).length, 4);
  // Leading/trailing step breaks and settings blocks never become empty steps.
  const odd = [B("step"), B("step"), B("code", "{\"layout\":\"cover\"}", { lang: "slide" }), B("step"), B("paragraph", "Only")];
  assert.equal(slideStepCount(odd), 1);
  assert.deepEqual(splitSlideSteps(odd)[0]!.map((b: any) => b.text), ["Only"]);
  assert.equal(slideStepCount([]), 1);
  assert.deepEqual(splitSlideSteps([]), [[]]);
  // Step breaks and settings blocks are not meaningful slide content.
  assert.equal(slideLayoutFor([B("code", "{}", { lang: "slide" }), B("h1", "Title")]), "title");
});

test("slide settings block parses, normalizes, serializes and resolves transitions", () => {
  assert.equal(isSlideSettingsBlock(B("code", "{}", { lang: "slide" })), true);
  assert.equal(isSlideSettingsBlock(B("code", "{}", { lang: "rust" })), false);
  assert.equal(isSlideSettingsBlock(B("paragraph", "slide")), false);

  const settings = parseSlideSettings(B("code", JSON.stringify({
    background: "assets/bg.webp",
    backgroundFit: "cover",
    backgroundPosition: "center top",
    backgroundDim: 145,
    layout: "cover",
    align: "center",
    transition: "zoom",
    bogus: true,
  }), { lang: "slide" }));
  assert.deepEqual(settings, {
    background: "assets/bg.webp",
    backgroundFit: "cover",
    backgroundPosition: "center top",
    backgroundDim: 100,
    layout: "cover",
    align: "center",
    transition: "zoom",
  });
  assert.deepEqual(normalizeSlideSettings({ layout: "nope", transition: "spin", backgroundDim: -5 }), { backgroundDim: 0 });
  assert.deepEqual(normalizeSlideSettings({ layout: "auto", align: "auto", transition: "none" }), { transition: "none" });
  assert.equal(parseSlideSettings(B("code", "{not json", { lang: "slide" })), null);
  assert.equal(parseSlideSettings(B("paragraph", "{}")), null);

  const block = B("code", "{\"layout\":\"split\"}", { lang: "slide" });
  assert.deepEqual(slideSettingsFor([B("h1", "Title"), block]), { layout: "split" });
  assert.deepEqual(slideSettingsFor([B("h1", "Title")]), {});
  assert.deepEqual(slideSettingsFor([B("code", "{bad", { lang: "slide" })]), {});

  assert.equal(serializeSlideSettings({}), "");
  assert.deepEqual(JSON.parse(serializeSlideSettings({ layout: "split", backgroundDim: 0, transition: "fade" })), {
    backgroundDim: 0,
    layout: "split",
    transition: "fade",
  });
  assert.deepEqual(mergeSlideSettings({ layout: "split", background: "assets/a.png" }, { layout: null, transition: "zoom" }), {
    background: "assets/a.png",
    transition: "zoom",
  });

  assert.deepEqual(SLIDE_LAYOUTS, ["auto", "title", "section", "content", "media", "split", "media-left", "sidebar-left", "sidebar-right", "columns-2", "columns-3", "columns-4", "comparison", "cards", "image-grid", "full-image", "quote", "statement", "center", "cover"]);
  assert.deepEqual(SLIDE_TRANSITIONS, ["slide", "push", "fade", "zoom", "cover", "flip", "blur", "rise", "wipe", "none"]);
  assert.equal(DEFAULT_SLIDE_TRANSITION, "slide");
  assert.equal(slideLayoutFor([B("h1", "Title")], { layout: "cover" }), "cover");
  assert.equal(slideLayoutFor([B("h1", "Title")], { layout: "auto" }), "title");
  assert.equal(slideLayoutSettingsFor([B("h1", "Title"), block]), "split");

  assert.equal(resolveSlideTransition([], undefined), "slide");
  assert.equal(resolveSlideTransition([], "fade"), "fade");
  assert.equal(resolveSlideTransition([], "bogus"), "slide");
  assert.equal(resolveSlideTransition([B("h1", "T"), B("code", "{\"transition\":\"zoom\"}", { lang: "slide" })], "fade"), "zoom");
  assert.equal(resolveSlideTransition([B("h1", "T"), B("code", "{\"transition\":\"none\"}", { lang: "slide" })], "fade"), "none");

  const pageBlocks = [B("h1", "One"), B("divider"), B("code", "{}", { lang: "slide" }), B("h2", "Two")];
  assert.deepEqual(slideBlockRange(pageBlocks, 1), { start: 2, end: 4 });
  assert.equal(slideBlockRange(pageBlocks, 99), null);
});

test("slide model groups manual columns inside a slide", () => {
  const blocks = [
    B("h2", "Compare"),
    B("paragraph", "Left one", { columns: 2, column: 0, column_group: "g1" }),
    B("paragraph", "Left two", { columns: 2, column: 0, column_group: "g1" }),
    B("paragraph", "Right", { columns: 2, column: 1, column_group: "g1" }),
  ];
  const groups = groupSlideBlocks(blocks);
  assert.deepEqual(groups.map((g: any) => g.kind), ["h2", "columns"]);
  assert.equal(groups[1]!.columnsCount, 2);
  assert.deepEqual(groups[1]!.columns!.map((col: any) => col.map((g: any) => g.block!.text)), [["Left one", "Left two"], ["Right"]]);
  assert.equal(slideLayoutFor(blocks), "content");
  // Manual columns can be turned into cards or split if the author asks.
  assert.equal(slideLayoutFor(blocks, { layout: "cards" }), "cards");
});

test("step breaks are a real editor block, parsed and typed as +++", async () => {
  const { parseMarkdownBlocks } = await import("../electron/renderer/md-blocks.js");
  const parsed = parseMarkdownBlocks("One\n\n+++\n\nTwo\n");
  assert.deepEqual(parsed.map((b: any) => b.type), ["paragraph", "step", "paragraph"]);
  assert.match(renderer, /text\.length >= 3 && \/\^\\\+\{3,\}\$\/\.test\(text\)\).*type: "step"/);
  assert.match(renderer, /\{ type: "step", keywords: \[[^\]]*"step"/);
  assert.match(renderer, /if \(type === "step"\)/);
  assert.match(renderer, /block-step-break/);
  assert.match(renderer, /case "step": return "\+\+\+"/);
  assert.ok(renderer.includes('NON_EDITABLE_BLOCKS = new Set(["divider", "step"') || /NON_EDITABLE_BLOCKS = new Set\(\[[^\]]*"step"/.test(app));
  assert.match(css, /\.block-step-break\s*\{/);
  assert.match(guide, /\+\+\+/);
});

test("slide settings block drives layout, background image, alignment and page transition", () => {
  for (const token of [
    "splitSlideSteps", "slideSettingsFor",
    "mergeSlideSettings", "serializeSlideSettings", "isSlideSettingsBlock", "slideBlockRange",
    "resolveSlideTransition", "openSlideSettingsPopover", "patchSlideSettings",
    "pickSlideBackgroundImage", "slides-settings-btn", "slides-settings-popover",
    "slide-has-background", "slide-background-image", "slide-background-dim",
    "slide-align-center", "slide_transition", "slide-split-grid", "slide-columns",
  ]) {
    assert.ok(renderer.includes(token), `renderer includes ${token}`);
  }
  const canvasFn = /function renderSlideCanvas\([\s\S]*?\n(?:  )?\}/.exec(renderer)?.[0] ?? "";
  assert.ok(canvasFn, "found renderSlideCanvas");
  assert.match(canvasFn, /slideSettingsFor\(blocks\)/);
  assert.match(canvasFn, /settings\.background/);
  assert.match(canvasFn, /assetFileUrl\(settings\.background\)/);
  assert.match(canvasFn, /slideLayoutFor\(blocks, settings\)/);
  assert.match(canvasFn, /opts\.stepLimit/);
  assert.match(canvasFn, /slide-step-enter/);
  assert.match(renderer, /slideLayoutFor\(blocks, settings\)/);
  assert.match(slidesPages, /function patchSlideSettings\(slideIndex: any, patch: any\)/);
  assert.match(renderer, /function chooseSlideBackgroundImage\(|pickSlideBackgroundImage/);
  assert.match(renderer, /savePageProperties\(pageId, \{ slide_transition:/);
  for (const sel of [
    ".slide-background", ".slide-background-image", ".slide-background-dim",
    ".slide-has-background", ".slide-split-grid", ".slide-columns", ".slide-step-enter",
    ".slides-settings-popover", ".slides-settings-btn",
  ]) {
    assert.ok(css.includes(sel), `styles.css defines ${sel}`);
  }
  assert.match(css, /\.slide-canvas\s*\{[^}]*position:\s*relative/);
  assert.match(guide, /```slide/);
  assert.match(guide, /background/i);
  assert.match(guide, /transition/i);
});

test("slide presenters animate transitions, reveal steps and can hide controls with H", () => {
  for (const token of [
    "stepIndex", "splitSlideSteps(", "goToSlide(",
    "transitionAnimating", "finishActiveTransition", "slide-transition-ghost",
    "controlsHidden", "setControlsHidden", "controls-hidden", "visibility_off",
    "Step ${stepIndex + 1}", "animateSteps",
  ]) {
    assert.ok(renderer.includes(token), `renderer includes ${token}`);
  }
  assert.match(renderer, /key === "h"|toLowerCase\(\) === "h"/);
  assert.match(renderer, /clientY >= window\.innerHeight - 90/);
  assert.match(renderer, /aria-label": "Hide controls/);
  for (const sel of [".slides-player-overlay.controls-hidden .slides-player-controls", ".slides-player-overlay.controls-hidden .slides-player-overview-btn"]) {
    assert.ok(css.includes(sel), `styles.css defines ${sel}`);
  }
  assert.match(guide, /\+\+\+/);
  assert.match(guide, /step/i);
  assert.match(guide, /\bH\b/);
});

test("inline database views render read-only inside slides", () => {
  for (const token of [
    "renderSlideInlineDatabase", "refreshSlideInlineViews", "slide-inline-db",
    "forceReadonlyRender", "parseInlineConfig(block.text)", "ensureInlineScope(key, pageId, config)",
    "loadInlineTable(key).then(() => refreshSlideInlineViews())", "renderEditableTable(key, scope.data)",
  ]) {
    assert.ok(renderer.includes(token), `renderer includes ${token}`);
  }
  const inlineFn = /function renderSlideInlineDatabase\([\s\S]*?\n(?:  )?\}/.exec(renderer)?.[0] ?? "";
  assert.ok(inlineFn, "found renderSlideInlineDatabase");
  assert.match(inlineFn, /inert/);
  assert.match(inlineFn, /bumpForceReadonly\(1\)/);
  assert.match(inlineFn, /bumpForceReadonly\(-1\)/);
  assert.match(renderer, /if \(forceReadonlyRender > 0\) return true/);
  assert.match(css, /\.slide-inline-db\s*\{/);
  assert.match(css, /\.slide-inline-db \.db-grid/);
  assert.match(guide, /inline database/i);
});

test("ADR-0099 records the Slides steps, settings, transitions, inline DB and controls", () => {
  assert.match(adrSteps, /\+\+\+/);
  assert.match(adrSteps, /```slide/);
  assert.match(adrSteps, /inline database/i);
  assert.match(adrSteps, /transition/i);
  assert.match(adrSteps, /controls/i);
  assert.match(adrIndex, /0099-slides-steps-settings-transitions-inline-db-controls\.md/);
});

test("slides model reorders whole slides and keeps separators canonical", () => {
  const one = [B("code", "{\"layout\":\"cover\"}", { lang: "slide" }), B("h1", "One"), B("step"), B("bullet", "a")];
  const two = [B("h2", "Two"), B("paragraph", "body")];
  const three = [B("h2", "Three"), B("inlinedb", "{}")];
  const blocks = [...one, B("divider"), ...two, B("divider"), ...three];
  const before = JSON.stringify(blocks);

  const moved = reorderSlides(blocks, 0, 2);
  assert.equal(JSON.stringify(blocks), before, "input blocks are not mutated");
  assert.deepEqual(splitSlides(moved).map((s: any) => s.blocks.map((b: any) => b.text)), [
    ["Two", "body"], ["Three", "{}"], ["{\"layout\":\"cover\"}", "One", "", "a"],
  ]);
  assert.equal(moved.filter((b: any) => b.type === "divider").length, 2);
  assert.equal(moved[0]!.text, "Two", "leading divider does not survive a reorder");
  // Settings and step blocks travel with their slide, by object identity.
  const lastSlide = splitSlides(moved)[2]!.blocks;
  assert.equal(lastSlide[0], one[0]);
  assert.equal(lastSlide[2], one[2]);

  assert.deepEqual(splitSlides(reorderSlides(blocks, 2, 0)).map((s: any) => s.blocks[0].text), ["Three", "{\"layout\":\"cover\"}", "Two"]);
  assert.deepEqual(splitSlides(moveSlide(blocks, 1, 1)).map((s: any) => s.blocks[0].text), ["{\"layout\":\"cover\"}", "Three", "Two"]);
  assert.deepEqual(splitSlides(moveSlide(blocks, 0, -1)).map((s: any) => s.blocks[0].text), ["{\"layout\":\"cover\"}", "Two", "Three"]);
  assert.deepEqual(reorderSlides(blocks, 9, 0), blocks);
  assert.deepEqual(reorderSlides(blocks, 0, 0), blocks);
});

test("Slides editor renders a collapsible accordion with labeled slide dividers", () => {
  assert.match(slidesAccordion, /import \{[^}]*reorderSlides[^}]*\} from "\.\.\/slides-model\.js"/);
  assert.match(slidesAccordion, /import \{[^}]*moveSlide[^}]*\} from "\.\.\/slides-model\.js"|moveSlide\(/);
  for (const token of [
    "renderSlidesAccordion", "renderBlockRowsForList", "slidesCollapsedByPage",
    "slidesCollapsedSet", "toggleSlideCollapsed", "activateSlideHeader", "ensureMissingBlockUids",
    "slideSummaryText", "startSlideDrag", "endSlideDrag", "clearSlideDropMarks",
    "onSlideSectionDragOver", "onSlideSectionDrop", "applySlideDrop", "moveSlideAt",
    "shiftCollapsedSlides", "slides-accordion", "slide-section-head", "slide-section-rule",
    "slide-section-line", "slide-section-label", "slide-section-summary", "slide-section-body",
    "slide-collapse-btn", "slide-section-tools", "slide-tool-btn", "slide-drag-handle",
    "slide-move-up", "slide-move-down", "slide-drop-before", "slide-drop-after", "slide-dragging",
    "slideDrag", "draggable: \"true\"", "aria-expanded", "Slide ${i + 1}",
  ]) {
    assert.ok(renderer.includes(token), `renderer includes ${token}`);
  }
  const accordion = /function renderSlidesAccordion\([\s\S]*?\n  \}/.exec(slidesAccordion)?.[0] ?? "";
  assert.ok(accordion, "found renderSlidesAccordion");
  assert.match(accordion, /splitSlides\(blocks\)/);
  assert.match(accordion, /onSlideSectionDragOver/);
  assert.match(accordion, /onSlideSectionDrop/);
  assert.match(accordion, /toggleSlideCollapsed/);
  assert.match(accordion, /moveSlideAt/);
  const renderFn = /function renderBlocksForEditor\([\s\S]*?\n  \}/.exec(slidesAccordion)?.[0] ?? "";
  assert.match(renderFn, /renderSlidesAccordion\(blocks\)/);
  assert.match(renderFn, /renderBlockRowsForList\(blocks, blocks\)/);
  assert.match(renderer, /class: `block-editor\$\{isSlidesPageData\(d\) \? " slides-accordion" : ""\}`/);
  assert.match(renderer, /slides-accordion/);
  // Hidden divider blocks must not break nav / drag / drop target math.
  assert.match(renderer, /\.block-editor\.slides-accordion/);
  assert.match(renderer, /remaining\.findIndex\(\(b(?:: any)?\) => String\(b\.__uid\) === String\(\(row as HTMLElement\)\.dataset\.blockUid\)\)/);
  assert.match(renderer, /\.slide-section-head/);
  for (const sel of [
    ".slide-section", ".slide-section-head", ".slide-section-rule", ".slide-section-line",
    ".slide-section-label", ".slide-section-summary", ".slide-section-tools",
    ".slide-collapse-btn", ".slide-section-body", ".slide-drag-handle",
    ".slide-section.slide-drop-before", ".slide-section.slide-drop-after",
    ".slide-section.slide-dragging",
  ]) {
    assert.ok(css.includes(sel), `styles.css defines ${sel}`);
  }
  const collapsedBody = /\.slide-section\.collapsed \.slide-section-body\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.match(collapsedBody, /display:\s*none/);
  const labelRule = /\n\.slide-section-label\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.match(labelRule, /border-radius:\s*999px/);
  assert.match(labelRule, /border:\s*1px solid var\(--line\)/);
  assert.match(guide, /accordion/i);
  assert.match(guide, /reorder/i);
});

test("slide background gradients add dark/light overlays for readable text", () => {
  const parsed = parseSlideSettings(B("code", JSON.stringify({
    background: "assets/bg.webp",
    backgroundGradient: "light",
    backgroundGradientStrength: 140,
  }), { lang: "slide" }));
  assert.deepEqual(parsed, {
    background: "assets/bg.webp",
    backgroundGradient: "light",
    backgroundGradientStrength: 100,
  });
  assert.deepEqual(normalizeSlideSettings({ backgroundGradient: "none", backgroundGradientStrength: -3 }), { backgroundGradientStrength: 0 });
  assert.deepEqual(normalizeSlideSettings({ backgroundGradient: "diagonal" }), {});
  assert.deepEqual(mergeSlideSettings({ background: "assets/a.png", backgroundGradient: "dark" }, { backgroundGradient: "light" }), {
    background: "assets/a.png",
    backgroundGradient: "light",
  });

  for (const token of [
    "backgroundGradient", "backgroundGradientStrength", "slide-background-gradient",
    "slide-bg-light", "Gradient overlay", "Gradient strength",
  ]) {
    assert.ok(renderer.includes(token), `renderer includes ${token}`);
  }
  const canvasFn = /function renderSlideCanvas\([\s\S]*?\n(?:  )?\}/.exec(renderer)?.[0] ?? "";
  assert.match(canvasFn, /slide-background-gradient/);
  assert.match(canvasFn, /slide-bg-light/);
  assert.match(canvasFn, /backgroundGradientStrength/);
  for (const sel of [
    ".slide-background-gradient", ".slide-background-gradient-dark",
    ".slide-background-gradient-light", ".slide-has-background.slide-bg-light",
  ]) {
    assert.ok(css.includes(sel), `styles.css defines ${sel}`);
  }
  assert.match(css, /\.slide-background-gradient-dark\s*\{[^}]*linear-gradient/);
  assert.match(css, /\.slide-background-gradient-light\s*\{[^}]*linear-gradient/);
  assert.match(guide, /gradient/i);
});

test("revealing slide steps reserves layout space and updates the current canvas in place", () => {
  const canvasFn = /function renderSlideCanvas\([\s\S]*?\n(?:  )?\}/.exec(renderer)?.[0] ?? "";
  assert.ok(canvasFn, "found renderSlideCanvas");
  assert.match(canvasFn, /splitSlideSteps\(blocks\)/);
  assert.match(canvasFn, /markBlockStep|markStep/);
  assert.doesNotMatch(canvasFn, /slideBlocksUpToStep\(/, "steps are not re-flowed by slicing blocks");
  for (const token of [
    "data-slide-step", "slide-step-future", "slide-step-enter",
    "updateStepsInPlace", "markBlockStep", "stepOf",
  ]) {
    assert.ok(renderer.includes(token), `renderer includes ${token}`);
  }
  const listFn = /function renderSlideListGroup\([\s\S]*?\n(?:  )?\}/.exec(renderer)?.[0] ?? "";
  assert.match(listFn, /markBlockStep/);
  const nextFn = /const next = \(\) => \{[\s\S]*?\n  \};/.exec(renderer)?.[0] ?? "";
  assert.ok(nextFn, "found next handler");
  assert.match(nextFn, /updateStepsInPlace\(/);
  const futureRule = /\.slide-step-future\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.ok(futureRule, "found .slide-step-future rule");
  assert.match(futureRule, /visibility:\s*hidden/);
  assert.doesNotMatch(futureRule, /display:\s*none/);
  assert.match(css, /\.slide-step-enter\s*\{[^}]*animation:/);
});

test("ADR-0100/0101 record the slide accordion, reordering, gradients and stable step reveal", () => {
  assert.match(adrAccordion, /accordion/i);
  assert.match(adrAccordion, /reorder/i);
  assert.match(adrAccordion, /reorderSlides/);
  assert.match(adrStableSteps, /backgroundGradient/);
  assert.match(adrStableSteps, /visibility:\s*hidden/);
  assert.match(adrStableSteps, /updateStepsInPlace/);
  assert.match(adrIndex, /0100-slides-editor-accordion-and-reordering\.md/);
  assert.match(adrIndex, /0101-slide-background-gradients-and-stable-steps\.md/);
});

test("slides support extra layouts and a visual layout picker with live hover preview", () => {
  assert.equal(SLIDE_LAYOUT_INFO.length, SLIDE_LAYOUTS.length);
  assert.deepEqual(SLIDE_LAYOUT_INFO.map((l: any) => l.id), SLIDE_LAYOUTS);
  for (const info of SLIDE_LAYOUT_INFO) {
    assert.ok(info.label && info.hint, `layout ${info.id} has a label and hint`);
  }
  for (const layout of ["columns-2", "columns-3", "media-left", "full-image", "quote"] as const) {
    assert.equal(slideLayoutFor([B("h2", "T"), B("paragraph", "P")], { layout }), layout);
  }
  const canvasFn = /function renderSlideCanvas\([\s\S]*?\n(?:  )?\}/.exec(renderer)?.[0] ?? "";
  for (const token of ["columns-2", "columns-3", "media-left", "full-image", "slide-columns-fill", "slide-full-image-caption", "slide-full-image-has-media"]) {
    assert.ok(canvasFn.includes(token), `renderSlideCanvas handles ${token}`);
  }
  for (const token of [
    "SLIDE_LAYOUT_INFO", "slides-layout-picker", "slides-layout-option", "slideLayoutMini",
    "previewLayoutCanvas", "setLayoutPreview", "data-layout", "onmouseenter",
  ]) {
    assert.ok(renderer.includes(token), `renderer includes ${token}`);
  }
  const picker = /function openSlideSettingsPopover\([\s\S]*?\n(?:  )?\}/.exec(renderer)?.[0] ?? "";
  assert.match(picker, /SLIDE_LAYOUT_INFO/);
  assert.match(picker, /slides-layout-picker/);
  assert.match(picker, /onmouseenter/);
  assert.match(picker, /previewLayoutCanvas/);
  for (const sel of [
    ".slides-layout-picker", ".slides-layout-option", ".slides-layout-mini", ".slm-row",
    ".slm-col", ".slm-box", ".slide-columns-fill", ".slide-layout-quote",
    ".slide-full-image-caption", ".slide-layout-full-image.slide-full-image-has-media",
  ]) {
    assert.ok(css.includes(sel), `styles.css defines ${sel}`);
  }
  assert.match(guide, /2 columns|two columns|3 columns|three columns/i);
  assert.match(guide, /layout/i);
  assert.match(guide, /preview/i);
});

test("ADR-0102 records extra slide layouts and the visual live layout picker", () => {
  assert.match(adrLayouts, /SLIDE_LAYOUT_INFO/);
  assert.match(adrLayouts, /columns-2/);
  assert.match(adrLayouts, /full-image/);
  assert.match(adrLayouts, /live preview/i);
  assert.match(adrIndex, /0102-slide-layout-gallery-more-layouts\.md/);
});

test("raw slide settings JSON stays out of the editor and is edited visually", () => {
  const accordion = /function renderSlidesAccordion\([\s\S]*?\n  \}/.exec(slidesAccordion)?.[0] ?? "";
  assert.ok(accordion, "found renderSlidesAccordion");
  assert.match(accordion, /!isSlideSettingsBlock\(b\)/);
  assert.match(renderer, /function isSlidesStructuralBlock\(/);
  assert.match(renderer, /isSlidesStructuralBlock\(blocks\[result\.index\]\)/);
  for (const token of [
    "slide-section-settings", "slideSettingsTitle", "has-settings",
    "openSlideSettingsPopover(i, e.currentTarget)", "Slide settings",
  ]) {
    assert.ok(renderer.includes(token), `renderer includes ${token}`);
  }
  const toggle = /function slideSettingsTitle\([\s\S]*?\n  \}/.exec(slidesAccordion)?.[0] ?? "";
  assert.ok(toggle, "found slideSettingsTitle");
  assert.match(toggle, /layout/);
  assert.match(toggle, /background/);
  assert.match(toggle, /transition/);
  for (const sel of [".slide-section-settings", ".slide-section-settings.has-settings", ".slide-section-settings.has-settings::after"]) {
    assert.ok(css.includes(sel), `styles.css defines ${sel}`);
  }
  assert.match(guide, /hidden from the editor|settings button|tune button|settings gear/i);
  assert.match(adrHiddenSettings, /hide|hidden/i);
  assert.match(adrHiddenSettings, /JSON/);
  assert.match(adrIndex, /0103-hide-raw-slide-settings-in-editor\.md/);
});

test("extra slide layouts (sidebar, 4 columns, comparison, statement, center) and popover viewport fit", () => {
  assert.equal(SLIDE_LAYOUT_INFO.length, SLIDE_LAYOUTS.length);
  assert.equal(SLIDE_LAYOUTS.length, 20);
  for (const id of ["sidebar-left", "sidebar-right", "columns-4", "comparison", "statement", "center"]) {
    const info = SLIDE_LAYOUT_INFO.find((l: any) => l.id === id);
    assert.ok(info && info.label && info.hint, `layout ${id} has label/hint`);
    assert.equal(slideLayoutFor([B("h2", "T"), B("paragraph", "P")], { layout: id } as any), id);
  }
  const canvasFn = /function renderSlideCanvas\([\s\S]*?\n(?:  )?\}/.exec(renderer)?.[0] ?? "";
  for (const token of ["columns-4", "sidebar-left", "sidebar-right", "comparison", "slide-sidebar-grid", "slide-sidebar-col", "slide-sidebar-main", "slide-comparison-grid", "slide-comparison-col"]) {
    assert.ok(canvasFn.includes(token), `renderSlideCanvas handles ${token}`);
  }
  const mini = /function slideLayoutMini\([\s\S]*?\n(?:  )?\}/.exec(renderer)?.[0] ?? "";
  for (const token of ["sidebar-left", "sidebar-right", "columns-4", "comparison", "statement", "center"]) {
    assert.ok(mini.includes(token), `slideLayoutMini handles ${token}`);
  }
  assert.match(renderer, /function positionSlidesSettingsPopover\(/);
  assert.match(renderer, /positionSlidesSettingsPopover\(pop, anchor\)/);
  assert.match(renderer, /pop\.style\.maxHeight = `\$\{Math\.max\(60, window\.innerHeight - 24\)\}px`/);
  assert.match(renderer, /chooseSlideSettingsPlacement\(/);
  const popRule = /\.slides-settings-popover\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.match(popRule, /overflow-y:\s*auto/);
  assert.match(popRule, /overscroll-behavior:\s*contain/);
  const pickerRule = /\.slides-layout-picker\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
  assert.match(pickerRule, /repeat\(4,\s*minmax\(0,\s*1fr\)\)/);
  for (const sel of [
    ".slide-sidebar-grid", ".slide-sidebar-col", ".slide-sidebar-main",
    ".slide-comparison-grid", ".slide-comparison-col",
    ".slide-layout-statement", ".slide-layout-center",
  ]) {
    assert.ok(css.includes(sel), `styles.css defines ${sel}`);
  }
  assert.match(guide, /sidebar/i);
  assert.match(guide, /comparison/i);
  assert.match(guide, /4 columns/i);
  assert.match(guide, /statement/i);
  assert.match(adrMoreLayouts, /positionSlidesSettingsPopover/);
  assert.match(adrMoreLayouts, /sidebar-left/);
  assert.match(adrMoreLayouts, /comparison/);
  assert.match(adrIndex, /0104-more-slide-layouts-and-popover-fit\.md/);
});

test("slide model groups boxes and weighted columns (markdown containers)", () => {
  // A box outside columns is one group with its inner groups.
  const boxy = [
    B("h2", "Title"),
    B("paragraph", "Box one", { box_group: "b1", box_variant: "tip", box_title: "Tip" }),
    B("paragraph", "Box two", { box_group: "b1", box_variant: "tip", box_title: "Tip" }),
    B("paragraph", "Outside"),
  ];
  const bg = groupSlideBlocks(boxy);
  assert.deepEqual(bg.map((g: any) => g.kind), ["h2", "box", "paragraph"]);
  assert.equal(bg[1]!.variant, "tip");
  assert.equal(bg[1]!.title, "Tip");
  assert.deepEqual(bg[1]!.children!.map((c: any) => c.block!.text), ["Box one", "Box two"]);
  // Boxes render in content layout; cards layout puts a box in its own card.
  assert.equal(slideLayoutFor(boxy), "content");
  assert.equal(slideLayoutFor(boxy, { layout: "cards" }), "cards");

  // Columns with weights and a box per column.
  const weighted = [
    B("paragraph", "Wide", { columns: 2, column: 0, column_group: "g1", column_weight: 2, box_group: "b2", box_variant: "warn", box_title: "W" }),
    B("paragraph", "Narrow", { columns: 2, column: 1, column_group: "g1", column_weight: 1 }),
  ];
  const wg = groupSlideBlocks(weighted);
  assert.deepEqual(wg.map((g: any) => g.kind), ["columns"]);
  assert.deepEqual(wg[0]!.weights, [2, 1]);
  assert.equal((wg[0]!.columns![0]![0] as any).kind, "box");
  assert.equal((wg[0]!.columns![0]![0] as any).variant, "warn");
  assert.equal((wg[0]!.columns![0]![0] as any).title, "W");
  assert.equal((wg[0]!.columns![1]![0] as any).kind, "paragraph");

  // A box wrapping a whole column row is outer: the columns group is its child.
  const wrapped = [
    B("paragraph", "L", { columns: 2, column: 0, column_group: "g2", box_group: "b3", box_variant: "note", box_title: "" }),
    B("paragraph", "R", { columns: 2, column: 1, column_group: "g2", box_group: "b3", box_variant: "note", box_title: "" }),
  ];
  const wrapp = groupSlideBlocks(wrapped);
  assert.equal(wrapp.length, 1);
  assert.equal(wrapp[0]!.kind, "box");
  assert.equal(wrapp[0]!.children![0]!.kind, "columns");
  assert.equal(wrapp[0]!.children![0]!.columns!.length, 2);
});

test("renderer models markdown containers: columns (weighted), boxes, nesting", async () => {
  const { parseMarkdownBlocks } = await import("../electron/renderer/md-blocks.js");
  const md = "::: columns\n::: column 2\nleft\n\nleft two\n:::\n::: column\n::: box tip Hello\nright\n:::\n:::\n:::\n\n::: box warn Watch out\nbody\n:::\n";
  const parsed = parseMarkdownBlocks(md) as any[];
  assert.deepEqual(parsed.map((b: any) => b.text), ["left", "left two", "right", "body"]);
  assert.equal(parsed[0].column_weight, 2);
  assert.equal(parsed[1].column_weight, 2);
  assert.equal(parsed[0].column, 0);
  assert.equal(parsed[2].column, 1);
  assert.equal(parsed[1].column_group, parsed[2].column_group);
  assert.equal(parsed[2].box_variant, "tip");
  assert.equal(parsed[2].box_title, "Hello");
  assert.equal(parsed[2].columns, 2);
  assert.equal(parsed[3].box_variant, "warn");
  assert.equal(parsed[3].box_title, "Watch out");
  assert.ok(parsed[3].box_group && parsed[3].box_group !== parsed[2].box_group);
  // Unterminated containers stay plain text.
  const plain = parseMarkdownBlocks("::: box\nno close") as any[];
  assert.ok(!plain.some((b: any) => b.box_group));
  // Renderer renders slide boxes and weighted columns.
  assert.match(slidesPages, /group\.kind === "box"/);
  assert.match(slidesPages, /slide-box slide-box-\$\{|slide-box-"\s*\+\s*.*variant|slide-box-\$\{.*variant/);
  assert.match(slidesPages, /group\.weights/);
  assert.match(css, /\.slide-box\s*\{/);
  assert.match(css, /\.slide-box-title\s*\{/);
  // Editor rows render box groups and weighted column grids.
  assert.match(slidesAccordion, /box_group/);
  assert.match(slidesAccordion, /block-box/);
  assert.match(slidesAccordion, /column_weight/);
  const guide02 = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
  assert.match(guide02, /::: box/);
  assert.match(guide02, /::: column 2|column 2/);
});

test("editor column operations keep a box-wrapped row inside its box", () => {
  assert.match(slidesAccordion, /const rowBox = row\.rowBlocks\[0\]\?\.box_group[\s\S]{0,200}nb\.box_group = rowBox\.box_group/);
});
