// Pure helpers for Board layout card-property ordering. The board config
// stores `properties` as an ordered array of column keys.

/** Initial editor order: saved/selected property keys in their saved order
 *  first, then every remaining choice in column-def order. Unknown/duplicate
 *  keys in `current` are dropped. */
export function boardPropertyOrder(current, choices) {
  const keys = (Array.isArray(choices) ? choices : [])
    .map((d) => (d && typeof d.key === "string" ? d.key : ""))
    .filter(Boolean);
  const out = [];
  for (const key of Array.isArray(current) ? current : []) {
    if (keys.includes(key) && !out.includes(key)) out.push(key);
  }
  for (const key of keys) if (!out.includes(key)) out.push(key);
  return out;
}

const BOARD_TONES = ["gray", "brown", "orange", "yellow", "green", "blue", "purple", "pink", "red"];

/** Safe tone class for a colored board card from the selector option's color. */
export function boardCardTone(color) {
  return BOARD_TONES.includes(color) ? color : "gray";
}

/** Convert a drop slot among a column's cards into the global `move_row` index.
 *  `orderIds` is the table's current row order, `columnIds` the cards in the
 *  target board column (both may include the dragged row); `slot` is counted
 *  among the target cards excluding the dragged row. Returns the index after
 *  removing the dragged row (move_row semantics). */
export function boardInsertIndex(orderIds, columnIds, slot, draggedId) {
  const order = (Array.isArray(orderIds) ? orderIds : []).filter((id) => id !== draggedId);
  const targets = (Array.isArray(columnIds) ? columnIds : []).filter((id) => id !== draggedId);
  if (!targets.length) return order.length;
  const n = Number.isInteger(slot) ? Math.max(0, Math.min(targets.length, slot)) : targets.length;
  if (n >= targets.length) {
    const idx = order.indexOf(targets[targets.length - 1]);
    return idx >= 0 ? idx + 1 : order.length;
  }
  const idx = order.indexOf(targets[n]);
  return idx >= 0 ? idx : order.length;
}

/** Payload for `board.properties`: enabled keys in the controlled order. */
export function boardPropertiesValue(order, enabled) {
  const set = enabled instanceof Set ? enabled : new Set(Array.isArray(enabled) ? enabled : []);
  return (Array.isArray(order) ? order : []).filter((key) => set.has(key));
}

/** Large screens open board cards in a modal (small screens navigate). */
export function boardCardUsesModal(viewportWidth) {
  const w = Number(viewportWidth);
  return Number.isFinite(w) && w >= 900;
}
