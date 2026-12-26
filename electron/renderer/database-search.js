// Pure helpers for the temporary database table/list search filter.

/** Convert one cell value to searchable text. */
export function searchableText(value) {
  if (value == null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return value.map(searchableText).filter(Boolean).join(" ");
  if (typeof value === "object") {
    if (typeof value.title === "string") return value.title;
    try { return JSON.stringify(value) ?? ""; } catch { return String(value); }
  }
  return String(value);
}

/** Filter rows by matching every whitespace-separated search term somewhere
 *  across the supplied visible columns (column keys or labels). Matching is
 *  case-insensitive; empty query returns a copy of all rows. */
export function filterRowsBySearch(rows, defs, visibleColumns, query) {
  const list = Array.isArray(rows) ? rows : [];
  const q = String(query ?? "").trim().toLowerCase();
  if (!q) return list.slice();
  const terms = q.split(/\s+/).filter(Boolean);
  const defList = (Array.isArray(defs) ? defs : []).filter(Boolean);
  const byCol = new Map();
  for (const d of defList) {
    if (d.key) byCol.set(d.key, d);
    if (d.label) byCol.set(d.label, d);
  }
  const columns = (Array.isArray(visibleColumns) ? visibleColumns : []).map((col) => {
    const def = byCol.get(col) || null;
    return { col, def };
  });
  function valueFor(row, col, def) {
    if (!row || typeof row !== "object") return undefined;
    const tries = [];
    if (def) {
      if (def.label) tries.push(def.label);
      if (def.key) tries.push(def.key);
    }
    if (typeof col === "string") tries.push(col);
    for (const label of tries) {
      if (Object.prototype.hasOwnProperty.call(row, label)) return row[label];
    }
    return undefined;
  }
  return list.filter((row) => {
    let hay = "";
    for (const { col, def } of columns) {
      hay += " " + searchableText(valueFor(row, col, def));
    }
    hay = hay.toLowerCase();
    return terms.every((term) => hay.includes(term));
  });
}
