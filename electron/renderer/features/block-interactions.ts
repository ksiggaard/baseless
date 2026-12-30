// Cross-block text selection, block drag/drop, marquee selection and clipboard.
import { isElementPrivate } from "../workspace-ui.js";
import { navKind, deleteBlocksAt, selectionEscapeFocusUid } from "../block-nav.js";
import { planBlockMoveToPage, planBlockCopyToPage } from "../block-move-model.js";
import { insertCol } from "../table-block.js";
import { EMPTY_PARAGRAPH_MARKER } from "../md-blocks.js";
import { captionMarkdownForBlock as captionMarkdown } from "../caption-block.js";
import type { ElBuilder } from "./types.js";

export interface BlockInteractionsContext {
  api: any;
  blockEditorData: any;
  blocksCommit: any;
  closeBlockMenu: any;
  columnRowOf: any;
  currentReadonly: any;
  defaultTypeIcon: any;
  domToMarkdown: any;
  editorBlocks: any;
  focusBlock: any;
  getBlockMenu: any;
  getBodySaveTimer: () => any;
  getRowMarquee: () => any;
  inlineTokens: any;
  insertImageFromFile: any;
  newColumnGroupId: any;
  plainTextOfMarkdown: any;
  recordPageHistory: any;
  refresh: any;
  render: any;
  renderBlockMenu: any;
  renderIconEl: any;
  rerenderFormatBar: any;
  rerenderMain: any;
  savePageRequest: any;
  selectBlockForKeyboard: any;
  setBlockMenu: any;
  showToast: any;
  startRowMarquee: any;
  state: any;
  tokensToMarkdown: any;
  workspaceReadonly: any;
  el: ElBuilder;
}

export function createBlockInteractionsFeature(ctx: BlockInteractionsContext) {
  const { api, blockEditorData, blocksCommit, closeBlockMenu, columnRowOf, currentReadonly, defaultTypeIcon, domToMarkdown, editorBlocks, focusBlock, getBlockMenu, getBodySaveTimer, getRowMarquee, inlineTokens, insertImageFromFile, newColumnGroupId, plainTextOfMarkdown, recordPageHistory, refresh, render, renderBlockMenu, renderIconEl, rerenderFormatBar, rerenderMain, savePageRequest, selectBlockForKeyboard, setBlockMenu, showToast, startRowMarquee, state, tokensToMarkdown, workspaceReadonly, el } = ctx;
  let caretDrag: any = null; // { anchorNode, anchorOffset }

  /** Convert a viewport point into a (node, offset) caret position inside a block editable. */
  function pointToCaret(x: any, y: any) {
    const rows = [...document.querySelectorAll(".block-editor .block-row")];
    if (rows.length === 0) return null;
    const range = document.caretRangeFromPoint ? document.caretRangeFromPoint(x, y) : null;
    if (range) {
      const n = range.startContainer;
      const nodeEl: any = n.nodeType === Node.ELEMENT_NODE ? n : n.parentElement;
      if (nodeEl?.closest?.('[contenteditable="true"]')) {
        // Clamp inside the closest editable (don't return a position in controls/chips).
        const ed = nodeEl.closest('[contenteditable="true"]');
        if (ed.contains(n) && (n === ed || ed.contains(range.startContainer))) {
          return { node: range.startContainer, offset: range.startOffset };
        }
      }
    }
    // Not over an editable (gutter, marker, block gap, divider): clamp to the nearest row by Y.
    let nearest = rows[0];
    let bestDist = Infinity;
    for (const row of rows) {
      const b = row.getBoundingClientRect();
      const d = y < b.top ? b.top - y : y > b.bottom ? y - b.bottom : 0;
      if (d < bestDist) { bestDist = d; nearest = row; }
    }
    const ed = nearest?.querySelector('[contenteditable="true"]');
    if (!ed) return null;
    const b = ed.getBoundingClientRect();
    const r = document.createRange();
    r.selectNodeContents(ed);
    // Above the editable → start; below → end; inside → proportional by vertical position.
    if (y <= b.top) r.collapse(true);
    else if (y >= b.bottom) r.collapse(false);
    else {
      // Find the caret from point in-editable, else approximate at the end.
      const r2 = document.caretRangeFromPoint ? document.caretRangeFromPoint(Math.max(b.left + 1, Math.min(x, b.right - 1)), y) : null;
      if (r2 && ed.contains(r2.startContainer)) return { node: r2.startContainer, offset: r2.startOffset };
      r.collapse(false);
    }
    return { node: r.startContainer, offset: r.startOffset };
  }

  const WORD_CHAR = /[\p{L}\p{N}_'\u2019-]/u;

  /** Select the word under a viewport point (double-click); returns true if selected. */
  function selectWordAtPoint(x: any, y: any) {
    const range = document.caretRangeFromPoint ? document.caretRangeFromPoint(x, y) : null;
    if (!range) return false;
    const node = range.startContainer;
    if (node.nodeType !== Node.TEXT_NODE) return false;
    const text = node.textContent || "";
    let i = Math.min(range.startOffset, text.length);
    const isWord = (c: any) => c && WORD_CHAR.test(c);
    if (!isWord(text[i]) && isWord(text[i - 1])) i -= 1; // clicked just after the word
    if (!isWord(text[i])) return false;
    let start = i;
    let end = i + 1;
    while (start > 0 && isWord(text[start - 1])) start--;
    while (end < text.length && isWord(text[end])) end++;
    const r = document.createRange();
    r.setStart(node, start);
    r.setEnd(node, end);
    const sel = window.getSelection();
    if (sel) { sel.removeAllRanges(); sel.addRange(r); }
    return true;
  }

  /** Select all text of an editable (triple-click). */
  function selectEditableContents(editable: any) {
    const r = document.createRange();
    r.selectNodeContents(editable);
    const sel = window.getSelection();
    if (sel) { sel.removeAllRanges(); sel.addRange(r); }
  }

  /** Shift-click extends the current text selection from its fixed anchor to the click. */
  function extendCaretSelection(e: any) {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return false;
    const anchorNode = sel.anchorNode;
    const anchorOffset = sel.anchorOffset;
    if (!anchorNode) return false;
    const anchorEl: any = anchorNode.nodeType === Node.ELEMENT_NODE ? anchorNode : anchorNode.parentElement;
    const anchorEditable = anchorEl?.closest?.('[contenteditable="true"]');
    if (!anchorEditable) return false;
    const pos = pointToCaret(e.clientX, e.clientY);
    if (!pos) return false;
    const posEl: any = pos.node.nodeType === Node.ELEMENT_NODE ? pos.node : pos.node.parentElement;
    if (!posEl?.closest?.('[contenteditable="true"]')) return false;
    e.preventDefault();
    (e.currentTarget as any)?.focus?.();
    sel.setBaseAndExtent(anchorNode, anchorOffset, pos.node, pos.offset);
    return true;
  }

  function beginCaretDrag(e: any) {
    const start = pointToCaret(e.clientX, e.clientY);
    const sel = window.getSelection();
    if (!start || !sel) return;
    sel.setBaseAndExtent(start.node, start.offset, start.node, start.offset);
    caretDrag = { anchorNode: start.node, anchorOffset: start.offset };

    const onMove = (ev: any) => {
      if (!caretDrag) return;
      if (ev.buttons === 0) { endCaretDrag(); return; }
      const pos = pointToCaret(ev.clientX, ev.clientY);
      if (!pos) return;
      ev.preventDefault();
      // Keep the anchor fixed; extend the focus to the pointer.
      // Re-read the live node from the selection anchor: if the anchor node was
      // detached by a re-render, use what we saved.
      window.getSelection()?.setBaseAndExtent(caretDrag.anchorNode, caretDrag.anchorOffset, pos.node, pos.offset);
    };
    const endCaretDrag = () => {
      caretDrag = null;
      document.removeEventListener("mousemove", onMove, true);
      document.removeEventListener("mouseup", endCaretDrag, true);
    };
    document.addEventListener("mousemove", onMove, true);
    document.addEventListener("mouseup", endCaretDrag, true);
  }

  /** Is the current selection non-empty and spanning more than one block? */
  function isMultiBlockSelection() {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return false;
    const range = sel.getRangeAt(0);
    const anc = range.commonAncestorContainer;
    const el: any = anc.nodeType === Node.ELEMENT_NODE ? anc : anc.parentElement;
    return !el?.closest?.('[contenteditable="true"]') && !!el?.closest?.(".block-editor");
  }

  /** Markdown of the content of `range` (a fragment within one block editable). */
  function rangeFragmentMarkdown(range: any) {
    const div = document.createElement("div");
    div.appendChild(range.cloneContents());
    return domToMarkdown(div);
  }

  /** Delete a multi-block selection, optionally inserting `insertText` at the junction. */
  function deleteMultiBlockSelection(insertText: any = "") {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return;
    const range = sel.getRangeAt(0);
    const blocks = editorBlocks();
    const rowOf = (node: any) => {
      const el = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
      return el?.closest?.(".block-row");
    };
    const startRow = rowOf(range.startContainer);
    const endRow = rowOf(range.endContainer);
    if (!startRow || !endRow) return;
    const startIdx = blocks.findIndex((b: any) => String(b.__uid) === String(startRow.dataset.blockUid));
    const endIdx = blocks.findIndex((b: any) => String(b.__uid) === String(endRow.dataset.blockUid));
    if (startIdx < 0 || endIdx < 0 || startIdx === endIdx) return;
    const startEd = startRow.querySelector('[contenteditable="true"]');
    const endEd = endRow.querySelector('[contenteditable="true"]');
    if (!startEd || !endEd) return;

    // Prefix = text of the start block before the selection begins.
    const before = document.createRange();
    before.selectNodeContents(startEd);
    before.setEnd(range.startContainer, range.startOffset);
    const prefix = rangeFragmentMarkdown(before);
    // Suffix = text of the end block after the selection ends.
    const after = document.createRange();
    after.selectNodeContents(endEd);
    after.setStart(range.endContainer, range.endOffset);
    const suffix = rangeFragmentMarkdown(after);

    const startBlock = blocks[startIdx];
    const mergedText = `${prefix}${insertText}${suffix}`;
    const caretOffset = before.toString().length + insertText.length;
    // Drop every block after the start block up to and including the end block.
    blocks.splice(startIdx + 1, endIdx - startIdx);
    startBlock.text = mergedText;
    if (sel) sel.removeAllRanges();
    blocksCommit();
    rerenderMain();
    focusBlock(startBlock.__uid, "start", caretOffset);
  }

  /** Set the selection from plain-text character offsets inside two blocks. */
  function selectPlainOffsets(startUid: any, startOff: any, endUid: any, endOff: any) {
    const findPos = (uid: any, offset: any) => {
      const row = document.querySelector(`[data-block-uid="${uid}"]`);
      const ed = row?.querySelector('[contenteditable="true"]');
      if (!ed) return null;
      const walker = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT);
      let remaining = offset;
      let n;
      while ((n = walker.nextNode())) {
        const len = (n.textContent || "").length;
        if (remaining <= len) return { node: n, offset: remaining };
        remaining -= len;
      }
      // Past the end: place at the end of the editable.
      const r = document.createRange();
      r.selectNodeContents(ed);
      r.collapse(false);
      return { node: r.startContainer, offset: r.startOffset };
    };
    const a = findPos(startUid, startOff);
    const b = findPos(endUid, endOff);
    if (!a || !b) return;
    window.getSelection()?.setBaseAndExtent(a.node, a.offset, b.node, b.offset);
  }

  /** Format every selected fragment in a multi-block text selection. */
  function applyFormatToMultiBlockSelection(kind: any, value: any) {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return;
    const range = sel.getRangeAt(0);
    const blocks = editorBlocks();
    const rowOf = (node: any) => {
      const el = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
      return el?.closest?.(".block-row");
    };
    const startRow = rowOf(range.startContainer);
    const endRow = rowOf(range.endContainer);
    if (!startRow || !endRow) return;
    const startIdx = blocks.findIndex((b: any) => String(b.__uid) === String(startRow.dataset.blockUid));
    const endIdx = blocks.findIndex((b: any) => String(b.__uid) === String(endRow.dataset.blockUid));
    if (startIdx < 0 || endIdx < 0 || startIdx >= endIdx) return;

    // Split the selection into per-block fragments of markdown.
    const frags = []; // { block, ed, prefixMd, fragMd, suffixMd }
    for (let i = startIdx; i <= endIdx; i++) {
      const block = blocks[i];
      const row = document.querySelector(`[data-block-uid="${block.__uid}"]`);
      const ed = row?.querySelector('[contenteditable="true"]');
      if (!ed) { frags.push({ block, ed: null, skip: true, prefixMd: "", fragMd: "", suffixMd: "" }); continue; }
      const isCodeBlock = block.type === "code" || block.type === "raw";
      // Code/raw blocks are plain text; inline markdown formatting doesn't apply there.
      if (isCodeBlock) { frags.push({ block, ed, skip: true, prefixMd: "", fragMd: "", suffixMd: "" }); continue; }
      let prefixMd = "";
      let suffixMd = "";
      let fragMd = "";
      if (i === startIdx) {
        const pre = document.createRange();
        pre.selectNodeContents(ed);
        pre.setEnd(range.startContainer, range.startOffset);
        prefixMd = rangeFragmentMarkdown(pre);
        const fr = document.createRange();
        fr.selectNodeContents(ed);
        fr.setStart(range.startContainer, range.startOffset);
        fragMd = rangeFragmentMarkdown(fr);
      } else if (i === endIdx) {
        const fr = document.createRange();
        fr.selectNodeContents(ed);
        fr.setEnd(range.endContainer, range.endOffset);
        fragMd = rangeFragmentMarkdown(fr);
        const suf = document.createRange();
        suf.selectNodeContents(ed);
        suf.setStart(range.endContainer, range.endOffset);
        suffixMd = rangeFragmentMarkdown(suf);
      } else {
        fragMd = block.text || "";
      }
      frags.push({ block, ed, prefixMd, fragMd, suffixMd });
    }

    // Toggle semantics: if every selected token already carries the format, remove it.
    const allTokens = frags.filter((f: any) => !f.skip).flatMap((f: any) => inlineTokens(f.fragMd));
    if (allTokens.length === 0) return;
    let add = true;
    if (kind === "clear") add = false;
    else if (kind === "bold" || kind === "italic" || kind === "underline" || kind === "strike" || kind === "code") {
      add = !allTokens.every((t: any) => !!t[kind]);
    } else if (kind === "highlight" || kind === "color") {
      if (!value) add = false;
      else add = !allTokens.every((t: any) => t[kind] === value);
    } else if (kind === "link") {
      add = !allTokens.every((t: any) => t[kind] === value);
    }
    const applyTokens = (tokens: any) => {
      for (const t of tokens) {
        if (kind === "bold") t.bold = add;
        else if (kind === "italic") t.italic = add;
        else if (kind === "underline") t.underline = add;
        else if (kind === "strike") t.strike = add;
        else if (kind === "highlight") { if (add && value) t.highlight = value; else delete t.highlight; }
        else if (kind === "color") { if (add && value) t.color = value; else delete t.color; }
        else if (kind === "link") { if (add) t.link = value; else delete t.link; }
        else if (kind === "code") { t.code = add; }
        else if (kind === "clear") { t.bold = false; t.italic = false; t.underline = false; t.strike = false; t.code = false; delete t.link; delete t.highlight; delete t.color; }
      }
    };

    // Remember plain-text offsets so the selection can be restored after re-render.
    const startBlock: any = frags[0];
    const endBlock: any = frags[frags.length - 1];
    const startOff = plainTextOfMarkdown(startBlock.prefixMd).length;
    let endOff = 0;

    for (const f of frags) {
      if (f.skip) continue;
      const toks = inlineTokens(f.fragMd);
      applyTokens(toks);
      const formatted = tokensToMarkdown(toks);
      f.block.text = `${f.prefixMd}${formatted}${f.suffixMd}`;
      if (f === endBlock) endOff = plainTextOfMarkdown(`${f.prefixMd}${formatted}`).length;
    }
    blocksCommit();
    rerenderMain();
    selectPlainOffsets(startBlock.block.__uid, startOff, endBlock.block.__uid, endOff);
    rerenderFormatBar();
  }

  // ---- Block drag & drop reordering (mouse on the drag handle) ----
  let blockDrag: any = null; // { uid, startX, startY, dragging, dropIndex, indicator }

  function removeDropIndicator() {
    document.querySelector(".drop-indicator")?.remove();
  }

  /** Compute where the dragged block would land from the pointer's Y position.
   *  Returns the index in the full `blocks` array the block should be inserted at
   *  (after removing the dragged block), or null when unchanged. */
  /** Uids participating in a drag: the whole block selection when the dragged
   *  block is part of a marquee selection, otherwise just that block. */
  function dragGroupUids(uid: any) {
    const key = String(uid);
    if (state.selectedBlocks.has(key) && state.selectedBlocks.size > 1) return new Set(state.selectedBlocks);
    return new Set([key]);
  }

  function dropTargetIndex(clientY: any, groupUids: any) {
    const rows = [...document.querySelectorAll(".block-editor .block-row[data-block-uid]")];
    const remaining = editorBlocks().filter((b: any) => !groupUids.has(String(b.__uid)));
    // Map the row under the pointer back to its index in the block array so
    // hidden structural blocks (Slides divider headers, column wrappers) do not
    // throw off the insertion index.
    let insertAt = remaining.length;
    let indicatorY = null;
    for (const row of rows) {
      if (groupUids.has(String((row as HTMLElement).dataset.blockUid))) continue;
      const r = row.getBoundingClientRect();
      if (!r.height) continue;
      if (clientY <= r.top + r.height / 2) {
        const idx = remaining.findIndex((b: any) => String(b.__uid) === String((row as HTMLElement).dataset.blockUid));
        if (idx >= 0) insertAt = idx;
        indicatorY = r.top;
        break;
      }
      indicatorY = r.bottom;
    }
    if (indicatorY === null) {
      const ed = document.querySelector(".block-editor");
      indicatorY = ed ? ed.getBoundingClientRect().top : 0;
    }
    blockDrag.indicatorY = indicatorY;
    blockDrag.dropIndex = insertAt;
    return insertAt;
  }

  function renderDropIndicator(y: any, x: any, width: any) {
    let ind: any = document.querySelector(".drop-indicator");
    if (!ind) {
      ind = el("div", { class: "drop-indicator" });
      document.body.append(ind);
    }
    ind.style.top = `${Math.round(y - 1)}px`;
    ind.style.left = `${Math.round(x)}px`;
    ind.style.width = `${Math.round(width)}px`;
    ind.style.display = "block";
  }

  /** Compact a column row after blocks left it: renumber columns; collapse to
   *  plain blocks when fewer than 2 columns remain. */
  function compactColumnRow(rowBlocks: any) {
    const cols = [...new Set(rowBlocks.map((b: any) => b.column || 0))].sort((a: any, b: any) => a - b);
    if (cols.length >= 2) {
      for (const b of rowBlocks) {
        b.column = cols.indexOf(b.column || 0);
        b.columns = cols.length;
      }
    } else {
      for (const b of rowBlocks) {
        b.columns = 0;
        b.column = 0;
        delete b.column_group;
      }
    }
  }

  /** Take a block out of its column row (compacting what remains). */
  function detachFromColumns(block: any, blocks: any) {
    if ((block.columns || 0) < 2) return;
    const row = columnRowOf(block, blocks);
    if (row) compactColumnRow(row.rowBlocks.filter((b: any) => b !== block));
    block.columns = 0;
    block.column = 0;
    delete block.column_group;
  }

  /** Drop `draggedUid` as a new column to the left/right of `targetUid`. */
  function dropIntoColumn(draggedUid: any, targetUid: any, side: any) {
    const blocks = editorBlocks();
    const dragged = blocks.find((b: any) => String(b.__uid) === String(draggedUid));
    const target = blocks.find((b: any) => String(b.__uid) === String(targetUid));
    if (!dragged || !target || dragged === target) return false;
    // Plain blocks only: moving a whole column row's block is not supported here.
    const targetInRow = (target.columns || 0) >= 2;
    if (targetInRow && target.columns >= 4) return false;

    // Remove dragged from its current place first (and from its old column row).
    const fromIdx = blocks.indexOf(dragged);
    detachFromColumns(dragged, blocks);
    blocks.splice(fromIdx, 1);
    const tIdx = blocks.indexOf(target);

    if (targetInRow) {
      const row = columnRowOf(target, blocks);
      if (!row) return false;
      const newN = row.n + 1;
      if (newN > 4) return false;
      const insertCol = side === "left" ? (target.column || 0) : (target.column || 0) + 1;
      if (!row.group) {
        const gid = newColumnGroupId();
        for (const rb of row.rowBlocks) rb.column_group = gid;
        row.group = gid;
      }
      for (const rb of row.rowBlocks) {
        rb.columns = newN;
        if ((rb.column || 0) >= insertCol) rb.column = (rb.column || 0) + 1;
      }
      dragged.columns = newN;
      dragged.column = insertCol;
      dragged.column_group = row.group;
      // Insert inside the contiguous row run.
      const rowStart = blocks.indexOf(row.rowBlocks[0]);
      blocks.splice(rowStart + row.rowBlocks.length, 0, dragged);
      return true;
    }

    // Target is a plain block: create a 2-column row [dragged, target] or [target, dragged].
    const groupId = newColumnGroupId();
    dragged.columns = 2;
    target.columns = 2;
    dragged.column_group = groupId;
    target.column_group = groupId;
    if (side === "left") { dragged.column = 0; target.column = 1; }
    else { dragged.column = 1; target.column = 0; }
    if (side === "left") blocks.splice(tIdx, 0, dragged);
    else blocks.splice(tIdx + 1, 0, dragged);
    return true;
  }

  /** Vertical drop indicator at the left/right edge of a block: dropping there
   *  puts the dragged block beside it as a column. */
  function renderColumnDropIndicator(rowRect: any, side: any) {
    let ind: any = document.querySelector(".col-drop-indicator");
    if (!ind) {
      ind = el("div", { class: "col-drop-indicator" });
      document.body.append(ind);
    }
    const x = side === "left" ? rowRect.left - 6 : rowRect.right + 6;
    ind.style.left = `${Math.round(x)}px`;
    ind.style.top = `${Math.round(rowRect.top)}px`;
    ind.style.height = `${Math.round(Math.max(28, rowRect.height))}px`;
    ind.style.display = "block";
    // Hide the horizontal indicator while in column mode.
    const h: any = document.querySelector(".drop-indicator");
    if (h) h.style.display = "none";
    // Highlight the target row edge.
    document.querySelectorAll(".column-drop-target").forEach((r: any) => r.classList.remove("column-drop-target", "left", "right"));
    const targetRow = document.querySelector(`[data-block-uid="${blockDrag?.columnDrop?.targetUid}"]`);
    targetRow?.classList.add("column-drop-target", side);
  }

  /** Drop a block above/below a block that's inside a column: the dragged block
   *  joins that same column, stacked before/after the target. */
  function dropIntoColumnStack(draggedUid: any, targetUid: any, side: any) {
    const blocks = editorBlocks();
    const dragged = blocks.find((b: any) => String(b.__uid) === String(draggedUid));
    const target = blocks.find((b: any) => String(b.__uid) === String(targetUid));
    if (!dragged || !target || dragged === target) return false;
    if ((target.columns || 0) < 2) return false;
    const fromIdx = blocks.indexOf(dragged);
    detachFromColumns(dragged, blocks);
    blocks.splice(fromIdx, 1);
    const tIdx = blocks.indexOf(target);
    dragged.columns = target.columns;
    dragged.column = target.column || 0;
    dragged.column_group = target.column_group;
    blocks.splice(side === "before" ? tIdx : tIdx + 1, 0, dragged);
    return true;
  }

  /** Sidebar page row under the pointer while dragging a block handle. */
  function sidebarPageDropTarget(clientX: any, clientY: any, sourcePageId: any) {
    const under = document.elementFromPoint(clientX, clientY);
    const row = under?.closest?.('.sidebar-row[data-kind="page"][data-id], .compact-recent-btn[data-kind="page"][data-id]');
    if (!row) return null;
    const pageId = row.getAttribute("data-id") || (row as HTMLElement).dataset.id || "";
    if (!pageId || pageId === sourcePageId) return null;
    return { pageId, row };
  }

  /** Move dragged block(s) from the open source page to the end of another
   *  page (dragging onto a sidebar page row, ADR-0071). Saves the target first;
   *  if saving the source fails, restores the target before reporting. */
  async function moveBlocksToSidebarPage(sourcePageId: any, targetPageId: any, movedUids: any) {
    const sel = state.selection;
    if (sel.kind !== "page" || !sel.data || sel.id !== sourcePageId) return false;
    if (!targetPageId || targetPageId === sourcePageId) return false;
    if (currentReadonly()) { showToast("Read-only — cannot move blocks"); return false; }
    const uids = movedUids instanceof Set ? movedUids : new Set(movedUids || []);
    if (!uids.size) return false;
    clearTimeout(getBodySaveTimer());
    const targetRes = await api.request("page", { id: targetPageId });
    if (!targetRes.ok || !targetRes.result) {
      showToast(`Could not move block: ${targetRes.error || "target page not found"}`);
      return false;
    }
    const target = targetRes.result;
    const targetTitle = typeof target.title === "string" ? target.title : "";
    const targetBlocksBefore = Array.isArray(target.blocks) ? target.blocks : [];
    const plan = planBlockMoveToPage(editorBlocks(), uids, targetBlocksBefore);
    if (!plan) return false;
    const saveTarget = await savePageRequest( {
      id: targetPageId, title: targetTitle, blocks: plan.targetBlocks,
      ...(target.content_hash ? { base_hash: target.content_hash } : {}),
    });
    if (!saveTarget.ok) {
      showToast(`Could not move block: ${saveTarget.error || "target save failed"}`);
      return false;
    }
    const saveSource = await savePageRequest( {
      id: sourcePageId, title: sel.data.title || "", blocks: plan.sourceBlocks,
    });
    if (!saveSource.ok) {
      const rollback = await savePageRequest( {
        id: targetPageId, title: targetTitle, blocks: targetBlocksBefore,
      });
      showToast(rollback.ok
        ? `Could not move block: ${saveSource.error || "source save failed"}`
        : `Could not move block and could not restore the target page: ${saveSource.error || "source save failed"}`);
      return false;
    }
    const all = editorBlocks();
    all.splice(0, all.length, ...plan.sourceBlocks);
    state.selectedBlocks.clear();
    for (const key of Object.keys(state.drawingRefs || {})) {
      if (key.startsWith(`${sourcePageId}:`) || key.startsWith(`${targetPageId}:`)) delete state.drawingRefs[key];
    }
    sel.data.title = saveSource.result.title;
    sel.data.properties = saveSource.result.properties;
    sel.data.body = saveSource.result.body;
    recordPageHistory(sourcePageId, saveSource.result.title, all, 0);
    await refresh();
    rerenderMain();
    const name = target.title || "Untitled";
    showToast(`Moved ${plan.movedCount} block${plan.movedCount === 1 ? "" : "s"} to ${name}`);
    return true;
  }

  /** Copy block(s) from the open source page to the end of another page.
   *  The source page and its editor state are left untouched. */
  async function copyBlocksToPage(sourcePageId: any, targetPageId: any, movedUids: any) {
    const sel = state.selection;
    if (sel.kind !== "page" || !sel.data || sel.id !== sourcePageId) return false;
    if (!targetPageId || targetPageId === sourcePageId) return false;
    if (workspaceReadonly()) { showToast("Read-only — cannot copy blocks"); return false; }
    const uids = movedUids instanceof Set ? movedUids : new Set(movedUids || []);
    if (!uids.size) return false;
    const targetRes = await api.request("page", { id: targetPageId });
    if (!targetRes.ok || !targetRes.result) {
      showToast(`Could not copy block: ${targetRes.error || "target page not found"}`);
      return false;
    }
    const target = targetRes.result;
    const targetTitle = typeof target.title === "string" ? target.title : "";
    const targetBlocksBefore = Array.isArray(target.blocks) ? target.blocks : [];
    const plan = planBlockCopyToPage(editorBlocks(), uids, targetBlocksBefore);
    if (!plan) return false;
    const saveTarget = await savePageRequest( {
      id: targetPageId, title: targetTitle, blocks: plan.targetBlocks,
      ...(target.content_hash ? { base_hash: target.content_hash } : {}),
    });
    if (!saveTarget.ok) {
      showToast(`Could not copy block: ${saveTarget.error || "target save failed"}`);
      return false;
    }
    for (const key of Object.keys(state.drawingRefs || {})) {
      if (key.startsWith(`${targetPageId}:`)) delete state.drawingRefs[key];
    }
    await refresh();
    const name = target.title || "Untitled";
    showToast(`Copied ${plan.copiedCount} block${plan.copiedCount === 1 ? "" : "s"} to ${name}`);
    return true;
  }

  /** Searchable page picker for moving/copying selected blocks to another page. */
  function chooseBlockTargetPage({ title = "Choose page", excludeId = "" } = {}) {
    return new Promise((resolve: any) => {
      document.querySelectorAll(".block-page-overlay").forEach((n: any) => n.remove());
      const overlay = el("div", { class: "confirm-overlay block-page-overlay" });
      const close = (value: any) => {
        overlay.remove();
        document.removeEventListener("keydown", onKey, true);
        resolve(value);
      };
      const pages = (state.elements || []).filter((e: any) => e && e.kind === "page" && e.id !== excludeId);
      let filtered = pages;
      const input = el("input", { class: "form-input block-page-search", type: "search", placeholder: "Search pages…", autocomplete: "off", "aria-label": "Search pages" });
      const listEl = el("div", { class: "block-page-list", role: "listbox", "aria-label": "Pages" });
      const draw = () => {
        const q = input.value.trim().toLowerCase();
        filtered = pages.filter((p: any) => !q || `${p.title || ""} ${p.id}`.toLowerCase().includes(q));
        if (!filtered.length) {
          listEl.replaceChildren(el("div", { class: "block-page-empty" }, "No pages found"));
          return;
        }
        listEl.replaceChildren(...filtered.map((p: any) => {
          const iconEl = renderIconEl(p.icon, p.icon_image, { className: "block-page-icon", color: p.icon_color });
          return el("button", {
            class: "block-page-option", type: "button", role: "option",
            onclick: (e: any) => { e.preventDefault(); close(p.id); },
          },
            iconEl || defaultTypeIcon("page", "block-page-icon"),
            el("span", { class: "block-page-title" }, p.title || "Untitled"),
            isElementPrivate(p) ? el("span", { class: "block-page-private" }, "Private") : null,
          );
        }));
      };
      const onKey = (e: any) => {
        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(null); }
      };
      input.addEventListener("input", draw);
      input.addEventListener("keydown", (e: any) => {
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          const btns = [...listEl.querySelectorAll(".block-page-option")];
          if (!btns.length) return;
          e.preventDefault();
          const idx = btns.indexOf(document.activeElement);
          const next = e.key === "ArrowDown" ? (idx + 1) % btns.length : (idx <= 0 ? btns.length - 1 : idx - 1);
          btns[next].focus();
          return;
        }
        if (e.key === "Enter") {
          e.preventDefault();
          if (filtered[0]) close(filtered[0].id);
        }
      });
      overlay.append(el("div", { class: "confirm-dialog block-page-picker", role: "dialog", "aria-label": title },
        el("h3", {}, title),
        input,
        listEl,
        el("div", { class: "form-actions" },
          el("button", { class: "small-btn", type: "button", onclick: () => close(null) }, "Cancel"),
        ),
      ));
      overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(null); });
      document.addEventListener("keydown", onKey, true);
      document.body.append(overlay);
      draw();
      requestAnimationFrame(() => input.focus());
    });
  }

  async function moveOrCopyWithBlocksToPage(mode: any, group: any) {
    const sel = state.selection;
    if (sel.kind !== "page" || !sel.id || !sel.data) return;
    const uids = new Set((group || []).map((b: any) => String(b.__uid)));
    if (!uids.size) return;
    const targetId = await chooseBlockTargetPage({
      title: mode === "copy" ? "Copy blocks to page" : "Move blocks to page",
      excludeId: sel.id,
    });
    if (!targetId) return;
    if (mode === "copy") await copyBlocksToPage(sel.id, targetId, uids);
    else await moveBlocksToSidebarPage(sel.id, targetId, uids);
  }

  function startBlockDrag(e: any, block: any, blocks: any) {
    const handle = e.currentTarget;
    const startX = e.clientX;
    const startY = e.clientY;
    const groupUids = dragGroupUids(block.__uid);
    blockDrag = { uid: block.__uid, groupUids, startX, startY, dragging: false, dropIndex: null, indicatorY: null, pageDrop: null, pageDropRow: null };
    closeBlockMenu();

    const onMove = (ev: any) => {
      if (!blockDrag) return;
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!blockDrag.dragging && Math.hypot(dx, dy) < 5) return;
      if (!blockDrag.dragging) {
        blockDrag.dragging = true;
        document.body.classList.add("dragging-block");
        for (const uid of blockDrag.groupUids) {
          document.querySelector(`[data-block-uid="${uid}"]`)?.classList.add("block-dragging");
        }
      }
      // Sidebar page drop: dragging onto a page row moves the block(s) to the
      // end of that page's document instead of reordering the editor.
      const sourcePageId = state.selection.kind === "page" ? state.selection.id : null;
      const pageTarget = sourcePageId ? sidebarPageDropTarget(ev.clientX, ev.clientY, sourcePageId) : null;
      if (pageTarget) {
        if (blockDrag.pageDropRow !== pageTarget.row) {
          blockDrag.pageDropRow?.classList.remove("block-page-target");
          blockDrag.pageDropRow = pageTarget.row;
          blockDrag.pageDropRow.classList.add("block-page-target");
        }
        blockDrag.pageDrop = { pageId: pageTarget.pageId };
        blockDrag.columnDrop = null;
        blockDrag.columnInsert = null;
        document.querySelector(".col-drop-indicator")?.remove();
        document.querySelectorAll(".column-drop-target").forEach((r: any) => r.classList.remove("column-drop-target", "left", "right"));
        removeDropIndicator();
        return;
      }
      if (blockDrag.pageDropRow) {
        blockDrag.pageDropRow.classList.remove("block-page-target");
        blockDrag.pageDropRow = null;
      }
      blockDrag.pageDrop = null;
      // Over the sidebar but not on another page (e.g. a database row or the
      // current page): cancel the editor drop instead of using a stale index.
      if (document.elementFromPoint(ev.clientX, ev.clientY)?.closest?.(".sidebar, .sidebar-hover-panel")) {
        blockDrag.columnDrop = null;
        blockDrag.columnInsert = null;
        blockDrag.dropIndex = null;
        document.querySelector(".col-drop-indicator")?.remove();
        document.querySelectorAll(".column-drop-target").forEach((r: any) => r.classList.remove("column-drop-target", "left", "right"));
        removeDropIndicator();
        return;
      }
      // Column drop: hovering near the left/right edge of another block offers to
      // put the dragged block beside it as a new column (single block only).
      let colDrop = null;
      if (blockDrag.groupUids.size === 1) {
        const under = document.elementFromPoint(ev.clientX, ev.clientY);
        const row = under?.closest?.(".block-row");
        if (row && !blockDrag.groupUids.has(String((row as HTMLElement).dataset.blockUid))) {
          const rb = row.getBoundingClientRect();
          const zone = Math.min(60, rb.width * 0.25);
          let side = null;
          if (ev.clientX < rb.left + zone) side = "left";
          else if (ev.clientX > rb.right - zone) side = "right";
          if (side) {
            const tb = editorBlocks().find((b: any) => String(b.__uid) === String((row as HTMLElement).dataset.blockUid));
            if (tb && !(tb.columns >= 4)) {
              colDrop = { targetUid: String(tb.__uid), side, rect: rb };
            }
          }
        }
      }
      blockDrag.columnDrop = colDrop;
      if (colDrop) {
        blockDrag.columnInsert = null;
        renderColumnDropIndicator(colDrop.rect, colDrop.side);
        return;
      }
      // Inside a column: dropping above/below a column block stacks the dragged
      // block into that same column (before/after the target block).
      let colInsert = null;
      if (blockDrag.groupUids.size === 1) {
        const under = document.elementFromPoint(ev.clientX, ev.clientY);
        const row = under?.closest?.(".block-row");
        if (row && !blockDrag.groupUids.has(String((row as HTMLElement).dataset.blockUid))) {
          const tb = editorBlocks().find((b: any) => String(b.__uid) === String((row as HTMLElement).dataset.blockUid));
          if (tb && tb.columns >= 2) {
            const rb = row.getBoundingClientRect();
            const side = ev.clientY < rb.top + rb.height / 2 ? "before" : "after";
            colInsert = { targetUid: String(tb.__uid), side, rect: rb };
          }
        }
      }
      blockDrag.columnInsert = colInsert;
      if (colInsert) {
        document.querySelector(".col-drop-indicator")?.remove();
        const y = colInsert.side === "before" ? colInsert.rect.top : colInsert.rect.bottom;
        renderDropIndicator(y, colInsert.rect.left, colInsert.rect.width);
        return;
      }
      const ed = document.querySelector(".block-editor");
      if (!ed) return;
      const edRect = ed.getBoundingClientRect();
      dropTargetIndex(ev.clientY, blockDrag.groupUids);
      if (blockDrag.indicatorY != null) {
        renderDropIndicator(blockDrag.indicatorY, edRect.left + 30, edRect.width - 30);
      }
    };

    const onUp = async () => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
      const d = blockDrag;
      blockDrag = null;
      document.body.classList.remove("dragging-block");
      document.querySelectorAll(".block-dragging").forEach((r: any) => r.classList.remove("block-dragging"));
      document.querySelectorAll(".sidebar-row.block-page-target, .compact-recent-btn.block-page-target").forEach((r: any) => r.classList.remove("block-page-target"));
      document.querySelector(".col-drop-indicator")?.remove();
      document.querySelectorAll(".column-drop-target").forEach((r: any) => r.classList.remove("column-drop-target", "left", "right"));
      removeDropIndicator();
      if (!d) return;
      if (d.dragging && d.pageDrop) {
        const sourcePageId = state.selection.kind === "page" ? state.selection.id : null;
        if (sourcePageId) await moveBlocksToSidebarPage(sourcePageId, d.pageDrop.pageId, d.groupUids);
        return;
      }
      if (d.dragging && d.columnDrop) {
        if (dropIntoColumn(d.uid, d.columnDrop.targetUid, d.columnDrop.side)) {
          blocksCommit();
          rerenderMain();
        }
        return;
      }
      if (d.dragging && d.columnInsert) {
        if (dropIntoColumnStack(d.uid, d.columnInsert.targetUid, d.columnInsert.side)) {
          blocksCommit();
          rerenderMain();
        }
        return;
      }
      if (d.dragging) {
        const all = editorBlocks();
        const moved = all.filter((b: any) => d.groupUids.has(String(b.__uid)));
        if (moved.length === 0 || d.dropIndex == null) return;
        const remaining = all.filter((b: any) => !d.groupUids.has(String(b.__uid)));
        const to = Math.max(0, Math.min(remaining.length, d.dropIndex));
        remaining.splice(to, 0, ...moved);
        all.splice(0, all.length, ...remaining);
        blocksCommit();
        rerenderMain();
        return;
      }
      // A plain click (no movement) opens the context menu, as before.
      const r = handle.getBoundingClientRect();
      if (getBlockMenu() && getBlockMenu().uid === block.uid) { closeBlockMenu(); return; }
      setBlockMenu({ uid: block.__uid, x: r.right + 6, y: r.top, submenu: null });
      renderBlockMenu();
    };

    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  }

  // ---- Marquee (rectangle) selection of blocks -------------------------------
  // Dragging on empty space around the blocks (gutter, gaps, below the editor)
  // draws a selection rectangle; every block it touches becomes "selected".
  let marquee: any = null; // { startX, startY, dragging, rect, uids }

  function clearBlockSelection(opts: any = {}) {
    if (state.selectedBlocks.size === 0) return;
    const selected = [...state.selectedBlocks];
    const active = state.activeBlockUid;
    state.selectedBlocks.clear();
    document.querySelectorAll(".block-row.block-selected").forEach((r: any) => r.classList.remove("block-selected"));
    // Escape / clicking empty space should leave the caret in a block so
    // keyboard navigation keeps working without reaching for the mouse.
    if (opts.restoreFocus) {
      const uid = selectionEscapeFocusUid(editorBlocks(), selected, active);
      if (uid) focusBlock(uid, "end");
    }
  }

  function selectedBlockUidsInOrder() {
    return editorBlocks().filter((b: any) => state.selectedBlocks.has(String(b.__uid))).map((b: any) => String(b.__uid));
  }

  /** Delete all marquee-selected blocks (keeps one empty paragraph if all go). */
  function deleteSelectedBlocks() {
    const uids = new Set(selectedBlockUidsInOrder());
    if (uids.size === 0) return;
    const all = editorBlocks();
    const indices: any[] = [];
    all.forEach((b: any, i: any) => { if (uids.has(String(b.__uid))) indices.push(i); });
    const { blocks: next, focus } = deleteBlocksAt(all, indices);
    all.splice(0, all.length, ...next);
    state.selectedBlocks.clear();
    blocksCommit();
    rerenderMain();
    if (focus) {
      const target = next[focus.index];
      if (target && navKind(target.type) === "text") focusBlock(target.__uid, focus.caret);
      else if (target) selectBlockForKeyboard(target.__uid);
    }
  }

  // ---- Clipboard for block selections: copy / cut / paste -------------------
  let appClipboard: any = null; // { blocks: [{type,text,checked,depth}], text: "markdown" }

  /** Markdown-ish text for a block (for the system clipboard). */
  function blockMarkdownForClipboard(b: any) {
    const t = b.text || "";
    const md = (() => {
      switch (b.type) {
        case "h1": return `# ${t}`;
        case "h2": return `## ${t}`;
        case "h3": return `### ${t}`;
        case "h4": return `#### ${t}`;
        case "bullet": return `${"  ".repeat(b.depth || 0)}- ${t}`;
        case "numbered": return `${"  ".repeat(b.depth || 0)}1. ${t}`;
        case "todo": return `${"  ".repeat(b.depth || 0)}- [${b.checked ? "x" : " "}] ${t}`;
        case "quote": return `> ${t}`;
        case "spoiler": return "```spoiler\n" + t + "\n```";
        case "code": {
          const info = [b.lang || "", b.line_numbers ? "linenos" : "", b.preview_only ? "preview" : ""].filter(Boolean).join(" ");
          return "```" + info + "\n" + t + "\n```";
        }
        case "divider": return "---";
        case "step": return "+++";
        case "raw": return t;
        case "table": return "```table\n" + t + "\n```";
        case "paragraph": return t === "" ? EMPTY_PARAGRAPH_MARKER : t;
        default: return t;
      }
    })();
    const caption = captionMarkdown(b);
    return caption ? `${md}\n${caption}` : md;
  }

  /** Plain text of a multi-block TEXT selection (across the editable blocks). */
  function multiBlockSelectionText() {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return "";
    const range = sel.getRangeAt(0);
    const edits = [...document.querySelectorAll(".block-editor .block-editable")];
    const startIdx = edits.findIndex((e: any) => e.contains(range.startContainer));
    const endIdx = edits.findIndex((e: any) => e.contains(range.endContainer));
    if (startIdx < 0 || endIdx < 0) return "";
    const parts = [];
    for (let i = startIdx; i <= endIdx; i++) {
      const ed = edits[i];
      const r = document.createRange();
      if (!ed) continue;
      r.selectNodeContents(ed);
      if (i === startIdx) r.setStart(range.startContainer, range.startOffset);
      if (i === endIdx) r.setEnd(range.endContainer, range.endOffset);
      parts.push(r.toString());
    }
    return parts.join("\n");
  }

  /** Snapshot plain block objects for the app clipboard (keeps code lang/linenos). */
  function snapshotBlocks(blocks: any) {
    return blocks.map((b: any) => {
      const c: any = { type: b.type, text: b.text || "", checked: !!b.checked, depth: b.depth || 0 };
      if (b.type === "code") {
        if (b.lang) c.lang = b.lang;
        if (b.line_numbers) c.line_numbers = true;
        if (b.preview_only) c.preview_only = true;
      }
      if (b.caption) c.caption = b.caption;
      return c;
    });
  }

  function copyBlocks(blocks: any) {
    if (!blocks.length) return false;
    const copies = snapshotBlocks(blocks);
    const text = copies.map(blockMarkdownForClipboard).join("\n\n");
    appClipboard = { blocks: copies, text };
    try { navigator.clipboard.writeText(text).catch(() => {}); } catch { /* clipboard unavailable */ }
    showToast(`Copied ${copies.length} block(s)`);
    return true;
  }

  /** Remove the given blocks from the model (keeps one empty paragraph if all go). */
  function deleteBlocksByUids(uids: any) {
    const set = new Set(uids.map(String));
    if (set.size === 0) return;
    const all = editorBlocks();
    const indices: any[] = [];
    all.forEach((b: any, i: any) => { if (set.has(String(b.__uid))) indices.push(i); });
    const { blocks: next, focus } = deleteBlocksAt(all, indices);
    all.splice(0, all.length, ...next);
    state.selectedBlocks.clear();
    blocksCommit();
    rerenderMain();
    if (focus) {
      const target = next[focus.index];
      if (target && navKind(target.type) === "text") focusBlock(target.__uid, focus.caret);
      else if (target) selectBlockForKeyboard(target.__uid);
    }
  }

  function copySelectedBlocks() {
    const blocks = editorBlocks().filter((b: any) => state.selectedBlocks.has(String(b.__uid)));
    return copyBlocks(blocks);
  }

  function cutSelectedBlocks() {
    if (!copySelectedBlocks()) return false;
    deleteSelectedBlocks();
    showToast(`Cut ${appClipboard?.blocks?.length ?? 0} block(s)`);
    return true;
  }

  /** Insert the app clipboard blocks after the block with uid `afterUid` (or at the end). */
  function pasteCopiedBlocks(afterUid: any = null) {
    if (!appClipboard || !appClipboard.blocks?.length) return false;
    const data = blockEditorData();
    if (!data) return false;
    const all = data.blocks;
    const fresh = appClipboard.blocks.map((b: any) => {
      const nb: any = b.type === "todo" ? { type: b.type, text: b.text, checked: !!b.checked } : { type: b.type, text: b.text };
      if (b.depth) nb.depth = b.depth;
      if (b.type === "code") {
        if (b.lang) nb.lang = b.lang;
        if (b.line_numbers) nb.line_numbers = true;
        if (b.preview_only) nb.preview_only = true;
      }
      if (b.caption) nb.caption = b.caption;
      nb.__uid = data.__uid.next++;
      return nb;
    });
    let idx = -1;
    if (afterUid != null) idx = all.findIndex((b: any) => String(b.__uid) === String(afterUid));
    if (idx < 0) {
      // No specific anchor: after the last selected block or at the end.
      const selUids = selectedBlockUidsInOrder();
      const lastSel = selUids.length ? all.findIndex((b: any) => String(b.__uid) === selUids[selUids.length - 1]) : -1;
      idx = lastSel >= 0 ? lastSel : all.length - 1;
    }
    all.splice(idx + 1, 0, ...fresh);
    state.selectedBlocks.clear();
    blocksCommit();
    rerenderMain();
    focusBlock(fresh[0].__uid, "end");
    return true;
  }

  /** Clipboard keyboard handling for block selections and multi-block text selections. */
  function handleClipboardKeydown(e: any) {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
    const key = e.key.toLowerCase();
    if (key !== "c" && key !== "x" && key !== "v") return;
    // Don't hijack copy/paste inside inputs (title, rename, etc.).
    if (document.activeElement?.matches?.("input, textarea")) return;

    // 1) Marquee block selection (copy/cut blocks, paste after selection).
    if (state.selectedBlocks.size > 0 && key !== "v") {
      e.preventDefault();
      if (key === "c") copySelectedBlocks();
      else if (key === "x") cutSelectedBlocks();
      return;
    }
    if (key === "v" && appClipboard && state.selectedBlocks.size > 0) {
      e.preventDefault();
      pasteCopiedBlocks();
      return;
    }
    // 2) Multi-block TEXT selection.
    if (isMultiBlockSelection() && key !== "v") {
      e.preventDefault();
      const text = multiBlockSelectionText();
      try { navigator.clipboard.writeText(text).catch(() => {}); } catch { /* ignore */ }
      if (key === "x") deleteMultiBlockSelection("");
      return;
    }
    // 3) Paste app-copied blocks at the caret block (when the app clipboard is set).
    if (key === "v" && appClipboard) {
      const ae = document.activeElement;
      const row: any = ae?.closest?.(".block-row");
      const uid = row?.dataset?.blockUid;
      const sel = window.getSelection();
      if (row && document.querySelector(".block-editor")) {
        // If the OS clipboard carries an image, do NOT swallow the paste: the
        // paste event handler inserts an image block instead.
        const proceed = () => {
          e.preventDefault();
          // If the caret block is an empty paragraph, replace it with the pasted blocks.
          const blocks = editorBlocks();
          const b = blocks.find((x: any) => String(x.__uid) === String(uid));
          if (b && b.type === "paragraph" && !(b.text || "").trim() && sel?.isCollapsed) {
            const at = blocks.indexOf(b);
            const copies = appClipboard.blocks.map((src: any) => {
              const nb: any = src.type === "todo" ? { type: src.type, text: src.text, checked: !!src.checked } : { type: src.type, text: src.text };
              if (src.depth) nb.depth = src.depth;
              nb.__uid = blockEditorData().__uid.next++;
              return nb;
            });
            blocks.splice(at, 1, ...copies);
            blocksCommit();
            rerenderMain();
            focusBlock(copies[copies.length - 1].__uid, "end");
          } else {
            pasteCopiedBlocks(uid);
          }
        };
        if (navigator.clipboard?.read) {
          e.preventDefault();
          navigator.clipboard.read().then((items: any) => {
            const hasImage = items.some((it: any) => it.types.some((t: any) => t.startsWith("image/")));
            if (!hasImage) proceed();
            // If it has an image, do nothing: let the paste event fire? It was prevented;
            // so read the first image and insert it directly.
            else {
              const it = items.find((x: any) => x.types.some((t: any) => t.startsWith("image/")));
              const t = it.types.find((x: any) => x.startsWith("image/"));
              it.getType(t).then((blob: any) => insertImageFromFile(new File([blob], "pasted-image.png", { type: t }), uid));
            }
          }).catch(() => proceed());
          return;
        }
        proceed();
        return;
      }
    }
  }

  document.addEventListener("keydown", handleClipboardKeydown, true);

  // Image paste when focus is NOT inside a block editable (title, sidebar, or
  // nothing focused): append an image block at the end of the open page.
  document.addEventListener("paste", (e: any) => {
    if (state.selection.kind !== "page") return;
    const ae = document.activeElement;
    if (ae?.closest?.(".block-editable, .code-input")) return; // block paste handles it
    if (ae?.matches?.("input, textarea")) return; // don't hijack pasting text into title
    const files = [...(e.clipboardData?.files || [])].filter((f: any) => f.type.startsWith("image/"));
    if (!files.length) return;
    e.preventDefault();
    for (const f of files) insertImageFromFile(f, null);
  });

  // Dropping files outside the block editor must not navigate the window to the file.
  window.addEventListener("dragover", (e: any) => { if ([...(e.dataTransfer?.types || [])].includes("Files")) e.preventDefault(); });
  window.addEventListener("drop", (e: any) => { if ([...(e.dataTransfer?.types || [])].includes("Files")) e.preventDefault(); });

  function updateMarquee(x: any, y: any) {
    const m = marquee;
    const r = m.rect;
    const left = Math.min(m.startX, x);
    const top = Math.min(m.startY, y);
    const width = Math.abs(x - m.startX);
    const height = Math.abs(y - m.startY);
    r.style.left = `${left}px`;
    r.style.top = `${top}px`;
    r.style.width = `${width}px`;
    r.style.height = `${height}px`;
    const sel = new Set();
    for (const row of document.querySelectorAll(".block-editor .block-row")) {
      const b = row.getBoundingClientRect();
      const intersects = b.left < left + width && b.right > left && b.top < top + height && b.bottom > top;
      row.classList.toggle("block-selected", intersects);
      if (intersects) sel.add(String((row as HTMLElement).dataset.blockUid));
    }
    m.uids = sel;
  }

  function startMarquee(e: any) {
    const rect = el("div", { class: "marquee-rect" });
    marquee = { startX: e.clientX, startY: e.clientY, dragging: false, rect, uids: new Set() };
    const onMove = (ev: any) => {
      if (!marquee) return;
      if (!marquee.dragging) {
        if (Math.hypot(ev.clientX - marquee.startX, ev.clientY - marquee.startY) < 4) return;
        marquee.dragging = true;
        document.body.classList.add("marquee-active");
        document.body.append(marquee.rect);
      }
      ev.preventDefault();
      updateMarquee(ev.clientX, ev.clientY);
    };
    const onUp = () => {
      document.removeEventListener("mousemove", onMove, true);
      document.removeEventListener("mouseup", onUp, true);
      const m = marquee;
      marquee = null;
      document.body.classList.remove("marquee-active");
      m?.rect.remove();
      if (!m) return;
      if (m.dragging) {
        // Commit: keep the class on the intersected rows and store the selection.
        state.selectedBlocks = new Set(m.uids);
        for (const row of document.querySelectorAll(".block-editor .block-row")) {
          row.classList.toggle("block-selected", state.selectedBlocks.has(String((row as HTMLElement).dataset.blockUid)));
        }
      } else {
        // A plain click on empty space clears the block selection and returns
        // keyboard focus to the page.
        clearBlockSelection({ restoreFocus: true });
      }
    };
    document.addEventListener("mousemove", onMove, true);
    document.addEventListener("mouseup", onUp, true);
  }

  // A mousedown on empty space around the blocks starts a marquee selection.
  // Anything interactive (editables, buttons, inputs, controls, menus) is excluded
  // so normal clicks/typing are unaffected.
  document.addEventListener("mousedown", (e: any) => {
    if (e.button !== 0) return;
    if (state.selection.kind !== "page") return;
    const t = e.target;
    if (!(t instanceof Element)) return;
    if (!t.closest("main.main")) return;
    if (t.closest('[contenteditable="true"], button, input, textarea, select, a, .props-panel, .icon-btn, .block-menu, .page-menu, .fmt-bar, .icon-picker, .slash-menu, .linkpage-picker, .sidebar, .topstrip, .slide-section-head')) return;
    startMarquee(e);
  }, true);

  // Dragging on a database table row/background or a list row draws a
  // row-selection rectangle. Interactive controls are excluded so editing and
  // drag-reordering keep working normally; list rows are buttons, so their drag
  // gesture is pending until movement starts and the follow-up click is
  // suppressed after a real drag.
  document.addEventListener("mousedown", (e: any) => {
    if (e.button !== 0 || getRowMarquee()) return;
    if (state.selection.kind !== "database" || !state.selection.data || state.revision) return;
    const t = e.target;
    if (!(t instanceof Element)) return;
    let editor = t.closest(".db-table-editor");
    if (!editor) {
      if (!t.closest("main.main")) return;
      editor = document.querySelector("main.main .db-table-editor");
      if (!editor) return;
    }
    const list = t.closest(".db-list[data-table-id]");
    if (list) {
      const tableId = (list as HTMLElement).dataset.tableId;
      const listItem = t.closest(".db-list-item[data-row-id]");
      if (listItem) {
        const innerControl = t.closest('input, textarea, select, a, [contenteditable="true"]');
        if (innerControl) return;
        const innerButton = t.closest("button");
        if (innerButton && innerButton !== listItem) return;
        startRowMarquee(e, tableId, { fromRowClick: true });
        return;
      }
      if (t.closest('button, input, textarea, select, a, [contenteditable="true"]')) return;
      startRowMarquee(e, tableId);
      return;
    }
    const grid = t.closest("table.db-grid[data-table-id]");
    if (grid) {
      const tr = t.closest("tbody tr[data-row-id]");
      if (!tr) return;
      if (t.closest('input, textarea, select, button, a, [contenteditable="true"], .cell-row-handle, .cell-row-check, .cell-title-inner, .cell-pills-btn, .place-btn, .prop-check, .cell-relation-edit, .cell-add-btn')) return;
      startRowMarquee(e, (grid as HTMLElement).dataset.tableId);
      return;
    }
    // Blank table/list/view area (below rows, the right-hand filler, scroll
    // wrapper, or the main margin around the database) starts a selection square.
    if (t.closest('button, input, textarea, select, a, [contenteditable="true"], thead, .db-view-bar, .db-sort-bar, .db-sel-bar, .db-view-tabs, .db-group-head, .db-load-more-row, .db-add-row, .placeholder, .view-title-row, .cover, .page-cover, .props-panel, .icon-btn, .page-menu, .fmt-bar')) return;
    const anyGrid = editor.querySelector("table.db-grid[data-table-id]");
    const anyList = editor.querySelector(".db-list[data-table-id]");
    const scope = anyGrid || anyList;
    if (!scope) return;
    startRowMarquee(e, (scope as HTMLElement).dataset.tableId);
  }, true);

  // ---- Block controls: hover "+", drag handle menu, active highlight ----
  return {
    pointToCaret, selectWordAtPoint, selectEditableContents, extendCaretSelection, beginCaretDrag,
    isMultiBlockSelection, rangeFragmentMarkdown, deleteMultiBlockSelection, selectPlainOffsets,
    applyFormatToMultiBlockSelection, removeDropIndicator, dragGroupUids, dropTargetIndex,
    renderDropIndicator, compactColumnRow, detachFromColumns, dropIntoColumn,
    renderColumnDropIndicator, dropIntoColumnStack, sidebarPageDropTarget, moveBlocksToSidebarPage,
    copyBlocksToPage, chooseBlockTargetPage, moveOrCopyWithBlocksToPage, startBlockDrag,
    clearBlockSelection, selectedBlockUidsInOrder, deleteSelectedBlocks, blockMarkdownForClipboard,
    multiBlockSelectionText, snapshotBlocks, copyBlocks, deleteBlocksByUids, copySelectedBlocks,
    cutSelectedBlocks, pasteCopiedBlocks, handleClipboardKeydown, updateMarquee, startMarquee,
    getBlockDrag: () => blockDrag, getMarquee: () => marquee, getAppClipboard: () => appClipboard,
  };
}
