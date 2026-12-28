// Pure arrow-key block navigation. Classifies blocks as text (caret lives in
// the block), select (non-text block selected as a block), or skip (divider).
// `moveBlock(blocks, fromIndex, direction)` returns the next stop:
//   { index, mode: "focus", caret: "start" | "end" }  — focus a text block
//   { index, mode: "select" }                         — select a non-text block
//   { index: -1, mode: "title" }                      — go back to the title
//   null                                              — no further block
// ArrowUp always lands with the caret at the END of text; ArrowDown at the START.

const TEXT_TYPES = new Set(["paragraph", "h1", "h2", "h3", "h4", "bullet", "numbered", "todo", "quote", "code", "raw"]);
// Every non-text block can be selected with the keyboard so Delete/Backspace
// removes images, tables, inline databases, links, page links and dividers.
const SELECT_TYPES = new Set(["pagelink", "image", "audio", "video", "link", "table", "inlinedb", "divider", "step", "spoiler"]);
const LIST_TYPES = new Set(["bullet", "numbered", "todo"]);

export function navKind(type) {
  if (TEXT_TYPES.has(type)) return "text";
  if (SELECT_TYPES.has(type)) return "select";
  return "skip";
}

export function isTextBlockType(type) {
  return TEXT_TYPES.has(type);
}

export function moveBlock(blocks, fromIndex, direction) {
  const list = Array.isArray(blocks) ? blocks : [];
  const step = direction === "up" ? -1 : 1;
  const caret = direction === "up" ? "end" : "start";
  let i = fromIndex + step;
  while (i >= 0 && i < list.length) {
    const kind = navKind(list[i]?.type);
    if (kind === "skip") {
      i += step;
      continue;
    }
    return kind === "text" ? { index: i, mode: "focus", caret } : { index: i, mode: "select" };
  }
  // Ran out of blocks: going up from the first block goes back to the title.
  if (direction === "up") return { index: -1, mode: "title" };
  return null;
}

/** Horizontal arrow navigation (ArrowLeft / ArrowRight): move to the adjacent
 *  text block with the caret at the end (left) or start (right), or select an
 *  adjacent non-text block. Never jumps to the title and skips divider blocks.
 *  Returns null at the edge of the editor. */
export function moveBlockSideways(blocks, fromIndex, direction) {
  const list = Array.isArray(blocks) ? blocks : [];
  const step = direction === "left" ? -1 : 1;
  const caret = direction === "left" ? "end" : "start";
  let i = fromIndex + step;
  while (i >= 0 && i < list.length) {
    const kind = navKind(list[i]?.type);
    if (kind === "skip" || list[i]?.type === "divider") {
      i += step;
      continue;
    }
    return kind === "text" ? { index: i, mode: "focus", caret } : { index: i, mode: "select" };
  }
  return null;
}

/** Nearest text block index in `direction` from `fromIndex` (for Shift+Arrow
 *  multi-block selection); non-text blocks and dividers are spanned over. */
export function moveBlockForSelection(blocks, fromIndex, direction) {
  const list = Array.isArray(blocks) ? blocks : [];
  const step = direction === "up" ? -1 : 1;
  let i = fromIndex + step;
  while (i >= 0 && i < list.length) {
    if (navKind(list[i]?.type) === "text") return i;
    i += step;
  }
  return null;
}

/** Plan a block deletion. Returns the new array plus the block/caret to focus.
 *  Deleting the last remaining block leaves one empty paragraph so the editor
 *  never becomes unusable. */
export function deleteBlockAt(blocks, index) {
  const list = Array.isArray(blocks) ? blocks : [];
  if (index < 0 || index >= list.length) return { blocks: list.slice(), focus: null };
  const next = list.slice();
  next.splice(index, 1);
  if (next.length === 0) {
    next.push({ type: "paragraph", text: "" });
    return { blocks: next, focus: { index: 0, caret: "start" } };
  }
  if (index >= next.length) return { blocks: next, focus: { index: next.length - 1, caret: "end" } };
  return { blocks: next, focus: { index, caret: "start" } };
}

/** Plan deleting several blocks at once (marquee/keyboard selection or menu).
 *  Returns the remaining blocks plus a focus target: the next text block at or
 *  after the first removed index (caret start), otherwise the previous text
 *  block (caret end), otherwise any text block, otherwise null. Deleting every
 *  block leaves one empty paragraph so the editor stays usable. */
export function deleteBlocksAt(blocks, indices) {
  const list = Array.isArray(blocks) ? blocks : [];
  const remove = new Set((Array.isArray(indices) ? indices : []).filter((i) => Number.isInteger(i) && i >= 0 && i < list.length));
  if (!remove.size) return { blocks: list.slice(), focus: null };
  const first = Math.min(...remove);
  const next = list.filter((_, i) => !remove.has(i));
  if (!next.length) {
    next.push({ type: "paragraph", text: "" });
    return { blocks: next, focus: { index: 0, caret: "start" } };
  }
  for (let i = first; i < next.length; i++) {
    if (navKind(next[i]?.type) === "text") return { blocks: next, focus: { index: i, caret: "start" } };
  }
  for (let i = Math.min(first - 1, next.length - 1); i >= 0; i--) {
    if (navKind(next[i]?.type) === "text") return { blocks: next, focus: { index: i, caret: "end" } };
  }
  const any = next.findIndex((b) => navKind(b?.type) === "text");
  return { blocks: next, focus: any >= 0 ? { index: any, caret: "start" } : null };
}

/** What Backspace should do for a text block. `delete` removes the block
 *  outright (empty blocks, including empty list items and the first block);
 *  `outdent` dedents an indented list item; `merge-prev` joins into the
 *  previous text block. */
export function backspaceIntent(block, index, blocks, caretAtStart) {
  if (!block) return "none";
  if (!TEXT_TYPES.has(block.type)) return "delete";
  if ((block.text || "") === "") return "delete";
  if (!caretAtStart) return "none";
  if (LIST_TYPES.has(block.type) && (block.depth || 0) > 0) return "outdent";
  if (index > 0 && TEXT_TYPES.has(blocks[index - 1]?.type)) return "merge-prev";
  return "none";
}

/** What the Delete key should do for a focused block. Empty and non-text
 *  blocks are removed directly; at the end of a text block the next text block
 *  is merged into it. */
/** When Escape clears a multi-block selection, choose a text block to focus
 *  so the caret (and arrow-key navigation) returns to the page. The active
 *  selected text block wins; otherwise the first selected text block, then the
 *  nearest text block to the selection. */
export function selectionEscapeFocusUid(blocks, selectedUids, activeUid) {
  const list = Array.isArray(blocks) ? blocks : [];
  const selected = new Set((Array.isArray(selectedUids) ? selectedUids : []).map(String));
  const isText = (b) => !!b && TEXT_TYPES.has(b.type);
  const uidOf = (b) => (b && b.__uid != null ? String(b.__uid) : "");
  if (activeUid != null && selected.has(String(activeUid))) {
    const active = list.find((b) => uidOf(b) === String(activeUid));
    if (isText(active)) return uidOf(active);
  }
  const firstSelectedText = list.find((b) => selected.has(uidOf(b)) && isText(b));
  if (firstSelectedText) return uidOf(firstSelectedText);
  const firstIdx = list.findIndex((b) => selected.has(uidOf(b)));
  if (firstIdx >= 0) {
    for (let i = firstIdx + 1; i < list.length; i++) if (isText(list[i])) return uidOf(list[i]);
    for (let i = firstIdx - 1; i >= 0; i--) if (isText(list[i])) return uidOf(list[i]);
  }
  const any = list.find(isText);
  return any ? uidOf(any) : null;
}

/** ArrowDown on the last block creates an empty paragraph below unless that
 *  block is already empty (Enter is how you add more blocks once there). */
export function arrowDownCreatesBlock(blocks, index) {
  const list = Array.isArray(blocks) ? blocks : [];
  if (index < 0 || index !== list.length - 1) return false;
  const block = list[index];
  if (!block) return false;
  if (TEXT_TYPES.has(block.type)) return String(block.text || "").trim() !== "";
  return true;
}

export function deleteIntent(block, index, blocks, caretAtEnd) {
  if (!block) return "none";
  if (!TEXT_TYPES.has(block.type)) return "delete";
  if ((block.text || "") === "") return "delete";
  if (!caretAtEnd) return "none";
  if (index + 1 < blocks.length && TEXT_TYPES.has(blocks[index + 1]?.type)) return "merge-next";
  return "none";
}
