import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { TABLE_COLUMN_TYPES } from "../electron/renderer/table-block.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const tableBlock = readFileSync(new URL("../electron/renderer/features/table-block-view.ts", import.meta.url), "utf8");
const renderer = app + tableBlock;
const guide = readFileSync(new URL("../docs/guide/docs/02-pages.md", import.meta.url), "utf8");

test("inline table column types include email and email cells get an email input", () => {
  assert.ok((TABLE_COLUMN_TYPES as readonly string[]).includes("email"), "email is a table column type");
  assert.match(renderer, /email: "Email"/);
  assert.match(renderer, /colType === "email"/);
  assert.match(renderer, /class: "table-cell-control table-cell-email"[\s\S]{0,120}type: "email"/);
});

test("context menu uses Column type and Sort submenus with checks, not toggles", () => {
  const ctx = /function openTableCtxMenu\([\s\S]*?\n(?:  )?\}/.exec(renderer)?.[0] ?? "";
  assert.ok(ctx, "found openTableCtxMenu");
  assert.match(ctx, /Column type: /);
  assert.match(ctx, /Sort: /);
  assert.match(ctx, /openTableSubmenu|tableTypeSubmenu|tableSortSubmenu/);
  const typeSub = /function tableTypeSubmenu\([\s\S]*?\n(?:  )?\}/.exec(renderer)?.[0] ?? "";
  assert.ok(typeSub, "found tableTypeSubmenu");
  assert.match(typeSub, /TABLE_COLUMN_TYPES/);
  assert.match(typeSub, /TBL_COLUMN_TYPE_ICONS/);
  assert.match(typeSub, /table-line-check/);
  assert.doesNotMatch(typeSub, /table-line-switch/);
  const sortSub = /function tableSortSubmenu\([\s\S]*?\n(?:  )?\}/.exec(renderer)?.[0] ?? "";
  assert.ok(sortSub, "found tableSortSubmenu");
  for (const label of ["Custom order", "Ascending", "Descending"]) assert.ok(sortSub.includes(label), label);
  assert.match(sortSub, /table-line-check/);
  assert.match(sortSub, /arrow_upward/);
  assert.match(sortSub, /arrow_downward/);
  assert.doesNotMatch(sortSub, /table-line-switch/);
  assert.match(renderer, /const TBL_COLUMN_TYPE_ICONS(?::[^=]+)? = \{[^}]*text: "segment"[^}]*email: "alternate_email"/);
  const line = /function openTableLineMenu\([\s\S]*?\n(?:  )?\}/.exec(renderer)?.[0] ?? "";
  assert.ok(line, "found openTableLineMenu");
  assert.doesNotMatch(line, /Sort: Custom order|Sort: Ascending|Sort: Descending/, "sort is one submenu entry, not toggle rows");
  assert.match(line, /submenu: "type"/);
  assert.match(line, /submenu: "sort"/);
});

test("header row and header column actions are only offered on the first row/column", () => {
  const line = /function openTableLineMenu\([\s\S]*?\n(?:  )?\}/.exec(renderer)?.[0] ?? "";
  assert.match(line, /index === 0 \? \[\{[\s\S]{0,100}id: "header"/);
  const ctx = /function openTableCtxMenu\([\s\S]*?\n(?:  )?\}/.exec(renderer)?.[0] ?? "";
  assert.match(ctx, /if \(r === 0\)/);
  assert.match(ctx, /if \(c === 0\)/);
  assert.match(guide, /Email/);
  assert.match(guide, /first row|first column/i);
});
