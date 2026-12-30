import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  normalizeDateConfig, normalizeRecurrence, recurrenceSummary, dateConfigForColumn,
  RECURRENCE_UNITS,
} from "../electron/renderer/properties-model.js";
import {
  buildCalendarEvents, eventsForDay, adjacentEventMonth,
} from "../electron/renderer/calendar-model.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const propertyEditors = readFileSync(new URL("../electron/renderer/features/property-editors.ts", import.meta.url), "utf8");
const renderer = app + propertyEditors;
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/03-databases.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0089-recurring-date-calendar.md", import.meta.url), "utf8");
const adrIndex = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");

test("date config keeps an optional normalized recurrence rule", () => {
  assert.deepEqual(RECURRENCE_UNITS.map((u: any) => u.id), ["day", "week", "month", "year"]);
  assert.equal(normalizeDateConfig(null).recurrence, undefined, "no recurrence by default");
  assert.equal(normalizeDateConfig({ format: "date" }).recurrence, undefined);
  assert.equal(normalizeRecurrence(null), null);
  assert.equal(normalizeRecurrence({ unit: "century", every: 2 }), null);
  assert.deepEqual(normalizeRecurrence({ unit: "week", every: 2 }), { every: 2, unit: "week" });
  assert.deepEqual(normalizeRecurrence({ unit: "day", every: 0 }), { every: 1, unit: "day" });
  assert.deepEqual(normalizeRecurrence({ unit: "month", every: "3" }), { every: 3, unit: "month" });
  assert.deepEqual(normalizeRecurrence({ unit: "year", every: 99999 }), { every: 9999, unit: "year" });
  assert.deepEqual(
    normalizeDateConfig({ format: "date", recurrence: { every: 1, unit: "year" } }).recurrence,
    { every: 1, unit: "year" },
  );
  assert.equal(normalizeDateConfig({ recurrence: { every: 1, unit: "bogus" } }).recurrence, undefined);
  assert.equal(
    dateConfigForColumn({ config: { prop_type: "date", date: { format: "date", recurrence: { every: 2, unit: "month" } } } }).recurrence?.unit,
    "month",
  );
  assert.equal(recurrenceSummary({ every: 1, unit: "year" }), "every year");
  assert.equal(recurrenceSummary({ every: 2, unit: "week" }), "every 2 weeks");
  assert.equal(recurrenceSummary({ every: 1, unit: "day" }), "every day");
  assert.equal(recurrenceSummary(null), "");
});

const defs = [
  { key: "title", label: "Name", config: { prop_type: "text" } },
  { key: "birthday", label: "Birthday", config: { prop_type: "date", date: { format: "date", recurrence: { every: 1, unit: "year" } } } },
  { key: "leap", label: "Leap birthday", config: { prop_type: "date", date: { format: "date", recurrence: { every: 1, unit: "year" } } } },
  { key: "days", label: "Every 2 days", config: { prop_type: "date", date: { format: "date", recurrence: { every: 2, unit: "day" } } } },
  { key: "weeks", label: "Every 2 weeks", config: { prop_type: "date", date: { format: "date", recurrence: { every: 2, unit: "week" } } } },
  { key: "monthly", label: "Monthly", config: { prop_type: "date", date: { format: "date", recurrence: { every: 1, unit: "month" } } } },
  { key: "monthly2", label: "Every 2 months", config: { prop_type: "date", date: { format: "date", recurrence: { every: 2, unit: "month" } } } },
  { key: "range", label: "Monthly range", config: { prop_type: "date", date: { format: "range", recurrence: { every: 1, unit: "month" } } } },
  { key: "yearRange", label: "Yearly range", config: { prop_type: "date", date: { format: "range", recurrence: { every: 1, unit: "year" } } } },
  { key: "timed", label: "Timed", config: { prop_type: "date", date: { format: "datetime", recurrence: { every: 1, unit: "year" } } } },
  { key: "plain", label: "Plain", config: { prop_type: "date", date: { format: "date" } } },
];

const rows = [
  {
    id: "r1",
    Name: "Ada",
    Birthday: "1990-05-17",
    "Leap birthday": "2024-02-29",
    "Every 2 days": "2026-12-01",
    "Every 2 weeks": "2026-12-01",
    Monthly: "2026-01-31",
    "Every 2 months": "2026-01-31",
    "Monthly range": "2026-01-29/2026-02-03",
    "Yearly range": "2026-12-30/2027-01-02",
    Timed: "2026-07-04T14:30",
    Plain: "2026-12-01",
  },
];

const keys = ["birthday", "leap", "days", "weeks", "monthly", "monthly2", "range", "yearRange", "timed", "plain"];
const events = buildCalendarEvents(rows, defs, keys);
const dayEvents = (iso: string) => eventsForDay(events, iso);
const has = (iso: string, fieldKey: string) => dayEvents(iso).some((e: any) => e.fieldKey === fieldKey);

test("yearly recurrence repeats birthdays across years but not before the stored date", () => {
  assert.equal(has("1990-05-17", "birthday"), true);
  assert.equal(has("2025-05-17", "birthday"), true);
  assert.equal(has("2026-05-17", "birthday"), true);
  assert.equal(has("2026-05-18", "birthday"), false);
  const before = dayEvents("1989-05-17");
  assert.equal(before.some((e: any) => e.fieldKey === "birthday"), false);
  // Each occurrence carries its own start/end so range continuation styling works.
  const occ = dayEvents("2026-05-17").find((e: any) => e.fieldKey === "birthday")!;
  assert.equal(occ.start, "2026-05-17");
  assert.equal(occ.end, "2026-05-17");
  assert.equal(occ.rowId, "r1");

  // Timed yearly events keep their time.
  const timed = dayEvents("2027-07-04").find((e: any) => e.fieldKey === "timed")!;
  assert.equal(timed.time, "14:30");
  assert.equal(timed.start, "2027-07-04");
});

test("yearly recurrence clamps Feb 29 to Feb 28 in non-leap years", () => {
  assert.equal(has("2025-02-28", "leap"), true);
  assert.equal(has("2025-02-29", "leap"), false);
  assert.equal(has("2028-02-29", "leap"), true);
  assert.equal(has("2028-02-28", "leap"), false);
});

test("day, week and month recurrence use the stored date as anchor", () => {
  assert.equal(has("2026-12-01", "days"), true);
  assert.equal(has("2026-12-02", "days"), false);
  assert.equal(has("2026-12-03", "days"), true);
  assert.equal(has("2026-11-29", "days"), false, "no occurrences before anchor");
  assert.equal(has("2026-12-15", "weeks"), true);
  assert.equal(has("2026-12-08", "weeks"), false);
  assert.equal(has("2026-12-01", "weeks"), true);
  assert.equal(has("2026-02-28", "monthly"), true);
  assert.equal(has("2026-03-31", "monthly"), true);
  assert.equal(has("2026-04-30", "monthly"), true);
  assert.equal(has("2027-02-28", "monthly"), true);
  // every 2 months from Jan 31 -> Mar 31, May 31; Feb is skipped.
  assert.equal(has("2026-02-28", "monthly2"), false);
  assert.equal(has("2026-03-31", "monthly2"), true);
  assert.equal(has("2026-05-31", "monthly2"), true);
  // Plain non-recurring dates are unchanged.
  assert.equal(has("2026-12-01", "plain"), true);
  assert.equal(has("2027-12-01", "plain"), false);
});

test("recurring date ranges preserve their span and cover every day", () => {
  // Monthly range Jan 29 - Feb 3: February 1 is covered by the Jan occurrence,
  // and the next occurrence starts Feb 28.
  assert.equal(has("2026-02-01", "range"), true);
  const feb1 = dayEvents("2026-02-01").find((e: any) => e.fieldKey === "range")!;
  assert.equal(feb1.start, "2026-01-29");
  assert.equal(feb1.end, "2026-02-03");
  assert.equal(has("2026-02-28", "range"), true);
  const feb28 = dayEvents("2026-02-28").find((e: any) => e.fieldKey === "range")!;
  assert.equal(feb28.start, "2026-02-28");
  assert.equal(feb28.end, "2026-03-03");
  assert.equal(has("2026-03-04", "range"), false);
  // Yearly range Dec 30 - Jan 2 repeats across year boundaries.
  assert.equal(has("2027-12-30", "yearRange"), true);
  assert.equal(has("2028-01-02", "yearRange"), true);
  assert.equal(has("2028-01-03", "yearRange"), false);
  const yr = dayEvents("2028-01-01").find((e: any) => e.fieldKey === "yearRange")!;
  assert.equal(yr.start, "2027-12-30");
  assert.equal(yr.end, "2028-01-02");
});

test("calendar month jump arrows account for recurring events", () => {
  const justBirthday = buildCalendarEvents([{ id: "b", Name: "Birthday", Birthday: "1990-05-17" }], defs, ["birthday"]);
  assert.deepEqual(adjacentEventMonth(justBirthday, 2026, 12, 1), { year: 2027, month: 5 });
  assert.deepEqual(adjacentEventMonth(justBirthday, 2026, 12, -1), { year: 2026, month: 5 });
  assert.deepEqual(adjacentEventMonth(justBirthday, 2026, 5, 1), { year: 2027, month: 5 });
  assert.deepEqual(adjacentEventMonth(justBirthday, 2026, 5, -1), { year: 2025, month: 5 });
  assert.equal(adjacentEventMonth(justBirthday, 1989, 5, -1), null, "no birthday before stored anchor");
  const justDaily = buildCalendarEvents([{ id: "d", Name: "Daily", "Every 2 days": "2026-12-01" }], defs, ["days"]);
  assert.deepEqual(adjacentEventMonth(justDaily, 2026, 12, 1), { year: 2027, month: 1 });
  assert.equal(adjacentEventMonth(justDaily, 2026, 12, -1), null);
});

test("renderer options dialog, calendar chips, guide and ADR wire recurring dates", () => {
  for (const token of [
    "RECURRENCE_UNITS", "recurrenceSummary", "date-recurrence-host", "date-recurrence-enabled",
    "date-recurrence-every", "date-recurrence-unit", "Recurring", "Repeats in the calendar view",
    "dateCfg.recurrence", "db-calendar-event-recurring",
  ]) {
    assert.ok(renderer.includes(token), `renderer includes ${token}`);
  }
  assert.match(renderer, /dateCfg\.recurrence\s*=\s*\{\s*every/);
  assert.ok(css.includes(".date-recurrence-host"));
  assert.ok(css.includes(".db-calendar-event-recurring"));
  assert.match(guide, /recurr/i);
  assert.match(guide, /every .*day.*week.*month.*year/i);
  assert.match(guide, /birthday/i);
  assert.match(adr, /recurr/i);
  assert.match(adr, /calendar/i);
  assert.match(adrIndex, /0089-recurring-date-calendar\.md/);
});
