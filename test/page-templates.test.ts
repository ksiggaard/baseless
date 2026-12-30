import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { tableTemplates, defaultTemplate, newRowArgs, templateSummary, templatePresetPatch } from "../electron/renderer/template-model.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const pageEditor = readFileSync(new URL("../electron/renderer/features/page-editor-view.ts", import.meta.url), "utf8");
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/03-databases.md", import.meta.url), "utf8");
const commands = readFileSync(new URL("../docs/guide/docs/07-commands.md", import.meta.url), "utf8");

test("template model exposes table templates, defaults and add-row args", () => {
  const data = { templates: [
    { id: "DOC-1", name: "Bug", title: "Bug report", default: true, properties: { status: "Open" } },
    { id: "DOC-2", name: "Feature", title: "Feature", default: false, properties: {} },
  ] };
  assert.equal(tableTemplates(data).length, 2);
  assert.equal(defaultTemplate(data)?.id, "DOC-1");
  assert.deepEqual(newRowArgs("TBL-1", { title: "X" }), { tableId: "TBL-1", fields: { title: "X" } });
  assert.deepEqual(newRowArgs("TBL-1", {}, "DOC-2"), { tableId: "TBL-1", fields: {}, templateId: "DOC-2" });
  assert.deepEqual(newRowArgs("TBL-1", {}, ""), { tableId: "TBL-1", fields: {}, templateId: "" });
  assert.match(templateSummary(data.templates[0]!), /Status/);
  assert.deepEqual(templatePresetPatch({ status: "Open", notes: "x" }, { notes: "", status: "Done", due: null }), { status: "Done" });
});

test("database UI has split new-row button, template manager and template page banner", () => {
  assert.match(app, /function renderAddRowSplit\(/);
  assert.match(app, /function openAddRowMenu\(/);
  assert.match(app, /function openTemplatesDialog\(/);
  assert.doesNotMatch(app, /function openTemplateForm\(/);
  assert.match(app, /function createTemplateAndOpen\(/);
  assert.match(app, /newRowArgs\(/);
  assert.match(app, /openTemplatesDialog\(tableId, data\)/);
  assert.match(app, /createTemplateAndOpen\(/);
  assert.match(pageEditor, /Template for /);
  assert.match(pageEditor, /@date\.today/);
  assert.match(app, /template_for/);
  assert.match(app, /"template_for"/);
  assert.match(app, /"create_template"/);
  assert.match(app, /"update_template"/);
  assert.match(app, /"delete_template"/);
  assert.match(css, /\.add-row-split/);
  assert.match(css, /\.templates-dialog/);
  assert.match(css, /\.template-banner/);
  assert.match(guide, /Templates/);
  assert.match(guide, /@prop\./);
  assert.match(commands, /create_template/);
  assert.match(commands, /delete_template/);
});
