import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_REGIONAL, normalizeRegional, normalizeNumberFormat, formatNumber, numberParts, formatDateRegional,
} from "../electron/renderer/number-format.js";

test("DEFAULT_REGIONAL and normalizeRegional", () => {
  assert.deepEqual(DEFAULT_REGIONAL, { decimal: ".", thousands: ",", date_format: "iso", week_start: 1, time24: true });
  assert.deepEqual(normalizeRegional(null), DEFAULT_REGIONAL);
  assert.deepEqual(normalizeRegional({ decimal: ",", thousands: ".", date_format: "euro", week_start: 0, time24: false }),
    { decimal: ",", thousands: ".", date_format: "euro", week_start: 0, time24: false });
  // invalid values fall back to defaults
  assert.deepEqual(normalizeRegional({ decimal: ";", thousands: ".", date_format: "mayan", week_start: 9, time24: "x" }),
    { decimal: ".", thousands: ",", date_format: "iso", week_start: 1, time24: true });
  // thousands may be empty (none) or space
  assert.equal(normalizeRegional({ thousands: "" }).thousands, "");
  assert.equal(normalizeRegional({ thousands: " " }).thousands, " ");
  // decimal == thousands is invalid (falls back)
  assert.equal(normalizeRegional({ decimal: ".", thousands: "." }).decimal, ".");
  assert.notEqual(normalizeRegional({ decimal: ".", thousands: "." }).thousands, ".");
});

test("normalizeNumberFormat", () => {
  assert.deepEqual(normalizeNumberFormat(null), { decimals: null, thousands: true, style: "plain", prefix: "", suffix: "", max: null, rules: [] });
  assert.deepEqual(normalizeNumberFormat({ decimals: 2, thousands: false, style: "percent", prefix: "$", suffix: " DKK" }),
    { decimals: 2, thousands: false, style: "percent", prefix: "$", suffix: " DKK", max: null, rules: [] });
  assert.deepEqual(normalizeNumberFormat({ decimals: 9, style: "bogus", prefix: 5 }), { decimals: null, thousands: true, style: "plain", prefix: "", suffix: "", max: null, rules: [] });
  assert.deepEqual(normalizeNumberFormat({ decimals: 0 }), { decimals: 0, thousands: true, style: "plain", prefix: "", suffix: "", max: null, rules: [] });
});

test("formatNumber: thousands, decimals, percent, prefix/suffix, regional separators", () => {
  const en = DEFAULT_REGIONAL;
  const da = { decimal: ",", thousands: ".", date_format: "euro", week_start: 1, time24: true };
  const fmt = (v: any, f: any, r: any = en) => formatNumber(v, f, r);
  // plain
  assert.equal(fmt(1234.5, null), "1,234.5");
  assert.equal(fmt(1234.5, null, da), "1.234,5");
  assert.equal(fmt(1234567, null), "1,234,567");
  assert.equal(fmt(1234.5, { thousands: false }), "1234.5");
  assert.equal(fmt(1234.5, null, { ...en, thousands: "" }), "1234.5");
  assert.equal(fmt(1234.5, null, { ...en, thousands: " " }), "1 234.5");
  // decimals
  assert.equal(fmt(1234.5, { decimals: 2 }), "1,234.50");
  assert.equal(fmt(1234.5, { decimals: 0 }), "1,235");
  assert.equal(fmt(1234.5, { decimals: 2 }, da), "1.234,50");
  assert.equal(fmt(0, null), "0");
  // negatives
  assert.equal(fmt(-1234.5, null), "-1,234.5");
  assert.equal(fmt(-10, { prefix: "$" }), "-$10");
  // percent: multiply by 100, append %
  assert.equal(fmt(0.42, { style: "percent" }), "42%");
  assert.equal(fmt(0.425, { style: "percent", decimals: 1 }), "42.5%");
  assert.equal(fmt(0.42, { style: "percent", decimals: 2 }, da), "42,00%");
  // prefix/suffix
  assert.equal(fmt(1234.5, { prefix: "$" }), "$1,234.5");
  assert.equal(fmt(1234.5, { prefix: "$", suffix: " DKK", decimals: 2 }), "$1,234.50 DKK");
  // null/undefined/NaN → ""
  assert.equal(fmt(null, null), "");
  assert.equal(fmt(undefined, null), "");
  assert.equal(fmt(NaN, null), "");
  assert.equal(fmt(Infinity, null), "");
});

test("formatDateRegional", () => {
  const r = (date_format: string, time24 = true) => ({ ...DEFAULT_REGIONAL, date_format, time24 });
  assert.equal(formatDateRegional("2026-12-19", r("iso")), "2026-12-19");
  assert.equal(formatDateRegional("2026-12-19", r("euro")), "19/12/2026");
  assert.equal(formatDateRegional("2026-12-19", r("us")), "12/19/2026");
  assert.equal(formatDateRegional("2026-12-19", r("friendly")), "Dec 19, 2026");
  // with time
  assert.equal(formatDateRegional("2026-12-19T14:05:00", r("iso", true)), "2026-12-19 14:05");
  assert.equal(formatDateRegional("2026-12-19T14:05:00", r("iso", false)), "2026-12-19 2:05 PM");
  assert.equal(formatDateRegional("2026-12-19T00:30", r("euro", false)), "19/12/2026 12:30 AM");
  // date-only values never get a time suffix
  assert.equal(formatDateRegional("2026-12-19", r("iso", true)), "2026-12-19");
  // non-date passes through
  assert.equal(formatDateRegional("not a date", r("iso")), "not a date");
  assert.equal(formatDateRegional(null, r("iso")), "");
});

import { numberFraction, numberRuleColor, NUMBER_RULE_OPS, NUMBER_RULE_COLORS } from "../electron/renderer/number-format.js";

test("normalizeNumberFormat carries bar/donut style, max and rules", () => {
  assert.deepEqual(normalizeNumberFormat({ style: "bar", max: 10 }), { decimals: null, thousands: true, style: "bar", prefix: "", suffix: "", max: 10, rules: [] });
  assert.deepEqual(normalizeNumberFormat({ style: "donut", max: 100 }), { decimals: null, thousands: true, style: "donut", prefix: "", suffix: "", max: 100, rules: [] });
  assert.equal(normalizeNumberFormat({ style: "bar", max: 0 }).max, null, "max must be positive");
  assert.equal(normalizeNumberFormat({ style: "gauge" }).style, "plain");
  assert.deepEqual(normalizeNumberFormat({ style: "bar", rules: [{ op: ">=", value: 8, color: "red" }, { op: "~", value: 1, color: "red" }, { op: ">", value: "x", color: "red" }, { op: "<", value: 2, color: "" }] }).rules,
    [{ op: ">=", value: 8, color: "red" }]);
  assert.deepEqual(NUMBER_RULE_OPS.map((o: any) => o.id), [">", ">=", "<", "<=", "=", "!="]);
  assert.ok(NUMBER_RULE_COLORS.includes("red"));
});

test("numberFraction for bar/donut (value / max, clamped 0..1)", () => {
  assert.equal(numberFraction(5, { style: "bar", max: 10 }), 0.5);
  assert.equal(numberFraction(10, { style: "donut", max: 10 }), 1);
  assert.equal(numberFraction(12, { style: "bar", max: 10 }), 1, "clamped above max");
  assert.equal(numberFraction(-3, { style: "bar", max: 10 }), 0, "clamped below 0");
  assert.equal(numberFraction(5, { style: "bar" }), 1, "no max → default 1");
  assert.equal(numberFraction(0.25, { style: "bar", max: 1 }), 0.25);
  assert.equal(numberFraction(null, { style: "bar", max: 10 }), 0);
});

test("numberRuleColor picks the first matching rule", () => {
  const fmt = { rules: [{ op: ">=", value: 8, color: "red" }, { op: ">=", value: 5, color: "orange" }, { op: "<", value: 5, color: "green" }] };
  assert.equal(numberRuleColor(8, fmt), "red");
  assert.equal(numberRuleColor(9.5, fmt), "red");
  assert.equal(numberRuleColor(5, fmt), "orange");
  assert.equal(numberRuleColor(4.9, fmt), "green");
  assert.equal(numberRuleColor(-1, fmt), "green");
  assert.equal(numberRuleColor(null, fmt), null);
  assert.equal(numberRuleColor(5, null), null);
  // equality / not-equal operators
  assert.equal(numberRuleColor(3, { rules: [{ op: "=", value: 3, color: "blue" }] }), "blue");
  assert.equal(numberRuleColor(4, { rules: [{ op: "=", value: 3, color: "blue" }] }), null);
  assert.equal(numberRuleColor(4, { rules: [{ op: "!=", value: 3, color: "blue" }] }), "blue");
  // no rule matches → null
  assert.equal(numberRuleColor(50, { rules: [{ op: "<", value: 10, color: "red" }] }), null);
});

test("numberParts splits prefix, value and suffix", () => {
  const en = { decimal: ".", thousands: ",", dateFormat: "iso", time24: true, weekStart: 1 };
  const p = numberParts(1234567.5, { decimals: 2, thousands: true, prefix: "USD ", suffix: " DKK" }, en);
  assert.deepEqual(p, { prefix: "USD ", value: "1,234,567.50", suffix: " DKK", text: "USD 1,234,567.50 DKK" });
  // the sign stays on the value; the plain text keeps the old sign-first order
  assert.deepEqual(numberParts(-42, { prefix: "$" }, en), { prefix: "$", value: "-42", suffix: "", text: "-$42" });
  // percent appends % to the value, suffix after
  assert.deepEqual(numberParts(0.25, { style: "percent", suffix: "!" }, en), { prefix: "", value: "25%", suffix: "!", text: "25%!" });
  // empty value
  assert.deepEqual(numberParts(null, { prefix: "$" }, en), { prefix: "", value: "", suffix: "", text: "" });
  // formatNumber equals the joined parts
  assert.equal(formatNumber(1000, { thousands: true, prefix: "€", suffix: " net" }, en), numberParts(1000, { thousands: true, prefix: "€", suffix: " net" }, en).text);
});
