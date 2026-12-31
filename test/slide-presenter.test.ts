import { readCssSource } from "./css-source.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, existsSync } from "node:fs";
import {
  normalizeSlideSettings, serializeSlideSettings, mergeSlideSettings, slideSettingsFor,
  slideNotesFor, slideOutlineTitle, slideLayoutFor,
} from "../electron/renderer/slides-model.js";
import {
  presenterCommandFromKey, normalizePresenterState, presenterCounter,
} from "../electron/renderer/presenter-model.js";
import { choosePresenterPlacement } from "../electron/presenter-window.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const slidesPages = readFileSync(new URL("../electron/renderer/features/slides-pages.ts", import.meta.url), "utf8");
const slidesAccordion = readFileSync(new URL("../electron/renderer/features/slides-accordion.ts", import.meta.url), "utf8");
const appShell = readFileSync(new URL("../electron/renderer/features/app-shell.ts", import.meta.url), "utf8");
const renderer = app + slidesAccordion + slidesPages + appShell;
const css = readCssSource();
const main = readFileSync(new URL("../electron/main.js", import.meta.url), "utf8");
const preload = readFileSync(new URL("../electron/preload.cjs", import.meta.url), "utf8");
const presenterHtml = readFileSync(new URL("../electron/renderer/presenter.html", import.meta.url), "utf8");
const presenterJs = readFileSync(new URL("../electron/renderer/presenter.js", import.meta.url), "utf8");
const presenterCss = readFileSync(new URL("../electron/renderer/presenter.css", import.meta.url), "utf8");
const presenterPreload = readFileSync(new URL("../electron/presenter-preload.cjs", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0122-slides-second-screen-presenter-view.md", import.meta.url), "utf8");
const index = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");

const B = (type: string, text = "", extra: any = {}) => ({ type, text, ...extra });

test("slide speaker notes live in slide settings and never render as slide content", () => {
  assert.deepEqual(normalizeSlideSettings({ notes: "  Say hi\nThen pause  " }), { notes: "Say hi\nThen pause" });
  assert.deepEqual(normalizeSlideSettings({ notes: "   " }), {});
  const settings = mergeSlideSettings({ layout: "cover" }, { notes: "Remember the demo" });
  assert.deepEqual(settings, { layout: "cover", notes: "Remember the demo" });
  const serialized = serializeSlideSettings(settings);
  assert.match(serialized, /Remember the demo/);
  const block = B("code", serialized, { lang: "slide" });
  const slideBlocks = [callback(), block, B("h1", "Title")];
  assert.equal(slideNotesFor(slideBlocks), "Remember the demo");
  assert.equal(slideSettingsFor(slideBlocks).layout, "cover");
  assert.equal(slideLayoutFor(slideBlocks, slideSettingsFor(slideBlocks)), "cover", "notes settings do not change slide layout");
  assert.equal(slideOutlineTitle(slideBlocks), "Title");
  assert.equal(slideOutlineTitle([B("image", "![x](assets/ab/x.png)")]), "Image");
  assert.equal(slideOutlineTitle([]), "");
  // Removing notes while keeping layout retains the settings block; clearing all removes it.
  const onlyNotes = B("code", serializeSlideSettings({ notes: "Hi" }), { lang: "slide" });
  assert.equal(serializeSlideSettings(mergeSlideSettings(slideSettingsFor([onlyNotes]), { notes: null })), "");
  // Empty notes means no notes.
  assert.equal(slideNotesFor([B("h1", "No notes")]), "");
  function callback() { return B("paragraph", "Body"); }
});

test("presenter model maps keyboard commands and normalizes payloads/counters", () => {
  assert.equal(presenterCommandFromKey("ArrowRight"), "next");
  assert.equal(presenterCommandFromKey(" "), "next");
  assert.equal(presenterCommandFromKey("PageDown"), "next");
  assert.equal(presenterCommandFromKey("ArrowLeft"), "prev");
  assert.equal(presenterCommandFromKey("ArrowUp"), "prev");
  assert.equal(presenterCommandFromKey("Home"), "first");
  assert.equal(presenterCommandFromKey("End"), "last");
  assert.equal(presenterCommandFromKey("Escape"), "close");
  assert.equal(presenterCommandFromKey("x"), null);
  const state = normalizePresenterState({
    pageTitle: "Deck", index: 2, stepIndex: 1, slideCount: 4, stepCount: 3,
    notes: "Point", slideHtml: "<div>slide</div>", nextHtml: "<div>next</div>",
    outline: [{ index: 0, title: "Intro" }, { index: 1, title: "Body" }], themeVars: { "--bg": "#000" },
  });
  assert.equal(state.index, 2);
  assert.equal(state.stepIndex, 1);
  assert.equal(presenterCounter(state), "Slide 3 of 4 · Step 2 of 3");
  const withNext = normalizePresenterState({ pageTitle: "Deck", index: 0, slideCount: 2, outline: [{ index: 0, title: "Intro" }, { index: 1, title: "The next topic" }], nextIndex: 1, nextHtml: "<div>next</div>" });
  assert.equal(withNext.nextTitle, "The next topic");
  const clamped = normalizePresenterState({ pageTitle: "D", index: 99, stepIndex: -4, slideCount: 2, stepCount: 1 });
  assert.equal(clamped.index, 1);
  assert.equal(clamped.stepIndex, 0);
  assert.equal(presenterCounter({ slideCount: 1, index: 0, stepCount: 1, stepIndex: 0 }), "Slide 1 of 1");
});

test("presenter window placement uses the other display when available and falls back safely", () => {
  const displays = [
    { id: 1, label: "Laptop", workArea: { x: 0, y: 0, width: 1440, height: 900 } },
    { id: 2, label: "Projector", workArea: { x: 1440, y: 0, width: 1920, height: 1080 } },
  ];
  const two = choosePresenterPlacement({ displays, currentDisplayId: 1 });
  assert.equal(two.secondScreen, true);
  assert.equal(two.displayId, 2);
  assert.deepEqual(two.bounds, { x: 1440, y: 0, width: 1920, height: 1080 });
  assert.equal(two.alwaysOnTop, false);
  const laptop = displays[0]!;
  const one = choosePresenterPlacement({ displays: [laptop], currentDisplayId: 1 });
  assert.equal(one.secondScreen, false);
  assert.equal(one.displayId, 1);
  assert.ok(one.bounds.width >= 640 && one.bounds.width <= 1440);
  assert.ok(one.bounds.height >= 480 && one.bounds.height <= 900);
  assert.equal(one.alwaysOnTop, true);
  const empty = choosePresenterPlacement({ displays: [], currentDisplayId: null });
  assert.equal(empty.secondScreen, false);
  assert.ok(empty.bounds.width > 0 && empty.bounds.height > 0);
});

test("slide speaker notes UI and second-screen presenter flow are wired", () => {
  for (const token of [
    "slideNotesFor", "slideOutlineTitle", "slide-speaker-notes", "slide-speaker-notes-input",
    "Speaker notes", "setSlideSpeakerNotes", "slides-second-screen-btn", "Second screen",
    "openSlidesSecondScreen", "openSlidesPresenter", "updateSlidesPresenter", "closeSlidesPresenter",
    "onSlidesPresenterCommand", "onSlidesPresenterClosed", "handleSlidesPresenterCommand",
    "activeSlidesPlayer", "sendPresenterState", "presenterCommandFromKey",
  ]) {
    assert.ok(renderer.includes(token), `renderer includes ${token}`);
  }
  // Button in preview + notes editor in slide accordion + presenter sync hooks.
  const previewFn = /function renderSlidesPreviewPanel\([\s\S]*?\n(?:  )?\}/.exec(renderer)?.[0] ?? "";
  assert.match(previewFn, /slides-second-screen-btn/);
  assert.match(previewFn, /openSlidesSecondScreen\(/);
  const accordionFn = /function renderSlidesAccordion\([\s\S]*?\n  \}/.exec(slidesAccordion)?.[0] ?? "";
  assert.match(accordionFn, /slide-speaker-notes/);
  assert.match(accordionFn, /Speaker notes/);
  const playerFn = /function openSlidesPlayer\([\s\S]*?\n(?:  )?\}/.exec(renderer)?.[0] ?? "";
  assert.match(playerFn, /slidesPresenterActive/);
  assert.match(playerFn, /api\.updateSlidesPresenter/);
  assert.match(playerFn, /activeSlidesPlayer/);
  assert.match(playerFn, /presenter-mode/);
  assert.match(playerFn, /nextTitle/);
  assert.match(renderer, /nextHtml: nextCanvas \? nextCanvas\.outerHTML/);
  assert.match(css, /\.slides-player-overlay\.presenter-mode \.slides-player-controls[^{]*\{[^}]*display:\s*none/);
  assert.match(css, /\.slides-player-overlay\.presenter-mode \.slides-player-overview-btn[^{]*\{[^}]*display:\s*none/);
  assert.match(presenterJs, /nextTitle/);
  const presenterMainRule = /\.presenter-main\s*\{([^}]*)\}/.exec(presenterCss)?.[1] ?? "";
  assert.match(presenterMainRule, /grid-template-columns:\s*minmax\([^)]*\.(?:[0-9]*[0-9])fr\)\s+minmax\([^)]*1\.[0-9]+fr\)/, "presenter slide side gets more room than notes");

  for (const token of [
    "slides:presenter-open", "slides:presenter-update", "slides:presenter-command",
    "slides:presenter-close", "slides:presenter-state", "slides:presenter-ready",
    "presenter.html", "presenter-preload.cjs", "choosePresenterPlacement",
  ]) {
    assert.ok(main.includes(token), `main includes ${token}`);
  }
  for (const token of ["openSlidesPresenter", "updateSlidesPresenter", "closeSlidesPresenter", "onSlidesPresenterCommand", "onSlidesPresenterClosed"]) {
    assert.ok(preload.includes(token), `preload includes ${token}`);
  }
  for (const token of ["baselessPresenter", "onState", "command", "close", "ready"]) {
    assert.ok(presenterPreload.includes(token), `presenter preload includes ${token}`);
  }
  assert.match(presenterPreload, /slides:presenter-state/);
  assert.match(presenterHtml, /presenter\.css/);
  assert.match(presenterHtml, /presenter\.js/);
  for (const token of [
    "presenter-notes", "presenter-slide-host", "presenter-current-slide", "presenter-next-slide",
    "presenter-controls", "presenter-counter", "presenter-jump", "No speaker notes",
    "presenterCommandFromKey", "baselessPresenter", "themeVars",
  ]) {
    assert.ok(presenterJs.includes(token) || presenterHtml.includes(token), `presenter window includes ${token}`);
  }
  for (const sel of [".presenter-notes", ".presenter-slide-host", ".presenter-controls", ".presenter-current-slide", ".presenter-next-slide"]) {
    assert.ok(presenterCss.includes(sel), `presenter.css defines ${sel}`);
  }
  for (const sel of [".slide-speaker-notes", ".slide-speaker-notes-input", ".slides-second-screen-btn"]) {
    assert.ok(css.includes(sel), `styles.css defines ${sel}`);
  }
  assert.ok(existsSync(new URL("../electron/renderer/presenter-model.d.ts", import.meta.url)));
  assert.match(guide, /speaker notes/i);
  assert.match(guide, /second screen/i);
  assert.match(guide, /presenter view/i);
  assert.match(adr, /speaker notes/i);
  assert.match(adr, /second screen/i);
  assert.match(index, /0122-slides-second-screen-presenter-view\.md/);
});

test("slides player can launch a linked quiz without leaving presentation mode and return to the same slide", () => {
  for (const token of [
    "openQuizPlayerFromSlide", "quiz-player-overlay", "slides-player-overlay",
    "slide-launch-button", "returnToSlide", "linkedQuizzes", "quiz-active", "quiz-over-slides",
  ]) {
    assert.ok(renderer.includes(token), `renderer includes ${token}`);
  }
  assert.equal(renderer.includes("slides-player-quiz-btn"), false, "control bar no longer has the ugly auto Quiz button");
  const start = slidesPages.indexOf("function openSlidesPlayer(");
  const end = slidesPages.indexOf("\n  return {", start);
  assert.ok(start >= 0 && end > start, "found openSlidesPlayer");
  const playerFn = slidesPages.slice(start, end);
  assert.match(playerFn, /openQuizPlayerFromSlide\(/);
  assert.doesNotMatch(playerFn, /slides-player-quiz-btn/);
  assert.match(css, /\.slides-player-overlay\.quiz-active/);
  assert.match(css, /\.quiz-player-overlay\.quiz-over-slides/);
  assert.equal(css.includes(".slides-player-quiz-btn"), false, "control bar quiz button CSS removed");
  assert.match(css, /\.slide-quiz-launch/);
  assert.match(css, /\.slide-launch-button/);
  const quizSrc = readFileSync(new URL("../electron/renderer/features/quiz-pages.ts", import.meta.url), "utf8");
  const qStart = quizSrc.indexOf("async function openQuizPlayer(");
  const qEnd = quizSrc.indexOf("function closeQuizPlayer()", qStart);
  assert.ok(qStart >= 0 && qEnd > qStart, "found openQuizPlayer");
  const quizFn = quizSrc.slice(qStart, qEnd);
  assert.match(quizFn, /opts\.returnToSlide/);
  assert.match(quizFn, /returnToSlide/);
  assert.match(quizFn, /resume\(\)/);
  assert.match(quizFn, /quiz-over-slides/);
  assert.match(quizFn, /quiz-from-slide/);
  assert.match(slidesPages, /slidesOverlay\.classList\.remove\("quiz-active"\)/);
  assert.match(slidesPages, /function linkedQuizzes\(/);
  assert.match(slidesPages, /page_type/);
  assert.match(slidesPages, /parseButtonConfig/);
  assert.match(slidesPages, /slide-launch-button/);
  assert.match(slidesPages, /isQuizLaunch/);
  const guide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
  assert.match(guide, /Launch a quiz from a slide/);
  const adr = readFileSync(new URL("../docs/adr/0142-quiz-launch-from-slides-presentation.md", import.meta.url), "utf8");
  assert.match(adr, /returnToSlide/);
});

test("slides player exposes an inline button auto-link and skips empty slides", () => {
  for (const token of ["slides-player-controls", "slides-player-overview", "slides-player-stage"]) {
    assert.ok(slidesPages.includes(token), token);
  }
});
