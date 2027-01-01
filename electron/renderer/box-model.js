// Pure model for `::: box` grouping operations in the editor: which blocks a
// box action applies to and how wrapping/unwrapping/variants/titles change
// block metadata. Mirrors the container semantics in slides-model.js and
// core/src/blocks/markdown.rs.
export const BOX_VARIANTS = ["note", "tip", "warn", "success", "danger"];
export const BOX_VARIANT_LABELS = {
  note: "Note", tip: "Tip", warn: "Warning", success: "Success", danger: "Danger",
};

function normalizeVariant(value) {
  return BOX_VARIANTS.includes(value) ? value : null;
}

/** The contiguous run of blocks sharing `block`'s box group (null when the
 *  block is not in a box). */
export function boxRunOf(block, blocks) {
  const list = Array.isArray(blocks) ? blocks : [];
  const group = block && block.box_group;
  if (!group) return null;
  const idx = list.indexOf(block);
  if (idx < 0) return null;
  let start = idx;
  while (start > 0 && list[start - 1] && list[start - 1].box_group === group) start--;
  let end = idx + 1;
  while (end < list.length && list[end] && list[end].box_group === group) end++;
  return { start, end, group, blocks: list.slice(start, end) };
}

/** The contiguous run of blocks sharing `block`'s column row (null when the
 *  block is not in a column row). */
function columnRowRunOf(block, blocks) {
  const list = Array.isArray(blocks) ? blocks : [];
  const n = block && (block.columns || 0);
  if (n < 2) return null;
  const group = block.column_group || null;
  const same = (b) => b && b.columns === n && (!group || b.column_group === group);
  const idx = list.indexOf(block);
  if (idx < 0) return null;
  let start = idx;
  while (start > 0 && same(list[start - 1])) start--;
  let end = idx + 1;
  while (end < list.length && same(list[end])) end++;
  return { start, end, blocks: list.slice(start, end) };
}

const isListType = (type) => type === "bullet" || type === "numbered" || type === "todo";

/** The contiguous run of list items around `block` (null when `block` is not
 *  a list item). Slides group consecutive list items as one list group, so a
 *  box action on a list item targets the whole list. */
function listRunOf(block, blocks) {
  const list = Array.isArray(blocks) ? blocks : [];
  if (!block || !isListType(block.type)) return null;
  const idx = list.indexOf(block);
  if (idx < 0) return null;
  let start = idx;
  while (start > 0 && list[start - 1] && isListType(list[start - 1].type)) start--;
  let end = idx + 1;
  while (end < list.length && list[end] && isListType(list[end].type)) end++;
  return { start, end, blocks: list.slice(start, end) };
}

/** Blocks that a box action on `block` applies to: the box group when boxed,
 *  otherwise the column row when in one, otherwise the selected block(s),
 *  otherwise a list item's whole list, otherwise the block itself. */
export function boxTargetBlocks(block, blocks, selection = null) {
  const list = Array.isArray(blocks) ? blocks : [];
  const inBox = boxRunOf(block, list);
  if (inBox) return inBox.blocks;
  const row = columnRowRunOf(block, list);
  if (row) return row.blocks;
  if (selection && selection.size > 1) {
    const picked = list.filter((b) => b && (selection.has(b.__uid) || selection.has(String(b.__uid))));
    if (picked.length) return picked;
  }
  const listRun = listRunOf(block, list);
  if (listRun) return listRun.blocks;
  return block ? [block] : [];
}

function clearBox(block) {
  delete block.box_group;
  delete block.box_variant;
  delete block.box_title;
}

/** Apply a `::: box` operation to the block(s) the target resolves to.
 *  Ops: "wrap", "unwrap", `variant:<name>`, `title:<text>`.
 *  Returns `{ focusUid }` when the page changed, otherwise null. */
export function boxOp(block, blocks, op, opts = {}) {
  const list = Array.isArray(blocks) ? blocks : [];
  if (!block) return null;
  const name = String(op || "");
  if (name === "wrap") {
    if (block.box_group) return null;
    // When a selection is active, wrap exactly the selected blocks; a single
    // block in a column row wraps the whole row (like `::: box` around
    // `::: columns`).
    const targets = boxTargetBlocks(block, list, opts.selection || null);
    if (!targets.length) return null;
    if (targets.some((b) => b.box_group)) return null;
    const group = typeof opts.newGroupId === "function" ? opts.newGroupId() : `box-${Date.now().toString(36)}`;
    for (const b of targets) {
      b.box_group = group;
      b.box_variant = "note";
      b.box_title = "";
    }
    return { focusUid: block.__uid };
  }
  if (name === "unwrap") {
    const run = boxRunOf(block, list);
    if (!run) return null;
    for (const b of run.blocks) clearBox(b);
    return { focusUid: block.__uid };
  }
  if (name.startsWith("variant:")) {
    const variant = normalizeVariant(name.slice("variant:".length));
    if (!variant) return null;
    const run = boxRunOf(block, list);
    if (!run) return null;
    for (const b of run.blocks) b.box_variant = variant;
    return { focusUid: block.__uid };
  }
  if (name.startsWith("title:")) {
    const run = boxRunOf(block, list);
    if (!run) return null;
    const title = name.slice("title:".length).trim();
    for (const b of run.blocks) b.box_title = title;
    return { focusUid: block.__uid };
  }
  return null;
}
