import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  CALENDAR_DATE_TYPES,
  isCalendarDateType,
  calendarDateFields,
  normalizeCalendarConfig,
  effectiveCalendarDates,
  parseCalendarDateValue,
  calendarCardProperties,
  calendarShowPropertyNames,
  calendarMonthLabel,
  calendarWeekdayLabels,
  monthGrid,
  shiftCalendarMonth,
  normalizeCalendarMonthInput,
  calendarDateValueForDay,
  calendarEventMonthKeys,
  adjacentEventMonth,
  buildCalendarEvents,
  eventsForDay,
} from "../electron/renderer/calendar-model.js";
import { normalizeViewLayout } from "../electron/renderer/filter-model.js";
import { normalizeInlineConfig, buildInlineTableData, updateInlineViewOptions, upsertInlineView } from "../electron/renderer/inline-database.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/03-databases.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0060-calendar-view.md", import.meta.url), "utf8");
const adrCards = readFileSync(new URL("../docs/adr/0061-calendar-card-properties.md", import.meta.url), "utf8");
const adrAdd = readFileSync(new URL("../docs/adr/0062-calendar-add-page-on-date.md", import.meta.url), "utf8");
const adrIndex = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");

const defs = [
  { key: "title", label: "Name", config: { prop_type: "text" } },
  { key: "start", label: "Start", config: { prop_type: "date", date: { format: "date" } } },
  { key: "due", label: "Due", config: { prop_type: "date", date: { format: "range" } } },
  { key: "at", label: "At", config: { prop_type: "date", date: { format: "datetime" } } },
  { key: "edited", label: "Edited", config: { prop_type: "last_edited_time" } },
  { key: "notes", label: "Notes", config: { prop_type: "text" } },
];

test("calendar date lookup keeps a null date cell instead of falling back to row metadata", () => {
  const dateDefs = [{ key: "id", label: "ID", config: { prop_type: "date", date: { format: "date" } } }];
  const rows = [{ id: "2026-12-29", page: "DOC-1", ID: null }];
  assert.deepEqual(buildCalendarEvents(rows, dateDefs, ["id"]), []);
});

test("calendar date fields and selected-field configuration normalize predictably", () => {
  assert.deepEqual(CALENDAR_DATE_TYPES, ["date", "created_time", "last_edited_time"]);
  assert.equal(isCalendarDateType("date"), true);
  assert.equal(isCalendarDateType("datetime"), false);
  assert.equal(isCalendarDateType("text"), false);
  assert.deepEqual(calendarDateFields(defs).map((d: any) => d.key), ["start", "due", "at", "edited"]);
  assert.equal(normalizeCalendarConfig(null), null);
  assert.deepEqual(normalizeCalendarConfig({}), { dates: null, properties: [], show_property_names: true });
  assert.deepEqual(
    normalizeCalendarConfig({ dates: ["start", "start", " due ", 3, ""], properties: ["notes", "notes", 3, "start"], show_property_names: false }),
    { dates: ["start", "due"], properties: ["notes", "start"], show_property_names: false },
  );
  assert.deepEqual(effectiveCalendarDates(null, defs), ["start", "due", "at", "edited"]);
  assert.deepEqual(effectiveCalendarDates({}, defs), ["start", "due", "at", "edited"]);
  assert.deepEqual(effectiveCalendarDates({ dates: ["due", "notes", "missing"] }, defs), ["due"]);
  assert.deepEqual(effectiveCalendarDates({ dates: [] }, defs), []);
  assert.deepEqual(calendarCardProperties(null, defs), []);
  assert.deepEqual(calendarCardProperties({ properties: ["notes", "missing", "start", "notes", "title"] }, defs).map((d: any) => d.key), ["notes", "start"]);
  assert.equal(calendarShowPropertyNames(null), true);
  assert.equal(calendarShowPropertyNames({}), true);
  assert.equal(calendarShowPropertyNames({ show_property_names: false }), false);
  assert.equal(calendarShowPropertyNames({ show_property_names: "yes" }), true);
});

test("calendar parses every date format and ranges, including open and reversed ranges", () => {
  assert.deepEqual(parseCalendarDateValue("2026-12-19"), { start: "2026-12-19", end: "2026-12-19", time: "", isRange: false });
  assert.deepEqual(parseCalendarDateValue("2026-12-19T14:30"), { start: "2026-12-19", end: "2026-12-19", time: "14:30", isRange: false });
  assert.deepEqual(parseCalendarDateValue("2026-12-19T14:30:45"), { start: "2026-12-19", end: "2026-12-19", time: "14:30", isRange: false });
  assert.deepEqual(parseCalendarDateValue("2026-12-19/2026-12-23"), { start: "2026-12-19", end: "2026-12-23", time: "", isRange: true });
  assert.deepEqual(parseCalendarDateValue("2026-12-19/"), { start: "2026-12-19", end: "2026-12-19", time: "", isRange: true });
  assert.deepEqual(parseCalendarDateValue("2026-12-23/2026-12-19"), { start: "2026-12-19", end: "2026-12-23", time: "", isRange: true });
  assert.equal(parseCalendarDateValue("not-a-date"), null);
  assert.equal(parseCalendarDateValue("2026-02-30"), null);
  assert.equal(parseCalendarDateValue("2026-12-19/2026-99-01"), null);
  assert.equal(parseCalendarDateValue(""), null);
  assert.equal(parseCalendarDateValue(null), null);
});

test("calendar month grid honors week start, leading/trailing days and navigation", () => {
  assert.equal(calendarMonthLabel(2026, 12), "December 2026");
  assert.deepEqual(calendarWeekdayLabels(1), ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
  assert.deepEqual(calendarWeekdayLabels(0), ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]);
  const dec = monthGrid(2026, 12, 1);
  assert.equal(dec.length, 5);
  assert.ok(dec.every((w: any) => w.length === 7));
  assert.equal(dec[0]![0]!.iso, "2026-11-30");
  assert.equal(dec[0]![0]!.inMonth, false);
  assert.equal(dec[0]![1]!.iso, "2026-12-01");
  assert.equal(dec[0]![1]!.inMonth, true);
  assert.equal(dec[4]![6]!.iso, "2027-01-03");
  assert.equal(monthGrid(2026, 12, 0)[0]![0]!.iso, "2026-11-29");
  const feb = monthGrid(2027, 2, 1);
  assert.equal(feb.length, 5, "short Monday-start months still show five weeks");
  assert.equal(feb[0]![0]!.iso, "2027-02-01");
  assert.deepEqual(shiftCalendarMonth(2026, 12, 1), { year: 2027, month: 1 });
  assert.deepEqual(shiftCalendarMonth(2026, 1, -1), { year: 2025, month: 12 });
  assert.deepEqual(normalizeCalendarMonthInput("2027", "3"), { year: 2027, month: 3 });
  assert.deepEqual(normalizeCalendarMonthInput(" 2026 ", 12), { year: 2026, month: 12 });
  assert.equal(normalizeCalendarMonthInput("", "3"), null);
  assert.equal(normalizeCalendarMonthInput("0", "3"), null);
  assert.equal(normalizeCalendarMonthInput("10000", "3"), null);
  assert.equal(normalizeCalendarMonthInput("2026.5", "3"), null);
  assert.equal(normalizeCalendarMonthInput("2026", "13"), null);
  assert.equal(normalizeCalendarMonthInput("2026", "0"), null);
});

test("calendar add-page date values follow each date property format", () => {
  assert.equal(calendarDateValueForDay("2026-12-19", "date"), "2026-12-19");
  assert.equal(calendarDateValueForDay("2026-12-19", "datetime"), "2026-12-19T00:00");
  assert.equal(calendarDateValueForDay("2026-12-19", "range"), "2026-12-19/2026-12-19");
  assert.equal(calendarDateValueForDay("2026-12-19", "bogus"), "2026-12-19");
  assert.equal(calendarDateValueForDay("not-a-day", "date"), null);
});

test("calendar jump arrows find the previous/next month that has events", () => {
  const events = [
    { start: "2026-10-05", end: "2026-10-05" },
    { start: "2026-12-20", end: "2027-01-05" },
    { start: "2027-02-14", end: "2027-02-14" },
  ];
  const keys = [...calendarEventMonthKeys(events)].sort((a, b) => a - b);
  assert.deepEqual(keys, [2026 * 12 + 9, 2026 * 12 + 11, 2027 * 12, 2027 * 12 + 1]);
  assert.deepEqual(adjacentEventMonth(events, 2026, 12, -1), { year: 2026, month: 10 });
  assert.deepEqual(adjacentEventMonth(events, 2026, 12, 1), { year: 2027, month: 1 });
  assert.deepEqual(adjacentEventMonth(events, 2027, 1, 1), { year: 2027, month: 2 });
  assert.deepEqual(adjacentEventMonth(events, 2027, 1, -1), { year: 2026, month: 12 });
  assert.deepEqual(adjacentEventMonth(events, 2026, 11, -1), { year: 2026, month: 10 });
  assert.deepEqual(adjacentEventMonth(events, 2026, 11, 1), { year: 2026, month: 12 });
  assert.deepEqual(adjacentEventMonth(events, 2026, 1, 1), { year: 2026, month: 10 });
  assert.equal(adjacentEventMonth(events, 2026, 1, -1), null);
  assert.deepEqual(adjacentEventMonth(events, 2027, 3, -1), { year: 2027, month: 2 });
  assert.equal(adjacentEventMonth(events, 2027, 3, 1), null);
  assert.equal(adjacentEventMonth([], 2026, 12, 1), null);
  assert.equal(adjacentEventMonth([], 2026, 12, -1), null);
});

test("rows map to calendar events across date, datetime and range fields", () => {
  const rows = [
    { id: "r1", page: "DOC-1", Name: "Launch", Start: "2026-12-19", Due: "2026-12-20/2026-12-22", At: "2026-12-19T14:30" },
    { id: "r2", page: "DOC-2", Name: "Review", Start: "2026-12-19T09:05", Due: "bad" },
    { id: "r3", page: "DOC-3", Name: "No dates" },
  ];
  const events = buildCalendarEvents(rows, defs, ["start", "due", "at"]);
  assert.equal(events.length, 4);
  const launchStart = events.find((e: any) => e.rowId === "r1" && e.fieldKey === "start")!;
  assert.deepEqual(
    { title: launchStart.title, start: launchStart.start, end: launchStart.end, time: launchStart.time, isRange: launchStart.isRange, fieldIndex: launchStart.fieldIndex, page: launchStart.page },
    { title: "Launch", start: "2026-12-19", end: "2026-12-19", time: "", isRange: false, fieldIndex: 0, page: "DOC-1" },
  );
  const range = events.find((e: any) => e.rowId === "r1" && e.fieldKey === "due")!;
  assert.equal(range.start, "2026-12-20");
  assert.equal(range.end, "2026-12-22");
  assert.equal(range.isRange, true);
  assert.equal(range.fieldLabel, "Due");
  assert.equal(range.fieldIndex, 1);
  const timed = events.find((e: any) => e.rowId === "r1" && e.fieldKey === "at")!;
  assert.equal(timed.time, "14:30");
  assert.equal(events.some((e: any) => e.rowId === "r2" && e.fieldKey === "due"), false);

  const day19 = eventsForDay(events, "2026-12-19");
  assert.deepEqual(day19.map((e: any) => [e.rowId, e.fieldKey]), [["r1", "start"], ["r2", "start"], ["r1", "at"]]);
  const day21 = eventsForDay(events, "2026-12-21");
  assert.deepEqual(day21.map((e: any) => [e.rowId, e.fieldKey]), [["r1", "due"]]);
  assert.deepEqual(eventsForDay(events, "2026-12-22").map((e: any) => e.rowId), ["r1"]);
  assert.deepEqual(eventsForDay(events, "2026-12-23"), []);
  // Field ordering follows the selected definitions and ignores non-date columns.
  assert.deepEqual(buildCalendarEvents(rows, defs, ["due"]).map((e: any) => e.fieldKey), ["due"]);
  assert.deepEqual(buildCalendarEvents(rows, defs, ["notes"]), []);
});

test("calendar card configuration preserves properties and display option in inline databases", () => {
  const cfg = normalizeInlineConfig({
    table_id: "TBL-1",
    layout: "calendar",
    calendar: { dates: ["start"], properties: ["notes"], show_property_names: false },
  });
  assert.deepEqual(cfg.calendar, { dates: ["start"], properties: ["notes"], show_property_names: false });
});

test("calendar layout is a first-class view layout in models and inline databases", () => {
  assert.equal(normalizeViewLayout("calendar"), "calendar");
  const cfg = normalizeInlineConfig({
    table_id: "TBL-1",
    layout: "calendar",
    calendar: { dates: ["start"] },
    views: [{ id: "IV-1", name: "Cal", layout: "calendar", calendar: { dates: ["start", "due"] } }],
    active_view_id: "IV-1",
  });
  assert.equal(cfg.layout, "calendar");
  assert.deepEqual(cfg.calendar, { dates: ["start"] });
  assert.equal(cfg.views[0].layout, "calendar");
  assert.deepEqual(cfg.views[0].calendar, { dates: ["start", "due"] });
  const data = buildInlineTableData({ rows: [], column_defs: defs }, cfg);
  assert.equal(data.layout, "calendar");
  assert.deepEqual(data.calendar, { dates: ["start", "due"] });
  const u = updateInlineViewOptions(cfg, { calendar: { dates: ["at"] } });
  assert.deepEqual(u.calendar, { dates: ["at"] });
  const up = upsertInlineView({ ...cfg, views: [] }, { name: "New", layout: "calendar", calendar: { dates: ["due"] } });
  assert.equal(up.view.layout, "calendar");
  assert.deepEqual(up.view.calendar, { dates: ["due"] });
});

test("renderer, CSS, guide and ADR wire the calendar view and its date-field settings", () => {
  for (const token of [
    "db-calendar", "openCalendarOptionsPopover", "calendarDateFields", "effectiveCalendarDates",
    "buildCalendarEvents", "eventsForDay", "monthGrid", "calendarMonthLabel", "calendarWeekdayLabels",
    "shiftCalendarMonth", "todayIso", "Calendar options", "data-calendar-day", "data-calendar-field",
    "openCalendarCardOptionsDialog", "calendarCardProperties", "calendarShowPropertyNames",
    "openCalendarGotoDialog", "normalizeCalendarMonthInput", "db-calendar-goto-btn", "calendar-goto-overlay",
    "Go to date", "Go to month and year",
    "openCalendarAddPropertyDialog", "addCalendarPage", "calendarDateValueForDay",
    "db-calendar-day-add", "calendar-add-overlay", "Add page on",
    "Which date property should be set",
    "adjacentEventMonth", "db-calendar-jump-btn",
    "first_page", "last_page", "Previous month with events", "Next month with events",
    "calendarCardConfig", "show_property_names", "db-calendar-event-prop", "db-calendar-event-field",
    "Visible properties (above the line: shown · below: hidden)",
  ]) {
    assert.ok(app.includes(token), `app includes ${token}`);
  }
  assert.match(app, /layout === "calendar"/);
  assert.match(app, /optBtn\("Calendar"/);
  assert.match(app, /calendar:\s*\{\s*dates/);
  for (const sel of [".db-calendar", ".db-calendar-day", ".db-calendar-event", ".db-calendar-day.today", ".calendar-options-popover", ".db-calendar-event-prop", ".db-calendar-event-field", ".db-calendar-day-add", ".db-calendar-day.can-add"]) {
    assert.ok(css.includes(sel), `styles.css defines ${sel}`);
  }
  assert.match(guide, /Calendar/i);
  assert.match(guide, /Calendar options/i);
  assert.match(guide, /date field/i);
  assert.match(guide, /range/i);
  assert.match(guide, /month/i);
  assert.match(guide, /Card options/i);
  assert.match(guide, /Card options.*date cards|date cards.*Card options/is);
  assert.match(guide, /Show property names/i);
  assert.match(guide, /Go to/i);
  assert.match(guide, /year and month/i);
  assert.match(guide, /Add page/i);
  assert.match(guide, /multiple date|Which date property|asks which date/i);
  assert.match(guide, /non-empty|month with events|month that has events/i);
  assert.match(guide, /\|<|previous.*events/i);
  assert.match(adr, /calendar/i);
  assert.match(adr, /date field/i);
  assert.match(adr, /range/i);
  assert.match(adr, /non-empty|month with events|event_month/i);
  assert.match(adrCards, /calendar/i);
  assert.match(adrCards, /properties/i);
  assert.match(adrCards, /show_property_names/);
  assert.match(adrCards, /key/i);
  assert.match(adrAdd, /add page/i);
  assert.match(adrAdd, /date fields/i);
  assert.match(adrAdd, /multiple/i);
  assert.match(adrIndex, /0060-calendar-view\.md/);
  assert.match(adrIndex, /0061-calendar-card-properties\.md/);
  assert.match(adrIndex, /0062-calendar-add-page-on-date\.md/);
});
