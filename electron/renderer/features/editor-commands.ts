// Slash command menu, block creation/insertion commands, inline database/link
// pickers, block focus/caret helpers and block navigation actions.
import { moveBlock, moveBlockForSelection, navKind, deleteBlockAt } from "../block-nav.js";
import { MERMAID_TEMPLATE } from "../mermaid-block.js";
import { isSlideSettingsBlock } from "../slides-model.js";
import { emptyDrawing, serializeDrawingBlock } from "../drawing-model.js";
import { serializeInlineConfig, newInlineConfig } from "../inline-database.js";
import { defaultChartConfig, serializeChartConfig } from "../chart-model.js";
import { defaultSummaryConfig, serializeSummaryConfig } from "../summary-block-model.js";
import { defaultButtonConfig, parseButtonConfig, serializeButtonConfig } from "../button-model.js";
import type { ElBuilder } from "./types.js";

export interface EditorCommandsContext {
  api: any;
  blockEditorData: any;
  blocksCommit: any;
  canAddAudio: any;
  canAddImages: any;
  canAddVideo: any;
  clearBlockSelection: any;
  currentButtonContext: any;
  editorBlocks: any;
  el: ElBuilder;
  ensureInlineScope: any;
  inlineKeyFor: any;
  loadInlineTable: any;
  newBlock: any;
  openAudioChooser: any;
  openButtonEditor: any;
  openChartConfigDialog: any;
  openElement: any;
  openExistingDrawingChooser: any;
  openImageChooserForBlock: any;
  openSummaryConfigDialog: any;
  openTableChooser: any;
  openVideoChooser: any;
  refresh: any;
  refreshSidebarItems: any;
  render: any;
  renderIconEl: any;
  rerenderMain: any;
  savePage: any;
  setActiveBlock: any;
  showToast: any;
  state: any;
  getBlockCommands: () => any;
  getBodySaveTimer: () => any;
}

export function createEditorCommandsFeature(ctx: EditorCommandsContext) {
  const { api, blockEditorData, blocksCommit, canAddAudio, canAddImages, canAddVideo, clearBlockSelection, currentButtonContext, editorBlocks, el, ensureInlineScope, inlineKeyFor, loadInlineTable, newBlock, openAudioChooser, openButtonEditor, openChartConfigDialog, openElement, openExistingDrawingChooser, openImageChooserForBlock, openSummaryConfigDialog, openTableChooser, openVideoChooser, refresh, refreshSidebarItems, render, renderIconEl, rerenderMain, savePage, setActiveBlock, showToast, state, getBlockCommands, getBodySaveTimer } = ctx;
  let slash: any = null;

  function openSlash(blockUid: any, query: any = "") {
    slash = { blockUid, query, index: 0 };
    renderSlashMenu();
  }

  function closeSlash() {
    if (!slash) return;
    slash = null;
    renderSlashMenu();
  }

  function filteredCommands() {
    const q = (slash?.query || "").toLowerCase();
    const commands = getBlockCommands().filter((c: any) => (c.type !== "__image" || canAddImages()) && (c.type !== "__audio" || canAddAudio()) && (c.type !== "__video" || canAddVideo()));
    if (!q) return commands;
    return commands.filter((c: any) => c.keywords.some((k: any) => k.includes(q)) || c.label.toLowerCase().includes(q));
  }

  function renderSlashMenu() {
    let menu: any = document.querySelector(".slash-menu");
    const editor = document.querySelector(".block-editor");
    if (!slash || !editor) {
      menu?.remove();
      return;
    }
    if (!menu) {
      // Fixed-position so the menu floats above the whole app frame instead of
      // being clipped by the scrollable editor column.
      menu = el("div", { class: "slash-menu" });
      document.body.append(menu);
    }
    const items = filteredCommands();
    menu.replaceChildren(
      ...[
        ...items.map((c: any, i: any) =>
          el(
            "button",
            {
              class: `slash-item${i === slash.index ? " active" : ""}`,
              onmousedown: (e: any) => {
                e.preventDefault();
                applyCommand(c.type);
              },
            },
            el("span", { class: "slash-label" }, c.label),
            el("span", { class: "slash-hint" }, c.hint),
          ),
        ),
        items.length === 0 ? el("div", { class: "slash-empty" }, "No matching blocks") : null,
      ].filter(Boolean),
    );
    // Keep the active item scrolled into view when navigating with arrows.
    const activeItem = menu.querySelector(".slash-item.active");
    if (activeItem) {
      const mr = menu.getBoundingClientRect();
      const ar = activeItem.getBoundingClientRect();
      if (ar.top < mr.top) menu.scrollTop -= mr.top - ar.top + 4;
      else if (ar.bottom > mr.bottom) menu.scrollTop += ar.bottom - mr.bottom + 4;
    }
    // Position near the active block in viewport coordinates (the editor
    // scrolls, and the menu is fixed so it can overlay the app frame).
    const row = document.querySelector(`[data-block-uid="${slash.blockUid}"]`);
    if (row) {
      const rr = row.getBoundingClientRect();
      const mr = menu.getBoundingClientRect();
      const vw = window.innerWidth, vh = window.innerHeight;
      let left = rr.left + 40;
      if (left + mr.width > vw - 8) left = vw - mr.width - 8;
      let top = rr.bottom + 4;
      if (top + mr.height > vh - 8) {
        // Not enough room below: flip above the block.
        top = Math.max(8, rr.top - mr.height - 4);
      }
      menu.style.left = `${Math.round(left)}px`;
      menu.style.top = `${Math.round(top)}px`;
    }
  }

  async function createChildElement(kind: any, slashUid: any) {
    // Create a page/database as a child of the currently open page and open it.
    const sel = state.selection;
    if (sel.kind !== "page" || !sel.data) return;
    const parentId = sel.id;
    const blocks = editorBlocks();
    const b = blocks.find((x: any) => x.__uid === slashUid);
    const prefix = b && typeof b.text === "string" ? b.text.replace(/\s*\/[^\s]*$/, "").trimEnd() : "";
    const title = kind === "page" ? "Untitled" : "Untitled database";
    const r = await api.request("create", { kind, title, parent_id: parentId });
    if (!r.ok) { console.warn(r.error); return; }
    state.expanded.add(parentId);
    // Ingest + refresh so the new element (and its parent link) is indexed before we open it.
    await api.request("ingest");
    await refresh();
    if (kind === "page") {
      // Leave a link to the new page in the block we were typing in: the block
      // becomes "[[DOC-id]]" (rendered with the page's icon + title).
      if (b) {
        b.text = `${prefix}${prefix ? " " : ""}[[${r.result.id}]]`.replace(/^\s+/, "");
        // Flush the save now: the debounced save would read the (new) selection
        // after we navigate away, losing this block edit.
        clearTimeout(getBodySaveTimer());
        await savePage(sel.id, sel.data.title || "", editorBlocks());
      }
      await openElement("page", r.result.id);
      render();
      // Open the new page with the title field focused (ready to type its name).
      requestAnimationFrame(() => {
        const t = document.querySelector(".page-title");
        const ti: any = t; if (ti) { ti.focus(); ti.select(); }
      });
    } else {
      if (b && typeof b.text === "string") {
        b.text = prefix;
        clearTimeout(getBodySaveTimer());
        await savePage(sel.id, sel.data.title || "", editorBlocks());
      }
      await openElement(kind, r.result.id);
      render();
    }
  }

  /** Insert an inline database block at the slash-command block. */
  async function insertInlineDatabaseBlock(slashUid: any, tableId: any) {
    const sel = state.selection;
    if (sel.kind !== "page" || !sel.data) return false;
    const config = newInlineConfig(tableId);
    const blocks = editorBlocks();
    const b = blocks.find((x: any) => x.__uid === slashUid);
    const prefix = b && typeof b.text === "string" ? b.text.replace(/\s*\/[^\s]*$/, "").trimEnd() : "";
    const block = newBlock("inlinedb", serializeInlineConfig(config));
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
    blocksCommit();
    clearTimeout(getBodySaveTimer());
    const save = await savePage(sel.id, sel.data.title || "", blocks);
    if (!save.ok) { showToast(save.error || "Could not save page"); return false; }
    const key = inlineKeyFor(sel.id, config.id);
    state.expanded.add(sel.id);
    ensureInlineScope(key, sel.id, config);
    await loadInlineTable(key);
    if (document.querySelector(".sidebar .items")) refreshSidebarItems();
    rerenderMain();
    return true;
  }

  /** "/inline-database" chooser: embed an existing database or create a new one. */
  function openInlineDatabaseChooser(slashUid: any) {
    const overlay = el("div", { class: "confirm-overlay" });
    const close = () => overlay.remove();
    const dbs = state.elements.filter((e: any) => e.kind === "database");
    let mode = dbs.length ? "existing" : "new";
    const err = el("div", { class: "form-warning", role: "alert" });
    const existingSel = el("select", { class: "form-input" },
      ...dbs.map((d: any) => el("option", { value: d.id }, d.title || d.id)));
    const newName = el("input", { class: "confirm-input", type: "text", value: "Untitled database", placeholder: "Database name" });
    const existingRadio = el("input", { type: "radio", name: "inline-db-mode" });
    existingRadio.checked = mode === "existing";
    existingRadio.disabled = dbs.length === 0;
    const newRadio = el("input", { type: "radio", name: "inline-db-mode" });
    newRadio.checked = mode === "new";
    const body = el("div", { class: "inline-db-chooser-body" });
    const draw = () => {
      existingRadio.checked = mode === "existing";
      newRadio.checked = mode === "new";
      const field = (child: any) => el("div", { class: "inline-db-choice-field" }, child);
      body.replaceChildren(
        el("label", { class: "inline-db-choice" },
          existingRadio,
          el("span", {},
            el("strong", {}, "Use an existing database"),
            el("span", { class: "form-hint" }, dbs.length ? "Choose a database from this workspace." : "No databases in this workspace yet."),
          ),
        ),
        ...(mode === "existing" && dbs.length ? [field(existingSel)] : []),
        el("label", { class: "inline-db-choice" },
          newRadio,
          el("span", {},
            el("strong", {}, "Create a new database"),
            el("span", { class: "form-hint" }, "Adds a new database as a child of this page."),
          ),
        ),
        ...(mode === "new" ? [field(newName)] : []),
      );
    };
    existingRadio.addEventListener("change", () => { if (existingRadio.checked) { mode = "existing"; draw(); } });
    newRadio.addEventListener("change", () => { if (newRadio.checked) { mode = "new"; draw(); } });
    draw();
    const submit = async () => {
      err.textContent = "";
      let tableId = "";
      if (mode === "new") {
        const title = newName.value.trim() || "Untitled database";
        const pageId = state.selection.kind === "page" ? state.selection.id : null;
        const r = await api.request("create", { kind: "database", title, parent_id: pageId });
        if (!r.ok) { err.textContent = r.error || "Could not create database"; return; }
        tableId = r.result.id;
        await api.request("ingest");
        await refresh();
        if (pageId) state.expanded.add(pageId);
      } else {
        tableId = existingSel.value;
        if (!tableId) { err.textContent = "Choose a database."; return; }
      }
      close();
      await insertInlineDatabaseBlock(slashUid, tableId);
    };
    overlay.append(el("div", { class: "confirm-dialog inline-db-chooser" },
      el("h3", {}, "Inline database"),
      el("div", { class: "form-hint" }, "Embed a database in this page. Its views stay exclusive to this page; the pages and columns come from the database."),
      body,
      err,
      el("div", { class: "form-actions" },
        el("button", { class: "small-btn", type: "button", onclick: close }, "Cancel"),
        el("button", { class: "small-btn primary", type: "button", onclick: submit }, "Insert database"),
      ),
    ));
    overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(); });
    overlay.addEventListener("keydown", (e: any) => {
      if (e.key === "Escape") { e.preventDefault(); close(); }
      if (e.key === "Enter" && e.target?.tagName === "INPUT") { e.preventDefault(); submit(); }
    });
    document.body.append(overlay);
    if (mode === "existing" && dbs.length) existingSel.focus(); else newName.focus();
  }

  // Picker for "/link-to-page": choose an existing page to reference.
  let linkPagePicker: any = null; // { slashUid }

  function closeLinkPagePicker() {
    linkPagePicker = null;
    document.querySelector(".linkpage-picker")?.remove();
  }

  function openLinkPagePicker(slashUid: any) {
    linkPagePicker = { slashUid };
    renderLinkPagePicker("");
  }

  function renderLinkPagePicker(query: any) {
    document.querySelector(".linkpage-picker")?.remove();
    if (!linkPagePicker) return;
    const blocks = editorBlocks();
    const b = blocks.find((x: any) => x.__uid === linkPagePicker.slashUid);
    const anchor = b ? document.querySelector(`[data-block-uid="${b.__uid}"]`) : null;
    const pages = state.elements.filter((e: any) => e.kind === "page" && (!query || (e.title || "").toLowerCase().includes(query.toLowerCase())));
    const pop = el("div", { class: "linkpage-picker" });
    const input = el("input", { class: "linkpage-input", type: "text", placeholder: "Link to page…", value: query });
    input.addEventListener("input", () => {
      const v = input.value;
      const pos = input.selectionStart;
      renderLinkPagePicker(v);
      const next = document.querySelector(".linkpage-input");
      const nextEl: any = next; if (nextEl) { nextEl.focus(); try { nextEl.setSelectionRange(pos, pos); } catch {} }
    });
    input.addEventListener("keydown", (e: any) => {
      if (e.key === "Escape") { e.preventDefault(); closeLinkPagePicker(); }
      if (e.key === "Enter") {
        e.preventDefault();
        const first = pages[0];
        if (first) chooseLinkPage(first.id);
      }
    });
    const list = el("div", { class: "linkpage-list" });
    for (const p of pages) {
      const iconEl = renderIconEl(p.icon, p.icon_image, { className: "linkpage-icon", color: p.icon_color });
      list.append(el("button", {
        class: "linkpage-item",
        onmousedown: (e: any) => { e.preventDefault(); chooseLinkPage(p.id); },
      }, iconEl || el("span", { class: "linkpage-icon linkpage-nicon" }, "□"), el("span", {}, p.title || p.id)));
    }
    if (pages.length === 0) list.append(el("div", { class: "linkpage-empty" }, "No pages found"));
    pop.append(input, list);
    document.body.append(pop);
    if (anchor) {
      const r = anchor.getBoundingClientRect();
      pop.style.left = `${Math.round(r.left + 40)}px`;
      pop.style.top = `${Math.round(r.bottom + 4)}px`;
    }
    const inp = pop.querySelector(".linkpage-input");
    inp.focus();
    try { inp.setSelectionRange(query.length, query.length); } catch {}
  }

  function chooseLinkPage(pageId: any) {
    const uid = linkPagePicker?.slashUid;
    closeLinkPagePicker();
    const blocks = editorBlocks();
    const b = blocks.find((x: any) => x.__uid === uid);
    if (!b) return;
    // A page link is its own block (not inline text). If the triggering block
    // had text before "/link", keep that text as a paragraph above the link.
    const prefix = (b.text || "").replace(/\s*\/[^\s]*$/, "").trimEnd();
    const link = newBlock("pagelink", `[[${pageId}]]`);
    link.__uid = blockEditorData().__uid.next++;
    const at = blocks.indexOf(b);
    if (prefix) {
      b.text = prefix;
      b.type = "paragraph";
      blocks.splice(at + 1, 0, link);
    } else {
      blocks.splice(at, 1, link);
    }
    // Give the user an empty paragraph right after the link block to keep typing.
    const after = newBlock("paragraph", "");
    after.__uid = blockEditorData().__uid.next++;
    const linkIdx = blocks.indexOf(link);
    const next = blocks[linkIdx + 1];
    if (!next || next.type !== "paragraph" || (next.text || "").trim()) blocks.splice(linkIdx + 1, 0, after);
    blocksCommit();
    rerenderMain();
    focusBlock(after.__uid, "end");
  }

  function applyCommand(type: any) {
    if (!slash) return;
    const slashUid = slash.blockUid;
    if (type === "__page" || type === "__database") {
      const kind = type === "__page" ? "page" : "database";
      // applyCommand is invoked from mousedown/keydown handlers; run it async.
      closeSlash();
      createChildElement(kind, slashUid);
      return;
    }
    if (type === "__inlinedb") {
      closeSlash();
      openInlineDatabaseChooser(slashUid);
      return;
    }
    if (type === "__drawingembed") {
      closeSlash();
      openExistingDrawingChooser(slashUid);
      return;
    }
    if (type === "__linkpage") {
      closeSlash();
      openLinkPagePicker(slashUid);
      return;
    }
    if (type === "table") {
      const slashUid = slash.blockUid;
      closeSlash();
      openTableChooser(slashUid);
      return;
    }
    if (type === "__image") {
      if (!canAddImages()) { closeSlash(); showToast("Images are disabled in this workspace"); return; }
      const uid = slash.blockUid;
      const b = editorBlocks().find((x: any) => x.__uid === uid);
      if (b && typeof b.text === "string") {
        // Strip the "/image" trigger like every other slash command.
        b.text = b.text.replace(/\s*\/[^\s]*$/, "").trimEnd();
        blocksCommit();
        rerenderMain();
      }
      closeSlash();
      openImageChooserForBlock(uid);
      return;
    }
    if (type === "__audio") {
      if (!canAddAudio()) { closeSlash(); showToast("Audio files are disabled in this workspace"); return; }
      const uid = slash.blockUid;
      const b = editorBlocks().find((x: any) => x.__uid === uid);
      if (b && typeof b.text === "string") {
        b.text = b.text.replace(/\s*\/[^\s]*$/, "").trimEnd();
        blocksCommit();
        rerenderMain();
      }
      closeSlash();
      openAudioChooser(uid);
      return;
    }
    if (type === "__video") {
      if (!canAddVideo()) { closeSlash(); showToast("Video files are disabled in this workspace"); return; }
      const uid = slash.blockUid;
      const b = editorBlocks().find((x: any) => x.__uid === uid);
      if (b && typeof b.text === "string") {
        b.text = b.text.replace(/\s*\/[^\s]*$/, "").trimEnd();
        blocksCommit();
        rerenderMain();
      }
      closeSlash();
      openVideoChooser(uid);
      return;
    }
    if (type === "__chart") {
      const uid = slash.blockUid;
      const blocks = editorBlocks();
      const b = blocks.find((x: any) => x.__uid === uid);
      closeSlash();
      if (!b) return;
      b.type = "code";
      b.text = serializeChartConfig(defaultChartConfig());
      b.lang = "chart";
      delete b.line_numbers;
      delete b.preview_only;
      const at = blocks.indexOf(b);
      if (!(blocks[at + 1] && blocks[at + 1].type === "paragraph" && !(blocks[at + 1].text || "").trim())) {
        const after = newBlock("paragraph", "");
        after.__uid = blockEditorData().__uid.next++;
        blocks.splice(at + 1, 0, after);
      }
      blocksCommit();
      rerenderMain();
      openChartConfigDialog(b.text, (jsonText: any) => {
        const cur = editorBlocks().find((x: any) => String(x.__uid) === String(uid));
        if (cur) cur.text = jsonText;
        blocksCommit();
        rerenderMain();
      });
      return;
    }
    if (type === "__summary") {
      const uid = slash.blockUid;
      const blocks = editorBlocks();
      const b = blocks.find((x: any) => x.__uid === uid);
      closeSlash();
      if (!b) return;
      b.type = "code";
      b.text = serializeSummaryConfig(defaultSummaryConfig());
      b.lang = "summary";
      delete b.line_numbers;
      delete b.preview_only;
      const at = blocks.indexOf(b);
      if (!(blocks[at + 1] && blocks[at + 1].type === "paragraph" && !(blocks[at + 1].text || "").trim())) {
        const after = newBlock("paragraph", "");
        after.__uid = blockEditorData().__uid.next++;
        blocks.splice(at + 1, 0, after);
      }
      blocksCommit();
      rerenderMain();
      openSummaryConfigDialog(b.text, (jsonText: any) => {
        const cur = editorBlocks().find((x: any) => String(x.__uid) === String(uid));
        if (cur) cur.text = jsonText;
        blocksCommit();
        rerenderMain();
      });
      return;
    }
    if (type === "__button") {
      const uid = slash.blockUid;
      const blocks = editorBlocks();
      const b = blocks.find((x: any) => x.__uid === uid);
      closeSlash();
      if (!b) return;
      b.type = "code";
      b.text = serializeButtonConfig(defaultButtonConfig({ label: "Button" }));
      b.lang = "button";
      delete b.line_numbers;
      delete b.preview_only;
      const at = blocks.indexOf(b);
      if (!(blocks[at + 1] && blocks[at + 1].type === "paragraph" && !(blocks[at + 1].text || "").trim())) {
        const after = newBlock("paragraph", "");
        after.__uid = blockEditorData().__uid.next++;
        blocks.splice(at + 1, 0, after);
      }
      blocksCommit();
      rerenderMain();
      openButtonEditor({
        config: parseButtonConfig(b.text).ok ? parseButtonConfig(b.text).config : defaultButtonConfig(),
        title: "Configure button block",
        context: currentButtonContext({ source: "editor" }),
        onSave: async (cfg: any) => {
          const cur = editorBlocks().find((x: any) => String(x.__uid) === String(uid));
          if (cur) cur.text = serializeButtonConfig(cfg);
          blocksCommit();
          rerenderMain();
          return true;
        },
      });
      return;
    }
    if (type === "__math" || type === "__graph") {
      const uid = slash.blockUid;
      const blocks = editorBlocks();
      const b = blocks.find((x: any) => x.__uid === uid);
      closeSlash();
      if (!b) return;
      b.type = type === "__math" ? "math" : "graph";
      b.text = "";
      delete b.lang;
      delete b.line_numbers;
      delete b.preview_only;
      blocksCommit();
      rerenderMain();
      focusBlock(uid);
      return;
    }
    if (type === "__mermaid") {
      const uid = slash.blockUid;
      const blocks = editorBlocks();
      const b = blocks.find((x: any) => x.__uid === uid);
      closeSlash();
      if (!b) return;
      b.type = "code";
      b.text = MERMAID_TEMPLATE;
      b.lang = "mermaid";
      delete b.line_numbers;
      delete b.preview_only;
      const at = blocks.indexOf(b);
      if (!(blocks[at + 1] && blocks[at + 1].type === "paragraph" && !(blocks[at + 1].text || "").trim())) {
        const after = newBlock("paragraph", "");
        after.__uid = blockEditorData().__uid.next++;
        blocks.splice(at + 1, 0, after);
      }
      blocksCommit();
      rerenderMain();
      return;
    }
    const blocks = editorBlocks();
    const b = blocks.find((x: any) => x.__uid === slash.blockUid);
    const uid = slash.blockUid;
    closeSlash();
    if (!b) return;
    // Strip the "/query" trigger from the block's text (the slash command
    // converts the block, it isn't content).
    if (typeof b.text === "string") {
      b.text = b.text.replace(/\s*\/[^\s]*$/, "").trimEnd();
    }
    b.type = type;
    if (type === "spoiler") state.revealedSpoilers.add(String(uid));
    if (type === "divider" || type === "step") {
      b.text = "";
    } else if (type === "drawing") {
      b.text = serializeDrawingBlock(emptyDrawing());
    } else if (type === "todo") {
      b.checked = !!b.checked;
    }
    // Re-render edits and focus keeps the same block at the end of its text.
    blocksCommit();
    rerenderMain();
    focusBlock(uid, type === "divider" || type === "step" ? "none" : "end");
  }

  let pendingBlockFocusFrame = 0;
  function focusBlock(uid: any, where: any = "end", offset: any = null) {
    const applyFocus = () => {
      const row = document.querySelector(`[data-block-uid="${uid}"]`);
      if (!row || !row.isConnected) return;
      // Code/math/graph blocks are textareas; everything else is contenteditable.
      const codeInput = row.querySelector(".code-input, .math-source, .graph-source");
      if (codeInput && codeInput.isConnected) {
        setActiveBlock(uid);
        (codeInput as any).focus();
        const pos = typeof offset === "number"
          ? Math.max(0, Math.min((codeInput as any).value.length, offset))
          : (where === "start" ? 0 : (codeInput as any).value.length);
        try { (codeInput as any).setSelectionRange(pos, pos); } catch { /* ignore */ }
        return;
      }
      const editable = row.querySelector('[contenteditable="true"]');
      if (!editable || !editable.isConnected) return;
      setActiveBlock(uid);
      try {
        (editable as any).focus();
        const range = document.createRange();
        if (typeof offset === "number") {
          const pt = pointAtTextOffset(editable, offset);
          range.setStart(pt.node, pt.offset);
          range.collapse(true);
        } else if (where === "start") {
          range.setStart(editable, 0);
          range.collapse(true);
        } else {
          range.selectNodeContents(editable);
          range.collapse(false);
        }
        if (!editable.contains(range.startContainer)) return;
        const sel = window.getSelection();
        if (sel) { sel.removeAllRanges(); sel.addRange(range); }
      } catch { /* the block may have been re-rendered between scheduling and now */ }
    };
    // Focus immediately when the rerendered DOM is already in place: waiting for
    // a frame loses keystrokes and lets stale focus requests steal the caret.
    if (pendingBlockFocusFrame) {
      cancelAnimationFrame(pendingBlockFocusFrame);
      pendingBlockFocusFrame = 0;
    }
    const row = document.querySelector(`[data-block-uid="${uid}"]`);
    if (row && row.isConnected) { applyFocus(); return; }
    pendingBlockFocusFrame = requestAnimationFrame(() => {
      pendingBlockFocusFrame = 0;
      applyFocus();
    });
  }

  /** Select a single non-text block (pagelink/image/link) for keyboard nav. */
  /** Delete a text block via keyboard and move focus to the resulting neighbour. */
  function removeBlockWithKeyboard(block: any, blocks: any) {
    const index = blocks.indexOf(block);
    if (index < 0) return;
    const { blocks: next, focus } = deleteBlockAt(blocks, index);
    blocks.splice(0, blocks.length, ...next);
    blocksCommit();
    rerenderMain();
    if (focus) focusBlock((next[focus.index] as any).__uid, focus.caret);
  }

  function selectBlockForKeyboard(uid: any) {
    // Drop any caret/selection left in a previously focused editable.
    window.getSelection()?.removeAllRanges?.();
    state.selectedBlocks = new Set([String(uid)]);
    for (const row of document.querySelectorAll(".block-editor .block-row")) {
      row.classList.toggle("block-selected", state.selectedBlocks.has(String((row as HTMLElement).dataset.blockUid)));
    }
    setActiveBlock(uid);
    const row = document.querySelector(`[data-block-uid="${uid}"]`);
    if (row) {
      try { (row as any).focus({ preventScroll: false }); } catch { /* ignore */ }
      row.scrollIntoView?.({ block: "nearest" });
    }
  }

  function textOffsetIn(root: any, node: any, offset: any) {
    try {
      const pre = document.createRange();
      pre.selectNodeContents(root);
      pre.setEnd(node, offset);
      return pre.toString().length;
    } catch { return null; }
  }

  function editableTextLength(editable: any) {
    if (!editable) return 0;
    const range = document.createRange();
    range.selectNodeContents(editable);
    return range.toString().length;
  }

  function caretOffsetInEditable(editable: any) {
    if (!editable) return null;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return null;
    const range = sel.getRangeAt(0);
    if (!range.collapsed) return null;
    if (!editable.contains(range.startContainer)) return null;
    return textOffsetIn(editable, range.startContainer, range.startOffset);
  }

  /** Plain-text start/end offsets of a non-collapsed selection inside an editable. */
  function selectionOffsetsInEditable(editable: any) {
    if (!editable) return null;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return null;
    const range = sel.getRangeAt(0);
    if (range.collapsed) return null;
    if (!editable.contains(range.startContainer) || !editable.contains(range.endContainer)) return null;
    const a = textOffsetIn(editable, range.startContainer, range.startOffset);
    const b = textOffsetIn(editable, range.endContainer, range.endOffset);
    if (a == null || b == null) return null;
    return { start: Math.min(a, b), end: Math.max(a, b) };
  }

  function pointAtTextOffset(root: any, offset: any) {
    let remaining = Math.max(0, offset);
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let last = null;
    let node;
    while ((node = walker.nextNode())) {
      const len = node.nodeValue ? node.nodeValue.length : 0;
      if (remaining <= len) return { node, offset: remaining };
      remaining -= len;
      last = node;
    }
    return last ? { node: last, offset: (last.nodeValue || "").length } : { node: root, offset: root.childNodes.length };
  }

  /** Restore a plain-text range selection inside an editable. */
  function selectEditableOffsets(editable: any, start: any, end: any = start) {
    const a = pointAtTextOffset(editable, start);
    const b = pointAtTextOffset(editable, end);
    const range = document.createRange();
    range.setStart(a.node, a.offset);
    range.setEnd(b.node, b.offset);
    const sel = window.getSelection();
    if (!sel) return;
    sel.removeAllRanges();
    sel.addRange(range);
  }

  /** Viewport rect for a collapsed caret range. Chromium can report an empty
   *  zero rect for collapsed ranges in contenteditable blocks; temporarily
   *  measure a zero-width marker at the caret and restore the selection. */
  function caretClientRect(editable: any, range: any) {
    const direct = range.getBoundingClientRect?.();
    if (direct && (direct.top || direct.bottom || direct.height || direct.width)) return direct;
    for (const r of range.getClientRects?.() || []) {
      if (r && (r.top || r.bottom || r.height || r.width)) return r;
    }
    if (!editable || !range) return direct || null;
    const offset = textOffsetIn(editable, range.endContainer, range.endOffset);
    if (offset == null) return direct || null;
    const marker = document.createElement("span");
    marker.textContent = "\u200b";
    marker.style.cssText = "display:inline;line-height:inherit;";
    const clone = range.cloneRange();
    try {
      clone.insertNode(marker);
      const rect = marker.getBoundingClientRect();
      marker.remove();
      editable.normalize();
      const sel = window.getSelection();
      if (sel) {
        const pt = pointAtTextOffset(editable, offset);
        const restored = document.createRange();
        restored.setStart(pt.node, pt.offset);
        restored.collapse(true);
        sel.removeAllRanges();
        sel.addRange(restored);
      }
      return rect;
    } catch {
      marker.remove();
      return direct || null;
    }
  }

  /** Move keyboard focus/caret to the page title (caret at the end). */
  function focusTitleEnd() {
    const t = document.querySelector(".page-title");
    if (!t) return;
    const ti: any = t;
    ti.focus();
    try { ti.setSelectionRange(ti.value.length, ti.value.length); } catch { /* ignore */ }
  }

  /**
   * Apply an arrow-key navigation result from `moveBlock`:
   * - focus a text block with the caret at the start (down) or end (up);
   * - select a non-text block (page-link, image, link) as a block;
   * - go back to the title (up from the first block).
   */
  /** Structural blocks hidden from the Slides editor body (dividers become
   *  accordion headers; ```slide settings are edited via the visual popover). */
  function isSlidesStructuralBlock(block: any) {
    return !!block && (block.type === "divider" || isSlideSettingsBlock(block));
  }

  function applyBlockNav(blocks: any, result: any) {
    if (!result) return;
    if (result.mode === "title") { focusTitleEnd(); return; }
    // Slides pages render dividers as accordion headers instead of block rows, so
    // arrow navigation skips over divider blocks to the next visible block.
    if (document.querySelector(".block-editor.slides-accordion") && isSlidesStructuralBlock(blocks[result.index])) {
      const activeIdx = blocks.findIndex((b: any) => String(b && b.__uid) === String(state.activeBlockUid));
      const dir = activeIdx >= 0 && result.index < activeIdx ? -1 : 1;
      let i = result.index;
      while (i >= 0 && i < blocks.length && isSlidesStructuralBlock(blocks[i])) i += dir;
      if (i < 0) { focusTitleEnd(); return; }
      if (i >= blocks.length) return;
      const textTarget = navKind(blocks[i].type) === "text";
      result = { index: i, mode: textTarget ? "focus" : "select", caret: dir > 0 ? "start" : "end" };
    }
    const b = blocks[result.index];
    if (!b) return;
    if (result.mode === "select") { selectBlockForKeyboard(b.__uid); return; }
    // A hidden spoiler has no editable text area: select the block so it can be
    // moved/deleted or revealed with Enter/Space.
    if (b.type === "spoiler" && !state.revealedSpoilers.has(String(b.__uid))) {
      clearBlockSelection();
      selectBlockForKeyboard(b.__uid);
      return;
    }
    clearBlockSelection();
    focusBlock(b.__uid, result.caret);
  }

  /** Editable element and the end (last text position) of a block row. */
  function editableEnd(editable: any) {
    const r = document.createRange();
    r.selectNodeContents(editable);
    r.collapse(false);
    return { node: r.startContainer, offset: r.startOffset };
  }

  /**
   * Shift+ArrowUp/Down across blocks: extend the text selection from the
   * current anchor (base) to the boundary of the previous/next text block.
   * Returns true when the selection was extended (the caller prevents default).
   */
  function extendSelectionAcrossBlocks(e: any, blocks: any, index: any, editable: any) {
    const dir = e.key === "ArrowUp" ? "up" : "down";
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return false;
    // Where is the moving end (focus) of the selection, and is it on the
    // boundary line of the current block?
    const focusRange = document.createRange();
    if (!sel.focusNode) return false;
    try { focusRange.setStart(sel.focusNode, sel.focusOffset); } catch { return false; }
    focusRange.collapse(true);
    const caret = caretClientRect(editable, focusRange);
    const box = editable.getBoundingClientRect();
    const lineHeight = parseFloat(getComputedStyle(editable).lineHeight) || 24;
    const caretTop = caret && (caret.top || caret.bottom) ? caret.top : box.top;
    const caretBottom = caret && (caret.top || caret.bottom) ? caret.bottom : caretTop + lineHeight;
    const onFirstLine = caretTop - box.top < lineHeight / 2;
    const onLastLine = box.bottom - caretBottom < lineHeight / 2;
    if (dir === "up" && !onFirstLine) return false;
    if (dir === "down" && !onLastLine) return false;

    const targetIdx = moveBlockForSelection(blocks, index, dir);
    if (targetIdx === null) return false;
    const targetBlock = blocks[targetIdx];
    const targetRow = document.querySelector(`[data-block-uid="${targetBlock.__uid}"]`);
    if (!targetRow) return false;
    const targetEditable = targetRow.querySelector('.code-input') || targetRow.querySelector('[contenteditable="true"]');
    if (!targetEditable) return false;

    const anchorNode = sel.anchorNode;
    const anchorOffset = sel.anchorOffset;
    // Focus the target editable (keydowns keep arriving for the moving end),
    // then restore the anchored selection extended to the target boundary.
    try {
      if (targetEditable.classList?.contains("code-input")) {
        // A textarea cannot be part of a DOM range selection; leave focus and
        // let native Shift+Arrow continue inside the current block.
        return false;
      }
      (targetEditable as any).focus();
      const end = dir === "down" ? { node: targetEditable, offset: 0 } : editableEnd(targetEditable);
      if (!anchorNode) return false;
      window.getSelection()?.setBaseAndExtent(anchorNode, anchorOffset, end.node, end.offset);
    } catch {
      return false;
    }
    return true;
  }

  // ---- Sidebar element context menu (Delete / Rename / Copy link / Duplicate /
  // Add to favorite / Open in new window / Open in new tab) ----
  return {
    openSlash, closeSlash, filteredCommands, renderSlashMenu, createChildElement,
    insertInlineDatabaseBlock, openInlineDatabaseChooser, closeLinkPagePicker, openLinkPagePicker,
    renderLinkPagePicker, chooseLinkPage, applyCommand, focusBlock, removeBlockWithKeyboard,
    selectBlockForKeyboard, textOffsetIn, editableTextLength, caretOffsetInEditable,
    selectionOffsetsInEditable, pointAtTextOffset, selectEditableOffsets, caretClientRect,
    focusTitleEnd, isSlidesStructuralBlock, applyBlockNav, editableEnd, extendSelectionAcrossBlocks,
    getSlash: () => slash, getLinkPagePicker: () => linkPagePicker,
  };
}
