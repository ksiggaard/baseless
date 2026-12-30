// Pure calendar-view helpers for database date fields, date parsing (date,
// datetime and date ranges), month grids and event placement. Shared by the
// renderer and node:test.
import { propTypeForColumn, dateConfigForColumn, normalizeRecurrence } from "./properties-model.js";
import { rowValue } from "./row-value.js";

export const CALENDAR_DATE_TYPES = ["date", "created_time", "last_edited_time"];

export function isCalendarDateType(type) {
  return CALENDAR_DATE_TYPES.includes(type);
}

/** Column defs whose property value is a date (date, datetime or range). */
export function calendarDateFields(defs) {
  return (Array.isArray(defs) ? defs : []).filter((d) => d && isCalendarDateType(propTypeForColumn(d)));
}

function normalizeKeyList(raw, allowNull) {
  if (!Array.isArray(raw)) return allowNull ? null : [];
  const out = [];
  for (const x of raw) {
    if (typeof x !== "string") continue;
    const key = x.trim();
    if (key && !out.includes(key)) out.push(key);
  }
  return out;
}

/** Normalize a persisted calendar config: null when absent. `dates: null`
 *  means "use all date fields"; `properties` lists the extra columns shown on
 *  date cards; `show_property_names` toggles property names next to values. */
export function normalizeCalendarConfig(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  return {
    dates: normalizeKeyList(raw.dates, true),
    properties: normalizeKeyList(raw.properties, false),
    show_property_names: typeof raw.show_property_names === "boolean" ? raw.show_property_names : true,
  };
}

/** Selected date-field keys for a view, in database column order. Absent or
 *  unconfigured means all date fields; an explicit list filters them. */
export function effectiveCalendarDates(raw, defs) {
  const fields = calendarDateFields(defs);
  const cfg = normalizeCalendarConfig(raw);
  if (!cfg || cfg.dates === null) return fields.map((d) => d.key);
  const wanted = new Set(cfg.dates);
  return fields.filter((d) => wanted.has(d.key)).map((d) => d.key);
}

/** Column defs for the extra properties shown on calendar date cards, in the
 *  configured order (title is always shown separately; unknown keys ignored). */
export function calendarCardProperties(raw, defs) {
  const cfg = normalizeCalendarConfig(raw);
  if (!cfg || !cfg.properties.length) return [];
  const byKey = new Map();
  for (const d of Array.isArray(defs) ? defs : []) {
    if (!d || d.key === "title" || d.key === "name") continue;
    if (!byKey.has(d.key)) byKey.set(d.key, d);
  }
  const out = [];
  for (const key of cfg.properties) {
    const def = byKey.get(key);
    if (def) out.push(def);
  }
  return out;
}

/** Whether card/date-field property names (keys) are shown alongside values. */
export function calendarShowPropertyNames(raw) {
  const cfg = normalizeCalendarConfig(raw);
  return cfg ? cfg.show_property_names : true;
}

const pad2 = (n) => String(n).padStart(2, "0");

function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function parseDatePart(raw) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(String(raw ?? "").trim());
  if (!m) return null;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo)) return null;
  const h = m[4] == null ? 0 : Number(m[4]);
  const mi = m[5] == null ? 0 : Number(m[5]);
  const s = m[6] == null ? 0 : Number(m[6]);
  if (h > 23 || mi > 59 || s > 59) return null;
  return {
    iso: `${m[1]}-${m[2]}-${m[3]}`,
    time: m[4] == null ? "" : `${pad2(h)}:${pad2(mi)}`,
  };
}

/** Parse a stored date value (`YYYY-MM-DD`), datetime (`YYYY-MM-DDTHH:MM`)
 *  or range (`start/end`, open end allowed). Returns `{start, end, time,
 *  isRange}` with inclusive ISO dates, or null when invalid/empty. */
export function parseCalendarDateValue(value) {
  const s = value == null ? "" : String(value).trim();
  if (!s) return null;
  if (s.includes("/")) {
    const parts = s.split("/");
    if (parts.length !== 2) return null;
    const a = parseDatePart(parts[0]);
    const b = parts[1].trim() ? parseDatePart(parts[1]) : a;
    if (!a || !b) return null;
    const start = a.iso <= b.iso ? a.iso : b.iso;
    const end = a.iso <= b.iso ? b.iso : a.iso;
    return { start, end, time: a.time, isRange: true };
  }
  const p = parseDatePart(s);
  if (!p) return null;
  return { start: p.iso, end: p.iso, time: p.time, isRange: false };
}

/** Parse a `YYYY-MM-DD` ISO day into `{year, month (1-12), day}` or null. */
export function isoDateParts(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso ?? ""));
  if (!m) return null;
  const year = Number(m[1]), month = Number(m[2]), day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return null;
  return { year, month, day };
}

export function formatIsoDate(year, month, day) {
  return `${String(year).padStart(4, "0")}-${pad2(month)}-${pad2(day)}`;
}

/** Add whole days to an ISO date (UTC-safe). */
export function addCalendarDays(iso, delta) {
  const p = isoDateParts(iso);
  if (!p) return iso;
  const d = new Date(Date.UTC(p.year, p.month - 1, p.day + Math.trunc(Number(delta) || 0)));
  return formatIsoDate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

/** Local calendar day as `YYYY-MM-DD` (today for the user's timezone). */
export function todayIso(now = new Date()) {
  const d = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(d.getTime())) return "";
  return formatIsoDate(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

/** Stored value for a date property when adding a page on an ISO day:
 *  date -> day, datetime -> day at 00:00, range -> same-day range. */
export function calendarDateValueForDay(iso, format = "date") {
  const p = isoDateParts(iso);
  if (!p) return null;
  const day = formatIsoDate(p.year, p.month, p.day);
  if (format === "datetime") return `${day}T00:00`;
  if (format === "range") return `${day}/${day}`;
  return day;
}

function monthIndex(year, month) {
  return year * 12 + (month - 1);
}

function monthFromIndex(index) {
  const y = Math.floor(index / 12);
  return { year: y, month: ((index % 12) + 12) % 12 + 1 };
}

function daysBetweenIso(a, b) {
  const pa = isoDateParts(a);
  const pb = isoDateParts(b);
  if (!pa || !pb) return NaN;
  return Math.round((Date.UTC(pb.year, pb.month - 1, pb.day) - Date.UTC(pa.year, pa.month - 1, pa.day)) / 86400000);
}

/** Find the occurrence of a recurring event that covers ISO day `iso`.
 *  The stored event start is the anchor; occurrences repeat forward from it
 *  every N days/weeks/months/years (months/years clamp to shorter months).
 *  Returns the occurrence's `{start, end, index}` or null. */
export function recurrenceOccurrenceForDay(ev, iso) {
  if (!ev) return null;
  const rule = normalizeRecurrence(ev.recurrence);
  if (!rule) return null;
  const baseStart = isoDateParts(ev.start);
  const baseEnd = isoDateParts(ev.end || ev.start);
  const target = isoDateParts(iso);
  if (!baseStart || !baseEnd || !target) return null;
  const every = rule.every;
  if (rule.unit === "day" || rule.unit === "week") {
    const stepDays = every * (rule.unit === "week" ? 7 : 1);
    const durationDays = Math.max(0, daysBetweenIso(ev.start, ev.end || ev.start));
    const diff = daysBetweenIso(ev.start, iso);
    if (!Number.isFinite(diff) || diff < 0) return null;
    const k = Math.floor(diff / stepDays);
    const offset = k * stepDays;
    if (diff - offset > durationDays) return null;
    const start = addCalendarDays(ev.start, offset);
    const end = addCalendarDays(start, durationDays);
    return { start, end, index: k };
  }
  if (rule.unit === "month") {
    const anchorM = monthIndex(baseStart.year, baseStart.month);
    const endM = monthIndex(baseEnd.year, baseEnd.month);
    const targetM = monthIndex(target.year, target.month);
    if (targetM < anchorM) return null;
    const durationMonths = Math.max(0, endM - anchorM);
    const diff = targetM - anchorM;
    const kMax = Math.floor(diff / every);
    const kMin = Math.max(0, Math.ceil((diff - durationMonths) / every));
    for (let k = kMax; k >= kMin; k--) {
      const startM = anchorM + k * every;
      const sm = monthFromIndex(startM);
      const sd = Math.min(baseStart.day, daysInMonth(sm.year, sm.month));
      const start = formatIsoDate(sm.year, sm.month, sd);
      const em = monthFromIndex(startM + durationMonths);
      const ed = Math.min(baseEnd.day, daysInMonth(em.year, em.month));
      const end = formatIsoDate(em.year, em.month, ed);
      if (start <= iso && iso <= end) return { start, end, index: k };
    }
    return null;
  }
  if (rule.unit === "year") {
    if (target.year < baseStart.year) return null;
    const durationYears = Math.max(0, baseEnd.year - baseStart.year);
    const diff = target.year - baseStart.year;
    const kMax = Math.floor(diff / every);
    const kMin = Math.max(0, Math.ceil((diff - durationYears) / every));
    for (let k = kMax; k >= kMin; k--) {
      const sy = baseStart.year + k * every;
      const sd = Math.min(baseStart.day, daysInMonth(sy, baseStart.month));
      const start = formatIsoDate(sy, baseStart.month, sd);
      const ey = baseEnd.year + k * every;
      const ed = Math.min(baseEnd.day, daysInMonth(ey, baseEnd.month));
      const end = formatIsoDate(ey, baseEnd.month, ed);
      if (start <= iso && iso <= end) return { start, end, index: k };
    }
    return null;
  }
  return null;
}

export function calendarMonthLabel(year, month) {
  const names = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const y = Math.trunc(Number(year));
  const m = Math.max(1, Math.min(12, Math.trunc(Number(month)) || 1));
  return `${names[m - 1]} ${Number.isFinite(y) ? y : ""}`.trim();
}

export function calendarWeekdayLabels(weekStart = 1) {
  const sun = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const start = Number(weekStart) === 0 ? 0 : 1;
  return [...sun.slice(start), ...sun.slice(0, start)];
}

/** Unique month indices (`year*12 + month-1`) covered by any event,
 *  including every month spanned by a multi-day/multi-month range. */
export function calendarEventMonthKeys(events) {
  const out = new Set();
  for (const ev of Array.isArray(events) ? events : []) {
    if (!ev) continue;
    const a = isoDateParts(ev.start);
    const b = isoDateParts(ev.end || ev.start);
    if (!a) continue;
    const startIdx = a.year * 12 + (a.month - 1);
    const endIdx = b ? b.year * 12 + (b.month - 1) : startIdx;
    const lo = Math.min(startIdx, endIdx);
    const hi = Math.max(startIdx, endIdx);
    for (let i = lo; i <= hi; i++) out.add(i);
  }
  return out;
}

function monthHasAnyEvent(events, year, month) {
  const grid = monthGrid(year, month, 1);
  for (const week of grid) {
    for (const day of week) {
      if (day.inMonth && eventsForDay(events, day.iso).length) return true;
    }
  }
  return false;
}

function eventMonthBounds(events) {
  let min = Infinity;
  let max = -Infinity;
  let hasRecurring = false;
  for (const ev of Array.isArray(events) ? events : []) {
    if (!ev) continue;
    const a = isoDateParts(ev.start);
    const b = isoDateParts(ev.end || ev.start) || a;
    if (!a) continue;
    min = Math.min(min, monthIndex(a.year, a.month));
    max = Math.max(max, monthIndex(a.year, a.month), b ? monthIndex(b.year, b.month) : -Infinity);
    if (normalizeRecurrence(ev.recurrence)) hasRecurring = true;
  }
  return { min, max, hasRecurring };
}

/** Previous/next month (direction -1/+1) that has at least one event; null
 *  when there is no such month in that direction. Recurring events are
 *  checked through their computed occurrences. */
export function adjacentEventMonth(events, year, month, direction) {
  const list = Array.isArray(events) ? events : [];
  if (!list.length) return null;
  const dir = Number(direction) < 0 ? -1 : 1;
  const y = Math.trunc(Number(year));
  const m = Math.max(1, Math.min(12, Math.trunc(Number(month)) || 1));
  const current = monthIndex(y, m);
  const bounds = eventMonthBounds(list);
  if (!Number.isFinite(bounds.min)) return null;
  if (dir < 0) {
    for (let idx = current - 1; idx >= bounds.min; idx--) {
      const ym = monthFromIndex(idx);
      if (monthHasAnyEvent(list, ym.year, ym.month)) return ym;
    }
    return null;
  }
  const upper = bounds.hasRecurring ? Math.max(bounds.max, current + 12) : bounds.max;
  for (let idx = current + 1; idx <= upper; idx++) {
    const ym = monthFromIndex(idx);
    if (monthHasAnyEvent(list, ym.year, ym.month)) return ym;
  }
  return null;
}

export function shiftCalendarMonth(year, month, delta) {
  const base = (Math.trunc(Number(year)) || 0) * 12 + ((Math.trunc(Number(month)) || 1) - 1) + (Math.trunc(Number(delta)) || 0);
  const y = Math.floor(base / 12);
  const m = ((base % 12) + 12) % 12 + 1;
  return { year: y, month: m };
}

/** Validate a "Go to date" year/month input into `{year, month}` or null. */
export function normalizeCalendarMonthInput(yearValue, monthValue) {
  const ys = String(yearValue ?? "").trim();
  const ms = String(monthValue ?? "").trim();
  if (!/^\d{1,4}$/.test(ys) || !/^\d{1,2}$/.test(ms)) return null;
  const year = Number(ys);
  const month = Number(ms);
  if (!Number.isInteger(year) || year < 1 || year > 9999) return null;
  if (!Number.isInteger(month) || month < 1 || month > 12) return null;
  return { year, month };
}

/** Month grid: weeks (minimum five) of `{iso, day, inMonth}` day objects. */
export function monthGrid(year, month, weekStart = 1) {
  const y = Math.trunc(Number(year));
  const m = Math.max(1, Math.min(12, Math.trunc(Number(month)) || 1));
  const ws = Number(weekStart) === 0 ? 0 : 1;
  const firstDow = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const offset = (firstDow - ws + 7) % 7;
  const count = daysInMonth(y, m);
  const weeksCount = Math.max(5, Math.ceil((offset + count) / 7));
  const start = addCalendarDays(formatIsoDate(y, m, 1), -offset);
  const weeks = [];
  let cursor = start;
  for (let w = 0; w < weeksCount; w++) {
    const days = [];
    for (let i = 0; i < 7; i++) {
      const p = isoDateParts(cursor);
      const inMonth = !!p && p.year === y && p.month === m;
      days.push({ iso: cursor, day: p ? p.day : 0, inMonth });
      cursor = addCalendarDays(cursor, 1);
    }
    weeks.push(days);
  }
  return weeks;
}

export function calendarEventsFromRow(row, def, fieldIndex = 0, titleLabel = "title") {
  if (!row || !def) return null;
  const value = rowValue(row, def);
  const parsed = parseCalendarDateValue(value);
  if (!parsed) return null;
  const title = row[titleLabel] ?? row[titleLabel === "title" ? "name" : "title"] ?? "";
  return {
    rowId: row.id == null ? "" : String(row.id),
    row,
    page: row.page || null,
    title: String(title || "").trim() || "Untitled",
    fieldKey: def.key,
    fieldLabel: def.label || def.key,
    fieldIndex,
    start: parsed.start,
    end: parsed.end,
    time: parsed.time,
    isRange: parsed.isRange,
    recurrence: dateConfigForColumn(def).recurrence || null,
    value: value == null ? "" : String(value),
  };
}

/** Build calendar events for all rows and the selected date-field keys. */
export function buildCalendarEvents(rows, defs, selectedKeys) {
  const dateFields = calendarDateFields(defs);
  const selected = new Set((Array.isArray(selectedKeys) ? selectedKeys : []).map(String));
  const fields = dateFields
    .map((def, index) => ({ def, index }))
    .filter(({ def }) => selected.has(def.key));
  const titleDef = (Array.isArray(defs) ? defs : []).find((d) => d && (d.key === "title" || d.key === "name")) || null;
  const titleLabel = titleDef ? (titleDef.label || titleDef.key) : "title";
  const events = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    for (const { def, index } of fields) {
      const ev = calendarEventsFromRow(row, def, index, titleLabel);
      if (ev) events.push(ev);
    }
  }
  return events;
}

/** Events covering an ISO day (inclusive range), sorted all-day first then
 *  by time, title and field label. Recurring events are substituted with the
 *  occurrence that covers the day. */
export function eventsForDay(events, iso) {
  const day = String(iso || "");
  const out = [];
  for (const ev of Array.isArray(events) ? events : []) {
    if (!ev) continue;
    if (ev.recurrence) {
      const occ = recurrenceOccurrenceForDay(ev, day);
      if (!occ) continue;
      out.push({ ...ev, start: occ.start, end: occ.end, recurring: true });
    } else if (ev.start <= day && day <= ev.end) {
      out.push(ev);
    }
  }
  return out.sort((a, b) => {
    const at = a.time || "";
    const bt = b.time || "";
    if (at !== bt) {
      if (!at) return -1;
      if (!bt) return 1;
      return at.localeCompare(bt);
    }
    const titleCmp = String(a.title || "").localeCompare(String(b.title || ""));
    if (titleCmp) return titleCmp;
    return String(a.fieldLabel || "").localeCompare(String(b.fieldLabel || ""));
  });
}

/** Days of a month that contain at least one event, in date order, with the
 *  events expanded (including recurring occurrences) for that day. Used by the
 *  calendar agenda toggle. */
export function agendaDaysForMonth(events, year, month) {
  const list = Array.isArray(events) ? events : [];
  const daysInMonth = new Date(Date.UTC(Math.trunc(Number(year)) || 2000, Math.max(1, Math.min(12, Math.trunc(Number(month)) || 1)), 0)).getUTCDate();
  const out = [];
  for (let day = 1; day <= daysInMonth; day++) {
    const iso = formatIsoDate(Math.trunc(Number(year)) || 2000, Math.max(1, Math.min(12, Math.trunc(Number(month)) || 1)), day);
    const dayEvents = eventsForDay(list, iso);
    if (dayEvents.length) out.push({ iso, day, events: dayEvents });
  }
  return out;
}
