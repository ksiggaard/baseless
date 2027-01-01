// Pure model for moving whole blocks between pages (dragging a block handle
// onto a page in the sidebar, ADR-0071). Source blocks keep their runtime ids
// for the open editor; blocks appended to the target page are plain persisted
// block objects with no runtime fields or column-row placement.

function clone(value) {
  if (value === undefined) return undefined;
  try { return structuredClone(value); } catch { return JSON.parse(JSON.stringify(value)); }
}

function transferableBlock(block) {
  const out = {};
  for (const [key, value] of Object.entries(block || {})) {
    if (key.startsWith("__")) continue;
    if (key === "columns" || key === "column" || key === "column_group" || key === "column_weight" || key === "box_group" || key === "box_variant" || key === "box_title") continue;
    out[key] = clone(value);
  }
  return out;
}

/** Compact column rows left behind in the source after blocks were removed. */
function compactColumnRows(blocks) {
  let i = 0;
  while (i < blocks.length) {
    const first = blocks[i];
    if ((first && first.columns || 0) < 2) { i++; continue; }
    const columns = first.columns;
    const group = first.column_group;
    let end = i + 1;
    while (end < blocks.length) {
      const next = blocks[end];
      if (!((next && next.columns || 0) === columns && (!group || next.column_group === group))) break;
      end++;
    }
    const row = blocks.slice(i, end);
    const used = [...new Set(row.map((b) => b.column || 0))].sort((a, b) => a - b);
    if (used.length >= 2) {
      for (const b of row) {
        b.columns = used.length;
        b.column = used.indexOf(b.column || 0);
      }
    } else {
      for (const b of row) {
        b.columns = 0;
        b.column = 0;
        delete b.column_group;
      }
    }
    i = end;
  }
  return blocks;
}

/** Plan moving the blocks whose runtime `__uid` is in `movedUids` out of
 *  `sourceBlocks` and appending them, in source order, to `targetBlocks`.
 *  Returns null when none of the ids exist or `movedUids` is empty. */
export function planBlockMoveToPage(sourceBlocks, movedUids, targetBlocks) {
  const source = Array.isArray(sourceBlocks) ? sourceBlocks : [];
  const uids = movedUids instanceof Set
    ? new Set([...movedUids].map(String))
    : new Set((Array.isArray(movedUids) ? movedUids : []).map(String));
  if (!uids.size) return null;

  const moved = [];
  const kept = [];
  for (const block of source) {
    if (block && block.__uid != null && uids.has(String(block.__uid))) moved.push(block);
    else if (block) kept.push(clone(block));
  }
  if (!moved.length) return null;

  const sourceBlocksOut = compactColumnRows(kept);
  if (!sourceBlocksOut.length) sourceBlocksOut.push({ type: "paragraph", text: "" });

  const transferred = moved.map(transferableBlock);
  const target = Array.isArray(targetBlocks) ? targetBlocks.map(clone) : [];
  const targetBlocksOut = [...target, ...transferred];
  return { sourceBlocks: sourceBlocksOut, targetBlocks: targetBlocksOut, movedCount: transferred.length };
}


/** Plan copying the blocks whose runtime `__uid` is in `copiedUids` to the
 *  end of `targetBlocks` without changing `sourceBlocks`. Returns null when
 *  none of the ids exist or `copiedUids` is empty. */
export function planBlockCopyToPage(sourceBlocks, copiedUids, targetBlocks) {
  const source = Array.isArray(sourceBlocks) ? sourceBlocks : [];
  const uids = copiedUids instanceof Set
    ? new Set([...copiedUids].map(String))
    : new Set((Array.isArray(copiedUids) ? copiedUids : []).map(String));
  if (!uids.size) return null;
  const copied = source.filter((block) => block && block.__uid != null && uids.has(String(block.__uid)));
  if (!copied.length) return null;
  const transferred = copied.map(transferableBlock);
  const target = Array.isArray(targetBlocks) ? targetBlocks.map(clone) : [];
  return { targetBlocks: [...target, ...transferred], copiedCount: transferred.length };
}
