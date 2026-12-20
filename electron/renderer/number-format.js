// Pure formatting helpers: regional settings (workspace `regional`) and
// per-column number formats (`config.number`).

export const DEFAULT_REGIONAL = {
  decimal: ".",
  thousands: ",",
  date_format: "iso",
  week_start: 1,
  time24: true,
};

export const DECIMAL_SEPARATORS = [".", ","];
export const THOUSANDS_SEPARATORS = [",", ".", " ", "'", ""];
export const REGIONAL_DATE_FORMATS = [
  { id: "iso", label: "ISO (2026-12-19)" },
  { id: "euro", label: "European (19/12/2026)" },
  { id: "us", label: "US (12/19/2026)" },
  { id: "friendly", label: "Human readable (Dec 19, 2026)" },
];

/** Normalize a stored/raw regional settings object (invalid fields → defaults). */
export function normalizeRegional(raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  const decimal = DECIMAL_SEPARATORS.includes(r.decimal) ? r.decimal : DEFAULT_REGIONAL.decimal;
  let thousands = THOUSANDS_SEPARATORS.includes(r.thousands) ? r.thousands : DEFAULT_REGIONAL.thousands;
  if (thousands === decimal) thousands = decimal === "," ? "." : ",";
  const date_format = REGIONAL_DATE_FORMATS.some((f) => f.id === r.date_format) ? r.date_format : DEFAULT_REGIONAL.date_format;
  const ws = r.week_start === 0 || r.week_start === 1 ? r.week_start : DEFAULT_REGIONAL.week_start;
  const time24 = typeof r.time24 === "boolean" ? r.time24 : DEFAULT_REGIONAL.time24;
  return { decimal, thousands, date_format, week_start: ws, time24 };
}

export const NUMBER_STYLES = [
  { id: "plain", label: "Number" },
  { id: "percent", label: "Percentage (%)" },
  { id: "bar", label: "Progress bar" },
  { id: "donut", label: "Donut" },
];
export const NUMBER_RULE_OPS = [
  { id: ">", label: "greater than" },
  { id: ">=", label: "at least" },
  { id: "<", label: "less than" },
  { id: "<=", label: "at most" },
  { id: "=", label: "equal to" },
  { id: "!=", label: "not equal to" },
];
export const NUMBER_RULE_COLORS = ["red", "orange", "yellow", "green", "blue", "purple", "pink", "gray"];
const RULE_OPS = NUMBER_RULE_OPS.map((o) => o.id);

function normalizeRules(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const r of raw) {
    if (!r || typeof r !== "object") continue;
    const op = RULE_OPS.includes(r.op) ? r.op : null;
    const value = Number(r.value);
    const color = typeof r.color === "string" ? r.color.trim() : "";
    if (!op || !Number.isFinite(value) || !color) continue;
    out.push({ op, value, color });
  }
  return out;
}

/** Normalize a column's `config.number` format (absent → defaults, all off). */
export function normalizeNumberFormat(raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  let decimals = null;
  if (r.decimals !== null && r.decimals !== undefined && r.decimals !== "") {
    const d = Number(r.decimals);
    if (Number.isInteger(d) && d >= 0 && d <= 6) decimals = d;
  }
  const thousands = r.thousands !== false;
  const style = ["plain", "percent", "bar", "donut"].includes(r.style) ? r.style : "plain";
  const prefix = typeof r.prefix === "string" ? r.prefix : "";
  const suffix = typeof r.suffix === "string" ? r.suffix : "";
  let max = null;
  if (r.max !== null && r.max !== undefined && r.max !== "") {
    const m = Number(r.max);
    if (Number.isFinite(m) && m > 0) max = m;
  }
  const rules = normalizeRules(r.rules);
  return { decimals, thousands, style, prefix, suffix, max, rules };
}

/** Fraction 0..1 for bar/donut styles: value / max (max defaults to 1). */
export function numberFraction(value, format) {
  const f = normalizeNumberFormat(format);
  const v = Number(value);
  if (value === null || value === undefined || value === "" || !Number.isFinite(v)) return 0;
  const max = f.max != null ? f.max : 1;
  return Math.max(0, Math.min(1, v / max));
}

/** First matching conditional-formatting rule's color for a raw value, or null. */
export function numberRuleColor(value, format) {
  const f = normalizeNumberFormat(format);
  if (!f.rules.length) return null;
  const v = Number(value);
  if (value === null || value === undefined || value === "" || !Number.isFinite(v)) return null;
  for (const r of f.rules) {
    const match =
      (r.op === ">" && v > r.value) ||
      (r.op === ">=" && v >= r.value) ||
      (r.op === "<" && v < r.value) ||
      (r.op === "<=" && v <= r.value) ||
      (r.op === "=" && v === r.value) ||
      (r.op === "!=" && v !== r.value);
    if (match) return r.color;
  }
  return null;
}

/** Format a number for display with the column's number format + regional separators. */
/** Format a number into display parts: `{ prefix, value, suffix, text }`.
 *  `value` is the formatted number body (sign, separators, decimal, `%`);
 *  `prefix`/`suffix` are the affixes (shown smaller/dimmer by the renderer).
 *  `text` is prefix + value + suffix (the plain formatted string). */
export function numberParts(value, format, regional) {
  if (value === null || value === undefined || value === "") return { prefix: "", value: "", suffix: "", text: "" };
  const n = Number(value);
  if (!Number.isFinite(n)) return { prefix: "", value: "", suffix: "", text: "" };
  const f = normalizeNumberFormat(format);
  const reg = normalizeRegional(regional);
  const v = f.style === "percent" ? n * 100 : n;
  const neg = v < 0;
  const abs = Math.abs(v);
  let text;
  if (f.decimals != null) {
    text = abs.toFixed(f.decimals);
  } else {
    // Natural: use JS number rendering, then expand exponents if any.
    text = String(abs);
    if (/e/i.test(text)) text = abs.toFixed(20).replace(/0+$/, "").replace(/\.$/, "");
  }
  let [intPart, fracPart] = text.split(".");
  if (f.thousands && reg.thousands) {
    intPart = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, reg.thousands);
  }
  let body = intPart + (fracPart !== undefined ? reg.decimal + fracPart : "");
  if (f.style === "percent") body += "%";
  const sign = neg && (abs !== 0 || /[1-9]/.test(text)) ? "-" : "";
  return { prefix: f.prefix, value: sign + body, suffix: f.suffix, text: sign + f.prefix + body + f.suffix };
}

export function formatNumber(value, format, regional) {
  return numberParts(value, format, regional).text;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Format a stored date/datetime ("YYYY-MM-DD" / "YYYY-MM-DDTHH:MM...") for
 *  display in the regional date format (and 12h/24h time when it has a time). */
export function formatDateRegional(value, regional) {
  if (value === null || value === undefined || value === "") return "";
  const s = String(value);
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(s);
  if (!m) return s;
  const y = m[1], mo = m[2], d = m[3];
  const reg = normalizeRegional(regional);
  let datePart;
  switch (reg.date_format) {
    case "euro": datePart = `${d}/${mo}/${y}`; break;
    case "us": datePart = `${mo}/${d}/${y}`; break;
    case "friendly": datePart = `${MONTHS[Number(mo) - 1] || mo} ${Number(d)}, ${y}`; break;
    default: datePart = `${y}-${mo}-${d}`;
  }
  if (m[4] === undefined) return datePart;
  let h = Number(m[4]);
  const min = m[5];
  let timePart;
  if (reg.time24) timePart = `${String(h).padStart(2, "0")}:${min}`;
  else {
    const pm = h >= 12;
    h = h % 12; if (h === 0) h = 12;
    timePart = `${h}:${min} ${pm ? "PM" : "AM"}`;
  }
  return `${datePart} ${timePart}`;
}
