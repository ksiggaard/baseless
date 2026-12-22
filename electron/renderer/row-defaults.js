// Infer new-row cell values so a row created in a filtered or grouped view
// matches that view/group. Pure so node:test can cover the rules.
import { propTypeForColumn } from "./properties-model.js";
import { normalizeFilter, filterIsEmpty, normalizeGroupBy } from "./filter-model.js";

const UNSUPPORTED = new Set([
  "formula", "rollup", "created_time", "last_edited_time", "date",
  "relation", "place", "files",
]);

function defForKey(defs, key) {
  return (Array.isArray(defs) ? defs : []).find((d) => d && d.key === key) || null;
}

function optionNames(def) {
  const opts = def && def.config && Array.isArray(def.config.options) ? def.config.options : [];
  return opts.map((o) => (typeof o === "string" ? o : o && o.name)).filter((x) => typeof x === "string" && x);
}

function boolValue(v) {
  if (typeof v === "boolean") return v;
  if (typeof v === "number") return v !== 0;
  if (typeof v === "string") {
    const t = v.trim().toLowerCase();
    if (t === "true" || t === "checked" || t === "yes" || t === "1") return true;
    if (t === "false" || t === "unchecked" || t === "no" || t === "0") return false;
  }
  return null;
}

function textValue(v) {
  if (v === null || v === undefined) return "";
  if (Array.isArray(v)) return v.map(textValue).filter(Boolean).join(", ");
  return String(v);
}

function targetList(v) {
  if (Array.isArray(v)) return v.map((x) => textValue(x)).filter((x) => x !== "");
  return textValue(v).split(",").map((s) => s.trim()).filter(Boolean);
}

function numberStep(def, n) {
  const d = def && def.config && def.config.number ? def.config.number.decimals : null;
  if (Number.isInteger(d) && d >= 0) return 10 ** -d;
  return Number.isInteger(n) ? 1 : 0.01;
}

function inferRuleDefault(rule, defs) {
  if (!rule || typeof rule !== "object" || Array.isArray(rule)) return null;
  const key = typeof rule.field === "string" ? rule.field : "";
  if (!key) return null;
  const def = defForKey(defs, key);
  if (!def) return null;
  const pt = propTypeForColumn(def);
  if (UNSUPPORTED.has(pt)) return null;
  const op = rule.op || "=";
  const raw = rule.value;
  const str = textValue(raw).trim();
  const options = optionNames(def);

  if (pt === "checkbox") {
    if (op !== "=" && op !== "!=") return null;
    const b = boolValue(raw);
    if (b === null) return null;
    return { [key]: op === "=" ? b : !b };
  }

  if (pt === "select") {
    if (op === "=" || op === "contains") return str ? { [key]: str } : null;
    if (op === "in" || op === "not_in") {
      const list = targetList(raw);
      if (op === "in") return list.length ? { [key]: list[0] } : null;
      const pick = options.find((o) => !list.includes(o));
      return pick !== undefined ? { [key]: pick } : null;
    }
    if (op === "!=") {
      const pick = options.find((o) => o !== str);
      return pick !== undefined ? { [key]: pick } : null;
    }
    if (op === "is_not_empty") return options.length ? { [key]: options[0] } : null;
    return null;
  }

  if (pt === "multi_select") {
    if (op === "=" || op === "contains") return str ? { [key]: [str] } : null;
    if (op === "in") {
      const list = targetList(raw);
      return list.length ? { [key]: list } : null;
    }
    if (op === "!=" || op === "not_contains" || op === "not_in") {
      const blocked = targetList(raw);
      const pick = options.find((o) => (op === "not_contains"
        ? !blocked.some((b) => o.toLowerCase().includes(b.toLowerCase()))
        : !blocked.includes(o)));
      return pick !== undefined ? { [key]: [pick] } : null;
    }
    if (op === "is_not_empty") return options.length ? { [key]: [options[0]] } : null;
    return null;
  }

  if (pt === "number") {
    if (raw === "" || raw === null || raw === undefined) return null;
    const n = Number(raw);
    if (!Number.isFinite(n)) return null;
    if (op === "=" || op === ">=" || op === "<=") return { [key]: n };
    if (op === ">") return { [key]: n + numberStep(def, n) };
    if (op === "<") return { [key]: n - numberStep(def, n) };
    if (op === "!=") return { [key]: n === 0 ? 1 : 0 };
    if (op === "is_not_empty") return { [key]: 0 };
    return null;
  }

  if (pt === "text" || pt === "person" || pt === "email" || pt === "url" || pt === "phone" || pt === "long_text") {
    if (op === "=" || op === "contains" || op === "starts_with" || op === "ends_with") {
      return str ? { [key]: str } : null;
    }
    return null;
  }

  return null;
}

function mergeFields(a, b) {
  const out = { ...a };
  for (const [k, v] of Object.entries(b || {})) {
    if (!(k in out)) out[k] = v;
    else if (Array.isArray(out[k]) && Array.isArray(v)) {
      out[k] = [...new Set([...out[k], ...v])];
    }
  }
  return out;
}

function inferFilterNode(node, defs) {
  if (!node || typeof node !== "object" || !Array.isArray(node.children)) return {};
  const results = [];
  for (const child of node.children) {
    if (!child || typeof child !== "object") continue;
    const fields = Array.isArray(child.children)
      ? inferFilterNode(child, defs)
      : inferRuleDefault(child, defs);
    if (fields && Object.keys(fields).length) results.push(fields);
  }
  if (!results.length) return {};
  if (node.combinator === "or") return results[0];
  return results.reduce((acc, f) => mergeFields(acc, f), {});
}

export function inferFilterDefaults(filter, defs) {
  if (!filter || filterIsEmpty(filter)) return {};
  return inferFilterNode(normalizeFilter(filter), defs);
}

export function inferGroupDefaults(groupBy, group, defs) {
  const g = normalizeGroupBy(groupBy);
  if (!g || !group || typeof group !== "object") return {};
  if (group.key === null || group.key === undefined) return {};
  const def = defForKey(defs, g.field);
  if (!def) return {};
  const pt = propTypeForColumn(def);
  if (UNSUPPORTED.has(pt)) return {};
  const label = group.label !== undefined && group.label !== null ? group.label : group.key;
  if (pt === "checkbox") {
    const b = boolValue(group.key) ?? boolValue(group.label);
    return b === null ? {} : { [g.field]: b };
  }
  if (pt === "number") {
    const n = Number(group.key);
    return Number.isFinite(n) ? { [g.field]: n } : {};
  }
  if (pt === "multi_select") return { [g.field]: [textValue(label)] };
  if (pt === "select" || pt === "text" || pt === "person" || pt === "email" || pt === "url" || pt === "phone" || pt === "long_text") {
    return { [g.field]: textValue(label) };
  }
  return {};
}

export function inferNewRowFields({
  filter = null,
  groupBy = null,
  group = null,
  defs = [],
  fields = {},
} = {}) {
  const explicit = fields && typeof fields === "object" && !Array.isArray(fields) ? { ...fields } : {};
  const filterDefaults = inferFilterDefaults(filter, defs);
  const groupDefaults = inferGroupDefaults(groupBy, group, defs);
  return { ...explicit, ...filterDefaults, ...groupDefaults };
}
