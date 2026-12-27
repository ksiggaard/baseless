// Pure helpers for rendering formula values that return row references
// (`{$row: {id, table_id, title}}`) or lists containing them.

/** Normalise one structured row reference; null for anything else. */
export function formulaRowRef(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value.$row;
  if (!r || typeof r !== "object" || Array.isArray(r)) return null;
  const id = typeof r.id === "string" ? r.id : "";
  const title = typeof r.title === "string" && r.title ? r.title : id;
  if (!id && !title) return null;
  const tableId = typeof r.table_id === "string" ? r.table_id : "";
  return { id, table_id: tableId, title };
}

/** True when a formula value is a row ref or a list containing row refs. */
export function formulaHasRowRef(value) {
  if (formulaRowRef(value)) return true;
  return Array.isArray(value) && value.some((item) => !!formulaRowRef(item));
}

/** Ordered render items for a formula value: refs become chips, other values
 *  keep their normal scalar rendering. `null`/empty entries are skipped. */
export function formulaValueItems(value) {
  if (value == null) return [];
  const list = Array.isArray(value) ? value : [value];
  const out = [];
  for (const item of list) {
    if (item == null || item === "") continue;
    const ref = formulaRowRef(item);
    if (ref) out.push({ kind: "ref", ref });
    else out.push({ kind: "value", value: item });
  }
  return out;
}

/** Plain-text display fallback for formula values with row refs/lists. */
export function formulaDisplayText(value) {
  if (value == null || value === "") return "";
  const items = formulaValueItems(value);
  if (!items.length) return "";
  return items.map((item) => {
    if (item.kind === "ref") return item.ref.title;
    const v = item.value;
    if (typeof v === "object") return v.text != null ? String(v.text) : v.title != null ? String(v.title) : JSON.stringify(v);
    if (typeof v === "boolean") return v ? "✓" : "—";
    return String(v);
  }).join(", ");
}
