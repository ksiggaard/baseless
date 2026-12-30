// Slides editor accordion: collapsible/reorderable slide sections, slide block
// list rendering, column-row operations and editor block dispatch.
import { isSlidesPageData, splitSlides, slideSettingsFor, slideNotesFor, isSlideSettingsBlock, reorderSlides, moveSlide } from "../slides-model.js";
import { applyNotesFormat } from "../presenter-model.js";
import type { ElBuilder } from "./types.js";

export interface SlidesAccordionContext {
  el: ElBuilder;
  state: any;
  blockEditorData: () => any;
  blocksCommit: () => void;
  columnRowOf: (block: any, blocks: any[]) => any;
  currentReadonly: () => boolean;
  editorBlocks: () => any[];
  newColumnGroupId: () => string;
  newEmptyBlock: () => any;
  openSlideSettingsPopover: (index: number, anchor: any) => void;
  renderBlockRow: (block: any, index: number, blocks: any[]) => any;
  rerenderMain: () => void;
  setSlideSpeakerNotes: (index: number, notes: string, opts?: any) => void;
  updateSlidesPreview: () => void;
}

export function createSlidesAccordionFeature(ctx: SlidesAccordionContext) {
  const {
    el, state, blockEditorData, blocksCommit, columnRowOf, currentReadonly, editorBlocks,
    newColumnGroupId, newEmptyBlock, openSlideSettingsPopover, renderBlockRow, rerenderMain,
    setSlideSpeakerNotes, updateSlidesPreview,
  } = ctx;
  let slidesCollapsedByPage = new Map();
  let slideDrag: any = null; // { fromIndex, pageId, dropRawIndex }

  function slidesCollapsedSet() {
    const sel = state.selection;
    const pageId = sel && sel.kind === "page" ? sel.id : "";
    if (!slidesCollapsedByPage.has(pageId)) slidesCollapsedByPage.set(pageId, new Set());
    return slidesCollapsedByPage.get(pageId);
  }

  function ensureMissingBlockUids(blocks: any) {
    const data = blockEditorData();
    if (!data) return;
    for (const b of blocks) {
      if (b && b.__uid == null) b.__uid = data.__uid.next++;
    }
  }

  function toggleSlideCollapsed(index: any, force?: any) {
    const set = slidesCollapsedSet();
    const collapsed = force == null ? !set.has(index) : !!force;
    if (collapsed) set.add(index); else set.delete(index);
    const section = document.querySelector(`.slide-section[data-slide-index="${index}"]`);
    if (!section) return;
    section.classList.toggle("collapsed", collapsed);
    const btn: any = section.querySelector(".slide-collapse-btn");
    if (btn) {
      btn.setAttribute("aria-expanded", collapsed ? "false" : "true");
      const label = collapsed ? "Expand slide" : "Collapse slide";
      btn.title = label;
      btn.setAttribute("aria-label", label);
    }
  }

  function activateSlideHeader(index: any) {
    state.slidesHeaderIndex = index;
    const sel = state.selection;
    if (sel && sel.kind === "page" && isSlidesPageData(sel.data)) updateSlidesPreview();
  }

  function slideSummaryText(blocks: any) {
    for (const b of Array.isArray(blocks) ? blocks : []) {
      if (!b || b.type === "divider" || b.type === "step" || isSlideSettingsBlock(b)) continue;
      if (typeof b.text === "string" && b.text.trim()) return b.text.replace(/\s+/g, " ").trim();
      if (b.type === "image") return "Image";
      if (b.type === "inlinedb") return "Inline database";
      if (b.type === "video") return "Video";
      if (b.type === "audio") return "Audio";
      if (b.type === "drawing") return "Drawing";
      if (b.type === "math") return "Math";
      if (b.type === "graph") return "Graph";
      if (b.type === "table") return "Table";
      if (b.type === "pagelink" || b.type === "link") return "Link";
    }
    return "";
  }

  /** Tooltip summary of the active settings for a slide header tune button. */
  function slideSettingsTitle(settings: any) {
    const s = settings && typeof settings === "object" ? settings : {};
    const parts = [];
    if (s.layout) parts.push(`layout: ${s.layout}`);
    if (s.background) parts.push("background image");
    if (s.backgroundGradient) parts.push(`${s.backgroundGradient} gradient`);
    if (s.transition) parts.push(`transition: ${s.transition}`);
    if (s.align) parts.push(`align: ${s.align}`);
    return parts.length ? `Slide settings — ${parts.join(", ")}` : "Slide settings";
  }

  function shiftCollapsedSlides(from: any, to: any) {
    const set = slidesCollapsedSet();
    if (!set.size || from === to) return;
    const next = new Set();
    for (const idx of set) {
      if (idx === from) next.add(to);
      else if (from < to && idx > from && idx <= to) next.add(idx - 1);
      else if (from > to && idx >= to && idx < from) next.add(idx + 1);
      else next.add(idx);
    }
    set.clear();
    for (const idx of next) set.add(idx);
  }

  function moveSlideAt(index: any, delta: any) {
    if (currentReadonly()) return;
    const blocks = editorBlocks();
    const count = splitSlides(blocks).length;
    const target = index + delta;
    if (target < 0 || target >= count) return;
    const next = moveSlide(blocks, index, delta);
    blocks.splice(0, blocks.length, ...next);
    ensureMissingBlockUids(blocks);
    shiftCollapsedSlides(index, target);
    state.slidesHeaderIndex = null;
    blocksCommit();
    rerenderMain();
  }

  // Whole-slide drag & drop (HTML5 DnD from the accordion header handle).
  function clearSlideDropMarks() {
    document.querySelectorAll(".slide-section.slide-drop-before, .slide-section.slide-drop-after").forEach((s: any) => s.classList.remove("slide-drop-before", "slide-drop-after"));
  }

  function endSlideDrag() {
    clearSlideDropMarks();
    document.querySelectorAll(".slide-section.slide-dragging").forEach((s: any) => s.classList.remove("slide-dragging"));
    document.body.classList.remove("dragging-slide");
    slideDrag = null;
  }

  function startSlideDrag(e: any, index: any) {
    if (currentReadonly()) { e.preventDefault(); return; }
    const sel = state.selection;
    const pageId = sel && sel.kind === "page" ? sel.id : "";
    slideDrag = { fromIndex: index, pageId, dropRawIndex: null };
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = "move";
      try {
        e.dataTransfer.setData("application/x-baseless-slide", String(index));
        e.dataTransfer.setData("text/plain", `Slide ${index + 1}`);
      } catch { /* ignore */ }
    }
    const section = e.currentTarget.closest?.(".slide-section");
    requestAnimationFrame(() => { if (slideDrag) section?.classList.add("slide-dragging"); });
    document.body.classList.add("dragging-slide");
  }

  function slideDropIndexForEvent(e: any, index: any) {
    const sec = e.currentTarget.closest?.(".slide-section") || e.currentTarget;
    const rect = sec.getBoundingClientRect();
    return e.clientY < rect.top + rect.height / 2 ? index : index + 1;
  }

  function onSlideSectionDragOver(e: any, index: any) {
    if (!slideDrag) return;
    const sel = state.selection;
    const pageId = sel && sel.kind === "page" ? sel.id : "";
    if (slideDrag.pageId !== pageId) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
    const raw = slideDropIndexForEvent(e, index);
    slideDrag.dropRawIndex = raw;
    clearSlideDropMarks();
    const sec = e.currentTarget.closest?.(".slide-section") || e.currentTarget;
    const rect = sec.getBoundingClientRect();
    sec.classList.add(e.clientY < rect.top + rect.height / 2 ? "slide-drop-before" : "slide-drop-after");
  }

  function applySlideDrop(fromIndex: any, rawIndex: any) {
    if (currentReadonly()) return;
    const blocks = editorBlocks();
    const count = splitSlides(blocks).length;
    const from = Math.trunc(Number(fromIndex));
    const raw = Math.trunc(Number(rawIndex));
    if (!Number.isFinite(from) || !Number.isFinite(raw) || from < 0 || from >= count || raw < 0 || raw > count) return;
    if (raw === from || raw === from + 1) return;
    const dest = from < raw ? raw - 1 : raw;
    if (dest === from || dest < 0 || dest >= count) return;
    const next = reorderSlides(blocks, from, dest);
    blocks.splice(0, blocks.length, ...next);
    ensureMissingBlockUids(blocks);
    shiftCollapsedSlides(from, dest);
    state.slidesHeaderIndex = null;
    blocksCommit();
    rerenderMain();
  }

  function onSlideSectionDrop(e: any, index: any) {
    if (!slideDrag) return;
    e.preventDefault();
    e.stopPropagation();
    const d = slideDrag;
    const raw = typeof d.dropRawIndex === "number" ? d.dropRawIndex : slideDropIndexForEvent(e, index);
    endSlideDrag();
    applySlideDrop(d.fromIndex, raw);
  }

  /** Render block rows for a list of blocks (a whole page or one slide),
   *  wrapping column groups into a CSS grid row with equal columns. */
  function renderBlockRowsForList(blocks: any, list: any) {
    const items = Array.isArray(list) ? list : [];
    const out: any[] = [];
    let i = 0;
    while (i < items.length) {
      const b = items[i];
      if (!b || b.type === "divider") { i++; continue; }
      if ((b.columns || 0) >= 2) {
        const row = columnRowOf(b, blocks);
        if (!row) {
          out.push(renderBlockRow(b, blocks.indexOf(b), blocks));
          i++;
          continue;
        }
        const n = row.n;
        const rowSet = new Set(row.rowBlocks);
        const cells = [];
        for (let c = 0; c < n; c++) {
          const colBlocks = row.rowBlocks.filter((x: any) => (x.column || 0) === c);
          cells.push(el("div", { class: "column-cell", "data-column": String(c) },
            ...colBlocks.map((cb: any) => renderBlockRow(cb, blocks.indexOf(cb), blocks)),
          ));
        }
        out.push(el("div", { class: "column-row", "data-columns": String(n), style: `grid-template-columns:repeat(${n},minmax(0,1fr))` }, ...cells));
        let j = i + 1;
        while (j < items.length && rowSet.has(items[j])) j++;
        i = j;
        continue;
      }
      out.push(renderBlockRow(b, blocks.indexOf(b), blocks));
      i++;
    }
    return out;
  }

  /** Slides editor: group blocks into collapsible accordion slide sections with
   *  a step-break-style labeled divider header and whole-slide reorder tools. */
  function renderSlidesAccordion(blocks: any) {
    const ro = currentReadonly();
    const slides = splitSlides(blocks);
    const collapsedSet = slidesCollapsedSet();
    const out: any[] = [];
    slides.forEach((slide: any, i: any) => {
      const collapsed = collapsedSet.has(i);
      const summary = slideSummaryText(slide.blocks);
      const slideSettings = slideSettingsFor(slide.blocks);
      const hasSettings = Object.keys(slideSettings).some((k: any) => k !== "notes");
      const head = el("div", {
        class: "slide-section-head",
        "data-slide-index": String(i),
        onmousedown: (e: any) => {
          if (e.target.closest?.("button, .slide-drag-handle")) return;
          e.preventDefault();
          activateSlideHeader(i);
        },
        onclick: (e: any) => {
          if (e.target.closest?.("button, .slide-drag-handle")) return;
          toggleSlideCollapsed(i);
        },
      },
        el("button", {
          class: "slide-collapse-btn mi", type: "button",
          title: collapsed ? "Expand slide" : "Collapse slide",
          "aria-label": collapsed ? "Expand slide" : "Collapse slide",
          "aria-expanded": collapsed ? "false" : "true",
          onmousedown: (e: any) => {
            e.preventDefault(); e.stopPropagation();
            activateSlideHeader(i);
            toggleSlideCollapsed(i);
          },
          onclick: (e: any) => e.stopPropagation(),
        }, "expand_more"),
        el("div", { class: "slide-section-rule" },
          el("span", { class: "slide-section-line", "aria-hidden": "true" }),
          el("span", { class: "slide-section-label" }, `Slide ${i + 1}`),
          summary ? el("span", { class: "slide-section-summary", title: summary }, summary) : null,
          el("span", { class: "slide-section-line", "aria-hidden": "true" }),
        ),
        ro ? null : el("div", { class: "slide-section-tools" },
          el("button", {
            class: `slide-tool-btn mi slide-section-settings${hasSettings ? " has-settings" : ""}`,
            type: "button",
            title: slideSettingsTitle(slideSettings),
            "aria-label": `Slide ${i + 1} settings`,
            onmousedown: (e: any) => {
              e.preventDefault(); e.stopPropagation();
              activateSlideHeader(i);
              openSlideSettingsPopover(i, e.currentTarget);
            },
            onclick: (e: any) => e.stopPropagation(),
          }, "tune"),
          el("button", {
            class: "slide-tool-btn mi slide-move-up", type: "button",
            title: "Move slide up", "aria-label": `Move slide ${i + 1} up`,
            disabled: i === 0 ? "disabled" : null,
            onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); activateSlideHeader(i); moveSlideAt(i, -1); },
          }, "arrow_upward"),
          el("button", {
            class: "slide-tool-btn mi slide-move-down", type: "button",
            title: "Move slide down", "aria-label": `Move slide ${i + 1} down`,
            disabled: i === slides.length - 1 ? "disabled" : null,
            onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); activateSlideHeader(i); moveSlideAt(i, 1); },
          }, "arrow_downward"),
          el("div", {
            class: "slide-drag-handle", draggable: "true", role: "button", tabindex: "0",
            title: "Drag to reorder slide", "aria-label": `Drag slide ${i + 1}`,
            ondragstart: (e: any) => startSlideDrag(e, i),
            ondragend: () => endSlideDrag(),
            onmousedown: (e: any) => { e.stopPropagation(); activateSlideHeader(i); },
          }, el("span", { class: "block-handle-dots", "aria-hidden": "true" })),
        ),
      );
      const bodyRows = renderBlockRowsForList(blocks, slide.blocks.filter((b: any) => !isSlideSettingsBlock(b)));
      const speakerNotes = slideNotesFor(slide.blocks);
      const notesInput = el("textarea", {
        class: "slide-speaker-notes-input", rows: "2", spellcheck: "true",
        placeholder: "Add speaker notes (shown on the second screen)…",
        "aria-label": `Speaker notes for slide ${i + 1}`,
        readonly: ro ? true : null,
        onmousedown: (e: any) => e.stopPropagation(),
        oninput: (e: any) => { if (!ro) setSlideSpeakerNotes(i, e.target.value); },
        onblur: () => { if (!ro) blocksCommit(); },
      });
      notesInput.value = speakerNotes;
      const notesTool = (label: any, action: any, title: any) => el("button", {
        class: "slide-speaker-notes-tool", type: "button", title,
        "aria-label": title, disabled: ro ? "disabled" : null,
        onmousedown: (e: any) => e.preventDefault(),
        onclick: () => {
          if (ro) return;
          const res = applyNotesFormat(notesInput.value, notesInput.selectionStart, notesInput.selectionEnd, action);
          notesInput.value = res.text;
          try { notesInput.setSelectionRange(res.selectionStart, res.selectionEnd); } catch { /* ignore */ }
          setSlideSpeakerNotes(i, res.text);
          blocksCommit();
        },
      }, label);
      const notesBox = el("div", { class: "slide-speaker-notes" },
        el("div", { class: "slide-speaker-notes-head" },
          el("span", { class: "mi slide-speaker-notes-icon", "aria-hidden": "true" }, "notes"),
          el("span", { class: "slide-speaker-notes-label" }, "Speaker notes"),
          el("span", { class: "slide-speaker-notes-hint" }, "Markdown · shown in Presenter view"),
          ro ? null : el("span", { class: "slide-speaker-notes-tools" },
            notesTool("B", "bold", "Bold"),
            notesTool("I", "italic", "Italic"),
            notesTool("•", "bullet", "Bullet list"),
            notesTool("1.", "numbered", "Numbered list"),
          ),
        ),
        notesInput,
      );
      const body = el("div", { class: "slide-section-body" },
        ...(bodyRows.length ? bodyRows : [el("div", { class: "slide-section-empty" }, "Empty slide")]),
        notesBox,
      );
      out.push(el("section", {
        class: `slide-section${collapsed ? " collapsed" : ""}`,
        "data-slide-index": String(i),
        ondragover: (e: any) => onSlideSectionDragOver(e, i),
        ondrop: (e: any) => onSlideSectionDrop(e, i),
      }, head, body));
    });
    return out;
  }

  /** Render block rows, wrapping column groups into a CSS grid row with equal columns. */
  function renderBlocksForEditor() {
    const blocks = editorBlocks();
    const sel = state.selection;
    if (sel && sel.kind === "page" && isSlidesPageData(sel.data)) return renderSlidesAccordion(blocks);
    return renderBlockRowsForList(blocks, blocks);
  }

  /** Column menu operations. Returns true when the page changed. */
  function columnsOp(block: any, blocks: any, op: any) {
    const inRow = (block.columns || 0) >= 2;
    if (op === "add-right" || op === "add-left") {
      if (!inRow) {
        const groupId = newColumnGroupId();
        const nb = newEmptyBlock();
        block.columns = 2;
        block.column_group = groupId;
        block.column = op === "add-left" ? 1 : 0;
        nb.columns = 2;
        nb.column_group = groupId;
        nb.column = op === "add-left" ? 0 : 1;
        blocks.splice(blocks.indexOf(block) + 1, 0, nb);
        return nb.__uid;
      }
      const row = columnRowOf(block, blocks);
      if (row.n >= 4) return null;
      const n = row.n + 1;
      for (const rb of row.rowBlocks) rb.columns = n;
      const nb = newEmptyBlock();
      nb.columns = n;
      nb.column_group = row.group || (row.rowBlocks[0].column_group = newColumnGroupId());
      if (op === "add-right") {
        nb.column = n - 1;
        blocks.splice(row.end, 0, nb);
      } else {
        for (const rb of row.rowBlocks) rb.column = (rb.column || 0) + 1;
        nb.column = 0;
        blocks.splice(row.start, 0, nb);
      }
      return nb.__uid;
    }
    if (op === "move-left" || op === "move-right") {
      if (!inRow) {
        // Moving a full-width block left/right of "nothing": create a 2-column row
        // with an empty block on the other side.
        const groupId = newColumnGroupId();
        const nb = newEmptyBlock();
        block.columns = 2;
        block.column_group = groupId;
        block.column = op === "move-left" ? 0 : 1;
        nb.columns = 2;
        nb.column_group = groupId;
        nb.column = op === "move-left" ? 1 : 0;
        blocks.splice(blocks.indexOf(block) + 1, 0, nb);
        return nb.__uid;
      }
      const row = columnRowOf(block, blocks);
      const c = block.column || 0;
      const target = op === "move-left" ? c - 1 : c + 1;
      if (target < 0 || target >= row.n) return null;
      for (const rb of row.rowBlocks) {
        if ((rb.column || 0) === c) rb.column = target;
        else if ((rb.column || 0) === target) rb.column = c;
      }
      return block.__uid;
    }
    if (op === "remove") {
      if (!inRow) return null;
      const row = columnRowOf(block, blocks);
      const c = block.column || 0;
      const idx = blocks.indexOf(block);
      blocks.splice(idx, 1);
      // Remove the whole column: any other blocks in the same column leave the row too.
      const sameCol = row.rowBlocks.filter((rb: any) => rb !== block && (rb.column || 0) === c);
      for (const rb of sameCol) { blocks.splice(blocks.indexOf(rb), 1); }
      const remaining = row.rowBlocks.filter((rb: any) => rb !== block && !sameCol.includes(rb));
      const n = remaining.length ? Math.max(...remaining.map((rb: any) => (rb.column || 0) + 1)) : 0;
      // Re-index remaining columns (0..n-1 compacted) and set the new count.
      const usedCols = [...new Set(remaining.map((rb: any) => rb.column || 0))].sort((a: any, b: any) => a - b);
      if (usedCols.length >= 2) {
        for (const rb of remaining) {
          rb.column = usedCols.indexOf(rb.column || 0);
          rb.columns = usedCols.length;
        }
      } else {
        for (const rb of remaining) { rb.columns = 0; rb.column = 0; delete rb.column_group; }
      }
      // Put the removed block (and its column companions) after the row as plain blocks.
      const insertAt = Math.min(blocks.length, row.end - row.rowBlocks.length + remaining.length);
      const detached = [block, ...sameCol];
      for (const d of detached) { d.columns = 0; d.column = 0; delete d.column_group; }
      blocks.splice(insertAt, 0, ...detached);
      return block.__uid;
    }
    return null;
  }
  return { renderBlockRowsForList, renderSlidesAccordion, renderBlocksForEditor, columnsOp, slidesCollapsedSet };
}
