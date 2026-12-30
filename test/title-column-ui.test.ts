import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const columnDialogs = readFileSync(new URL("../electron/renderer/features/column-dialogs.ts", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/03-databases.md", import.meta.url), "utf8");

test("title column menu allows rename but hides change type and delete", () => {
  assert.match(columnDialogs, /isTitleColumnDef\(def\) \? null : item\("Change type"/);
  assert.match(columnDialogs, /isTitleColumnDef\(def\) \? null : item\("Delete property"/);
  assert.match(columnDialogs, /isTitleColumnDef\(def\) \? null : item\("Hide column"/);
});

test("guide explains the title column is the synced page title and cannot be deleted", () => {
  assert.match(guide, /title column is the page's title/i);
  assert.match(guide, /cannot be deleted/i);
  assert.match(guide, /not repeated in\s+the properties list/i);
});
