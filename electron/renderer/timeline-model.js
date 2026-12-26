// Pure helpers for the Timeline database layout: config normalization, live
// date/color/property bindings, UTC day arithmetic, bar items, axis ticks and
// bar geometry. No DOM access; shared by the renderer and node:test.
import { parseCalendarDateValue, calendarDateFields, isoDateParts, todayIso } from "./calendar-model.js";
import { propTypeForColumn, optionColorMap } from "./properties-model.js";

const DAY_MS = 86400000;
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const TIMELINE_DEFAULT_ZOOM = "month";

export const TIMELINE_ZOOMS = [
  { id: "day", label: "Day", pxPerDay: 40, tickUnit: "day", majorUnit: "month", minLabelPx: 20, padDays: 2, minDays: 14 },
  { id: "week", label: "Week", pxPerDay: 16, tickUnit: "week", majorUnit: "month", minLabelPx: 42, padDays: 5, minDays: 28 },
  { id: "month", label: "Month", pxPerDay: 5, tickUnit: "month", majorUnit: "year", minLabelPx: 36, padDays: 7, minDays: 60 },
  { id: "quarter", label: "Quarter", pxPerDay: 2, tickUnit: "quarter", majorUnit: "year", minLabelPx: 44, padDays: 21, minDays: 180 },
  { id: "year", label: "Year", pxPerDay: 0.75, tickUnit: "year", majorUnit: "decade", minLabelPx: 36, padDays: 45, minDays: 365 },
];

function clone(v) {
  if (v === undefined) return undefined;
  try { return structuredClone(v); } catch { return JSON.parse(JSON.stringify(v)); }
}

function round2(n) {
  return Math.round(Number(n) * 100) / 100;
}

function zoomDef(id) {
  return TIMELINE_ZOOMS.find((z) => z.id === id) || TIMELINE_ZOOMS.find((z) => z.id === TIMELINE_DEFAULT_ZOOM);
}

export function normalizeTimelineConfig(raw) {
  const r = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const out = clone(r) || {};
  out.v = 1;
  out.start = typeof r.start === "string" ? r.start.trim() : "";
  out.end = typeof r.end === "string" ? r.end.trim() : "";
  out.zoom = TIMELINE_ZOOMS.some((z) => z.id === r.zoom) ? r.zoom : TIMELINE_DEFAULT_ZOOM;
  out.color_by = typeof r.color_by === "string" ? r.color_by.trim() : "";
  const props = [];
  for (const p of Array.isArray(r.properties) ? r.properties : []) {
    if (typeof p !== "string") continue;
    const k = p.trim();
    if (k && !props.includes(k)) props.push(k);
  }
  out.properties = props;
  out.show_property_names = typeof r.show_property_names === "boolean" ? r.show_property_names : true;
  return out;
}

export function defaultTimelineConfig(patch = {}) {
  return normalizeTimelineConfig({
    v: 1, start: "", end: "", zoom: TIMELINE_DEFAULT_ZOOM, color_by: "",
    properties: [], show_property_names: true,
    ...(patch && typeof patch === "object" && !Array.isArray(patch) ? patch : {}),
  });
}

// ---- UTC day arithmetic ----------------------------------------------------
export function isoToDay(iso) {
  const p = isoDateParts(iso);
  if (!p) return null;
  return Math.floor(Date.UTC(p.year, p.month - 1, p.day) / DAY_MS);
}

export function dayToIso(day) {
  const n = Number(day);
  if (!Number.isFinite(n)) return "";
  const d = new Date(Math.floor(n) * DAY_MS);
  if (Number.isNaN(d.getTime())) return "";
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  return (y < 1000 ? String(y).padStart(4, "0") : String(y)) + `-${m}-${dd}`;
}

export function addDays(iso, delta) {
  const day = isoToDay(iso);
  if (day == null) return "";
  return dayToIso(day + Math.trunc(Number(delta) || 0));
}

/** Inclusive day count between two ISO dates (normalized order). */
export function daysBetween(startIso, endIso) {
  const a = isoToDay(startIso);
  const b = isoToDay(endIso);
  if (a == null || b == null) return 0;
  return Math.abs(b - a) + 1;
}

// ---- Live bindings ---------------------------------------------------------
function isTitleDef(def) {
  return !!def && (def.key === "title" || def.key === "name" || def.label === "Name");
}

function isSelectLike(def) {
  return !!def && ["select", "multi_select"].includes(propTypeForColumn(def));
}

function rowValue(row, def) {
  if (!row || !def) return null;
  const label = def.label || def.key;
  if (Object.prototype.hasOwnProperty.call(row, label)) return row[label];
  if (def.key && Object.prototype.hasOwnProperty.call(row, def.key)) return row[def.key];
  return null;
}

function titleOfRow(row, defs) {
  if (!row) return "Untitled";
  const titleDef = (Array.isArray(defs) ? defs : []).find((d) => d && (d.key === "title" || d.key === "name"))
    || (Array.isArray(defs) ? defs : []).find((d) => d && d.label === "Name") || null;
  const titleLabel = titleDef ? (titleDef.label || titleDef.key) : "title";
  const raw = row[titleLabel] ?? (titleDef ? row[titleDef.key] : undefined) ?? row.title ?? row.name ?? row.Name ?? "";
  return String(raw ?? "").trim() || "Untitled";
}

export function resolveTimelineBindings(rawConfig, defs) {
  const config = normalizeTimelineConfig(rawConfig);
  const list = (Array.isArray(defs) ? defs : []).filter(Boolean);
  const dateFields = calendarDateFields(list);
  const byKey = new Map(list.filter((d) => d.key).map((d) => [d.key, d]));
  const warnings = [];

  let startDef = null;
  if (config.start) {
    const d = byKey.get(config.start);
    if (d && dateFields.some((x) => x.key === d.key)) startDef = d;
    else warnings.push({ kind: "missing-start", key: config.start });
  } else {
    startDef = dateFields[0] || null;
  }

  let endDef = null;
  if (config.end) {
    const d = byKey.get(config.end);
    const valid = d && dateFields.some((x) => x.key === d.key) && (!startDef || d.key !== startDef.key);
    if (valid) endDef = d;
    else warnings.push({ kind: "missing-end", key: config.end });
  }

  let colorDef = null;
  if (config.color_by) {
    const d = byKey.get(config.color_by);
    if (d && isSelectLike(d)) colorDef = d;
    else warnings.push({ kind: "missing-color", key: config.color_by });
  }

  const propertyDefs = [];
  for (const key of config.properties) {
    if (key === "title" || key === "name") continue;
    const d = byKey.get(key);
    if (!d) warnings.push({ kind: "missing-property", key });
    else if (!isTitleDef(d)) propertyDefs.push(d);
  }

  return { config, startDef, endDef, colorDef, propertyDefs, warnings, dateFields };
}

function isBlankValue(v) {
  return v == null || String(v).trim() === "";
}

function isOpenRange(raw) {
  const s = String(raw ?? "").trim();
  return s.includes("/") && s.endsWith("/");
}

function optionColorForRow(row, colorDef, map) {
  if (!colorDef) return null;
  const val = rowValue(row, colorDef);
  const values = Array.isArray(val) ? val : [val];
  for (const v of values) {
    if (v == null || v === "") continue;
    const c = map[String(v)];
    if (c) return c;
  }
  return null;
}

/** Build timeline bars + undated rows from live rows/column defs/config. */
export function buildTimelineItems(rows, defs, rawConfig) {
  const bindings = resolveTimelineBindings(rawConfig, defs);
  const { startDef, endDef, colorDef, warnings } = bindings;
  const items = [];
  const undated = [];
  if (!startDef) {
    return { ...bindings, items, undated };
  }
  const list = Array.isArray(defs) ? defs.filter(Boolean) : [];
  const colorMap = colorDef ? optionColorMap(colorDef.config && colorDef.config.options) : {};
  const inputRows = Array.isArray(rows) ? rows : [];

  for (const row of inputRows) {
    if (!row || typeof row !== "object") continue;
    const rowId = row.id == null ? "" : String(row.id);
    const title = titleOfRow(row, list);
    const startRaw = rowValue(row, startDef);
    const parsed = parseCalendarDateValue(startRaw);
    if (!parsed) {
      undated.push({
        rowId, page: row.page || null, title, row,
        reason: isBlankValue(startRaw) ? "missing" : "invalid",
        rawValue: startRaw == null ? "" : String(startRaw),
      });
      continue;
    }

    let startIso = parsed.start;
    let endIso = parsed.end;
    let isMilestone = false;
    let openEnded = false;
    let startTime = parsed.time || "";

    if (parsed.isRange) {
      openEnded = isOpenRange(startRaw);
    } else if (endDef) {
      const endRaw = rowValue(row, endDef);
      const endParsed = parseCalendarDateValue(endRaw);
      if (endParsed) {
        const candidates = [parsed.start, endParsed.start, parsed.end, endParsed.end].filter(Boolean).sort();
        startIso = candidates[0];
        endIso = candidates[candidates.length - 1];
        if (startIso === endParsed.start && endParsed.start !== parsed.start) startTime = endParsed.time || startTime;
        openEnded = isOpenRange(endRaw);
      } else {
        isMilestone = true;
        endIso = startIso;
      }
    } else {
      isMilestone = true;
      endIso = startIso;
    }

    let startDay = isoToDay(startIso);
    let endDay = isoToDay(endIso);
    if (startDay == null || endDay == null) {
      undated.push({
        rowId, page: row.page || null, title, row,
        reason: "invalid", rawValue: startRaw == null ? "" : String(startRaw),
      });
      continue;
    }
    if (endDay < startDay) {
      const tmpIso = startIso; startIso = endIso; endIso = tmpIso;
      const tmpDay = startDay; startDay = endDay; endDay = tmpDay;
    }
    const days = endDay - startDay + 1;
    items.push({
      rowId,
      page: row.page || null,
      title,
      row,
      startIso,
      endIso,
      startDay,
      endDay,
      startTime,
      isMilestone,
      openEnded,
      days,
      color: optionColorForRow(row, colorDef, colorMap),
    });
  }

  return { ...bindings, items, undated, warnings };
}

// ---- Axis, ticks and geometry ---------------------------------------------
function dateOfDay(day) {
  return new Date(Math.floor(day) * DAY_MS);
}

function periodStartOf(day, unit) {
  const d = dateOfDay(day);
  if (unit === "day") return Math.floor(day);
  if (unit === "week") {
    const dow = d.getUTCDay();
    return Math.floor(day) - ((dow + 6) % 7); // Monday start
  }
  if (unit === "month") return Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / DAY_MS);
  if (unit === "quarter") {
    const m = Math.floor(d.getUTCMonth() / 3) * 3;
    return Math.floor(Date.UTC(d.getUTCFullYear(), m, 1) / DAY_MS);
  }
  if (unit === "year") return Math.floor(Date.UTC(d.getUTCFullYear(), 0, 1) / DAY_MS);
  if (unit === "decade") return Math.floor(Date.UTC(Math.floor(d.getUTCFullYear() / 10) * 10, 0, 1) / DAY_MS);
  return Math.floor(day);
}

function advancePeriod(day, unit, step) {
  if (unit === "day") return day + step;
  if (unit === "week") return day + 7 * step;
  const d = dateOfDay(day);
  if (unit === "month") return Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + step, 1) / DAY_MS);
  if (unit === "quarter") return Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 3 * step, 1) / DAY_MS);
  if (unit === "year") return Math.floor(Date.UTC(d.getUTCFullYear() + step, 0, 1) / DAY_MS);
  if (unit === "decade") return Math.floor(Date.UTC(d.getUTCFullYear() + 10 * step, 0, 1) / DAY_MS);
  return day + step;
}

function labelFor(unit, day) {
  const d = dateOfDay(day);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  if (unit === "day") return String(d.getUTCDate());
  if (unit === "week") return `${d.getUTCDate()} ${MONTHS_SHORT[m]}`;
  if (unit === "month") return MONTHS_SHORT[m];
  if (unit === "quarter") return `Q${Math.floor(m / 3) + 1}`;
  if (unit === "year") return String(y);
  if (unit === "decade") return `${Math.floor(y / 10) * 10}s`;
  return String(day);
}

function majorLabelFor(unit, day) {
  const d = dateOfDay(day);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  if (unit === "month") return `${MONTHS_SHORT[m]} ${y}`;
  if (unit === "year") return String(y);
  if (unit === "decade") return `${Math.floor(y / 10) * 10}s`;
  return labelFor(unit, day);
}

const APPROX_UNIT_DAYS = { day: 1, week: 7, month: 30.44, quarter: 91.25, year: 365.25, decade: 3652.5 };

function periodCells(startDay, endDay, unit, pxPerDay, labelFn, minLabelPx, maxCells) {
  const span = endDay - startDay + 1;
  const count = span / (APPROX_UNIT_DAYS[unit] || 30);
  const step = count > maxCells ? Math.max(1, Math.ceil(count / maxCells)) : 1;
  const cells = [];
  let cursor = periodStartOf(startDay, unit);
  let guard = 0;
  while (cursor <= endDay && guard++ < 5000) {
    const next = advancePeriod(cursor, unit, step);
    const segStart = Math.max(cursor, startDay);
    const segEnd = Math.min(next - 1, endDay);
    if (segEnd >= segStart) {
      const leftPx = round2((segStart - startDay) * pxPerDay);
      const widthPx = round2((segEnd - segStart + 1) * pxPerDay);
      const rawLabel = labelFn(cursor);
      const cell = {
        day: cursor,
        startDay: segStart,
        endDay: segEnd,
        leftPx,
        widthPx,
        label: widthPx >= minLabelPx ? rawLabel : "",
        rawLabel,
      };
      if (unit === "day") {
        const dow = dateOfDay(cursor).getUTCDay();
        cell.isWeekend = dow === 0 || dow === 6;
      }
      cells.push(cell);
    }
    if (next <= cursor) break;
    cursor = next;
  }
  return cells;
}

/** Compute the padded axis day range covering items (or today when empty). */
export function timelineRange(items, zoomId = TIMELINE_DEFAULT_ZOOM, opts = {}) {
  const zoom = zoomDef(zoomId);
  const list = Array.isArray(items) ? items.filter((it) => it && Number.isFinite(it.startDay) && Number.isFinite(it.endDay)) : [];
  let lo, hi;
  if (list.length) {
    lo = Math.min(...list.map((it) => Math.min(it.startDay, it.endDay)));
    hi = Math.max(...list.map((it) => Math.max(it.startDay, it.endDay)));
  } else {
    const today = opts && typeof opts.today === "string" && isoToDay(opts.today) != null ? opts.today : todayIso();
    const d = isoToDay(today);
    lo = d == null ? 0 : d;
    hi = lo;
  }
  let startDay = lo - zoom.padDays;
  let endDay = hi + zoom.padDays;
  const span = endDay - startDay + 1;
  if (span < zoom.minDays) {
    const extra = zoom.minDays - span;
    startDay -= Math.floor(extra / 2);
    endDay += Math.ceil(extra / 2);
  }
  return { startDay, endDay };
}

/** Build axis metrics, minor ticks and major period labels for a given zoom. */
export function timelineAxis(range, zoomId = TIMELINE_DEFAULT_ZOOM) {
  const zoom = zoomDef(zoomId);
  let startDay = Math.trunc(Number(range && range.startDay));
  let endDay = Math.trunc(Number(range && range.endDay));
  if (!Number.isFinite(startDay) || !Number.isFinite(endDay)) {
    startDay = 0; endDay = zoom.minDays - 1;
  }
  if (endDay < startDay) { const tmp = startDay; startDay = endDay; endDay = tmp; }
  if (endDay === startDay) endDay = startDay + 1;
  const pxPerDay = zoom.pxPerDay;
  const widthPx = round2((endDay - startDay + 1) * pxPerDay);
  const ticks = periodCells(startDay, endDay, zoom.tickUnit, pxPerDay, (d) => labelFor(zoom.tickUnit, d), zoom.minLabelPx, 400);
  const majors = periodCells(startDay, endDay, zoom.majorUnit, pxPerDay, (d) => majorLabelFor(zoom.majorUnit, d), Math.max(24, zoom.minLabelPx), 200);
  return { startDay, endDay, zoom: zoom.id, pxPerDay, widthPx, ticks, majors };
}

export function timelineBarGeometry(item, axis) {
  const startDay = item && Number.isFinite(item.startDay) ? item.startDay : 0;
  const days = item && Number.isFinite(item.days) ? Math.max(1, item.days) : 1;
  return {
    left: round2((startDay - axis.startDay) * axis.pxPerDay),
    width: round2(days * axis.pxPerDay),
    milestone: !!(item && item.isMilestone),
  };
}

export function timelineTodayX(iso, axis) {
  const day = isoToDay(iso);
  if (day == null || day < axis.startDay || day > axis.endDay) return null;
  return round2((day - axis.startDay + 0.5) * axis.pxPerDay);
}

/** Split timeline items into lane sections for the view's visible groups.
 *  Hidden groups are omitted; groups with no dated items are omitted. */
export function buildTimelineLanes(items, undated, groups) {
  const list = Array.isArray(items) ? items : [];
  if (Array.isArray(groups) && groups.length) {
    const byRow = new Map(list.map((it) => [String(it.rowId), it]));
    const lanes = [];
    for (const g of groups) {
      if (!g || g.hidden === true) continue;
      const laneItems = [];
      for (const row of Array.isArray(g.rows) ? g.rows : []) {
        const it = byRow.get(String(row && row.id));
        if (it) laneItems.push(it);
      }
      if (laneItems.length) lanes.push({ key: g.key ?? null, label: g.label ?? "", items: laneItems });
    }
    return { lanes, undated: Array.isArray(undated) ? undated.slice() : [] };
  }
  return {
    lanes: list.length ? [{ key: null, label: "", items: list.slice() }] : [],
    undated: Array.isArray(undated) ? undated.slice() : [],
  };
}

function formatHuman(iso) {
  const p = isoDateParts(iso);
  if (!p) return String(iso || "");
  return `${p.day} ${MONTHS_SHORT[p.month - 1]} ${p.year}`;
}

export function formatTimelineSpan(item) {
  if (!item) return "";
  const start = formatHuman(item.startIso);
  if (item.isMilestone) return `Milestone · ${start}${item.startTime ? ` ${item.startTime}` : ""}`;
  if (item.openEnded) return `from ${start} (ongoing)`;
  if (item.days === 1) return `${start} · 1 day`;
  return `${start} – ${formatHuman(item.endIso)} · ${item.days} days`;
}
