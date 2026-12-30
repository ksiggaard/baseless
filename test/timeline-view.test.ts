import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  TIMELINE_ZOOMS, TIMELINE_DEFAULT_ZOOM,
  defaultTimelineConfig, normalizeTimelineConfig,
  isoToDay, dayToIso, addDays, daysBetween,
  resolveTimelineBindings, buildTimelineItems, buildTimelineLanes,
  timelineRange, timelineAxis, timelineBarGeometry, timelineTodayX,
  formatTimelineSpan,
} from "../electron/renderer/timeline-model.js";
import { normalizeViewLayout } from "../electron/renderer/filter-model.js";
import { normalizeInlineConfig, buildInlineTableData, updateInlineViewOptions, upsertInlineView } from "../electron/renderer/inline-database.js";
import { readRendererSource } from "./renderer-source.ts";

const app = readRendererSource();
const timelineView = readFileSync(new URL("../electron/renderer/features/timeline-view.ts", import.meta.url), "utf8");
const css = readFileSync(new URL("../electron/renderer/styles.css", import.meta.url), "utf8");
const guide = readFileSync(new URL("../docs/guide/docs/03-databases.md", import.meta.url), "utf8");
const adr = readFileSync(new URL("../docs/adr/0069-timeline-view.md", import.meta.url), "utf8");
const adrIndex = readFileSync(new URL("../docs/adr/README.md", import.meta.url), "utf8");

const defs = [
  { key: "title", label: "Name", field_type: "scalar", config: { prop_type: "text" } },
  { key: "status", label: "Status", field_type: "scalar", config: { prop_type: "select", options: [{ name: "Active", color: "blue" }, { name: "Done", color: "green" }] } },
  { key: "start_date", label: "Start date", field_type: "scalar", config: { prop_type: "date", date: { format: "date" } } },
  { key: "end_date", label: "End date", field_type: "scalar", config: { prop_type: "date", date: { format: "date" } } },
  { key: "span", label: "Span", field_type: "scalar", config: { prop_type: "date", date: { format: "range" } } },
  { key: "budget", label: "Budget", field_type: "scalar", config: { prop_type: "number" } },
  { key: "owner", label: "Owner", field_type: "scalar", config: { prop_type: "text" } },
];
const rows = [
  { id: "r1", page: "DOC-1", Name: "Alpha", Status: "Active", "Start date": "2026-01-10", "End date": "2026-02-15", Span: "2026-01-05/2026-01-20", Budget: 100, Owner: "Ada" },
  { id: "r2", page: "DOC-2", Name: "Beta", Status: "Done", "Start date": "2026-03-01", "End date": "2026-03-01", Budget: 250, Owner: "Ada" },
  { id: "r3", page: "DOC-3", Name: "No date", Status: "Active", "Start date": "", "End date": "", Budget: 50, Owner: "Grace" },
  { id: "r4", page: "DOC-4", Name: "Bad date", Status: "Active", "Start date": "not-a-date", "End date": "", Budget: 20, Owner: "Grace" },
  { id: "r5", page: "DOC-5", Name: "Range", Status: "Done", "Start date": "2026-01-20/2026-01-05", "End date": "", Span: "2026-01-20/2026-01-05", Budget: 60, Owner: "Ada" },
];

test("timeline config normalizes defaults, zoom and unknown keys", () => {
  assert.equal(TIMELINE_DEFAULT_ZOOM, "month");
  assert.deepEqual(TIMELINE_ZOOMS.map((z: any) => z.id), ["day", "week", "month", "quarter", "year"]);
  for (const z of TIMELINE_ZOOMS) {
    assert.ok(z.pxPerDay > 0 && z.label && z.tickUnit && z.minLabelPx > 0, JSON.stringify(z));
  }
  assert.deepEqual(defaultTimelineConfig(), {
    v: 1, start: "", end: "", zoom: "month", color_by: "", properties: [], show_property_names: true,
  });
  assert.deepEqual(normalizeTimelineConfig(null), defaultTimelineConfig());
  const n = normalizeTimelineConfig({
    v: 5, start: " start_date ", end: "end_date", zoom: "week", color_by: " status ",
    properties: ["owner", "owner", " budget ", "", 3], show_property_names: false, unknown_key: 7,
  });
  assert.equal(n.v, 1);
  assert.equal(n.start, "start_date");
  assert.equal(n.end, "end_date");
  assert.equal(n.zoom, "week");
  assert.equal(n.color_by, "status");
  assert.deepEqual(n.properties, ["owner", "budget"]);
  assert.equal(n.show_property_names, false);
  assert.equal(n.unknown_key, 7);
  assert.equal(normalizeTimelineConfig({ zoom: "decade" }).zoom, "month");
  assert.equal(normalizeTimelineConfig({ show_property_names: "no" }).show_property_names, true);
});

test("timeline UTC day arithmetic handles months, years and leap days", () => {
  assert.equal(isoToDay("1970-01-01"), 0);
  assert.equal(dayToIso(0), "1970-01-01");
  assert.equal(isoToDay("not-a-date"), null);
  assert.equal(isoToDay("2026-02-30"), null);
  assert.equal(dayToIso(isoToDay("2026-12-31")!), "2026-12-31");
  assert.equal(addDays("2026-12-30", 3), "2027-01-02");
  assert.equal(addDays("2028-02-28", 2), "2028-03-01", "leap year");
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
  assert.equal(daysBetween("2026-01-10", "2026-02-15"), 37, "inclusive day count");
  assert.equal(daysBetween("2026-03-01", "2026-03-01"), 1);
  assert.equal(daysBetween("2026-03-01", "2026-02-01"), 29, "reversed still inclusive");
  // Large span across a leap year has no DST drift.
  assert.equal(isoToDay("2027-01-01")! - isoToDay("2026-01-01")!, 365);
  assert.equal(isoToDay("2025-01-01")! - isoToDay("2024-01-01")!, 366);
});

test("timeline bindings default start, resolve end/color/properties and warn on drift", () => {
  const def = resolveTimelineBindings({}, defs);
  assert.equal(def.startDef.key, "start_date", "defaults to the first date-like column");
  assert.equal(def.endDef, null);
  assert.equal(def.colorDef, null);
  assert.deepEqual(def.propertyDefs, []);
  assert.deepEqual(def.warnings, []);

  const full = resolveTimelineBindings({
    start: "start_date", end: "end_date", color_by: "status", properties: ["owner", "title", "missing_prop", "budget"],
  }, defs);
  assert.equal(full.startDef.key, "start_date");
  assert.equal(full.endDef.key, "end_date");
  assert.equal(full.colorDef.key, "status");
  assert.deepEqual(full.propertyDefs.map((d: any) => d.key), ["owner", "budget"]);
  assert.deepEqual(full.warnings, [{ kind: "missing-property", key: "missing_prop" }]);

  const missingStart = resolveTimelineBindings({ start: "gone", end: "end_date", color_by: "budget", properties: ["gone2"] }, defs);
  assert.equal(missingStart.startDef, null);
  assert.equal(missingStart.endDef.key, "end_date");
  assert.equal(missingStart.colorDef, null);
  assert.ok(missingStart.warnings.some((w: any) => w.kind === "missing-start" && w.key === "gone"));
  assert.ok(missingStart.warnings.some((w: any) => w.kind === "missing-color" && w.key === "budget"));
  assert.ok(missingStart.warnings.some((w: any) => w.kind === "missing-property" && w.key === "gone2"));

  const missingEnd = resolveTimelineBindings({ start: "start_date", end: "gone" }, defs);
  assert.equal(missingEnd.endDef, null);
  assert.ok(missingEnd.warnings.some((w: any) => w.kind === "missing-end" && w.key === "gone"));

  const noDates = resolveTimelineBindings({}, defs.filter((d: any) => !d.key.includes("date") && d.key !== "span"));
  assert.equal(noDates.startDef, null);
  assert.deepEqual(noDates.dateFields, []);
});

test("timeline items handle separate end, ranges, milestones, datetimes and undated rows", () => {
  const config = { start: "start_date", end: "end_date", color_by: "status", properties: ["owner", "budget"] };
  const built = buildTimelineItems(rows, defs, config);
  assert.equal(built.startDef.key, "start_date");
  assert.equal(built.endDef.key, "end_date");
  assert.deepEqual(built.warnings, []);
  assert.equal(built.items.length, 3);
  assert.equal(built.undated.length, 2);
  const alpha = built.items.find((i: any) => i.rowId === "r1");
  assert.equal(alpha.title, "Alpha");
  assert.equal(alpha.page, "DOC-1");
  assert.equal(alpha.startIso, "2026-01-10");
  assert.equal(alpha.endIso, "2026-02-15");
  assert.equal(alpha.days, 37);
  assert.equal(alpha.isMilestone, false);
  assert.equal(alpha.openEnded, false);
  assert.equal(alpha.color, "blue");
  assert.equal(alpha.rowId, "r1");
  const beta = built.items.find((i: any) => i.rowId === "r2");
  assert.equal(beta.startIso, "2026-03-01");
  assert.equal(beta.endIso, "2026-03-01");
  assert.equal(beta.days, 1);
  assert.equal(beta.isMilestone, false);
  assert.equal(beta.color, "green");
  const range = built.items.find((i: any) => i.rowId === "r5");
  assert.equal(range.startIso, "2026-01-05", "reversed range normalizes");
  assert.equal(range.endIso, "2026-01-20");
  assert.equal(range.days, 16);
  assert.equal(range.isMilestone, false);
  assert.equal(range.openEnded, false);
  const undated = Object.fromEntries(built.undated.map((u: any) => [u.rowId, u.reason]));
  assert.deepEqual(undated, { r3: "missing", r4: "invalid" });

  // No end column → single dates are milestones; range columns still span; open-ended ranges flag.
  const rangeRows = [
    ...rows,
    { id: "r6", page: "DOC-6", Name: "Open", Status: "Active", "Start date": "2026-02-01/", Span: "2026-02-01/2026-02-04", Owner: "Ada" },
    { id: "r7", page: "DOC-7", Name: "Datetime", Status: "Active", "Start date": "2026-04-01T14:30", Span: "", Owner: "Ada" },
  ];
  const noEnd = buildTimelineItems(rangeRows, defs, { start: "start_date", end: "" });
  const open = noEnd.items.find((i: any) => i.rowId === "r6");
  assert.equal(open.startIso, "2026-02-01");
  assert.equal(open.endIso, "2026-02-01");
  assert.equal(open.isMilestone, false);
  assert.equal(open.openEnded, true);
  assert.equal(open.days, 1);
  const dt = noEnd.items.find((i: any) => i.rowId === "r7");
  assert.equal(dt.startTime, "14:30");
  assert.equal(dt.isMilestone, true);
  assert.equal(dt.days, 1);
  const dtv = noEnd.items.find((i: any) => i.rowId === "r1");
  assert.equal(dtv.isMilestone, true, "single start date without end column is a milestone");

  // Range start column supplies its own span (end column ignored).
  const spanBuilt = buildTimelineItems(rows, defs, { start: "span", end: "end_date" });
  const spanItem = spanBuilt.items.find((i: any) => i.rowId === "r5");
  assert.equal(spanItem.startIso, "2026-01-05");
  assert.equal(spanItem.endIso, "2026-01-20");
  assert.equal(spanItem.days, 16);

  // Explicit end column with an empty value becomes a milestone (never stretches to today).
  const endRows = [{ id: "x", Name: "Only start", "Start date": "2026-05-01", "End date": "", Status: "Active" }];
  const onlyStart = buildTimelineItems(endRows, defs, { start: "start_date", end: "end_date" });
  assert.equal(onlyStart.items[0].isMilestone, true);
  assert.equal(onlyStart.items[0].startIso, "2026-05-01");
  assert.equal(onlyStart.items[0].endIso, "2026-05-01");

  // Missing start binding yields no items and leaves rows untouched.
  const missing = buildTimelineItems(rows, defs, { start: "gone" });
  assert.equal(missing.startDef, null);
  assert.deepEqual(missing.items, []);
  assert.deepEqual(missing.undated, []);
  assert.ok(missing.warnings.some((w: any) => w.kind === "missing-start"));
});

test("timeline axis ticks, ranges, geometry and lanes follow zoom levels and groups", () => {
  const built = buildTimelineItems(rows, defs, { start: "start_date", end: "end_date" });
  const range = timelineRange(built.items, "month");
  assert.ok(range.startDay <= isoToDay("2026-01-10")!);
  assert.ok(range.endDay >= isoToDay("2026-03-01")!);
  assert.ok(range.endDay - range.startDay + 1 >= 60, "minimum visible span");

  const emptyRange = timelineRange([], "week", { today: "2026-06-15" });
  assert.ok(emptyRange.startDay <= isoToDay("2026-06-15")!);
  assert.ok(emptyRange.endDay >= isoToDay("2026-06-15")!);
  assert.ok(emptyRange.endDay - emptyRange.startDay + 1 >= 28);

  const axis = timelineAxis(range, "month");
  assert.equal(axis.pxPerDay, TIMELINE_ZOOMS.find((z: any) => z.id === "month")!.pxPerDay);
  assert.equal(axis.startDay, range.startDay);
  assert.equal(axis.endDay, range.endDay);
  assert.ok(Math.abs(axis.widthPx - (range.endDay - range.startDay + 1) * axis.pxPerDay) < 0.02);
  assert.ok(axis.ticks.length >= 2);
  assert.ok(axis.ticks.some((t: any) => t.label === "Jan"));
  assert.ok(axis.ticks.some((t: any) => t.label === "Feb"));
  assert.ok(axis.ticks.some((t: any) => t.label === "Mar"));
  assert.ok(axis.majors.some((m: any) => m.label === "2026"));
  for (const t of [...axis.ticks, ...axis.majors]) {
    assert.ok(t.leftPx >= 0 && t.widthPx > 0, JSON.stringify(t));
  }

  const dayAxis = timelineAxis({ startDay: isoToDay("2026-01-01"), endDay: isoToDay("2026-01-10")! }, "day");
  assert.equal(dayAxis.ticks.length, 10);
  assert.ok(dayAxis.ticks.some((t: any) => t.label === "1"));
  assert.ok(dayAxis.majors.some((m: any) => /Jan 2026/.test(m.label)));
  assert.equal(dayAxis.ticks.find((t: any) => t.day === isoToDay("2026-01-03")).isWeekend, true, "2026-01-03 is Saturday");
  assert.equal(dayAxis.ticks.find((t: any) => t.day === isoToDay("2026-01-05")).isWeekend, false);

  const weekAxis = timelineAxis({ startDay: isoToDay("2026-01-01"), endDay: isoToDay("2026-02-15") }, "week");
  assert.ok(weekAxis.ticks.length >= 5 && weekAxis.ticks.length <= 8);
  assert.ok(weekAxis.majors.some((m: any) => /Jan 2026/.test(m.label)));

  const quarterAxis = timelineAxis({ startDay: isoToDay("2026-01-01"), endDay: isoToDay("2026-12-31") }, "quarter");
  assert.deepEqual(quarterAxis.ticks.map((t: any) => t.label).filter(Boolean), ["Q1", "Q2", "Q3", "Q4"]);
  assert.ok(quarterAxis.majors.some((m: any) => m.label === "2026"));

  const yearAxis = timelineAxis({ startDay: isoToDay("2024-01-01"), endDay: isoToDay("2027-12-31") }, "year");
  assert.deepEqual(yearAxis.ticks.map((t: any) => t.label).filter(Boolean), ["2024", "2025", "2026", "2027"]);
  assert.ok(yearAxis.majors.length >= 1);

  const unknownZoom = timelineAxis({ startDay: 0, endDay: 30 }, "bogus");
  assert.equal(unknownZoom.zoom, "month");

  // Very long day zoom stays bounded.
  const huge = timelineAxis({ startDay: isoToDay("2000-01-01"), endDay: isoToDay("2030-12-31") }, "day");
  assert.ok(huge.ticks.length <= 450, `ticks bounded (${huge.ticks.length})`);

  const alpha = built.items.find((i: any) => i.rowId === "r1");
  const geo = timelineBarGeometry(alpha, axis);
  assert.ok(Math.abs(geo.left - (alpha.startDay - axis.startDay) * axis.pxPerDay) < 0.02);
  assert.ok(Math.abs(geo.width - alpha.days * axis.pxPerDay) < 0.02);
  assert.equal(geo.milestone, false);
  const onlyStartItem = buildTimelineItems([{ id: "m", Name: "M", "Start date": "2026-02-02", Status: "Active" }], defs, { start: "start_date" }).items[0];
  const mgeo = timelineBarGeometry(onlyStartItem, axis);
  assert.equal(mgeo.milestone, true);
  assert.ok(mgeo.width > 0);

  assert.equal(timelineTodayX("2020-01-01", axis), null);
  const tx = timelineTodayX(dayToIso(axis.startDay + 3), axis);
  assert.ok(Math.abs(tx! - (3 + 0.5) * axis.pxPerDay) < 0.02);

  const lanes = buildTimelineLanes(built.items, built.undated, [
    { key: "A", label: "Active", rows: [rows[0], rows[2], rows[4]] },
    { key: "H", label: "Hidden", rows: [rows[1]], hidden: true },
    { key: "D", label: "Done", rows: [rows[1]] },
  ]);
  assert.deepEqual(lanes.lanes.map((l: any) => l.label), ["Active", "Done"]);
  assert.deepEqual(lanes.lanes[0].items.map((i: any) => i.rowId), ["r1", "r5"]);
  assert.deepEqual(lanes.lanes[1].items.map((i: any) => i.rowId), ["r2"]);
  assert.equal(lanes.undated.length, 2);
  const flat = buildTimelineLanes(built.items, built.undated, null);
  assert.equal(flat.lanes.length, 1);
  assert.equal(flat.lanes[0].items.length, 3);
});

test("timeline span formatting and inline database config", () => {
  const built = buildTimelineItems(rows, defs, { start: "start_date", end: "end_date" });
  const alpha = built.items.find((i: any) => i.rowId === "r1");
  assert.equal(formatTimelineSpan(alpha), "10 Jan 2026 – 15 Feb 2026 · 37 days");
  const beta = built.items.find((i: any) => i.rowId === "r2");
  assert.equal(formatTimelineSpan(beta), "1 Mar 2026 · 1 day");
  const milestone = buildTimelineItems([{ id: "m", Name: "M", "Start date": "2026-02-02T09:30", Status: "Active" }], defs, { start: "start_date" }).items[0];
  assert.equal(formatTimelineSpan(milestone), "Milestone · 2 Feb 2026 09:30");
  const open = buildTimelineItems([{ id: "o", Name: "O", "Start date": "2026-02-01/", Status: "Active" }], defs, { start: "start_date" }).items[0];
  assert.equal(formatTimelineSpan(open), "from 1 Feb 2026 (ongoing)");

  assert.equal(normalizeViewLayout("timeline"), "timeline");
  const cfg = normalizeInlineConfig({
    table_id: "TBL-1",
    layout: "timeline",
    timeline: { start: "start_date", end: "end_date", zoom: "week" },
    views: [{ id: "IV-1", name: "Roadmap", layout: "timeline", timeline: { start: "start_date", zoom: "day" } }],
    active_view_id: "IV-1",
  });
  assert.equal(cfg.layout, "timeline");
  assert.deepEqual(cfg.timeline, { start: "start_date", end: "end_date", zoom: "week" });
  assert.equal(cfg.views[0].layout, "timeline");
  assert.deepEqual(cfg.views[0].timeline, { start: "start_date", zoom: "day" });
  const data = buildInlineTableData({ rows: [], column_defs: defs }, cfg);
  assert.equal(data.layout, "timeline");
  assert.deepEqual(data.timeline, { start: "start_date", zoom: "day" });
  const u = updateInlineViewOptions({ ...cfg, active_view_id: null }, { timeline: { start: "span", zoom: "quarter" } });
  assert.deepEqual(u.timeline, { start: "span", zoom: "quarter" });
  const up = upsertInlineView({ ...cfg, views: [] }, { name: "New", layout: "timeline", timeline: { zoom: "year" } });
  assert.equal(up.view.layout, "timeline");
  assert.deepEqual(up.view.timeline, { zoom: "year" });
});


test("timeline UI, CSS, guide and ADR are wired", () => {
  for (const token of [
    "timeline-model.js", "renderTimeline", "openTimelineOptionsDialog", "saveTimelineConfig",
    "buildTimelineItems", "resolveTimelineBindings", "timelineAxis", "timelineBarGeometry",
    "timelineTodayX", "buildTimelineLanes", "formatTimelineSpan",
    "timeline-tooltip", "showTimelineTooltip", "hideTimelineTooltip",
    "Timeline options", "Timeline layout", "No date", "No dated rows match this view",
    "Timeline view needs a date property", "Add a Date column",
    "Start date property", "End date property", "Colour by", "Show property names",
    "timeline-scroll", "timeline-today-btn", "timeline-zoom-btn", "timeline-row",
    "timeline-row-label", "timeline-row-track", "timeline-bar", "timeline-milestone",
    "timeline-group-head", "timeline-today-line", "timeline-notice", "timeline-undated",
    "timeline-empty", "timeline-options-btn",
  ]) {
    assert.ok((app + timelineView).includes(token), `renderer includes ${token}`);
  }
  for (const sel of [
    ".db-timeline-wrap", ".timeline-toolbar", ".timeline-zoom", ".timeline-scroll",
    ".db-timeline", ".timeline-axis", ".timeline-tick", ".timeline-major",
    ".timeline-group-head", ".timeline-row", ".timeline-row-label", ".timeline-row-track",
    ".timeline-bar", ".timeline-milestone", ".timeline-today-line", ".timeline-tooltip",
    ".timeline-empty", ".timeline-notice", ".timeline-undated", ".timeline-options-dialog",
    ".timeline-no-date-head",
  ]) {
    assert.ok(css.includes(sel), `styles.css defines ${sel}`);
  }
  assert.match(app, /layout === "timeline"/);
  assert.match(app, /optBtn\("Timeline"/);
  assert.match(guide, /Timeline/i);
  assert.match(guide, /Timeline options/i);
  assert.match(guide, /milestone/i);
  assert.match(guide, /No date/i);
  assert.match(guide, /zoom/i);
  assert.match(guide, /date property/i);
  assert.match(adr, /timeline/i);
  assert.match(adr, /timeline_json|query_json\.ast\.timeline/);
  assert.match(adr, /No date/i);
  assert.match(adrIndex, /0069-timeline-view\.md/);
});

test("timeline tooltip does not render null placeholders when there are no properties or notes", () => {
  const body = /function showTimelineTooltip\([\s\S]*?\n  \}/.exec(timelineView)?.[0] ?? "";
  assert.ok(body, "found showTimelineTooltip");
  assert.doesNotMatch(body, /replaceChildren\(head, rowsNode, notesNode\)/);
  assert.match(body, /replaceChildren\(\.\.\.\[head, rowsNode, notesNode\]\.filter\(Boolean\)\)/);
});
