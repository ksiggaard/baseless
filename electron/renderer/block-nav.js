// Pure arrow-key block navigation. Classifies blocks as text (caret lives in
// the block), select (non-text block selected as a block), or skip (divider).
// `moveBlock(blocks, fromIndex, direction)` returns the next stop:
//   { index, mode: "focus", caret: "start" | "end" }  — focus a text block
//   { index, mode: "select" }                         — select a non-text block
//   { index: -1, mode: "title" }                      — go back to the title
//   null                                              — no further block
// ArrowUp always lands with the caret at the END of text; ArrowDown at the START.

const TEXT_TYPES = new Set(["paragraph", "h1", "h2", "h3", "h4", "bullet", "numbered", "todo", "quote", "code", "raw"]);
const SELECT_TYPES = new Set(["pagelink", "image", "link", "table"]);

export function navKind(type) {
  if (TEXT_TYPES.has(type)) return "text";
  if (SELECT_TYPES.has(type)) return "select";
  return "skip";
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
