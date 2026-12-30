import assert from "node:assert/strict";
import { test } from "node:test";
import {
  PROPERTY_TYPES, TYPE_BY_ID, isPropertyType, inferType, normalizeTypes, normalizeMeta,
  propertyEntries, visibleEntries, isEmptyValue, TYPE_DEFAULTS, coerceValue,
  parsePropertyValue, propertyDraft, optionsFor, statusColor, longShapeOf, longShapeFromConfig, nextOptionColor,
} from "../electron/renderer/properties-model.js";

test("PROPERTY_TYPES lists database-style types with ids/labels/icons and disabled stubs", () => {
  const ids = PROPERTY_TYPES.map((t: any) => t.id);
  for (const id of ["text", "number", "select", "multi_select", "date", "files", "checkbox", "url", "email", "phone", "long_text", "created_time", "created_by", "last_edited_time", "last_edited_by"]) {
    assert.ok(ids.includes(id), `missing type ${id}`);
  }
  assert.ok((TYPE_BY_ID.select?.label.length ?? 0) > 0 && (TYPE_BY_ID.select?.icon.length ?? 0) > 0);
  assert.equal(isPropertyType("select"), true);
  // Formula is a real, selectable property type now (ADR-0019).
  assert.equal(isPropertyType("formula"), true);
  assert.equal(PROPERTY_TYPES.find((t: any) => t.id === "formula")?.disabled, undefined);
  assert.equal(PROPERTY_TYPES.find((t: any) => t.id === "text")?.label, "Text");
  // The status property primitive was removed (it is just a select).
  assert.equal(ids.includes("status"), false);
  assert.equal(isPropertyType("status"), false);
});

test("inferType guesses from the stored value", () => {
  assert.equal(inferType(true), "checkbox");
  assert.equal(inferType(450), "number");
  assert.equal(inferType(["a", "b"]), "multi_select");
  assert.equal(inferType("https://example.com/x"), "url");
  assert.equal(inferType("a@b.co"), "email");
  assert.equal(inferType("2026-12-19"), "date");
  assert.equal(inferType("hello"), "text");
  assert.equal(inferType(null), "text");
  assert.equal(inferType("12abc"), "text");
});

test("normalizeTypes / normalizeMeta keep only valid entries", () => {
  assert.deepEqual(normalizeTypes({ status: "select", bogus: "nope", price: "number", x: 5 }), { status: "select", price: "number" });
  assert.deepEqual(normalizeTypes(null), {});
  assert.deepEqual(normalizeMeta({ a: { show: "hidden" }, b: { show: "nope", long: "bullets" }, c: null }), { a: { show: "hidden" }, b: { long: "bullets" } });
  assert.deepEqual(normalizeMeta("x"), {});
});

test("propertyEntries resolves types (explicit or inferred), filters system properties, respects meta", () => {
  const props = { title: "X", cover: "assets/a.png", status: "draft", price: 450, tags: ["a"], notes: "hello", created_at: "2026-01-01", types: { status: "select", notes: "long_text" }, prop_meta: { notes: { show: "hidden" } } };
  const types = normalizeTypes(props.types);
  const meta = normalizeMeta(props.prop_meta);
  const entries = propertyEntries(props, types, meta, ["title", "cover", "created_at", "types", "prop_meta"]);
  assert.deepEqual(entries.map((e: any) => [e.name, e.type, e.icon]), [
    ["status", "select", TYPE_BY_ID.select?.icon],
    ["price", "number", TYPE_BY_ID.number?.icon],
    ["tags", "multi_select", TYPE_BY_ID.multi_select?.icon],
    ["notes", "long_text", TYPE_BY_ID.long_text?.icon],
  ]);
  assert.equal(entries[3]?.show, "hidden");
  assert.equal(entries[0]?.show, "always");
  // visibleEntries hides hidden + hide-when-empty
  const props2 = { a: "", b: "x", c: "y" };
  const entries2 = propertyEntries(props2, { a: "text", b: "text", c: "text" }, normalizeMeta({ a: { show: "empty" }, b: { show: "empty" }, c: { show: "hidden" } }), []);
  assert.deepEqual(visibleEntries(entries2).map((e: any) => e.name), ["b"], "hide-when-empty hides a, hidden hides c");
});

test("isEmptyValue / TYPE_DEFAULTS cover each type", () => {
  assert.equal(isEmptyValue("text", ""), true);
  assert.equal(isEmptyValue("text", null), true);
  assert.equal(isEmptyValue("number", 0), false);
  assert.equal(isEmptyValue("checkbox", false), false);
  assert.equal(isEmptyValue("multi_select", []), true);
  assert.equal(isEmptyValue("multi_select", ["a"]), false);
  assert.equal(TYPE_DEFAULTS.number, null);
  assert.equal(TYPE_DEFAULTS.checkbox, false);
  assert.deepEqual(TYPE_DEFAULTS.multi_select, []);
  assert.equal(TYPE_DEFAULTS.text, "");
});

test("coerceValue converts between types where it makes sense", () => {
  assert.equal(coerceValue("text", "number", "42"), 42);
  assert.equal(coerceValue("text", "number", "abc"), null);
  assert.equal(coerceValue("number", "text", 450), "450");
  assert.deepEqual(coerceValue("select", "multi_select", "a"), ["a"]);
  assert.equal(coerceValue("multi_select", "select", ["a", "b"]), "a");
  assert.equal(coerceValue("text", "checkbox", "true"), true);
  assert.equal(coerceValue("checkbox", "text", true), "true");
  assert.deepEqual(coerceValue("text", "multi_select", "a, b"), ["a", "b"]);
});

test("parsePropertyValue validates input per type", () => {
  assert.deepEqual(parsePropertyValue("number", "12.5"), { ok: true, value: 12.5, error: null });
  assert.equal(parsePropertyValue("number", "abc").ok, false);
  assert.deepEqual(parsePropertyValue("number", ""), { ok: true, value: null, error: null });
  assert.deepEqual(parsePropertyValue("url", "https://x.y/z"), { ok: true, value: "https://x.y/z", error: null });
  assert.equal(parsePropertyValue("url", "not a url").ok, false);
  assert.deepEqual(parsePropertyValue("url", ""), { ok: true, value: "", error: null });
  assert.deepEqual(parsePropertyValue("email", "a@b.co"), { ok: true, value: "a@b.co", error: null });
  assert.equal(parsePropertyValue("email", "nope").ok, false);
  assert.deepEqual(parsePropertyValue("date", "2026-12-19"), { ok: true, value: "2026-12-19", error: null });
  assert.equal(parsePropertyValue("date", "19-12-2026").ok, false);
  assert.deepEqual(parsePropertyValue("checkbox", "true"), { ok: true, value: true, error: null });
  assert.deepEqual(parsePropertyValue("checkbox", "false"), { ok: true, value: false, error: null });
  assert.deepEqual(parsePropertyValue("select", "draft"), { ok: true, value: "draft", error: null });
  assert.deepEqual(parsePropertyValue("multi_select", "a, b , a"), { ok: true, value: ["a", "b"], error: null });
  assert.deepEqual(parsePropertyValue("text", "hi"), { ok: true, value: "hi", error: null });
});

test("propertyDraft / optionsFor / statusColor / longShapeOf", () => {
  assert.equal(propertyDraft("number", 450), "450");
  assert.equal(propertyDraft("checkbox", true), "true");
  assert.equal(propertyDraft("multi_select", ["a", "b"]), "a, b");
  assert.equal(propertyDraft("text", null), "");
  const props = { s1: "draft", s2: "done", t1: "note", n1: 5 };
  const types = { s1: "select", s2: "select", t1: "text", n1: "number" };
  assert.deepEqual(optionsFor(props, types, "s1", "select"), ["done"], "other select options, excluding itself");
  assert.deepEqual(optionsFor({ s1: "draft", s2: "done", s3: "draft" }, types, "s4", "select"), ["draft", "done"]);
  // multi-select includes its own selected values so they can be checked/unchecked
  assert.deepEqual(optionsFor({ tags: ["b", "a"], other: ["c"] }, { tags: "multi_select", other: "multi_select" }, "tags", "multi_select", true), ["b", "a", "c"]);
  assert.deepEqual(optionsFor({ tags: ["b", "a"] }, { tags: "multi_select" }, "tags", "multi_select"), [], "without includeOwn the own values are not suggested");
  const c = statusColor("done");
  assert.ok(c >= 0 && c < 8);
  assert.equal(statusColor("done"), c, "deterministic");
  assert.equal(longShapeOf({ n: { long: "bullets" } }, "n"), "bullets");
  assert.equal(longShapeOf({}, "n"), "paragraph");
  assert.equal(longShapeOf({ n: { long: "oneline" } }, "n"), "oneline");
});

import { rowPropertyEntries } from "../electron/renderer/properties-model.js";
test("nextOptionColor picks an unused palette color, then the least-used one", () => {
  assert.equal(nextOptionColor([]), "gray");
  assert.equal(nextOptionColor([{ name: "a", color: "gray" }]), "brown");
  assert.equal(nextOptionColor([{ name: "a", color: "red" }, { name: "b", color: "red" }]), "gray");
  assert.equal(nextOptionColor([
    { color: "gray" }, { color: "gray" }, { color: "brown" }, { color: "orange" }, { color: "yellow" },
    { color: "green" }, { color: "blue" }, { color: "blue" }, { color: "purple" }, { color: "pink" }, { color: "red" },
  ]), "brown", "all used -> first with least usage");
  assert.equal(nextOptionColor(null), "gray");
});

test("longShapeFromConfig reads the column long-text display shape with paragraph default", () => {
  assert.equal(longShapeFromConfig({ prop_type: "long_text", long_shape: "bullets" }), "bullets");
  assert.equal(longShapeFromConfig({ prop_type: "long_text", long_shape: "oneline" }), "oneline");
  assert.equal(longShapeFromConfig({ prop_type: "long_text", long_shape: "paragraph" }), "paragraph");
  assert.equal(longShapeFromConfig({ prop_type: "long_text", long_shape: "bogus" }), "paragraph");
  assert.equal(longShapeFromConfig({ prop_type: "long_text" }), "paragraph");
  assert.equal(longShapeFromConfig(null), "paragraph");
});

test("rowPropertyEntries maps database columns + cell values to property entries", () => {
  const entries = rowPropertyEntries([
    { name: "title", label: "Name", type: "text", value: "Write spec", field_type: "scalar" },
    { name: "status", label: "Status", type: "multi_select", value: ["open"], field_type: "set" },
    { name: "points", label: "Points", type: "number", value: 3, field_type: "scalar" },
    { type: "text" },
  ]);
  // The title belongs to the page title at the top, never repeated as a property.
  assert.deepEqual(entries.map((e: any) => [e.name, e.label, e.type, e.icon]), [
    ["status", "Status", "multi_select", TYPE_BY_ID.multi_select?.icon],
    ["points", "Points", "number", TYPE_BY_ID.number?.icon],
  ]);
  const legacy = rowPropertyEntries([{ name: "name", label: "Idea", type: "text", value: "Legacy title" }]);
  assert.deepEqual(legacy, [], "legacy name-keyed title column is also hidden from row properties");
  const withMeta = rowPropertyEntries([{ id: "COL-1", name: "site", label: "Site", type: "url", value: "", field_type: "scalar", config: { prop_type: "url", show: "hidden" }, show: "hidden" }]);
  assert.equal(withMeta[0]?.columnId, "COL-1");
  assert.equal(withMeta[0]?.show, "hidden");
  assert.equal(withMeta[0]?.config?.prop_type, "url");
  const longEntry = rowPropertyEntries([{ id: "COL-2", name: "description", label: "Description", type: "long_text", value: "one\ntwo", field_type: "scalar", config: { prop_type: "long_text", long_shape: "bullets" } }]);
  assert.equal(longEntry[0]?.longShape, "bullets");
  assert.deepEqual(entries[0]?.value, ["open"]);
  assert.equal((entries[0] as any)?.fieldType, "set");
  assert.deepEqual(rowPropertyEntries(null), []);
});

import { columnSpecFor, propTypeForColumn, columnKeyFor } from "../electron/renderer/properties-model.js";
test("columnSpecFor maps typed property types to column field_type + config", () => {
  assert.deepEqual(columnSpecFor("text"), { field_type: "scalar", config: { prop_type: "text" } });
  assert.deepEqual(columnSpecFor("url"), { field_type: "scalar", config: { prop_type: "url" } });
  assert.deepEqual(columnSpecFor("number"), { field_type: "scalar", config: { prop_type: "number" } });
  assert.deepEqual(columnSpecFor("select"), { field_type: "scalar", config: { prop_type: "select", options: [] } });
  assert.deepEqual(columnSpecFor("multi_select"), { field_type: "set", config: { prop_type: "multi_select", options: [] } });
  assert.deepEqual(columnSpecFor("files"), { field_type: "set", config: { prop_type: "files" } });
  assert.deepEqual(columnSpecFor("relation"), { field_type: "edge_ref", config: { prop_type: "relation" } });
  assert.deepEqual(columnSpecFor("formula"), { field_type: "formula", config: { prop_type: "formula", formula: { expr: "" } } });
});

test("propTypeForColumn resolves the property type from config or falls back to field_type", () => {
  assert.equal(propTypeForColumn({ field_type: "scalar", config: { prop_type: "url" } }), "url");
  // Legacy status columns read as selects.
  assert.equal(propTypeForColumn({ field_type: "scalar", config: { prop_type: "status", options: [{ name: "Open" }] } }), "select");
  assert.equal(propTypeForColumn({ field_type: "set", config: { prop_type: "multi_select" } }), "multi_select");
  assert.equal(propTypeForColumn({ field_type: "set" }), "multi_select");
  assert.equal(propTypeForColumn({ field_type: "edge_ref" }), "relation");
  assert.equal(propTypeForColumn({ field_type: "scalar" }), "text");
  assert.equal(propTypeForColumn({ field_type: "scalar", config: { prop_type: "bogus" } }), "text");
  assert.equal(propTypeForColumn(null), "text");
});

test("columnKeyFor derives a unique key from the property name", () => {
  assert.equal(columnKeyFor("Due date"), "due_date");
  assert.equal(columnKeyFor("  Site URL! "), "site_url");
  assert.equal(columnKeyFor("!!!"), "prop");
  assert.equal(columnKeyFor("Name", ["name"]), "name_2");
  assert.equal(columnKeyFor("Name", ["name", "name_2"]), "name_3");
  assert.equal(columnKeyFor("Name", ["title"]), "name");
  // Hidden row fields are reserved: a "Page" property must not become key "page".
  assert.equal(columnKeyFor("Page", []), "page_2");
  assert.equal(columnKeyFor("Position", []), "position_2");
  assert.equal(columnKeyFor("Table id", []), "table_id_2");
  assert.equal(columnKeyFor("Page", ["page_2"]), "page_3");
});

import { OPTION_COLORS, optionColorMap, optionNames } from "../electron/renderer/properties-model.js";
test("optionColorMap / optionNames read column config.options", () => {
  const opts = [{ name: "urgent", color: "red" }, { name: "work", color: "purple" }, { name: "x", color: "bogus" }, { name: "" }, null];
  assert.deepEqual(optionColorMap(opts), { urgent: "red", work: "purple", x: null });
  assert.deepEqual(optionNames(opts), ["urgent", "work", "x"]);
  assert.deepEqual(optionColorMap(null), {});
  assert.ok(OPTION_COLORS.includes("red") && OPTION_COLORS.includes("gray"));
});

import { unlistedOptionValues } from "../electron/renderer/properties-model.js";
test("unlistedOptionValues finds row values missing from the option list", () => {
  const opts = [{ name: "Done", color: "green" }];
  const rows = [{ Status: "Done" }, { Status: "To do" }, { Status: "" }, { Tags: ["a", "b"] }, { Tags: ["a"] }];
  assert.deepEqual(unlistedOptionValues(rows, "Status", opts), ["To do"]);
  assert.deepEqual(unlistedOptionValues(rows, "Tags", []), ["a", "b"]);
  assert.deepEqual(unlistedOptionValues(rows, "Status", opts.concat([{ name: "To do", color: "gray" }])), []);
});

import { columnIcon } from "../electron/renderer/properties-model.js";
test("columnIcon uses config.icon when set, else the type's default icon", () => {
  assert.equal(columnIcon({ field_type: "scalar", config: { prop_type: "number" } }), "numbers");
  assert.equal(columnIcon({ field_type: "scalar", config: { prop_type: "number", icon: "paid" } }), "paid");
  assert.equal(columnIcon({ field_type: "set", config: { prop_type: "multi_select" } }), "format_list_bulleted");
  assert.equal(columnIcon({ field_type: "scalar" }), "segment");
  assert.equal(columnIcon(null), "segment");
  const entries = rowPropertyEntries([{ id: "C1", name: "p", label: "P", type: "number", value: 1, config: { prop_type: "number", icon: "paid" } }, { id: "C2", name: "q", type: "text", value: "" }]);
  assert.equal(entries[0]?.icon, "paid", "row page honours the column icon");
  assert.equal(entries[1]?.icon, "segment");
});

import { clampColumnWidth, columnWidth, COLUMN_WIDTH_MIN, COLUMN_WIDTH_MAX } from "../electron/renderer/properties-model.js";
test("column width helpers clamp and read config.width", () => {
  assert.equal(clampColumnWidth(220), 220);
  assert.equal(clampColumnWidth(10), COLUMN_WIDTH_MIN);
  assert.equal(clampColumnWidth(99999), COLUMN_WIDTH_MAX);
  assert.equal(clampColumnWidth("abc"), null);
  assert.equal(clampColumnWidth(120.6), 121);
  assert.equal(columnWidth({ config: { width: 300 } }), 300);
  assert.equal(columnWidth({ config: {} }), null);
  assert.equal(columnWidth(null), null);
});

import { columnOverflow, COLUMN_OVERFLOWS } from "../electron/renderer/properties-model.js";
test("columnOverflow reads config.overflow with ellipsis default", () => {
  assert.deepEqual(COLUMN_OVERFLOWS, ["ellipsis", "wrap", "resize"]);
  assert.equal(columnOverflow({ config: { overflow: "wrap" } }), "wrap");
  assert.equal(columnOverflow({ config: { overflow: "resize" } }), "resize");
  assert.equal(columnOverflow({ config: { overflow: "bogus" } }), "ellipsis");
  assert.equal(columnOverflow({ config: {} }), "ellipsis");
  assert.equal(columnOverflow(null), "ellipsis");
});

import { normalizeDateConfig, dateConfigForColumn, formatDateDisplay, DATE_DYNAMICS, DATE_FORMATS, dateValueForInput } from "../electron/renderer/properties-model.js";
test("normalizeDateConfig / dateConfigForColumn validate date options", () => {
  assert.deepEqual(DATE_FORMATS.map((f: any) => f.id), ["date", "datetime", "range"]);
  assert.deepEqual(DATE_DYNAMICS.map((d: any) => d.id), ["today", "tomorrow", "yesterday", "in_1_week", "in_1_month", "in_1_year"]);
  assert.deepEqual(normalizeDateConfig(null), { format: "date", default: "none", value: "", dynamic: "", display: "friendly", pattern: "" });
  assert.deepEqual(normalizeDateConfig({ format: "datetime", default: "dynamic", dynamic: "today" }), { format: "datetime", default: "dynamic", value: "", dynamic: "today", display: "friendly", pattern: "" });
  assert.deepEqual(normalizeDateConfig({ format: "range", default: "static", value: "2026-01-01/2026-01-05" }), { format: "range", default: "static", value: "2026-01-01/2026-01-05", dynamic: "", display: "friendly", pattern: "" });
  assert.deepEqual(normalizeDateConfig({ format: "bogus", default: "bogus", dynamic: "bogus" }), { format: "date", default: "none", value: "", dynamic: "", display: "friendly", pattern: "" });
  assert.equal(dateConfigForColumn({ config: { date: { format: "range" } } })?.format, "range");
  assert.equal(dateConfigForColumn({ config: {} })?.format, "date");
});

test("formatDateDisplay formats date, datetime and range values", () => {
  assert.equal(formatDateDisplay("2026-12-19", "date"), "Dec 19, 2026");
  assert.equal(formatDateDisplay("2026-12-19T14:30", "datetime"), "Dec 19, 2026, 14:30");
  assert.equal(formatDateDisplay("2026-12-19/2026-12-23", "range"), "Dec 19, 2026 → Dec 23, 2026");
  assert.equal(formatDateDisplay("2026-12-19/", "range"), "Dec 19, 2026 → …");
  assert.equal(formatDateDisplay("", "date"), "");
  assert.equal(formatDateDisplay(null, "date"), "");
});

test("dateValueForInput converts stored values for HTML date/datetime inputs", () => {
  assert.equal(dateValueForInput("2026-12-19", "date"), "2026-12-19");
  assert.equal(dateValueForInput("2026-12-19T14:30", "datetime"), "2026-12-19T14:30");
  assert.equal(dateValueForInput("2026-12-19", "datetime"), "2026-12-19T00:00");
  assert.equal(dateValueForInput(null, "date"), "");
  assert.equal(dateValueForInput("2026-12-19/2026-12-23", "range"), "2026-12-19/2026-12-23");
  assert.equal(dateValueForInput("garbage", "date"), "");
});

import { formatDateValue, DATE_DISPLAYS } from "../electron/renderer/properties-model.js";
test("date display styles: human readable, ISO and custom patterns", () => {
  assert.deepEqual(DATE_DISPLAYS.map((d: any) => d.id), ["friendly", "iso", "pattern"]);
  const cfg = (format: string, display = "friendly", pattern = "") => ({ format, display, pattern });
  // human readable (default)
  assert.equal(formatDateValue("2026-12-19", cfg("date")), "Dec 19, 2026");
  assert.equal(formatDateValue("2026-12-19T14:30", cfg("datetime")), "Dec 19, 2026, 14:30");
  assert.equal(formatDateValue("2026-12-19/2026-12-23", cfg("range")), "Dec 19, 2026 → Dec 23, 2026");
  // ISO-ish notation
  assert.equal(formatDateValue("2026-12-19", cfg("date", "iso")), "2026-12-19");
  assert.equal(formatDateValue("2026-12-19T14:30", cfg("datetime", "iso")), "2026-12-19 14:30:00");
  assert.equal(formatDateValue("2026-12-19/2026-12-23", cfg("range", "iso")), "2026-12-19 → 2026-12-23");
  // custom pattern
  assert.equal(formatDateValue("2026-03-05T09:07:08", cfg("datetime", "pattern", "YYYY-MM-DD HH:mm:ss")), "2026-03-05 09:07:08");
  assert.equal(formatDateValue("2026-03-05", cfg("date", "pattern", "DD/MM/YYYY")), "05/03/2026");
  assert.equal(formatDateValue("2026-03-05", cfg("date", "pattern", "YYYY MMM D")), "2026 Mar 5");
  assert.equal(formatDateValue("2026-03-05/2026-03-08", cfg("range", "pattern", "DD.MM.YYYY")), "05.03.2026 → 08.03.2026");
  assert.equal(formatDateValue("2026-12-19T09:05", cfg("date", "iso")), "2026-12-19", "date format drops the time");
  assert.equal(formatDateValue("", cfg("date")), "");
  // normalizeDateConfig keeps display/pattern (defaults friendly)
  assert.deepEqual(normalizeDateConfig({ format: "datetime", display: "iso" }), { format: "datetime", default: "none", value: "", dynamic: "", display: "iso", pattern: "" });
  assert.deepEqual(normalizeDateConfig({ format: "date", display: "pattern", pattern: "YYYY/MM/DD" }).pattern, "YYYY/MM/DD");
  assert.equal(normalizeDateConfig({ display: "bogus" }).display, "friendly");
});

import { dateInputFollowsPattern, dateInputPattern, parseDateWithPattern } from "../electron/renderer/properties-model.js";
test("pattern dates: input follows the custom display pattern order", () => {
  // Only custom pattern displays drive the input order; human readable / ISO keep native input.
  assert.equal(dateInputFollowsPattern({ format: "date", display: "friendly" }), false);
  assert.equal(dateInputFollowsPattern({ format: "date", display: "iso" }), false);
  assert.equal(dateInputFollowsPattern({ format: "date", display: "pattern", pattern: "DD-MM-YYYY" }), true);

  const dmy = { format: "date", display: "pattern", pattern: "DD-MM-YYYY" };
  assert.equal(dateInputPattern(dmy), "DD-MM-YYYY");
  assert.equal(parseDateWithPattern("19-12-2026", dmy), "2026-12-19");
  // separators are flexible: slashes, dots, spaces or none
  assert.equal(parseDateWithPattern("19/12/2026", dmy), "2026-12-19");
  assert.equal(parseDateWithPattern("19.12.2026", dmy), "2026-12-19");
  assert.equal(parseDateWithPattern("19 12 2026", dmy), "2026-12-19");
  assert.equal(parseDateWithPattern("19122026", dmy), "2026-12-19");
  assert.equal(parseDateWithPattern("5-3-2026", dmy), "2026-03-05");
  // invalid inputs
  assert.equal(parseDateWithPattern("", dmy), "");
  assert.equal(parseDateWithPattern("2026-12-19", dmy), "", "month 19 is invalid for DD-MM-YYYY");
  assert.equal(parseDateWithPattern("31-02-2026", dmy), "", "Feb 31 does not exist");
  assert.equal(parseDateWithPattern("29-02-2025", dmy), "", "2025 is not a leap year");
  assert.equal(parseDateWithPattern("29-02-2024", dmy), "2024-02-29");
  assert.equal(parseDateWithPattern("19-12-2026 extra", dmy), "");
  assert.equal(parseDateWithPattern("19-13-2026", dmy), "");

  // ISO-like custom pattern with a two-digit year and month names
  const ymd = { format: "date", display: "pattern", pattern: "YYYY/MM/DD" };
  assert.equal(parseDateWithPattern("2026/12/19", ymd), "2026-12-19");
  const mmm = { format: "date", display: "pattern", pattern: "DD MMM YYYY" };
  assert.equal(parseDateWithPattern("19 Dec 2026", mmm), "2026-12-19");
  assert.equal(parseDateWithPattern("19 December 2026", mmm), "2026-12-19");
  assert.equal(parseDateWithPattern("19 Xyz 2026", mmm), "");
  const yy = { format: "date", display: "pattern", pattern: "DD-MM-YY" };
  assert.equal(parseDateWithPattern("19-12-26", yy), "2026-12-19");
  assert.equal(parseDateWithPattern("19-12-99", yy), "1999-12-19");

  // date format drops the time even if the pattern has time tokens
  const dateWithTime = { format: "date", display: "pattern", pattern: "DD-MM-YYYY HH:mm" };
  assert.equal(dateInputPattern(dateWithTime), "DD-MM-YYYY");
  assert.equal(parseDateWithPattern("19-12-2026", dateWithTime), "2026-12-19");

  // datetime keeps the time in pattern order
  const dt = { format: "datetime", display: "pattern", pattern: "DD-MM-YYYY HH:mm" };
  assert.equal(dateInputPattern(dt), "DD-MM-YYYY HH:mm");
  assert.equal(parseDateWithPattern("19-12-2026 14:30", dt), "2026-12-19T14:30");
  assert.equal(parseDateWithPattern("19-12-2026 14:30:45", { format: "datetime", display: "pattern", pattern: "DD-MM-YYYY HH:mm:ss" }), "2026-12-19T14:30");
  assert.equal(parseDateWithPattern("19-12-2026 25:00", dt), "");
  // round-trip: formatDateValue gives what the user types back
  assert.equal(formatDateValue("2026-12-19", dmy), "19-12-2026");
  assert.equal(formatDateValue(parseDateWithPattern("19-12-2026 09:05", dt), dt), "19-12-2026 09:05");
});

test("pattern dates: edge cases (ISO pattern, invalid calendar dates, no-time pattern on datetime)", () => {
  // ISO-style custom pattern: typing in the same order as display
  const iso = { format: "date", display: "pattern", pattern: "YYYY-MM-DD" };
  assert.equal(parseDateWithPattern("2026-12-19", iso), "2026-12-19");
  assert.equal(parseDateWithPattern("2026-1-5", iso), "2026-01-05");
  assert.equal(parseDateWithPattern("2026-13-01", iso), "");
  assert.equal(parseDateWithPattern("2026-02-30", iso), "");
  // pattern with dots and spaces
  const dots = { format: "date", display: "pattern", pattern: "DD.MM.YYYY" };
  assert.equal(parseDateWithPattern("19.12.2026", dots), "2026-12-19");
  assert.equal(parseDateWithPattern("19 12 2026", dots), "2026-12-19");
  // trailing text is rejected
  assert.equal(parseDateWithPattern("19-12-2026abc", { format: "date", display: "pattern", pattern: "DD-MM-YYYY" }), "");
  // datetime format with a date-only custom pattern → midnight
  const dtDateOnly = { format: "datetime", display: "pattern", pattern: "DD-MM-YYYY" };
  assert.equal(dateInputPattern(dtDateOnly), "DD-MM-YYYY");
  assert.equal(parseDateWithPattern("19-12-2026", dtDateOnly), "2026-12-19T00:00");
  // range input pattern uses the date part
  const rng = { format: "range", display: "pattern", pattern: "DD-MM-YYYY" };
  assert.equal(dateInputPattern(rng), "DD-MM-YYYY");
  // four-digit year only
  const yearOnly = { format: "date", display: "pattern", pattern: "YYYY" };
  assert.equal(dateInputPattern(yearOnly), "YYYY");
  assert.equal(parseDateWithPattern("2026", yearOnly), "", "a year alone is not a full date");
});

import { hiddenRowEntries, hasTitleColumn, rowVisibilitySummary } from "../electron/renderer/properties-model.js";
test("row pages: hidden (visibility) column entries are listed separately from system ones", () => {
  const cols = [
    { name: "title", label: "Name", type: "text", value: "Row", show: "always", columnId: "c0" },
    { name: "status", label: "Status", type: "select", value: "Done", show: "always", columnId: "c1" },
    { name: "due", label: "Due", type: "date", value: "2026-12-19", show: "empty", columnId: "c2" },
    { name: "notes", label: "Notes", type: "text", value: "hi", show: "hidden", columnId: "c3" },
  ];
  // Hidden entries = columns hidden by the property visibility setting
  // (show === "hidden" or "empty" with a value); system properties are not in
  // rowPropertyEntries at all.
  const hidden = hiddenRowEntries(cols);
  assert.deepEqual(hidden.map((c: any) => c.name), ["due", "notes"]);
  assert.deepEqual(rowVisibilitySummary(cols), { total: 4, visible: 2, hidden: 2 });
  assert.equal(hasTitleColumn(cols), true);
  assert.equal(hasTitleColumn(cols.filter((c: any) => c.name !== "title")), false);
  // empty "show: empty" column with no value is hidden by visibility too
  assert.deepEqual(hiddenRowEntries([{ name: "x", show: "empty", value: "" }]).map((c: any) => c.name), ["x"]);
  // always-shown empty column stays visible
  assert.deepEqual(hiddenRowEntries([{ name: "y", show: "always", value: "" }]), []);
});

import { databasePropertyEntries, editableDatabasePropsPatch } from "../electron/renderer/properties-model.js";
test("database page: editable (non-system) properties list + edit patch", () => {
  const db = {
    name: "Første database", icon: "📊", icon_image: null, icon_color: "blue",
    cover: null, cover_pos: null, locked: false, section: null, favorite: true,
    density: "comfy", font: "serif", toc: true, max_width: 1200,
  };
  const entries = databasePropertyEntries(db);
  const keys = entries.map((e: any) => e.name);
  // Non-system, editable database properties: name, icon, cover (not locked,
  // not the internal bookkeeping fields).
  assert.deepEqual(keys, ["name", "icon", "icon_color", "cover"]);
  const byName = Object.fromEntries(entries.map((e: any) => [e.name, e]));
  assert.equal(byName.name.value, "Første database");
  assert.equal(byName.name.kind, "title");
  assert.equal(byName.icon.value, "📊");
  assert.equal(byName.icon_color.value, "blue");
  assert.equal(byName.cover.value, "");
  // System/internal fields never appear
  for (const sys of ["id", "locked", "favorite", "section", "density", "font", "toc", "max_width", "cover_pos", "icon_image"]) assert.equal(byName[sys], undefined, sys);

  // Editing a name → rename_element payload
  assert.deepEqual(editableDatabasePropsPatch({ name: "  Renamed  " }), { op: "rename", value: "Renamed" });
  assert.equal(editableDatabasePropsPatch({ name: "   " }), null, "empty name is rejected");
  // icon_color → set_icon with a validated palette name; clearing → null
  assert.deepEqual(editableDatabasePropsPatch({ icon_color: "red" }), { op: "set_icon", icon_color: "red" });
  assert.deepEqual(editableDatabasePropsPatch({ icon_color: "" }), { op: "set_icon", icon_color: null });
  assert.equal(editableDatabasePropsPatch({ icon_color: "notacolor" }), null);
  // cover null clears it via set_cover
  assert.deepEqual(editableDatabasePropsPatch({ cover: null }), { op: "set_cover", cover: null });
  // locked database: no editable patch
  assert.equal(editableDatabasePropsPatch({ name: "X" }, true), null);
});

import { rowPropertyVisibility } from "../electron/renderer/properties-model.js";
test("row page visibility split: system properties are never hidden or toggled", () => {
  const entries = [
    { name: "title", show: "always", system: false, value: "Row" },
    { name: "secret", show: "hidden", system: false, value: "x" },
    { name: "empty", show: "empty", system: false, value: "" },
    { name: "meta", show: "hidden", system: true, value: "sys" },
  ];
  const { visible, hidden } = rowPropertyVisibility(entries);
  assert.deepEqual(visible.map((e: any) => e.name), ["title"]);
  assert.deepEqual(hidden.map((e: any) => e.name), ["secret", "empty"]);
});
