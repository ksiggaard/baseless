import assert from "node:assert/strict";
import { test } from "node:test";
import { filterLibraryElements, sortLibraryElements, libraryFilters, formatLibraryDate } from "../electron/renderer/library-model.js";
import { readRendererSource } from "./renderer-source.ts";

const E = (id: string, title: string, extra: any = {}) => ({ kind: "page", id, title, parent_id: null, parent_title: null, parent_kind: null, parentless: true, unreferenced: true, created_at: null, updated_at: null, ...extra });

test("filterLibraryElements: all / parentless / unreferenced / query", () => {
  const els = [E("a", "Alpha"), E("b", "Beta", { parent_id: "a", parentless: false, unreferenced: false }), E("c", "Gamma", { unreferenced: false, parentless: true })];
  assert.deepEqual(filterLibraryElements(els, { filter: "all" }).map((e: any) => e.id), ["a", "b", "c"]);
  assert.deepEqual(filterLibraryElements(els, { filter: "parentless" }).map((e: any) => e.id), ["a", "c"]);
  assert.deepEqual(filterLibraryElements(els, { filter: "unreferenced" }).map((e: any) => e.id), ["a"]);
  assert.deepEqual(filterLibraryElements(els, { filter: "all", query: "BET" }).map((e: any) => e.id), ["b"]);
  assert.deepEqual(filterLibraryElements(els, { filter: "unreferenced", query: "beta" }), []);
  assert.deepEqual(filterLibraryElements(null, { filter: "all" }), []);
});

test("sortLibraryElements sorts by title lowercase then id, missing title last-safe", () => {
  const els = [E("2", "beta"), E("1", "Beta"), E("3", ""), E("4", null as any)];
  assert.deepEqual(sortLibraryElements(els).map((e: any) => e.id), ["3", "4", "1", "2"]);
});

test("libraryFilters returns the three filters; formatLibraryDate", () => {
  assert.deepEqual(libraryFilters().map((f: any) => f.id), ["all", "parentless", "unreferenced"]);
  assert.equal(formatLibraryDate("2026-12-19T12:34:56Z"), "2026-12-19");
  assert.equal(formatLibraryDate(null), "—");
  assert.equal(formatLibraryDate("garbage"), "—");
});

import { libraryTabs } from "../electron/renderer/library-model.js";
import { readFileSync } from "node:fs";

test("libraryTabs adds the AI workspace tab only when AI is enabled", () => {
  assert.deepEqual(libraryTabs(false), []);
  assert.deepEqual(libraryTabs(true).map((t: any) => [t.id, t.label]), [["pages", "Pages"], ["ai", "AI workspace"]]);
});

test("Library renders AI workspace as a conditional tab, not on top of the page list", () => {
  const app = readRendererSource();
  const libraryView = readFileSync(new URL("../electron/renderer/features/library-view.ts", import.meta.url), "utf8");
  const aiPanel = readFileSync(new URL("../electron/renderer/features/ai-panel.ts", import.meta.url), "utf8");
  const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
  assert.match(app, /library: \{ elements: \[\], filter: "all", query: "", tab: "pages" \}/);
  assert.match(app, /from "\.\/features\/library-view\.js"/);
  assert.match(libraryView, /libraryTabs\(/);
  assert.match(libraryView, /class: `library-tab\$\{[^}]*active/);
  assert.match(libraryView, /role: "tablist"[^)]*"Library sections"/);
  assert.match(libraryView, /if \(!state\.ai\.prefs\.enabled && state\.library\.tab === "ai"\) state\.library\.tab = "pages"/);
  assert.match(libraryView, /lib\.tab === "ai"[\s\S]{0,120}renderLibraryAiWorkspace\(ctx\b/);
  assert.match(app + aiPanel, /state\.library\.tab = "ai";[\s\S]{0,160}openLibrary\(\)/);
  assert.match(libraryView, /export function renderLibraryView\(ctx\b/);
  assert.doesNotMatch(libraryView, /renderLibraryAiWorkspace\(\)\s*,\s*\n\s*el\("div", \{ class: "library-toolbar"/, "AI workspace is not unconditionally rendered on top");
  assert.match(css, /\.library-tabs\s*\{/);
});
