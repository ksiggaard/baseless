// Pure schema/row normalization for AI-created databases. Turns a concise
// database request (typed or plain property names plus row objects) into
// create_database/add_column arguments with sensible Baseless property types,
// select options, and number formatting.
import { columnSpecFor, columnKeyFor, OPTION_COLORS } from "./renderer/properties-model.js";

const FIELD_TYPES = new Set(["scalar", "set", "edge_ref", "ordered_list", "rollup", "formula"]);
const VALID_OPTION_COLORS = new Set(OPTION_COLORS);

const TYPE_ALIASES = {
  text: "text", string: "text", plain: "text",
  long_text: "long_text", longtext: "long_text", paragraph: "long_text",
  number: "number", numeric: "number", integer: "number", decimal: "number", currency: "number", money: "number", price: "number",
  select: "select", dropdown: "select", status: "select",
  multi_select: "multi_select", multiselect: "multi_select", tags: "multi_select",
  date: "date", datetime: "date",
  checkbox: "checkbox", bool: "checkbox", boolean: "checkbox",
  url: "url", link: "url", website: "url",
  email: "email",
  phone: "phone",
  person: "person", people: "person",
  files: "files", file: "files",
  place: "place", location: "place",
  relation: "relation", rollup: "rollup", formula: "formula",
  button: "button", action: "button",
};

function inferTypeFromName(name) {
  const s = String(name ?? "").toLowerCase();
  if (/\b(url|link|website|webpage|homepage|product page|review page)\b/.test(s)) return "url";
  if (/\b(email|e-mail)\b/.test(s)) return "email";
  if (/\b(phone number|mobile number|telephone|tel no|tel)\b/.test(s)) return "phone";
  if (/\b(price|cost|msrp|amount|budget|salary|revenue|fee|rating|score|quantity|qty|count|stock|year)\b/.test(s)) return "number";
  if (/\b(date|deadline|due|release date|launch date|released|released at|created|updated)\b/.test(s)) return "date";
  if (/\b(tags|labels|features|categories|genres)\b/.test(s)) return "multi_select";
  if (/\b(brand|maker|manufacturer|company|vendor|status|category|priority|color|colour|os|platform)\b/.test(s)) return "select";
  if (/\b(done|active|available|enabled|in stock|published|boolean)\b/.test(s)) return "checkbox";
  if (/\b(description|notes|summary|details|body)\b/.test(s)) return "long_text";
  return "text";
}

function normalizeType(rawType, fallbackName) {
  const token = String(rawType ?? "").trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (!token) return inferTypeFromName(fallbackName);
  if (token === "title" || token === "name") return "title";
  return TYPE_ALIASES[token] || inferTypeFromName(fallbackName);
}

function stripTrailingPunctuation(s) {
  return String(s ?? "").trim().replace(/[.;:]+$/, "").trim();
}

function parseNumberValue(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "boolean" || value == null) return null;
  let s = String(value).trim();
  if (!s) return null;
  const negative = /^\(.*\)$/.test(s);
  s = s.replace(/[()]/g, "");
  const cleaned = s.replace(/[^\d.,+\-]/g, "");
  if (!cleaned) return null;
  let norm = cleaned;
  if (norm.includes(",") && norm.includes(".")) {
    if (norm.lastIndexOf(",") > norm.lastIndexOf(".")) norm = norm.replace(/\./g, "").replace(",", ".");
    else norm = norm.replace(/,/g, "");
  } else if (norm.includes(",")) {
    if (/^-?\d{1,3}(,\d{3})+$/.test(norm)) norm = norm.replace(/,/g, "");
    else if (/^-?\d+,\d+$/.test(norm)) norm = norm.replace(",", ".");
    else norm = norm.replace(/,/g, "");
  }
  if (negative && !norm.startsWith("-")) norm = `-${norm}`;
  const n = Number(norm);
  return Number.isFinite(n) ? n : null;
}

function normalizeUrlValue(value) {
  let s = String(value ?? "").trim();
  if (!s) return "";
  if (/^www\./i.test(s)) s = `https://${s}`;
  else if (!/^[a-z][a-z0-9+.-]*:/i.test(s) && /^[a-z0-9.-]+\.[a-z]{2,}(?:[/?#].*)?$/i.test(s)) s = `https://${s}`;
  return s;
}

function normalizeOptions(rawOptions, values, multiple = false) {
  const list = [];
  const byName = new Map();
  const add = (rawName, rawColor) => {
    const name = stripTrailingPunctuation(rawName);
    if (!name) return;
    if (byName.has(name)) {
      const existing = byName.get(name);
      if (rawColor && VALID_OPTION_COLORS.has(rawColor) && !existing._explicitColor) {
        existing.color = rawColor;
        existing._explicitColor = true;
      }
      return;
    }
    const color = VALID_OPTION_COLORS.has(rawColor) ? rawColor : OPTION_COLORS[list.length % OPTION_COLORS.length];
    const option = { name, color, _explicitColor: VALID_OPTION_COLORS.has(rawColor) };
    byName.set(name, option);
    list.push(option);
  };
  if (Array.isArray(rawOptions)) {
    for (const o of rawOptions) {
      if (o && typeof o === "object") add(o.name ?? o.label ?? o.value, o.color);
      else add(o);
    }
  }
  for (const val of Array.isArray(values) ? values : []) {
    if (val == null) continue;
    const items = Array.isArray(val) ? val : [val];
    for (const item of items) {
      if (item && typeof item === "object") add(item.name ?? item.label ?? item.value, item.color);
      else add(item);
    }
  }
  return list.map(({ name, color }) => ({ name, color }));
}

function cleanNumberConfig(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out = {};
  if (raw.decimals !== undefined && raw.decimals !== null && raw.decimals !== "") {
    const d = Number(raw.decimals);
    if (Number.isInteger(d) && d >= 0 && d <= 6) out.decimals = d;
  }
  if (typeof raw.thousands === "boolean") out.thousands = raw.thousands;
  if (["plain", "percent", "bar", "donut"].includes(raw.style)) out.style = raw.style;
  if (typeof raw.prefix === "string") out.prefix = raw.prefix;
  if (typeof raw.suffix === "string") out.suffix = raw.suffix;
  if (raw.max !== undefined && raw.max !== null && raw.max !== "") {
    const m = Number(raw.max);
    if (Number.isFinite(m) && m > 0) out.max = m;
  }
  if (Array.isArray(raw.rules)) out.rules = raw.rules;
  return out;
}

function normalizeNumberFormat(raw, values = [], parsed = []) {
  const explicit = cleanNumberConfig(raw);
  const out = {};
  const strings = values.map((v) => (typeof v === "string" ? v.trim() : "")).filter(Boolean);
  if (explicit.prefix === undefined && explicit.suffix === undefined && strings.length) {
    for (const sym of ["$", "€", "£", "¥", "₹", "₩", "₽", "₺", "₪"]) {
      if (strings.every((s) => s.startsWith(sym))) { out.prefix = sym; break; }
      if (strings.every((s) => s.endsWith(sym))) { out.suffix = sym; break; }
    }
  }
  if (explicit.decimals !== undefined) out.decimals = explicit.decimals;
  else if (parsed.some((n) => typeof n === "number" && Math.abs(n - Math.round(n)) > 1e-9)
    || strings.some((s) => /[.,]\d{1,2}\s*[^\d]?$/.test(s) && !/,\d{3}$/.test(s))) out.decimals = 2;
  else out.decimals = 0;
  out.thousands = explicit.thousands !== undefined ? explicit.thousands : true;
  out.style = explicit.style || "plain";
  if (explicit.prefix !== undefined) out.prefix = explicit.prefix;
  if (explicit.suffix !== undefined) out.suffix = explicit.suffix;
  if (explicit.max !== undefined) out.max = explicit.max;
  if (explicit.rules !== undefined) out.rules = explicit.rules;
  return out;
}

function normalizeValue(type, raw, config) {
  if (raw === undefined || raw === null) return undefined;
  switch (type) {
    case "number":
      return parseNumberValue(raw);
    case "url":
      return normalizeUrlValue(raw);
    case "select": {
      const v = Array.isArray(raw) ? raw[0] : raw;
      if (v && typeof v === "object") return String(v.name ?? v.label ?? v.value ?? "").trim();
      return stripTrailingPunctuation(v);
    }
    case "multi_select": {
      const arr = Array.isArray(raw) ? raw : [raw];
      return arr.map((v) => (v && typeof v === "object" ? String(v.name ?? v.label ?? v.value ?? "").trim() : stripTrailingPunctuation(v))).filter(Boolean);
    }
    case "checkbox": {
      if (typeof raw === "boolean") return raw;
      if (typeof raw === "number") return raw !== 0;
      const s = String(raw).trim().toLowerCase();
      if (["true", "yes", "1", "done", "checked", "x", "active"].includes(s)) return true;
      if (["false", "no", "0", "", "none", "inactive"].includes(s)) return false;
      return Boolean(raw);
    }
    case "date":
    case "email":
    case "phone":
    case "person":
    case "text":
    case "long_text":
    case "place":
      return String(raw).trim();
    case "formula":
    case "rollup":
    case "button":
      return undefined;
    default:
      return raw;
  }
}

function isTitleCandidate(raw, index) {
  const typeRaw = String(raw.type ?? raw.prop_type ?? "").trim().toLowerCase();
  const key = String(raw.key ?? "").trim().toLowerCase();
  const label = String(raw.label ?? raw.name ?? raw.key ?? "").trim().toLowerCase();
  if (typeRaw === "title" || typeRaw === "name" || key === "title") return true;
  if (!typeRaw || typeRaw === "text" || typeRaw === "string") {
    if (label === "name" || label === "title") return true;
    if (index === 0 && /^(phone|full|product|book|movie|company|item|device)?\s*name$/.test(label)) return true;
  }
  return false;
}

/** Build a normalized database creation plan (title label, typed columns, normalized rows). */
export function normalizeDatabasePlan(input = {}) {
  const rawRowsInput = Array.isArray(input.rows) ? input.rows.filter((r) => r && typeof r === "object" && !Array.isArray(r)) : [];
  const rawColumnsInput = Array.isArray(input.columns) ? input.columns : [];
  const existingKeys = ["title"];
  let titleColumnLabel = String(input.titleColumnLabel ?? "").trim();
  let titleRaw = null;
  const aliasMap = new Map();
  const columns = [];

  for (let index = 0; index < rawColumnsInput.length; index++) {
    const item = rawColumnsInput[index];
    const raw = typeof item === "string" ? { label: item } : (item && typeof item === "object" && !Array.isArray(item) ? item : null);
    if (!raw) continue;
    const label = String(raw.label ?? raw.name ?? raw.title ?? raw.key ?? "").trim();
    const rawKey = String(raw.key ?? "").trim();
    if (!label && !rawKey) continue;
    if (isTitleCandidate({ ...raw, label, key: rawKey }, index)) {
      if (!titleColumnLabel) titleColumnLabel = label || "Name";
      if (!titleRaw) titleRaw = { raw, label, key: rawKey };
      continue;
    }
    if (titleColumnLabel && (label.toLowerCase() === titleColumnLabel.toLowerCase() || rawKey.toLowerCase() === "title")) continue;
    const type = normalizeType(raw.type ?? raw.prop_type ?? raw.propertyType ?? raw.kind, label || rawKey);
    if (type === "title") {
      if (!titleColumnLabel) titleColumnLabel = label || "Name";
      if (!titleRaw) titleRaw = { raw, label, key: rawKey };
      continue;
    }
    const key = columnKeyFor(rawKey || label, existingKeys);
    existingKeys.push(key);
    const spec = columnSpecFor(type) || columnSpecFor("text");
    let config = { ...(spec.config || {}) };
    if (raw.config && typeof raw.config === "object" && !Array.isArray(raw.config)) config = { ...config, ...raw.config };
    config.prop_type = type;
    const col = {
      key,
      label: label || key,
      type,
      field_type: FIELD_TYPES.has(spec.field_type) ? spec.field_type : "scalar",
      config,
      rawOptions: raw.options ?? (raw.config && typeof raw.config === "object" ? raw.config.options : undefined),
      rawNumber: raw.number ?? (raw.config && typeof raw.config === "object" ? raw.config.number : undefined),
    };
    for (const src of [rawKey, label, raw.name, raw.label, col.key]) {
      const k = String(src ?? "").trim().toLowerCase();
      if (!k) continue;
      aliasMap.set(k, key);
      aliasMap.set(k.replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, ""), key);
    }
    columns.push(col);
  }

  const titleNames = [titleColumnLabel, "title", "name", "phone_name"];
  if (titleRaw) titleNames.push(titleRaw.label, titleRaw.key, titleRaw.raw?.label, titleRaw.raw?.name);
  for (const src of titleNames) {
    const k = String(src ?? "").trim().toLowerCase();
    if (!k) continue;
    aliasMap.set(k, "title");
    aliasMap.set(k.replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, ""), "title");
  }

  const mappedRows = rawRowsInput.map((row) => {
    const mapped = {};
    for (const [rawKey, value] of Object.entries(row)) {
      const lower = String(rawKey).trim().toLowerCase();
      const slug = lower.replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
      const key = aliasMap.get(lower) || aliasMap.get(slug) || columns.find((c) => c.key === slug)?.key || null;
      if (key) mapped[key] = value;
    }
    return mapped;
  });

  for (const col of columns) {
    const values = mappedRows.map((r) => r[col.key]);
    if (col.type === "select" || col.type === "multi_select") {
      col.config.options = normalizeOptions(col.rawOptions, values, col.type === "multi_select");
    } else if (col.type === "number") {
      const parsed = values.map(parseNumberValue);
      col.config.number = normalizeNumberFormat(col.rawNumber, values, parsed);
    }
    delete col.rawOptions;
    delete col.rawNumber;
  }

  const rows = [];
  for (const mapped of mappedRows) {
    const out = {};
    const title = String(mapped.title ?? "").trim();
    if (title) out.title = title;
    for (const col of columns) {
      const value = normalizeValue(col.type, mapped[col.key], col.config);
      if (value === undefined || value === null || value === "") continue;
      if (Array.isArray(value) && value.length === 0) continue;
      out[col.key] = value;
    }
    if (out.title || Object.keys(out).length) rows.push(out);
  }

  return {
    titleColumnLabel: titleColumnLabel || "",
    columns: columns.map((c) => ({ key: c.key, label: c.label, type: c.type, field_type: c.field_type, config: c.config })),
    rows,
  };
}

/** Normalize add_column arguments: derive field_type/config/options/number format from a property type. */
export function normalizeAddColumnArgs(args = {}) {
  const a = args && typeof args === "object" ? { ...args } : {};
  const label = String(a.label ?? a.name ?? a.key ?? "").trim();
  const rawKey = String(a.key ?? "").trim();
  const key = rawKey || columnKeyFor(label, ["title"]);
  const rawType = a.prop_type ?? a.type ?? a.propertyType ?? a.config?.prop_type ?? "";
  let type = normalizeType(rawType, label || key);
  if (type === "title") type = "text";
  const spec = columnSpecFor(type) || columnSpecFor("text");
  let config = { ...(spec.config || {}) };
  if (a.config && typeof a.config === "object" && !Array.isArray(a.config)) config = { ...config, ...a.config };
  config.prop_type = type;
  if (type === "select" || type === "multi_select") {
    config.options = normalizeOptions(a.options ?? config.options ?? [], []);
  }
  if (type === "number") {
    config.number = normalizeNumberFormat(a.number ?? config.number, [], []);
  }
  const out = {
    ...a,
    key,
    field_type: FIELD_TYPES.has(a.field_type) ? a.field_type : (FIELD_TYPES.has(spec.field_type) ? spec.field_type : "scalar"),
    config,
  };
  if (label) out.label = label;
  else delete out.label;
  delete out.prop_type;
  delete out.type;
  delete out.propertyType;
  delete out.options;
  delete out.number;
  return out;
}
