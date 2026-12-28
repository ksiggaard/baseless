import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, existsSync } from "node:fs";
import {
  SLIDES_PAGE_TYPE, isSlidesPageData, defaultSlidesBlocks, splitSlides,
  slideIndexForBlock, groupSlideBlocks, slideLayoutFor,
} from "../electron/renderer/slides-model.js";

const app = readFileSync(new URL("../electron/renderer/app.js", import.meta.url), "utf8");
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0094-slides-page-type.md", import.meta.url), "utf8");
const adrIndex = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");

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

test("slides page type is wired with new-page item, page-type switch, split editor preview and fullscreen player", () => {
  assert.match(app, /import \{[^}]*splitSlides[^}]*\} from "\.\/slides-model\.js"/);
  for (const token of [
    "SLIDES_PAGE_TYPE", "isSlidesPageData", "defaultSlidesBlocks", "splitSlides", "slideIndexForBlock",
    "groupSlideBlocks", "slideLayoutFor", "setPageType", "Page type", "Slides",
    "renderSlidesPreviewPanel", "updateSlidesPreview", "renderSlideCanvas", "openSlidesPlayer",
    "closeSlidesPlayer", "requestFullscreen", "slides-editor-layout", "slides-preview-pane",
    "slides-player-overlay", "slides-player-stage", "slides-player-controls", "slides-player-overview",
    "slides-player-thumb", "slides-play-btn", "slide-canvas", "slide-image-grid", "slide-cards-grid",
    "slide-card", "page_type",
  ]) {
    assert.ok(app.includes(token), `app includes ${token}`);
  }
  assert.match(app, /key: "s", label: "Slides"/);
  assert.match(app, /properties:\s*\{\s*page_type:/);
  const editor = /function renderPageEditor\([\s\S]*?\n\}/.exec(app)?.[0] ?? "";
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
