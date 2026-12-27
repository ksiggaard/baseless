// Lightweight syntax highlighter for the formula editor (ADR-0019).
// Formulas are a small expression language, so a tiny tokenizer gives exact
// property-aware highlighting without bundling a full language grammar.

export const FORMULA_KEYWORDS = new Set([
  "if", "ifs", "let", "lets", "and", "or", "not", "true", "false", "current", "index",
]);

export const FORMULA_FUNCTIONS = new Set([
  "prop", "empty", "length", "upper", "lower", "trim", "substring", "contains", "test", "match",
  "replace", "replaceall", "repeat", "format", "totext", "tonumber", "add", "subtract", "multiply",
  "divide", "mod", "pow", "min", "max", "sum", "mean", "median", "abs", "round", "ceil", "floor",
  "sqrt", "cbrt", "exp", "ln", "log10", "log2", "sign", "pi", "e", "now", "today", "parsedate",
  "timestamp", "fromtimestamp", "year", "month", "date", "hour", "minute", "day", "week", "dateadd",
  "datesubtract", "datebetween", "formatdate", "at", "first", "last", "slice", "concat", "sort",
  "reverse", "join", "split", "unique", "includes", "flat", "map", "filter", "find", "findindex",
  "some", "every", "equal", "unequal", "style", "unstyle", "name", "email", "id",
]);

export const FORMULA_DOC_SECTIONS = [
  {
    title: "Operators",
    items: [
      { syntax: "+  -  *  /  %  ^", text: "Arithmetic; ^ raises to a power." },
      { syntax: "==  !=  >  >=  <  <=", text: "Compare numbers, dates and text." },
      { syntax: "and  or  not", text: "Boolean logic, with short-circuiting." },
      { syntax: "condition ? a : b", text: "Ternary conditional." },
    ],
  },
  {
    title: "Properties",
    items: [
      { syntax: 'prop("Name")', text: "Read a property on the current row. Bare names work when they contain no spaces." },
      { syntax: "Rel.first().Prop", text: "Follow a relation to a linked row's property." },
      { syntax: "map(Rel, current.title)", text: "Inside list callbacks current is the item and index is its position." },
      { syntax: "Recognised names", text: "Properties known to this database are highlighted in the expression." },
      { syntax: 'prop("Rel").filter(not current.Done)', text: "Relations are row values; returning a row or a list of rows renders clickable relation chips." },
    ],
  },
  {
    title: "Logic & bindings",
    items: [
      { syntax: "if(cond, then, else)", text: "Lazy conditional; only the chosen branch is evaluated." },
      { syntax: "ifs(c1, v1, c2, v2, default)", text: "First matching condition, with an optional default." },
      { syntax: "let(name, value, expr)", text: "Bind one local variable for an expression." },
      { syntax: "lets(a, 1, b, a + 1, b * 2)", text: "Bind several variables in order." },
    ],
  },
  {
    title: "Text",
    items: [
      { syntax: "upper(text) / lower(text) / trim(text)", text: "Change or clean text." },
      { syntax: "substring(text, start, end)", text: "Extract part of a string." },
      { syntax: "contains(text, part)", text: "Case-insensitive substring test; also tests list membership." },
      { syntax: "test(text, pattern) / match(text, pattern)", text: "Regex test or list of matches." },
      { syntax: "replace / replaceAll(text, pattern, replacement)", text: "Regex replace once or everywhere." },
      { syntax: "repeat(text, n) / format(value)", text: "Repeat text or convert a value to display text." },
    ],
  },
  {
    title: "Math",
    items: [
      { syntax: "min(...) / max(...) / sum(...) / mean(...) / median(...)", text: "Aggregate numbers or numeric lists." },
      { syntax: "round(x, digits) / floor / ceil / abs", text: "Rounding and magnitude helpers." },
      { syntax: "sqrt / cbrt / exp / ln / log10 / pow", text: "Powers, roots and logarithms." },
      { syntax: "toNumber(value)", text: "Parse text into a number." },
    ],
  },
  {
    title: "Lists",
    items: [
      { syntax: "length(list) / first / last / at(list, index)", text: "Inspect lists and multi-select values." },
      { syntax: "slice / concat / sort / reverse / unique / flat", text: "Reshape lists." },
      { syntax: "join(list, sep) / split(text, sep)", text: "Convert between lists and text." },
      { syntax: "includes / find / findIndex / filter / some / every / map", text: "Search, test and transform with current/index." },
    ],
  },
  {
    title: "Dates",
    items: [
      { syntax: "today() / now()", text: "Current day or exact timestamp." },
      { syntax: "parseDate(text) / formatDate(date, pattern)", text: "Parse dates or format with YYYY, MMMM, MM, DD, HH, mm." },
      { syntax: 'dateAdd(date, n, "day") / dateSubtract', text: "Shift by year, quarter, month, week, day, hour or minute." },
      { syntax: 'dateBetween(a, b, "day")', text: "Whole units from b to a." },
      { syntax: "year / month / date / day / hour / minute", text: "Read date parts." },
    ],
  },
  {
    title: "Styling",
    items: [
      { syntax: 'style(value, "bold", "red")', text: "Style text: bold, italic, underline, code, strikethrough and palette colours (+ _background)." },
      { syntax: "unstyle(value, ...styles)", text: "Remove text styles." },
    ],
  },
];

function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function propertyMap(defs) {
  const map = new Map();
  for (const d of Array.isArray(defs) ? defs : []) {
    if (!d) continue;
    for (const name of [d.key, d.label]) {
      if (typeof name === "string" && name.trim()) map.set(name.trim().toLowerCase(), d);
    }
  }
  if (!map.has("title")) map.set("title", null);
  if (!map.has("name")) map.set("name", null);
  return map;
}

function unquote(raw) {
  const inner = raw.length >= 2 && (raw[0] === '"' || raw[0] === "'") && raw[raw.length - 1] === raw[0]
    ? raw.slice(1, -1)
    : raw;
  let out = "";
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (ch === "\\" && i + 1 < inner.length) {
      const next = inner[++i];
      out += next === "n" ? "\n" : next === "t" ? "\t" : next === "r" ? "\r" : next;
    } else out += ch;
  }
  return out;
}

function tokenizeFormula(src) {
  const text = String(src ?? "");
  const tokens = [];
  let i = 0;
  const isIdentStart = (c) => /[A-Za-z_]/.test(c || "");
  const isIdent = (c) => /[A-Za-z0-9_]/.test(c || "");
  while (i < text.length) {
    const c = text[i];
    if (/\s/.test(c)) {
      const start = i;
      while (i < text.length && /\s/.test(text[i])) i++;
      tokens.push({ type: "ws", value: text.slice(start, i) });
      continue;
    }
    if (c === '"' || c === "'") {
      const quote = c;
      const start = i++;
      let closed = false;
      while (i < text.length) {
        if (text[i] === "\\" && i + 1 < text.length) { i += 2; continue; }
        if (text[i] === quote) { i++; closed = true; break; }
        i++;
      }
      if (!closed) i = text.length;
      tokens.push({ type: "str", value: text.slice(start, i) });
      continue;
    }
    if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(text[i + 1] || ""))) {
      const start = i;
      while (i < text.length && /[0-9.]/.test(text[i])) i++;
      if (text[i] === "e" || text[i] === "E") {
        let j = i + 1;
        if (text[j] === "+" || text[j] === "-") j++;
        if (/[0-9]/.test(text[j] || "")) {
          i = j + 1;
          while (i < text.length && /[0-9]/.test(text[i])) i++;
        }
      }
      tokens.push({ type: "num", value: text.slice(start, i) });
      continue;
    }
    if (isIdentStart(c)) {
      const start = i++;
      while (i < text.length && isIdent(text[i])) i++;
      tokens.push({ type: "ident", value: text.slice(start, i) });
      continue;
    }
    const two = text.slice(i, i + 2);
    if (["==", "!=", ">=", "<=", "&&", "||"].includes(two)) {
      tokens.push({ type: "op", value: two });
      i += 2;
      continue;
    }
    tokens.push({ type: "op", value: c });
    i++;
  }
  return tokens;
}

/** Highlight a formula expression as safe HTML. Recognised property names
 *  (bare identifiers or strings inside prop("...")) get the property class. */
export function highlightFormula(expr, defs = []) {
  const props = propertyMap(defs);
  const tokens = tokenizeFormula(expr);
  const out = [];
  const sig = [];
  for (let ti = 0; ti < tokens.length; ti++) {
    const tok = tokens[ti];
    if (tok.type === "ws") {
      out.push(escapeHtml(tok.value));
      continue;
    }
    const raw = tok.value;
    const lower = raw.toLowerCase();
    let nextSig = null;
    for (let j = ti + 1; j < tokens.length; j++) {
      if (tokens[j].type !== "ws") { nextSig = tokens[j]; break; }
    }
    if (tok.type === "str") {
      const prev = sig[sig.length - 1];
      const prev2 = sig[sig.length - 2];
      const isPropArg = prev && prev.type === "op" && prev.value === "("
        && prev2 && prev2.type === "ident" && prev2.value.toLowerCase() === "prop";
      if (isPropArg && props.has(unquote(raw).trim().toLowerCase())) {
        out.push(`<span class="formula-hl-prop formula-hl-str">${escapeHtml(raw)}</span>`);
      } else {
        out.push(`<span class="formula-hl-str">${escapeHtml(raw)}</span>`);
      }
    } else if (tok.type === "num") {
      out.push(`<span class="formula-hl-num">${escapeHtml(raw)}</span>`);
    } else if (tok.type === "ident") {
      const isCall = nextSig && nextSig.type === "op" && nextSig.value === "(";
      if (FORMULA_KEYWORDS.has(lower)) out.push(`<span class="formula-hl-kw">${escapeHtml(raw)}</span>`);
      else if (FORMULA_FUNCTIONS.has(lower) && isCall) out.push(`<span class="formula-hl-fn">${escapeHtml(raw)}</span>`);
      else if (props.has(lower)) out.push(`<span class="formula-hl-prop">${escapeHtml(raw)}</span>`);
      else out.push(escapeHtml(raw));
    } else {
      out.push(`<span class="formula-hl-op">${escapeHtml(raw)}</span>`);
    }
    sig.push(tok);
  }
  return out.join("");
}
