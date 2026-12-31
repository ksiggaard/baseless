// Page editor, table-of-contents rail, main content and workspace folder helpers.
import { extractHeadings, activeHeadingIndex } from "../toc.js";
import { isSlidesPageData } from "../slides-model.js";
import { isQuizPageData, insertRoundSeparator } from "../quiz-model.js";
import { moveBlock } from "../block-nav.js";
import { viewClasses, containerMaxWidth } from "../view-options.js";
import { creditsBackSelection } from "../credits-data.js";
import { renderCreditsView } from "./credits-view.js";
import { renderHomeView } from "./home-view.js";
import { renderLibraryView } from "./library-view.js";
import { renderOverallCalendarView } from "./overall-calendar-view.js";
import type { ElBuilder, IconRenderer } from "./types.js";

export interface PageEditorContext {
  el: ElBuilder;
  state: any;
  api: Record<string, any>;
  renderIconEl: IconRenderer;
  showToast: (message: string) => void;
  render: () => void;
  rerenderMain: () => void;
  currentReadonly: () => boolean;
  workspaceReadonly: () => boolean;
  activeSlideIndexForPage: (...args: any[]) => any;
  adoptMeta: (...args: any[]) => any;
  appendBlockRowToEditor: (...args: any[]) => any;
  appendNewSlideToEditor: (...args: any[]) => any;
  applyBlockNav: (...args: any[]) => any;
  applyWorkspaceInfo: (...args: any[]) => any;
  getBlockDrag: () => any;
  blockDropIndexAtY: (...args: any[]) => any;
  blockEditorData: (...args: any[]) => any;
  blocksCommit: (...args: any[]) => any;
  brandSvg: (...args: any[]) => any;
  closeDrawingFocus: (...args: any[]) => any;
  confirmDialog: (...args: any[]) => any;
  confirmDiscardExtension: (...args: any[]) => any;
  createElement: (...args: any[]) => any;
  defaultTypeIcon: (...args: any[]) => any;
  editorBlocks: (...args: any[]) => any;
  editorHasFiles: (...args: any[]) => any;
  focusBlock: (...args: any[]) => any;
  insertImageFromFile: (...args: any[]) => any;
  loadHome: (...args: any[]) => any;
  newBlock: (...args: any[]) => any;
  openCalendarGotoDialog: (...args: any[]) => any;
  openElement: (...args: any[]) => any;
  openFuzzyFinder: (...args: any[]) => any;
  openMergeExtensionDialog: (...args: any[]) => any;
  openWorkspaceView: (...args: any[]) => any;
  reload: (...args: any[]) => any;
  renameDatabase: (...args: any[]) => any;
  renderBlocksForEditor: (...args: any[]) => any;
  renderDbViewTabs: (...args: any[]) => any;
  renderDrawingBlock: (...args: any[]) => any;
  renderEditableTable: (...args: any[]) => any;
  renderMediaView: (...args: any[]) => any;
  renderPageStatusSlot: (...args: any[]) => any;
  renderPrivateBadge: (...args: any[]) => any;
  renderQuizLockedView: (...args: any[]) => any;
  renderQuizPreviewPanel: (...args: any[]) => any;
  renderRevisionView: (...args: any[]) => any;
  renderSettingsView: (...args: any[]) => any;
  renderSlidesPreviewPanel: (...args: any[]) => any;
  renderTable: (...args: any[]) => any;
  renderViewChrome: (...args: any[]) => any;
  renderViewCoverSlot: (...args: any[]) => any;
  renderWelcomeView: (...args: any[]) => any;
  renderWorkspaceView: (...args: any[]) => any;
  runQuery: (...args: any[]) => any;
  saveTemplateMeta: (...args: any[]) => any;
  saveTitle: (...args: any[]) => any;
  setActiveBlock: (...args: any[]) => any;
  toggleHomePinEntry: (...args: any[]) => any;
  viewOptionsOf: (...args: any[]) => any;
}

export function createPageEditorFeature(ctx: PageEditorContext) {
  const {
    el, state, api, renderIconEl, showToast, render, rerenderMain, currentReadonly, workspaceReadonly,
    activeSlideIndexForPage, adoptMeta, appendBlockRowToEditor, appendNewSlideToEditor, applyBlockNav,
    applyWorkspaceInfo, getBlockDrag, blockDropIndexAtY, blockEditorData, blocksCommit, brandSvg,
    closeDrawingFocus, confirmDialog, confirmDiscardExtension, createElement, defaultTypeIcon,
    editorBlocks, editorHasFiles, focusBlock, insertImageFromFile, loadHome, newBlock,
    openCalendarGotoDialog, openElement, openFuzzyFinder, openMergeExtensionDialog,
    openWorkspaceView, reload, renameDatabase, renderBlocksForEditor, renderDbViewTabs,
    renderDrawingBlock, renderEditableTable, renderMediaView, renderPageStatusSlot,
    renderPrivateBadge, renderQuizLockedView, renderQuizPreviewPanel, renderRevisionView, renderSettingsView, renderSlidesPreviewPanel,
    renderTable, renderViewChrome, renderViewCoverSlot, renderWelcomeView, renderWorkspaceView,
    runQuery, saveTemplateMeta, saveTitle, setActiveBlock, toggleHomePinEntry, viewOptionsOf,
  } = ctx;
  let editorFileDropLine: any = null;

  function renderPageEditor(d: any, sel: any) {
    const focus = state.drawingFocus;
    if (focus && focus.pageId === sel.id) {
      const blocks = editorBlocks();
      let idx = blocks.findIndex((b: any) => String(b.__uid) === String(focus.blockUid));
      if (idx < 0 && Number.isInteger(focus.blockIndex) && blocks[focus.blockIndex]?.type === "drawing") idx = focus.blockIndex;
      const block = idx >= 0 ? blocks[idx] : null;
      if (block && block.type === "drawing") {
        focus.blockUid = block.__uid;
        focus.blockIndex = idx;
        return el("main", { class: "main drawing-focus-main" },
          el("div", { class: "drawing-focus-bar" },
            el("button", {
              class: "small-btn drawing-focus-back", type: "button", title: "Back to page",
              onmousedown: (ev: any) => { ev.preventDefault(); closeDrawingFocus(); },
            }, el("span", { class: "mi" }, "arrow_back"), "Back to page"),
            el("span", { class: "drawing-focus-title" }, d.title || "Drawing"),
          ),
          el("div", { class: "drawing-focus-body" }, renderDrawingBlock(block, block.__uid, blocks)),
        );
      }
      state.drawingFocus = null;
    }
    const fullWidth = !!(d.properties && d.properties.full_width);
    const editor = el(
      "div",
      {
        class: `block-editor${isSlidesPageData(d) ? " slides-accordion" : ""}`,
        ondragover: (ev: any) => {
          if (!editorHasFiles(ev)) return;
          if (getBlockDrag()?.dragging) return;
          ev.preventDefault();
          ev.dataTransfer.dropEffect = "copy";
          const y = ev.clientY;
          if (!editorFileDropLine) {
            editorFileDropLine = el("div", { class: "block-drop-line" });
            document.body.append(editorFileDropLine);
          }
          const idx = blockDropIndexAtY(y);
          const blocks = editorBlocks();
          const nextBlock = blocks[idx];
          const prevBlock = blocks[idx - 1];
          const nextRow = nextBlock ? document.querySelector(`.block-row[data-block-uid="${nextBlock.__uid}"]`) : null;
          const prevRow = prevBlock ? document.querySelector(`.block-row[data-block-uid="${prevBlock.__uid}"]`) : null;
          const nextRect = nextRow?.getBoundingClientRect?.();
          const prevRect = prevRow?.getBoundingClientRect?.();
          const lineY = nextRect ? nextRect.top : (prevRect ? prevRect.bottom : ev.currentTarget.getBoundingClientRect().top);
          const edRect = ev.currentTarget.getBoundingClientRect();
          editorFileDropLine.style.top = `${Math.round(lineY - 1)}px`;
          editorFileDropLine.style.left = `${Math.round(edRect.left)}px`;
          editorFileDropLine.style.width = `${Math.round(edRect.width)}px`;
          editorFileDropLine.dataset.index = String(idx);
        },
        ondragleave: (ev: any) => {
          if (ev.relatedTarget && ev.currentTarget.contains(ev.relatedTarget)) return;
          editorFileDropLine?.remove();
          editorFileDropLine = null;
        },
        ondrop: async (ev: any) => {
          if (!editorHasFiles(ev)) return;
          if (getBlockDrag()?.dragging) return;
          ev.preventDefault();
          const idx = Number(editorFileDropLine?.dataset.index ?? blockDropIndexAtY(ev.clientY));
          editorFileDropLine?.remove();
          editorFileDropLine = null;
          const files = [...(ev.dataTransfer?.files || [])];
          if (!files.length) return;
          const blocks = editorBlocks();
          const prev = blocks[idx - 1];
          let placement = idx === 0 ? { beforeIndex: 0 } : (prev ? prev.__uid : null);
          for (const f of files) {
            await insertImageFromFile(f, placement);
            const list = editorBlocks();
            const insertedUid = typeof placement === "object"
              ? (list[placement.beforeIndex]?.__uid ?? null)
              : (() => { const at = placement != null ? list.findIndex((b: any) => String(b.__uid) === String(placement)) : -1; return at >= 0 ? list[at + 1]?.__uid ?? null : list[list.length - 1]?.__uid ?? null; })();
            if (insertedUid != null) placement = insertedUid;
          }
        },
      },
      ...renderBlocksForEditor(),
      el("div", { class: "block-add-row" },
        !isQuizPageData(d) ? el("div", {
          class: "block-add",
          role: "button",
          tabindex: "0",
          onclick: () => {
            const data = blockEditorData();
            const nb = newBlock("paragraph", "");
            nb.__uid = data.__uid.next++;
            data.blocks.push(nb);
            blocksCommit();
            if (!appendBlockRowToEditor(nb, data.blocks)) rerenderMain();
            focusBlock(nb.__uid, "end");
          },
          onkeydown: (e: any) => {
            if (e.key !== "Enter" && e.key !== " ") return;
            e.preventDefault();
            e.currentTarget.click();
          },
        }, "+ New block") : null,
        isSlidesPageData(d) && !currentReadonly() ? el("div", {
          class: "block-add block-add-slide",
          role: "button",
          tabindex: "0",
          title: "Add a new slide (standalone --- separator)",
          onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); appendNewSlideToEditor(); },
          onclick: (e: any) => { e.preventDefault(); e.stopPropagation(); appendNewSlideToEditor(); },
          onkeydown: (e: any) => {
            if (e.key !== "Enter" && e.key !== " ") return;
            e.preventDefault();
            e.currentTarget.click();
          },
        }, "+ New slide") : null,
        isQuizPageData(d) && !currentReadonly() ? el("div", {
          class: "block-add block-add-question",
          role: "button",
          tabindex: "0",
          title: "Add a new quiz question preset (--- separator, ??? delimiter and starter answers)",
          onclick: () => {
            const data = blockEditorData();
            data.blocks.push(
              newBlock("divider"),
              newBlock("h2", "New question"),
              newBlock("paragraph", "???"),
              newBlock("todo", "Correct answer", true),
              newBlock("todo", "Wrong answer", false),
              newBlock("todo", "Wrong answer", false),
            );
            blocksCommit();
            rerenderMain();
          },
          onkeydown: (e: any) => {
            if (e.key !== "Enter" && e.key !== " ") return;
            e.preventDefault();
            e.currentTarget.click();
          },
        }, "+ New question") : null,
        isQuizPageData(d) && !currentReadonly() ? el("div", {
          class: "block-add block-add-round",
          role: "button",
          tabindex: "0",
          title: "Add a round separator (title card between rounds; manual by default, optional timed resume)",
          onclick: () => {
            const data = blockEditorData();
            const existing = (data.blocks || []).filter((b: any) => b && b.type === "code" && String(b.lang || "").trim() === "quiz" && /"round"\s*:/.test(b.text || "")).length;
            const next = insertRoundSeparator(data.blocks, `Round ${existing + 1}`, { appendAtEnd: true });
            data.blocks.splice(0, data.blocks.length, ...next);
            for (const b of data.blocks) if (b && b.__uid == null) b.__uid = data.__uid.next++;
            blocksCommit();
            rerenderMain();
          },
          onkeydown: (e: any) => {
            if (e.key !== "Enter" && e.key !== " ") return;
            e.preventDefault();
            e.currentTarget.click();
          },
        }, "+ Round separator") : null,
        isQuizPageData(d) && !currentReadonly() ? el("div", {
          class: "block-add block-add-quiz-answers",
          role: "button",
          tabindex: "0",
          title: "Add the ??? answer delimiter and answer choices preset",
          onclick: () => {
            const data = blockEditorData();
            data.blocks.push(
              newBlock("paragraph", "???"),
              newBlock("todo", "Correct answer", true),
              newBlock("todo", "Wrong answer", false),
              newBlock("todo", "Wrong answer", false),
            );
            blocksCommit();
            rerenderMain();
          },
          onkeydown: (e: any) => {
            if (e.key !== "Enter" && e.key !== " ") return;
            e.preventDefault();
            e.currentTarget.click();
          },
        }, "+ Answers to last") : null,
      ),
    );
    if (isQuizPageData(d)) editor.classList.add("quiz-accordion");
    const ro = currentReadonly();
    const templateFor = d.properties && typeof d.properties.template_for === "string" ? d.properties.template_for : "";
    let templateBanner = null;
    if (templateFor) {
      const dbName = state.elements.find((e: any) => e.kind === "database" && e.id === templateFor)?.title || "database";
      const curTitleOverride = d.properties?.template_title == null ? "" : String(d.properties.template_title);
      const newTitleInput = el("input", {
        class: "form-input template-meta-input",
        type: "text",
        placeholder: `Same as template name (${d.title || "Untitled"})`,
        value: curTitleOverride,
        disabled: ro ? "" : null,
        title: "Title given to each new page created from this template (supports @prop.…, @date.… and @page.title)",
      });
      let lastOverride = curTitleOverride;
      const commitNewTitle = async () => {
        if (ro) return;
        const next = newTitleInput.value.trim();
        if (next === lastOverride) return;
        lastOverride = next;
        const ok = await saveTemplateMeta(sel.id, { title: next ? next : null });
        if (!ok) { lastOverride = curTitleOverride; newTitleInput.value = curTitleOverride; }
      };
      newTitleInput.addEventListener("blur", commitNewTitle);
      newTitleInput.addEventListener("keydown", (e: any) => {
        if (e.key === "Enter") { e.preventDefault(); newTitleInput.blur(); }
        if (e.key === "Escape") { e.preventDefault(); newTitleInput.value = lastOverride; newTitleInput.blur(); }
      });
      const defaultBox = el("input", { type: "checkbox", checked: !!(d.template && d.template.default), disabled: ro ? "" : null });
      defaultBox.addEventListener("change", async () => {
        if (ro) return;
        const ok = await saveTemplateMeta(sel.id, { default: defaultBox.checked });
        if (!ok) defaultBox.checked = !defaultBox.checked;
      });
      templateBanner = el("div", { class: "template-banner" },
        el("div", { class: "template-banner-head" },
          el("span", { class: "mi template-banner-icon" }, "dashboard_customize"),
          el("div", { class: "template-banner-text" },
            el("strong", {}, `Template for ${dbName}`),
            el("span", {}, " — props and blocks here are copied into each new page. Dynamic references: @prop.Status, @page.title, @date.today, @date.yesterday, @date.tomorrow, @date.now, @date.now.hour, @date.now.timezone."),
          ),
          el("div", { class: "template-banner-actions" },
            el("button", { class: "small-btn", type: "button", onmousedown: (e: any) => { e.preventDefault(); openElement("database", templateFor); } }, "Open database"),
          ),
        ),
        el("div", { class: "template-page-meta" },
          el("label", { class: "template-meta-row" },
            el("span", { class: "template-meta-label" }, "New page title"),
            newTitleInput,
          ),
          el("label", { class: "template-meta-row template-meta-check" },
            defaultBox,
            el("span", {}, "Default template for new pages"),
          ),
        ),
      );
    }
    const titleNode = el("div", { class: "view-title-row" },
      el("input", {
        class: "page-title view-title",
        type: "text",
        value: d.title || "",
        placeholder: "Untitled",
        readOnly: ro,
        onblur: (e: any) => {
          if (ro) return;
          const t = e.target.value;
          if ((d.row || d.properties?.template_for) && t.trim() === "") {
            // Row pages and template pages need a title/name: restore the previous one.
            showToast(d.properties?.template_for ? "Template name cannot be empty" : "The title cannot be empty");
            e.target.value = d.title || "";
            return;
          }
          saveTitle(sel.id, t);
        },
        onkeydown: (e: any) => {
          if (e.key === "Enter") {
            e.preventDefault();
            e.target.blur();
            if (!ro) {
              const blocks = editorBlocks();
              applyBlockNav(blocks, moveBlock(blocks, -1, "down"));
            }
            return;
          }
          if (e.key === "ArrowDown" && !ro) {
            // ArrowDown from the title moves into the first block: caret at the
            // start of a text block, or selects a non-text block (page-link).
            e.preventDefault();
            e.target.blur();
            const blocks = editorBlocks();
            applyBlockNav(blocks, moveBlock(blocks, -1, "down"));
          }
        },
      }),
      renderPrivateBadge(d),
      ro ? el("span", { class: "lock-badge", title: "Read-only" }, "🔒 Locked") : null,
    );
    const slidesPage = isSlidesPageData(d);
    const quizPage = isQuizPageData(d);
    if (quizPage) {
      if (state.__lastQuizPageId !== d.id) {
        state.quizEditPageId = null;
        state.quizHeaderIndex = null;
        state.__lastQuizPageId = d.id;
      }
    } else {
      state.__lastQuizPageId = null;
      state.quizEditPageId = null;
      state.quizHeaderIndex = null;
    }
    const quizEditing = quizPage && state.quizEditPageId === d.id;
    const specialPage = slidesPage || quizPage;
    let pageContent = templateBanner ? el("div", { class: "template-page-content" }, templateBanner, editor) : editor;
    if (slidesPage) {
      const previewPane = el("aside", { class: "slides-preview-pane", "data-slides-preview": "", "aria-label": "Slide preview" });
      renderSlidesPreviewPanel(previewPane, editorBlocks(), activeSlideIndexForPage(), d);
      pageContent = el("div", { class: "slides-editor-layout" },
        el("div", { class: "slides-editor-pane" }, templateBanner ? el("div", { class: "template-page-content" }, templateBanner, editor) : editor),
        previewPane,
      );
    }
    if (quizPage) {
      if (!quizEditing) {
        pageContent = renderQuizLockedView(d, editorBlocks());
      } else {
        const previewPane = el("aside", { class: "quiz-preview-pane", "data-quiz-preview": "", "aria-label": "Quiz preview" });
        renderQuizPreviewPanel(previewPane, editorBlocks(), d);
        pageContent = el("div", { class: "quiz-editor-layout" },
          el("div", { class: "quiz-editor-pane" }, templateBanner ? el("div", { class: "template-page-content" }, templateBanner, editor) : editor),
          previewPane,
        );
      }
    }
    const chrome = renderViewChrome(sel, {
      kind: "page", id: sel.id, data: d,
      fullWidth: fullWidth || specialPage,
      hasCover: !!d.properties?.cover,
      titleNode,
      content: pageContent,
    });
    const view = viewOptionsOf(d, "page");
    // Dynamic width: a manual max-width (Layout → Max width…) or the default
    // narrow (920px) / full width toggle.
    const pageMaxW = containerMaxWidth("page", view, fullWidth);
    const pageMaxStyle = specialPage ? "max-width:none" : (pageMaxW != null ? `max-width:${pageMaxW}px` : "max-width:none");
    // The TOC rail sits below the cover (so it starts under it) and sticks to
    // the top of the scroll viewport once the page scrolls past the cover.
    return el("main", { class: `main ${viewClasses(view).join(" ")}${slidesPage ? " slides-page" : ""}${quizPage ? " quiz-page" : ""}`.trim() },
      el("div", { class: "view-cover-slot" }, renderViewCoverSlot()),
      !specialPage && view.toc ? renderPageToc(editorBlocks()) : null,
      el("div", { class: "page-container", style: pageMaxStyle }, renderPageStatusSlot(sel), chrome),
    );
  }

  let tocState: any = null; // { cleanup }

  /** Tear down the previous TOC scroll listener. */
  function teardownPageToc() {
    if (!tocState) return;
    tocState.cleanup?.();
    tocState = null;
  }

  /**
   * Page table-of-contents rail: small lines when idle (one per heading, the
   * section in view highlighted), expanding to a card of heading titles on hover.
   * Returns null when the page has fewer than two headings.
   */
  function renderPageToc(blocks: any) {
    teardownPageToc();
    const headings = extractHeadings(blocks);
    if (headings.length < 2) return null;
    // Each heading is ONE button that shows its title inside the collapsed card;
    // in idle state the card is collapsed into a tiny line (see CSS), so moving
    // the mouse in/out morphs the same elements between lines and the full TOC.
    const items = headings.map((h: any, i: any) =>
      el("button", {
        class: `toc-item toc-item-l${Math.min(4, Math.max(1, h.level))}`,
        "data-uid": String(h.uid),
        "data-index": String(i),
        title: h.text,
        onmousedown: (e: any) => {
          e.preventDefault(); e.stopPropagation();
          items.forEach((it: any, j: any) => it.classList.toggle("active", j === i));
          jumpToHeading(h.uid);
        },
      },
        el("span", { class: "toc-item-line" }),
        el("span", { class: "toc-item-text" }, h.text),
      ),
    );
    const card = el("div", { class: "toc-card" }, el("div", { class: "toc-card-inner" }, ...items));
    const wrap = el("div", { class: "page-toc" }, card);
    const lines = items;
    // Scrollspy: highlight the heading currently in view (throttled with rAF).
    const update = () => {
      const main = state.cardModal ? document.querySelector(".card-modal-body > main.main") : document.querySelector("main.main");
      if (!main || !wrap.isConnected) return;
      const rows = headings.map((h: any) => document.querySelector(`[data-block-uid="${h.uid}"]`));
      const mainTop = main.getBoundingClientRect().top;
      const threshold = main.clientHeight * 0.25;
      const tops = rows.map((r: any) => (r ? r.getBoundingClientRect().top - mainTop : Infinity));
      const idx = activeHeadingIndex(tops, threshold);
      lines.forEach((ln: any, i: any) => ln.classList.toggle("active", i === idx));
      items.forEach((it: any, i: any) => it.classList.toggle("active", i === idx));
    };
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => { raf = 0; update(); });
    };
    // The TOC is appended into the new main after this function returns; attach
    // the listener on the next frame so the DOM is in place.
    requestAnimationFrame(() => {
      if (!wrap.isConnected) return;
      const m = state.cardModal ? document.querySelector(".card-modal-body > main.main") : document.querySelector("main.main");
      if (m) {
        m.addEventListener("scroll", onScroll, { passive: true });
        update();
        tocState = { cleanup: () => m.removeEventListener("scroll", onScroll) };
      }
    });
    return wrap;
  }

  function jumpToHeading(uid: any) {
    const row = document.querySelector(`[data-block-uid="${uid}"]`);
    const main = document.querySelector("main.main");
    if (!row || !main) return;
    // Scroll the block to a fixed offset from the top of the scroll viewport
    // (a bit below the top, like a scrollspy landing point).
    const OFFSET = 80;
    const mainRect = main.getBoundingClientRect();
    const rowRect = row.getBoundingClientRect();
    const top = main.scrollTop + (rowRect.top - mainRect.top) - OFFSET;
    main.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
    // Ensure the block is active for keyboard flow.
    setActiveBlock(uid);
  }

  /** SVG chevron for the back/forward nav buttons. */
  function chevronIcon(dir: any) {
    const span = el("span", { class: "nav-chevron" });
    span.innerHTML = dir === "left"
      ? '<svg viewBox="0 0 16 16" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="10,3 5,8 10,13"/></svg>'
      : '<svg viewBox="0 0 16 16" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6,3 11,8 6,13"/></svg>';
    return span;
  }

  // Hover popover for tab titles (shows the full title when the tab is clipped).
  let tabTitlePop: any = null;
  let tabTitlePopTimer: any = null;
  function hideTabTitlePop() {
    clearTimeout(tabTitlePopTimer);
    tabTitlePop?.remove();
    tabTitlePop = null;
  }
  function showTabTitlePop(tabEl: any, text: any) {
    hideTabTitlePop();
    const titleEl = tabEl.querySelector(".tab-title");
    // Only show when the title is actually truncated (or the tab is icon-only).
    const truncated = !titleEl || titleEl.scrollWidth > titleEl.clientWidth + 1 || titleEl.clientWidth < 8;
    if (!truncated) return;
    tabTitlePopTimer = setTimeout(() => {
      const r = tabEl.getBoundingClientRect();
      const pop = el("div", { class: "tab-title-pop" }, text);
      document.body.append(pop);
      const pr = pop.getBoundingClientRect();
      let left = Math.min(r.left, window.innerWidth - pr.width - 8);
      left = Math.max(8, left);
      pop.style.left = `${left}px`;
      pop.style.top = `${r.bottom + 6}px`;
      tabTitlePop = pop;
    }, 350);
  }

  // ---- Tab drag reordering --------------------------------------------------
  // Pointer-driven: press on a tab, move past a small threshold to start
  // dragging, drop over a tab's left/right half to insert before/after.
  function renderMainContent(opts: any = {}) {
    const sel = state.selection;
    if (sel.kind !== "page") {
      state.quizEditPageId = null;
      state.quizHeaderIndex = null;
      state.__lastQuizPageId = null;
    }

    if ((sel.kind === "page" || sel.kind === "database") && sel.data && !sel.error
      && state.revision && state.revision.kind === sel.kind && state.revision.id === sel.id) {
      return renderRevisionView(sel);
    }

    if (sel.kind === "page") {
      if (sel.error) return el("main", { class: "main" }, el("div", { class: "error" }, sel.error));
      const d = sel.data;
      if (!d) return el("main", { class: "main" }, el("div", { class: "placeholder" }, "Loading…"));
      blockEditorData();
      return renderPageEditor(d, sel);
    }

    if (sel.kind === "database") {
      if (sel.error) return el("main", { class: "main" }, el("div", { class: "error" }, sel.error));
      const d = sel.data;
      if (!d) return el("main", { class: "main" }, el("div", { class: "placeholder" }, "Loading…"));
      const sidEl = state.elements.find((e: any) => e.kind === "database" && e.id === sel.id);
      const dbData = { ...d, favorite: !!sidEl?.favorite, cover: d.cover ?? sidEl?.cover ?? null, cover_pos: d.cover_pos ?? sidEl?.cover_pos ?? null };
      const viewKey = sel.inlineKey || sel.id;
      const dbMain = renderEditableTable(viewKey, d);
      const sourceTableId = d.source_table_id || null;
      const sourceEl = sourceTableId ? state.elements.find((e: any) => e.kind === "database" && e.id === sourceTableId) : null;
      const sourceName = sourceEl?.title || sourceTableId || "source database";
      const dbRo = currentReadonly();
      const extensionLocked = dbRo || !!d.locked || !!(sourceEl && (sourceEl.locked === true || sourceEl.locked === 1));
      const extensionBanner = sourceTableId
        ? el("div", { class: "extension-banner", role: "note" },
            el("span", { class: "mi extension-banner-icon", "aria-hidden": "true" }, "extension"),
            el("div", { class: "extension-banner-text" },
              el("strong", {}, "Extension"),
              " of ",
              el("button", { class: "link-btn extension-source-link", type: "button", onclick: () => openElement("database", sourceTableId) }, sourceName),
              " — inherited source columns are read-only here; source edits and row additions appear immediately.",
            ),
            el("div", { class: "extension-banner-actions" },
              el("button", { class: "small-btn", type: "button", disabled: extensionLocked ? "" : null, onclick: () => openMergeExtensionDialog(sel.id, d) }, "Merge into source…"),
              el("button", { class: "small-btn danger-btn", type: "button", disabled: extensionLocked ? "" : null, onclick: () => confirmDiscardExtension(sel.id, d) }, "Discard extension"),
            ),
          )
        : null;
      const viewTabs = renderDbViewTabs(viewKey, d);
      const topTabs = viewTabs && viewTabs.classList.contains("top");
      const content = topTabs
        ? el("div", { class: "view-content db-with-views top" },
            el("div", { class: "db-top-tabs" }, viewTabs),
            el("div", { class: "db-main-col" }, extensionBanner, dbMain),
          )
        : el("div", { class: `view-content db-with-views${viewTabs ? " has-left-tabs" : ""}` },
            viewTabs,
            el("div", { class: "db-main-col" }, extensionBanner, dbMain),
          );
      const titleNode = el("div", { class: "view-title-row" },
        dbRo
          ? el("h1", { class: "view-title" }, d.name || "Untitled database")
          : el("input", {
              class: "page-title view-title db-title-input",
              type: "text",
              value: d.name || "",
              placeholder: "Untitled database",
              "aria-label": "Database name",
              onblur: async (e: any) => {
                const name = e.target.value.trim();
                if (!name) {
                  // Database names are required: restore the previous one.
                  e.target.value = d.name || "";
                  return;
                }
                if (name === (d.name || "")) return;
                await renameDatabase(sel.id, name);
              },
              onkeydown: (e: any) => {
                if (e.key === "Enter") { e.preventDefault(); e.target.blur(); }
                if (e.key === "Escape") { e.preventDefault(); e.target.value = d.name || ""; e.target.blur(); }
              },
            }),
        renderPrivateBadge(d),
        dbRo ? el("span", { class: "lock-badge", title: "Read-only" }, "🔒 Locked") : null,
      );
      const chrome = renderViewChrome(sel, {
        kind: "database", id: sel.id, data: dbData,
        fullWidth: false,
        hasCover: !!dbData.cover,
        titleNode,
        content,
      });
      const dbView = viewOptionsOf(d, "database");
      return el("main", { class: `main ${viewClasses(dbView).join(" ")}`.trim() },
        el("div", { class: "view-cover-slot" }, renderViewCoverSlot()),
        el("div", { class: "page-container", style: "max-width:none" }, chrome),
      );
    }

    if (sel.kind === "query") {
      return el(
        "main",
        { class: "main" },
        el("div", { class: "topbar" }, el("h1", {}, "SQL console"), el("span", { class: "sub" }, "Read-only queries over the materialized index")),
        el(
          "div",
          { class: "toolbar" },
          el("input", {
            type: "text",
            value: state.queryText,
            placeholder: "SELECT id, title FROM doc_ref WHERE active = 1",
            oninput: (e: any) => (state.queryText = e.target.value),
            onkeydown: (e: any) => {
              if (e.key === "Enter") runQuery();
            },
          }),
          el("button", { onclick: runQuery }, "Run"),
        ),
        state.queryError ? el("div", { class: "error" }, state.queryError) : null,
        state.queryResult ? renderTable(state.queryResult.columns, state.queryResult.rows) : el("div", { class: "placeholder" }, "Results appear here."),
      );
    }

    if (sel.kind === "home") {
      return renderHomeView({
        el,
        renderIconEl,
        state,
        workspaceReadonly,
        createElement,
        openFuzzyFinder,
        loadHome,
        openWorkspaceView,
        toggleHomePinEntry,
        openElement,
      });
    }

    if (sel.kind === "library") {
      return renderLibraryView({
        el, state, render, workspaceReadonly, api, showToast, confirmDialog,
        renderIconEl, defaultTypeIcon, openElement,
      });
    }

    if (sel.kind === "media") {
      return renderMediaView();
    }

    if (sel.kind === "calendar") {
      return renderOverallCalendarView({ el, state, render, openElement, openCalendarGotoDialog });
    }

    if (sel.kind === "workspace") {
      return renderWorkspaceView();
    }

    if (sel.kind === "settings") {
      return renderSettingsView();
    }

    if (sel.kind === "credits") {
      return renderCreditsView({
        el,
        brandSvg,
        openExternal: (url: any) => { if (typeof api.openExternal === "function") api.openExternal(url); },
        onBack: () => { state.selection = creditsBackSelection(); render(); },
      });
    }

    return renderWelcomeView();
  }

  /** Choose a workspace folder, then reload the app with it. */
  async function chooseWorkspaceFolder() {
    const res = await api.chooseWorkspace?.();
    if (!res || !res.root) return;
    await applyWorkspaceInfo(res);
  }




  async function refreshWorkspaceMeta() {
    const info = await api.workspaceInfo?.();
    if (info && info.root) adoptMeta(info);
  }

  // ---------------------------------------------------------------------------
  // Super tool menu (Ctrl/Cmd+Shift+P): a context-aware palette of app actions.
  // ---------------------------------------------------------------------------
  return {
    editorFileDropLine: () => editorFileDropLine,
    renderPageEditor, teardownPageToc, renderPageToc, jumpToHeading, chevronIcon,
    hideTabTitlePop, showTabTitlePop, renderMainContent, chooseWorkspaceFolder, refreshWorkspaceMeta,
  };
}
