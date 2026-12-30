import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const propertyEditors = readFileSync(new URL("../electron/renderer/features/property-editors.ts", import.meta.url), "utf8");
const viewCoverChrome = readFileSync(new URL("../electron/renderer/features/view-cover-chrome.ts", import.meta.url), "utf8");
const pageEditor = readFileSync(new URL("../electron/renderer/features/page-editor-view.ts", import.meta.url), "utf8");
const renderer = app + propertyEditors + viewCoverChrome + pageEditor;
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/03-databases.md", import.meta.url), "utf8");

test("creating a template opens a normal page instead of a popup form", () => {
  assert.doesNotMatch(app, /function openTemplateForm\s*\(/);
  assert.doesNotMatch(app, /openTemplateForm\s*\(/);
  assert.match(renderer, /function createTemplateAndOpen\s*\(/);
  const create = /function createTemplateAndOpen\([\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(create, "found createTemplateAndOpen");
  assert.match(create, /create_template/);
  assert.match(create, /openElement\("page"/);
  // Every New template entry point goes straight to a page.
  assert.match(renderer, /\+\s*New template/);
  assert.doesNotMatch(app, /Templates manager dialog edits metadata/);
});

test("template pages edit metadata, preset properties and blocks like row pages", () => {
  // Template page data carries template metadata + database property rows.
  assert.match(renderer, /data\.template_properties/);
  assert.match(renderer, /rowPropertyEntries\(data\.template_properties\)/);
  assert.match(renderer, /typeof (?:d|data)\.properties\.template_for === "string"/);
  // Preset property edits persist through update_template.
  const save = /async function savePageProperties\(pageId: any, overrides: any\)[\s\S]*?\n  \}/.exec(propertyEditors)?.[0] ?? "";
  assert.ok(save, "found savePageProperties");
  assert.match(save, /templateMode|template_for/);
  assert.match(save, /saveTemplateMeta/);
  assert.match(save, /templatePresetPatch/);
  const meta = /async function saveTemplateMeta\(pageId, patch\)[\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(meta, "found saveTemplateMeta");
  assert.match(meta, /update_template/);
  assert.match(meta, /template_properties/);
  // Inline metadata controls live on the template page (new-row title + default).
  assert.match(renderer, /template-page-meta/);
  assert.match(renderer, /template_title/);
  assert.match(renderer, /template_default/);
  // The block editor is rendered on template pages like any other page.
  const editor = /function renderPageEditor\([^)]*\)[\s\S]*?\n  \}/.exec(pageEditor)?.[0] ?? "";
  assert.match(editor, /templateBanner/);
  assert.match(editor, /renderBlocksForEditor/);
  assert.match(css, /\.template-page-meta/);
  assert.match(guide, /New template/);
  assert.match(guide, /block/i);
});
