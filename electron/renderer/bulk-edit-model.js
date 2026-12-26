// Pure helpers for the database selection bulk property editor.
import { propTypeForColumn, parsePropertyValue, dateConfigForColumn } from "./properties-model.js";
import { parseCalendarDateValue } from "./calendar-model.js";
import { isTitleColumnDef } from "./filter-model.js";

const EXCLUDED_TYPES = new Set([
  "formula", "rollup", "created_time", "last_edited_time",
  "relation", "files", "place",
]);

/** Columns that can be edited in bulk on selected rows, in column order. */
export function bulkEditableColumns(defs) {
  return (Array.isArray(defs) ? defs : []).filter((d) => {
    if (!d || !d.key || isTitleColumnDef(d)) return false;
    return !EXCLUDED_TYPES.has(propTypeForColumn(d));
  });
}

function emptyToNull(v) {
  return v == null || (typeof v === "string" && v.trim() === "") ? null : v;
}

function parseListValue(raw) {
  const vals = Array.isArray(raw) ? raw : String(raw ?? "").split(/[,;\n]/);
  const out = [];
  for (const x of vals) {
    if (x == null) continue;
    const s = String(x).trim();
    if (s && !out.includes(s)) out.push(s);
  }
  return out.length ? out : null;
}

/** Parse/validate one bulk-editor value for a column definition.
 *  Returns `{ok: true, value}` where value is ready for set_cell (or null to
 *  clear), or `{ok: false, error}`. */
export function bulkParseValue(def, raw) {
  if (!def) return { ok: false, error: "Property not found." };
  const ptype = propTypeForColumn(def);
  if (EXCLUDED_TYPES.has(ptype)) return { ok: false, error: "This property cannot be bulk edited." };

  if (ptype === "number") {
    const res = parsePropertyValue("number", raw == null ? "" : raw);
    if (!res.ok) return { ok: false, error: res.error || "Enter a number." };
    return { ok: true, value: res.value == null || raw === "" ? null : res.value };
  }
  if (ptype === "url" || ptype === "email") {
    const text = String(raw ?? "").trim();
    if (!text) return { ok: true, value: null };
    const res = parsePropertyValue(ptype, text);
    if (!res.ok) return { ok: false, error: res.error || `Enter a valid ${ptype}.` };
    return { ok: true, value: res.value };
  }
  if (ptype === "checkbox") {
    const text = typeof raw === "boolean" ? raw : String(raw ?? "").trim().toLowerCase();
    return { ok: true, value: text === true || ["true", "1", "yes", "checked", "on"].includes(text) };
  }
  if (ptype === "multi_select" || ptype === "person") {
    return { ok: true, value: parseListValue(raw) };
  }
  if (ptype === "select") {
    const text = String(raw ?? "").trim();
    return { ok: true, value: text ? text : null };
  }
  if (ptype === "date") {
    const text = String(raw ?? "").trim();
    if (!text) return { ok: true, value: null };
    const fmt = (dateConfigForColumn(def) || {}).format || "date";
    const parsed = parseCalendarDateValue(text);
    if (!parsed) {
      const hint = fmt === "range" ? "YYYY-MM-DD/YYYY-MM-DD" : fmt === "datetime" ? "YYYY-MM-DDTHH:MM" : "YYYY-MM-DD";
      return { ok: false, error: `Use ${hint}.` };
    }
    if (fmt === "range") {
      if (!text.includes("/") || !parsed.isRange) return { ok: false, error: "Use YYYY-MM-DD/YYYY-MM-DD." };
      return { ok: true, value: text };
    }
    if (fmt === "datetime") {
      if (!parsed.time || !/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(text)) {
        return { ok: false, error: "Use YYYY-MM-DDTHH:MM." };
      }
      return { ok: true, value: text.replace(" ", "T") };
    }
    if (parsed.isRange || parsed.time) return { ok: false, error: "Use YYYY-MM-DD." };
    return { ok: true, value: parsed.start };
  }
  if (["text", "long_text", "phone"].includes(ptype)) {
    const text = String(raw ?? "").trim();
    return { ok: true, value: text ? text : null };
  }
  const res = parsePropertyValue(ptype, raw);
  if (!res.ok) return { ok: false, error: res.error || "Invalid value." };
  return { ok: true, value: emptyToNull(res.value) };
}
