// Slides editor accordion: collapsible/reorderable slide sections, slide block
// list rendering, column-row operations and editor block dispatch.
import { isSlidesPageData, splitSlides, slideSettingsFor, slideNotesFor, isSlideSettingsBlock, reorderSlides, moveSlide } from "../slides-model.js";
import { isQuizPageData, splitQuestions, isQuizSettingsBlock, isRoundSettings, parseQuizSettingsBlock, isQuizAnswerDelimiter, parseQuizPage, moveQuestion, removeQuestion, formatDateAnswer, quizAskType } from "../quiz-model.js";
import { applyNotesFormat } from "../presenter-model.js";
import { boxOp as applyBoxOp } from "../box-model.js";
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
  updateQuizPreview: () => void;
}

export function createSlidesAccordionFeature(ctx: SlidesAccordionContext) {
  const {
    el, state, blockEditorData, blocksCommit, columnRowOf, currentReadonly, editorBlocks,
    newColumnGroupId, newEmptyBlock, openSlideSettingsPopover, renderBlockRow, rerenderMain,
    setSlideSpeakerNotes, updateSlidesPreview, updateQuizPreview,
  } = ctx;
  let slidesCollapsedByPage = new Map();
  let quizCollapsedByPage = new Map();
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

  /** Render block rows for a list of blocks (a whole page or one slide):
   *  boxes (`::: box`) wrap their block rows in a card, column groups become
   *  a CSS grid row (with `::: column N` weights).
   *  Rows are rendered from the REAL block objects (never copies) so edits,
   *  `blocks.indexOf`, `+`/Enter insertion and the active-block/slide preview
   *  all work inside columns and boxes too. `ctx` says which container
   *  metadata is already rendered by an outer call:
   *   - `plainColumns`: blocks of a column row being rendered as cells — their
   *     `columns`/`column` fields are ignored (they render as ordinary rows).
   *   - `skipBoxGroups`: box groups already wrapped by an outer call. */
  function renderBlockRowsForList(blocks: any, list: any, ctx: any = {}) {
    const items = Array.isArray(list) ? list : [];
    const out: any[] = [];
    const plainColumns: Set<any> = ctx.plainColumns || new Set();
    const skipBoxGroups: Set<string> = ctx.skipBoxGroups || new Set();
    let i = 0;
    while (i < items.length) {
      const b = items[i];
      if (!b || b.type === "divider") { i++; continue; }
      if ((b.columns || 0) >= 2 && !plainColumns.has(b)) {
        const row = columnRowOf(b, blocks);
        if (!row) {
          out.push(renderBlockRow(b, blocks.indexOf(b), blocks));
          i++;
          continue;
        }
        const n = row.n;
        const rowSet = new Set(row.rowBlocks);
        // A box wrapping the whole row is the outer container.
        const rowBox = row.rowBlocks[0]?.box_group && row.rowBlocks.every((x: any) => x.box_group === row.rowBlocks[0].box_group) ? row.rowBlocks[0].box_group : null;
        // Inside the cells the row's own metadata is already rendered: ignore
        // it (and the row-level box wrap), but still group boxes inside a cell.
        const cellCtx = {
          plainColumns: rowSet,
          skipBoxGroups: rowBox ? new Set([...skipBoxGroups, rowBox]) : skipBoxGroups,
        };
        const cells = [];
        const weights: number[] = [];
        for (let c = 0; c < n; c++) {
          const colBlocks = row.rowBlocks.filter((x: any) => (x.column || 0) === c);
          const w = Math.max(1, Math.min(4, Number(colBlocks[0]?.column_weight) || 1));
          weights.push(w);
          cells.push(el("div", { class: "column-cell", "data-column": String(c), "data-column-weight": String(w) },
            ...renderBlockRowsForList(blocks, colBlocks, cellCtx),
          ));
        }
        const weighted = weights.some((w) => w > 1);
        const grid = el("div", {
          class: `column-row${weighted ? " column-row-weighted" : ""}`, "data-columns": String(n),
          style: `grid-template-columns:${weighted ? weights.map((w) => `minmax(0,${w}fr)`).join(" ") : `repeat(${n},minmax(0,1fr))`}`,
        }, ...cells);
        if (rowBox) {
          out.push(boxWrap(row.rowBlocks[0], grid));
        } else {
          out.push(grid);
        }
        let j = i + 1;
        while (j < items.length && rowSet.has(items[j])) j++;
        i = j;
        continue;
      }
      if (b.box_group && !skipBoxGroups.has(b.box_group)) {
        const group = b.box_group;
        const inner = [];
        let j = i;
        while (j < items.length && items[j] && items[j].box_group === group) { inner.push(items[j]); j++; }
        out.push(boxWrap(b, renderBlockRowsForList(blocks, inner, {
          plainColumns,
          skipBoxGroups: new Set([...skipBoxGroups, group]),
        })));
        i = j;
        continue;
      }
      out.push(renderBlockRow(b, blocks.indexOf(b), blocks));
      i++;
    }
    return out;
  }

  /** Wrap editor rows in a `::: box` card. The title is an inline input that
   *  updates `box_title` on every block of the box; an untitled box shows the
   *  input with a placeholder so a title can be added without markdown. */
  function boxWrap(head: any, content: any) {
    const variant = ["note", "tip", "warn", "success", "danger"].includes(head?.box_variant) ? head.box_variant : "note";
    const title = String(head?.box_title || "");
    const group = String(head?.box_group || "");
    const ro = currentReadonly();
    const setTitle = (value: any) => {
      const blocks = editorBlocks();
      for (const b of blocks) if (b && group && b.box_group === group) b.box_title = value;
    };
    const titleInput = el("input", {
      class: "block-box-title block-box-title-input",
      type: "text",
      value: title,
      placeholder: "Box title",
      "aria-label": "Box title",
      readOnly: ro ? true : null,
      onmousedown: (e: any) => e.stopPropagation(),
      oninput: (e: any) => {
        if (ro) return;
        setTitle(e.target.value);
        const sel = state.selection;
        if (sel && sel.kind === "page" && isSlidesPageData(sel.data)) updateSlidesPreview();
      },
      onblur: () => { if (!ro) blocksCommit(); },
    });
    return el("div", { class: `block-box block-box-${variant}`, "data-box-group": group },
      titleInput,
      el("div", { class: "block-box-body" }, ...(Array.isArray(content) ? content : [content])),
    );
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

  function quizCollapsedSet() {
    const sel = state.selection;
    const pageId = sel && sel.kind === "page" ? sel.id : "";
    if (!quizCollapsedByPage.has(pageId)) quizCollapsedByPage.set(pageId, new Set());
    return quizCollapsedByPage.get(pageId);
  }

  function moveQuizQuestionAt(index: number, delta: number) {
    if (currentReadonly()) return;
    const blocks = editorBlocks();
    const moved = moveQuestion(blocks, index, delta);
    if (moved === blocks) return;
    blocks.splice(0, blocks.length, ...moved);
    blocksCommit();
    rerenderMain();
  }

  function deleteQuizQuestionAt(index: number) {
    if (currentReadonly()) return;
    const blocks = editorBlocks();
    const next = removeQuestion(blocks, index);
    if (next === blocks) return;
    blocks.splice(0, blocks.length, ...next);
    const remaining = splitQuestions(next).length;
    if (remaining === 0) state.quizHeaderIndex = null;
    else state.quizHeaderIndex = Math.min(index, remaining - 1);
    const collapsed = quizCollapsedSet();
    const shifted = new Set<number>();
    for (const idx of collapsed) {
      if (idx < index) shifted.add(idx);
      else if (idx > index) shifted.add(idx - 1);
    }
    collapsed.clear();
    for (const idx of shifted) collapsed.add(idx);
    blocksCommit();
    rerenderMain();
  }

  function appendQuizAnswer(index: number) {
    if (currentReadonly()) return;
    const blocks = editorBlocks();
    const groups = splitQuestions(blocks);
    const group = groups[index];
    if (!group || !group.length) return;
    const last = group[group.length - 1];
    const at = blocks.indexOf(last);
    const data = blockEditorData();
    const nb = { type: "todo", text: "New answer", checked: false, __uid: data.__uid.next++ };
    blocks.splice(at + 1, 0, nb);
    blocksCommit();
    rerenderMain();
  }

  function addQuizDelimiter(index: number) {
    if (currentReadonly()) return;
    const blocks = editorBlocks();
    const groups = splitQuestions(blocks);
    const group = groups[index];
    if (!group || !group.length) return;
    const firstAnswer = group.find((b: any) => b && b.type === "todo");
    const at = firstAnswer ? blocks.indexOf(firstAnswer) : blocks.indexOf(group[group.length - 1]) + 1;
    const data = blockEditorData();
    const nb = { type: "paragraph", text: "???", __uid: data.__uid.next++ };
    blocks.splice(at, 0, nb);
    blocksCommit();
    rerenderMain();
  }

  function appendQuizPromptBlock(index: number) {
    if (currentReadonly()) return;
    const blocks = editorBlocks();
    const groups = splitQuestions(blocks);
    const group = groups[index];
    if (!group || !group.length) return;
    const promptBlocks = group.filter((b: any) => b && b.type !== "todo" && !isQuizSettingsBlock(b) && !isQuizAnswerDelimiter(b));
    const anchor = promptBlocks.length
      ? promptBlocks[promptBlocks.length - 1]
      : group.find((b: any) => b.type === "todo" || isQuizAnswerDelimiter(b) || isQuizSettingsBlock(b)) || group[0];
    const anchorInBlocks = anchor ? blocks.indexOf(anchor) : -1;
    const insertAt = promptBlocks.length ? anchorInBlocks + 1 : Math.max(0, anchorInBlocks);
    const data = blockEditorData();
    const nb = { type: "paragraph", text: "", __uid: data.__uid.next++ };
    blocks.splice(insertAt, 0, nb);
    blocksCommit();
    rerenderMain();
  }

  /** Quiz editor: one collapsible section per markdown question using the
   *  normal block editor rows; the hidden ```quiz settings block stays out of
   *  the flow, with delimiter/answer presets and pattern warnings. */
  function renderQuizAccordion(blocks: any) {
    const groups = splitQuestions(blocks);
    const parsed = parseQuizPage({ blocks, properties: state.selection?.data?.properties || {} });
    const collapsedSet = quizCollapsedSet();
    const ro = currentReadonly();
    const out: any[] = [];
    // Map group index → question index (round groups are not questions).
    const roundGroups = new Set<number>();
    let questionCount = 0;
    const questionIndexForGroup: number[] = [];
    groups.forEach((group: any, gi: number) => {
      if (group.some((b: any) => isRoundSettings(b))) { roundGroups.add(gi); questionIndexForGroup[gi] = -1; return; }
      questionIndexForGroup[gi] = questionCount++;
    });
    groups.forEach((group: any, i: number) => {
      const collapsed = collapsedSet.has(i);
      const isRound = roundGroups.has(i);
      const q = isRound ? null : parsed.questions[questionIndexForGroup[i] ?? 0];
      // The preview panel addresses items by group index (questions and round
      // separators are peer items there too).
      const focusIndex = i;
      const roundRaw = isRound ? (group.find((b: any) => isRoundSettings(b)) && parseQuizSettingsBlock(group.find((b: any) => isRoundSettings(b)))) || {} : null;
      const roundTitle = isRound ? (roundRaw?.round || "Round") : "";
      const roundTime = isRound ? Math.max(0, Number(roundRaw?.roundTime) || 0) : 0;
      const summary = isRound
        ? `Title card — ${roundTime > 0 ? `auto-resumes after ${roundTime}s` : "manual resume (host action)"}`
        : (q && q.promptText ? q.promptText.split("\n").join(" ").slice(0, 110) : "Empty question");
      const label = isRound ? `Round · ${roundTitle}` : `Question ${(questionIndexForGroup[i] ?? 0) + 1}`;
      const toggleCollapse = (e: any) => {
        e.stopPropagation();
        state.quizHeaderIndex = focusIndex;
        updateQuizPreview();
        const collapsedNow = !collapsedSet.has(i);
        if (collapsedNow) collapsedSet.add(i); else collapsedSet.delete(i);
        e.currentTarget.closest?.(".quiz-section")?.classList.toggle("collapsed", collapsedNow)
          || e.currentTarget.parentElement?.parentElement?.classList.toggle("collapsed", collapsedNow);
      };
      const head = el("div", {
        class: "quiz-section-head",
        onclick: (e: any) => {
          if (e.target.closest?.("button")) return;
          state.quizHeaderIndex = focusIndex;
          updateQuizPreview();
          const collapsedNow = !collapsedSet.has(i);
          if (collapsedNow) collapsedSet.add(i); else collapsedSet.delete(i);
          e.currentTarget.parentElement?.classList.toggle("collapsed", collapsedNow);
        },
      },
        el("button", {
          class: "slide-collapse-btn mi", type: "button",
          title: collapsed ? (isRound ? "Expand round" : "Expand question") : (isRound ? "Collapse round" : "Collapse question"),
          "aria-expanded": collapsed ? "false" : "true",
          onclick: toggleCollapse,
        }, "expand_more"),
        el("span", { class: `quiz-section-label${isRound ? " quiz-round-label" : ""}` }, label),
        el("span", { class: "quiz-section-summary", title: summary }, summary),
        isRound
          ? el("span", { class: "quiz-badge quiz-round-badge" }, roundTime > 0 ? `⏱ ${roundTime}s` : "Manual")
          : (q ? el("span", { class: "quiz-badge" }, q.type === "memory" ? `👀 Memory · ${q.showTime}s` : quizAskType(q) === "number" ? "Closest guess" : quizAskType(q) === "ordering" ? "Order" : quizAskType(q) === "date" ? "Date" : q.correctCount === 0 ? "No correct answer" : quizAskType(q) === "multiple" ? "Multiple" : "Single") : null),
        !isRound && q ? el("span", { class: "quiz-preview-meta" }, q.timeLimit > 0 ? `${q.timeLimit}s` : "No timer") : null,
        q && !q.hasDelimiter && q.type !== "number" && q.type !== "ordering" && q.type !== "date" && q.type !== "memory" ? el("span", { class: "quiz-section-warning", title: "Missing delimiter — add ??? before the answers" }, "??? missing") : null,
        q && !q.valid ? el("span", { class: "quiz-section-warning", title: q.error }, "⚠ pattern") : null,
        ro ? null : el("span", { class: "quiz-section-tools" },
          el("button", {
            class: "slide-tool-btn mi", type: "button", title: isRound ? "Move round up" : "Move question up", "aria-label": `Move ${label} up`,
            disabled: i === 0 ? "disabled" : null,
            onclick: (e: any) => { e.stopPropagation(); moveQuizQuestionAt(i, -1); },
          }, "arrow_upward"),
          el("button", {
            class: "slide-tool-btn mi", type: "button", title: isRound ? "Move round down" : "Move question down", "aria-label": `Move ${label} down`,
            disabled: i === groups.length - 1 ? "disabled" : null,
            onclick: (e: any) => { e.stopPropagation(); moveQuizQuestionAt(i, 1); },
          }, "arrow_downward"),
          el("button", {
            class: "slide-tool-btn mi quiz-delete-question", type: "button", title: isRound ? "Delete round separator" : "Delete question", "aria-label": `Delete ${label}`,
            onclick: (e: any) => { e.stopPropagation(); deleteQuizQuestionAt(i); },
          }, "delete"),
        ),
      );
      if (isRound) {
        const promptBlocks = group.filter((b: any) => b && b.type !== "todo" && !isQuizSettingsBlock(b) && !isQuizAnswerDelimiter(b));
        const promptRows = renderBlockRowsForList(blocks, promptBlocks);
        const body = el("div", { class: "quiz-section-body quiz-round-edit-body" },
          ...(promptRows.length ? promptRows : [el("div", { class: "slide-section-empty" }, "Round title (heading) and optional subtitle blocks.")]),
          el("div", { class: "quiz-round-edit-note" }, roundTime > 0
            ? `🎬 Round title card — resumes automatically after ${roundTime}s (host can start early).`
            : "🎬 Round title card — pauses until the host starts the round. Set roundTime in the settings block to auto-resume after N seconds."),
        );
        out.push(el("section", { class: `quiz-section quiz-round-section${collapsed ? " collapsed" : ""}`, "data-question-index": String(i) }, head, body));
        return;
      }
      const promptBlocks = group.filter((b: any) => b && b.type !== "todo" && !isQuizSettingsBlock(b) && !isQuizAnswerDelimiter(b));
      const answerBlocks = group.filter((b: any) => b && b.type === "todo");
      const correctMarked = answerBlocks.filter((b: any) => b && b.checked === true).length;
      const answerHint = correctMarked === 0
        ? "No correct answer marked — tick 1 for single-answer or 2+ for multiple-answer"
        : correctMarked === 1
          ? "1 correct marked — single-answer (choose one)"
          : `${correctMarked} correct marked — multiple-answer (select all)`;
      const promptRows = renderBlockRowsForList(blocks, promptBlocks);
      const answerRows = renderBlockRowsForList(blocks, answerBlocks);
      for (const row of answerRows) row.classList.add("quiz-answer-edit");
      const missingDelimiter = !!(q && !q.hasDelimiter);
      const body = el("div", { class: "quiz-section-body" },
        ...(promptRows.length ? promptRows : [el("div", { class: "slide-section-empty" }, "Add question text or media blocks with the block editor.")]),
        ro ? null : el("div", { class: "quiz-section-add-row" },
          el("button", {
            class: "small-btn quiz-add-prompt", type: "button", title: "Add a prompt/media block to this question",
            onclick: (e: any) => { e.stopPropagation(); appendQuizPromptBlock(i); },
          }, "+ Prompt block"),
        ),
        q && q.type === "memory" && quizAskType(q) === "number"
          ? el("div", { class: "quiz-number-edit-note quiz-memory-edit-note" }, `👀 Memory — show content for ${q.showTime}s, then ask a closest guess (target ${q.answer ?? "?"}${q.unit ? " " + q.unit : ""}). Edit the show time in ⚙ Question settings.`)
          : q && q.type === "memory" && quizAskType(q) === "ordering"
            ? el("div", { class: "quiz-number-edit-note quiz-memory-edit-note quiz-ordering-edit-note" }, `👀 Memory — show content for ${q.showTime}s, then put ${(q.items || []).length} items in order. Edit the items in ⚙ Question settings.`)
            : q && q.type === "memory" && quizAskType(q) === "date"
              ? el("div", { class: "quiz-number-edit-note quiz-memory-edit-note quiz-date-edit-note" }, `👀 Memory — show content for ${q.showTime}s, then pick a date (${q.parsedDate ? formatDateAnswer(q.parsedDate.year, q.parsedDate.month, q.parsedDate.day, q.precision) : "not set"}, ${q.precision}). Edit in ⚙ Question settings.`)
              : q && q.type === "number"
          ? el("div", { class: "quiz-number-edit-note" }, `🎯 Closest guess — target ${q.answer ?? "?"}${q.unit ? " " + q.unit : ""}, increments of ${q.step}${q.unit ? " " + q.unit : ""}. Players type a number on their phone; the closest guess wins.`)
          : q && q.type === "ordering"
            ? el("div", { class: "quiz-number-edit-note quiz-ordering-edit-note" }, `🔢 Put in order — ${(q.items || []).length} items (in the correct order): ${(q.items || []).map((it: any) => it.text).join(" → ") || "—"}. Edit the list in ⚙ Question settings.`)
            : q && q.type === "date"
              ? el("div", { class: "quiz-number-edit-note quiz-date-edit-note" }, `📅 Pick a date — ${q.parsedDate ? formatDateAnswer(q.parsedDate.year, q.parsedDate.month, q.parsedDate.day, q.precision) : "not set"} (${q.precision}). Players pick on a timeline; edit in ⚙ Question settings.`)
              : el("div", { class: `quiz-answers-divider${missingDelimiter ? " missing" : ""}` },
          el("span", { class: "quiz-answers-title" }, "Answers"),
          el("span", { class: "quiz-answers-hint" }, answerHint),
          missingDelimiter ? el("span", { class: "quiz-section-warning", title: "Missing delimiter — add ??? before the answers" }, "??? missing") : null,
          ro ? null : el("span", { class: "quiz-answers-actions" },
            el("button", {
              class: "small-btn quiz-add-answer", type: "button", title: "Add answer", "aria-label": `Add answer to question ${(questionIndexForGroup[i] ?? 0) + 1}`,
              onclick: (e: any) => { e.stopPropagation(); appendQuizAnswer(i); },
            }, "+ Answer"),
            missingDelimiter ? el("button", {
              class: "small-btn quiz-add-delimiter", type: "button", title: "Add missing delimiter ???", "aria-label": `Add missing delimiter to question ${(questionIndexForGroup[i] ?? 0) + 1}`,
              onclick: (e: any) => { e.stopPropagation(); addQuizDelimiter(i); },
            }, "+ ???") : null,
          ),
        ),
        ...(q && (quizAskType(q) === "number" || quizAskType(q) === "ordering" || quizAskType(q) === "date") ? [] : (answerRows.length ? answerRows : [el("div", { class: "slide-section-empty" }, "No answers yet — add choices with + Answer.")])),
      );
      out.push(el("section", { class: `quiz-section${collapsed ? " collapsed" : ""}`, "data-question-index": String(i) },
        head,
        body,
      ));
    });
    return out;
  }

  /** Render block rows, wrapping column groups into a CSS grid row with equal columns. */
  function renderBlocksForEditor() {
    const blocks = editorBlocks();
    const sel = state.selection;
    if (sel && sel.kind === "page" && isSlidesPageData(sel.data)) return renderSlidesAccordion(blocks);
    if (sel && sel.kind === "page" && isQuizPageData(sel.data)) return renderQuizAccordion(blocks);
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
      // A row wrapped in one box (`::: box` around `::: columns`) keeps the new
      // column inside that box.
      const rowBox = row.rowBlocks[0]?.box_group && row.rowBlocks.every((x: any) => x.box_group === row.rowBlocks[0].box_group) ? row.rowBlocks[0] : null;
      if (rowBox) { nb.box_group = rowBox.box_group; nb.box_variant = rowBox.box_variant; nb.box_title = rowBox.box_title; }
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

  let boxGroupSeq = 0;
  function newBoxGroupId() {
    boxGroupSeq += 1;
    return `bg-${Date.now().toString(36)}-${boxGroupSeq}`;
  }

  /** Box menu operations (`::: box` wrap/unwrap/variant/title). Returns the
   *  focus uid when the page changed, otherwise null. */
  function boxOp(block: any, blocks: any, op: any) {
    const res = applyBoxOp(block, blocks, op, { newGroupId: newBoxGroupId, selection: state.selectedBlocks });
    return res ? res.focusUid : null;
  }

  return { renderBlockRowsForList, renderSlidesAccordion, renderBlocksForEditor, columnsOp, boxOp, slidesCollapsedSet };
}
