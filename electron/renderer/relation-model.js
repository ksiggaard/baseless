// Pure model for database relation columns (edge_ref + config.relation).
// Config shape: { prop_type: "relation", relation: { target_table,
// cardinality: "one"|"many", paired_column } }.

/**
 * Normalise a column def's relation config.
 * Returns null for columns that are not relations; otherwise
 * `{ target_table: string|null, cardinality: "one"|"many", paired_column: string|null }`.
 */
export function relationConfig(def) {
  if (!def || typeof def !== "object") return null;
  const cfg = def.config && typeof def.config === "object" ? def.config : {};
  const ftype = def.field_type || "scalar";
  const hasRelationBlock = !!(cfg.relation && typeof cfg.relation === "object");
  if (ftype !== "edge_ref" && cfg.prop_type !== "relation") return null;
  if (ftype !== "edge_ref") return null;
  if (cfg.prop_type !== "relation" && !hasRelationBlock) return null;
  const rel = hasRelationBlock ? cfg.relation : {};
  const target = typeof rel.target_table === "string" && rel.target_table ? rel.target_table : null;
  const cardinality = rel.cardinality === "one" ? "one" : "many";
  const paired = typeof rel.paired_column === "string" && rel.paired_column ? rel.paired_column : null;
  return { target_table: target, cardinality, paired_column: paired };
}

/**
 * Filter ref candidates (refs rows: { entity_id, kind, table_id, title }) to
 * the relation's target database. Without a target table (legacy relation)
 * every candidate is offered.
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
 */
export function relationSetValue(_currentIds, nextIds, cardinality) {
  const out = [];
  for (const id of Array.isArray(nextIds) ? nextIds : []) {
    const s = String(id);
    if (s && !out.includes(s)) out.push(s);
  }
  return cardinality === "one" ? out.slice(0, 1) : out;
}
