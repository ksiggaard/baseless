// Pure helpers for sorting database table rows in the view (client-side only:
// the custom row order in the core is untouched; clearing the sort returns to it).
import { rowValue } from "./row-value.js";

/** @param {unknown} v @returns {unknown} */
function normalize(v) {
  return Array.isArray(v) ? v.join(", ") : v;
}

/** @param {unknown} v @returns {boolean} */
function isEmpty(v) {
  const n = normalize(v);
  return n == null || n === "" || (Array.isArray(v) && v.length === 0);
}

/** @param {unknown} a @param {unknown} b @returns {number} */
function compare(a, b) {
  const av = normalize(a);
  const bv = normalize(b);
  if (typeof av === "number" && typeof bv === "number") return av - bv;
  if (typeof av === "boolean" && typeof bv === "boolean") return Number(av) - Number(bv);
  if (typeof av === "number" && typeof bv === "string") {
    const bn = Number(bv);
    if (bv.trim() !== "" && Number.isFinite(bn)) return av - bn;
  }
  if (typeof bv === "number" && typeof av === "string") {
    const an = Number(av);
    if (av.trim() !== "" && Number.isFinite(an)) return an - bv;
  }
  return String(av).localeCompare(String(bv), undefined, { sensitivity: "base", numeric: true });
}

/**
 * Sort table rows by the value of column `key` (the displayed column label),
 * asc or desc. Empty values (null / "" / []) sort last in both directions;
 * equal values keep the original (custom) order (stable). `key == null`
 * returns a copy in the original order.
 * @param {any[]} rows
 * @param {string | null | undefined} key
 * @param {string | null | undefined} dir
 * @returns {any[]}
 */
export function sortTableRows(rows, key, dir) {
  const list = Array.isArray(rows) ? rows.slice() : [];
  if (key == null || !dir) return list;
  const sign = dir === "desc" ? -1 : 1;
  return list
    .map((row, i) => ({ row, i }))
    .sort((x, y) => {
      const xv = rowValue(x.row, key);
      const yv = rowValue(y.row, key);
      const xe = isEmpty(xv);
      const ye = isEmpty(yv);
      if (xe && ye) return x.i - y.i;
      if (xe) return 1;
      if (ye) return -1;
      const c = compare(xv, yv);
      return c !== 0 ? c * sign : x.i - y.i;
    })
    .map((x) => x.row);
}

/**
 * Click cycle for a column header: none → asc → desc → none (custom order).
 * @param {{ key: string; dir: string } | null | undefined} current
 * @param {string} key
 * @returns {{ key: string; dir: "asc" | "desc" } | null}
 */
export function nextSort(current, key) {
  if (!current || current.key !== key) return { key, dir: "asc" };
  if (current.dir === "asc") return { key, dir: "desc" };
  return null;
}
