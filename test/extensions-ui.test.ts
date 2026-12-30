import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const pageEditor = readFileSync(new URL("../electron/renderer/features/page-editor-view.ts", import.meta.url), "utf8");
const sidebarFeature = readFileSync(new URL("../electron/renderer/features/sidebar-feature.ts", import.meta.url), "utf8");
const renderer = app + pageEditor + sidebarFeature;

test("creating an extension ingests the new table before opening it", () => {
  const body = /function openCreateExtensionDialog\([^)]*\)[\s\S]*?\n  \}/.exec(sidebarFeature)?.[0] ?? "";
  assert.ok(body, "found openCreateExtensionDialog");
  const createAt = body.indexOf('api.request("create_extension"');
  const ingestAt = body.indexOf('api.request("ingest")');
  const openAt = body.indexOf("openElement(");
  assert.ok(createAt >= 0 && ingestAt > createAt && openAt > ingestAt, "create_extension -> ingest -> openElement order");
});

test("extension UI exposes banner, merge preview and discard actions", () => {
  for (const token of [
    "extension-banner",
    "Merge into source…",
    "Discard extension",
    "openMergeExtensionDialog",
    "confirmDiscardExtension",
    "deleteRowWithConfirmation",
    "cell-inherited",
  ]) {
    assert.ok(renderer.includes(token), `renderer includes ${token}`);
  }
});
