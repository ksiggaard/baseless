// Interactive SVG drawing blocks: scene rendering, tools, selection,
// connectors/text editing, embedded references, focus mode and source links.
import { emptyDrawing, parseDrawingBlock, serializeDrawingBlock, addShape, addText, addFreehand, addArrow, addLine, addLink, setConnectorEndpoint, setConnectorText, connectorPoints, connectorArchHandle, setConnectorArchFromPoint, resetConnectorArch, connectorTextMidpoint, ensureConnectorWaypoints, setConnectorWaypoint, insertConnectorWaypoint, clearConnectorWaypoints, getElement, elementBounds, moveElement, resizeElement, resizeElementFromHandle, setRotation, arrangeElements, isShapeType, fitShapeText, setShapeText, shapeTextLayout, normalizeOpacity, normalizeTextAlign, DRAWING_STROKE_WIDTHS, DRAWING_TEXT_SIZES, DRAWING_GRID_SIZE, deleteElement as deleteDrawingElement, hitTest, elementsInRect, setDrawingCrop, normalizeDrawingRef, setDrawingRef, drawingRefKey, normalizeDrawingColorMode, setDrawingColorMode, setDrawingGrid, setDrawingSnap, setDrawingFullWidth, snapToGrid, snapPointToGrid } from "../drawing-model.js";
import { renderDrawingSvg } from "../drawing-svg.js";
import { resolveDrawingStroke, resolveDrawingFill } from "../drawing-colors.js";
import { DRAWING_DEFAULT_VIEW, drawingZoomPercent, zoomDrawingView, fitDrawingView, selectionBounds, resetDrawingView } from "../drawing-view.js";
import { themeCssVars, highlightPaletteFor, themeForSlot } from "../themes.js";
import { excalidrawToDrawing, serializeExcalidraw } from "../excalidraw-format.js";
import type { ElBuilder } from "./types.js";

export interface DrawingBlockViewContext {
  el: ElBuilder;
  state: any;
  api: Record<string, any>;
  platform: string;
  blockEditorData: () => any;
  blocksCommit: () => void;
  currentReadonly: () => boolean;
  editorBlocks: () => any[];
  newBlock: (type?: string, text?: string, checked?: boolean, depth?: number) => any;
  openElement: (kind: string, id: string, opts?: any) => Promise<any>;
  render: () => void;
  rerenderMain: () => void;
  savePage: (id: string, title: string, blocks: any[]) => Promise<any>;
  showToast: (message: string) => void;
  clearPendingBodySaveTimeout: () => void;
}

export function createDrawingBlockViewFeature(ctx: DrawingBlockViewContext) {
  const {
    el, state, api, platform, blockEditorData, blocksCommit, currentReadonly, editorBlocks, newBlock,
    openElement, render, rerenderMain, savePage, showToast, clearPendingBodySaveTimeout,
  } = ctx;
  function drawingHighlightPalette() {
    return highlightPaletteFor(themeForSlot(state.theme, "drawing"));
  }

  /** Resolve drawing canvas colors: fixed light/dark or the drawings theme. */
  function drawingCanvasTheme(scene: any) {
    const mode = normalizeDrawingColorMode(scene && scene.colorMode);
    if (mode === "light") return { background: "#ffffff", ink: "#111111" };
    if (mode === "dark") return { background: "#12141a", ink: "#e6e8ee" };
    const vars = themeCssVars(themeForSlot(state.theme, "drawing"), state.fontOptions);
    return {
      background: vars["--bg"] || "#12141a",
      ink: vars["--text"] || "#e6e8ee",
    };
  }

  /** Resolve a drawing link target to a live title from the workspace. */
  function drawingLinkResolver() {
    const find = (kind: any, target: any) => {
      const id = String(target || "");
      if (!id) return null;
      return state.elements.find((e: any) => e.id === id && (!kind || e.kind === kind))
        || (state.library?.elements || []).find((e: any) => e.id === id && (!kind || e.kind === kind))
        || state.drawingLinks?.[id]
        || null;
    };
    return (kind: any, target: any) => {
      const found = find(kind, target);
      if (!found) return null;
      return { title: found.title || found.name || found.id || target, icon: found.icon || null };
    };
  }

  /** Modal picker for a page/database link inside a drawing. */
  async function openDrawingLinkPicker(point: any, onPick: any) {
    const overlay = el("div", { class: "confirm-overlay drawing-link-picker-overlay" });
    const close = () => overlay.remove();
    const search = el("input", { class: "form-input", type: "search", placeholder: "Search pages and databases…", autocomplete: "off" });
    const list = el("div", { class: "drawing-link-list" }, el("div", { class: "switch-empty" }, "Loading…"));
    let entries: any[] = [];
    const drawList = () => {
      const q = search.value.trim().toLowerCase();
      const filtered = entries.filter((e: any) => !q || String(e.title || e.name || "").toLowerCase().includes(q) || String(e.id).toLowerCase().includes(q));
      if (!filtered.length) {
        list.replaceChildren(el("div", { class: "switch-empty" }, entries.length ? "No matches" : "No pages or databases in this workspace yet."));
        return;
      }
      list.replaceChildren(...filtered.map((entry: any) => el("button", {
        class: "drawing-link-option", type: "button",
        onmousedown: (ev: any) => {
          ev.preventDefault();
          state.drawingLinks[entry.id] = entry;
          close();
          onPick(entry, point);
        },
      },
        el("span", { class: `drawing-link-kind ${entry.kind}` }, entry.kind === "database" ? "Database" : "Page"),
        el("span", { class: "drawing-link-name" }, entry.title || entry.name || entry.id),
      )));
    };
    search.addEventListener("input", drawList);
    search.addEventListener("keydown", (ev: any) => {
      if (ev.key === "Escape") { ev.preventDefault(); close(); }
      if (ev.key === "Enter") {
        ev.preventDefault();
        const first = list.querySelector(".drawing-link-option");
        if (first) first.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
      }
    });
    overlay.addEventListener("mousedown", (ev: any) => { if (ev.target === overlay) close(); });
    const dialog = el("div", { class: "confirm-dialog drawing-link-dialog" },
      el("h3", {}, "Link to page or database"),
      el("div", { class: "form-hint" }, "The card resolves the target's live title and opens it when double-clicked."),
      search,
      list,
      el("div", { class: "form-actions" }, el("button", { class: "small-btn", type: "button", onclick: close }, "Cancel")),
    );
    overlay.append(dialog);
    document.body.append(overlay);
    requestAnimationFrame(() => search.focus());
    let r = null;
    try { r = await api.request("library"); } catch { r = null; }
    const fromLib = r && r.ok ? (r.result?.elements || []) : [];
    const base = fromLib.length ? fromLib : (state.elements || []);
    entries = base.filter((e: any) => e && (e.kind === "page" || e.kind === "database"));
    for (const entry of entries) state.drawingLinks[entry.id] = entry;
    drawList();
  }

  /** Resolve a linked drawing reference to its source page's drawing block. */
  async function loadDrawingRef(ref: any) {
    const normalized = normalizeDrawingRef(ref);
    if (!normalized) return { loading: false, error: "Invalid drawing reference", scene: null, title: "" };
    const key = drawingRefKey(normalized);
    const existing = state.drawingRefs[key];
    if (existing && (existing.loading || existing.scene || existing.error)) return existing;
    const entry: any = { loading: true, error: "", scene: null, title: "" };
    state.drawingRefs[key] = entry;
    try {
      const r = await api.request("page", { id: normalized.pageId });
      if (!r || !r.ok || !r.result) {
        entry.error = (r && r.error) || "Drawing page not found";
      } else {
        entry.title = r.result.title || "Drawing";
        const blocks = Array.isArray(r.result.blocks) ? r.result.blocks : [];
        let sourceBlock = normalized.blockIndex < blocks.length ? blocks[normalized.blockIndex] : null;
        if (!sourceBlock || sourceBlock.type !== "drawing") sourceBlock = blocks.find((b: any) => b && b.type === "drawing") || null;
        if (!sourceBlock) {
          entry.error = "Drawing not found in page";
        } else {
          const sourceScene = parseDrawingBlock(sourceBlock.text);
          if (!sourceScene) entry.error = "Invalid drawing data in source page";
          else if (sourceScene.ref) entry.error = "Cannot embed another drawing reference";
          else entry.scene = sourceScene;
        }
      }
    } catch (e: any) {
      entry.error = String((e && e.message) || e);
    } finally {
      entry.loading = false;
    }
    return entry;
  }

  /** Find all drawing blocks in workspace pages (excluding linked references). */
  async function collectExistingDrawings() {
    const pages = (state.elements || []).filter((e: any) => e && e.kind === "page");
    const sel = state.selection;
    const results: any[] = [];
    if (!pages.length) return results;
    const queue = pages.slice();
    const worker = async () => {
      while (queue.length) {
        const pageEl = queue.shift();
        let data = null;
        if (sel.kind === "page" && sel.id === pageEl.id && sel.data) data = sel.data;
        else {
          try {
            const r = await api.request("page", { id: pageEl.id });
            if (r && r.ok) data = r.result;
          } catch { data = null; }
        }
        if (!data) continue;
        const blocks = Array.isArray(data.blocks) ? data.blocks : [];
        const drawings: any[] = [];
        blocks.forEach((b: any, idx: any) => {
          if (!b || b.type !== "drawing") return;
          const scene = parseDrawingBlock(b.text);
          if (!scene || scene.ref) return;
          drawings.push({ pageId: pageEl.id, blockIndex: idx, pageTitle: data.title || pageEl.title || pageEl.id, scene, blockText: b.text });
        });
        drawings.forEach((d: any, i: any) => results.push({ ...d, indexInPage: i, total: drawings.length }));
      }
    };
    await Promise.all(Array.from({ length: Math.min(6, pages.length) }, () => worker()));
    results.sort((a: any, b: any) => String(a.pageTitle).localeCompare(String(b.pageTitle)) || a.blockIndex - b.blockIndex);
    return results;
  }

  /** "/existing drawing" chooser: inline a live reference to an existing drawing. */
  function openExistingDrawingChooser(slashUid: any) {
    const overlay = el("div", { class: "confirm-overlay drawing-link-picker-overlay" });
    const close = () => overlay.remove();
    const search = el("input", { class: "form-input", type: "search", placeholder: "Search existing drawings…", autocomplete: "off" });
    const list = el("div", { class: "drawing-link-list" }, el("div", { class: "drawing-embed-empty" }, "Looking for drawings…"));
    let entries: any[] = [];
    const drawList = () => {
      const q = search.value.trim().toLowerCase();
      const filtered = entries.filter((e: any) => !q || String(e.pageTitle || "").toLowerCase().includes(q) || String(e.pageId).toLowerCase().includes(q));
      if (!filtered.length) {
        list.replaceChildren(el("div", { class: "drawing-embed-empty" }, entries.length ? "No matching drawings" : "No existing drawings in this workspace yet."));
        return;
      }
      list.replaceChildren(...filtered.map((entry: any) => el("button", {
        class: "drawing-link-option drawing-embed-option", type: "button",
        onmousedown: (ev: any) => {
          ev.preventDefault();
          close();
          void insertEmbeddedDrawingBlock(slashUid, entry);
        },
      },
        el("span", { class: "drawing-link-kind" }, "Drawing"),
        el("span", { class: "drawing-link-name" }, entry.pageTitle),
        entry.total > 1 ? el("span", { class: "drawing-embed-meta" }, `Drawing ${entry.indexInPage + 1} of ${entry.total}`) : null,
      )));
    };
    search.addEventListener("input", drawList);
    search.addEventListener("keydown", (ev: any) => {
      if (ev.key === "Escape") { ev.preventDefault(); close(); }
      if (ev.key === "Enter") {
        ev.preventDefault();
        const first = list.querySelector(".drawing-embed-option");
        if (first) first.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
      }
    });
    overlay.addEventListener("mousedown", (ev: any) => { if (ev.target === overlay) close(); });
    const dialog = el("div", { class: "confirm-dialog drawing-link-dialog drawing-embed-dialog" },
      el("h3", {}, "Inline existing drawing"),
      el("div", { class: "form-hint" }, "Embed a live reference to a drawing from this workspace. Editing the source drawing updates this inline copy; its crop frame controls what appears in the page."),
      search,
      list,
      el("div", { class: "form-actions" }, el("button", { class: "small-btn", type: "button", onclick: close }, "Cancel")),
    );
    overlay.append(dialog);
    document.body.append(overlay);
    requestAnimationFrame(() => search.focus());
    void collectExistingDrawings().then((found: any) => { entries = found; if (overlay.isConnected) drawList(); });
  }

  /** Insert a drawing block that links to an existing source drawing block. */
  async function insertEmbeddedDrawingBlock(slashUid: any, entry: any) {
    const sel = state.selection;
    if (sel.kind !== "page" || !sel.data) return false;
    const blocks = editorBlocks();
    const b = blocks.find((x: any) => x.__uid === slashUid);
    const prefix = b && typeof b.text === "string" ? b.text.replace(/\s*\/[^\s]*$/, "").trimEnd() : "";
    const embedScene = emptyDrawing();
    const ref = setDrawingRef(embedScene, { pageId: entry.pageId, blockIndex: entry.blockIndex });
    const block = newBlock("drawing", serializeDrawingBlock(embedScene));
    block.__uid = blockEditorData().__uid.next++;
    if (b) {
      const at = blocks.indexOf(b);
      if (prefix) {
        b.text = prefix;
        b.type = "paragraph";
        blocks.splice(at + 1, 0, block);
      } else {
        blocks.splice(at, 1, block);
      }
    } else {
      blocks.push(block);
    }
    const idx = blocks.indexOf(block);
    const next = blocks[idx + 1];
    if (!next || next.type !== "paragraph" || (next.text || "").trim()) {
      const after = newBlock("paragraph", "");
      after.__uid = blockEditorData().__uid.next++;
      blocks.splice(idx + 1, 0, after);
    }
    if (ref) state.drawingRefs[drawingRefKey(ref)] = { loading: false, error: "", scene: entry.scene, title: entry.pageTitle };
    blocksCommit();
    clearPendingBodySaveTimeout();
    const save = await savePage(sel.id, sel.data.title || "", blocks);
    if (!save.ok) { showToast(save.error || "Could not save page"); return false; }
    rerenderMain();
    return true;
  }

  /** Open a linked drawing's source page and enter drawing mode on its source block. */
  async function openDrawingSourceFocus(ref: any) {
    const normalized = normalizeDrawingRef(ref);
    if (!normalized) return;
    await openElement("page", normalized.pageId);
    const blocks = editorBlocks();
    let idx = normalized.blockIndex < blocks.length && blocks[normalized.blockIndex]?.type === "drawing" ? normalized.blockIndex : -1;
    if (idx < 0) idx = blocks.findIndex((b: any) => b && b.type === "drawing");
    if (idx < 0) { showToast("Source drawing not found"); return; }
    const block = blocks[idx];
    state.drawingFocus = { pageId: normalized.pageId, blockUid: block.__uid, blockIndex: idx };
    render();
  }

  /** Open a drawing block in the full app-framed drawing view (sidebar/tabs stay). */
  function openDrawingFocus(pageId: any, blockUid: any, blocks: any) {
    const list = Array.isArray(blocks) ? blocks : editorBlocks();
    const idx = list.findIndex((b: any) => String(b.__uid) === String(blockUid));
    state.drawingFocus = { pageId, blockUid, blockIndex: idx >= 0 ? idx : 0 };
    render();
  }

  function closeDrawingFocus() {
    state.drawingFocus = null;
    render();
  }

  /** Interactive SVG drawing block embedded in a page or standalone drawing doc. */
  function renderDrawingBlock(block: any, uid: any, blocks: any) {
    const readonly = currentReadonly();
    const parsedScene = parseDrawingBlock(block.text);
    if (!parsedScene) return el("div", { class: "drawing-block drawing-error" }, "Invalid drawing data");
    const embedRef = normalizeDrawingRef(parsedScene.ref);
    let scene: any = parsedScene;
    if (embedRef) {
      const cached = state.drawingRefs[drawingRefKey(embedRef)];
      if (!cached || cached.loading) {
        if (!cached) {
          void loadDrawingRef(embedRef).then(() => {
            if (document.querySelector(".block-editor")) rerenderMain(); else render();
          });
        }
        return el("div", { class: "drawing-block readonly drawing-preview drawing-embed drawing-embed-loading" },
          el("div", { class: "drawing-embed-placeholder" }, "Loading drawing…"));
      }
      if (cached.error || !cached.scene) {
        return el("div", { class: "drawing-block readonly drawing-preview drawing-embed drawing-error" },
          cached.error || "Drawing not found");
      }
      scene = cached.scene;
    }
    const pageIdForFocus = state.selection.kind === "page" ? state.selection.id : null;
    const isFocused = !embedRef && !!(state.drawingFocus && state.drawingFocus.pageId === pageIdForFocus && String(state.drawingFocus.blockUid) === String(uid));
    const preview = !isFocused;
    const ro = readonly || preview;
    const view = block.__drawingView || (block.__drawingView = { ...DRAWING_DEFAULT_VIEW });
    let tool = isFocused ? (block.__drawingTool || "select") : "select";
    let selectedIds: Set<any> = new Set(Array.isArray(block.__drawingSelectedIds) ? block.__drawingSelectedIds : (block.__drawingSelected ? [block.__drawingSelected] : []));
    for (const id of [...selectedIds]) if (!getElement(scene, id)) selectedIds.delete(id);
    let selectedId: any = selectedIds.size === 1 ? [...selectedIds][0] : null;
    let textSize = block.__drawingTextSize || 18;
    let textBold = block.__drawingTextBold === true;
    let drag: any = null;
    let lastElementClick: any = { id: null, time: 0 };
    let propsKey = "";
    let wheelSyncTimer: any = null;
    let zoomMenuOpen = false;
    let optionsMenuOpen = false;
    let spaceHeld = false;
    let drawingContextMenu: any = null;

    const wrap = el("div", { class: `drawing-block${ro ? " readonly" : ""}${preview ? " drawing-preview" : ""}`, tabindex: "0" });
    const toolbar = el("div", { class: "drawing-toolbar" });
    const canvas = el("div", { class: "drawing-canvas-wrap" });
    const svgHost = el("div", { class: "drawing-svg-host" });
    const propsPanel = el("div", { class: "drawing-properties-panel", hidden: "" });
    canvas.append(svgHost);

    const toolDefs = [
      ["select", "Select", "V", "near_me"],
      ["hand", "Hand", "H", "pan_tool"],
      ["rect", "Rect", "R", "rectangle"],
      ["ellipse", "Ellipse", "O", "circle"],
      ["diamond", "Diamond", "D", "diamonds"],
      ["arrow", "Arrow", "A", "arrow_forward"],
      ["line", "Line", "I", "horizontal_rule"],
      ["text", "Text", "T", "title"],
      ["freehand", "Pen", "P", "ballpen"],
      ["link", "Link", "L", "link"],
      ["crop", "Crop", "C", "crop"],
    ];
    const toolBtns = new Map();
    for (const [id, label, key, icon] of toolDefs) {
      const btn = el("button", {
        class: "drawing-tool-btn", type: "button", title: `${label} (${key})`, "aria-label": label, "data-tool": id,
        onmousedown: (ev: any) => { ev.preventDefault(); setTool(id); wrap.focus({ preventScroll: true }); },
      },
        el("span", { class: "mi" }, icon),
        el("span", { class: "drawing-tool-key", "aria-hidden": "true" }, key),
      );
      toolBtns.set(id, btn);
      toolbar.append(btn);
    }
    // The top bar is intentionally tools-only; element properties live in the
    // left-side contextual panel when an element is selected.
    toolbar.append(el("span", { class: "drawing-toolbar-spacer" }));

    const deleteBtn = el("button", {
      class: "drawing-tool-btn drawing-tool-danger", type: "button", title: "Delete selected (Del)", "aria-label": "Delete selected",
      onmousedown: (ev: any) => { ev.preventDefault(); deleteSelected(); wrap.focus({ preventScroll: true }); },
    }, el("span", { class: "mi" }, "delete"));
    const exportBtn = el("button", {
      class: "drawing-tool-btn drawing-tool-export", type: "button", title: "Export drawing as SVG", "aria-label": "Export SVG",
      onmousedown: (ev: any) => { ev.preventDefault(); exportDrawingSvg(scene); },
    }, el("span", { class: "mi" }, "download"));
    const drawingFileBase = () => {
      const pageTitle = state.selection.kind === "page" && state.selection.data ? (state.selection.data.title || "drawing") : "drawing";
      return String(pageTitle).replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "drawing";
    };
    const exportExcalidrawBtn = el("button", {
      class: "drawing-tool-btn drawing-tool-export-excalidraw", type: "button", title: "Export as Excalidraw (.excalidraw)", "aria-label": "Export Excalidraw",
      onmousedown: (ev: any) => {
        ev.preventDefault();
        try {
          const blob = new Blob([serializeExcalidraw(scene)], { type: "application/json;charset=utf-8" });
          const url = URL.createObjectURL(blob);
          const a = el("a", { href: url, download: `${drawingFileBase()}.excalidraw` });
          document.body.append(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1500);
          showToast("Excalidraw file exported");
        } catch { showToast("Could not export Excalidraw file"); }
      },
    }, el("span", { class: "mi" }, "ios_share"));
    const excalidrawInput = el("input", {
      type: "file", accept: ".excalidraw,.json,application/json", class: "drawing-excalidraw-input", style: "display:none",
      onchange: async (ev: any) => {
        const file = ev.target?.files?.[0];
        ev.target.value = "";
        if (!file) return;
        try {
          const imported = excalidrawToDrawing(await file.text());
          if (!imported) throw new Error("invalid Excalidraw file");
          scene.elements = imported.scene.elements;
          if (imported.scene.colorMode) scene.colorMode = imported.scene.colorMode; else delete scene.colorMode;
          if (imported.scene.grid === true) scene.grid = true; else delete scene.grid;
          if (imported.scene.snap === true) scene.snap = true; else delete scene.snap;
          selectedIds = new Set();
          selectedId = null;
          drag = null;
          commit();
          updateSvg();
          showToast(imported.skipped ? `Imported Excalidraw drawing (${imported.skipped} unsupported element${imported.skipped === 1 ? "" : "s"} skipped)` : "Excalidraw drawing imported");
        } catch {
          showToast("Could not import Excalidraw file");
        }
      },
    });
    const importExcalidrawBtn = el("button", {
      class: "drawing-tool-btn drawing-tool-import-excalidraw", type: "button", title: "Import Excalidraw file", "aria-label": "Import Excalidraw",
      onmousedown: (ev: any) => { ev.preventDefault(); if (ro) return; excalidrawInput.click(); },
    }, el("span", { class: "mi" }, "upload_file"));
    toolbar.append(importExcalidrawBtn, exportExcalidrawBtn);
    const focusTitle = embedRef ? "Edit source drawing (full screen)" : isFocused ? "Back to page" : "Edit drawing (full screen)";
    const focusBtn = (embedRef || pageIdForFocus) ? el("button", {
      class: "drawing-tool-btn drawing-tool-focus", type: "button",
      title: focusTitle,
      "aria-label": focusTitle,
      onmousedown: (ev: any) => {
        ev.preventDefault();
        if (embedRef) { void openDrawingSourceFocus(embedRef); return; }
        if (isFocused) closeDrawingFocus();
        else if (pageIdForFocus) openDrawingFocus(pageIdForFocus, uid, blocks);
      },
    }, el("span", { class: "mi" }, isFocused ? "close" : "open_in_full")) : null;
    const optionsBtn = el("button", {
      class: "drawing-tool-btn drawing-options-btn", type: "button",
      title: "Drawing canvas options (color mode, grid, snap)", "aria-label": "Drawing canvas options", "aria-expanded": "false",
      onmousedown: (ev: any) => {
        ev.preventDefault();
        ev.stopPropagation();
        setZoomMenuOpen(false);
        setOptionsMenuOpen(!optionsMenuOpen);
      },
    }, el("span", { class: "mi" }, "tune"));
    const canvasActions = el("div", { class: "drawing-canvas-actions" }, optionsBtn, exportBtn, ...(focusBtn ? [focusBtn] : []));

    // Canvas settings popover (color mode, fine grid, snap to grid).
    const optionsMenu = el("div", { class: "drawing-options-menu", hidden: "", role: "dialog", "aria-label": "Drawing canvas options" });
    const optionSection = (title: any, ...children: any[]) =>
      el("div", { class: "drawing-option-section" }, el("div", { class: "drawing-prop-label" }, title), ...children);
    const colorModeBtns = new Map();
    const colorModeRow = el("div", { class: "drawing-prop-seg" });
    for (const [mode, label] of [["light", "Light"], ["dark", "Dark"], ["theme", "Theme"]]) {
      const btn = el("button", {
        class: "drawing-prop-btn drawing-option-color-btn", type: "button", "data-color-mode": mode, title: `${label} canvas`,
        onmousedown: (ev: any) => {
          ev.preventDefault();
          ev.stopPropagation();
          setDrawingColorMode(scene, mode);
          commit();
          updateSvg();
          wrap.focus({ preventScroll: true });
        },
      }, label);
      colorModeBtns.set(mode, btn);
      colorModeRow.append(btn);
    }
    const gridState = el("span", { class: "drawing-option-state" }, "Off");
    const gridToggle = el("button", {
      class: "drawing-option-toggle", type: "button", "data-grid-toggle": "true", title: "Show fine grid",
      onmousedown: (ev: any) => {
        ev.preventDefault(); ev.stopPropagation();
        setDrawingGrid(scene, !scene.grid);
        commit();
        updateSvg();
        wrap.focus({ preventScroll: true });
      },
    }, el("span", { class: "mi" }, "grid_on"), el("span", { class: "drawing-option-label" }, "Grid"), gridState);
    const snapState = el("span", { class: "drawing-option-state" }, "Off");
    const snapToggle = el("button", {
      class: "drawing-option-toggle", type: "button", "data-snap-toggle": "true", title: "Snap shapes, lines, arrows and text to the grid",
      onmousedown: (ev: any) => {
        ev.preventDefault(); ev.stopPropagation();
        setDrawingSnap(scene, !scene.snap);
        commit();
        updateSvg();
        wrap.focus({ preventScroll: true });
      },
    }, el("span", { class: "mi" }, "grid_4x4"), el("span", { class: "drawing-option-label" }, "Snap to grid"), snapState);
    optionsMenu.append(
      optionSection("Canvas color", colorModeRow),
      optionSection("Grid", gridToggle, snapToggle),
      el("div", { class: "drawing-option-hint" }, "Fine 20-unit blueprint grid. Snap aligns shapes, lines, arrows and text."),
    );

    // Bottom-left zoom controls (drawing mode only).
    const zoomLabel = el("span", { class: "drawing-zoom-label" }, "100%");
    const zoomBtn = el("button", {
      class: "drawing-zoom-btn", type: "button", title: "Zoom options", "aria-label": "Zoom options", "aria-expanded": "false",
      onmousedown: (ev: any) => { ev.preventDefault(); ev.stopPropagation(); setOptionsMenuOpen(false); setZoomMenuOpen(!zoomMenuOpen); },
    }, zoomLabel, el("span", { class: "mi" }, "keyboard_arrow_up"));
    const zoomMenu = el("div", { class: "drawing-zoom-menu", hidden: "" });
    const zoomItem = (label: any, icon: any, action: any, attrs: any = {}) => el("button", {
      class: "drawing-zoom-item", type: "button", "aria-label": label, title: label, ...attrs,
      onmousedown: (ev: any) => {
        ev.preventDefault();
        ev.stopPropagation();
        if (ev.currentTarget.disabled) return;
        action();
        setZoomMenuOpen(false);
        wrap.focus({ preventScroll: true });
      },
    }, el("span", { class: "mi" }, icon), el("span", {}, label));
    const zoomInBtn = zoomItem("Zoom in", "zoom_in", () => applyZoom(zoomDrawingView(view, 0.8)), { "data-zoom-action": "in" });
    const zoomOutBtn = zoomItem("Zoom out", "zoom_out", () => applyZoom(zoomDrawingView(view, 1.25)), { "data-zoom-action": "out" });
    const zoomFitBtn = zoomItem("Zoom to fit", "fit_screen", () => {
      const bounds = selectionBounds(scene, (scene.elements || []).map((e: any) => e.id));
      applyZoom(bounds ? fitDrawingView(bounds, view.w / Math.max(1, view.h)) : resetDrawingView());
    }, { "data-zoom-action": "fit" });
    const zoomSelectionBtn = zoomItem("Zoom to selection", "center_focus_strong", () => {
      if (!selectedIds.size) return;
      const bounds = selectionBounds(scene, [...selectedIds]);
      if (bounds) applyZoom(fitDrawingView(bounds, view.w / Math.max(1, view.h)));
    }, { "data-zoom-action": "selection" });
    const zoomResetBtn = zoomItem("Reset zoom to 100%", "restart_alt", () => applyZoom(resetDrawingView()), { "data-zoom-action": "reset" });
    zoomMenu.append(zoomInBtn, zoomOutBtn, zoomFitBtn, zoomSelectionBtn, zoomResetBtn);
    const zoomControls = el("div", { class: "drawing-zoom-controls", hidden: "" }, zoomMenu, zoomBtn);

    const hint = el("div", { class: "drawing-hint" }, ro
      ? "Read-only drawing · double-click a link card to open it"
      : "Drag to draw · Crop (C) sets the inline frame · Hand (H) or two-finger scroll pans · pinch or Ctrl+wheel zooms · select an element for its properties on the left · double-click text/label to edit");

    function syncSelectionVars() {
      for (const id of [...selectedIds]) if (!getElement(scene, id)) selectedIds.delete(id);
      selectedId = selectedIds.size === 1 ? [...selectedIds][0] : null;
    }

    function setSelection(ids: any) {
      selectedIds = new Set((ids || []).filter((id: any) => id && getElement(scene, id)));
      syncSelectionVars();
    }

    function selectOnly(id: any) {
      if (id && getElement(scene, id)) setSelection([id]);
      else setSelection([]);
    }

    function clearSelection() {
      setSelection([]);
    }

    function toggleSelection(id: any) {
      if (!id || !getElement(scene, id)) return;
      const next = new Set(selectedIds);
      if (next.has(id)) next.delete(id); else next.add(id);
      setSelection([...next]);
    }

    function updateToolbar() {
      for (const [id, btn] of toolBtns) btn.classList.toggle("active", id === tool);
      wrap.dataset.activeTool = tool;
      deleteBtn.disabled = selectedIds.size === 0;
      exportBtn.disabled = false;
      wrap.classList.toggle("drawing-ro", ro);
      wrap.classList.toggle("drawing-preview", preview);
      exportBtn.hidden = ro;
      canvasActions.hidden = ro && !preview;
      updateZoomUi();
      updateOptionsUi();
    }

    function setOptionsMenuOpen(open: any) {
      optionsMenuOpen = !!open;
      optionsMenu.hidden = !optionsMenuOpen;
      optionsBtn.setAttribute("aria-expanded", String(optionsMenuOpen));
      optionsBtn.classList.toggle("active", optionsMenuOpen);
    }

    function updateOptionsUi() {
      const mode = normalizeDrawingColorMode(scene.colorMode);
      for (const [m, btn] of colorModeBtns) btn.classList.toggle("active", m === mode);
      const gridOn = scene.grid === true;
      gridToggle.classList.toggle("active", gridOn);
      gridState.textContent = gridOn ? "On" : "Off";
      const snapOn = scene.snap === true;
      snapToggle.classList.toggle("active", snapOn);
      snapState.textContent = snapOn ? "On" : "Off";
      optionsBtn.hidden = ro;
      if (ro || !isFocused) setOptionsMenuOpen(false);
    }

    function setZoomMenuOpen(open: any) {
      zoomMenuOpen = !!open;
      zoomMenu.hidden = !zoomMenuOpen;
      zoomBtn.setAttribute("aria-expanded", String(zoomMenuOpen));
    }

    function focusedCanvasAspect() {
      if (!isFocused) return 0;
      const rect = canvas.getBoundingClientRect();
      return rect.width > 2 && rect.height > 2 ? rect.height / rect.width : 0;
    }

    function withCanvasAspect(v: any) {
      const aspect = focusedCanvasAspect();
      if (!aspect) return v;
      const h = v.w * aspect;
      return { x: v.x, y: v.y + v.h / 2 - h / 2, w: v.w, h };
    }

    function syncViewAspect() {
      if (!isFocused) return;
      const next = withCanvasAspect(view);
      if (Math.abs(next.h - view.h) > 0.5 || Math.abs(next.y - view.y) > 0.5) {
        Object.assign(view, next);
        block.__drawingView = view;
        updateSvg();
      }
    }

    function applyZoom(next: any) {
      if (!next) return;
      const fitted = withCanvasAspect({
        x: Math.round(Number(next.x) * 10) / 10 || 0,
        y: Math.round(Number(next.y) * 10) / 10 || 0,
        w: Math.max(180, Math.min(8000, Math.round(Number(next.w) * 10) / 10 || DRAWING_DEFAULT_VIEW.w)),
        h: Math.max(1, Math.round(Number(next.h) * 10) / 10 || DRAWING_DEFAULT_VIEW.h),
      });
      view.x = fitted.x;
      view.y = Math.round(fitted.y * 10) / 10 || 0;
      view.w = fitted.w;
      view.h = Math.round(fitted.h * 10) / 10 || 0;
      block.__drawingView = view;
      updateSvg();
    }

    function updateZoomUi() {
      zoomLabel.textContent = `${drawingZoomPercent(view)}%`;
      zoomSelectionBtn.disabled = selectedIds.size === 0;
      zoomControls.hidden = !isFocused;
      if (!isFocused) setZoomMenuOpen(false);
    }

    function applyProp(patch: any) {
      const sel = selectedId ? getElement(scene, selectedId) : null;
      if (!sel || ro) return;
      if ((sel.type === "arrow" || sel.type === "line") && patch.route) {
        if (patch.route !== "orthogonal") delete sel.waypoints;
        if (patch.route !== "curved") delete sel.arch;
      }
      Object.assign(sel, patch);
      commit();
      updateSvg();
    }

    function applyTextSize(size: any) {
      textSize = size;
      block.__drawingTextSize = size;
      const sel = selectedId ? getElement(scene, selectedId) : null;
      if (!sel) { updateSvg(); return; }
      if (sel.type === "text") {
        sel.fontSize = size;
        fitDrawingText(sel);
      } else if (sel.type === "text" || isShapeType(sel.type)) {
        if (sel.text) setShapeText(scene, sel.id, sel.text, { fontSize: size, fontWeight: sel.fontWeight === "bold" ? "bold" : "normal", textAlign: sel.textAlign });
        else sel.fontSize = size;
      } else if (sel.type === "arrow" || sel.type === "line") {
        if (sel.text) setConnectorText(scene, sel.id, sel.text, { fontSize: size, fontWeight: sel.fontWeight === "bold" ? "bold" : "normal" });
        else sel.fontSize = size;
      }
      commit();
      updateSvg();
    }

    function applyTextBold(next: any) {
      textBold = next;
      block.__drawingTextBold = next;
      const sel = selectedId ? getElement(scene, selectedId) : null;
      if (!sel) { updateSvg(); return; }
      const weight = next ? "bold" : "normal";
      if (sel.type === "text") {
        sel.fontWeight = weight;
        fitDrawingText(sel);
      } else if (isShapeType(sel.type)) {
        if (sel.text) setShapeText(scene, sel.id, sel.text, { fontSize: sel.fontSize || textSize, fontWeight: weight, textAlign: sel.textAlign });
        else sel.fontWeight = weight;
      } else if (sel.type === "arrow" || sel.type === "line") {
        if (sel.text) setConnectorText(scene, sel.id, sel.text, { fontSize: sel.fontSize || textSize, fontWeight: weight });
        else sel.fontWeight = weight;
      }
      commit();
      updateSvg();
    }

    function applyShapeAlign(align: any) {
      const sel = selectedId ? getElement(scene, selectedId) : null;
      if (!sel || !isShapeType(sel.type)) return;
      const value = normalizeTextAlign(align);
      if (sel.text) setShapeText(scene, sel.id, sel.text, { fontSize: sel.fontSize || textSize, fontWeight: sel.fontWeight === "bold" ? "bold" : "normal", textAlign: value });
      else if (value === "center") delete sel.textAlign;
      else sel.textAlign = value;
      commit();
      updateSvg();
    }

    function renderDrawingProps(skip: any = false) {
      if (ro) { propsPanel.hidden = true; propsPanel.replaceChildren(); propsKey = ""; return; }
      const ids = [...selectedIds];
      if (!ids.length) {
        if (tool === "crop") {
          const key = `crop:${scene.crop ? [scene.crop.x, scene.crop.y, scene.crop.w, scene.crop.h].join(",") : "none"}`;
          if (skip && !propsPanel.hidden) return;
          if (!skip && !propsPanel.hidden && key === propsKey) return;
          propsKey = key;
          propsPanel.hidden = false;
          const act = (fn: any) => (ev: any) => { ev.preventDefault(); ev.stopPropagation(); fn(); wrap.focus({ preventScroll: true }); };
          const nodes = [
            el("div", { class: "drawing-prop-head" },
              el("span", { class: "drawing-prop-title" }, "Crop frame"),
              el("button", {
                class: "drawing-prop-close", type: "button", title: "Done cropping", "aria-label": "Done cropping",
                onmousedown: act(() => { tool = "select"; updateSvg(); }),
              }, el("span", { class: "mi" }, "close")),
            ),
            el("div", { class: "drawing-prop-hint" }, scene.crop
              ? "Drag on the canvas to replace the frame used when this drawing is inlined in a page."
              : "Drag on the canvas to choose the frame used when this drawing is inlined in a page."),
          ];
          if (scene.crop) {
            nodes.push(el("button", {
              class: "small-btn drawing-prop-delete-btn", type: "button", title: "Clear crop frame",
              onmousedown: act(() => { setDrawingCrop(scene, null); commit(); updateSvg(); }),
            }, el("span", { class: "mi" }, "crop_free"), "Clear crop"));
          }
          propsPanel.replaceChildren(...nodes);
          return;
        }
        propsPanel.hidden = true; propsPanel.replaceChildren(); propsKey = ""; return;
      }
      if (ids.length > 1) {
        const key = `multi:${ids.slice().sort().join(",")}`;
        if (skip && !propsPanel.hidden) return;
        if (!skip && !propsPanel.hidden && key === propsKey) return;
        propsKey = key;
        propsPanel.hidden = false;
        const act = (fn: any) => (ev: any) => { ev.preventDefault(); ev.stopPropagation(); fn(); wrap.focus({ preventScroll: true }); };
        propsPanel.replaceChildren(
          el("div", { class: "drawing-prop-head" },
            el("span", { class: "drawing-prop-title" }, `${ids.length} elements selected`),
            el("button", {
              class: "drawing-prop-close", type: "button", title: "Deselect", "aria-label": "Deselect",
              onmousedown: act(() => { clearSelection(); updateSvg(); }),
            }, el("span", { class: "mi" }, "close")),
            el("button", {
              class: "drawing-prop-close drawing-tool-danger", type: "button", title: "Delete selected (Del)", "aria-label": "Delete selected",
              onmousedown: act(() => deleteSelected()),
            }, el("span", { class: "mi" }, "delete")),
          ),
          el("div", { class: "drawing-prop-hint" }, "Drag any selected element to move them together. Shift-click to toggle elements."),
          el("button", {
            class: "small-btn drawing-prop-delete-btn", type: "button", title: "Delete selected (Del)",
            onmousedown: act(() => deleteSelected()),
          }, el("span", { class: "mi" }, "delete"), "Delete selection"),
        );
        return;
      }
      const sel = getElement(scene, ids[0]);
      if (!sel) { propsPanel.hidden = true; propsPanel.replaceChildren(); propsKey = ""; return; }
      const key = [sel.id, sel.type, sel.stroke, sel.fill, sel.strokeWidth, sel.strokeStyle, sel.sloppiness, sel.rounded, sel.route, sel.arch != null ? 1 : 0, sel.headStart, sel.headEnd, Array.isArray(sel.waypoints) ? sel.waypoints.length : 0, sel.fontSize, sel.fontWeight, sel.textAlign, sel.opacity, sel.text ? 1 : 0, sel.text || "", textSize, textBold, state.theme.highlightPalette, state.theme.general, state.theme.drawingTheme, state.theme.graphTheme].join("|");
      if (skip && !propsPanel.hidden) return;
      if (!skip && !propsPanel.hidden && key === propsKey) return;
      propsKey = key;
      propsPanel.hidden = false;
      const palette = drawingHighlightPalette();
      const canvasTheme = drawingCanvasTheme(scene);
      const isShape = isShapeType(sel.type);
      const isConn = sel.type === "arrow" || sel.type === "line";
      const isStroked = isShape || isConn || sel.type === "freehand";
      const typeTitle = sel.type === "rect" ? "Rectangle" : sel.type === "ellipse" ? "Ellipse" : sel.type === "diamond" ? "Diamond"
        : sel.type === "arrow" ? "Arrow" : sel.type === "line" ? "Line" : sel.type === "text" ? "Text"
        : sel.type === "freehand" ? "Pen stroke" : sel.type === "link" ? "Link card" : "Element";
      const act = (fn: any) => (ev: any) => { ev.preventDefault(); ev.stopPropagation(); fn(); wrap.focus({ preventScroll: true }); };
      const section = (title: any, ...children: any[]) =>
        el("div", { class: "drawing-prop-section" }, el("div", { class: "drawing-prop-label" }, title), ...children);
      const swatches = (kind: any, current: any) => {
        const buttons = [];
        if (kind === "fill") {
          const transparentActive = !current || current === "transparent" || current === "none";
          buttons.push(el("button", {
            class: `drawing-prop-swatch drawing-prop-swatch-transparent${transparentActive ? " active" : ""}`,
            type: "button", title: "Transparent fill", "aria-label": "Transparent fill", "data-fill-color": "transparent",
            onmousedown: act(() => applyProp({ fill: "transparent" })),
          }));
        } else {
          const inkActive = !current || current === "default";
          buttons.push(el("button", {
            class: `drawing-prop-swatch${inkActive ? " active" : ""}`, type: "button", title: "Default ink",
            "aria-label": "Default ink", "data-stroke-color": "default",
            style: `background:${resolveDrawingStroke("default", palette, canvasTheme.ink)}`,
            onmousedown: act(() => applyProp({ stroke: "default" })),
          }));
        }
        for (const c of palette) {
          const active = kind === "stroke" ? current === c.id : current === c.id;
          const bg = kind === "stroke" ? resolveDrawingStroke(c.id, palette, canvasTheme.ink) : resolveDrawingFill(c.id, palette, canvasTheme.ink);
          buttons.push(el("button", {
            class: `drawing-prop-swatch${active ? " active" : ""}`, type: "button", title: c.label || c.id,
            "aria-label": c.label || c.id, [`data-${kind}-color`]: c.id,
            style: `background:${bg}`,
            onmousedown: act(() => applyProp(kind === "stroke" ? { stroke: c.id } : { fill: c.id })),
          }));
        }
        return el("div", { class: "drawing-prop-swatches" }, ...buttons);
      };
      const segments = (...buttons: any[]) => el("div", { class: "drawing-prop-seg" }, ...buttons);
      const segBtn = (label: any, active: any, onDown: any, attrs: any = {}, extraClass = "") => el("button", {
        class: `drawing-prop-btn${extraClass ? ` ${extraClass}` : ""}${active ? " active" : ""}`, type: "button",
        title: attrs.title || label, "aria-label": attrs.title || label, ...attrs,
        onmousedown: act(onDown),
      }, label);
      const sections = [];
      sections.push(el("div", { class: "drawing-prop-head" },
        el("span", { class: "drawing-prop-title" }, typeTitle),
        el("button", {
          class: "drawing-prop-close", type: "button", title: "Deselect", "aria-label": "Deselect",
          onmousedown: act(() => { clearSelection(); updateSvg(); }),
        }, el("span", { class: "mi" }, "close")),
        el("button", {
          class: "drawing-prop-close drawing-tool-danger", type: "button", title: "Delete selected (Del)", "aria-label": "Delete selected",
          onmousedown: act(() => deleteSelected()),
        }, el("span", { class: "mi" }, "delete")),
      ));
      sections.push(section("Stroke", swatches("stroke", sel.stroke)));
      if (isShape || sel.type === "link") sections.push(section("Fill", swatches("fill", sel.fill)));
      if (isStroked) {
        const width = Number(sel.strokeWidth) || 2.5;
        sections.push(section("Line width", segments(...DRAWING_STROKE_WIDTHS.map((w: any, i: any) => {
          const nearest = DRAWING_STROKE_WIDTHS.reduce((best: any, cur: any) => Math.abs(cur - width) < Math.abs(best - width) ? cur : best, DRAWING_STROKE_WIDTHS[0]);
          const active = nearest === w;
          return el("button", {
            class: `drawing-prop-btn drawing-width-btn${active ? " active" : ""}`, type: "button",
            title: `${["Thin", "Medium", "Thick"][i]} (${w}px)`, "aria-label": `${["Thin", "Medium", "Thick"][i]} line width`,
            "data-width": String(w), onmousedown: act(() => applyProp({ strokeWidth: w })),
          }, el("span", { class: `drawing-width-line w${i + 1}` }));
        }))));
      }
      if (isStroked) {
        const style = sel.strokeStyle || "solid";
        sections.push(section("Line style", segments(
          segBtn("Solid", style === "solid", () => applyProp({ strokeStyle: "solid" }), { "data-stroke-style": "solid" }),
          segBtn("Dashed", style === "dashed", () => applyProp({ strokeStyle: "dashed" }), { "data-stroke-style": "dashed" }),
          segBtn("Dotted", style === "dotted", () => applyProp({ strokeStyle: "dotted" }), { "data-stroke-style": "dotted" }),
        )));
      }
      if (isShape || isConn) {
        const slop = sel.sloppiness == null ? 1 : Number(sel.sloppiness);
        sections.push(section("Sloppiness", segments(
          segBtn("Clean", slop === 0, () => applyProp({ sloppiness: 0 }), { "data-sloppiness": "0" }),
          segBtn("Sketchy", slop === 1, () => applyProp({ sloppiness: 1 }), { "data-sloppiness": "1" }),
          segBtn("Loose", slop === 2, () => applyProp({ sloppiness: 2 }), { "data-sloppiness": "2" }),
        )));
      }
      if (sel.type === "rect") {
        const rounded = sel.rounded === true;
        sections.push(section("Corners", segments(
          segBtn("Hard", !rounded, () => applyProp({ rounded: false }), { "data-rounded": "false" }),
          segBtn("Rounded", rounded, () => applyProp({ rounded: true }), { "data-rounded": "true" }),
        )));
      }
      if (sel.type === "arrow") {
        const mode = sel.headStart === true && sel.headEnd !== false ? "both" : sel.headEnd === false && sel.headStart !== true ? "none" : "end";
        sections.push(section("Arrowheads", segments(
          segBtn("None", mode === "none", () => applyProp({ headStart: false, headEnd: false }), { "data-arrowheads": "none" }),
          segBtn("End", mode === "end", () => applyProp({ headStart: false, headEnd: true }), { "data-arrowheads": "end" }),
          segBtn("Both", mode === "both", () => applyProp({ headStart: true, headEnd: true }), { "data-arrowheads": "both" }),
        )));
      }
      if (isConn) {
        const route = sel.route || "straight";
        sections.push(section("Routing", segments(
          segBtn("Direct", route === "straight", () => applyProp({ route: "straight" }), { "data-route": "straight" }),
          segBtn("Arched", route === "curved", () => applyProp({ route: "curved" }), { "data-route": "curved" }),
          segBtn("Elbow", route === "orthogonal", () => applyProp({ route: "orthogonal" }), { "data-route": "orthogonal" }),
        )));
        if (route === "orthogonal") {
          const wpCount = Array.isArray(sel.waypoints) ? sel.waypoints.length : 0;
          const elbowControls = [el("div", { class: "drawing-prop-hint" }, "Drag the elbow handles to reshape the route — add more elbows by dragging a segment's midpoint handle.")];
          if (wpCount) {
            elbowControls.push(el("button", {
              class: "small-btn drawing-prop-delete-btn", type: "button", title: "Return to automatic elbow routing",
              onmousedown: act(() => { clearConnectorWaypoints(scene, sel.id); commit(); updateSvg(); }),
            }, el("span", { class: "mi" }, "restart_alt"), "Reset elbows"));
          }
          sections.push(section("Elbows", ...elbowControls));
        }
        if (route === "curved") {
          const archHandle = connectorArchHandle(scene, sel);
          const archControls = [el("div", { class: "drawing-prop-hint", title: `Arch midpoint at ${Math.round(archHandle.x)}, ${Math.round(archHandle.y)}` }, "Drag the arch handle at the middle of the curve to raise, lower or flip the arch to the other side.")];
          if (sel.arch != null) {
            archControls.push(el("button", {
              class: "small-btn drawing-prop-delete-btn", type: "button", title: "Reset arch",
              onmousedown: act(() => { resetConnectorArch(scene, sel.id); commit(); updateSvg(); }),
            }, el("span", { class: "mi" }, "restart_alt"), "Reset arch"));
          }
          sections.push(section("Arch", ...archControls));
        }
        const labelInput = el("input", {
          class: "form-input drawing-prop-label-input", type: "text", value: sel.text || "", placeholder: "Edge label…", "aria-label": "Edge label",
          oninput: (ev: any) => {
            ev.stopPropagation();
            setConnectorText(scene, sel.id, ev.target.value, { fontSize: sel.fontSize || textSize, fontWeight: sel.fontWeight === "bold" ? "bold" : "normal" });
            commit();
            updateSvg({ skipProps: true });
          },
          onblur: () => { updateSvg(); },
        });
        labelInput.addEventListener("keydown", (ev: any) => { if (ev.key === "Enter" || ev.key === "Escape") { ev.preventDefault(); labelInput.blur(); } });
        sections.push(section("Label", labelInput));
      }
      const hasText = sel.type === "text" || isShape || isConn;
      if (hasText) {
        const activeSize = sel.fontSize || textSize;
        const sizeButtons = DRAWING_TEXT_SIZES.map((size: any, i: any) => {
          const nearest = DRAWING_TEXT_SIZES.reduce((best: any, cur: any) => Math.abs(cur - activeSize) < Math.abs(best - activeSize) ? cur : best, DRAWING_TEXT_SIZES[0]);
          return segBtn(["S", "M", "L"][i], nearest === size, () => applyTextSize(size), { "data-text-size": String(size), title: `Text size ${["S", "M", "L"][i]}` });
        });
        const boldActive = sel.fontWeight === "bold" || (sel.type === "text" && sel.fontWeight === "bold") || (!sel.text && textBold);
        sizeButtons.push(el("button", {
          class: `drawing-prop-btn drawing-bold-btn${boldActive ? " active" : ""}`, type: "button", title: "Bold text", "aria-label": "Bold text",
          onmousedown: act(() => applyTextBold(!boldActive)),
        }, "B"));
        sections.push(section("Text size", segments(...sizeButtons)));
      }
      if (isShape) {
        const align = normalizeTextAlign(sel.textAlign);
        sections.push(section("Text alignment", segments(
          el("button", { class: `drawing-prop-btn drawing-prop-align${align === "left" ? " active" : ""}`, type: "button", title: "Align left", "aria-label": "Align left", "data-text-align": "left", onmousedown: act(() => applyShapeAlign("left")) }, el("span", { class: "mi" }, "format_align_left")),
          el("button", { class: `drawing-prop-btn drawing-prop-align${align === "center" ? " active" : ""}`, type: "button", title: "Align center", "aria-label": "Align center", "data-text-align": "center", onmousedown: act(() => applyShapeAlign("center")) }, el("span", { class: "mi" }, "format_align_center")),
          el("button", { class: `drawing-prop-btn drawing-prop-align${align === "right" ? " active" : ""}`, type: "button", title: "Align right", "aria-label": "Align right", "data-text-align": "right", onmousedown: act(() => applyShapeAlign("right")) }, el("span", { class: "mi" }, "format_align_right")),
        )));
      }
      const op = Math.round((sel.opacity == null ? 1 : Number(sel.opacity)) * 100);
      const opValue = el("span", { class: "drawing-prop-value" }, `${op}%`);
      const range = el("input", {
        class: "drawing-prop-range", type: "range", min: "0", max: "100", step: "5", value: String(op),
        title: "Opacity", "aria-label": "Opacity",
        oninput: (ev: any) => {
          ev.stopPropagation();
          const pct = Number(ev.target.value);
          opValue.textContent = `${pct}%`;
          const value = normalizeOpacity(pct / 100);
          if (value === 1) delete sel.opacity; else sel.opacity = value;
          commit();
          updateSvg({ skipProps: true });
        },
        onchange: () => { updateSvg(); wrap.focus({ preventScroll: true }); },
      });
      sections.push(section("Opacity", el("div", { class: "drawing-prop-range-row" }, range, opValue)));
      sections.push(el("button", {
        class: "small-btn drawing-prop-delete-btn", type: "button", title: "Delete selected (Del)",
        onmousedown: act(() => deleteSelected()),
      }, el("span", { class: "mi" }, "delete"), "Delete element"));
      propsPanel.replaceChildren(...sections);
    }
    function isInlineCropView() {
      return preview && !!scene.crop;
    }

    function updateSvg(opts: any = {}) {
      if (wheelSyncTimer) { clearTimeout(wheelSyncTimer); wheelSyncTimer = null; }
      syncSelectionVars();
      const canvasTheme = drawingCanvasTheme(scene);
      wrap.style.setProperty("--drawing-bg", canvasTheme.background);
      wrap.style.setProperty("--drawing-ink", canvasTheme.ink);
      const cropPreview = isInlineCropView();
      const shownView = cropPreview ? scene.crop : preview ? DRAWING_DEFAULT_VIEW : view;
      const cropGuide = !ro && scene.crop && (isFocused || tool === "crop") ? scene.crop : null;
      if (cropPreview) {
        const aspect = Math.max(0.4, Math.min(3, scene.crop.w / Math.max(1, scene.crop.h)));
        canvas.style.aspectRatio = String(aspect);
        canvas.classList.add("drawing-cropped");
      } else {
        canvas.style.aspectRatio = "";
        canvas.classList.remove("drawing-cropped");
      }
      svgHost.innerHTML = renderDrawingSvg(scene, {
        view: shownView,
        selectedId: ro ? null : selectedId,
        selectedIds: ro ? [] : [...selectedIds],
        palette: drawingHighlightPalette(),
        background: canvasTheme.background,
        ink: canvasTheme.ink,
        cropFrame: cropGuide,
        resolveLink: drawingLinkResolver(),
      });
      block.__drawingView = view;
      block.__drawingSelected = selectedId;
      block.__drawingSelectedIds = [...selectedIds];
      block.__drawingTool = tool;
      updateToolbar();
      renderDrawingProps(opts.skipProps === true);
    }

    function scheduleViewSync() {
      if (wheelSyncTimer) clearTimeout(wheelSyncTimer);
      wheelSyncTimer = setTimeout(() => {
        wheelSyncTimer = null;
        if (!wrap.isConnected) return;
        view.x = Math.round(view.x * 10) / 10;
        view.y = Math.round(view.y * 10) / 10;
        view.w = Math.round(view.w * 10) / 10;
        view.h = Math.round(view.h * 10) / 10;
        updateSvg();
      }, 110);
    }

    function commit() {
      block.text = serializeDrawingBlock(scene);
      blocksCommit();
    }

    function setTool(next: any) {
      tool = next;
      if (next !== "select") clearSelection();
      updateSvg();
    }

    function fitDrawingText(el: any) {
      if (!el || el.type !== "text") return;
      const fs = Number(el.fontSize) || 18;
      const lines = String(el.text ?? "").split("\n");
      const longest = Math.max(1, ...lines.map((l: any) => l.length));
      el.w = Math.max(40, longest * fs * 0.58 + 8);
      el.h = Math.max(fs * 1.25, lines.length * fs * 1.3 + 4);
    }

    function closeDrawingContextMenu() {
      const menu = drawingContextMenu;
      if (!menu) return;
      drawingContextMenu = null;
      menu.remove();
      menu.__backdrop?.remove();
      menu.__cleanup?.();
    }

    function openDrawingContextMenu(ev: any) {
      closeDrawingContextMenu();
      const pt = worldPoint(ev);
      let hitId = elementIdFromTarget(ev.target);
      if (!hitId) {
        const fallback = hitTest(scene, pt.x, pt.y, 11 / Math.max(0.05, svgScale()));
        if (fallback) hitId = fallback.id;
      }
      if (!hitId) return;
      if (!selectedIds.has(hitId)) {
        selectOnly(hitId);
        updateSvg();
      }
      const ids = [...selectedIds];
      if (!ids.length) return;
      wrap.focus({ preventScroll: true });
      const menu = el("div", {
        class: "drawing-context-menu",
        role: "menu",
        "aria-label": "Drawing element actions",
        style: `left:${Math.round(ev.clientX)}px; top:${Math.round(ev.clientY)}px`,
      }, el("div", { class: "drawing-context-head" }, ids.length > 1 ? "Arrange selection" : "Arrange"));
      const arrangeItem = (label: any, icon: any, action: any) => menu.append(el("button", {
        class: "drawing-context-item",
        type: "button",
        role: "menuitem",
        "data-arrange": action,
        onmousedown: (e: any) => {
          e.preventDefault();
          e.stopPropagation();
          const moved = arrangeElements(scene, [...selectedIds], action);
          closeDrawingContextMenu();
          if (moved) {
            commit();
            updateSvg();
          }
          wrap.focus({ preventScroll: true });
        },
      }, el("span", { class: "mi" }, icon), el("span", {}, label)));
      arrangeItem("Bring to Front", "stack-front", "front");
      arrangeItem("Bring Forward", "stack-forward", "forward");
      arrangeItem("Send Backward", "stack-backward", "backward");
      arrangeItem("Send to Back", "stack-back", "back");
      menu.append(
        el("div", { class: "menu-sep" }),
        el("button", {
          class: "drawing-context-item drawing-context-danger",
          type: "button", role: "menuitem", "data-action": "delete",
          title: "Delete selected (Del)", "aria-label": "Delete selected",
          onmousedown: (e: any) => {
            e.preventDefault();
            e.stopPropagation();
            closeDrawingContextMenu();
            deleteSelected();
            wrap.focus({ preventScroll: true });
          },
        }, el("span", { class: "mi" }, "trash"), el("span", {}, "Delete")),
      );
      const backdrop = el("div", {
        class: "drawing-context-backdrop",
        "aria-hidden": "true",
        onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); closeDrawingContextMenu(); },
        oncontextmenu: (e: any) => { e.preventDefault(); e.stopPropagation(); closeDrawingContextMenu(); },
      });
      menu.__backdrop = backdrop;
      document.body.append(backdrop, menu);
      drawingContextMenu = menu;
      requestAnimationFrame(() => {
        if (!menu.isConnected) return;
        const r = menu.getBoundingClientRect();
        if (r.right > window.innerWidth - 8) menu.style.left = `${Math.max(8, window.innerWidth - r.width - 8)}px`;
        if (r.bottom > window.innerHeight - 8) menu.style.top = `${Math.max(8, window.innerHeight - r.height - 8)}px`;
      });
      const onDown = (e: any) => {
        if (!menu.isConnected || !wrap.isConnected || !backdrop.isConnected) { closeDrawingContextMenu(); return; }
        if (e.target instanceof Node && menu.contains(e.target)) return;
        closeDrawingContextMenu();
      };
      const onKey = (e: any) => {
        if (e.key !== "Escape") return;
        e.preventDefault();
        e.stopPropagation();
        closeDrawingContextMenu();
        wrap.focus({ preventScroll: true });
      };
      const onResize = () => closeDrawingContextMenu();
      const onScroll = () => closeDrawingContextMenu();
      setTimeout(() => {
        if (drawingContextMenu !== menu) return;
        window.addEventListener("pointerdown", onDown, true);
        window.addEventListener("mousedown", onDown, true);
        document.addEventListener("keydown", onKey, true);
        window.addEventListener("blur", onResize);
        window.addEventListener("resize", onResize);
        window.addEventListener("scroll", onScroll, true);
      }, 0);
      menu.__cleanup = () => {
        window.removeEventListener("pointerdown", onDown, true);
        window.removeEventListener("mousedown", onDown, true);
        document.removeEventListener("keydown", onKey, true);
        window.removeEventListener("blur", onResize);
        window.removeEventListener("resize", onResize);
        window.removeEventListener("scroll", onScroll, true);
      };
    }

    function deleteSelected() {
      if (ro || !selectedIds.size) return;
      const ids = [...selectedIds];
      let changed = false;
      for (const id of ids) {
        if (getElement(scene, id) && deleteDrawingElement(scene, id)) changed = true;
      }
      clearSelection();
      if (changed) commit();
      updateSvg();
    }

    function exportDrawingSvg(sceneArg: any) {
      const canvasTheme = drawingCanvasTheme(sceneArg);
      const svg = renderDrawingSvg(sceneArg, { exportMode: true, palette: drawingHighlightPalette(), background: canvasTheme.background, ink: canvasTheme.ink, resolveLink: drawingLinkResolver() });
      const pageTitle = state.selection.kind === "page" && state.selection.data ? (state.selection.data.title || "drawing") : "drawing";
      const safeName = String(pageTitle).replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "drawing";
      try {
        const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = el("a", { href: url, download: `${safeName}.svg` });
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        showToast("SVG exported");
      } catch {
        showToast("Could not export SVG");
      }
    }

    function worldPoint(ev: any) {
      const svg = svgHost.querySelector("svg");
      if (!svg) return { x: 0, y: 0 };
      try {
        if (svg.createSVGPoint && svg.getScreenCTM) {
          const pt = svg.createSVGPoint();
          pt.x = ev.clientX; pt.y = ev.clientY;
          const ctm = svg.getScreenCTM();
          if (ctm) { const p = pt.matrixTransform(ctm.inverse()); return { x: p.x, y: p.y }; }
        }
      } catch { /* fall through to rect math */ }
      const r = svg.getBoundingClientRect();
      return {
        x: view.x + ((ev.clientX - r.left) / Math.max(1, r.width)) * view.w,
        y: view.y + ((ev.clientY - r.top) / Math.max(1, r.height)) * view.h,
      };
    }

    function screenPointForWorld(x: any, y: any) {
      const svg = svgHost.querySelector("svg");
      if (!svg) return null;
      try {
        if (svg.createSVGPoint && svg.getScreenCTM) {
          const pt = svg.createSVGPoint();
          pt.x = x; pt.y = y;
          const ctm = svg.getScreenCTM();
          if (ctm) {
            const p = pt.matrixTransform(ctm);
            const cRect = canvas.getBoundingClientRect();
            return { left: p.x - cRect.left, top: p.y - cRect.top, scale: Math.hypot(ctm.a, ctm.b) || 1 };
          }
        }
      } catch { /* fall through */ }
      return null;
    }

    function svgScale() {
      const svg = svgHost.querySelector("svg");
      try {
        const ctm = svg && svg.getScreenCTM ? svg.getScreenCTM() : null;
        if (ctm) return Math.hypot(ctm.a, ctm.b) || 1;
      } catch { /* ignore */ }
      return 1;
    }

    function startPointerDrag(ev: any, handlers: any) {
      if (ev.button !== 0) return false;
      ev.preventDefault();
      ev.stopPropagation();
      const move = (me: any) => handlers.move?.(me);
      const finish = (me: any) => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", finish);
        window.removeEventListener("pointercancel", finish);
        drag = null;
        handlers.end?.(me);
      };
      drag = { move, finish };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", finish);
      window.addEventListener("pointercancel", finish);
      return true;
    }

    function refreshFreehandBounds(el: any) {
      const pts = el.points || [];
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const p of pts) {
        if (p[0] < minX) minX = p[0];
        if (p[1] < minY) minY = p[1];
        if (p[0] > maxX) maxX = p[0];
        if (p[1] > maxY) maxY = p[1];
      }
      if (!Number.isFinite(minX)) return;
      el.x = minX; el.y = minY; el.w = Math.max(0, maxX - minX); el.h = Math.max(0, maxY - minY);
    }

    function editTextElement(textEl: any, isNew: any = false) {
      const svg = svgHost.querySelector("svg");
      if (!svg || ro || canvas.querySelector(".drawing-text-input")) return;
      const sRect = svg.getBoundingClientRect();
      const cRect = canvas.getBoundingClientRect();
      const sp = screenPointForWorld(textEl.x, textEl.y);
      const left = sp ? sp.left : sRect.left - cRect.left + ((textEl.x - view.x) / view.w) * sRect.width;
      const top = sp ? sp.top : sRect.top - cRect.top + ((textEl.y - view.y) / view.h) * sRect.height;
      const screenScale = sp ? sp.scale : sRect.width / view.w;
      const ta = el("textarea", { class: "drawing-text-input", rows: "1", placeholder: "Text…" });
      ta.value = textEl.text === "Text" && isNew ? "" : (textEl.text || "");
      const width = Math.max(160, Math.min(canvas.clientWidth - 16, Math.max(textEl.w, 180) * screenScale));
      ta.style.left = `${Math.max(4, Math.min(canvas.clientWidth - 164, left))}px`;
      ta.style.top = `${Math.max(4, top)}px`;
      ta.style.width = `${width}px`;
      ta.style.fontSize = `${Math.max(12, Math.min(40, (textEl.fontSize || 18) * screenScale))}px`;
      ta.style.fontWeight = textEl.fontWeight === "bold" ? "700" : "400";
      let done = false;
      const finish = (save: any) => {
        if (done) return;
        done = true;
        const text = ta.value.replace(/\s+$/g, "");
        ta.remove();
        if (!save || !text.trim()) {
          if (isNew || !String(textEl.text || "").trim()) deleteDrawingElement(scene, textEl.id);
          else { textEl.text = text; fitDrawingText(textEl); }
          if (selectedIds.has(textEl.id) && !getElement(scene, textEl.id)) selectedIds.delete(textEl.id);
        } else {
          textEl.text = text;
          fitDrawingText(textEl);
        }
        commit();
        updateSvg();
        wrap.focus({ preventScroll: true });
      };
      ta.addEventListener("keydown", (ev: any) => {
        if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); finish(false); return; }
        if (ev.key === "Enter" && !ev.shiftKey) { ev.preventDefault(); ev.stopPropagation(); finish(true); return; }
        ev.stopPropagation();
      });
      ta.addEventListener("blur", () => finish(true));
      ta.addEventListener("input", () => {
        const lines = ta.value.split("\n").length;
        ta.rows = Math.max(1, Math.min(6, lines));
      });
      canvas.append(ta);
      requestAnimationFrame(() => { ta.focus(); ta.select(); });
    }

    function positionShapeTextInput(ta: any, shapeEl: any) {
      const svg = svgHost.querySelector("svg");
      if (!svg) return;
      const sp = screenPointForWorld(shapeEl.x, shapeEl.y);
      const cRect = canvas.getBoundingClientRect();
      const sRect = svg.getBoundingClientRect();
      const screenScale = sp ? sp.scale : sRect.width / view.w;
      const left = sp ? sp.left : sRect.left - cRect.left + ((shapeEl.x - view.x) / view.w) * sRect.width;
      const top = sp ? sp.top : sRect.top - cRect.top + ((shapeEl.y - view.y) / view.h) * sRect.height;
      const layout = shapeTextLayout(shapeEl);
      const textTop = Math.max(layout.padding, (shapeEl.h - layout.textHeight) / 2);
      const sidePad = Math.max(4, (shapeEl.w - layout.maxWidth) / 2);
      ta.style.left = `${left}px`;
      ta.style.top = `${top}px`;
      ta.style.width = `${Math.max(24, shapeEl.w * screenScale)}px`;
      ta.style.height = `${Math.max(24, shapeEl.h * screenScale)}px`;
      ta.style.padding = `${textTop * screenScale}px ${sidePad * screenScale}px 0px ${sidePad * screenScale}px`;
      ta.style.fontSize = `${Math.max(8, (shapeEl.fontSize || textSize) * screenScale)}px`;
      ta.style.lineHeight = `${Math.max(8, layout.lineHeight * screenScale)}px`;
      ta.style.fontFamily = "'Architects Daughter', 'Segoe Print', 'Comic Sans MS', cursive";
      ta.style.fontWeight = shapeEl.fontWeight === "bold" ? "700" : "400";
      ta.style.textAlign = normalizeTextAlign(shapeEl.textAlign);
      ta.style.transformOrigin = "center center";
      ta.style.transform = shapeEl.rotation ? `rotate(${shapeEl.rotation}deg)` : "none";
    }

    function editShapeText(shapeEl: any) {
      const svg = svgHost.querySelector("svg");
      if (!svg || ro || !isShapeType(shapeEl.type) || canvas.querySelector(".drawing-text-input")) return;
      const ta = el("textarea", { class: "drawing-text-input drawing-shape-text-input", rows: "1", placeholder: "Text inside shape…", spellcheck: "false" });
      ta.value = shapeEl.text || "";
      const orig = { text: shapeEl.text, fontSize: shapeEl.fontSize, fontWeight: shapeEl.fontWeight, textAlign: shapeEl.textAlign, h: shapeEl.h };
      let done = false;
      const finish = (save: any) => {
        if (done) return;
        done = true;
        const value = ta.value.replace(/\s+$/g, "");
        ta.remove();
        if (save) {
          if (value.trim()) {
            setShapeText(scene, shapeEl.id, value, { fontSize: shapeEl.fontSize || textSize, fontWeight: shapeEl.fontWeight === "bold" ? "bold" : "normal" });
          } else {
            delete shapeEl.text; delete shapeEl.fontSize; delete shapeEl.fontWeight;
          }
        } else {
          if (orig.text != null) shapeEl.text = orig.text; else delete shapeEl.text;
          if (orig.fontSize != null) shapeEl.fontSize = orig.fontSize; else delete shapeEl.fontSize;
          if (orig.fontWeight != null) shapeEl.fontWeight = orig.fontWeight; else delete shapeEl.fontWeight;
          if (orig.textAlign != null) shapeEl.textAlign = orig.textAlign; else delete shapeEl.textAlign;
          shapeEl.h = orig.h;
        }
        commit();
        updateSvg();
        wrap.focus({ preventScroll: true });
      };
      ta.addEventListener("input", () => {
        shapeEl.text = ta.value;
        if (!shapeEl.fontSize) shapeEl.fontSize = textSize;
        if (textBold) shapeEl.fontWeight = "bold";
        fitShapeText(shapeEl);
        positionShapeTextInput(ta, shapeEl);
        commit();
        updateSvg();
      });
      ta.addEventListener("keydown", (ev: any) => {
        if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); finish(false); return; }
        if (ev.key === "Enter" && !ev.shiftKey) { ev.preventDefault(); ev.stopPropagation(); finish(true); return; }
        ev.stopPropagation();
      });
      ta.addEventListener("blur", () => finish(true));
      canvas.append(ta);
      positionShapeTextInput(ta, shapeEl);
      requestAnimationFrame(() => { ta.focus(); ta.select(); });
    }

    function positionConnectorTextInput(ta: any, connEl: any) {
      const mid = connectorTextMidpoint(scene, connEl);
      const svg = svgHost.querySelector("svg");
      if (!svg) return;
      const sp = screenPointForWorld(mid.x, mid.y);
      const cRect = canvas.getBoundingClientRect();
      const sRect = svg.getBoundingClientRect();
      const screenScale = sp ? sp.scale : sRect.width / view.w;
      const left = sp ? sp.left : sRect.left - cRect.left + ((mid.x - view.x) / view.w) * sRect.width;
      const top = sp ? sp.top : sRect.top - cRect.top + ((mid.y - view.y) / view.h) * sRect.height;
      const fs = connEl.fontSize || textSize;
      const width = Math.max(110, Math.min(Math.max(120, canvas.clientWidth - 16), 220 * screenScale));
      ta.style.left = `${Math.max(4, Math.min(Math.max(4, canvas.clientWidth - width - 4), left - width / 2))}px`;
      ta.style.top = `${Math.max(4, top - fs * screenScale * 0.72)}px`;
      ta.style.width = `${width}px`;
      ta.style.fontSize = `${Math.max(10, fs * screenScale)}px`;
      ta.style.lineHeight = `${Math.max(12, fs * screenScale * 1.22)}px`;
      ta.style.fontWeight = connEl.fontWeight === "bold" ? "700" : "400";
      ta.style.textAlign = "center";
    }

    function editConnectorText(connEl: any) {
      if (!connEl || ro || (connEl.type !== "arrow" && connEl.type !== "line") || canvas.querySelector(".drawing-text-input")) return;
      const svg = svgHost.querySelector("svg");
      if (!svg) return;
      const ta = el("textarea", { class: "drawing-text-input drawing-connector-text-input", rows: "1", placeholder: "Edge label…", spellcheck: "false" });
      ta.value = connEl.text || "";
      const orig = { text: connEl.text, fontSize: connEl.fontSize, fontWeight: connEl.fontWeight };
      let done = false;
      const finish = (save: any) => {
        if (done) return;
        done = true;
        const value = ta.value.replace(/\s+$/g, "");
        ta.remove();
        if (save) {
          setConnectorText(scene, connEl.id, value, { fontSize: connEl.fontSize || textSize, fontWeight: connEl.fontWeight === "bold" ? "bold" : "normal" });
        } else {
          if (orig.text != null) connEl.text = orig.text; else delete connEl.text;
          if (orig.fontSize != null) connEl.fontSize = orig.fontSize; else delete connEl.fontSize;
          if (orig.fontWeight != null) connEl.fontWeight = orig.fontWeight; else delete connEl.fontWeight;
        }
        commit();
        updateSvg();
        wrap.focus({ preventScroll: true });
      };
      ta.addEventListener("input", () => {
        const lines = Math.max(1, Math.min(4, ta.value.split("\n").length));
        ta.rows = lines;
        setConnectorText(scene, connEl.id, ta.value, { fontSize: connEl.fontSize || textSize, fontWeight: connEl.fontWeight === "bold" ? "bold" : "normal" });
        positionConnectorTextInput(ta, connEl);
        commit();
        updateSvg({ skipProps: true });
      });
      ta.addEventListener("keydown", (ev: any) => {
        if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); finish(false); return; }
        if (ev.key === "Enter" && !ev.shiftKey) { ev.preventDefault(); ev.stopPropagation(); finish(true); return; }
        ev.stopPropagation();
      });
      ta.addEventListener("blur", () => finish(true));
      canvas.append(ta);
      positionConnectorTextInput(ta, connEl);
      requestAnimationFrame(() => { ta.focus(); ta.select(); });
    }

    function beginTextAt(point: any) {
      if (ro) return;
      const pos = scene.snap ? snapPointToGrid(point.x, point.y) : point;
      const textEl = addText(scene, { x: pos.x, y: pos.y, text: "", fontSize: textSize, fontWeight: textBold ? "bold" : "normal" });
      selectOnly(textEl.id);
      updateSvg();
      editTextElement(textEl, true);
    }

    function elementIdFromTarget(target: any) {
      const g = target && target.closest ? target.closest("[data-element-id]") : null;
      return g ? g.getAttribute("data-element-id") : null;
    }

    function targetAt(point: any, excludeId: any = null) {
      const el = hitTest(scene, point.x, point.y, 14 / Math.max(0.05, svgScale()));
      if (!el || el.id === excludeId || el.type === "arrow" || el.type === "line") return null;
      return el;
    }

    function openLinkElement(el: any) {
      if (!el || el.type !== "link") return;
      openElement(el.kind === "database" ? "database" : "page", el.target);
    }

    function onCanvasPointerDown(ev: any) {
      const target = ev.target;
      if (preview) {
        const hitId = elementIdFromTarget(target);
        const hitEl = hitId ? getElement(scene, hitId) : null;
        if (hitEl && hitEl.type === "link") openLinkElement(hitEl);
        return;
      }
      if (ev.button === 2 || (ev.button === 0 && ev.ctrlKey && platform === "darwin")) return;
      wrap.focus({ preventScroll: true });
      setZoomMenuOpen(false);
      setOptionsMenuOpen(false);
      const svg = svgHost.querySelector("svg");
      if (!svg) return;
      // Pan: Hand tool, temporary Space+drag, middle button or Alt-drag, in
      // every mode. Use the pointer delta from the drag start and update the
      // viewBox directly so re-rendering/rounding the SVG each frame cannot feed
      // back into the pan and make the drawing shake.
      if (tool === "hand" || ev.button === 1 || ev.altKey || spaceHeld) {
        if (isInlineCropView()) return;
        const startClient = { x: ev.clientX, y: ev.clientY };
        const startView = { x: view.x, y: view.y };
        const panScale = Math.max(0.0001, svgScale());
        if (tool === "hand" || spaceHeld) wrap.classList.add("drawing-panning");
        startPointerDrag(ev, {
          move: (me: any) => {
            view.x = startView.x - (me.clientX - startClient.x) / panScale;
            view.y = startView.y - (me.clientY - startClient.y) / panScale;
            svg.setAttribute("viewBox", `${view.x} ${view.y} ${view.w} ${view.h}`);
          },
          end: () => {
            view.x = Math.round(view.x * 10) / 10;
            view.y = Math.round(view.y * 10) / 10;
            wrap.classList.remove("drawing-panning");
            updateSvg();
          },
        });
        return;
      }
      const pt = worldPoint(ev);
      let hitId = elementIdFromTarget(target);
      if (!hitId && tool === "select") {
        const fallback = hitTest(scene, pt.x, pt.y, 11 / Math.max(0.05, svgScale()));
        if (fallback) hitId = fallback.id;
      }
      if (ro) {
        const hitEl = hitId ? getElement(scene, hitId) : null;
        if (hitEl && hitEl.type === "link") openLinkElement(hitEl);
        return;
      }
      if (tool === "crop") {
        const startWorld = pt;
        let currentWorld = startWorld;
        const draftEl = el("div", { class: "drawing-crop-draft", "data-crop-draft": "1" });
        const placeDraft = () => {
          const a = screenPointForWorld(startWorld.x, startWorld.y);
          const b = screenPointForWorld(currentWorld.x, currentWorld.y);
          if (!a || !b) return;
          draftEl.style.left = `${Math.min(a.left, b.left)}px`;
          draftEl.style.top = `${Math.min(a.top, b.top)}px`;
          draftEl.style.width = `${Math.abs(b.left - a.left)}px`;
          draftEl.style.height = `${Math.abs(b.top - a.top)}px`;
        };
        canvas.append(draftEl);
        placeDraft();
        startPointerDrag(ev, {
          move: (me: any) => {
            currentWorld = worldPoint(me);
            placeDraft();
          },
          end: () => {
            draftEl.remove();
            const x = Math.min(startWorld.x, currentWorld.x);
            const y = Math.min(startWorld.y, currentWorld.y);
            const w = Math.abs(currentWorld.x - startWorld.x);
            const h = Math.abs(currentWorld.y - startWorld.y);
            if (w >= 8 && h >= 8) {
              setDrawingCrop(scene, { x, y, w, h });
              commit();
              tool = "select";
            }
            updateSvg();
          },
        });
        return;
      }
      const endpointEl = target && target.closest ? target.closest("[data-endpoint]") : null;
      if (endpointEl) {
        const which = endpointEl.getAttribute("data-endpoint");
        const endpoint = which === "start" ? "from" : which === "end" ? "to" : null;
        const conn = selectedId ? getElement(scene, selectedId) : null;
        if (!conn || (conn.type !== "arrow" && conn.type !== "line") || !endpoint) return;
        startPointerDrag(ev, {
          move: (me: any) => {
            const raw = worldPoint(me);
            const p = scene.snap ? snapPointToGrid(raw.x, raw.y) : raw;
            const targetEl = targetAt(raw, conn.id);
            setConnectorEndpoint(scene, conn.id, endpoint, targetEl ? { id: targetEl.id, side: "auto" } : { x: p.x, y: p.y });
            updateSvg();
          },
          end: () => { commit(); updateSvg(); },
        });
        return;
      }
      const archEl = target && target.closest ? target.closest("[data-arch]") : null;
      if (archEl) {
        const conn = selectedId ? getElement(scene, selectedId) : null;
        if (!conn || (conn.type !== "arrow" && conn.type !== "line") || (conn.route || "straight") !== "curved") return;
        startPointerDrag(ev, {
          move: (me: any) => {
            const raw = worldPoint(me);
            const p = scene.snap ? snapPointToGrid(raw.x, raw.y) : raw;
            setConnectorArchFromPoint(scene, conn.id, p);
            updateSvg();
          },
          end: () => { commit(); updateSvg(); },
        });
        return;
      }
      const elbowEl = target && target.closest ? target.closest("[data-elbow]") : null;
      if (elbowEl) {
        const idx = Number(elbowEl.getAttribute("data-elbow"));
        const conn = selectedId ? getElement(scene, selectedId) : null;
        if (!conn || (conn.type !== "arrow" && conn.type !== "line") || !Number.isInteger(idx)) return;
        const wp = ensureConnectorWaypoints(scene, conn.id);
        if (!wp || idx < 0 || idx >= wp.length) return;
        startPointerDrag(ev, {
          move: (me: any) => {
            const raw = worldPoint(me);
            const p = scene.snap ? snapPointToGrid(raw.x, raw.y) : raw;
            setConnectorWaypoint(scene, conn.id, idx, { x: p.x, y: p.y });
            updateSvg();
          },
          end: () => { commit(); updateSvg(); },
        });
        return;
      }
      const addElbowEl = target && target.closest ? target.closest("[data-add-elbow]") : null;
      if (addElbowEl) {
        const segIdx = Number(addElbowEl.getAttribute("data-add-elbow"));
        const conn = selectedId ? getElement(scene, selectedId) : null;
        if (!conn || (conn.type !== "arrow" && conn.type !== "line") || !Number.isInteger(segIdx)) return;
        const pts = connectorPoints(scene, conn);
        const a = pts[segIdx], b = pts[segIdx + 1];
        if (!a || !b) return;
        ensureConnectorWaypoints(scene, conn.id);
        const mid = { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 };
        const inserted = insertConnectorWaypoint(scene, conn.id, segIdx, mid);
        if (inserted < 0) return;
        startPointerDrag(ev, {
          move: (me: any) => {
            const raw = worldPoint(me);
            const p = scene.snap ? snapPointToGrid(raw.x, raw.y) : raw;
            setConnectorWaypoint(scene, conn.id, inserted, { x: p.x, y: p.y });
            updateSvg();
          },
          end: () => { commit(); updateSvg(); },
        });
        return;
      }
      const rotateEl = target && target.closest ? target.closest("[data-rotate]") : null;
      if (rotateEl) {
        const el = selectedId ? getElement(scene, selectedId) : null;
        if (!el || el.type === "arrow" || el.type === "line") return;
        const b = elementBounds(scene, el);
        const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
        startPointerDrag(ev, {
          move: (me: any) => {
            const p = worldPoint(me);
            let deg = Math.atan2(p.y - cy, p.x - cx) * 180 / Math.PI + 90;
            if (me.shiftKey) deg = Math.round(deg / 15) * 15;
            setRotation(scene, el.id, deg);
            updateSvg();
          },
          end: () => { commit(); },
        });
        return;
      }
      const handleEl = target && target.closest ? target.closest("[data-handle]") : null;
      if (handleEl) {
        const handle = handleEl.getAttribute("data-handle");
        const el = selectedId ? getElement(scene, selectedId) : null;
        if (!el || el.type === "arrow" || el.type === "line") return;
        const start = {
          x: el.x, y: el.y, w: el.w, h: el.h, rotation: el.rotation || 0,
          ...(el.type === "freehand" ? { points: (el.points || []).map((pt: any) => [...pt]) } : {}),
        };
        startPointerDrag(ev, {
          move: (me: any) => {
            const raw = worldPoint(me);
            const p = scene.snap && (isShapeType(el.type) || el.type === "text") ? snapPointToGrid(raw.x, raw.y) : raw;
            resizeElementFromHandle(scene, el.id, handle, p, start);
            updateSvg();
          },
          end: () => { commit(); },
        });
        return;
      }
      if (tool === "rect" || tool === "ellipse" || tool === "diamond") {
        const start = scene.snap ? snapPointToGrid(pt.x, pt.y) : { x: pt.x, y: pt.y };
        const shape: any = addShape(scene, tool, { x: start.x, y: start.y, w: 2, h: 2 });
        selectOnly(shape.id);
        updateSvg();
        startPointerDrag(ev, {
          move: (me: any) => {
            const raw = worldPoint(me);
            const p = scene.snap ? snapPointToGrid(raw.x, raw.y) : raw;
            const x = Math.min(start.x, p.x), y = Math.min(start.y, p.y);
            const w = Math.max(2, Math.abs(p.x - start.x)), h = Math.max(2, Math.abs(p.y - start.y));
            resizeElement(scene, shape.id, { x, y, w, h });
            updateSvg();
          },
          end: () => {
            if (shape.w < 8 || shape.h < 8) resizeElement(scene, shape.id, { x: start.x - 60, y: start.y - 40, w: 120, h: 80 });
            commit();
            tool = "select";
            updateSvg();
          },
        });
        return;
      }
      if (tool === "arrow" || tool === "line") {
        const startEl = targetAt(pt);
        const startPt = scene.snap ? snapPointToGrid(pt.x, pt.y) : { x: pt.x, y: pt.y };
        const connector: any = tool === "line"
          ? addLine(scene, {
              from: startEl ? { id: startEl.id, side: "auto" } : { x: startPt.x, y: startPt.y },
              to: { x: startPt.x, y: startPt.y },
            })
          : addArrow(scene, {
              from: startEl ? { id: startEl.id, side: "auto" } : { x: startPt.x, y: startPt.y },
              to: { x: startPt.x, y: startPt.y },
            });
        selectOnly(connector.id);
        updateSvg();
        startPointerDrag(ev, {
          move: (me: any) => {
            const raw = worldPoint(me);
            const endEl = targetAt(raw, startEl ? startEl.id : null);
            const endPt = scene.snap ? snapPointToGrid(raw.x, raw.y) : raw;
            connector.to = endEl ? { id: endEl.id, side: "auto" } : { x: endPt.x, y: endPt.y };
            updateSvg();
          },
          end: () => {
            if (!startEl && !connector.to?.id && connector.to?.x != null && Math.hypot(connector.to.x - startPt.x, connector.to.y - startPt.y) < 8) {
              deleteDrawingElement(scene, connector.id);
              clearSelection();
            }
            commit();
            tool = "select";
            updateSvg();
          },
        });
        return;
      }
      if (tool === "text") {
        beginTextAt(pt);
        return;
      }
      if (tool === "freehand") {
        clearSelection();
        const stroke: any = addFreehand(scene, { points: [[pt.x, pt.y]], strokeWidth: 2.5 });
        updateSvg();
        startPointerDrag(ev, {
          move: (me: any) => {
            const p = worldPoint(me);
            const last = stroke.points[stroke.points.length - 1];
            if (!last || Math.hypot(p.x - last[0], p.y - last[1]) >= 1.5) {
              stroke.points.push([p.x, p.y]);
              refreshFreehandBounds(stroke);
              updateSvg();
            }
          },
          end: () => { commit(); },
        });
        return;
      }
      if (tool === "link") {
        openDrawingLinkPicker(pt, (entry: any, point: any) => {
          const link = addLink(scene, {
            x: point.x - 95, y: point.y - 29, w: 190, h: 58,
            kind: entry.kind === "database" ? "database" : "page",
            target: entry.id,
            label: entry.title || entry.name || entry.id,
          });
          selectOnly(link.id);
          commit();
          tool = "select";
          updateSvg();
          wrap.focus({ preventScroll: true });
        });
        return;
      }
      // Select tool: click element to select/move, Shift-click toggles it in the
      // selection, and dragging on empty canvas draws a marquee selection square.
      if (hitId) {
        const hitEl = getElement(scene, hitId);
        if (!hitEl) return;
        const now = performance.now ? performance.now() : Date.now();
        const isDouble = lastElementClick.id === hitEl.id && now - lastElementClick.time < 480;
        if (isDouble && !ev.shiftKey) {
          lastElementClick = { id: null, time: 0 };
          ev.preventDefault();
          ev.stopPropagation();
          if (hitEl.type === "link") openLinkElement(hitEl);
          else if (hitEl.type === "text") editTextElement(hitEl, false);
          else if (isShapeType(hitEl.type)) editShapeText(hitEl);
          else if (hitEl.type === "arrow" || hitEl.type === "line") editConnectorText(hitEl);
          return;
        }
        lastElementClick = { id: hitEl.id, time: now };
        if (ev.shiftKey) {
          lastElementClick = { id: null, time: 0 };
          ev.preventDefault();
          ev.stopPropagation();
          toggleSelection(hitEl.id);
          updateSvg();
          wrap.focus({ preventScroll: true });
          return;
        }
        if (!selectedIds.has(hitEl.id)) {
          selectOnly(hitEl.id);
          updateSvg();
        }
        if (!scene.snap) {
          let last = worldPoint(ev);
          let moved = false;
          startPointerDrag(ev, {
            move: (me: any) => {
              const p = worldPoint(me);
              const dx = p.x - last.x, dy = p.y - last.y;
              if (dx || dy) {
                for (const id of [...selectedIds]) moveElement(scene, id, dx, dy);
                last = p;
                moved = true;
                updateSvg();
              }
            },
            end: () => { if (moved) commit(); },
          });
          return;
        }
        const startWorld = worldPoint(ev);
        const moveSnaps: any[] = [];
        for (const id of [...selectedIds]) {
          const el = getElement(scene, id);
          if (!el) continue;
          if (el.type === "arrow" || el.type === "line") {
            moveSnaps.push({
              id, type: el.type,
              from: el.from && !el.from.id ? { x: Number(el.from.x) || 0, y: Number(el.from.y) || 0 } : null,
              to: el.to && !el.to.id ? { x: Number(el.to.x) || 0, y: Number(el.to.y) || 0 } : null,
            });
          } else {
            moveSnaps.push({
              id, type: el.type, x: Number(el.x) || 0, y: Number(el.y) || 0,
              points: el.type === "freehand" && Array.isArray(el.points) ? el.points.map((pt2: any) => [Number(pt2[0]) || 0, Number(pt2[1]) || 0]) : null,
            });
          }
        }
        const snapAnchor = (s: any) => {
          if (!s) return null;
          if (s.type === "arrow" || s.type === "line") return s.from || s.to || null;
          return ["rect", "ellipse", "diamond", "text"].includes(s.type) ? { x: s.x, y: s.y } : null;
        };
        const anchorSnap = moveSnaps.find((s: any) => s.id === hitEl.id && snapAnchor(s)) || moveSnaps.find((s: any) => snapAnchor(s));
        const anchorOrig = snapAnchor(anchorSnap);
        let moved = false;
        startPointerDrag(ev, {
          move: (me: any) => {
            const p = worldPoint(me);
            let dx = p.x - startWorld.x, dy = p.y - startWorld.y;
            if (!dx && !dy) return;
            if (scene.snap && anchorOrig) {
              dx = snapToGrid(anchorOrig.x + dx) - anchorOrig.x;
              dy = snapToGrid(anchorOrig.y + dy) - anchorOrig.y;
            }
            for (const snap of moveSnaps) {
              const el = getElement(scene, snap.id);
              if (!el) continue;
              if (snap.type === "arrow" || snap.type === "line") {
                if (snap.from) el.from = { x: snap.from.x + dx, y: snap.from.y + dy };
                if (snap.to) el.to = { x: snap.to.x + dx, y: snap.to.y + dy };
              } else {
                el.x = snap.x + dx;
                el.y = snap.y + dy;
                if (snap.points && Array.isArray(el.points)) el.points = snap.points.map(([px2, py2]: any) => [px2 + dx, py2 + dy]);
              }
            }
            moved = true;
            updateSvg();
          },
          end: () => { if (moved) commit(); },
        });
        return;
      }
      // Empty-canvas drag: marquee selection (Shift adds to the current selection).
      const additive = ev.shiftKey;
      const baseSelection = additive ? new Set(selectedIds) : new Set();
      if (!additive) {
        clearSelection();
        updateSvg();
      }
      const startWorld = pt;
      const startClient = { x: ev.clientX, y: ev.clientY };
      let currentWorld = startWorld;
      const marqueeEl = el("div", { class: "drawing-marquee", "data-selection-marquee": "1" });
      const placeMarquee = () => {
        const a = screenPointForWorld(startWorld.x, startWorld.y);
        const b = screenPointForWorld(currentWorld.x, currentWorld.y);
        if (!a || !b) return;
        marqueeEl.style.left = `${Math.min(a.left, b.left)}px`;
        marqueeEl.style.top = `${Math.min(a.top, b.top)}px`;
        marqueeEl.style.width = `${Math.abs(b.left - a.left)}px`;
        marqueeEl.style.height = `${Math.abs(b.top - a.top)}px`;
      };
      canvas.append(marqueeEl);
      placeMarquee();
      startPointerDrag(ev, {
        move: (me: any) => {
          currentWorld = worldPoint(me);
          placeMarquee();
        },
        end: (me: any) => {
          marqueeEl.remove();
          const dxPx = me ? me.clientX - startClient.x : 0;
          const dyPx = me ? me.clientY - startClient.y : 0;
          if (Math.hypot(dxPx, dyPx) < 4) return;
          const left = Math.min(startWorld.x, currentWorld.x);
          const top = Math.min(startWorld.y, currentWorld.y);
          const rect = {
            x: left, y: top,
            w: Math.abs(currentWorld.x - startWorld.x),
            h: Math.abs(currentWorld.y - startWorld.y),
          };
          const found = elementsInRect(scene, rect);
          const next = additive ? new Set([...baseSelection, ...found]) : new Set(found);
          setSelection([...next]);
          updateSvg();
        },
      });
    }

    function onCanvasWheel(ev: any) {
      if (preview) return;
      const svg = svgHost.querySelector("svg");
      if (!svg) return;
      ev.preventDefault();
      // Trackpad pinch gestures arrive as wheel events with ctrl/meta held.
      // Plain two-finger scroll events pan the canvas by their scroll delta.
      const zoomGesture = ev.ctrlKey || ev.metaKey;
      if (!zoomGesture) {
        let dx = ev.deltaX || 0;
        let dy = ev.deltaY || 0;
        if (ev.shiftKey && !dx) { dx = dy; dy = 0; }
        const scale = Math.max(0.0001, svgScale());
        const unit = ev.deltaMode === 1 ? 16 : ev.deltaMode === 2 ? Math.max(1, canvas.clientHeight) : 1;
        view.x += (dx * unit) / scale;
        view.y += (dy * unit) / scale;
        block.__drawingView = view;
        svg.setAttribute("viewBox", `${view.x} ${view.y} ${view.w} ${view.h}`);
        updateZoomUi();
        scheduleViewSync();
        return;
      }
      const p = worldPoint(ev);
      const factor = Math.exp(Math.max(-60, Math.min(60, ev.deltaY || 0)) * 0.0015);
      const minW = 180, maxW = 8000;
      const nw = Math.max(minW, Math.min(maxW, view.w * factor));
      const nh = nw * (view.h / view.w);
      view.x = p.x - (p.x - view.x) * (nw / view.w);
      view.y = p.y - (p.y - view.y) * (nh / view.h);
      view.w = nw;
      view.h = nh;
      block.__drawingView = view;
      svg.setAttribute("viewBox", `${view.x} ${view.y} ${view.w} ${view.h}`);
      updateZoomUi();
      scheduleViewSync();
    }

    function onCanvasDblClick(ev: any) {
      const hitId = elementIdFromTarget(ev.target);
      if (preview) {
        const hitEl = hitId ? getElement(scene, hitId) : null;
        if (hitEl && hitEl.type === "link") { ev.preventDefault(); openLinkElement(hitEl); return; }
        if (embedRef) { ev.preventDefault(); void openDrawingSourceFocus(embedRef); return; }
        if (pageIdForFocus) { ev.preventDefault(); openDrawingFocus(pageIdForFocus, uid, blocks); }
        return;
      }
      if (!hitId) return;
      const el = getElement(scene, hitId);
      if (!el) return;
      if (el.type === "link") { ev.preventDefault(); openLinkElement(el); return; }
      if (!ro && el.type === "text") { ev.preventDefault(); editTextElement(el, false); return; }
      if (!ro && isShapeType(el.type)) { ev.preventDefault(); editShapeText(el); return; }
      if (!ro && (el.type === "arrow" || el.type === "line")) { ev.preventDefault(); editConnectorText(el); }
    }

    function spaceEditableTarget(target: any) {
      return !!(target && target.closest && target.closest("input, textarea, select, [contenteditable='true']"));
    }

    function cleanupSpacePan() {
      window.removeEventListener("keydown", onSpaceDown);
      window.removeEventListener("keyup", onSpaceUp);
      window.removeEventListener("blur", onSpaceBlur);
      spaceHeld = false;
      wrap.classList.remove("drawing-space-pan");
    }

    function onSpaceDown(ev: any) {
      if (!wrap.isConnected || !isFocused) { cleanupSpacePan(); return; }
      if (ev.code !== "Space" && ev.key !== " ") return;
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (spaceEditableTarget(ev.target) || spaceEditableTarget(document.activeElement)) return;
      if (document.querySelector(".super-overlay, .confirm-overlay, .fuzzy-overlay, .shortcuts-overlay")) return;
      ev.preventDefault();
      spaceHeld = true;
      wrap.classList.add("drawing-space-pan");
    }

    function onSpaceUp(ev: any) {
      if (!wrap.isConnected || !isFocused) { cleanupSpacePan(); return; }
      if (ev.code !== "Space" && ev.key !== " ") return;
      spaceHeld = false;
      wrap.classList.remove("drawing-space-pan");
    }

    function onSpaceBlur() {
      spaceHeld = false;
      wrap.classList.remove("drawing-space-pan");
    }

    if (isFocused) {
      window.addEventListener("keydown", onSpaceDown);
      window.addEventListener("keyup", onSpaceUp);
      window.addEventListener("blur", onSpaceBlur);
    }

    svgHost.addEventListener("pointerdown", onCanvasPointerDown);
    svgHost.addEventListener("wheel", onCanvasWheel, { passive: false });
    svgHost.addEventListener("dblclick", onCanvasDblClick);
    svgHost.addEventListener("contextmenu", (ev: any) => {
      if (ro) return;
      ev.preventDefault();
      ev.stopPropagation();
      openDrawingContextMenu(ev);
    });

    wrap.addEventListener("keydown", (ev: any) => {
      if (ev.target instanceof Element && ev.target.closest("textarea, input, select, button")) return;
      if (ro) return;
      if (ev.key === "Escape") { ev.preventDefault(); tool = "select"; clearSelection(); updateSvg(); return; }
      if (ev.key === "Delete" || ev.key === "Backspace") {
        if (selectedIds.size) { ev.preventDefault(); deleteSelected(); }
        return;
      }
      if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
      const byKey: Record<string, string> = { v: "select", h: "hand", r: "rect", o: "ellipse", d: "diamond", a: "arrow", i: "line", t: "text", p: "freehand", l: "link", c: "crop" };
      const next = byKey[ev.key.toLowerCase()];
      if (next) { ev.preventDefault(); setTool(next); }
    });

    canvas.append(canvasActions, propsPanel, zoomControls, optionsMenu);
    if (!ro) canvas.append(hint);
    wrap.append(toolbar, canvas, excalidrawInput);
    if (ro) toolbar.style.display = "none";
    updateSvg();
    requestAnimationFrame(() => syncViewAspect());
    if (typeof ResizeObserver === "function") {
      const ro2 = new ResizeObserver(() => {
        if (!wrap.isConnected) { ro2.disconnect(); return; }
        syncViewAspect();
      });
      ro2.observe(canvas);
    }
    return wrap;
  }
  return {
    drawingHighlightPalette, drawingCanvasTheme, drawingLinkResolver, openDrawingLinkPicker,
    loadDrawingRef, collectExistingDrawings, openExistingDrawingChooser, insertEmbeddedDrawingBlock,
    openDrawingSourceFocus, openDrawingFocus, closeDrawingFocus, renderDrawingBlock,
  };
}
