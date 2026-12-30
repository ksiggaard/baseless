import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");
const app = readRendererSource();
const pageMenu = readFileSync(new URL("../electron/renderer/features/page-menu.ts", import.meta.url), "utf8");
const revisionView = readFileSync(new URL("../electron/renderer/features/revision-view.ts", import.meta.url), "utf8");
const pageEditor = readFileSync(new URL("../electron/renderer/features/page-editor-view.ts", import.meta.url), "utf8");
const databaseRowMenus = readFileSync(new URL("../electron/renderer/features/database-row-menus.ts", import.meta.url), "utf8");
const renderer = app + pageMenu + revisionView + pageEditor + databaseRowMenus;
const superMenu = read("../electron/renderer/super-menu.js");
const aiTools = read("../electron/ai-tools.js");
const aiPrompt = read("../electron/ai-prompt.js");
const aiContext = read("../electron/renderer/ai-context.js");
const guide3 = read("../docs/guide/docs/03-databases.md");

test("database item UI copy consistently says page instead of row", () => {
  for (const token of [
    "Insert page above",
    "Insert page below",
    "Deselect page",
    "Select page",
    "Delete page",
    "No pages.",
    "New page title",
    "Default template for new pages",
    "The selected column becomes the page title.",
    "Page title source",
    'Show "All pages" tab',
    "Show page counts",
    "Open pages as",
    "Page limit",
    "Page properties",
    "This page was deleted in this revision.",
    "click for page actions",
  ]) {
    assert.ok(renderer.includes(token), `UI copy should contain ${JSON.stringify(token)}`);
  }
  for (const token of [
    '"Row limit"',
    '"All rows"',
    '"Open rows as"',
    '"Show row counts"',
    '"New row title"',
    '"Default template for new rows"',
    '"Row title source"',
    '"Row properties"',
    '"No rows."',
    "open row page",
    "row actions",
  ]) {
    assert.ok(!renderer.includes(token), `old row UI copy still present: ${token}`);
  }
  const pageMenu = /function openRowMenu\([^)]*\)[\s\S]*?\n  \}/.exec(databaseRowMenus)?.[0] ?? "";
  assert.ok(pageMenu, "found openRowMenu");
  for (const token of ["Insert row above", "Insert row below", "Delete row", "Select row", "Deselect row"]) {
    assert.ok(!pageMenu.includes(token), `database page menu still uses ${token}`);
  }
});

test("bundled guide user pages call database items pages", () => {
  assert.match(guide3, /All pages/);
  assert.match(guide3, /Open pages as/);
  assert.match(guide3, /Page limit/);
  assert.match(guide3, /Show page counts/);
  assert.match(guide3, /New page title/);
  assert.match(guide3, /Default template for new pages/);
  assert.match(guide3, /## Pages and cells/);
  for (const bad of ["All rows", "+ New row", "Open rows as", "Row limit", "New row title", "Default template for new rows", "Rows are pages", "## Rows and cells", "row page", "row pages", "database row", "database rows"]) {
    assert.ok(!guide3.includes(bad), `guide still uses old term ${JSON.stringify(bad)}`);
  }
  for (const file of ["00-welcome.md", "01-getting-started.md", "03-databases.md", "04-relations-rollups.md", "05-search.md", "06-workspace.md", "08-architecture.md", "09-ai.md"]) {
    const text = read(`../docs/guide/docs/${file}`);
    assert.doesNotMatch(text, /\brow pages?\b/i, `${file} still mentions row page`);
    assert.doesNotMatch(text, /\bdatabase rows?\b/i, `${file} still mentions database row`);
  }
});

test("AI prompt, context and tool descriptions use pages for database items", () => {
  assert.match(superMenu, /Add page to/);
  assert.ok(!superMenu.includes("Add row to"));
  assert.match(aiTools, /Add a page to a database/);
  assert.match(aiTools, /Delete a database page/);
  assert.ok(!aiTools.includes("Add row"));
  assert.ok(!aiTools.includes("Delete row"));
  assert.match(aiPrompt, /selected database pages/i);
  assert.match(aiContext, /page\$\{rows === 1/);
});
