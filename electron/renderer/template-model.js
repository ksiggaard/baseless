// Pure helpers for database page templates (the database table payload carries
// `templates: [{id, name, title, default, properties}]`).
export function tableTemplates(data) {
  return Array.isArray(data?.templates) ? data.templates : [];
}

export function defaultTemplate(data) {
  return tableTemplates(data).find((t) => t && t.default === true) || null;
}

/** Build `add_row` args. templateId is omitted for the default template, ""
 *  for a blank row, or a template id. */
export function newRowArgs(tableId, fields = {}, templateId = undefined) {
  const args = { tableId, fields: fields || {} };
  if (templateId !== undefined) args.templateId = templateId;
  return args;
}

/** Short human summary of a template's preset properties for the manager. */
export function templateSummary(tpl, defs = []) {
  const keys = Object.keys(tpl?.properties || {});
  if (!keys.length) return "No preset properties";
  const label = (key) => {
    const def = (defs || []).find((d) => d && d.key === key);
    if (def && (def.label || def.key)) return def.label || def.key;
    return String(key).replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  };
  return `Presets: ${keys.map(label).join(", ")}`;
}
