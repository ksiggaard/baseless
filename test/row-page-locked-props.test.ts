import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const pageMenu = readFileSync(new URL("../electron/renderer/features/page-menu.ts", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/03-databases.md", import.meta.url), "utf8");

test("row and template pages never show the locked built-in page-properties panel", () => {
  const panel = /function renderPropsPanel\(sel\) \{[\s\S]*?\n\}/.exec(app)?.[0] ?? "";
  assert.ok(panel, "found renderPropsPanel");
  assert.match(panel, /isRowOrTemplatePageData\(sel\.data\)/, "row/template pages opt out of locked page properties");
  assert.match(app, /function isRowOrTemplatePageData\(data\)/);
  const menu = /function renderPageMenu\(\) \{[\s\S]*?\n  \}/.exec(pageMenu)?.[0] ?? "";
  assert.ok(menu, "found renderPageMenu");
  assert.match(menu, /rowPageNoPropsPanel/);
  assert.match(guide, /Locked page properties/);
});
