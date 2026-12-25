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

/** Drop events whose source database id or date-property key is hidden.
 *  `hiddenDateFields` may be a Map sourceId -> Set/array of field keys (or
 *  a plain object with the same shape). */
export function filterOverallCalendarEvents(events, hiddenSourceIds, hiddenDateFields = null) {
  const hidden = hiddenSourceIds && typeof hiddenSourceIds.has === "function"
    ? hiddenSourceIds
    : new Set(Array.isArray(hiddenSourceIds) ? hiddenSourceIds.map(String) : []);
  const fieldMap = new Map();
  const source = hiddenDateFields instanceof Map
    ? hiddenDateFields
    : hiddenDateFields && typeof hiddenDateFields === "object"
      ? new Map(Object.entries(hiddenDateFields))
      : new Map();
  for (const [sourceId, keys] of source) {
    if (!keys) continue;
    const set = keys instanceof Set ? keys : new Set(Array.isArray(keys) ? keys.map(String) : [...keys].map(String));
    if (set.size) fieldMap.set(String(sourceId), new Set([...set].map(String)));
  }
  return (Array.isArray(events) ? events : []).filter((ev) => {
    if (!ev) return false;
    const sourceId = String(ev.sourceTableId || "");
    if (hidden.has(sourceId)) return false;
    const fields = fieldMap.get(sourceId);
    return !(fields && fields.has(String(ev.fieldKey || "")));
  });
}
