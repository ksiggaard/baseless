import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, existsSync } from "node:fs";
import {
  resolveSlideshowTheme, normalizeThemeSettings, themeCssVars, generalScheme,
} from "../electron/renderer/themes.js";
import {
  SLIDE_TRANSITIONS, normalizeSlideTransition, resolveSlideTransition,
} from "../electron/renderer/slides-model.js";
import {
  PRESENTER_LAYOUTS, normalizePresenterLayout, normalizePresenterState, applyNotesFormat,
} from "../electron/renderer/presenter-model.js";
import { renderSpeakerNotes } from "../electron/renderer/notes-markdown.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const slidesPages = readFileSync(new URL("../electron/renderer/features/slides-pages.ts", import.meta.url), "utf8");
const slidesAccordion = readFileSync(new URL("../electron/renderer/features/slides-accordion.ts", import.meta.url), "utf8");
const renderer = app + slidesAccordion + slidesPages;
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const presenterJs = readFileSync(new URL("../electron/renderer/presenter.js", import.meta.url), "utf8");
const presenterCss = readFileSync(new URL("../electron/renderer/presenter.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");
const adr = existsSync(new URL("../docs/adr/0123-slides-theme-animations-presenter-layout-notes.md", import.meta.url))
  ? readFileSync(new URL("../docs/adr/0123-slides-theme-animations-presenter-layout-notes.md", import.meta.url), "utf8")
  : "";
const index = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");

const B = (type: string, text = "") => ({ type, text });

test("slideshows can lock a color theme per page and fall back to the active theme when missing", () => {
  const active = normalizeThemeSettings({ general: "baseless", code: "same" });
  const activeVars = themeCssVars(active);
  const locked = resolveSlideshowTheme("retro-82", active);
  assert.equal(locked.locked, true);
  assert.equal(locked.fallback, false);
  assert.equal(locked.id, "retro-82");
  assert.equal(locked.scheme.id, "retro-82");
  assert.equal(locked.vars["--bg"], generalScheme("retro-82").bg);
  assert.notEqual(locked.vars["--bg"], activeVars["--bg"]);

  const follow = resolveSlideshowTheme("", active);
  assert.equal(follow.locked, false);
  assert.equal(follow.fallback, false);
  assert.equal(follow.vars["--bg"], activeVars["--bg"]);

  const missing = resolveSlideshowTheme("no-such-theme", active);
  assert.equal(missing.locked, false);
  assert.equal(missing.fallback, true);
  assert.equal(missing.id, "baseless");
  assert.equal(missing.vars["--bg"], activeVars["--bg"]);
});

test("slide transitions include refined and ambitious options", () => {
  for (const name of ["slide", "push", "fade", "zoom", "cover", "flip", "blur", "rise", "wipe", "none"]) {
    assert.ok(SLIDE_TRANSITIONS.includes(name as any), `transition ${name} exists`);
    assert.equal(normalizeSlideTransition(name), name);
  }
  assert.equal(SLIDE_TRANSITIONS.includes("none" as any), true);
  assert.equal(resolveSlideTransition([B("h1", "T"), { type: "code", text: JSON.stringify({ transition: "wipe" }), lang: "slide" } as any], "slide"), "wipe");
  assert.equal(normalizeSlideTransition("spin"), null);
});

test("presenter layouts and note formatting helpers work purely", () => {
  assert.deepEqual(PRESENTER_LAYOUTS.map((l: any) => l.id), ["slides", "balanced", "notes", "stack"]);
  for (const l of PRESENTER_LAYOUTS) assert.ok(l.label && l.hint);
  assert.equal(normalizePresenterLayout("balanced"), "balanced");
  assert.equal(normalizePresenterLayout("bogus"), "slides");
  assert.equal(normalizePresenterLayout(null), "slides");

  const base = normalizePresenterState({ pageTitle: "Deck", notes: "Hello", notesEditable: true, slideCount: 2 });
  assert.equal(base.notesEditable, true);
  assert.equal(normalizePresenterState({}).notesEditable, false);

  const bold = applyNotesFormat("hello", 0, 5, "bold");
  assert.equal(bold.text, "**hello**");
  assert.equal(bold.selectionStart, 2);
  assert.equal(bold.selectionEnd, 7);
  const italic = applyNotesFormat("hi", 0, 2, "italic");
  assert.equal(italic.text, "*hi*");
  const bullet = applyNotesFormat("One\nTwo", 0, 7, "bullet");
  assert.equal(bullet.text, "- One\n- Two");
  assert.equal(bullet.selectionStart, 0);
  assert.equal(bullet.selectionEnd, 11);
  const unbillet = applyNotesFormat("- One\n- Two", 0, 11, "bullet");
  assert.equal(unbillet.text, "One\nTwo");
  const numbered = applyNotesFormat("One\nTwo", 0, 7, "numbered");
  assert.equal(numbered.text, "1. One\n2. Two");
  const heading = applyNotesFormat("Agenda", 0, 6, "heading");
  assert.equal(heading.text, "## Agenda");

  const html = renderSpeakerNotes("**Bold** and *italic*\n\n- one\n- two\n\n<script>x</script>");
  assert.match(html, /<strong>Bold<\/strong>/);
  assert.match(html, /<em>italic<\/em>/);
  assert.match(html, /<ul><li>one<\/li><li>two<\/li><\/ul>/);
  assert.doesNotMatch(html, /<script>/);
  assert.equal(renderSpeakerNotes("   "), "");
});

test("app wires locked slide theme, richer transitions and presenter note editing", () => {
  for (const token of [
    "slide_theme", "resolveSlideshowTheme", "slideThemeOptsForPage", "Slideshow color theme",
    "Follow active theme", "data-slide-theme-lock", "themeVars", "slide-speaker-notes-tool",
    "applyNotesFormat(", "slide-speaker-notes-tools",
    "playSlideEntrance", "slide-content-enter", "transition === \"push\"", "transition === \"cover\"",
    "transition === \"flip\"", "transition === \"blur\"", "transition === \"rise\"", "transition === \"wipe\"",
  ]) {
    assert.ok(renderer.includes(token), `renderer includes ${token}`);
  }
  const playerFn = /function openSlidesPlayer\([\s\S]*?\n(?:  )?\}/.exec(renderer)?.[0] ?? "";
  assert.ok(playerFn, "found openSlidesPlayer");
  assert.match(playerFn, /slideshowTheme/);
  assert.match(playerFn, /themeVars:\s*slideshowTheme\.vars/);
  assert.match(playerFn, /notesEditable/);
  assert.match(renderer, /type === "notes"/);
  assert.match(renderer, /setSlideSpeakerNotes\(/);
  assert.match(css, /\.slides-settings-hint\s*\{/);
  assert.match(css, /\.slide-content-enter\s*\{/);
});

test("presenter window supports layouts, editable rich speaker notes and editing toolbar", () => {
  for (const token of [
    "PRESENTER_LAYOUTS", "normalizePresenterLayout", "renderSpeakerNotes", "applyNotesFormat",
    "notesEditable", "presenter-layout-btn", "presenter-layout-picker", "presenter-layout-${",
    "presenter-notes-edit", "presenter-notes-editor", "presenter-notes-toolbar", "presenter-notes-rich",
    "Editing speaker notes", "Read-only", "Edit notes", "send(\"notes\"",
  ]) {
    assert.ok(presenterJs.includes(token), `presenter.js includes ${token}`);
  }
  const pickerRule = /\.presenter-layout-picker\s*\{[^}]*\}/.exec(presenterCss)?.[0] ?? "";
  assert.ok(pickerRule, "presenter.css defines layout picker");
  for (const sel of [
    ".presenter-layout-balanced .presenter-main", ".presenter-layout-notes .presenter-main",
    ".presenter-layout-stack .presenter-main", ".presenter-notes-rich", ".presenter-notes-editor",
    ".presenter-notes-toolbar", ".presenter-notes-edit", ".presenter-layout-btn.active",
  ]) {
    assert.ok(presenterCss.includes(sel), `presenter.css defines ${sel}`);
  }
  assert.match(css, /\.slide-speaker-notes-hint/);
});

test("guide and ADR document locked themes, transitions, presenter layouts and rich editable notes", () => {
  assert.match(guide, /lock(ed)? (a )?(color )?theme|slideshow theme/i);
  assert.match(guide, /fallback|falls back|active theme/i);
  assert.match(guide, /flip|wipe|blur|rise/i);
  assert.match(guide, /Slides focus|Balanced|Notes focus|Stacked/i);
  assert.match(guide, /unlock|edit(ing)? notes/i);
  assert.match(guide, /Markdown/i);
  assert.match(guide, /bullets?/i);
  assert.match(adr, /slide_theme|locked color theme/i);
  assert.match(adr, /renderSpeakerNotes|markdown/i);
  assert.match(adr, /PRESENTER_LAYOUTS|presenter layout/i);
  assert.match(index, /0123-slides-theme-animations-presenter-layout-notes\.md/);
});
