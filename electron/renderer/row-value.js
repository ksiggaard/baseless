// Shared row-value lookup contract for label-keyed `table` rows.
//
// `table` responses key user column values by the column **label** and reserve
// metadata keys (`id`, `page`, `page_icon*`, `page_cover`, `private`). A column
// key may legitimately be `id` (ID property), so helpers must always prefer
// the label when the row owns that property (even when its value is null) and
// only fall back to the key when the label property is absent.

/** @typedef {import("../protocol-types.js").TableRow} TableRow */
/** @typedef {import("../protocol-types.js").RowValueDef} RowValueDef */

/**
 * Read a row value for a column def (or a single string property name).
 * @param {TableRow | Record<string, unknown> | null | undefined} row
 * @param {RowValueDef | string | null | undefined} def
 * @returns {unknown}
 */
export function rowValue(row, def) {
  if (!row || typeof row !== "object") return null;
  if (typeof def === "string") {
    if (!def) return null;
    return Object.prototype.hasOwnProperty.call(row, def) ? row[def] : null;
  }
  if (!def || typeof def !== "object") return null;
  const label = def.label || def.key;
  if (label && Object.prototype.hasOwnProperty.call(row, label)) return row[label];
  if (def.key && Object.prototype.hasOwnProperty.call(row, def.key)) return row[def.key];
  return null;
}
