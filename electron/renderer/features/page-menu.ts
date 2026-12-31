// Page/database context menu: type, layout, properties, export, delete and
// database actions, plus submenu rendering helpers.
import { isElementLocked, isElementPrivate, formatShortcut } from "../workspace-ui.js";
import { normalizeViewOptions, DENSITIES, FONTS, MAX_WIDTH_MIN, validateMaxWidth } from "../view-options.js";
import { SLIDES_PAGE_TYPE } from "../slides-model.js";
import { QUIZ_PAGE_TYPE } from "../quiz-model.js";
import type { ElBuilder } from "./types.js";

export interface PageMenuContext {
  el: ElBuilder;
  state: any;
  api: Record<string, any>;
  platform: string;
  showToast: (message: string) => void;
  workspaceReadonly: () => boolean;
  applyViewOption: (kind: string, id: string, patch: any) => Promise<any>;
  confirmAndDeleteElement: (kind: string, id: string, element: any) => Promise<any>;
  confirmAndDeleteRowPage: (row: any, pageId: string, title?: string) => Promise<any>;
  confirmDiscardExtension: (extId: string, extData?: any) => Promise<any>;
  contentSettings: () => any;
  exitRevisionMode: () => void;
  exportDatabaseSpreadsheet: (tableId: string, data: any, format: string) => Promise<any>;
  exportPagePdf: (pageId: string, title: string) => Promise<any>;
  fetchTableForSpreadsheet: (tableId: string) => Promise<any>;
  isRowOrTemplatePageData: (data: any) => boolean;
  openCoverPopover: (anchor: any, kind: string, id: string, current: any, initialTab?: string) => void;
  openCreateExtensionDialog: (sourceId: string, sourceData?: any) => void;
  openIconPicker: (kind: string, id: string, anchor: any) => void;
  openMergeExtensionDialog: (extId: string, extData?: any) => void;
  openPullOutOfDatabaseDialog: (pageId: string, row: any, title?: string) => void;
  openRevisionMode: (kind: string, id: string) => Promise<any>;
  openSpreadsheetImport: (tableId: string, data: any) => void;
  openTemplatesForTable: (tableId: string, data?: any) => Promise<any>;
  pageHistories: Map<string, any>;
  redoPage: (id: string) => Promise<any>;
  reloadTable: (id: string) => Promise<any>;
  reloadTableData: (id: string) => Promise<any>;
  setPageType: (pageId: string, pageType: string) => Promise<any>;
  setTableViewOptions: (kind: string, id: string, patch: any) => Promise<any>;
  setViewCover: (kind: string, id: string, cover: any, coverPos?: any) => Promise<any>;
  toggleFullWidth: (id: string) => Promise<any>;
  toggleLocked: (kind: string, id: string, locked: boolean) => Promise<any>;
  togglePrivate: (kind: string, id: string, isPrivate: boolean) => Promise<any>;
  openShareOnLanDialog?: (kind: string, id: string, title: string) => Promise<any>;
  togglePropsPanel: () => void;
  undoPage: (id: string) => Promise<any>;
  viewOptionsOf: (data: any, kind: string) => any;
  PAGE_ICONS: Record<string, string>;
}

export function createPageMenuFeature(ctx: PageMenuContext) {
  const {
    el, state, api, platform, showToast, workspaceReadonly, applyViewOption, confirmAndDeleteElement,
    confirmAndDeleteRowPage, confirmDiscardExtension, contentSettings, exitRevisionMode,
    exportDatabaseSpreadsheet, exportPagePdf, fetchTableForSpreadsheet, isRowOrTemplatePageData,
    openCoverPopover, openCreateExtensionDialog, openIconPicker, openMergeExtensionDialog,
    openPullOutOfDatabaseDialog, openRevisionMode, openSpreadsheetImport, openTemplatesForTable,
    pageHistories, redoPage, reloadTable, reloadTableData, setPageType, setTableViewOptions,
    setViewCover, toggleFullWidth, toggleLocked, togglePrivate, togglePropsPanel, undoPage,
    viewOptionsOf, PAGE_ICONS, openShareOnLanDialog,
  } = ctx;
  function renderPageMenu() {
    document.querySelectorAll(".page-menu").forEach((n: any) => n.remove());
    if (!state.pageMenu) return;
    const { x, y } = state.pageMenu;
    const kind = state.pageMenu.kind || "page";
    const id = state.pageMenu.id || state.selection.id;
    const menu = el("div", { class: "page-menu", style: `left:${x}px; top:${y}px` });
    const iconEl = (svg: any) => {
      const s = el("span", { class: "page-menu-icon" });
      if (svg) s.innerHTML = svg;
      return s;
    };
    const item = (label: any, onClick: any, checked: any = false, disabled: any = false, extra: any = null, icon: any = null) => {
      // No reserved check column: the icon (or text) starts at the menu's left
      // padding; a check mark is only rendered on the active option.
      const children = [];
      if (checked) children.push(el("span", { class: "page-menu-check" }, "✓"));
      if (icon) children.push(iconEl(icon));
      children.push(el("span", { class: "page-menu-label" }, label));
      return el("button", {
        class: `page-menu-item${disabled ? " disabled" : ""}${extra ? " " + extra : ""}`,
        onmousedown: (e: any) => { e.preventDefault(); if (disabled) return; onClick(); },
      }, ...children);
    };
    const toggleItem = (label: any, on: any, onClick: any, disabled: any = false, icon: any = null) => {
      const btn = item(label, onClick, false, disabled, null, icon);
      btn.setAttribute("role", "switch");
      btn.setAttribute("aria-checked", on ? "true" : "false");
      btn.append(el("span", { class: `page-menu-switch${on ? " on" : ""}`, "aria-hidden": "true" },
        el("span", { class: "page-menu-knob" })));
      return btn;
    };
    const sel = state.selection;
    const onCurrent = sel.kind === kind && sel.id === id && sel.data;
    const cover = kind === "page" ? sel.data?.properties?.cover : (sel.data?.cover ?? state.elements.find((e: any) => e.kind === "database" && e.id === id)?.cover);
    const rowPageNoPropsPanel = kind === "page" && onCurrent && isRowOrTemplatePageData(sel.data);
    const elCfg = state.elements.find((e: any) => e.kind === kind && e.id === id);
    const isLocked = !!(onCurrent ? isElementLocked(sel.data) : elCfg && isElementLocked(elCfg));
    const dbSourceId = kind === "database" ? (onCurrent ? sel.data?.source_table_id : elCfg?.source_table_id) : null;
    const dbIsExtension = !!dbSourceId;
    const lockItem = item(isLocked ? (kind === "page" ? "Unlock page" : "Unlock database") : (kind === "page" ? "Lock page" : "Lock database"), () => {
      closePageMenu();
      toggleLocked(kind, id, !isLocked);
    }, isLocked, false, null, isLocked ? PAGE_ICONS.unlock : PAGE_ICONS.lock);
    const targetData = onCurrent ? sel.data : elCfg;
    const localPrivate = targetData ? (targetData.private_local ?? targetData.private ?? (targetData.properties && targetData.properties.private)) === true : false;
    const effectivePrivate = isElementPrivate(targetData);
    const privateItem = effectivePrivate && !localPrivate
      ? item("Private (inherited from parent)", () => {}, true, true, null, PAGE_ICONS.private)
      : item(localPrivate ? "Allow AI & MCP access" : "Keep private from AI & MCP", () => {
          closePageMenu();
          togglePrivate(kind, id, !localPrivate);
        }, localPrivate, false, null, PAGE_ICONS.private);
    const revisionActive = !!(state.revision && state.revision.kind === kind && state.revision.id === id);
    const historyItem = state.gitStatus && state.gitStatus.repo && onCurrent ? item(revisionActive ? "Exit revision history" : "Revision history", () => {
      closePageMenu();
      if (revisionActive) exitRevisionMode(); else openRevisionMode(kind, id);
    }, false, false, null, PAGE_ICONS.history) : null;
    // View / layout options (density, font, TOC — and full width for pages) live
    // in a "Layout" submenu.
    const viewNow = onCurrent ? viewOptionsOf(sel.data, kind) : normalizeViewOptions(elCfg?.view || {});
    const databaseViewListPosition = kind === "database" && onCurrent && sel.data.view_tabs_position === "top" ? "top" : "left";
    const showRowCounts = !(kind === "database" && onCurrent && sel.data.show_view_counts === false);
    const hideAllRows = !!(kind === "database" && onCurrent && sel.data.hide_all_rows);
    const hasSavedViews = (((kind === "database" && onCurrent ? sel.data.views : elCfg?.views) || []).length > 0);
    const viewListLocked = workspaceReadonly() || isLocked;
    const setDatabaseViewListOption = async (patch: any) => {
      const r = await setTableViewOptions("database", id, patch);
      if (!r.ok) { showToast(`Database option failed: ${r.error}`); return; }
      await reloadTable(id);
    };
    const closeAndSetDatabaseViewListOption = (patch: any) => {
      closePageMenu();
      setDatabaseViewListOption(patch);
    };
    const fullWidthNow = !!(onCurrent && kind === "page" && sel.data.properties && sel.data.properties.full_width);
    const pageTypeRaw = kind === "page" && onCurrent ? sel.data?.properties?.page_type : null;
    const pageTypeNow = pageTypeRaw === SLIDES_PAGE_TYPE ? "slides" : pageTypeRaw === QUIZ_PAGE_TYPE ? "quiz" : "document";
    const pageTypeIcon = (key: string, fallback: string) => PAGE_ICONS[key] || PAGE_ICONS[fallback];
    const canChangePageType = kind === "page" && onCurrent && !isRowOrTemplatePageData(sel.data);
    const maxWidthNow = viewNow.maxWidth ?? null;
    const openMaxWidthDialog = () => {
      closePageMenu();
      const overlay = el("div", { class: "confirm-overlay" });
      const close = () => overlay.remove();
      const input = el("input", { class: "form-input", type: "text", inputmode: "numeric", placeholder: kind === "page" ? "e.g. 1200" : "e.g. 1400", value: maxWidthNow != null ? String(maxWidthNow) : "" });
      const warning = el("div", { class: "form-warning", role: "alert" });
      const hint = el("div", { class: "form-hint" }, `Width in pixels, minimum ${MAX_WIDTH_MIN}px. ${kind === "page" ? "Leave empty for the default narrow width." : "Leave empty for full width."}`);
      let valid = true;
      const applyBtn = el("button", { class: "small-btn primary", onclick: () => { if (!valid) return; apply(); } }, "Apply");
      const validate = () => {
        const res = validateMaxWidth(input.value);
        valid = res.ok;
        warning.textContent = res.ok ? "" : (res.error || "Invalid width");
        input.classList.toggle("invalid", !res.ok);
        if (res.ok) applyBtn.removeAttribute("disabled"); else applyBtn.setAttribute("disabled", "");
        return res;
      };
      const apply = async () => {
        const res = validateMaxWidth(input.value);
        if (!res.ok) { validate(); return; }
        const value = res.value;
        close();
        // Turning on a custom max width on a "Full width" page disables full width.
        if (kind === "page" && value != null && fullWidthNow) await toggleFullWidth(id);
        await applyViewOption(kind, id, { max_width: value });
      };
      overlay.append(el("div", { class: "confirm-dialog" },
        el("h3", {}, "Max width"),
        input, warning, hint,
        el("div", { class: "form-actions" },
          el("button", { class: "small-btn", onclick: async () => { close(); if (maxWidthNow != null) await applyViewOption(kind, id, { max_width: null }); } }, "Default"),
          el("button", { class: "small-btn", onclick: close }, "Cancel"),
          applyBtn,
        ),
      ));
      input.addEventListener("input", validate);
      input.addEventListener("keydown", (e: any) => { if (e.key === "Enter") { e.preventDefault(); if (valid) apply(); else validate(); } if (e.key === "Escape") close(); });
      overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(); });
      document.body.append(overlay);
      validate();
      input.focus(); input.select();
    };
    const submenuSide = { side: "right" };
    const renderRowLimitSubmenu = () => {
      if (state.pageMenu?.submenu !== "rowlimit" || kind !== "database") return;
      const sub = el("div", { class: "page-menu page-submenu" });
      const closeBoth = (fn: any) => { closePageMenu(); fn(); };
      const custom = rowLimitNow != null && ![50, 200].includes(rowLimitNow);
      sub.append(
        ...[50, 200].map((n: any) => item(`${n} pages`, () => closeBoth(() => applyRowLimit(n)), rowLimitNow === n, false, null)),
        item("Unlimited", () => closeBoth(() => applyRowLimit(null)), rowLimitNow == null, false, null),
        el("div", { class: "menu-sep" }),
        item(custom ? `Custom… (${rowLimitNow})` : "Custom…", () => { closePageMenu(); openRowLimitDialog(); }, false, false, null),
      );
      document.body.append(sub);
      const mr = menu.getBoundingClientRect();
      const sr = sub.getBoundingClientRect();
      let sx = mr.right + 4, sy = mr.top;
      if (sx + sr.width > window.innerWidth - 8) sx = Math.max(8, mr.left - sr.width - 4);
      if (sy + sr.height > window.innerHeight - 8) sy = Math.max(8, window.innerHeight - sr.height - 8);
      sub.style.left = `${Math.round(sx)}px`;
      sub.style.top = `${Math.round(sy)}px`;
    };
    const renderLayoutSubmenu = () => {
      if (state.pageMenu?.submenu !== "layout") return;
      const sub = el("div", { class: "page-menu page-submenu" });
      const closeBoth = (fn: any) => { closePageMenu(); fn(); };
      sub.append(
        el("div", { class: "menu-label" }, "Density"),
        ...DENSITIES.map((d: any) => item(d.label, () => closeBoth(() => applyViewOption(kind, id, { density: d.value })), viewNow.density === d.value, false, null,
          d.value === "compact" ? PAGE_ICONS.densityCompact : d.value === "comfy" ? PAGE_ICONS.densityComfy : PAGE_ICONS.densityNormal)),
        el("div", { class: "menu-label" }, "Font"),
        ...FONTS.map((f: any) => item(f.label, () => closeBoth(() => applyViewOption(kind, id, { font: f.value })), viewNow.font === f.value, false, null, PAGE_ICONS.font)),
        // Databases are always full width: no max width, full width toggle or
        // table of contents for them (those are page layout options).
        ...(kind === "page" ? [
          el("div", { class: "menu-sep" }),
          item(maxWidthNow != null ? `Max width: ${maxWidthNow}px` : "Max width…", () => openMaxWidthDialog(), maxWidthNow != null, false, null, PAGE_ICONS.maxWidth),
          item("Full width", () => closeBoth(() => toggleFullWidth(id)), fullWidthNow, false, null, PAGE_ICONS.fullWidth),
          item("Show table of contents", () => closeBoth(() => applyViewOption(kind, id, { toc: !viewNow.toc })), viewNow.toc, false, null, PAGE_ICONS.toc),
        ] : []),
        ...(kind === "database" ? [
          el("div", { class: "menu-sep" }),
          el("div", { class: "menu-label" }, "View list position"),
          item("Left tabs", () => closeBoth(() => setDatabaseViewListOption({ view_tabs_position: "left" })), databaseViewListPosition === "left", viewListLocked),
          item("Top tabs", () => closeBoth(() => setDatabaseViewListOption({ view_tabs_position: "top" })), databaseViewListPosition === "top", viewListLocked),
          el("div", { class: "menu-label" }, "View list"),
          toggleItem("Show page counts", showRowCounts, () => closeBoth(() => setDatabaseViewListOption({ show_view_counts: !showRowCounts })), viewListLocked),
        ] : []),
      );
      document.body.append(sub);
      const mr = menu.getBoundingClientRect();
      const sr = sub.getBoundingClientRect();
      let sx = mr.right + 4, sy = mr.top;
      if (sx + sr.width > window.innerWidth - 8) {
        sx = Math.max(8, mr.left - sr.width - 4);
        submenuSide.side = "left";
      } else {
        submenuSide.side = "right";
      }
      if (sy + sr.height > window.innerHeight - 8) sy = Math.max(8, window.innerHeight - sr.height - 8);
      sub.style.left = `${Math.round(sx)}px`;
      sub.style.top = `${Math.round(sy)}px`;
      const chev = menu.querySelector(".page-menu-chevron");
      if (chev) chev.textContent = submenuSide.side === "left" ? "‹" : "›";
    };
    const renderExportSubmenu = () => {
      if (state.pageMenu?.submenu !== "export" || kind !== "database") return;
      const sub = el("div", { class: "page-menu page-submenu", style: "width:250px" });
      const closeBoth = (fn: any) => { closePageMenu(); fn(); };
      const d = onCurrent ? sel.data : null;
      sub.append(
        item("Excel workbook (.xlsx)", () => closeBoth(() => exportDatabaseSpreadsheet(id, d, "xlsx")), false, false, null, PAGE_ICONS.exportData),
        item("OpenDocument spreadsheet (.ods)", () => closeBoth(() => exportDatabaseSpreadsheet(id, d, "ods")), false, false, null, PAGE_ICONS.exportData),
      );
      document.body.append(sub);
      const mr = menu.getBoundingClientRect();
      const sr = sub.getBoundingClientRect();
      let sx = mr.right + 4, sy = mr.top;
      if (sx + sr.width > window.innerWidth - 8) sx = Math.max(8, mr.left - sr.width - 4);
      if (sy + sr.height > window.innerHeight - 8) sy = Math.max(8, window.innerHeight - sr.height - 8);
      sub.style.left = `${Math.round(sx)}px`;
      sub.style.top = `${Math.round(sy)}px`;
    };
    const renderPageTypeSubmenu = () => {
      if (state.pageMenu?.submenu !== "pagetype" || !canChangePageType) return;
      const sub = el("div", { class: "page-menu page-submenu", style: "width:225px" });
      const closeBoth = (fn: any) => { closePageMenu(); fn(); };
      const locked = workspaceReadonly() || isLocked;
      sub.append(
        item("Document", () => closeBoth(() => { void setPageType(id, "document"); }), pageTypeNow !== "slides" && pageTypeNow !== "quiz", locked, null, PAGE_ICONS.openFile),
        item("Slides", () => closeBoth(() => { void setPageType(id, SLIDES_PAGE_TYPE); }), pageTypeNow === "slides", locked, null, PAGE_ICONS.slides),
        item("Quiz", () => closeBoth(() => { void setPageType(id, QUIZ_PAGE_TYPE); }), pageTypeNow === "quiz", locked, null, pageTypeIcon("slides", "slides")),
        el("div", { class: "filter-name-hint", style: "padding:4px 8px" }, "Slides split on --- lines; Quiz splits questions on --- and uses [x] answers."),
      );
      document.body.append(sub);
      const mr = menu.getBoundingClientRect();
      const sr = sub.getBoundingClientRect();
      let sx = mr.right + 4, sy = mr.top;
      if (sx + sr.width > window.innerWidth - 8) sx = Math.max(8, mr.left - sr.width - 4);
      if (sy + sr.height > window.innerHeight - 8) sy = Math.max(8, window.innerHeight - sr.height - 8);
      sub.style.left = `${Math.round(sx)}px`;
      sub.style.top = `${Math.round(sy)}px`;
    };
    const shareLabel = "Share on LAN…";
    let pageTypeItem = null;
    if (canChangePageType) {
      pageTypeItem = item("Page type", () => {
        state.pageMenu.submenu = state.pageMenu.submenu === "pagetype" ? null : "pagetype";
        renderPageMenu();
      }, false, false, "has-submenu", PAGE_ICONS.slides);
      pageTypeItem.append(el("span", { class: "page-menu-chevron" }, state.pageMenu.submenu === "pagetype" ? "‹" : "›"));
    }
    const layoutItem = item("Layout", () => {
      state.pageMenu.submenu = state.pageMenu.submenu === "layout" ? null : "layout";
      renderPageMenu();
    }, false, false, "has-submenu", PAGE_ICONS.layout);
    layoutItem.append(el("span", { class: "page-menu-chevron" }, state.pageMenu.submenu === "layout" ? "‹" : "›"));
    // Row limit submenu (databases only): 50 / 200 / Unlimited / Custom…
    const rowLimitNow = viewNow.rowLimit ?? null;
    const openRowLimitDialog = () => {
      const overlay = el("div", { class: "confirm-overlay" });
      const close = () => overlay.remove();
      const input = el("input", { class: "confirm-input", type: "number", min: "1", step: "1", placeholder: "e.g. 100", value: rowLimitNow != null ? String(rowLimitNow) : "" });
      const warning = el("div", { class: "form-warning", role: "alert" });
      const apply = async () => {
        const text = input.value.trim();
        const n = Number(text);
        if (!text || !Number.isInteger(n) || n <= 0) { warning.textContent = "Enter a positive whole number (or choose Unlimited)."; return; }
        close();
        await applyViewOption(kind, id, { row_limit: n });
        delete state.tablePage[id];
        await reloadTableData(id);
      };
      overlay.append(el("div", { class: "confirm-dialog" },
        el("h3", {}, "Page limit"),
        input, warning,
        el("div", { class: "form-hint" }, "How many pages the table loads at a time. More can always be loaded with Load more — the data itself is unchanged."),
        el("div", { class: "form-actions" },
          el("button", { class: "small-btn", onclick: close }, "Cancel"),
          el("button", { class: "small-btn primary-btn", onclick: apply }, "Apply"),
        ),
      ));
      input.addEventListener("keydown", (e: any) => { if (e.key === "Enter") { e.preventDefault(); apply(); } if (e.key === "Escape") { e.preventDefault(); close(); } });
      overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(); });
      document.body.append(overlay);
      input.focus(); input.select();
    };
    const applyRowLimit = async (value: any) => {
      closePageMenu();
      await applyViewOption(kind, id, { row_limit: value });
      delete state.tablePage[id];
      await reloadTableData(id);
    };
    let rowLimitItem = null;
    if (kind === "database") {
      rowLimitItem = item("Page limit", () => {
        state.pageMenu.submenu = state.pageMenu.submenu === "rowlimit" ? null : "rowlimit";
        renderPageMenu();
      }, false, false, "has-submenu", PAGE_ICONS.rows);
      rowLimitItem.append(el("span", { class: "page-menu-chevron" }, state.pageMenu.submenu === "rowlimit" ? "‹" : "›"));
    }
    let exportItem = null;
    if (kind === "database" && api.exportSpreadsheet) {
      exportItem = item("Export data", () => {
        state.pageMenu.submenu = state.pageMenu.submenu === "export" ? null : "export";
        renderPageMenu();
      }, false, false, "has-submenu", PAGE_ICONS.exportData);
      exportItem.append(el("span", { class: "page-menu-chevron" }, state.pageMenu.submenu === "export" ? "‹" : "›"));
    }
    let importDataItem = null;
    if (kind === "database" && api.pickSpreadsheetImport) {
      importDataItem = item("Import data…", async () => {
        closePageMenu();
        const d = onCurrent ? sel.data : await fetchTableForSpreadsheet(id);
        if (!d) return;
        await openSpreadsheetImport(id, d);
      }, false, workspaceReadonly() || isLocked, null, PAGE_ICONS.importData);
    }
    let allRowsTabItem = null;
    if (kind === "database" && hasSavedViews) {
      allRowsTabItem = toggleItem('Show "All pages" tab', !hideAllRows, () => closeAndSetDatabaseViewListOption({ hide_all_rows: !hideAllRows }), viewListLocked);
    }
    if (kind === "page" && onCurrent) {
      const hist = pageHistories.get(id);
      // Undo / redo as icon buttons in the top row (white monochrome svgs).
      const iconBtn = (title: any, disabled: any, svg: any, fn: any) => {
        const b = el("button", {
          class: `page-menu-icon-btn${disabled ? " disabled" : ""}`,
          title,
          "aria-label": title,
          onmousedown: (e: any) => { e.preventDefault(); if (disabled) return; closePageMenu(); fn(); },
        }, iconEl(svg));
        return b;
      };
      const undoIcon = '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.5 2.5 7 6 10.5"/><path d="M2.5 7h6.8a3.7 3.7 0 0 1 0 7.4H6.5"/></svg>';
      const redoIcon = '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3.5 13.5 7 10 10.5"/><path d="M13.5 7H6.7a3.7 3.7 0 0 0 0 7.4h2.8"/></svg>';
      menu.append(
        el("div", { class: "page-menu-icons" },
          iconBtn(`Undo (${formatShortcut("Z", platform)})`, !(hist && hist.canUndo()), undoIcon, () => undoPage(id)),
          iconBtn(`Redo (${formatShortcut("Shift+Z", platform)})`, !(hist && hist.canRedo()), redoIcon, () => redoPage(id)),
        ),
        el("div", { class: "menu-sep" }),
        ...(pageTypeItem ? [pageTypeItem] : []),
        layoutItem,
        lockItem,
        privateItem,
        item(shareLabel, () => { closePageMenu(); void openShareOnLanDialog?.(kind, id, (onCurrent && sel.data?.title) || elCfg?.title || id); }, false, false, null, PAGE_ICONS.share),
        ...(historyItem ? [historyItem, el("div", { class: "menu-sep" })] : []),
        ...(historyItem ? [] : [el("div", { class: "menu-sep" })]),
        item("Change icon…", () => { const r = menu.getBoundingClientRect(); closePageMenu(); openIconPicker(kind, id, { getBoundingClientRect: () => r }); }, false, false, null, PAGE_ICONS.icon),
        contentSettings().allow_cover_images ? item(cover ? "Change cover" : "Add cover", () => { const r = menu.getBoundingClientRect(); closePageMenu(); openCoverPopover({ getBoundingClientRect: () => r }, kind, id, cover || null, "upload"); }, false, false, null, PAGE_ICONS.image) : "",
        cover ? item("Remove cover", () => { closePageMenu(); setViewCover(kind, id, null); }, false, false, null, PAGE_ICONS.coverOff) : "",
        el("div", { class: "menu-sep" }),
        rowPageNoPropsPanel ? null : item(state.propsPanelOpen ? "Hide properties panel" : "Show properties panel", () => {
          closePageMenu();
          state.propsPanelOpen = !state.propsPanelOpen;
          togglePropsPanel();
        }, state.propsPanelOpen, false, null, PAGE_ICONS.panel),
        rowPageNoPropsPanel ? null : el("div", { class: "menu-sep" }),
        item("Clean unused assets", async () => {
          closePageMenu();
          const r = await api.request("clean_orphaned_assets", {});
          if (!r.ok) { showToast(`Clean failed: ${r.error}`); return; }
          const n = (r.result?.removed || []).length;
          showToast(n ? `Removed ${n} unused asset${n === 1 ? "" : "s"}` : "No unused assets");
        }, false, false, null, PAGE_ICONS.clean),
        item("Export as PDF…", () => {
          closePageMenu();
          void exportPagePdf(id, sel.data?.title || "page");
        }, false, false, null, PAGE_ICONS.exportData),
        item("Open file in default app", () => {
          closePageMenu();
          if (!sel.data.path) return;
          const rel = ["docs", sel.data.path].join("/");
          api.openPath(rel).then((r: any) => {
            if (r && !r.ok) showToast(`Couldn't open file: ${r.error || "unknown error"}`);
          }).catch((err: any) => showToast(`Couldn't open file: ${err?.message || err}`));
        }, false, false, null, PAGE_ICONS.openFile),
        ...(sel.data?.row ? [item("Pull out of database…", () => {
          closePageMenu();
          openPullOutOfDatabaseDialog(id, sel.data.row, sel.data.title || "");
        }, false, workspaceReadonly() || isLocked, null, PAGE_ICONS.pullOut)] : []),
        el("div", { class: "menu-sep" }),
        item("Delete page", () => {
          closePageMenu();
          if (kind === "page" && onCurrent && sel.data?.row?.row_id) {
            void confirmAndDeleteRowPage(sel.data.row, id, sel.data.title || "");
            return;
          }
          confirmAndDeleteElement(kind, id, elCfg || (onCurrent ? sel.data : null));
        }, false, workspaceReadonly() || isLocked, "danger", PAGE_ICONS.trash),
      );
    } else if (kind === "database") {
      const dataItems = [
        ...(importDataItem ? [importDataItem] : []),
        ...(exportItem ? [exportItem] : []),
      ];
      menu.append(
        layoutItem,
        rowLimitItem,
        ...(allRowsTabItem ? [allRowsTabItem] : []),
        item("Templates…", () => {
          const d = onCurrent ? sel.data : null;
          closePageMenu();
          openTemplatesForTable(id, d);
        }, false, false, null, PAGE_ICONS.rows),
        dbIsExtension
          ? item("Merge extension into source…", () => {
              closePageMenu();
              openMergeExtensionDialog(id, elCfg || (onCurrent ? sel.data : null));
            }, false, workspaceReadonly() || isLocked, null, PAGE_ICONS.check)
          : item("Create extension…", () => {
              closePageMenu();
              openCreateExtensionDialog(id, onCurrent ? sel.data : elCfg);
            }, false, workspaceReadonly() || isLocked, null, PAGE_ICONS.rows),
        ...(dataItems.length ? [el("div", { class: "menu-sep" }), ...dataItems] : []),
        el("div", { class: "menu-sep" }),
        lockItem,
        privateItem,
        item(shareLabel, () => { closePageMenu(); void openShareOnLanDialog?.(kind, id, (onCurrent && sel.data?.name) || elCfg?.title || id); }, false, false, null, PAGE_ICONS.share),
        ...(historyItem ? [historyItem, el("div", { class: "menu-sep" })] : []),
        ...(historyItem ? [] : [el("div", { class: "menu-sep" })]),
        item("Change icon…", () => { const r = menu.getBoundingClientRect(); closePageMenu(); openIconPicker(kind, id, { getBoundingClientRect: () => r }); }, false, false, null, PAGE_ICONS.icon),
        contentSettings().allow_cover_images ? item(cover ? "Change cover" : "Add cover", () => { const r = menu.getBoundingClientRect(); closePageMenu(); openCoverPopover({ getBoundingClientRect: () => r }, kind, id, cover || null, "upload"); }, false, false, null, PAGE_ICONS.image) : "",
        cover ? item("Remove cover", () => { closePageMenu(); setViewCover(kind, id, null); }, false, false, null, PAGE_ICONS.coverOff) : "",
        el("div", { class: "menu-sep" }),
        item(state.propsPanelOpen ? "Hide properties panel" : "Show properties panel", () => {
          closePageMenu();
          state.propsPanelOpen = !state.propsPanelOpen;
          togglePropsPanel();
        }, state.propsPanelOpen, false, null, PAGE_ICONS.panel),
        el("div", { class: "menu-sep" }),
        item("Clean unused assets", async () => {
          closePageMenu();
          const r = await api.request("clean_orphaned_assets", {});
          if (!r.ok) { showToast(`Clean failed: ${r.error}`); return; }
          const n = (r.result?.removed || []).length;
          showToast(n ? `Removed ${n} unused asset${n === 1 ? "" : "s"}` : "No unused assets");
        }, false, false, null, PAGE_ICONS.clean),
        el("div", { class: "menu-sep" }),
        dbIsExtension
          ? item("Discard extension", () => { closePageMenu(); confirmDiscardExtension(id, elCfg || (onCurrent ? sel.data : null)); }, false, workspaceReadonly() || isLocked, "danger", PAGE_ICONS.trash)
          : item("Delete database", () => { closePageMenu(); confirmAndDeleteElement(kind, id, elCfg || (onCurrent ? sel.data : null)); }, false, workspaceReadonly() || isLocked, "danger", PAGE_ICONS.trash),
      );
    }
    document.body.append(menu);
    requestAnimationFrame(() => {
      const r = menu.getBoundingClientRect();
      if (r.right > window.innerWidth - 8) menu.style.left = `${Math.max(8, window.innerWidth - r.width - 8)}px`;
      if (r.bottom > window.innerHeight - 8) menu.style.top = `${Math.max(8, window.innerHeight - r.height - 8)}px`;
      renderPageTypeSubmenu();
      renderLayoutSubmenu();
      renderRowLimitSubmenu();
      renderExportSubmenu();
    });
  }

  function closePageMenu() {
    state.pageMenu = null;
    document.querySelectorAll(".page-menu").forEach((n: any) => n.remove());
  }
  return { renderPageMenu, closePageMenu };
}
