import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  overallCalendarSources, buildOverallCalendarEvents, filterOverallCalendarEvents,
} from "../electron/renderer/overall-calendar-model.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const appShell = readFileSync(new URL("../electron/renderer/features/app-shell.ts", import.meta.url), "utf8");
const sidebarView = readFileSync(new URL("../electron/renderer/features/sidebar-view.ts", import.meta.url), "utf8");
const calendarView = readFileSync(new URL("../electron/renderer/features/overall-calendar-view.ts", import.meta.url), "utf8");
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/05-search.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0066-overall-calendar.md", import.meta.url), "utf8");
const adrIndex = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");

const defs = [
  { id: "c1", key: "title", label: "Name", field_type: "scalar" },
  { id: "c2", key: "due", label: "Due", field_type: "scalar", config: { prop_type: "date", date: { format: "date" } } },
  { id: "c3", key: "window", label: "Window", field_type: "scalar", config: { prop_type: "date", date: { format: "range" } } },
];

test("overall calendar discovers date-bearing databases and combines date/datetime/range events", () => {
  const sourceTables = overallCalendarSources([
    { id: "T1", name: "Projects", defs, rows: [
      { id: "R1", page: "P1", Name: "Launch", Due: "2026-12-10", Window: "2026-12-08/2026-12-12" },
    ] },
    { id: "T2", name: "No dates", defs: [{ key: "title", label: "Name", field_type: "scalar" }], rows: [{ Name: "x" }] },
    { id: "T3", name: "Tasks", defs: [
      { id: "d1", key: "title", label: "Name", field_type: "scalar" },
      { id: "d2", key: "when", label: "When", field_type: "scalar", config: { prop_type: "date", date: { format: "datetime" } } },
    ], rows: [{ id: "R2", page: "P2", Name: "Call", When: "2026-12-10T09:30" }] },
  ]);
  assert.deepEqual(sourceTables.map((s: any) => s.id), ["T1", "T3"]);
  const events = buildOverallCalendarEvents(sourceTables);
  assert.equal(events.length, 3);
  assert.ok(events.every((e: any) => e.start && e.sourceTableName));
  const projectEvents = events.filter((e: any) => e.sourceTableId === "T1");
  assert.equal(projectEvents.length, 2);
  assert.ok(projectEvents.some((e: any) => e.title === "Launch" && e.isRange && e.end === "2026-12-12"));
  const task = events.find((e: any) => e.sourceTableId === "T3")!;
  assert.equal(task.title, "Call");
  assert.equal(task.time, "09:30");
  assert.equal(task.sourceTableName, "Tasks");
  assert.equal(task.page, "P2");
  const visible = filterOverallCalendarEvents(events, new Set(["T1"]));
  assert.deepEqual(visible.map((e: any) => e.sourceTableId), ["T3"]);
  assert.equal(filterOverallCalendarEvents(events, []).length, 3);
  // Per-database date-property selection: hide only the range field on T1.
  const hiddenFields = new Map([["T1", new Set(["window"])]]);
  const dueOnly = filterOverallCalendarEvents(events, new Set(), hiddenFields);
  assert.equal(dueOnly.length, 2);
  assert.ok(dueOnly.some((e: any) => e.sourceTableId === "T1" && e.fieldKey === "due"));
  assert.ok(!dueOnly.some((e: any) => e.sourceTableId === "T1" && e.fieldKey === "window"));
  assert.equal(filterOverallCalendarEvents(events, new Set(), new Map([["T3", new Set(["when"])]])).length, 2);
});

test("Overall calendar is wired near Library with multi-database loading, month grid and filters", () => {
  assert.match(app, /overallCalendarSources/);
  assert.match(calendarView, /buildOverallCalendarEvents/);
  assert.match(calendarView, /filterOverallCalendarEvents/);
  assert.match(app, /async function openOverallCalendar|openOverallCalendar\(/);
  assert.match(app, /from "\.\/features\/overall-calendar-view\.js"/);
  assert.match(calendarView, /export function renderOverallCalendarView\(ctx\b/);
  assert.match(app, /kind === "calendar"/);
  assert.match(app + appShell, /state\.selection\.kind === "calendar"/);
  assert.match(app, /openElement\("calendar",\s*"calendar"|kind: "calendar", id: "calendar"/);
  assert.match(calendarView, /overall-calendar-sources|overall-calendar-source/);
  assert.match(app, /raw: true/);
  assert.match(calendarView, /calendarMonth\["overall"\]|calendarMonth\['overall'\]|const calKey = "overall"/);
  for (const token of [
    "fieldHidden", "overall-calendar-source-drawer", "overall-calendar-sources-btn",
    "overall-calendar-source-group", "overall-calendar-field-row", "overall-calendar-field-label",
    "Choose events", "Select all", "Clear all", "Date properties",
  ]) {
    assert.ok(calendarView.includes(token), `overall calendar source picker includes ${token}`);
  }
  const viewFn = /export function renderOverallCalendarView\(ctx\b[\s\S]*?\n\}/.exec(calendarView)?.[0] ?? "";
  assert.match(viewFn, /filterOverallCalendarEvents\(allEvents, new Set\(\), fieldHidden\)|filterOverallCalendarEvents\(allEvents,/, "uses hidden date fields when building events");
  assert.match(viewFn, /src\.dateFields/, "renders nested date-property checkboxes per database");
  assert.match(viewFn, /indeterminate/, "database checkbox shows partial date selection");
  const sidebarFn = /function renderSidebarContent\(\)[\s\S]*?\n  \}/.exec(sidebarView)?.[0] ?? "";
  const pinnedFn = /function renderSidebarPinnedTools\(\)[\s\S]*?\n  \}/.exec(sidebarView)?.[0] ?? "";
  assert.ok(sidebarFn, "found sidebar content");
  assert.ok(pinnedFn, "found pinned sidebar tools");
  assert.match(pinnedFn, /openOverallCalendar\(/);
  assert.match(pinnedFn, /calendar_month/);
  assert.match(app, /"Calendar"/);
  assert.match(css, /\.overall-calendar-sources\s*\{/);
  assert.match(css, /\.overall-calendar-source-drawer\s*\{[^}]*position:\s*absolute/);
  assert.match(css, /\.overall-calendar-field-row\s*\{/);
  assert.match(css, /\.overall-calendar-event-source\s*\{/);
  assert.match(guide, /Overall calendar/i);
  assert.match(guide, /all databases/i);
  assert.match(guide, /Choose events/i);
  assert.match(guide, /date propert/i);
  assert.match(adr, /all databases/i);
  assert.match(adr, /date propert/i);
  assert.match(adrIndex, /0066/);
});
