// Pure parser/evaluator/sampler for graphing-calculator blocks.
// Source lines are `y = f(x)` expressions plus optional window lines:
//   xmin=-10, xmax=10, ymin=-10, ymax=10, grid=on|off
// Comments start with `#` or `//`.

export const GRAPH_COLORS = ["#5b8def", "#e05d6f", "#4fb286", "#e6a23c", "#c07be0", "#3fb7c8", "#d9c04b"];

export const DEFAULT_GRAPH_WINDOW = { xmin: -10, xmax: 10, ymin: -10, ymax: 10 };

const FUNCTIONS = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan,
  asin: Math.asin, arcsin: Math.asin, acos: Math.acos, arccos: Math.acos,
  atan: Math.atan, arctan: Math.atan, atan2: Math.atan2,
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
  sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs,
  ln: Math.log, log: Math.log10, log10: Math.log10, log2: Math.log2, exp: Math.exp,
  floor: Math.floor, ceil: Math.ceil, round: Math.round, sign: Math.sign, trunc: Math.trunc,
  min: Math.min, max: Math.max, pow: Math.pow,
  mod: (a, b) => a % b,
};

const CONSTANTS = { pi: Math.PI, π: Math.PI, e: Math.E, tau: Math.PI * 2 };

function tokenize(src) {
  const tokens = [];
  let i = 0;
  const s = String(src ?? "");
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    if (/[0-9.]/.test(c)) {
      let j = i;
      while (j < s.length && /[0-9.]/.test(s[j])) j++;
      if (j < s.length && (s[j] === "e" || s[j] === "E")) {
        let k = j + 1;
        if (s[k] === "+" || s[k] === "-") k++;
        if (/[0-9]/.test(s[k] || "")) {
          while (k < s.length && /[0-9]/.test(s[k])) k++;
          j = k;
        }
      }
      const raw = s.slice(i, j);
      const value = Number(raw);
      if (!Number.isFinite(value)) throw new Error(`Invalid number “${raw}”`);
      tokens.push({ type: "num", value });
      i = j;
      continue;
    }
    if (/[A-Za-zπ_]/.test(c)) {
      let j = i + 1;
      while (j < s.length && /[A-Za-z0-9_π]/.test(s[j])) j++;
      tokens.push({ type: "ident", value: s.slice(i, j).toLowerCase() });
      i = j;
      continue;
    }
    if ("+-*/^(),".includes(c)) {
      tokens.push({ type: "op", value: c });
      i++;
      continue;
    }
    if (c === "×" || c === "·") { tokens.push({ type: "op", value: "*" }); i++; continue; }
    if (c === "÷") { tokens.push({ type: "op", value: "/" }); i++; continue; }
    if (c === "−") { tokens.push({ type: "op", value: "-" }); i++; continue; }
    if (c === "√") { tokens.push({ type: "ident", value: "sqrt" }); i++; continue; }
    throw new Error(`Unexpected character “${c}”`);
  }
  return tokens;
}

function parseTokens(tokens) {
  let pos = 0;
  const peek = () => tokens[pos];
  const eat = (value) => {
    const t = tokens[pos];
    if (!t || (value !== undefined && t.value !== value)) return null;
    pos++;
    return t;
  };
  const startsPrimary = (t) => !!t && (t.type === "num" || t.type === "ident" || (t.type === "op" && t.value === "("));

  function parseExpr() {
    let node = parseTerm();
    for (;;) {
      const t = peek();
      if (!t || t.type !== "op" || (t.value !== "+" && t.value !== "-")) break;
      pos++;
      node = { type: "binary", op: t.value, left: node, right: parseTerm() };
    }
    return node;
  }

  function parseTerm() {
    let node = parseUnary();
    for (;;) {
      const t = peek();
      if (t && t.type === "op" && (t.value === "*" || t.value === "/")) {
        pos++;
        node = { type: "binary", op: t.value, left: node, right: parseUnary() };
        continue;
      }
      if (startsPrimary(t)) {
        // Implicit multiplication: 2x, 3(x+1), x sin(x).
        node = { type: "binary", op: "*", left: node, right: parseUnary() };
        continue;
      }
      break;
    }
    return node;
  }

  function parseUnary() {
    const t = peek();
    if (t && t.type === "op" && (t.value === "-" || t.value === "+")) {
      pos++;
      const inner = parseUnary();
      return t.value === "-" ? { type: "unary", op: "-", arg: inner } : inner;
    }
    return parsePower();
  }

  function parsePower() {
    const base = parsePrimary();
    const t = peek();
    if (t && t.type === "op" && t.value === "^") {
      pos++;
      return { type: "binary", op: "^", left: base, right: parseUnary() };
    }
    return base;
  }

  function parsePrimary() {
    const t = tokens[pos];
    if (!t) throw new Error("Unexpected end of expression");
    if (t.type === "num") { pos++; return { type: "num", value: t.value }; }
    if (t.type === "ident") {
      pos++;
      const name = t.value;
      if (Object.prototype.hasOwnProperty.call(FUNCTIONS, name)) {
        const args = [];
        if (eat("(")) {
          if (!eat(")")) {
            do { args.push(parseExpr()); } while (eat(","));
            if (!eat(")")) throw new Error(`Missing ) after ${name}(`);
          }
        } else {
          args.push(parseUnary());
        }
        return { type: "call", name, args };
      }
      if (name === "x") return { type: "x" };
      if (Object.prototype.hasOwnProperty.call(CONSTANTS, name)) return { type: "num", value: CONSTANTS[name] };
      throw new Error(`Unknown symbol “${name}”`);
    }
    if (t.type === "op" && t.value === "(") {
      pos++;
      const node = parseExpr();
      if (!eat(")")) throw new Error("Missing closing )");
      return node;
    }
    throw new Error(`Unexpected token “${t.value}”`);
  }

  const ast = parseExpr();
  if (pos < tokens.length) {
    const t = tokens[pos];
    throw new Error(`Unexpected token “${t.value}”`);
  }
  return ast;
}

function evalNode(node, x) {
  switch (node.type) {
    case "num": return node.value;
    case "x": return x;
    case "unary": return -evalNode(node.arg, x);
    case "binary": {
      const a = evalNode(node.left, x);
      const b = evalNode(node.right, x);
      switch (node.op) {
        case "+": return a + b;
        case "-": return a - b;
        case "*": return a * b;
        case "/": return a / b;
        case "^": return Math.pow(a, b);
      }
      return NaN;
    }
    case "call": {
      const args = node.args.map((arg) => evalNode(arg, x));
      if (node.name === "max" || node.name === "min" || node.name === "pow" || node.name === "atan2" || node.name === "mod") return FUNCTIONS[node.name](...args);
      if (args.length !== 1) return NaN;
      return FUNCTIONS[node.name](args[0]);
    }
  }
  return NaN;
}

/** Compile a right-hand-side expression to an evaluator usable for any x. */
export function compileGraphExpression(expr) {
  try {
    const ast = parseTokens(tokenize(expr));
    return { error: "", evaluate: (x) => evalNode(ast, x) };
  } catch (e) {
    const message = String((e && e.message) || e);
    return { error: message || "Invalid expression", evaluate: () => NaN };
  }
}

export function evaluateGraphExpression(compiled, x) {
  if (!compiled || compiled.error) return NaN;
  try { return compiled.evaluate(x); } catch { return NaN; }
}

function parseNumberSetting(value, label, errors) {
  const n = Number(String(value).trim());
  if (!Number.isFinite(n)) {
    errors.push(`Invalid ${label}: “${value}”`);
    return null;
  }
  return n;
}

/** Parse calculator-style source into expressions + window settings. */
export function parseGraphSource(text) {
  const window = { ...DEFAULT_GRAPH_WINDOW };
  let grid = true;
  const expressions = [];
  const errors = [];
  const lines = String(text ?? "").split(/\r?\n/);
  for (const rawLine of lines) {
    let line = rawLine.trim();
    if (!line || line.startsWith("#") || line.startsWith("//")) continue;
    const inlineComment = line.search(/\s(?:#|\/\/)/);
    if (inlineComment >= 0) line = line.slice(0, inlineComment).trim();
    if (!line) continue;
    const parts = line.split(";").map((p) => p.trim()).filter(Boolean);
    for (const part of parts) {
      const setting = /^(xmin|xmax|ymin|ymax|grid)\s*=\s*(.+)$/i.exec(part);
      if (setting) {
        const key = setting[1].toLowerCase();
        const val = setting[2].trim();
        if (key === "grid") {
          grid = !/^(off|false|0|no|hide)$/i.test(val);
        } else {
          const n = parseNumberSetting(val, key, errors);
          if (n != null) window[key] = n;
        }
        continue;
      }
      const eq = part.indexOf("=");
      if (eq >= 0) {
        const lhs = part.slice(0, eq).trim();
        const rhs = part.slice(eq + 1).trim();
        if (!/^(?:y\d*|f\s*\(\s*x\s*\))$/i.test(lhs)) {
          errors.push(`Only y = f(x) equations are supported (got “${lhs} =”): ${part}`);
          continue;
        }
        if (!rhs) { errors.push(`Missing expression after “=” in: ${part}`); continue; }
        expressions.push({ source: part, rhs });
      } else {
        expressions.push({ source: `y = ${part}`, rhs: part });
      }
    }
  }
  if (!(window.xmax > window.xmin)) errors.push("Window needs xmin < xmax");
  if (!(window.ymax > window.ymin)) errors.push("Window needs ymin < ymax");
  return { window, grid, expressions, errors };
}

export function graphZoomWindow(window, factor) {
  const f = Number(factor);
  if (!Number.isFinite(f) || f <= 0) return { ...window };
  const cx = (window.xmin + window.xmax) / 2;
  const cy = (window.ymin + window.ymax) / 2;
  const halfW = ((window.xmax - window.xmin) / 2) / f;
  const halfH = ((window.ymax - window.ymin) / 2) / f;
  return { xmin: cx - halfW, xmax: cx + halfW, ymin: cy - halfH, ymax: cy + halfH };
}

export function graphNiceStep(range, target = 8) {
  const raw = Math.abs(Number(range) || 0) / Math.max(1, target);
  if (!(raw > 0)) return 1;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const step = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10;
  return step * mag;
}

export function graphNiceTicks(min, max, target = 8) {
  const lo = Number(min), hi = Number(max);
  const step = graphNiceStep(hi - lo, target);
  const ticks = [];
  const start = Math.ceil((lo - step * 1e-9) / step) * step;
  for (let v = start; v <= hi + step * 1e-9; v += step) {
    const rounded = Math.round(v / step) * step;
    ticks.push(Math.abs(rounded) < step * 1e-9 ? 0 : rounded);
  }
  return ticks;
}

/** Sample every expression in source over its window into drawable curve
 *  segments (broken at non-finite values and steep asymptote jumps). */
export function sampleGraph(source, { samples = 640, zoom = 1 } = {}) {
  const parsed = parseGraphSource(source);
  const window = graphZoomWindow(parsed.window, zoom);
  const n = Math.max(16, Math.min(4000, Math.trunc(Number(samples) || 640)));
  const curves = [];
  const errors = [...parsed.errors];
  parsed.expressions.forEach((expr, index) => {
    const compiled = compileGraphExpression(expr.rhs);
    if (compiled.error) {
      errors.push(`${expr.source}: ${compiled.error}`);
      return;
    }
    const segments = [];
    let current = [];
    let prev = null;
    const spanY = window.ymax - window.ymin;
    const jumpLimit = spanY * 2.5;
    for (let i = 0; i <= n; i++) {
      const x = window.xmin + ((window.xmax - window.xmin) * i) / n;
      const y = evaluateGraphExpression(compiled, x);
      const valid = Number.isFinite(y) && Math.abs(y) < 1e12;
      const jump = valid && prev && Math.abs(y - prev.y) > jumpLimit;
      if (!valid || jump) {
        if (current.length > 1) segments.push(current);
        current = [];
        if (valid) current.push({ x, y });
      } else {
        current.push({ x, y });
      }
      prev = valid ? { x, y } : null;
    }
    if (current.length > 1) segments.push(current);
    curves.push({ source: expr.source, rhs: expr.rhs, color: GRAPH_COLORS[index % GRAPH_COLORS.length], segments });
  });
  return { ok: errors.length === 0, window, grid: parsed.grid, expressions: parsed.expressions, curves, errors };
}
