import assert from "node:assert/strict";
import { test } from "node:test";
import { agendaDaysForMonth } from "../electron/renderer/calendar-model.js";

test("agendaDaysForMonth groups events by day in date order and expands ranges/recurrences", () => {
  const events: any[] = [
    { rowId: "R1", page: "P1", title: "Later", fieldKey: "due", fieldLabel: "Due", fieldIndex: 0, start: "2026-12-10", end: "2026-12-10", time: "", isRange: false, recurrence: null },
    { rowId: "R2", page: "P2", title: "Range", fieldKey: "due", fieldLabel: "Due", fieldIndex: 0, start: "2026-12-02", end: "2026-12-03", time: "", isRange: true, recurrence: null },
    { rowId: "R3", page: "P3", title: "Weekly", fieldKey: "due", fieldLabel: "Due", fieldIndex: 0, start: "2026-12-04", end: "2026-12-04", time: "", isRange: false, recurrence: { every: 1, unit: "week" } },
  ];
  const days = agendaDaysForMonth(events, 2026, 12);
  assert.deepEqual(days.map((d) => d.iso), ["2026-12-02", "2026-12-03", "2026-12-04", "2026-12-10", "2026-12-11", "2026-12-18", "2026-12-25"]);
  assert.equal(days[0]!.events[0]!.title, "Range");
  assert.equal(days[2]!.events[0]!.title, "Weekly");
  assert.equal(days[4]!.events[0]!.recurring, true);
});
