// Pure model for database rollup columns (field_type "rollup" or a
// config.rollup block on a legacy scalar column).
// Config shape: { prop_type: "rollup", rollup: { relation, direction?,
// target_field?, aggregate? (default "list"), display? ("inline"|"lines") } }.

const AGGREGATES = ["list", "count", "sum", "min", "max", "avg"];

/**
 * Normalise a column def's rollup config; null when the column is not a rollup.
 */
export function rollupConfig(def) {
  if (!def || typeof def !== "object") return null;
  const cfg = def.config && typeof def.config === "object" ? def.config : {};
  const r = cfg.rollup;
  if (!r || typeof r !== "object" || Array.isArray(r)) return null;
  const direction = r.direction === "forward" || r.direction === "inbound" ? r.direction : null;
  const aggregate = AGGREGATES.includes(r.aggregate) ? r.aggregate : "list";
  const display = r.display === "lines" ? "lines" : "inline";
  const target = typeof r.target_field === "string" && r.target_field ? r.target_field : null;
  return { relation: typeof r.relation === "string" ? r.relation : "", direction, target_field: target, aggregate, display };
}

/**
 * Rollup source options for the picker, built from the `tables` payload
 * (`[{id, name, columns: column_defs[]}]`):
 *  - forward: edge_ref columns on `tableId` (targetTable = their
 *    config.relation.target_table or null);
 *  - inbound: edge_ref columns on other tables whose
 *    config.relation.target_table === tableId.
 */
export function rollupSources(tableId, tables) {
  const list = Array.isArray(tables) ? tables : [];
  const out = [];
  const seen = new Set();
  const push = (s) => {
    const k = `${s.direction}:${s.tableId}:${s.key}`;
    if (seen.has(k)) return;
    seen.add(k);
    out.push(s);
  };
  for (const t of list) {
    if (!t || !Array.isArray(t.columns)) continue;
    for (const c of t.columns) {
      if (!c || c.field_type !== "edge_ref") continue;
      const rel = c.config && c.config.relation && typeof c.config.relation === "object" ? c.config.relation : null;
      const target = rel && typeof rel.target_table === "string" && rel.target_table ? rel.target_table : null;
      if (t.id === tableId) {
        // A forward source needs a configured target database to read from.
        if (!target) continue;
        push({ key: c.key, label: c.label || c.key, direction: "forward", targetTable: target, tableId: t.id, tableName: t.name || "" });
      } else if (target === tableId) {
        push({ key: c.key, label: c.label || c.key, direction: "inbound", targetTable: t.id, tableId: t.id, tableName: t.name || "" });
      }
    }
  }
  return out;
}

/**
 * Columns available as the "property to get" for a rollup source: the
 * related table's columns (forward: the relation's target table; inbound:
 * the table owning the relation column).
 */
export function rollupFieldOptions(source, tables) {
  if (!source) return [];
  const list = Array.isArray(tables) ? tables : [];
  const relatedId = source.direction === "inbound" ? source.tableId : source.targetTable;
  const t = list.find((x) => x && x.id === relatedId);
  if (!t || !Array.isArray(t.columns)) return [];
  return t.columns.map((c) => ({ key: c.key, label: c.label || c.key, field_type: c.field_type || "scalar" }));
}

/**
 * The number format (`config.number`) for a numeric rollup column, or null
 * when the rollup is a text list or has no explicit number format.
 */
export function rollupNumberFormat(def) {
  const rc = rollupConfig(def);
  if (!rc || rc.aggregate === "list") return null;
  const num = def && def.config && def.config.number;
  return num && typeof num === "object" && !Array.isArray(num) ? num : null;
}

/**
 * Display a computed rollup value: `{ text, lines }`.
 * Lists join with ", " (inline) or "\n" (lines); scalars are one line;
 * null / [] are empty; 0 is "0".
 */
export function formatRollupValue(value, config) {
  if (value == null) return { text: "", lines: [] };
  const display = config && config.display === "lines" ? "lines" : "inline";
  if (Array.isArray(value)) {
    const lines = value.filter((v) => v != null).map((v) => (typeof v === "object" ? JSON.stringify(v) : String(v)));
    if (lines.length === 0) return { text: "", lines: [] };
    return { text: lines.join(display === "lines" ? "\n" : ", "), lines };
  }
  const s = typeof value === "object" ? JSON.stringify(value) : String(value);
  return s === "" ? { text: "", lines: [] } : { text: s, lines: [s] };
}
