// Pure helpers for the top-level Overall calendar: combine date/datetime/range
// fields across every database in the workspace into one event stream.
import { calendarDateFields, buildCalendarEvents } from "./calendar-model.js";

/** Databases that contribute at least one calendar date field, in input order. */
export function overallCalendarSources(tables) {
  const out = [];
  for (const table of Array.isArray(tables) ? tables : []) {
    if (!table || typeof table !== "object") continue;
    const defs = Array.isArray(table.defs) ? table.defs : [];
    const dateFields = calendarDateFields(defs);
    if (!dateFields.length) continue;
    out.push({
      id: String(table.id || ""),
      name: String(table.name || table.id || "Database"),
      defs,
      rows: Array.isArray(table.rows) ? table.rows : [],
      dateFields,
    });
  }
  return out;
}

/** Build events from every source, tagging each with its database identity. */
export function buildOverallCalendarEvents(sources) {
  const out = [];
  const list = Array.isArray(sources) ? sources : [];
  list.forEach((src, sourceIndex) => {
    if (!src) return;
    const defs = Array.isArray(src.defs) ? src.defs : [];
    const keys = calendarDateFields(defs).map((d) => d.key);
    if (!keys.length) return;
    const events = buildCalendarEvents(src.rows || [], defs, keys);
    for (const ev of events) {
      out.push({
        ...ev,
        sourceIndex,
        sourceTableId: String(src.id || ""),
        sourceTableName: String(src.name || src.id || "Database"),
      });
    }
  });
  return out;
}

/** Drop events whose source database id is hidden in the calendar filters. */
export function filterOverallCalendarEvents(events, hiddenSourceIds) {
  const hidden = hiddenSourceIds && typeof hiddenSourceIds.has === "function"
    ? hiddenSourceIds
    : new Set(Array.isArray(hiddenSourceIds) ? hiddenSourceIds.map(String) : []);
  return (Array.isArray(events) ? events : []).filter((ev) => ev && !hidden.has(String(ev.sourceTableId || "")));
}
