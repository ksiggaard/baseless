import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { bulkEditableColumns, bulkParseValue } from "../electron/renderer/bulk-edit-model.js";
import { readRendererSource } from "./renderer-source.ts";

const defs = [
  { key: "title", label: "Name", config: { prop_type: "text" } },
  { key: "status", label: "Status", config: { prop_type: "select", options: [{ name: "Active", color: "blue" }] } },
  { key: "notes", label: "Notes", config: { prop_type: "long_text" } },
  { key: "score", label: "Score", config: { prop_type: "number" } },
  { key: "done", label: "Done", config: { prop_type: "checkbox" } },
  { key: "tags", label: "Tags", config: { prop_type: "multi_select", options: [] } },
  { key: "when", label: "When", config: { prop_type: "date", date: { format: "date" } } },
  { key: "at", label: "At", config: { prop_type: "date", date: { format: "datetime" } } },
  { key: "span", label: "Span", config: { prop_type: "date", date: { format: "range" } } },
  { key: "site", label: "Site", config: { prop_type: "url" } },
  { key: "mail", label: "Mail", config: { prop_type: "email" } },
  { key: "phone", label: "Phone", config: { prop_type: "phone" } },
  { key: "calc", label: "Calc", field_type: "formula", config: { formula: { expr: "1" } } },
  { key: "sum", label: "Sum", config: { rollup: { aggregate: "sum" } } },
  { key: "rel", label: "Rel", field_type: "edge_ref", config: { relation: { target_table: "T" } } },
  { key: "files", label: "Files", field_type: "ordered_list" },
  { key: "place", label: "Place", config: { prop_type: "place" } },
  { key: "created", label: "Created", config: { prop_type: "created_time" } },
  { key: "edited", label: "Edited", config: { prop_type: "last_edited_time" } },
];

test("bulkEditableColumns includes editable property types and excludes title/computed/relations", () => {
  const keys = bulkEditableColumns(defs).map((d: any) => d.key);
  for (const k of ["status", "notes", "score", "done", "tags", "when", "at", "span", "site", "mail", "phone"]) {
    assert.ok(keys.includes(k), `includes ${k}`);
  }
  for (const k of ["title", "name", "calc", "sum", "rel", "files", "place", "created", "edited"]) {
    assert.ok(!keys.includes(k), `excludes ${k}`);
  }
  assert.deepEqual(bulkEditableColumns(null), []);
});

test("bulkParseValue converts and validates each supported property type", () => {
  const byKey = Object.fromEntries(defs.map((d: any) => [d.key, d]));
  const parse = (key: string, raw: any) => bulkParseValue(byKey[key], raw);
  assert.deepEqual(parse("notes", "  hello  "), { ok: true, value: "hello" });
  assert.deepEqual(parse("notes", "   "), { ok: true, value: null });
  assert.deepEqual(parse("score", " 42.5 "), { ok: true, value: 42.5 });
  assert.deepEqual(parse("score", ""), { ok: true, value: null });
  assert.equal(parse("score", "abc").ok, false);
  assert.deepEqual(parse("done", true), { ok: true, value: true });
  assert.deepEqual(parse("done", "false"), { ok: true, value: false });
  assert.deepEqual(parse("status", " Active "), { ok: true, value: "Active" });
  assert.deepEqual(parse("status", ""), { ok: true, value: null });
  assert.deepEqual(parse("tags", "a, b, a"), { ok: true, value: ["a", "b"] });
  assert.deepEqual(parse("tags", ["x", "y", "x"]), { ok: true, value: ["x", "y"] });
  assert.deepEqual(parse("tags", "  "), { ok: true, value: null });
  assert.deepEqual(parse("site", "https://example.com"), { ok: true, value: "https://example.com" });
  assert.equal(parse("site", "ftp://bad").ok, false);
  assert.deepEqual(parse("mail", "a@example.com"), { ok: true, value: "a@example.com" });
  assert.equal(parse("mail", "nope").ok, false);
  assert.deepEqual(parse("phone", " 555-1234 "), { ok: true, value: "555-1234" });

  assert.deepEqual(parse("when", "2026-12-26"), { ok: true, value: "2026-12-26" });
  assert.deepEqual(parse("when", ""), { ok: true, value: null });
  assert.equal(parse("when", "2026-12-26T10:00").ok, false, "date-only format rejects a time");
  assert.equal(parse("when", "2026-13-01").ok, false);
  assert.deepEqual(parse("at", "2026-12-26T14:30"), { ok: true, value: "2026-12-26T14:30" });
  assert.equal(parse("at", "2026-12-26").ok, false, "datetime format requires a time");
  assert.deepEqual(parse("span", "2026-12-20/2026-12-26"), { ok: true, value: "2026-12-20/2026-12-26" });
  assert.equal(parse("span", "2026-12-26").ok, false, "range format requires a slash");
  assert.equal(parse("span", "2026-12-26/2026-12-01").ok, true, "reversed ranges are accepted");
  assert.equal(parse("span", "bad/bad").ok, false);
  assert.equal(bulkParseValue({ key: "calc", config: { formula: { expr: "1" } } }, "1").ok, false);
});

test("bulk property editor UI, CSS and guide are wired", () => {
  const app = readRendererSource();
  const databaseRowMenus = readFileSync(new URL("../electron/renderer/features/database-row-menus.ts", import.meta.url), "utf8");
  const renderer = app + databaseRowMenus;
  const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
  const guide = readFileSync(new URL("../docs/guide/docs/03-databases.md", import.meta.url), "utf8");
  for (const token of [
    "bulk-edit-model.js", "bulkEditableColumns", "bulkParseValue",
    "openBulkPropertiesDialog", "openBulkIconPicker", "db-bulk-properties-btn",
    "db-bulk-dialog", "db-bulk-props", "db-bulk-row", "db-bulk-icon-row",
    "Set properties", "Apply to", "Page icon", "Choose icon", "Clear icon",
    "kind: \"page\"", "set_icon", "set_cell",
  ]) {
    assert.ok(renderer.includes(token), `app includes ${token}`);
  }
  assert.match(app, /class: "small-btn db-bulk-properties-btn"/);
  assert.match(renderer, /for \(const row of selectedRows\)|for \(const change of changes\)/);
  for (const sel of [".db-bulk-dialog", ".db-bulk-props", ".db-bulk-row", ".db-bulk-icon-row", ".db-bulk-error", ".db-bulk-property-value"]) {
    assert.ok(css.includes(sel), `styles.css defines ${sel}`);
  }
  assert.match(guide, /Set properties/);
  assert.match(guide, /page icon|icons for all selected pages/i);
  const zIndex = (sel: string) => {
    const block = new RegExp(`${sel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? "";
    return Number(/z-index:\s*(\d+)/.exec(block)?.[1] ?? 0);
  };
  assert.ok(zIndex(".icon-picker") > zIndex(".confirm-overlay"), "bulk icon picker must sit above the edit dialog overlay");
});
