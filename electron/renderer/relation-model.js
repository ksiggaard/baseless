// Pure model for database relation columns (edge_ref + config.relation).
// Config shape: { prop_type: "relation", relation: { target_table,
// cardinality: "one"|"many", paired_column } }.
import { rowValue } from "./row-value.js";

/**
 * Normalise a column def's relation config.
 * Returns null for columns that are not relations; otherwise
 * `{ target_table: string|null, cardinality: "one"|"many", paired_column: string|null }`.
 * @param {import("../protocol-types.js").ColumnDef | null | undefined} def
 * @returns {{ target_table: string | null, cardinality: "one" | "many", paired_column: string | null, display_properties: string[], filter: Record<string, unknown> | null } | null}
 */
export function relationConfig(def) {
  if (!def || typeof def !== "object") return null;
  /** @type {Record<string, any>} */
  const cfg = def.config && typeof def.config === "object" ? /** @type {Record<string, any>} */ (def.config) : {};
  const ftype = def.field_type || "scalar";
  const hasRelationBlock = !!(cfg.relation && typeof cfg.relation === "object");
  if (ftype !== "edge_ref" && cfg.prop_type !== "relation") return null;
  if (ftype !== "edge_ref") return null;
  if (cfg.prop_type !== "relation" && !hasRelationBlock) return null;
  const rel = hasRelationBlock ? cfg.relation : {};
  const target = typeof rel.target_table === "string" && rel.target_table ? rel.target_table : null;
  const cardinality = rel.cardinality === "one" ? "one" : "many";
  const paired = typeof rel.paired_column === "string" && rel.paired_column ? rel.paired_column : null;
  // Picker display: target column keys shown next to each candidate title.
  const display = Array.isArray(rel.display_properties)
    ? rel.display_properties.filter((/** @type {unknown} */ k) => typeof k === "string" && k.trim())
    : [];
  // Picker filter: a filter tree over the target table's columns (same shape
  // as view filters) limiting which targets can be picked.
  const filter = rel.filter && typeof rel.filter === "object" && !Array.isArray(rel.filter) ? rel.filter : null;
  return { target_table: target, cardinality, paired_column: paired, display_properties: display, filter };
}

/**
 * One-line text for a candidate property value in the relation picker:
 * booleans as "Yes"/"No", arrays comma-joined, empty as "" (skipped).
 * @param {unknown} value
 * @returns {string}
 */
export function relationDisplayValue(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) return value.map((v) => (typeof v === "object" && v !== null && "title" in v ? String(v.title) : String(v))).filter(Boolean).join(", ");
  if (typeof value === "object") {
    const obj = /** @type {Record<string, any>} */ (value);
    return obj.title != null ? String(obj.title) : (obj.text != null ? String(obj.text) : JSON.stringify(value));
  }
  return String(value);
}

/**
 * Filter ref candidates (refs rows: { entity_id, kind, table_id, title }) to
 * the relation's target database. Without a target table (legacy relation)
 * every candidate is offered.
 * @param {any[] | null | undefined} candidates
 * @param {{ target_table?: string | null } | null | undefined} config
 * @returns {any[]}
 */
export function relationTargets(candidates, config) {
  const list = Array.isArray(candidates) ? candidates : [];
  if (!config || !config.target_table) return list.slice();
  return list.filter((c) => c && c.kind === "row" && c.table_id === config.target_table);
}

/**
 * The member-id array to send for a relation cell after an edit:
 * dedupe (keeping first-seen order) and clamp a one-cardinality column to a
 * single id.
 * @param {unknown} _currentIds
 * @param {unknown[] | null | undefined} nextIds
 * @param {string} cardinality
 * @returns {string[]}
 */
export function relationSetValue(_currentIds, nextIds, cardinality) {
  /** @type {string[]} */
  const out = [];
  for (const id of Array.isArray(nextIds) ? nextIds : []) {
    const s = String(id);
    if (s && !out.includes(s)) out.push(s);
  }
  return cardinality === "one" ? out.slice(0, 1) : out;
}

/**
 * Extra property values of relation targets, keyed by target row id:
 * `{ [rowId]: [{ key, label, text }] }`. `defs` = target column_defs,
 * `rows` = target rows keyed by column label, `displayProperties` = target
 * column keys to show (title column excluded — it is already the title).
 * Empty values are skipped.
 * @param {import("../protocol-types.js").ColumnDef[] | null | undefined} defs
 * @param {import("../protocol-types.js").TableRow[] | null | undefined} rows
 * @param {string[] | null | undefined} displayProperties
 * @param {unknown[] | null} [ids]
 * @returns {Record<string, Array<{ key: string; label: string; text: string }>>}
 */
export function relationExtras(defs, rows, displayProperties, ids = null) {
  const props = Array.isArray(displayProperties) ? displayProperties.filter((k) => typeof k === "string" && k) : [];
  const list = Array.isArray(defs) ? defs : [];
  /** @param {import("../protocol-types.js").ColumnDef | null | undefined} d */
  const isTitle = (d) => !!d && (d.key === "title" || d.key === "name");
  const extraDefs = props
    .map((k) => list.find((d) => d && d.key === k))
    .filter(/** @returns {d is import("../protocol-types.js").ColumnDef} */ (d) => !!d && !isTitle(d));
  /** @type {Record<string, Array<{ key: string; label: string; text: string }>>} */
  const byId = {};
  if (extraDefs.length === 0) return byId;
  const wanted = Array.isArray(ids) ? new Set(ids.map(String)) : null;
  for (const row of Array.isArray(rows) ? rows : []) {
    const id = row && row.id != null ? String(row.id) : "";
    if (!id || (wanted && !wanted.has(id))) continue;
    /** @type {Array<{ key: string; label: string; text: string }>} */
    const extras = [];
    for (const d of extraDefs) {
      const label = d.label || d.key;
      const raw = rowValue(row, d);
      const text = relationDisplayValue(raw);
      if (text !== "") extras.push({ key: d.key, label, text });
    }
    byId[id] = extras;
  }
  return byId;
}

