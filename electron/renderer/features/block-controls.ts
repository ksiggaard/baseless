// Block controls and in-place block editing: hover/edit menus, turn/indent,
// spoiler reveal, row insertion, code block rendering, column layouts.
import { moveBlock, moveBlockSideways, navKind, arrowDownCreatesBlock } from "../block-nav.js";
import { isMermaidLang } from "../mermaid-block.js";
import { isSlidesPageData, splitSlides, newSlideAppendPlan } from "../slides-model.js";
import { isQuizPageData } from "../quiz-model.js";
import { createTable, parseTable, serializeTable, insertRow, insertCol, toggleHeaderRow, toggleHeaderCol } from "../table-block.js";
import { parseInlineConfig } from "../inline-database.js";
import { parseLinkLine, youtubeId } from "../link-block.js";
import { parseImageLine, formatImageLine } from "../image-block.js";
import { isChartLang } from "../chart-model.js";
import { copyClipboardText } from "../clipboard.js";
import { placeMenu, fitMenuInViewport } from "../menu-place.js";
import { BOX_VARIANTS, BOX_VARIANT_LABELS } from "../box-model.js";
import type { ElBuilder } from "./types.js";

const BOX_MENU_VARIANTS = BOX_VARIANTS.map((v) => [v, BOX_VARIANT_LABELS[v] || v] as const);

export interface BlockControlsContext {
  el: ElBuilder;
  state: any;
  api: any;
  applyBlockNav: any;
  applyLinkBlock: any;
  blockEditorData: any;
  blockIsFullWidth: any;
  blocksCommit: any;
  closeMermaidBgMenu: any;
  columnsOp: any;
  boxOp: any;
  copyBlocks: any;
  currentReadonly: any;
  deleteBlocksByUids: any;
  deleteSelectedBlocks: any;
  editableTextLength: any;
  editorBlocks: any;
  exportMermaidSvg: any;
  focusBlock: any;
  getAppClipboard: any;
  getBlockCommands: any;
  getListTypes: any;
  highlightCode: any;
  markMainStale: any;
  mermaidDiagramTitle: any;
  moveOrCopyWithBlocksToPage: any;
  newBlock: any;
  openChartConfigDialog: any;
  openImageAnnotator: any;
  openMermaidBgMenu: any;
  openMermaidFullscreen: any;
  pasteCopiedBlocks: any;
  renderBlockRow: any;
  rerenderMain: any;
  scheduleChartRender: any;
  scheduleCodeAutoSize: any;
  scheduleCodeHighlight: any;
  scheduleMermaidRender: any;
  scheduleSlidesPreviewUpdate: any;
  scheduleQuizPreviewUpdate: any;
  selectBlockForKeyboard: any;
  setTablerIcon: any;
  showToast: any;
  slidesCollapsedSet: any;
  tableCommit: any;
  tableRerender: any;
  toggleBlockFullWidth: any;
  updateCodeHighlight: any;
  updateSlidesPreview: any;
  workspaceReadonly: any;
  CODE_LANGUAGES: any;
}

export function createBlockControlsFeature(ctx: BlockControlsContext) {
  const { el, state, api, applyBlockNav, applyLinkBlock, blockEditorData, blockIsFullWidth, blocksCommit, closeMermaidBgMenu, columnsOp, boxOp, copyBlocks, currentReadonly, deleteBlocksByUids, deleteSelectedBlocks, editableTextLength, editorBlocks, exportMermaidSvg, focusBlock, getAppClipboard, getBlockCommands, getListTypes, highlightCode, markMainStale, mermaidDiagramTitle, moveOrCopyWithBlocksToPage, newBlock, openChartConfigDialog, openImageAnnotator, openMermaidBgMenu, openMermaidFullscreen, pasteCopiedBlocks, renderBlockRow, rerenderMain, scheduleChartRender, scheduleCodeAutoSize, scheduleCodeHighlight, scheduleMermaidRender, scheduleSlidesPreviewUpdate, scheduleQuizPreviewUpdate, selectBlockForKeyboard, setTablerIcon, showToast, slidesCollapsedSet, tableCommit, tableRerender, toggleBlockFullWidth, updateCodeHighlight, updateSlidesPreview, workspaceReadonly, CODE_LANGUAGES } = ctx;
  let blockMenu: any = null; // { uid, x, y, submenu: null|"turn" }

  function closeBlockMenu() {
    if (!blockMenu) return;
    blockMenu = null;
    document.querySelector(".block-menu")?.remove();
  }

  /** The blocks a block-menu action applies to: the whole marquee selection if
   *  the right-clicked block is part of it, otherwise just that block. */
  function blockMenuGroup(block: any, blocks: any) {
    if (state.selectedBlocks.has(String(block.__uid)) && state.selectedBlocks.size > 1) {
      return blocks.filter((b: any) => state.selectedBlocks.has(String(b.__uid)));
    }
    return [block];
  }

  function renderBlockMenu() {
    document.querySelector(".block-menu")?.remove();
    if (!blockMenu) return;
    const blocks = editorBlocks();
    const block = blocks.find((b: any) => b.__uid === blockMenu.uid);
    if (!block) { closeBlockMenu(); return; }
    const group = blockMenuGroup(block, blocks);
    const multi = group.length > 1;
    // The menu remembers the pointer that opened it; its own top-left is
    // chosen so it never leaves the viewport (flipping up near the bottom).
    const anchorX = blockMenu.x;
    const anchorY = blockMenu.y;
    const menu = el("div", { class: "block-menu", style: `left:${anchorX}px; top:${anchorY}px` });
    if (multi) {
      menu.append(el("div", { class: "block-menu-head" }, `${group.length} blocks selected`));
    }

    // `icon` defaults to "check" for ✓-prefixed toggles so every item has a
    // leading glyph, matching the sidebar context menu.
    const item = (label: any, onClick: any, extra: any = "", icon: any = "") => {
      const checked = String(label).startsWith("✓ ");
      const text = checked ? String(label).slice(2) : label;
      const iconName = icon || (checked ? "check" : "circle");
      return el("button", {
        class: `block-menu-item${extra ? " " + extra : ""}${checked ? " current" : ""}`,
        onmousedown: (e: any) => { e.preventDefault(); onClick(); },
      },
        el("span", { class: "block-menu-icon mi", "aria-hidden": "true" }, iconName),
        el("span", { class: "block-menu-label" }, text));
    };

    if (!multi && block.type === "code") {
      menu.append(
        item(`${block.line_numbers ? "✓ " : ""}Line numbers`, () => {
          block.line_numbers = !block.line_numbers;
          closeBlockMenu();
          blocksCommit();
          rerenderMain();
        }, "", "numbers"),
      );
      if (isMermaidLang(block.lang)) {
        menu.append(item(`${block.preview_only ? "✓ " : ""}Hide code`, () => {
          if (block.preview_only) delete block.preview_only;
          else block.preview_only = true;
          closeBlockMenu();
          blocksCommit();
          rerenderMain();
        }, "", "eye-off"));
      }
    }
    if (!multi && block.type === "link") {
      const info = parseLinkLine(block.text || "");
      if (info) {
        const infoStyle: any = info.style;
        const setStyle = (style: any) => { applyLinkBlock(block, style, info.url, info.meta); closeBlockMenu(); };
        menu.append(
          ...(youtubeId(info.url) ? [item(`${infoStyle === "embed" ? "✓ " : ""}Link style: Player`, () => setStyle("embed"), "", "player-play")] : []),
          item(`${infoStyle === "card" ? "✓ " : ""}Link style: Card`, () => setStyle("card"), "", "layout-cards"),
          item(`${infoStyle === "url" ? "✓ " : ""}Link style: URL`, () => setStyle("url"), "", "link"),
          item(`${infoStyle === "title" ? "✓ " : ""}Link style: Title`, () => setStyle("title"), "", "heading"),
          el("div", { class: "menu-sep" }),
          item("Open link", () => { closeBlockMenu(); api.openExternal(info.url); }, "", "external-link"),
          item("Copy link", () => {
            closeBlockMenu();
            void copyClipboardText(info.url).then((copied: any) => showToast(copied ? "Link copied" : "Could not copy link"));
          }, "", "link"),
        );
      }
    }
    if (!multi && block.type === "image") {
      const info = parseImageLine(block.text || "");
      if (block.__prevAnnotatePath) {
        menu.append(item("Undo annotate", () => {
          if (!info) return;
          block.text = formatImageLine({ alt: info.alt, path: block.__prevAnnotatePath, width: info.width, crop: info.crop });
          delete block.__prevAnnotatePath;
          closeBlockMenu();
          blocksCommit();
          rerenderMain();
        }, "", "arrow-back-up"));
      }
      menu.append(
        item("Edit (crop / draw)…", () => { closeBlockMenu(); openImageAnnotator(block, block.__uid); }, "", "crop"),
        item("Reset crop", () => {
          if (!info) return;
          block.text = formatImageLine({ alt: info.alt, path: info.path, width: info.width, crop: null });
          closeBlockMenu();
          blocksCommit();
          rerenderMain();
        }, info && info.crop ? "" : "disabled", "rotate-clockwise"),
      );
    }
    if (!multi && getListTypes().has(block.type)) {
      menu.append(
        item("Indent", () => {
          if (indentBlock(block, blocks)) {
            closeBlockMenu();
            blocksCommit();
            rerenderMain();
            focusBlock(block.__uid, "end");
          }
        }, (block.depth || 0) >= 8 ? "disabled" : "", "indent-increase"),
        item("Outdent", () => {
          if (outdentBlock(block)) {
            closeBlockMenu();
            blocksCommit();
            rerenderMain();
            focusBlock(block.__uid, "end");
          }
        }, (block.depth || 0) === 0 ? "disabled" : "", "indent-decrease"),
      );
    }

    if (!multi && block.type === "drawing") {
      menu.append(
        item(`${blockIsFullWidth(block) ? "✓ " : ""}Full width`, () => {
          closeBlockMenu();
          toggleBlockFullWidth(block, blocks);
          blocksCommit();
          rerenderMain();
        }, "", "columns"),
        el("div", { class: "menu-sep" }),
      );
    }
    if (!multi && block.type === "inlinedb") {
      const cfg = parseInlineConfig(block.text);
      if (cfg) {
        menu.append(
          item(`${cfg.full_width ? "✓ " : ""}Full width`, () => {
            closeBlockMenu();
            toggleBlockFullWidth(block, blocks);
            blocksCommit();
            rerenderMain();
          }, "", "columns"),
          el("div", { class: "menu-sep" }),
        );
      }
    }
    if (!multi && block.type === "table") {
      const m = parseTable(block.text);
      const addRowAtEnd = () => { tableCommit(block, insertRow(m, m.rows.length)); tableRerender(block); };
      const addColAtEnd = () => { tableCommit(block, insertCol(m, m.columns.length)); tableRerender(block); };
      menu.append(
        item(`${m.full_width ? "✓ " : ""}Full width`, () => {
          closeBlockMenu();
          toggleBlockFullWidth(block, blocks);
          blocksCommit();
          rerenderMain();
        }, "", "columns"),
        el("div", { class: "menu-sep" }),
        item(`${m.headerRow ? "✓ " : ""}Header row`, () => { closeBlockMenu(); tableCommit(block, toggleHeaderRow(m)); tableRerender(block); }, "", "layout-rows"),
        item(`${m.headerCol ? "✓ " : ""}Header column`, () => { closeBlockMenu(); tableCommit(block, toggleHeaderCol(m)); tableRerender(block); }, "", "layout-columns"),
        el("div", { class: "menu-sep" }),
        item("Add row", () => { closeBlockMenu(); addRowAtEnd(); }, "", "plus"),
        item("Add column", () => { closeBlockMenu(); addColAtEnd(); }, "", "plus"),
        el("div", { class: "menu-sep" }),
      );
    }

    if (!multi && block.type === "spoiler") {
      const spoilerShown = state.revealedSpoilers.has(String(block.__uid));
      menu.append(
        item(spoilerShown ? "Hide spoiler" : "Show spoiler", () => {
          closeBlockMenu();
          setSpoilerRevealed(block, !spoilerShown, { focus: !spoilerShown, select: spoilerShown });
        }, "", spoilerShown ? "eye-off" : "eye"),
        el("div", { class: "menu-sep" }),
      );
    }

    // Copy / Cut / Paste: the whole group when several blocks are selected,
    // otherwise just this block.
    menu.append(
      item("Copy", () => { copyBlocks(group); closeBlockMenu(); }, "", "copy"),
      item("Cut", () => {
        copyBlocks(group);
        if (multi) {
          deleteSelectedBlocks();
        } else {
          deleteBlocksByUids([String(block.__uid)]);
        }
        closeBlockMenu();
        showToast(`Cut ${group.length} block(s)`);
      }, "", "cut"),
      getAppClipboard() ? item("Paste", () => { pasteCopiedBlocks(); closeBlockMenu(); }, "", "clipboard") : "",
    );

    const moveBlocked = currentReadonly();
    const copyBlocked = workspaceReadonly();
    menu.append(
      item("Move to page…", () => {
        if (moveBlocked) return;
        closeBlockMenu();
        void moveOrCopyWithBlocksToPage("move", group);
      }, moveBlocked ? "disabled" : "", "arrow-right"),
      item("Copy to page…", () => {
        if (copyBlocked) return;
        closeBlockMenu();
        void moveOrCopyWithBlocksToPage("copy", group);
      }, copyBlocked ? "disabled" : "", "copy-plus"),
    );

    menu.append(
      item("Duplicate", () => {
        const lastIdx = blocks.indexOf(group[group.length - 1]);
        const copies = group.map((b: any) => {
          const copy = { ...b };
          copy.__uid = blockEditorData().__uid.next++;
          return copy;
        });
        blocks.splice(lastIdx + 1, 0, ...copies);
        closeBlockMenu();
        blocksCommit();
        rerenderMain();
      }, "", "copy"),
      item("Delete", () => {
        if (multi) {
          deleteSelectedBlocks();
          closeBlockMenu();
          return;
        }
        // Always keep at least one block so there is something to type into.
        const idx = blocks.indexOf(block);
        if (blocks.length === 1) {
          block.type = "paragraph";
          block.text = "";
          block.checked = false;
        } else {
          blocks.splice(idx, 1);
        }
        closeBlockMenu();
        blocksCommit();
        rerenderMain();
      }, "", "trash"),
      item("Turn into ▸", () => {
        blockMenu.submenu = blockMenu.submenu === "turn" ? null : "turn";
        renderBlockMenu();
      }, "", "arrows-exchange"),
      !multi ? item("Columns ▸", () => {
        blockMenu.submenu = blockMenu.submenu === "columns" ? null : "columns";
        renderBlockMenu();
      }, "", "columns") : "",
      item("Box ▸", () => {
        blockMenu.submenu = blockMenu.submenu === "box" ? null : "box";
        renderBlockMenu();
      }, "", "box"),
    );

    if (blockMenu.submenu === "box") {
      const boxed = !!block.box_group;
      const boxVariant = boxed ? (block.box_variant || "note") : "note";
      const boxTitle = boxed ? String(block.box_title || "") : "";
      const sub = el("div", { class: "block-menu block-submenu" });
      const boxItem = (label: any, op: any, disabled: any, icon: any, checked: any = false) =>
        el("button", {
          class: `block-menu-item${disabled ? " disabled" : ""}${checked ? " current" : ""}`,
          onmousedown: (e: any) => {
            e.preventDefault();
            if (disabled) return;
            const focusUid = boxOp(block, blocks, op);
            if (focusUid == null) return;
            closeBlockMenu();
            blocksCommit();
            rerenderMain();
            focusBlock(block.__uid, "end");
          },
        },
          el("span", { class: "block-menu-icon mi", "aria-hidden": "true" }, icon),
          el("span", { class: "block-menu-label" }, label));
      const titleInput = el("input", {
        class: "block-menu-input", type: "text", value: boxTitle, placeholder: "Box title",
        "aria-label": "Box title",
        disabled: boxed ? null : "disabled",
        onmousedown: (e: any) => e.stopPropagation(),
        onkeydown: (e: any) => {
          e.stopPropagation();
          if (e.key === "Enter") { e.preventDefault(); titleInput.blur(); }
        },
        onblur: (e: any) => {
          const focusUid = boxOp(block, blocks, `title:${e.target.value}`);
          if (focusUid == null) return;
          closeBlockMenu();
          blocksCommit();
          rerenderMain();
          updateSlidesPreview?.();
          focusBlock(block.__uid, "end");
        },
      });
      sub.append(
        boxItem(boxed ? "Remove box" : "Wrap in box", boxed ? "unwrap" : "wrap", false, boxed ? "box-off" : "box"),
        el("div", { class: "menu-sep" }),
        ...BOX_MENU_VARIANTS.map(([variant, label]) =>
          boxItem(label, `variant:${variant}`, !boxed, boxed && boxVariant === variant ? "check" : "circle", boxed && boxVariant === variant)),
        el("div", { class: "menu-sep" }),
        el("div", { class: "block-menu-field" },
          el("span", { class: "block-menu-label" }, "Title"),
          titleInput),
      );
      menu.append(sub);
    }

    if (blockMenu.submenu === "columns" && !multi) {
      const inRow = (block.columns || 0) >= 2;
      const row = inRow ? columnRowOf(block, blocks) : null;
      const col = block.column || 0;
      const sub = el("div", { class: "block-menu block-submenu" });
      const colItem = (label: any, op: any, disabled: any, icon: any) =>
        el("button", {
          class: `block-menu-item${disabled ? " disabled" : ""}`,
          onmousedown: (e: any) => {
            e.preventDefault();
            if (disabled) return;
            const focusUid = columnsOp(block, blocks, op);
            if (focusUid == null) return;
            closeBlockMenu();
            blocksCommit();
            rerenderMain();
            if (op !== "add-left" && op !== "add-right" && op !== "move-left" && op !== "move-right") focusBlock(block.__uid, "end");
          },
        },
          el("span", { class: "block-menu-icon mi", "aria-hidden": "true" }, icon),
          el("span", { class: "block-menu-label" }, label));
      sub.append(
        colItem("Move left", "move-left", inRow && col === 0, "arrow-left"),
        colItem("Move right", "move-right", inRow && row != null && col >= row.n - 1, "arrow-right"),
        el("div", { class: "menu-sep" }),
        colItem("Add column left", "add-left", inRow && row != null && row.n >= 4, "column-insert-left"),
        colItem("Add column right", "add-right", inRow && row != null && row.n >= 4, "column-insert-right"),
        el("div", { class: "menu-sep" }),
        colItem("Remove from columns", "remove", !inRow, "minus"),
      );
      menu.append(sub);
    }

    if (blockMenu.submenu === "turn") {
      const sub = el("div", { class: "block-menu block-submenu" });
      const turnTypes = ["paragraph", "h1", "h2", "h3", "h4", "bullet", "numbered", "todo", "quote", "spoiler", "code", "math", "graph", "divider", "step", "table"];
      const turnIcons: any = {
        paragraph: "pilcrow", h1: "heading", h2: "heading", h3: "heading", h4: "heading",
        bullet: "list", numbered: "list-numbers", todo: "checkbox", quote: "quote", spoiler: "eye-off",
        code: "code", math: "math", graph: "chart-line", divider: "minus", step: "player-track-next", table: "table",
      };
      for (const t of turnTypes) {
        const c = getBlockCommands().find((x: any) => x.type === t);
        if (!c) continue;
        const current = !multi && block.type === t;
        sub.append(
          el("button", {
            class: `block-menu-item${current ? " current" : ""}`,
            onmousedown: (e: any) => {
              e.preventDefault();
              turnBlockInto(group, t);
            },
          },
            el("span", { class: "block-menu-icon mi", "aria-hidden": "true" }, turnIcons[t] || "circle"),
            el("span", { class: "block-menu-label" }, c.label)),
        );
      }
      menu.append(sub);
    }

    document.body.append(menu);
    const placed = placeMenu(anchorX, anchorY, menu.offsetWidth, menu.offsetHeight, {
      vw: window.innerWidth, vh: window.innerHeight, anchorBottom: anchorY,
    });
    menu.style.left = `${placed.left}px`;
    menu.style.top = `${placed.top}px`;
    // Submenus open to the right of the menu, flipped left or fitted by the
    // shared helper so they can't run off the right or bottom edge either.
    const subs: any[] = Array.from(menu.querySelectorAll(":scope > .block-submenu"));
    for (const sub of subs) {
      sub.style.left = `${placed.left + menu.offsetWidth + 4}px`;
      sub.style.top = `${placed.top}px`;
      fitMenuInViewport(sub, { anchorTop: anchorY, anchorRight: placed.left, rightAligned: true });
    }
  }

  /** Convert one block (or every block in a group) to another block type. */
  function turnBlockInto(blocksOrOne: any, type: any) {
    const blocks = Array.isArray(blocksOrOne) ? blocksOrOne : [blocksOrOne];
    for (const block of blocks) {
      const wasTable = block.type === "table";
      block.type = type;
      if (type === "spoiler") state.revealedSpoilers.add(String(block.__uid));
      if (type === "divider" || type === "step") block.text = "";
      if (type === "table") block.text = serializeTable(createTable(3, 3));
      if (type === "todo") block.checked = !!block.checked;
      if (type !== "paragraph" && type !== "divider" && type !== "step" && block.depth) block.depth = block.depth;
      if (wasTable && type !== "table") block.text = "";
    }
    closeBlockMenu();
    blocksCommit();
    rerenderMain();
    if (type !== "divider" && type !== "step" && type !== "table") focusBlock(blocks[0].__uid, "end");
  }

  /** Indent a list block (Tab). Clamped: can only go one level deeper than the previous block. */
  function indentBlock(block: any, blocks: any) {
    if (!getListTypes().has(block.type)) return false;
    const idx = blocks.indexOf(block);
    const depth = block.depth || 0;
    const prev = idx > 0 ? blocks[idx - 1] : null;
    const maxDepth = prev && getListTypes().has(prev.type) ? (prev.depth || 0) + 1 : 1;
    const next = Math.min(depth + 1, maxDepth, 8);
    if (next === depth) return false;
    block.depth = next;
    return true;
  }

  /** Outdent a list block (Shift+Tab), down to depth 0. */
  function outdentBlock(block: any) {
    if (!getListTypes().has(block.type)) return false;
    const depth = block.depth || 0;
    if (depth === 0) return false;
    block.depth = depth - 1;
    if (block.depth === 0) delete block.depth;
    return true;
  }

  function setActiveBlock(uid: any) {
    state.slidesHeaderIndex = null;
    state.quizHeaderIndex = null;
    if (state.activeBlockUid === uid) return;
    state.activeBlockUid = uid;
    for (const row of document.querySelectorAll(".block-row")) {
      row.classList.toggle("block-active", (row as HTMLElement).dataset.blockUid === String(uid));
    }
    if (isSlidesPageData(state.selection && state.selection.data)) scheduleSlidesPreviewUpdate();
    else if (isQuizPageData(state.selection && state.selection.data)) scheduleQuizPreviewUpdate();
  }

  /** Recompute numbered-list markers in place after inserting/splitting items. */
  function refreshNumberedMarkers(blocks: any) {
    const list = Array.isArray(blocks) ? blocks : editorBlocks();
    for (const row of document.querySelectorAll(".block-editor .block-row.block-numbered")) {
      const block = list.find((b: any) => String(b && b.__uid) === String((row as HTMLElement).dataset.blockUid));
      if (!block) continue;
      const index = list.indexOf(block);
      const depth = block.depth || 0;
      let n = 1;
      for (let i = index - 1; i >= 0 && list[i].type === "numbered"; i--) {
        const d = list[i].depth || 0;
        if (d < depth) break;
        if (d === depth) n++;
      }
      const marker = row.querySelector(".block-marker");
      if (marker) marker.textContent = `${n}.`;
    }
  }

  /** Replace one block row in place (no page rebuild, so scroll/async blocks stay put). */
  function replaceBlockRowInPlace(block: any, blocks: any) {
    const row = document.querySelector(`.block-row[data-block-uid="${block.__uid}"]`);
    if (!row) return false;
    const fresh = renderBlockRow(block, blocks.indexOf(block), blocks);
    markMainStale(row);
    row.replaceWith(fresh);
    refreshNumberedMarkers(blocks);
    return true;
  }

  /** Insert a new block row directly after its sibling without rerendering the page. */
  function insertBlockRowInPlace(block: any, next: any, blocks: any) {
    const row = document.querySelector(`.block-row[data-block-uid="${block.__uid}"]`);
    if (!row || (block.columns || 0) >= 2) return false;
    const nextRow = renderBlockRow(next, blocks.indexOf(next), blocks);
    row.after(nextRow);
    refreshNumberedMarkers(blocks);
    return true;
  }

  /** Show/hide a spoiler row in place (session-only reveal state) and move
   *  focus into its text when shown, or select the block when hidden. */
  function setSpoilerRevealed(block: any, revealed: any, opts: any = {}) {
    const uid = String(block.__uid);
    if (revealed) state.revealedSpoilers.add(uid);
    else state.revealedSpoilers.delete(uid);
    if (!replaceBlockRowInPlace(block, editorBlocks())) rerenderMain();
    if (revealed) {
      if (opts.focus !== false) focusBlock(block.__uid, opts.caret || "end");
    } else if (opts.select) {
      selectBlockForKeyboard(block.__uid);
    }
  }

  /** Append a block row at the end of the editor, before the "+ New block" /
   *  "+ New slide" affordance row. */
  function appendBlockRowToEditor(block: any, blocks: any) {
    const add = document.querySelector(".block-editor > .block-add-row, .block-editor > .block-add");
    if (!add) return false;
    if (add.closest(".slides-accordion")) {
      const sections = document.querySelectorAll(".slides-accordion .slide-section");
      const last = sections[sections.length - 1];
      if (!last) return false;
      const idx = Math.trunc(Number((last as HTMLElement).dataset.slideIndex)) || 0;
      if (slidesCollapsedSet().delete(idx)) {
        last.classList.remove("collapsed");
        const btn = last.querySelector(".slide-collapse-btn");
        if (btn) {
          btn.setAttribute("aria-expanded", "true");
          (btn as any).title = "Collapse slide";
          btn.setAttribute("aria-label", "Collapse slide");
        }
      }
      const body = last.querySelector(".slide-section-body");
      if (!body) return false;
      body.querySelector(".slide-section-empty")?.remove();
      body.append(renderBlockRow(block, blocks.indexOf(block), blocks));
      refreshNumberedMarkers(blocks);
      return true;
    }
    const row = renderBlockRow(block, blocks.indexOf(block), blocks);
    add.before(row);
    refreshNumberedMarkers(blocks);
    return true;
  }

  /** Add a new slide to a Slides page: separator (when needed) + empty paragraph. */
  function appendNewSlideToEditor() {
    if (currentReadonly()) return;
    const data = blockEditorData();
    if (!data) return;
    const plan = newSlideAppendPlan(data.blocks);
    if (!plan.length) return;
    const accordion = !!document.querySelector(".block-editor.slides-accordion");
    let inPlace = true;
    let focusTarget = null;
    for (const spec of plan) {
      const b = newBlock(spec.type, spec.text || "");
      b.__uid = data.__uid.next++;
      data.blocks.push(b);
      if (spec.type === "paragraph") focusTarget = b;
      // Slides always use the accordion renderer, so mutating the editor DOM
      // here would create stale rows the next render replaces; rerender instead.
      if (!accordion && !appendBlockRowToEditor(b, data.blocks)) inPlace = false;
    }
    if (accordion) {
      const newIndex = splitSlides(data.blocks).length - 1;
      slidesCollapsedSet().delete(newIndex);
      state.slidesHeaderIndex = null;
    }
    blocksCommit();
    if (!inPlace || accordion) rerenderMain();
    if (focusTarget) {
      // The slide accordion was just re-rendered; wait a frame so the new
      // block row exists before focusing its editable text.
      requestAnimationFrame(() => focusBlock(focusTarget.__uid, "end"));
    } else if (accordion) {
      requestAnimationFrame(() => updateSlidesPreview());
    } else {
      updateSlidesPreview();
    }
  }

  /** Copy the container placement of `from` (column row / box) onto `to` so a
   *  new block inserted below a block inside a column or box stays in it. */
  function inheritContainerFields(to: any, from: any) {
    if (!to || !from) return;
    if ((from.columns || 0) >= 2) {
      to.columns = from.columns;
      to.column = from.column || 0;
      if (from.column_group) to.column_group = from.column_group;
      if ((from.column_weight || 1) > 1) to.column_weight = from.column_weight;
    }
    if (from.box_group) {
      to.box_group = from.box_group;
      to.box_variant = from.box_variant;
      to.box_title = from.box_title;
    }
  }

  function insertBlockBelow(block: any, blocks: any) {
    const idx = blocks.indexOf(block);
    const nb = newBlock("paragraph", "");
    nb.__uid = blockEditorData().__uid.next++;
    inheritContainerFields(nb, block);
    blocks.splice(idx + 1, 0, nb);
    blocksCommit();
    if (insertBlockRowInPlace(block, nb, blocks)) {
      focusBlock(nb.__uid, "end");
      return;
    }
    rerenderMain();
    focusBlock(nb.__uid, "end");
  }




  /** Render the code block component: language picker (top-left), copy (top-right),
   *  optional line-number gutter, highlighted <pre> behind a transparent textarea,
   *  and Mermaid actions (hide code, save SVG, fullscreen viewer). */
  function renderCodeBlock(block: any, uid: any, blocks: any) {
    const text = block.text || "";
    const lang = block.lang || "";
    const isMermaid = isMermaidLang(lang);
    const isChart = isChartLang(lang);
    const previewOnly = isMermaid && block.preview_only === true;
    const chartHidden = isChart && block.__chartShowCode !== true;
    const codeBlockEl = el("div", {
      class: `code-block${isMermaid ? " is-mermaid" : ""}${isChart ? " is-chart" : ""}${previewOnly || chartHidden ? " code-hidden" : ""}${isChart && block.__chartShowCode === true ? " chart-code-visible" : ""}`,
    });
    const chartHost = el("div", { class: "chart-preview", "data-chart-preview": "", "aria-label": "Chart preview" });
    chartHost.hidden = !isChart;

    // Top-left: language selector.
    const select = el("select", { class: "code-lang", title: "Language" },
      ...CODE_LANGUAGES.map(([val, label]: any) => el("option", { value: val, selected: val === lang ? "selected" : null }, label)),
    );
    select.addEventListener("change", () => {
      block.lang = select.value || undefined;
      if (!block.lang) delete block.lang;
      if (!isMermaidLang(block.lang)) {
        delete block.preview_only;
        delete block.line_numbers;
        delete block.__mermaidBg;
      }
      updateCodeHighlight(codeBlockEl, block.text || "", block.lang);
      if (isMermaidLang(block.lang)) {
        codeBlockEl.classList.add("is-mermaid");
        const host = codeBlockEl.querySelector(".mermaid-preview");
        if (host) { host.hidden = false; scheduleMermaidRender(host, block.text || "", true); }
      }
      syncMermaidControls();
      if (isChartLang(block.lang)) scheduleChartRender(chartHost, block.text || "", true);
      syncChartControls();
      blocksCommit();
      codeInput.focus();
    });

    // Top-right: copy to clipboard.
    const copyBtn = el("button", {
      class: "code-copy mi", type: "button", title: "Copy code", "aria-label": "Copy code",
      onmousedown: (e: any) => {
        e.preventDefault();
        try { navigator.clipboard.writeText(block.text || "").catch(() => {}); } catch { /* ignore */ }
        showToast("Copied code");
      },
    }, "content_copy");

    // Mermaid-only buttons: hide source, save SVG, fullscreen viewer.
    const toggleCodeBtn = el("button", {
      class: "code-mermaid-btn mi code-mermaid-toggle", type: "button",
      title: "Hide code and show only the diagram", "aria-label": "Hide code and show only the diagram",
      "aria-pressed": "false",
      onmousedown: (e: any) => {
        e.preventDefault();
        if (!isMermaidLang(block.lang)) return;
        if (block.preview_only) delete block.preview_only;
        else block.preview_only = true;
        syncMermaidControls();
        blocksCommit();
        if (!block.preview_only) codeInput.focus();
      },
    }, "code_off");
    const bgBtn = el("button", {
      class: "code-mermaid-btn mi code-mermaid-bg", type: "button",
      title: "Background color", "aria-label": "Background color",
      "aria-haspopup": "menu", "aria-expanded": "false",
      onmousedown: (e: any) => {
        e.preventDefault();
        e.stopPropagation();
        if (!isMermaidLang(block.lang)) return;
        openMermaidBgMenu(e.currentTarget, block.__mermaidBg || "default", (mode: any) => setMermaidBg(mode));
      },
    }, "format_color_fill");
    const saveSvgBtn = el("button", {
      class: "code-mermaid-btn mi code-mermaid-save", type: "button",
      title: "Save diagram as SVG", "aria-label": "Save diagram as SVG",
      onmousedown: (e: any) => {
        e.preventDefault();
        const host = codeBlockEl.querySelector(".mermaid-preview");
        void exportMermaidSvg(host, mermaidDiagramTitle());
      },
    }, "download");
    const fullBtn = el("button", {
      class: "code-mermaid-btn mi code-mermaid-fullscreen", type: "button",
      title: "View diagram full screen", "aria-label": "View diagram full screen",
      onmousedown: (e: any) => {
        e.preventDefault();
        openMermaidFullscreen(codeBlockEl.querySelector(".mermaid-preview"));
      },
    }, "fullscreen");

    const chartJsonBtn = el("button", {
      class: "code-mermaid-btn mi code-chart-json", type: "button",
      title: "Show JSON", "aria-label": "Show JSON", hidden: !isChart ? "" : null,
      onmousedown: (e: any) => {
        e.preventDefault();
        e.stopPropagation();
        if (!isChartLang(block.lang)) return;
        block.__chartShowCode = block.__chartShowCode !== true;
        syncChartControls();
        if (block.__chartShowCode) codeInput.focus();
      },
    }, "code");
    const chartBtn = el("button", {
      class: "code-mermaid-btn mi code-chart-settings", type: "button",
      title: "Configure chart", "aria-label": "Configure chart", hidden: !isChart ? "" : null,
      onmousedown: (e: any) => {
        e.preventDefault();
        e.stopPropagation();
        if (!isChartLang(block.lang)) return;
        void openChartConfigDialog(block.text || "", (newText: any) => {
          block.text = newText;
          const input = codeBlockEl.querySelector("textarea.code-input");
          if (input) input.value = newText;
          updateCodeHighlight(codeBlockEl, newText, block.lang);
          scheduleChartRender(chartHost, newText, true);
          syncChartControls();
          blocksCommit();
        });
      },
    }, "chart-bar");

    const toolbar = el("div", { class: "code-toolbar" },
      select, el("span", { class: "code-spacer" }), toggleCodeBtn, bgBtn, saveSvgBtn, fullBtn, chartBtn, chartJsonBtn, copyBtn);

    // Gutter (line numbers) — shown when block.line_numbers is set.
    const lineCount = text.split("\n").length;
    const gutter = el("pre", {
      class: "code-gutter",
      "aria-hidden": "true",
      "data-linenos": block.line_numbers ? "1" : null,
    }, Array.from({ length: lineCount }, (_: any, i: any) => String(i + 1)).join("\n"));
    if (!block.line_numbers) gutter.style.display = "none";

    // Highlighted display layer + transparent textarea input layer.
    const pre = el("pre", { class: "code-hl" }, el("code", { class: "hljs" }));
    pre.firstChild.innerHTML = highlightCode(text, lang);

    const codeInput = el("textarea", { class: "code-input", spellcheck: "false", wrap: "off", "data-uid": String(uid) });
    codeInput.value = text;

    codeInput.addEventListener("input", () => {
      const newText = codeInput.value;
      block.text = newText;
      scheduleCodeHighlight(codeBlockEl, newText, block.lang);
      scheduleCodeAutoSize(codeInput);
      blocksCommit();
    });
    codeInput.addEventListener("scroll", () => {
      // Sync horizontal scroll with the highlight layer behind the textarea.
      pre.style.transform = `translateX(${-codeInput.scrollLeft}px)`;
    });
    codeInput.addEventListener("focus", () => setActiveBlock(uid));
    codeInput.addEventListener("keydown", (e: any) => onCodeKeydown(e, block, uid, blocks, codeInput));
    codeInput.addEventListener("blur", () => {
      if (codeInput.__stale || !codeInput.isConnected) return;
      block.text = codeInput.value;
      blocksCommit();
    });

    const mermaidHost = el("div", { class: "mermaid-preview", "aria-label": "Mermaid diagram preview" });
    mermaidHost.hidden = !isMermaid;
    const body = el("div", { class: "code-body" }, gutter, el("div", { class: "code-layers" }, pre, codeInput));
    codeBlockEl.append(toolbar, chartHost, body, mermaidHost);
    function syncChartControls() {
      const active = isChartLang(block.lang);
      chartBtn.hidden = !active;
      chartJsonBtn.hidden = !active;
      chartHost.hidden = !active;
      codeBlockEl.classList.toggle("is-chart", active);
      if (active) {
        const showCode = block.__chartShowCode === true;
        codeBlockEl.classList.toggle("code-hidden", !showCode);
        codeBlockEl.classList.toggle("chart-code-visible", showCode);
        setTablerIcon(chartJsonBtn, showCode ? "code_off" : "code");
        chartJsonBtn.title = showCode ? "Hide JSON" : "Show JSON";
        chartJsonBtn.setAttribute("aria-label", chartJsonBtn.title);
        chartJsonBtn.setAttribute("aria-pressed", showCode ? "true" : "false");
        if (showCode) scheduleCodeAutoSize(codeInput);
      } else {
        codeBlockEl.classList.remove("chart-code-visible");
      }
    }

    function setMermaidBg(mode: any) {
      const clean = mode === "light" || mode === "dark" ? mode : "";
      if (clean) block.__mermaidBg = clean;
      else delete block.__mermaidBg;
      syncMermaidControls();
    }
    mermaidHost.__setMermaidBg = setMermaidBg;

    function syncMermaidControls() {
      const active = isMermaidLang(block.lang);
      toggleCodeBtn.hidden = !active;
      bgBtn.hidden = !active;
      saveSvgBtn.hidden = !active;
      fullBtn.hidden = !active;
      const hidden = active && block.preview_only === true;
      codeBlockEl.classList.toggle("code-hidden", hidden);
      setTablerIcon(toggleCodeBtn, hidden ? "code" : "code_off");
      toggleCodeBtn.title = hidden ? "Show diagram code" : "Hide code and show only the diagram";
      toggleCodeBtn.setAttribute("aria-label", toggleCodeBtn.title);
      toggleCodeBtn.setAttribute("aria-pressed", hidden ? "true" : "false");
      const bgMode = block.__mermaidBg === "light" || block.__mermaidBg === "dark" ? block.__mermaidBg : "";
      bgBtn.classList.toggle("active", active && bgMode !== "");
      if (active && bgMode) mermaidHost.dataset.mermaidBg = bgMode;
      else delete mermaidHost.dataset.mermaidBg;
      if (!active) closeMermaidBgMenu();
    }
    syncMermaidControls();
    syncChartControls();
    if (isMermaid) scheduleMermaidRender(mermaidHost, text, true);
    if (isChart) scheduleChartRender(chartHost, text, true);
    scheduleCodeAutoSize(codeInput);
    return codeBlockEl;
  }

  /** Keyboard handling for the code textarea: Tab/Shift+Tab indentation, Enter
   *  auto-indent, caret navigation out of the block at the edges. */
  function onCodeKeydown(e: any, block: any, uid: any, blocks: any, input: any) {
    const start = input.selectionStart;
    const end = input.selectionEnd;
    const value = input.value;
    const setRange = (pos: any) => { input.selectionStart = input.selectionEnd = pos; };
    const sync = () => {
      block.text = input.value;
      const cb = input.closest(".code-block");
      if (cb) scheduleCodeHighlight(cb, input.value, block.lang);
      scheduleCodeAutoSize(input);
      blocksCommit();
    };
    const INDENT = "  ";

    if (e.key === "Tab") {
      e.preventDefault();
      const lineStart = value.lastIndexOf("\n", start - 1) + 1;
      if (e.shiftKey) {
        // Outdent: remove up to one indent level from lines touched by the selection.
        const lineEnd = end === start || end === 0 ? value.indexOf("\n", end) : end;
        const stop = lineEnd === -1 ? value.length : lineEnd;
        const seg = value.slice(lineStart, stop);
        const dedented = seg.replace(/^( {1,2}|\t)/gm, "");
        input.value = value.slice(0, lineStart) + dedented + value.slice(stop);
        const removed = seg.length - dedented.length;
        input.selectionStart = Math.max(lineStart, start - Math.min(INDENT.length, start - lineStart));
        input.selectionEnd = Math.max(input.selectionStart, end - removed);
        sync();
        return;
      }
      if (end > start && value.slice(lineStart, end).includes("\n")) {
        // Indent every selected line.
        const lineEnd = value.indexOf("\n", end);
        const stop = lineEnd === -1 ? value.length : lineEnd;
        const seg = value.slice(lineStart, stop).replace(/^/gm, INDENT);
        input.value = value.slice(0, lineStart) + seg + value.slice(stop);
        input.selectionStart = start + INDENT.length;
        input.selectionEnd = end + (seg.length - (stop - lineStart));
      } else {
        input.value = value.slice(0, start) + INDENT + value.slice(end);
        setRange(start + INDENT.length);
      }
      sync();
      return;
    }

    if (e.key === "Enter" && !e.shiftKey) {
      // Auto-indent: newline + leading whitespace of the current line.
      e.preventDefault();
      const lineStart = value.lastIndexOf("\n", start - 1) + 1;
      const before = value.slice(lineStart, start);
      const indent = (/^\s*/.exec(before) || [""])[0];
      const insertion = "\n" + indent;
      input.value = value.slice(0, start) + insertion + value.slice(end);
      setRange(start + insertion.length);
      sync();
      return;
    }

    const idx = blocks.indexOf(block);
    if (e.key === "ArrowUp" && start === 0 && end === 0) {
      const r = moveBlock(blocks, idx, "up");
      if (r) { e.preventDefault(); applyBlockNav(blocks, r); }
      return;
    }
    if (e.key === "ArrowDown" && start === value.length && end === value.length) {
      const r = moveBlock(blocks, idx, "down");
      if (r) { e.preventDefault(); applyBlockNav(blocks, r); return; }
      if (arrowDownCreatesBlock(blocks, idx)) {
        e.preventDefault();
        insertBlockBelow(block, blocks);
      }
      return;
    }
    if (e.key === "ArrowLeft" && start === 0 && end === 0) {
      const r = moveBlockSideways(blocks, idx, "left");
      if (r) { e.preventDefault(); applyBlockNav(blocks, r); }
      return;
    }
    if (e.key === "ArrowRight" && start === value.length && end === value.length) {
      const r = moveBlockSideways(blocks, idx, "right");
      if (r) { e.preventDefault(); applyBlockNav(blocks, r); }
      return;
    }
    if (e.key === "Backspace" && start === 0 && end === 0) {
      // At the very start of the code block: merge the code into a previous text
      // block, keeping the caret at the join point.
      const prev = idx > 0 ? blocks[idx - 1] : null;
      if (prev && navKind(prev.type) === "text") {
        e.preventDefault();
        const prevInput = document.querySelector(`[data-block-uid="${prev.__uid}"] .code-input`);
        const prevEditable = prevInput || document.querySelector(`[data-block-uid="${prev.__uid}"] [contenteditable="true"]`);
        const prevLen = prevInput ? (prevInput as HTMLInputElement).value.length : (prevEditable ? editableTextLength(prevEditable) : (prev.text || "").length);
        prev.text = (prev.text || "") + (block.text || "");
        delete block.text;
        blocks.splice(idx, 1);
        blocksCommit();
        rerenderMain();
        focusBlock(prev.__uid, "start", prevLen);
      }
    }
  }

  // ---- Column layouts (up to 4 equal-width columns per row) -------------------
  let columnGroupSeq = 0;
  function newColumnGroupId() {
    columnGroupSeq += 1;
    return `cg-${Date.now().toString(36)}-${columnGroupSeq}`;
  }

  /** The contiguous run of blocks that share a column group with `block`. */
  function columnRowOf(block: any, blocks: any) {
    if ((block.columns || 0) < 2) return null;
    const idx = blocks.indexOf(block);
    if (idx < 0) return null;
    const group = block.column_group;
    let start = idx;
    while (start > 0 && blocks[start - 1].columns === block.columns && (!group || blocks[start - 1].column_group === group)) start--;
    let end = idx + 1;
    while (end < blocks.length && blocks[end].columns === block.columns && (!group || blocks[end].column_group === group)) end++;
    return { start, end, n: block.columns, group, rowBlocks: blocks.slice(start, end) };
  }

  function newEmptyBlock() {
    const nb = newBlock("paragraph", "");
    nb.__uid = blockEditorData().__uid.next++;
    return nb;
  }


  // ---- Link blocks: paste chooser + style conversion -------------------------
  return {
    closeBlockMenu, blockMenuGroup, renderBlockMenu, turnBlockInto, indentBlock, outdentBlock,
    setActiveBlock, refreshNumberedMarkers, replaceBlockRowInPlace, insertBlockRowInPlace,
    setSpoilerRevealed, appendBlockRowToEditor, appendNewSlideToEditor, insertBlockBelow,
    renderCodeBlock, onCodeKeydown, newColumnGroupId, columnRowOf, newEmptyBlock, inheritContainerFields,
    getBlockMenu: () => blockMenu, setBlockMenu: (value: any) => { blockMenu = value; },
  };
}
