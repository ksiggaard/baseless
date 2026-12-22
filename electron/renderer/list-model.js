// Pure model for the List layout's per-row display config (`list_items`).
// Items: { kind:"column", key, hidden? } | { kind:"spacer", width } |
// { kind:"flex" } | { kind:"separator" }.

export const LIST_ITEM_KINDS = ["column", "spacer", "flex", "separator"];

export function titleKeyOf(defs) {
  const list = Array.isArray(defs) ? defs : [];
  const t = list.find((d) => d && (d.key === "title" || d.key === "name"));
  return t ? t.key : (list[0] ? list[0].key : "title");
}

/** Default list layout: just the title (shown first, separately). */
export function defaultListItems(defs) {
  return [{ kind: "column", key: titleKeyOf(defs), hidden: false }];
}

/**
 * Normalize a stored `list_items` array against the column defs: drop unknown
 * kinds/columns and invalid spacers, fill `hidden: false` on columns. A
 * null/undefined/non-array falls back to the default (title only).
 */
export function normalizeListItems(listItems, defs) {
  if (!Array.isArray(listItems)) return defaultListItems(defs);
  const keys = new Set((defs || []).filter((d) => d && d.key).map((d) => d.key));
  const out = [];
  for (const it of listItems) {
    if (!it || typeof it !== "object") continue;
    const kind = it.kind;
    if (kind === "column") {
      if (typeof it.key !== "string" || !keys.has(it.key)) continue;
      out.push({ kind: "column", key: it.key, hidden: it.hidden === true });
    } else if (kind === "spacer") {
      const w = Number(it.width);
      if (!(Number.isFinite(w) && w > 0)) continue;
      out.push(it.hidden === true ? { kind: "spacer", width: w, hidden: true } : { kind: "spacer", width: w });
    } else if (kind === "flex") {
      out.push(it.hidden === true ? { kind: "flex", hidden: true } : { kind: "flex" });
    } else if (kind === "separator") {
      out.push(it.hidden === true ? { kind: "separator", hidden: true } : { kind: "separator" });
    }
  }
  return out;
}

/** Items shown in a row after the title: drops the title column, hidden
 *  columns and anything non-column stays (spacer/flex/separator). */
export function listDisplayItems(items, defs) {
  const tk = titleKeyOf(defs);
  const normalized = normalizeListItems(Array.isArray(items) ? items : defaultListItems(defs), defs);
  return normalized.filter((it) => {
    if (it.hidden) return false;
    if (it.kind === "column") return it.key !== tk;
    return true;
  });
}

/**
 * Items for the editor: the configured order (columns, spacers, separators)
 * plus every column not yet listed appended at the end as hidden (so the user
 * can eye-toggle it on). Null config → title visible + other columns hidden.
 */
export function editorListItems(items, defs) {
  const normalized = normalizeListItems(items, defs);
  const present = new Set(normalized.filter((it) => it.kind === "column").map((it) => it.key));
  const out = normalized.map((it) => ({ ...it }));
  for (const d of defs || []) {
    if (!d || !d.key || present.has(d.key)) continue;
    out.push({ kind: "column", key: d.key, hidden: true });
  }
  // Ensure the title column exists (it is the default single item).
  if (!present.has(titleKeyOf(defs)) && (defs || []).some((d) => d && d.key === titleKeyOf(defs))) {
    out.unshift({ kind: "column", key: titleKeyOf(defs), hidden: false });
  }
  return out;
}

/** Append a new spacer/flex/separator item; spacer takes a width (default 16). */
export function addListItem(items, kind, width) {
  const list = Array.isArray(items) ? items.slice() : [];
  if (kind === "spacer") list.push({ kind: "spacer", width: Number.isFinite(Number(width)) && Number(width) > 0 ? Number(width) : 16 });
  else if (kind === "flex") list.push({ kind: "flex" });
  else if (kind === "separator") list.push({ kind: "separator" });
  return list;
}

/** Move the item at `from` before/after the item at `to`; returns a new array. */
export function moveListItem(items, from, to, position = "before") {
  const list = Array.isArray(items) ? items.slice() : [];
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const [moved] = list.splice(from, 1);
  let idx = list.indexOf(items[to]);
  if (idx === -1) return items.slice();
  if (position === "after") idx += 1;
  list.splice(idx, 0, moved);
  return list;
}
