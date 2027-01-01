// Block row rendering, inline database/caption blocks, block input and keyboard
// navigation/shortcuts in the editor.
import { nextCtrlAStep } from "../selection.js";
import { pageRefLine, isSingleBaselessLink, convertBaselessLinks } from "../page-refs.js";
import { moveBlock, moveBlockSideways, backspaceIntent, deleteIntent, arrowDownCreatesBlock } from "../block-nav.js";
import { isMermaidLang } from "../mermaid-block.js";
import { spoilerRedactionLines } from "../spoiler-block.js";
import { isSlidesPageData } from "../slides-model.js";
import { isQuizPageData } from "../quiz-model.js";
import { parseMarkdownBlocks, looksLikeMarkdown, parsedBlockToEditor } from "../md-blocks.js";
import { typedContainerForEdit } from "../typed-container-model.js";
import { parseInlineConfig, serializeInlineConfig } from "../inline-database.js";
import { isSingleUrl } from "../link-block.js";
import { isCaptionableBlock, normalizeCaption } from "../caption-block.js";
import { isChartLang } from "../chart-model.js";
import { isSummaryLang } from "../summary-block-model.js";
import type { ElBuilder } from "./types.js";

export interface BlockRowViewContext {
  applyBlockNav: any;
  applyCommand: any;
  applyLinkBlock: any;
  beginCaretDrag: any;
  blockEditorData: any;
  blockIsFullWidth: any;
  blocksCommit: any;
  caretClientRect: any;
  caretOffsetInEditable: any;
  clearBlockSelection: any;
  closeBlockMenu: any;
  closeSlash: any;
  currentReadonly: any;
  defaultTypeIcon: any;
  deleteMultiBlockSelection: any;
  deleteSelectedBlocks: any;
  domToMarkdown: any;
  editableTextLength: any;
  editorBlocks: any;
  ensureInlineScope: any;
  extendCaretSelection: any;
  extendSelectionAcrossBlocks: any;
  fetchLinkMeta: any;
  filteredCommands: any;
  focusBlock: any;
  getAudioRecording: any;
  getBlockMenu: any;
  getBodySaveTimer: () => any;
  getListTypes: () => any;
  getNonEditableBlocks: () => any;
  getSlash: () => any;
  getVideoRecording: any;
  inheritContainerFields: (to: any, from: any) => void;
  indentBlock: any;
  inlineKeyFor: any;
  insertBlockBelow: any;
  insertBlockRowInPlace: any;
  insertImageFromFile: any;
  insertImageFromUrlBlock: any;
  isButtonBlockLang: any;
  isMultiBlockSelection: any;
  loadInlineTable: any;
  markdownInputRule: any;
  newBlock: any;
  onRecordingPage: any;
  openElement: any;
  openInlineDatabase: any;
  openLinkChooser: any;
  openSlash: any;
  outdentBlock: any;
  plainTextOfMarkdown: any;
  rangeFragmentMarkdown: any;
  removeBlockWithKeyboard: any;
  renderAudioBlock: any;
  renderAudioRecordingBlock: any;
  renderBlockMenu: any;
  renderButtonBlock: any;
  renderCodeBlock: any;
  renderDbViewTabs: any;
  renderDrawingBlock: any;
  renderEditableTable: any;
  renderGraphBlock: any;
  renderIconEl: any;
  renderImageBlock: any;
  renderLinkBlock: any;
  renderMathBlock: any;
  renderSlashMenu: any;
  renderSummaryBlock: any;
  renderTableBlock: any;
  renderVideoBlock: any;
  renderVideoRecordingBlock: any;
  replaceBlockRowInPlace: any;
  rerenderMain: any;
  scheduleSlidesPreviewUpdate: any;
  scheduleQuizPreviewUpdate?: any;
  selectBlockForKeyboard: any;
  selectEditableContents: any;
  selectWordAtPoint: any;
  setActiveBlock: any;
  setBlockMenu: any;
  setEditableInlineHtml: any;
  setSpoilerRevealed: any;
  showToast: any;
  startBlockDrag: any;
  state: any;
  syncEditableInlineRendering: any;
  el: ElBuilder;
}

export function createBlockRowViewFeature(ctx: BlockRowViewContext) {
  const { applyBlockNav, applyCommand, applyLinkBlock, beginCaretDrag, blockEditorData, blockIsFullWidth, blocksCommit, caretClientRect, caretOffsetInEditable, clearBlockSelection, closeBlockMenu, closeSlash, currentReadonly, defaultTypeIcon, deleteMultiBlockSelection, deleteSelectedBlocks, domToMarkdown, editableTextLength, editorBlocks, ensureInlineScope, extendCaretSelection, extendSelectionAcrossBlocks, fetchLinkMeta, filteredCommands, focusBlock, getAudioRecording, getBlockMenu, getBodySaveTimer, getListTypes, getNonEditableBlocks, getSlash, getVideoRecording, inheritContainerFields, indentBlock, inlineKeyFor, insertBlockBelow, insertBlockRowInPlace, insertImageFromFile, insertImageFromUrlBlock, isButtonBlockLang, isMultiBlockSelection, loadInlineTable, markdownInputRule, newBlock, onRecordingPage, openElement, openInlineDatabase, openLinkChooser, openSlash, outdentBlock, plainTextOfMarkdown, rangeFragmentMarkdown, removeBlockWithKeyboard, renderAudioBlock, renderAudioRecordingBlock, renderBlockMenu, renderButtonBlock, renderCodeBlock, renderDbViewTabs, renderDrawingBlock, renderEditableTable, renderGraphBlock, renderIconEl, renderImageBlock, renderLinkBlock, renderMathBlock, renderSlashMenu, renderSummaryBlock, renderTableBlock, renderVideoBlock, renderVideoRecordingBlock, replaceBlockRowInPlace, rerenderMain, scheduleSlidesPreviewUpdate, scheduleQuizPreviewUpdate, selectBlockForKeyboard, selectEditableContents, selectWordAtPoint, setActiveBlock, setBlockMenu, setEditableInlineHtml, setSpoilerRevealed, showToast, startBlockDrag, state, syncEditableInlineRendering, el } = ctx;
  function renderInlineDatabaseBlock(block: any, uid: any, blocks: any) {
    const sel = state.selection;
    const config = parseInlineConfig(block.text);
    if (sel.kind !== "page" || !sel.data) return el("div", { class: "inline-db-block" }, "Inline database");
    if (!config) return el("div", { class: "inline-db-block inline-db-error" }, "Invalid inline database block");
    const key = inlineKeyFor(sel.id, config.id);
    const nextText = serializeInlineConfig(config);
    let scope = state.inlineTables[key];
    if (!scope) {
      scope = ensureInlineScope(key, sel.id, config);
    } else if ((scope.config ? serializeInlineConfig(scope.config) : "") !== nextText) {
      scope.config = config;
      scope.tableId = config.table_id;
      scope.data = null;
      scope.error = "";
      scope.loading = false;
    }
    const load = () => {
      if (!scope.data && !scope.loading && !scope.error) {
        loadInlineTable(key).then(() => {
          if (state.selection.kind === "page" && state.selection.id === sel.id) rerenderMain();
        });
      }
    };
    load();
    const dbEl = state.elements.find((e: any) => e.kind === "database" && e.id === config.table_id);
    const wrap = el("div", {
      class: "inline-db-block", "data-inline-db-id": config.id, "data-table-id": config.table_id,
      tabindex: "-1",
      onmousedown: (e: any) => {
        if (e.target.closest?.("button, a, input, select, textarea, [contenteditable='true'], .db-table-editor, .tablewrap")) return;
        e.preventDefault();
        selectBlockForKeyboard(uid);
      },
      onkeydown: (e: any) => {
        const t = e.target;
        if (t !== e.currentTarget && t.closest?.("input, textarea, select, button, a, [contenteditable='true'], .db-table-editor")) return;
        if (e.key === "Backspace" || e.key === "Delete") { e.preventDefault(); state.selectedBlocks = new Set([String(uid)]); deleteSelectedBlocks(); }
      },
    });
    const head = el("div", { class: "inline-db-head" },
      el("span", { class: "inline-db-head-title" },
        renderIconEl(dbEl?.icon, dbEl?.icon_image, { className: "inline-db-icon", color: dbEl?.icon_color }) || defaultTypeIcon("database", "inline-db-icon"),
        dbEl?.title || config.table_id,
      ),
      el("button", {
        class: "small-btn inline-db-open", type: "button", title: "Open this database in its full view",
        onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); openInlineDatabase(sel.id, config.id); },
      }, el("span", { class: "mi" }, "open_in_new"), "Open"),
    );
    wrap.append(head);
    if (scope.error) {
      wrap.append(el("div", { class: "placeholder inline-db-error" },
        scope.error,
        el("button", { class: "small-btn", type: "button", onmousedown: (e: any) => { e.preventDefault(); scope.error = ""; loadInlineTable(key).then(() => rerenderMain()); } }, "Retry"),
      ));
    } else if (!scope.data) {
      wrap.append(el("div", { class: "placeholder inline-db-loading" }, "Loading inline database…"));
    } else {
      const data = scope.data;
      const viewTabs = renderDbViewTabs(key, data);
      const topTabs = viewTabs && viewTabs.classList.contains("top");
      const content = topTabs
        ? el("div", { class: "view-content db-with-views top" },
            el("div", { class: "db-top-tabs" }, viewTabs),
            el("div", { class: "db-main-col" }, renderEditableTable(key, data)),
          )
        : el("div", { class: `view-content db-with-views${viewTabs ? " has-left-tabs" : ""}` },
            viewTabs,
            el("div", { class: "db-main-col" }, renderEditableTable(key, data)),
          );
      wrap.append(content);
    }
    return wrap;
  }

  /** Active Baseless highlight palette used by drawing stroke/fill swatches. */
  // ---- Formula summary blocks and sparklines --------------------------------
  function renderBlockCaption(block: any, uid: any) {
    if (!isCaptionableBlock(block)) return null;
    const readonly = currentReadonly();
    const caption = normalizeCaption(block.caption);
    if (readonly && !caption) return null;
    const wrap = el("div", { class: `block-caption${caption ? " has-caption" : ""}`, "data-caption-for": String(uid) });
    const text = el("div", {
      class: "block-caption-text",
      contenteditable: readonly ? "false" : "true",
      spellcheck: "true",
      role: "textbox",
      "aria-label": "Caption",
      "data-placeholder": "Add a caption…",
      onmousedown: (e: any) => { e.stopPropagation(); },
      onkeydown: (e: any) => {
        e.stopPropagation();
        if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); e.currentTarget.blur(); }
        if (e.key === "Escape") { e.preventDefault(); e.currentTarget.blur(); }
      },
      onpaste: (e: any) => {
        e.preventDefault();
        const plain = normalizeCaption((e.clipboardData || (window as any).clipboardData)?.getData("text/plain") || "");
        if (plain) document.execCommand("insertText", false, plain);
      },
      oninput: (e: any) => {
        const raw = String(e.currentTarget.textContent || "").replace(/[\r\n]/g, " ");
        const text = raw.trim() ? raw : "";
        if (text) block.caption = text;
        else delete block.caption;
        wrap.classList.toggle("has-caption", !!text);
        blocksCommit();
      },
      onblur: (e: any) => {
        if (e.target.__stale || !e.target.isConnected) return;
        const clean = normalizeCaption(e.target.textContent || block.caption || "");
        if (clean) {
          block.caption = clean;
          if (e.target.textContent !== clean) e.target.textContent = clean;
        } else {
          delete block.caption;
          e.target.textContent = "";
        }
        wrap.classList.toggle("has-caption", !!clean);
        blocksCommit();
      },
    }, caption);
    wrap.append(text);
    return wrap;
  }

  function renderCaptionStack(block: any, uid: any, content: any) {
    if (!isCaptionableBlock(block)) return content;
    const typeClass = block.type === "image" ? " block-caption-stack-image" : "";
    return el("div", { class: `block-caption-stack${typeClass}` }, content, renderBlockCaption(block, uid));
  }

  function renderBlockRow(block: any, index: any, blocks: any) {
    const uid = block.__uid;
    const type = block.type;
    const rowClass = `block-row block-${type}`;

    const controls = () =>
      (currentReadonly() ? null :
      el(
        "div",
        { class: "block-controls" },
        el("button", {
          class: "block-ctl block-plus",
          title: "Add a block below",
          contenteditable: "false",
          onmousedown: (e: any) => {
            e.preventDefault();
            insertBlockBelow(block, blocks);
          },
        }, "+"),
        el("button", {
          class: "block-ctl block-handle",
          title: "Drag to move · click for actions",
          contenteditable: "false",
          onmousedown: (e: any) => {
            e.preventDefault();
            e.stopPropagation();
            if (getBlockMenu() && getBlockMenu().uid === uid) { closeBlockMenu(); return; }
            closeSlash();
            startBlockDrag(e, block, blocks);
          },
        }, el("span", { class: "block-handle-dots", "aria-hidden": "true" })),
      ));

    const depth = block.depth || 0;
    const isList = getListTypes().has(type);

    const marker = () => {
      if (type === "bullet") return el("span", { class: "block-marker" }, "•");
      if (type === "numbered") {
        // Count consecutive numbered blocks at the same depth for the displayed number.
        let n = 1;
        for (let i = index - 1; i >= 0 && blocks[i].type === "numbered"; i--) {
          const d = blocks[i].depth || 0;
          if (d < depth) break;
          if (d === depth) n++;
        }
        return el("span", { class: "block-marker" }, `${n}.`);
      }
      if (type === "todo") {
        return el("span", {
          class: `block-marker block-check${block.checked ? " checked" : ""}`,
          onmousedown: (e: any) => {
            e.preventDefault();
            block.checked = !block.checked;
            blocksCommit();
            rerenderMain();
          },
        }, block.checked ? "✓" : "");
      }
      // No gutter for text blocks: their text aligns with the title/properties
      // above (the page container's content edge). Lists show a marker there.
      return null;
    };

    const rowAttrs = () => ({
      class: `${rowClass}${isList ? " block-list" : ""}${blockIsFullWidth(block) ? " block-full-width" : ""}${state.activeBlockUid === uid ? " block-active" : ""}${state.selectedBlocks.has(String(uid)) ? " block-selected" : ""}`,
      "data-block-uid": uid,
      "data-depth": String(depth),
      style: isList && depth > 0 ? `--depth-indent:${depth * 24}px` : "",
      oncontextmenu: (ev: any) => {
        ev.preventDefault();
        ev.stopPropagation();
        closeBlockMenu();
        closeSlash();
        setBlockMenu({ uid, x: Math.round(ev.clientX), y: Math.round(ev.clientY), submenu: null });
        renderBlockMenu();
      },
    });

    // Non-text blocks can be keyboard-selected (ArrowUp/Down) and focused.
    const selectableAttrs = () => ({
      ...rowAttrs(),
      tabindex: "-1",
      onkeydown: (e: any) => {
        const t = e.target;
        if (t instanceof Element && t !== e.currentTarget && t.closest?.("input, textarea, select, button, a, [contenteditable='true'], .db-table-editor, .table-block, .drawing-block")) return;
        onBlockKeydown(e, block, blocks.indexOf(block), blocks);
      },
      onfocus: () => setActiveBlock(uid),
    });
    const audioRecorder = getAudioRecording();
    if (audioRecorder && audioRecorder.insertUid != null && String(audioRecorder.insertUid) === String(uid) && onRecordingPage(audioRecorder)) {
      const attrs: any = rowAttrs();
      attrs.class = `${attrs.class} block-audio audio-recording-row`;
      return el("div", attrs, renderAudioRecordingBlock(audioRecorder));
    }
    const videoRecorder = getVideoRecording();
    if (videoRecorder && videoRecorder.insertUid != null && String(videoRecorder.insertUid) === String(uid) && onRecordingPage(videoRecorder)) {
      const attrs: any = rowAttrs();
      attrs.class = `${attrs.class} block-video video-recording-row`;
      return el("div", attrs, renderVideoRecordingBlock(videoRecorder));
    }
    if (type === "divider") {
      const attrs: any = rowAttrs();
      // Clicking a divider previews the slide that starts after it.
      attrs.onmousedown = (ev: any) => { if (!ev.target.closest?.(".block-controls")) setActiveBlock(uid); };
      return el("div", attrs, controls(), marker(), el("hr", { class: "block-divider" }));
    }
    if (type === "step") {
      const attrs: any = rowAttrs();
      attrs.onmousedown = (ev: any) => { if (!ev.target.closest?.(".block-controls")) setActiveBlock(uid); };
      return el("div", attrs, controls(), marker(), el("div", { class: "block-step-break", role: "separator", "aria-label": "Step break" },
        el("span", { class: "block-step-break-line", "aria-hidden": "true" }),
        el("span", { class: "block-step-break-label" }, "Step break"),
        el("span", { class: "block-step-break-line", "aria-hidden": "true" }),
      ));
    }
    if (type === "image") {
      // Image blocks have no text editable, so the marker/placeholder is skipped.
      return el("div", selectableAttrs(), controls(), renderCaptionStack(block, uid, renderImageBlock(block, uid, blocks)));
    }
    if (type === "audio") {
      return el("div", selectableAttrs(), controls(), renderAudioBlock(block, uid, blocks));
    }
    if (type === "video") {
      return el("div", selectableAttrs(), controls(), renderCaptionStack(block, uid, renderVideoBlock(block, uid, blocks)));
    }
    if (type === "math") {
      return el("div", selectableAttrs(), controls(), renderMathBlock(block, uid, blocks));
    }
    if (type === "graph") {
      return el("div", selectableAttrs(), controls(), renderGraphBlock(block, uid, blocks));
    }
    if (type === "link") {
      return el("div", selectableAttrs(), controls(), renderLinkBlock(block));
    }
    if (type === "table") {
      return el("div", selectableAttrs(), controls(), renderTableBlock(block, uid, blocks));
    }
    if (type === "inlinedb") {
      return el("div", selectableAttrs(), controls(), renderInlineDatabaseBlock(block, uid, blocks));
    }
    if (type === "drawing") {
      return el("div", selectableAttrs(), controls(), renderCaptionStack(block, uid, renderDrawingBlock(block, uid, blocks)));
    }
    if (type === "pagelink") {
      // Page link block: a non-editable reference card (click opens the page).
      const m = /^\[\[([^\]]+)\]\]$/.exec((block.text || "").trim());
      const pageId = m ? m[1] : "";
      const target = state.elements.find((e: any) => e.id === pageId);
      const iconEl = target ? renderIconEl(target.icon, target.icon_image, { className: "pagelink-block-icon", color: target.icon_color }) : null;
      const card = el("div", {
        class: "pagelink-block",
        title: "Open page",
        onmousedown: (ev: any) => { ev.preventDefault(); ev.stopPropagation(); if (pageId && target) openElement(target.kind, target.id); },
      },
        iconEl || defaultTypeIcon(target?.kind || "page", "pagelink-block-icon"),
        el("span", { class: "pagelink-block-title" }, target?.title || pageId || "Missing page"),
      );
      return el("div", selectableAttrs(), controls(), card);
    }

    if (type === "code") {
      if (isSummaryLang(block.lang)) return el("div", selectableAttrs(), controls(), renderSummaryBlock(block, uid));
      if (isButtonBlockLang(block.lang)) return el("div", selectableAttrs(), controls(), renderButtonBlock(block, uid, blocks));
      const codeEl = renderCodeBlock(block, uid, blocks);
      const captionable = isChartLang(block.lang) || isMermaidLang(block.lang);
      return el("div", rowAttrs(), controls(), marker(), captionable ? renderCaptionStack(block, uid, codeEl) : codeEl);
    }

    const isCode = type === "raw";
    const isSpoiler = type === "spoiler";
    const revealed = isSpoiler && state.revealedSpoilers.has(String(uid));
    const spoilerActions = isSpoiler ? el("div", { class: "spoiler-actions" },
      el("button", {
        class: "spoiler-btn mi", type: "button",
        title: revealed ? "Hide spoiler" : "Show spoiler",
        "aria-label": revealed ? "Hide spoiler" : "Show spoiler",
        onmousedown: (e: any) => {
          e.preventDefault();
          e.stopPropagation();
          setSpoilerRevealed(block, !revealed, { focus: !revealed, select: revealed });
        },
      }, revealed ? "visibility_off" : "visibility"),
      revealed ? el("button", {
        class: "spoiler-btn mi", type: "button", title: "Copy spoiler text", "aria-label": "Copy spoiler text",
        onmousedown: async (e: any) => {
          e.preventDefault();
          e.stopPropagation();
          try {
            await navigator.clipboard.writeText(plainTextOfMarkdown(block.text || ""));
            showToast("Copied spoiler text");
          } catch { showToast("Could not copy spoiler text"); }
        },
      }, "content_copy") : null,
    ) : null;
    const editable = el("div", {
      class: `block-editable${isSpoiler ? (revealed ? " spoiler-revealed" : " spoiler-hidden") : ""}`,
      contenteditable: currentReadonly() || (isSpoiler && !revealed) ? "false" : "true",
      "data-placeholder": isCode ? "Code…" : isSpoiler ? "Spoiler text" : "Press / to insert blocks",
      "data-always-placeholder": index === 0 && type === "paragraph" ? "1" : null,
      oninput: (e: any) => {
        const target = e.target;
        const text = isCode
          ? target.innerText.replace(/\n$/, "")
          : (target.children.length === 0 ? target.textContent : domToMarkdown(target));
        target.__raw = text;
        onBlockInput(block, text, target, blocks);
        // Live inline formatting only re-renders when the markdown structure
        // changes; plain typing stays on the browser's native fast path.
        if (!isCode && block.type !== "divider" && target.isConnected) {
          syncEditableInlineRendering(target, block.text || "");
        }
        if (isSlidesPageData(state.selection && state.selection.data)) scheduleSlidesPreviewUpdate();
        else if (isQuizPageData(state.selection && state.selection.data)) scheduleQuizPreviewUpdate?.();
      },
      onkeydown: (e: any) => onBlockKeydown(e, block, blocks.indexOf(block), blocks),
      onfocus: () => setActiveBlock(uid),
      onmousedown: (e: any) => {
        const ref = e.target.closest?.("[data-page-ref]");
        if (ref) {
          e.preventDefault();
          const targetId = ref.getAttribute("data-page-ref");
          if (state.elements.some((el: any) => el.id === targetId)) openElement("page", targetId);
          return;
        }
        setActiveBlock(uid);
        if (e.button === 0 && state.selectedBlocks.size) clearBlockSelection();
        if (e.button === 0) {
          // Shift-click extends from the existing selection anchor instead of
          // collapsing the selection at the click point.
          if (e.shiftKey && extendCaretSelection(e)) return;
          // Own the caret placement so a drag can extend the selection across
          // other blocks (native drag would stop at this contenteditable).
          // preventDefault also stops the browser focusing the editable, so do it.
          e.preventDefault();
          e.currentTarget?.focus?.();
          // Double-click selects the word under the pointer; triple-click the block's text.
          // (Native word selection is suppressed by our preventDefault above.)
          if (e.detail >= 3) {
            selectEditableContents(e.currentTarget);
            return;
          }
          if (e.detail === 2) {
            if (!selectWordAtPoint(e.clientX, e.clientY)) {
              // Clicked on whitespace/punctuation: collapse to the caret position.
              beginCaretDrag(e);
            }
            return;
          }
          beginCaretDrag(e);
        }
      },
      onblur: (e: any) => {
        // If the block was converted/re-rendered meanwhile (e.g. the getSlash() menu
        // turned this block into a table/image/heading), the editable was
        // detached, or this is an older DOM node for the same block, its stale
        // text must not overwrite the current block content.
        const liveEditable = document.querySelector(`[data-block-uid="${uid}"] [contenteditable="true"]`);
        if (e.target.__stale || !e.target.isConnected || e.target !== liveEditable || block.type !== type) {
          if (getSlash() && getSlash().blockUid === uid) closeSlash();
          return;
        }
        // Leaving the block: commit current text (avoid clobbering rendered inline markup)
        if (e.target.__raw !== undefined) block.text = e.target.__raw;
        else if (isCode) block.text = e.target.innerText.replace(/\n$/, "");
        if (getSlash() && getSlash().blockUid === uid) closeSlash();
        blocksCommit();
      },
      onpaste: (e: any) => {
        // Image on the clipboard → insert an image block after this one.
        const files = [...(e.clipboardData?.files || [])].filter((f: any) => f.type.startsWith("image/"));
        if (files.length) {
          e.preventDefault();
          for (const f of files) insertImageFromFile(f, uid);
          return;
        }
        // Plain-text paste keeps the block model clean.
        e.preventDefault();
        const rawText = (e.clipboardData || (window as any).clipboardData).getData("text/plain");
        const sel = window.getSelection();
        if (!sel || !sel.rangeCount) return;
        // A copied app link (baseless://page/<id> or baseless://database/<id>)
        // becomes a page reference: whole-block paste turns the block into a
        // page-link card; inline paste inserts a `[[id]]` reference chip.
        if (!isCode) {
          const linkedId = isSingleBaselessLink(rawText);
          if (linkedId) {
            const whole = String(block.text || "").trim() === "" || window.getSelection()?.toString() === String(block.text || "");
            const blocks = editorBlocks();
            const at = blocks.indexOf(block);
            if (whole && at >= 0) {
              const linked = newBlock("pagelink", pageRefLine(linkedId));
              linked.__uid = block.__uid;
              blocks.splice(at, 1, linked);
              clearTimeout(getBodySaveTimer());
              blocksCommit();
              rerenderMain();
              focusBlock(linked.__uid, "end");
              return;
            }
            // Inline: insert the `[[id]]` reference into the text at the caret.
            const range = sel.getRangeAt(0);
            range.deleteContents();
            range.insertNode(document.createTextNode(pageRefLine(linkedId)));
            range.collapse(false);
            const md = domToMarkdown(e.target);
            e.target.__raw = md;
            block.text = md;
            blocksCommit();
            return;
          }
        }
        const text = convertBaselessLinks(rawText);
        // Pasting a lone URL: ask how to embed it (card / URL / title).
        const pastedUrl = !isCode ? isSingleUrl(text) : null;
        if (pastedUrl) {
          const whole = String(block.text || "").trim() === "" || window.getSelection()?.toString() === String(block.text || "");
          if (whole) {
            const target = block;
            const previewPromise = fetchLinkMeta(pastedUrl);
            openLinkChooser(document.querySelector(`[data-block-uid="${uid}"]`), {
              url: pastedUrl,
              meta: { title: "", description: "", site: "", image: "" },
              previewPromise,
              onPick: async (style: any) => {
                const res = await previewPromise;
                if (style === "image") {
                  await insertImageFromUrlBlock(target, res.url || pastedUrl);
                  return;
                }
                applyLinkBlock(target, style, res.url || pastedUrl, res.meta);
              },
              onCancel: () => {
                // Fall back to a plain text paste into the block.
                block.text = pastedUrl;
                blocksCommit();
                rerenderMain();
              },
            });
            return;
          }
        }
        // Markdown pasted as text (multi-line or block syntax): split into blocks.
        // The text before the caret stays in the current block, the pasted blocks
        // are inserted after it, and any text after the caret becomes a paragraph.
        if (!isCode && looksLikeMarkdown(text)) {
          const range = sel.getRangeAt(0);
          // Text before and after the caret within the editable (markdown form).
          const beforeRange = document.createRange();
          beforeRange.selectNodeContents(e.target);
          beforeRange.setEnd(range.startContainer, range.startOffset);
          const afterRange = document.createRange();
          afterRange.selectNodeContents(e.target);
          afterRange.setStart(range.endContainer, range.endOffset);
          const before = domToMarkdown(beforeRange.cloneContents());
          const after = domToMarkdown(afterRange.cloneContents());
          const parsed = parseMarkdownBlocks(text);
          const all = blocks;
          const at = all.indexOf(block);
          if (at < 0 || parsed.length === 0) return;
          const insert = [];
          // Carry the depth of a list block if pasting into one? No: pasted blocks keep their own types.
          for (const p of parsed) {
            // Keep optional fields and container metadata (`::: columns` /
            // `::: box`) so pasted markdown stays grouped.
            const nb = parsedBlockToEditor(p);
            nb.__uid = blockEditorData().__uid.next++;
            insert.push(nb);
          }
          if (after) {
            const trailing = newBlock("paragraph", after);
            trailing.__uid = blockEditorData().__uid.next++;
            insert.push(trailing);
          }
          // Text before the caret stays as a paragraph before the pasted blocks;
          // with the caret at the start the current block is replaced outright.
          if (before) {
            const lead = newBlock("paragraph", before);
            lead.__uid = blockEditorData().__uid.next++;
            all.splice(at, 1, lead, ...insert);
          } else {
            all.splice(at, 1, ...insert);
          }
          blocksCommit();
          rerenderMain();
          focusBlock(insert[insert.length - 1].__uid, "end");
          return;
        }
        const range = sel.getRangeAt(0);
        range.deleteContents();
        range.insertNode(document.createTextNode(text));
        range.collapse(false);
        const md = isCode ? e.target.innerText.replace(/\n$/, "") : domToMarkdown(e.target);
        e.target.__raw = md;
        block.text = md;
        blocksCommit();
      },
    });
    if (isCode) editable.textContent = block.text || "";
    else if (isSpoiler && !revealed) {
      const lines = spoilerRedactionLines(block.text || "");
      editable.replaceChildren(el("div", { class: "spoiler-redacted", "aria-label": "Hidden spoiler" },
        ...lines.map((bars: any) => el("div", { class: "spoiler-redact-line" },
          ...bars.map((width: any) => el("span", { class: "spoiler-redact-bar", style: `width:${width}ch` })),
        )),
      ));
    } else setEditableInlineHtml(editable, block.text || "");

    if (isSpoiler) {
      const attrs: any = selectableAttrs();
      if (!revealed) {
        attrs.onmousedown = (e: any) => {
          if (e.button !== 0) return;
          if (e.target.closest?.(".spoiler-btn, .block-controls")) return;
          e.preventDefault();
          e.stopPropagation();
          selectBlockForKeyboard(uid);
        };
      }
      return el("div", attrs, controls(), marker(), editable, spoilerActions);
    }
    return el("div", rowAttrs(), controls(), marker(), editable);
  }

  function slashQueryAtEnd(text: any) {
    // A getSlash() trigger starts at the beginning of the block or after whitespace,
    // and runs to the end of the text (no spaces inside the query). Scan only
    // the final token instead of regex-matching the whole block.
    let i = text.length - 1;
    while (i >= 0 && !/\s/.test(text[i])) i--;
    const token = text.slice(i + 1);
    return token.startsWith("/") ? token.slice(1) : null;
  }

  function onBlockInput(block: any, text: any, editable: any, blocks: any) {
    // A typed/pasted `baseless://page|database/<id>` link converts into a page
    // reference (`[[id]]`; whole-block link becomes a page-link block).
    if (block.type !== "code" && block.type !== "raw" && block.type !== "divider" && block.type !== "step" && text.includes("baseless://")) {
      const converted = convertBaselessLinks(text);
      if (converted !== text) {
        if (/^\[\[[A-Za-z0-9_-]+\]\]$/.test(converted.trim())) {
          block.type = "pagelink";
          block.text = converted.trim();
        } else {
          block.text = converted;
        }
        const editableEl = document.querySelector(`[data-block-uid="${block.__uid}"]`);
        if (editableEl) editableEl.replaceWith(renderBlockRow(block, blocks.indexOf(block), blocks));
        focusBlock(block.__uid, "end");
        blocksCommit();
        return;
      }
    }
    block.text = text;
    // Slash menu: opens when the text ends with "/" or "/query", and continues
    // while it stays a command query. Closes if the getSlash() trigger is gone.
    const q = slashQueryAtEnd(text);
    if (q !== null) {
      if (!getSlash() || getSlash().blockUid !== block.__uid) openSlash(block.__uid, q);
      else { getSlash().query = q; getSlash().index = 0; renderSlashMenu(); }
    } else if (getSlash() && getSlash().blockUid === block.__uid) {
      closeSlash();
    }

    // Typed container markdown: when the edited block is part of a typed
    // `::: box …` / `::: columns` … `:::` range that is now well-formed, convert
    // the typed lines into real container blocks (re-parsed by the shared
    // markdown parser). Triggers on any edit inside the range, not only while
    // typing the closing `:::`, so filling in a pre-typed skeleton converts too.
    if (block.type !== "code" && block.type !== "raw") {
      const converted = typedContainerForEdit(block, blocks, {
        newUid: () => blockEditorData().__uid.next++,
        newGroupId: () => `box-${Date.now().toString(36)}-${blockEditorData().__uid.next++}`,
      });
      if (converted) {
        blocks.splice(converted.start, converted.end - converted.start + 1, ...converted.replacement);
        // Re-render the page (the range became a container); put the caret on
        // the last block inside it.
        blocksCommit();
        rerenderMain();
        focusBlock(converted.focusUid, "end");
        scheduleSlidesPreviewUpdate?.();
        scheduleQuizPreviewUpdate?.();
        return;
      }
    }

    // Markdown input rule: "# " / "- " / "1. " / "> " / "---" / "- [ ] " / "```"
    // instantly converts the block (only for text blocks, not code/raw).
    if (block.type !== "code" && block.type !== "raw" && block.type !== "divider" && block.type !== "step") {
      const rule = markdownInputRule(text);
      if (rule) {
        block.type = rule.type;
        block.text = rule.text;
        if (rule.type === "todo") block.checked = !!rule.checked;
        // Render the block with its new type and keep the caret at the end.
        const editableEl = document.querySelector(`[data-block-uid="${block.__uid}"]`);
        if (editableEl) editableEl.replaceWith(renderBlockRow(block, blocks.indexOf(block), blocks));
        focusBlock(block.__uid, "end");
        blocksCommit();
        return;
      }
    }
    blocksCommit();
  }

  let ctrlAllState: any = null; // { uid, time } — first Ctrl+A selects the block's text; second selects all blocks.

  function selectAllBlocks() {
    const uids = editorBlocks().map((b: any) => String(b.__uid));
    state.selectedBlocks = new Set(uids);
    for (const row of document.querySelectorAll(".block-editor .block-row")) {
      row.classList.toggle("block-selected", state.selectedBlocks.has(String((row as HTMLElement).dataset.blockUid)));
    }
  }

  function onBlockKeydown(e: any, block: any, index: any, blocks: any) {
    const editable = e.target;
    // Fast path for ordinary character typing: with a collapsed caret and no
    // block selection/getSlash() menu there is nothing for keydown to do, so return
    // before selection/range work on the hot path.
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && !getSlash() && state.selectedBlocks.size === 0) {
      const sel = window.getSelection();
      if (sel && sel.rangeCount && sel.isCollapsed) {
        ctrlAllState = null;
        return;
      }
    }
    // A non-text block (page-link, image, link) selected by keyboard: arrow keys
    // keep moving through blocks; text blocks get the caret again.
    const keyboardSelected = state.selectedBlocks.has(String(block.__uid)) && !(editable?.closest?.('[contenteditable="true"], .code-input'));
    if (keyboardSelected && (e.key === "ArrowUp" || e.key === "ArrowDown") && !e.shiftKey) {
      e.preventDefault();
      const r = moveBlock(blocks, index, e.key === "ArrowUp" ? "up" : "down");
      if (r) { applyBlockNav(blocks, r); return; }
      if (e.key === "ArrowDown" && arrowDownCreatesBlock(blocks, index)) {
        insertBlockBelow(block, blocks);
      }
      return;
    }
    if (keyboardSelected && e.key === "Escape") {
      e.preventDefault();
      clearBlockSelection({ restoreFocus: true });
      return;
    }
    if (keyboardSelected && block.type === "spoiler" && !state.revealedSpoilers.has(String(block.__uid))
      && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      setSpoilerRevealed(block, true, { focus: true });
      return;
    }
    if (keyboardSelected && (e.key === "Backspace" || e.key === "Delete")) {
      e.preventDefault();
      deleteSelectedBlocks();
      return;
    }
    if (getNonEditableBlocks().has(block.type)) {
      // A non-text block focused directly (e.g. after clicking it) is still
      // deletable from the keyboard.
      if (e.key === "Backspace" || e.key === "Delete") {
        const uid = String(block.__uid);
        const row = document.querySelector(`[data-block-uid="${uid}"]`);
        if (state.selectedBlocks.size === 0 || state.selectedBlocks.has(uid) || document.activeElement === row || row?.contains(document.activeElement)) {
          e.preventDefault();
          state.selectedBlocks = new Set([uid]);
          deleteSelectedBlocks();
        }
      }
      return;
    }
    // Ctrl/Cmd+A: first press selects the current block's text, a second press
    // (right after) selects all blocks.
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "a") {
      e.preventDefault();
      e.stopPropagation();
      const hasText = !!(editable && editable.textContent && editable.textContent.length > 0);
      const { step, state: next } = nextCtrlAStep(ctrlAllState, block.__uid, Date.now(), hasText);
      if (step === "selectText") {
        // First press: select all text in the active editable.
        setActiveBlock(block.__uid);
        selectEditableContents(editable);
        ctrlAllState = next;
        return;
      }
      // Second press (or empty block): select every block.
      ctrlAllState = null;
      window.getSelection()?.removeAllRanges?.();
      selectAllBlocks();
      return;
    }
    ctrlAllState = null;
    // Marquee-selected blocks: Delete/Backspace removes them all; Escape clears.
    if (state.selectedBlocks.size > 0 && (e.key === "Backspace" || e.key === "Delete")) {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) {
        e.preventDefault();
        deleteSelectedBlocks();
        return;
      }
    }
    // A selection spanning several blocks: Backspace/Delete removes it, a typed
    // character replaces it. (Native editing only understands one editable.)
    if (isMultiBlockSelection() && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (e.key === "Backspace" || e.key === "Delete") {
        e.preventDefault();
        deleteMultiBlockSelection("");
        return;
      }
      if (e.key.length === 1) {
        e.preventDefault();
        deleteMultiBlockSelection(e.key);
        return;
      }
      if (e.key === "Escape") {
        window.getSelection()?.removeAllRanges();
        return;
      }
    }
    const caretAtStart = () => caretOffsetInEditable(editable) === 0;
    const caretAtEnd = () => {
      const off = caretOffsetInEditable(editable);
      return off != null && off === editableTextLength(editable);
    };

    // Slash menu navigation.
    if (getSlash() && getSlash().blockUid === block.__uid) {
      const items = filteredCommands();
      if (e.key === "ArrowDown") { e.preventDefault(); getSlash().index = (getSlash().index + 1) % Math.max(items.length, 1); renderSlashMenu(); return; }
      if (e.key === "ArrowUp") { e.preventDefault(); getSlash().index = (getSlash().index - 1 + Math.max(items.length, 1)) % Math.max(items.length, 1); renderSlashMenu(); return; }
      if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); if (items[getSlash().index]) applyCommand(items[getSlash().index].type); return; }
      if (e.key === "Escape") { e.preventDefault(); closeSlash(); return; }
    }

    // Tab / Shift+Tab indent and outdent list items; never let Tab move focus
    // out of the writing surface from a paragraph/heading block.
    if (e.key === "Tab") {
      e.preventDefault();
      if (!getListTypes().has(block.type)) return;
      const caretOff = caretOffsetInEditable(editable);
      const changed = e.shiftKey ? outdentBlock(block) : indentBlock(block, blocks);
      if (changed) {
        blocksCommit();
        rerenderMain();
        if (caretOff != null) focusBlock(block.__uid, "start", caretOff);
        else focusBlock(block.__uid, "end");
      }
      return;
    }

    // Left/Right arrows at the very start/end of a block move the caret into the
    // previous/next block (skipping divider blocks which have no text).
    if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && !e.shiftKey) {
      const sel = window.getSelection();
      if (sel && sel.rangeCount && sel.isCollapsed) {
        const r = sel.getRangeAt(0);
        const pre = document.createRange();
        pre.selectNodeContents(editable);
        pre.setEnd(r.startContainer, r.startOffset);
        const post = document.createRange();
        post.selectNodeContents(editable);
        post.setStart(r.endContainer, r.endOffset);
        const atStart = pre.toString() === "";
        const atEnd = post.toString() === "";
        if (e.key === "ArrowLeft" && atStart) {
          const r = moveBlockSideways(blocks, index, "left");
          if (r) { e.preventDefault(); applyBlockNav(blocks, r); return; }
        }
        if (e.key === "ArrowRight" && atEnd) {
          const r = moveBlockSideways(blocks, index, "right");
          if (r) { e.preventDefault(); applyBlockNav(blocks, r); return; }
        }
      }
    }

    // Shift+ArrowUp/Down: extend a text selection across blocks.
    if ((e.key === "ArrowUp" || e.key === "ArrowDown") && e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (extendSelectionAcrossBlocks(e, blocks, index, editable)) {
        e.preventDefault();
        return;
      }
    }

    // Arrow keys: when the caret sits on the first/last visual line of the block,
    // move to the previous/next block.
    if ((e.key === "ArrowUp" || e.key === "ArrowDown") && !e.shiftKey) {
      const sel = window.getSelection();
      if (sel && sel.rangeCount && sel.isCollapsed) {
        const range = sel.getRangeAt(0);
        const caret = caretClientRect(editable, range);
        const box = editable.getBoundingClientRect();
        const lineHeight = parseFloat(getComputedStyle(editable).lineHeight) || 24;
        const caretTop = caret && (caret.top || caret.bottom) ? caret.top : box.top;
        const caretBottom = caret && (caret.top || caret.bottom) ? caret.bottom : caretTop + lineHeight;
        const onFirstLine = caretTop - box.top < lineHeight / 2;
        const onLastLine = box.bottom - caretBottom < lineHeight / 2;
        if (e.key === "ArrowUp" && onFirstLine) {
          const r = moveBlock(blocks, index, "up");
          if (r) { e.preventDefault(); applyBlockNav(blocks, r); return; }
        }
        if (e.key === "ArrowDown" && onLastLine) {
          const r = moveBlock(blocks, index, "down");
          if (r) { e.preventDefault(); applyBlockNav(blocks, r); return; }
          if (arrowDownCreatesBlock(blocks, index)) {
            e.preventDefault();
            insertBlockBelow(block, blocks);
            return;
          }
        }
      }
    }

    if (e.key === "Enter" && !e.shiftKey) {
      if (block.type === "code" || block.type === "raw") return; // allow newlines inside code/raw blocks
      e.preventDefault();
      const text = block.text || "";
      // Enter on an empty list item: an indented item outdents first; a root item
      // turns back into a paragraph.
      if (getListTypes().has(block.type) && text.trim() === "") {
        if ((block.depth || 0) > 0) {
          outdentBlock(block);
        } else {
          block.type = "paragraph";
        }
        blocksCommit();
        if ((block.columns || 0) >= 2 || !replaceBlockRowInPlace(block, blocks)) rerenderMain();
        focusBlock(block.__uid, "end");
        return;
      }
      // Split at caret: keep left side in this block, put the right side in a new
      // block, keeping inline markdown formatting on both sides.
      const sel = window.getSelection();
      let left = text, right = "";
      if (sel && sel.rangeCount) {
        const range = sel.getRangeAt(0);
        if (editable.contains(range.startContainer) && editable.contains(range.endContainer)) {
          const before = document.createRange();
          before.selectNodeContents(editable);
          before.setEnd(range.startContainer, range.startOffset);
          left = rangeFragmentMarkdown(before);
          const after = document.createRange();
          after.selectNodeContents(editable);
          after.setStart(range.endContainer, range.endOffset);
          right = rangeFragmentMarkdown(after);
        }
      }
      const prevText = block.text || "";
      block.text = left;
      const nextType = ["h1", "h2", "h3", "h4", "quote"].includes(block.type) ? "paragraph" : block.type;
      const next = newBlock(nextType === "todo" ? "todo" : nextType, right, false, getListTypes().has(nextType) ? (block.depth || 0) : 0);
      const data = blockEditorData();
      next.__uid = data.__uid.next++;
      // A split inside a column cell or box keeps the new block in the same
      // column/box (otherwise the row run would be broken by a plain block).
      inheritContainerFields(next, block);
      if (next.type === "spoiler") state.revealedSpoilers.add(String(next.__uid));
      blocks.splice(index + 1, 0, next);
      blocksCommit();
      // Patch only the affected rows when possible so the page DOM (and async
      // blocks like charts/images) is not rebuilt and cannot blink/stutter.
      if ((block.columns || 0) < 2) {
        if (left !== prevText) replaceBlockRowInPlace(block, blocks);
        if (insertBlockRowInPlace(block, next, blocks)) {
          focusBlock(next.__uid, "start");
          return;
        }
      }
      rerenderMain();
      focusBlock(next.__uid, "start");
      return;
    }

    // Backspace/Delete: empty blocks (including list items and the first
    // block) delete directly; non-text blocks delete as a whole; at text edges
    // merge with the adjacent text block. Blocks in different column cells or
    // boxes never merge across the container boundary.
    if (e.key === "Backspace" || e.key === "Delete") {
      const atStart = e.key === "Backspace" ? caretAtStart() : false;
      const atEnd = e.key === "Delete" ? caretAtEnd() : false;
      const sameCell = (a: any) => {
        if (!a) return false;
        if ((a.box_group || null) !== (block.box_group || null)) return false;
        const aCols = a.columns || 0;
        const bCols = block.columns || 0;
        if (aCols !== bCols) return false;
        if (aCols < 2) return true;
        return (a.column || 0) === (block.column || 0) && (a.column_group || null) === (block.column_group || null);
      };
      let intent = e.key === "Backspace"
        ? backspaceIntent(block, index, blocks, atStart)
        : deleteIntent(block, index, blocks, atEnd);
      if ((intent === "merge-prev" && !sameCell(blocks[index - 1])) || (intent === "merge-next" && !sameCell(blocks[index + 1]))) {
        intent = "none";
      }
      if (intent === "delete") {
        e.preventDefault();
        removeBlockWithKeyboard(block, blocks);
        return;
      }
      if (intent === "outdent") {
        e.preventDefault();
        outdentBlock(block);
        blocksCommit();
        rerenderMain();
        focusBlock(block.__uid, "start");
        return;
      }
      if (intent === "merge-prev") {
        e.preventDefault();
        const prev = blocks[index - 1];
        const prevEditable = document.querySelector(`[data-block-uid="${prev.__uid}"] [contenteditable="true"]`);
        const prevLen = prevEditable ? editableTextLength(prevEditable) : (prev.text || "").length;
        prev.text = (prev.text || "") + (block.text || "");
        blocks.splice(index, 1);
        blocksCommit();
        rerenderMain();
        focusBlock(prev.__uid, "start", prevLen);
        return;
      }
      if (intent === "merge-next") {
        e.preventDefault();
        const next = blocks[index + 1];
        const junction = editableTextLength(editable);
        block.text = (block.text || "") + (next.text || "");
        blocks.splice(index + 1, 1);
        blocksCommit();
        rerenderMain();
        focusBlock(block.__uid, "start", junction);
        return;
      }
    }
  }
  return {
    renderInlineDatabaseBlock, renderBlockCaption, renderCaptionStack, renderBlockRow,
    slashQueryAtEnd, onBlockInput, selectAllBlocks, onBlockKeydown,
  };
}
