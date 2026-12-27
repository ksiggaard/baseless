// Pure helpers for the formula editor: indentation, type inference and
// context-aware autocomplete (properties, functions, keywords and chained
// methods based on the receiver's inferred type).
import { propTypeForColumn, PROPERTY_TYPES } from "./properties-model.js";
import { FORMULA_FUNCTIONS } from "./formula-highlight.js";

const KEYWORDS = [
  { label: "if", detail: "if(condition, then, else)", insertText: "if()", cursorOffset: 3 },
  { label: "ifs", detail: "ifs(c1, v1, c2, v2, default)", insertText: "ifs()", cursorOffset: 4 },
  { label: "let", detail: "let(name, value, expression)", insertText: "let()", cursorOffset: 4 },
  { label: "lets", detail: "lets(name, value, ..., expression)", insertText: "lets()", cursorOffset: 5 },
  { label: "and", detail: "Logical AND", insertText: "and ", cursorOffset: 4 },
  { label: "or", detail: "Logical OR", insertText: "or ", cursorOffset: 3 },
  { label: "not", detail: "Logical NOT", insertText: "not()", cursorOffset: 4 },
  { label: "true", detail: "Boolean true", insertText: "true", cursorOffset: 4 },
  { label: "false", detail: "Boolean false", insertText: "false", cursorOffset: 5 },
  { label: "current", detail: "Current item inside map/filter/find/some/every", insertText: "current", cursorOffset: 7 },
  { label: "index", detail: "Current index inside list callbacks", insertText: "index", cursorOffset: 5 },
];

const FUNCTION_DETAILS = {
  prop: 'prop("Name") — read a property from the current row',
  empty: "empty(value) — true for null, blank text or an empty list",
  length: "length(value) — number of characters or list items",
  upper: "upper(text) — uppercase text",
  lower: "lower(text) — lowercase text",
  trim: "trim(text) — remove surrounding whitespace",
  substring: "substring(text, start, end?) — slice text",
  contains: "contains(text, part) — substring or list membership test",
  test: "test(text, regex) — regex match test",
  match: "match(text, regex) — list of regex matches",
  replace: "replace(text, pattern, replacement) — replace first match",
  replaceall: "replaceAll(text, pattern, replacement) — replace all matches",
  repeat: "repeat(text, count) — repeat text",
  format: "format(value) — convert a value to display text",
  totext: "toText(value) — convert a value to text",
  tonumber: "toNumber(value) — parse a number",
  add: "add(a, b) — addition",
  subtract: "subtract(a, b) — subtraction",
  multiply: "multiply(a, b) — multiplication",
  divide: "divide(a, b) — division",
  mod: "mod(a, b) — remainder",
  pow: "pow(base, exponent) — power",
  min: "min(a, ...) — smallest number",
  max: "max(a, ...) — largest number",
  sum: "sum(...) — sum numbers or a numeric list",
  mean: "mean(...) — arithmetic average",
  median: "median(...) — middle value",
  abs: "abs(n) — absolute value",
  round: "round(n, digits?) — round to decimals",
  ceil: "ceil(n) — round up",
  floor: "floor(n) — round down",
  sqrt: "sqrt(n) — square root",
  cbrt: "cbrt(n) — cube root",
  exp: "exp(n) — e^n",
  ln: "ln(n) — natural logarithm",
  log10: "log10(n) — base-10 logarithm",
  log2: "log2(n) — base-2 logarithm",
  sign: "sign(n) — -1, 0 or 1",
  now: "now() — current date and time",
  today: "today() — current day",
  parsedate: "parseDate(text) — parse a date string",
  dateadd: "dateAdd(date, amount, unit) — shift a date forward",
  datesubtract: "dateSubtract(date, amount, unit) — shift a date backward",
  datebetween: 'dateBetween(a, b, "day") — whole units from b to a',
  formatdate: "formatDate(date, pattern) — format a date",
  year: "year(date) — year part",
  month: "month(date) — month number",
  date: "date(date) — day of month",
  day: "day(date) — weekday (1=Monday)",
  hour: "hour(date) — hour part",
  minute: "minute(date) — minute part",
  first: "first(list) — first item",
  last: "last(list) — last item",
  at: "at(list, index) — item at index (negative from end)",
  slice: "slice(list, start, end?) — sub-list",
  concat: "concat(...) — concatenate lists/values",
  sort: "sort(list) — sorted copy",
  reverse: "reverse(list) — reversed copy",
  join: "join(list, separator) — join values into text",
  split: "split(text, separator) — split text into a list",
  unique: "unique(list) — remove duplicate values",
  includes: "includes(list, value) — membership test",
  map: "map(list, expression) — transform each item with current/index",
  filter: "filter(list, condition) — keep truthy matches",
  find: "find(list, condition) — first matching item",
  findindex: "findIndex(list, condition) — index of first match or -1",
  some: "some(list, condition) — true if any item matches",
  every: "every(list, condition) — true if every item matches",
  flat: "flat(list) — flatten nested lists",
  style: 'style(value, "bold", "red") — style text output',
  unstyle: "unstyle(value, ...styles) — remove text styles",
  equal: "equal(a, b) — equality test",
  unequal: "unequal(a, b) — inequality test",
};

const METHODS = [
  // Any value
  { name: "format", detail: "format() — convert to display text", returns: "text", types: ["any"] },
  { name: "totext", detail: "toText() — convert to text", returns: "text", types: ["any"] },
  { name: "equal", detail: "equal(value) — equality test", returns: "boolean", types: ["any"] },
  { name: "unequal", detail: "unequal(value) — inequality test", returns: "boolean", types: ["any"] },
  { name: "empty", detail: "empty() — null/blank/empty test", returns: "boolean", types: ["any"] },
  { name: "style", detail: 'style("bold", "red") — style text output', returns: "text", types: ["any"] },
  // Number
  { name: "round", detail: "round(digits?) — round to decimals", returns: "number", types: ["number"] },
  { name: "floor", detail: "floor() — round down", returns: "number", types: ["number"] },
  { name: "ceil", detail: "ceil() — round up", returns: "number", types: ["number"] },
  { name: "abs", detail: "abs() — absolute value", returns: "number", types: ["number"] },
  { name: "sqrt", detail: "sqrt() — square root", returns: "number", types: ["number"] },
  { name: "cbrt", detail: "cbrt() — cube root", returns: "number", types: ["number"] },
  { name: "exp", detail: "exp() — e raised to this number", returns: "number", types: ["number"] },
  { name: "ln", detail: "ln() — natural logarithm", returns: "number", types: ["number"] },
  { name: "log10", detail: "log10() — base-10 logarithm", returns: "number", types: ["number"] },
  { name: "log2", detail: "log2() — base-2 logarithm", returns: "number", types: ["number"] },
  { name: "sign", detail: "sign() — -1, 0 or 1", returns: "number", types: ["number"] },
  { name: "min", detail: "min(value) — smaller of two numbers", returns: "number", types: ["number"] },
  { name: "max", detail: "max(value) — larger of two numbers", returns: "number", types: ["number"] },
  { name: "add", detail: "add(value) — add a number", returns: "number", types: ["number"] },
  { name: "subtract", detail: "subtract(value) — subtract a number", returns: "number", types: ["number"] },
  { name: "multiply", detail: "multiply(value) — multiply by a number", returns: "number", types: ["number"] },
  { name: "divide", detail: "divide(value) — divide by a number", returns: "number", types: ["number"] },
  { name: "mod", detail: "mod(value) — remainder", returns: "number", types: ["number"] },
  { name: "pow", detail: "pow(exponent) — raise to a power", returns: "number", types: ["number"] },
  { name: "tonumber", detail: "toNumber() — parse as a number", returns: "number", types: ["number", "text"] },
  // Text
  { name: "upper", detail: "upper() — uppercase text", returns: "text", types: ["text"] },
  { name: "lower", detail: "lower() — lowercase text", returns: "text", types: ["text"] },
  { name: "trim", detail: "trim() — remove surrounding whitespace", returns: "text", types: ["text"] },
  { name: "substring", detail: "substring(start, end?) — slice text", returns: "text", types: ["text"] },
  { name: "contains", detail: "contains(part) — substring or list membership", returns: "boolean", types: ["text", "list"] },
  { name: "test", detail: "test(regex) — regex match test", returns: "boolean", types: ["text"] },
  { name: "match", detail: "match(regex) — regex matches", returns: "list<text>", types: ["text"] },
  { name: "replace", detail: "replace(pattern, replacement) — replace first match", returns: "text", types: ["text"] },
  { name: "replaceAll", detail: "replaceAll(pattern, replacement) — replace all matches", returns: "text", types: ["text"] },
  { name: "repeat", detail: "repeat(count) — repeat text", returns: "text", types: ["text"] },
  { name: "split", detail: "split(separator) — split into a list", returns: "list<text>", types: ["text"] },
  { name: "length", detail: "length() — character or item count", returns: "number", types: ["text", "list"] },
  // Lists / multi-select / relations
  { name: "first", detail: "first() — first item", returns: "$item", types: ["list"] },
  { name: "last", detail: "last() — last item", returns: "$item", types: ["list"] },
  { name: "at", detail: "at(index) — item at index", returns: "$item", types: ["list"] },
  { name: "slice", detail: "slice(start, end?) — sub-list", returns: "$self", types: ["list"] },
  { name: "concat", detail: "concat(other) — concatenate lists", returns: "list<any>", types: ["list"] },
  { name: "sort", detail: "sort() — sorted copy", returns: "$self", types: ["list"] },
  { name: "reverse", detail: "reverse() — reversed copy", returns: "$self", types: ["list"] },
  { name: "unique", detail: "unique() — remove duplicates", returns: "$self", types: ["list"] },
  { name: "flat", detail: "flat() — flatten nested lists", returns: "list<any>", types: ["list"] },
  { name: "join", detail: "join(separator) — join into text", returns: "text", types: ["list"] },
  { name: "includes", detail: "includes(value) — membership test", returns: "boolean", types: ["list"] },
  { name: "map", detail: "map(expression) — transform each item with current/index", returns: "list<any>", types: ["list"] },
  { name: "filter", detail: "filter(condition) — keep matching items", returns: "$self", types: ["list"] },
  { name: "find", detail: "find(condition) — first matching item", returns: "$item", types: ["list"] },
  { name: "findIndex", detail: "findIndex(condition) — index of first match or -1", returns: "number", types: ["list"] },
  { name: "some", detail: "some(condition) — true if any item matches", returns: "boolean", types: ["list"] },
  { name: "every", detail: "every(condition) — true if all items match", returns: "boolean", types: ["list"] },
  // Dates
  { name: "year", detail: "year() — year part", returns: "number", types: ["date"] },
  { name: "month", detail: "month() — month number", returns: "number", types: ["date"] },
  { name: "date", detail: "date() — day of month", returns: "number", types: ["date"] },
  { name: "day", detail: "day() — weekday (1=Monday)", returns: "number", types: ["date"] },
  { name: "week", detail: "week() — week of year", returns: "number", types: ["date"] },
  { name: "hour", detail: "hour() — hour part", returns: "number", types: ["date"] },
  { name: "minute", detail: "minute() — minute part", returns: "number", types: ["date"] },
  { name: "timestamp", detail: "timestamp() — epoch milliseconds", returns: "number", types: ["date"] },
  { name: "dateAdd", detail: "dateAdd(amount, unit) — shift forward", returns: "date", types: ["date"] },
  { name: "dateSubtract", detail: "dateSubtract(amount, unit) — shift backward", returns: "date", types: ["date"] },
  { name: "dateBetween", detail: "dateBetween(other, unit) — whole units between dates", returns: "number", types: ["date"] },
  { name: "formatDate", detail: "formatDate(pattern) — format this date", returns: "text", types: ["date"] },
  // Booleans
  { name: "not", detail: "not() — logical negation", returns: "boolean", types: ["boolean"] },
  // Relation rows
  { name: "prop", detail: "prop(name) — read a property from this row", returns: "any", types: ["row"] },
];

const IDENT = /[A-Za-z_][A-Za-z0-9_]*/;

function typeLabelForDef(def) {
  const pt = def ? propTypeForColumn(def) : "text";
  return (PROPERTY_TYPES.find((t) => t.id === pt)?.label) || pt;
}

function receiverTypeForDef(def) {
  const pt = def ? propTypeForColumn(def) : "text";
  switch (pt) {
    case "number": return "number";
    case "date":
    case "created_time":
    case "last_edited_time": return "date";
    case "multi_select":
    case "files": return "list<text>";
    case "relation": return "list<row>";
    case "checkbox": return "boolean";
    case "formula":
    case "rollup":
    case "place": return "any";
    case "text":
    case "long_text":
    case "select":
    case "url":
    case "email":
    case "phone":
    case "id": return "text";
    default: return "any";
  }
}

function baseType(type) {
  if (!type) return "any";
  if (type.startsWith("list")) return "list";
  return type;
}

function itemType(type) {
  if (typeof type === "string" && type.startsWith("list<") && type.endsWith(">")) return type.slice(5, -1) || "any";
  if (type === "relation") return "row";
  return "any";
}

function resolveReturnType(returns, receiverType) {
  if (returns === "$item") return itemType(receiverType);
  if (returns === "$self") return receiverType || "any";
  return returns || "any";
}

/** Methods available as `receiver.method(...)` for an inferred receiver type. */
export function methodsForType(type) {
  const base = baseType(type);
  const seen = new Set();
  const out = [];
  for (const m of METHODS) {
    const allowed = m.types.includes(base) || m.types.includes("any");
    if (!allowed) continue;
    if (base === "any" && !m.types.includes("any")) continue;
    if (seen.has(m.name)) continue;
    seen.add(m.name);
    out.push({
      name: m.name,
      detail: m.detail,
      returnType: resolveReturnType(m.returns, type),
    });
  }
  return out;
}

function methodReturnType(name, receiverType) {
  const found = methodsForType(receiverType).find((m) => m.name.toLowerCase() === String(name).toLowerCase());
  if (found) return found.returnType;
  const generic = METHODS.find((m) => m.name.toLowerCase() === String(name).toLowerCase());
  return generic ? resolveReturnType(generic.returns, receiverType) : "any";
}

function functionReturnType(name) {
  const n = String(name || "").toLowerCase();
  const textFns = new Set(["upper", "lower", "trim", "substring", "replace", "replaceall", "repeat", "format", "totext", "join", "formatdate", "name", "email", "id", "prop"]);
  const numFns = new Set(["length", "tonumber", "add", "subtract", "multiply", "divide", "mod", "pow", "min", "max", "sum", "mean", "median", "abs", "round", "ceil", "floor", "sqrt", "cbrt", "exp", "ln", "log10", "log2", "sign", "timestamp", "year", "month", "date", "day", "week", "hour", "minute", "datebetween", "findindex", "at"]);
  const dateFns = new Set(["now", "today", "parsedate", "fromtimestamp", "dateadd", "datesubtract"]);
  const boolFns = new Set(["empty", "contains", "test", "includes", "some", "every", "equal", "unequal"]);
  const listFns = new Set(["split", "match", "map", "filter", "concat", "sort", "reverse", "unique", "flat", "slice"]);
  if (textFns.has(n)) return "text";
  if (numFns.has(n)) return "number";
  if (dateFns.has(n)) return "date";
  if (boolFns.has(n)) return "boolean";
  if (listFns.has(n)) return n === "split" || n === "match" ? "list<text>" : "list<any>";
  return "any";
}

function lastTopLevelDot(expr) {
  let quote = null;
  let depth = 0;
  let last = -1;
  for (let i = 0; i < expr.length; i++) {
    const c = expr[i];
    if (quote) {
      if (c === "\\" && i + 1 < expr.length) { i++; continue; }
      if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'") { quote = c; continue; }
    if (c === "(" || c === "[") depth++;
    else if (c === ")" || c === "]") depth--;
    else if (c === "." && depth === 0) last = i;
  }
  return last;
}

function findMatchingOpenParen(expr, closeIndex) {
  let depth = 0;
  let quote = null;
  for (let i = closeIndex; i >= 0; i--) {
    const c = expr[i];
    if (quote) {
      if (c === "\\") { i--; continue; }
      if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'") { quote = c; continue; }
    if (c === ")") depth++;
    else if (c === "(") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function lookupDef(name, defs) {
  const lower = String(name || "").trim().toLowerCase();
  if (!lower) return null;
  return (Array.isArray(defs) ? defs : []).find((d) =>
    d && ((typeof d.key === "string" && d.key.toLowerCase() === lower)
      || (typeof d.label === "string" && d.label.toLowerCase() === lower))) || null;
}

function parsePropCallName(expr) {
  const m = /^prop\s*\(\s*(["'])(.*?)\1\s*\)$/i.exec(expr.trim());
  if (!m) return null;
  return m[2].split(/\\(.)/g).filter((_, i) => i % 2 === 0).join("");
}

/** Best-effort static type inference for a formula expression fragment. */
export function inferFormulaType(expr, defs = []) {
  const src = String(expr || "").trim();
  if (!src) return "any";
  if (/^-?\d+(\.\d+)?$/.test(src)) return "number";
  if ((src.startsWith('"') && src.endsWith('"')) || (src.startsWith("'") && src.endsWith("'"))) return "text";
  if (src.startsWith("[") && src.endsWith("]")) return "list<any>";
  if (src === "true" || src === "false") return "boolean";
  if (src === "current") return "any";
  if (src === "index") return "number";
  const propName = parsePropCallName(src);
  if (propName != null) {
    if (propName.toLowerCase() === "title" || propName.toLowerCase() === "name") {
      const td = lookupDef("title", defs) || lookupDef("name", defs);
      return td ? receiverTypeForDef(td) : "text";
    }
    const d = lookupDef(propName, defs);
    return d ? receiverTypeForDef(d) : "any";
  }
  if (IDENT.test(src) && new RegExp(`^${IDENT.source}$`).test(src)) {
    if (src.toLowerCase() === "title" || src.toLowerCase() === "name") {
      const td = lookupDef("title", defs) || lookupDef("name", defs);
      if (td) return receiverTypeForDef(td);
      return "text";
    }
    const d = lookupDef(src, defs);
    return d ? receiverTypeForDef(d) : "any";
  }
  // Method/function call at the end: handle only the outer call.
  const trimmed = src;
  if (trimmed.endsWith(")")) {
    const open = findMatchingOpenParen(trimmed, trimmed.length - 1);
    if (open > 0) {
      const callee = trimmed.slice(0, open).trim();
      const dot = lastTopLevelDot(callee);
      if (dot > 0 && /^[A-Za-z_][A-Za-z0-9_]*$/.test(callee.slice(dot + 1).trim())) {
        const receiverExpr = callee.slice(0, dot).trim();
        const methodName = callee.slice(dot + 1).trim();
        const recvType = inferFormulaType(receiverExpr, defs);
        return methodReturnType(methodName, recvType);
      }
      if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(callee)) {
        return functionReturnType(callee);
      }
    }
  }
  return "any";
}

function propertyItems(defs, prefix) {
  const lower = String(prefix || "").toLowerCase();
  const seen = new Set();
  const out = [];
  for (const d of Array.isArray(defs) ? defs : []) {
    if (!d) continue;
    const name = d.label || d.key;
    if (!name) continue;
    const key = String(name).toLowerCase();
    const keyKey = String(d.key || "").toLowerCase();
    if (lower && !key.startsWith(lower) && !keyKey.startsWith(lower)) continue;
    if (seen.has(key)) continue;
    seen.add(key);
    const detail = typeLabelForDef(d);
    const insertText = `prop("${String(name).replace(/"/g, '\\"')}")`;
    out.push({
      label: String(name),
      kind: "property",
      detail,
      insertText,
      cursorOffset: insertText.length,
      typeLabel: detail,
    });
  }
  return out;
}

function functionItems(prefix) {
  const lower = String(prefix || "").toLowerCase();
  return [...FORMULA_FUNCTIONS]
    .filter((name) => !lower || name.toLowerCase().startsWith(lower))
    .sort((a, b) => a.localeCompare(b))
    .map((name) => {
      const insertText = `${name}()`;
      return {
        label: name,
        kind: "function",
        detail: FUNCTION_DETAILS[name.toLowerCase()] || `${name}(...) — formula function`,
        insertText,
        cursorOffset: name.length + 1,
      };
    });
}

function keywordItems(prefix) {
  const lower = String(prefix || "").toLowerCase();
  return KEYWORDS.filter((k) => !lower || k.label.startsWith(lower))
    .map((k) => ({ ...k, kind: "keyword" }));
}

/** Context-aware formula completions for a cursor position. */
export function autocompleteFormula(expression, cursorPos, defs = [], opts = {}) {
  const expr = String(expression ?? "");
  const pos = Math.max(0, Math.min(expr.length, Number.isFinite(cursorPos) ? cursorPos : expr.length));
  const before = expr.slice(0, pos);

  // Inside prop("...") — complete property names without the prop() wrapper.
  const propString = /(?:^|[^\w])prop\s*\(\s*(["'])([^"']*)$/i.exec(before);
  if (propString) {
    const prefix = propString[2];
    const from = pos - prefix.length;
    const items = propertyItems(defs, prefix).map((item) => ({
      ...item,
      insertText: item.label,
      cursorOffset: item.label.length,
    }));
    return { context: { kind: "prop-string" }, from, to: pos, items };
  }

  // After a dot — suggest methods for the inferred receiver type.
  const dotMatch = /\.\s*([A-Za-z_][A-Za-z0-9_]*)?$/.exec(before);
  if (dotMatch) {
    const prefix = dotMatch[1] || "";
    const dotIndex = dotMatch.index;
    const receiverExpr = before.slice(0, dotIndex).trim();
    const receiverType = inferFormulaType(receiverExpr, defs);
    if (receiverExpr) {
      const lower = prefix.toLowerCase();
      const items = methodsForType(receiverType)
        .filter((m) => !lower || m.name.toLowerCase().startsWith(lower))
        .map((m) => {
          const insertText = `${m.name}()`;
          return {
            label: m.name,
            kind: "method",
            detail: m.detail,
            insertText,
            cursorOffset: m.name.length + 1,
            returnType: m.returnType,
          };
        });
      return { context: { kind: "method", receiverType }, from: pos - prefix.length, to: pos, items };
    }
  }

  const m = /([A-Za-z_][A-Za-z0-9_]*)$/.exec(before);
  const prefix = m ? m[1] : "";
  if (!prefix && !opts.explicit) return { context: { kind: "expression" }, from: pos, to: pos, items: [] };
  const from = pos - prefix.length;
  const items = [
    ...propertyItems(defs, prefix),
    ...functionItems(prefix),
    ...keywordItems(prefix),
  ];
  const firstKind = items[0]?.kind || "expression";
  return {
    context: { kind: firstKind === "property" ? "property" : firstKind === "function" ? "function" : "expression" },
    from,
    to: pos,
    items,
  };
}

/** Tab/Shift+Tab: insert spaces at the caret or indent/outdent whole lines. */
export function indentFormula(value, start, end, outdent = false, unit = "  ") {
  const text = String(value ?? "");
  const s0 = Math.max(0, Math.min(text.length, Number.isFinite(start) ? start : 0));
  const e0 = Math.max(0, Math.min(text.length, Number.isFinite(end) ? end : s0));
  const s = Math.min(s0, e0);
  const e = Math.max(s0, e0);
  if (!outdent && s === e) {
    return { value: text.slice(0, s) + unit + text.slice(e), start: s + unit.length, end: s + unit.length };
  }
  const lineStart = text.lastIndexOf("\n", s - 1) + 1;
  const nextNl = text.indexOf("\n", e);
  const lineEnd = nextNl === -1 ? text.length : nextNl;
  const segment = text.slice(lineStart, lineEnd);
  const lines = segment.split("\n");
  const changed = lines.map((line) => {
    if (!outdent) return unit + line;
    if (line.startsWith(unit)) return line.slice(unit.length);
    if (line.startsWith("\t")) return line.slice(1);
    const m = /^ {1,2}/.exec(line);
    return m ? line.slice(m[0].length) : line;
  });
  const nextSegment = changed.join("\n");
  const valueOut = text.slice(0, lineStart) + nextSegment + text.slice(lineEnd);
  if (s === e) {
    const delta = nextSegment.length - segment.length;
    const caret = Math.max(lineStart, s + delta);
    return { value: valueOut, start: caret, end: caret };
  }
  return { value: valueOut, start: lineStart, end: lineStart + nextSegment.length };
}

/** Enter: keep the current line's indentation and add a level inside open groups. */
export function autoIndentEnter(value, start, end, unit = "  ") {
  const text = String(value ?? "");
  const s = Math.max(0, Math.min(text.length, Number.isFinite(start) ? start : 0));
  const e = Math.max(s, Math.min(text.length, Number.isFinite(end) ? end : s));
  const lineStart = text.lastIndexOf("\n", s - 1) + 1;
  const linePrefix = text.slice(lineStart, s);
  const indent = (/^[ \t]*/.exec(linePrefix) || [""])[0];
  const openCount = (linePrefix.match(/[(\[]/g) || []).length;
  const closeCount = (linePrefix.match(/[)\]]/g) || []).length;
  const extra = openCount > closeCount ? unit : "";
  const insert = `\n${indent}${extra}`;
  const out = text.slice(0, s) + insert + text.slice(e);
  const caret = s + insert.length;
  return { value: out, start: caret, end: caret };
}
