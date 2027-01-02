// App shell rendering: full render, sidebar resizer/global dismissal, card/view
// chrome helpers, scroll-anchored main rerender and column drag handling.
import { gitShortcutAction, isSettingsShortcut, isAiChatShortcut, isNewAiChatShortcut, isAiModeCycleShortcut } from "../workspace-ui.js";
import { pickScrollAnchor, scrollTopForAnchor } from "../main-scroll.js";
import { isSidebarToggleShortcut, compactRecentShortcutIndex, firstWorkspaceElement } from "../sidebar-model.js";
import { normalizeFontOptions } from "../themes.js";
import { isSuperMenuShortcut } from "../super-menu.js";
import type { ElBuilder } from "./types.js";

export interface AppShellContext {
  renderDiagnosticsOverlay?: () => void;
  adoptMeta: any;
  adoptOmarchyTheme: any;
  adoptUiPrefs: any;
  aiModeCycleFromKeyboard: any;
  aiPanelPlacement: any;
  api: any;
  applyTheme: any;
  applyUpdateProgress: any;
  attachmentUrl: any;
  clearBlockSelection: any;
  closeBlockMenu: any;
  closeDbRowMenu: any;
  closeFuzzyFinder: any;
  closeIconPicker: any;
  closeKeyboardShortcuts: any;
  closeLinkPagePicker: any;
  closeNewPageMenu: any;
  closePageMenu: any;
  closeSidebarMenu: any;
  closeSidebarOverlay: any;
  closeSidebarRename: any;
  closeSlash: any;
  closeSuperMenu: any;
  closeTab: any;
  closeTableCtxMenu: any;
  closeTableCtxMenuIfOutside: any;
  closeViewPicker: any;
  closeWorkspaceMenu: any;
  closeWorkspaceMenuIfOutside: any;
  compactRecentEntries: any;
  compactSidebarNeedsRender: any;
  contentSettings: any;
  coverGradient: any;
  coverKind: any;
  coverPosOf: any;
  currentReadonly: any;
  cycleAiMode: any;
  deleteSelectedBlocks: any;
  el: ElBuilder;
  ensureSidebarRowVisible: any;
  ensureWorkspaceMigrations: any;
  getAiPanelEl: () => any;
  getBlockMenu: () => any;
  getIconPicker: () => any;
  getLinkPagePicker: () => any;
  getNewPageMenu: () => any;
  getSidebarMenu: () => any;
  getSidebarRename: () => any;
  getSlash: () => any;
  handleInlineFormatShortcut: any;
  handleSlidesPresenterClosed: any;
  handleSlidesPresenterCommand: any;
  handleWorkspaceFileChange: any;
  hideChartTooltip: any;
  hideFormatBar: any;
  homeConfig: any;
  isFuzzyOpen: any;
  isShortcutsOverlayOpen: any;
  isSuperMenuOpen: any;
  loadElement: any;
  normalizeThemeForApp: any;
  openCoverPopover: any;
  openElement: any;
  openFuzzyFinder: any;
  openNewPageMenu: any;
  openSettings: any;
  openSuperMenu: any;
  pushHistory: any;
  queueViewTabsResponsive: any;
  redoPage: any;
  refresh: any;
  refreshAiChats: any;
  refreshAiPlacement: any;
  refreshAiPrefs: any;
  refreshAiWorkspace: any;
  refreshDbScrollAffordances: any;
  refreshGitStatus: any;
  renderAudioBar: any;
  renderCardModal: any;
  renderCardModalToolbar: any;
  renderCustomTopBar: any;
  renderGitProgressDock: any;
  renderMain: any;
  renderPropsPanel: any;
  renderSidebar: any;
  renderSlashMenu: any;
  renderTopStrip: any;
  renderVideoBar: any;
  renderViewTopbar: any;
  resetDbRenderMoreObserver: any;
  scheduleGitSyncOnChange: any;
  setViewCover: any;
  startCoverReposition: any;
  startNewAiChat: any;
  state: any;
  syncAiPanel: any;
  syncAiPanelWidth: any;
  syncAudioUi: any;
  syncWindowPresence: any;
  teardownPageToc: any;
  toggleAiChat: any;
  toggleSidebar: any;
  triggerGitSync: any;
  undoPage: any;
  updateCustomTopBarMaxButton: any;
  updatePagePresenceBanners: any;
  workspaceReadonly: any;
}

export function createAppShellFeature(ctx: AppShellContext) {
  const { adoptMeta, adoptOmarchyTheme, adoptUiPrefs, aiModeCycleFromKeyboard, aiPanelPlacement, api, applyTheme, applyUpdateProgress, attachmentUrl, clearBlockSelection, closeBlockMenu, closeDbRowMenu, closeFuzzyFinder, closeIconPicker, closeKeyboardShortcuts, closeLinkPagePicker, closeNewPageMenu, closePageMenu, closeSidebarMenu, closeSidebarOverlay, closeSidebarRename, closeSlash, closeSuperMenu, closeTab, closeTableCtxMenu, closeTableCtxMenuIfOutside, closeViewPicker, closeWorkspaceMenu, closeWorkspaceMenuIfOutside, compactRecentEntries, compactSidebarNeedsRender, contentSettings, coverGradient, coverKind, coverPosOf, currentReadonly, cycleAiMode, deleteSelectedBlocks, el, ensureSidebarRowVisible, ensureWorkspaceMigrations, getAiPanelEl, getBlockMenu, getIconPicker, getLinkPagePicker, getNewPageMenu, getSidebarMenu, getSidebarRename, getSlash, handleInlineFormatShortcut, handleSlidesPresenterClosed, handleSlidesPresenterCommand, handleWorkspaceFileChange, hideChartTooltip, hideFormatBar, homeConfig, isFuzzyOpen, isShortcutsOverlayOpen, isSuperMenuOpen, loadElement, normalizeThemeForApp, openCoverPopover, openElement, openFuzzyFinder, openNewPageMenu, openSettings, openSuperMenu, pushHistory, queueViewTabsResponsive, redoPage, refresh, refreshAiChats, refreshAiPlacement, refreshAiPrefs, refreshAiWorkspace, refreshDbScrollAffordances, refreshGitStatus, renderAudioBar, renderCardModal, renderCardModalToolbar, renderCustomTopBar, renderGitProgressDock, renderMain, renderPropsPanel, renderSidebar, renderSlashMenu, renderTopStrip, renderVideoBar, renderViewTopbar, resetDbRenderMoreObserver, scheduleGitSyncOnChange, setViewCover, startCoverReposition, startNewAiChat, state, syncAiPanel, syncAiPanelWidth, syncAudioUi, syncWindowPresence, teardownPageToc, toggleAiChat, toggleSidebar, triggerGitSync, undoPage, updateCustomTopBarMaxButton, updatePagePresenceBanners, workspaceReadonly } = ctx;
  function render() {
    hideChartTooltip();
    closeDbRowMenu();
    closeViewPicker();
    resetDbRenderMoreObserver();
    teardownPageToc();
    const prevSidebarSections = document.querySelector(".sidebar .sidebar-sections, .sidebar-hover-panel .sidebar-sections");
    const prevSidebarScroll = prevSidebarSections ? prevSidebarSections.scrollTop : 0;
    const modal = state.cardModal;
    const modalSelection = modal ? state.selection : null;
    if (modal) state.selection = modal.previous.selection;
    const app: any = document.querySelector("#app");
    app.style.setProperty("--sidebar-width", `${state.sidebarWidth}px`);
    app.dataset.aiPlacement = aiPanelPlacement();
    syncAiPanelWidth();
    const drawingFocusActive = !!(state.drawingFocus && state.selection.kind === "page" && state.selection.id === state.drawingFocus.pageId && !modal);
    const customTopBarActive = state.uiPrefs.customTopBarActive === true;
    app.classList.toggle("drawing-focus-active", drawingFocusActive);
    app.classList.toggle("has-custom-topbar", customTopBarActive);
    const controlsSideLeft = customTopBarActive && state.uiPrefs.drawsWindowControls !== false && state.uiPrefs.windowControlsSide === "left";
    app.classList.toggle("controls-left", controlsSideLeft);
    app.classList.toggle("controls-style-mac", state.uiPrefs.windowControlsStyle === "mac");
    app.dataset.windowControls = customTopBarActive ? String(state.uiPrefs.windowControlsStyle || "baseless") : "";
    const sidebar = state.sidebarMode === "hidden" ? null : renderSidebar();
    if (sidebar && state.sidebarMode === "expanded") sidebar.append(renderSidebarResizer(sidebar));
    const panel = state.propsPanelOpen ? renderPropsPanel(state.selection) : null;
    const oldPanel = getAiPanelEl();
    const oldOpen = !!(oldPanel && oldPanel.classList.contains("open") && !oldPanel.classList.contains("closing"));
    const contentBody = el("div", { class: "content-body" },
      el("div", { class: "content-main" },
        renderViewTopbarRow(),
        panel,
        el("div", { class: "main-row" }, renderMain()),
      ),
    );
    markMainStale(app);
    app.replaceChildren(
      ...(customTopBarActive ? [renderCustomTopBar()] : []),
      ...(sidebar ? [sidebar] : []),
      el(
        "div",
        { class: "content" },
        renderTopStrip(),
        contentBody,
        renderAudioBar(),
        renderVideoBar(),
        renderGitProgressDock(),
      ),
    );
    syncAiPanel(contentBody, oldPanel, oldOpen);
    if (typeof ctx.renderDiagnosticsOverlay === "function") ctx.renderDiagnosticsOverlay();
    if (modal) {
      state.selection = modalSelection;
      renderCardModal();
    }
    syncAudioUi();
    queueViewTabsResponsive();
    syncWindowPresence();
    // Preserve the sidebar's exact scroll position across rebuilds, then only
    // scroll if the active row is completely outside the viewport (e.g. opened
    // via search/link/history). Clicking a visible row must never move it.
    for (const sc of document.querySelectorAll(".sidebar .sidebar-sections, .sidebar-hover-panel .sidebar-sections")) {
      if (sc.scrollTop !== prevSidebarScroll) sc.scrollTop = prevSidebarScroll;
    }
    requestAnimationFrame(() => {
      const scroller = document.querySelector(".sidebar .sidebar-sections, .sidebar-hover-panel .sidebar-sections");
      const active = document.querySelector(".sidebar .sidebar-row.active, .sidebar-hover-panel .sidebar-row.active");
      if (active && scroller) ensureSidebarRowVisible(scroller, active);
      const aiMessages = document.querySelector(".ai-messages");
      if (aiMessages) aiMessages.scrollTop = aiMessages.scrollHeight;
    });
  }

  /** Full-bleed cover banner, rendered in the app frame directly under the view
   *  top bar (100% width, fixed height, spans the whole content column). */
  function renderCoverBanner(kind: any, id: any, data: any) {
    const isPage = kind === "page";
    const cover = isPage ? data?.properties?.cover : data?.cover;
    if (!cover) return null; // no cover: "+ Add cover" lives inline in the view chrome
    const coverPos = coverPosOf(kind, data);
    const isGradient = coverKind(cover) === "gradient";
    const img = isGradient
      ? el("div", { class: "view-cover-img view-cover-gradient", style: `background: ${coverGradient(cover)}` })
      : el("img", {
          class: "view-cover-img", src: attachmentUrl(cover), alt: "", draggable: "false",
          style: `object-position: 50% ${coverPos}%`,
        });
    if (!isGradient) img.onmousedown = (e: any) => startCoverReposition(e, kind, id, data, img);
    const allowCover = contentSettings().allow_cover_images;
    return el("div", { class: "view-cover" },
      img,
      el("div", { class: "view-cover-actions" },
        allowCover ? el("button", { class: "view-cover-btn", title: "Change cover", onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); openCoverPopover(e.currentTarget, kind, id, cover, "upload"); } }, "Change image") : null,
        allowCover ? el("button", { class: "view-cover-btn", title: "Choose a color gradient", onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); openCoverPopover(e.currentTarget, kind, id, cover, "gradient"); } }, "Gradient") : null,
        el("button", { class: "view-cover-btn", title: "Remove cover", onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); setViewCover(kind, id, null); } }, "Remove"),
      ),
    );
  }

  /** View top bar (breadcrumbs + favorite + ⋯) + cover banner, in the app frame. */
  function renderViewTopbarRow() {
    const sel = state.selection;
    let bar = null, fullWidth = false;
    if (sel.kind === "page" && sel.data) {
      bar = renderViewTopbar(sel, { kind: "page", id: sel.id, data: sel.data, title: sel.data.title || "" });
      fullWidth = !!(sel.data.properties && sel.data.properties.full_width);
    } else if (sel.kind === "database" && sel.data) {
      const sidEl = state.elements.find((e: any) => e.kind === "database" && e.id === sel.id);
      const data = { favorite: !!sidEl?.favorite, cover: sel.data.cover ?? sidEl?.cover ?? null, cover_pos: sel.data.cover_pos ?? sidEl?.cover_pos ?? null };
      bar = renderViewTopbar(sel, { kind: "database", id: sel.id, data, title: sel.data.name || "Untitled database" });
    }
    if (!bar) return null;
    return el("div", { class: `view-frame${fullWidth ? " full" : ""}` }, bar);
  }

  /** Cover banner for the current selection (inside the scrolling page content). */
  function renderViewCoverSlot() {
    const sel = state.selection;
    if (sel.kind === "page" && sel.data) return renderCoverBanner("page", sel.id, sel.data);
    if (sel.kind === "database" && sel.data) {
      const sidEl = state.elements.find((e: any) => e.kind === "database" && e.id === sel.id);
      const data = { cover: sel.data.cover ?? sidEl?.cover ?? null, cover_pos: sel.data.cover_pos ?? sidEl?.cover_pos ?? null };
      return renderCoverBanner("database", sel.id, data);
    }
    return null;
  }

  /** Drag handle on the sidebar's right edge — resizes it (persisted). */
  function renderSidebarResizer(sidebarEl: any) {
    const rz = el("div", { class: "sidebar-resizer", title: "Drag to resize · double-click to reset" });
    rz.addEventListener("mousedown", (startEv: any) => {
      startEv.preventDefault();
      const startX = startEv.clientX;
      const startW = state.sidebarWidth;
      rz.classList.add("dragging");
      document.body.classList.add("resizing-sidebar");
      const onMove = (ev: any) => {
        const w = Math.max(180, Math.min(640, Math.round(startW + (ev.clientX - startX))));
        state.sidebarWidth = w;
        (document.querySelector("#app") as HTMLElement).style.setProperty("--sidebar-width", `${w}px`);
      };
      const onUp = () => {
        rz.classList.remove("dragging");
        document.body.classList.remove("resizing-sidebar");
        document.removeEventListener("mousemove", onMove);
        document.removeEventListener("mouseup", onUp);
        localStorage.setItem("baseless.sidebarWidth", String(state.sidebarWidth));
      };
      document.addEventListener("mousemove", onMove);
      document.addEventListener("mouseup", onUp);
    });
    rz.addEventListener("dblclick", () => {
      state.sidebarWidth = 250;
      (document.querySelector("#app") as HTMLElement).style.setProperty("--sidebar-width", "250px");
      localStorage.setItem("baseless.sidebarWidth", "250");
    });
    return rz;
  }

  // Close the block context menu on outside click / Escape.
  document.addEventListener("scroll", () => { if (getSlash()) renderSlashMenu(); }, true);
  window.addEventListener("resize", () => {
    if (getSlash()) renderSlashMenu();
    if (compactSidebarNeedsRender()) render();
    refreshAiPlacement();
    queueViewTabsResponsive();
  });
  document.addEventListener("mousedown", (e: any) => {
    if (state.sidebarOverlayOpen && !e.target.closest?.(".sidebar-hover-panel") && !e.target.closest?.(".compact-overlay-btn")) closeSidebarOverlay();
    if (getBlockMenu() && !e.target.closest?.(".block-menu") && !e.target.closest?.(".block-handle")) closeBlockMenu();
    if (getSlash() && !e.target.closest?.(".getSlash()-menu") && !e.target.closest?.(".block-editable")) closeSlash();
    if (getIconPicker() && !e.target.closest?.(".icon-picker") && !e.target.closest?.(".icon-btn") && !e.target.closest?.(".icon-picker-anchor")) closeIconPicker();
    if (getSidebarMenu() && !e.target.closest?.(".sidebar-menu") && !e.target.closest?.(".sidebar-dots")) closeSidebarMenu();
    if (state.pageMenu && !e.target.closest?.(".page-menu") && !e.target.closest?.(".page-more-btn")) closePageMenu();
    closeWorkspaceMenuIfOutside(e.target);
    if (state.overallCalendar.sourcesOpen && !e.target.closest?.(".overall-calendar-source-drawer, .overall-calendar-sources-btn")) {
      state.overallCalendar.sourcesOpen = false;
      if (state.selection.kind === "calendar") render();
    }
    closeTableCtxMenuIfOutside(e.target);
    if (getLinkPagePicker() && !e.target.closest?.(".linkpage-picker") && !e.target.closest?.(".getSlash()-menu")) closeLinkPagePicker();
    if (getSidebarRename() && !e.target.closest?.(".sidebar-rename")) closeSidebarRename();
    if (state.ai.modeMenuOpen && !e.target.closest?.(".ai-mode-select")) {
      state.ai.modeMenuOpen = false;
      const menu = document.querySelector(".ai-mode-menu");
      if (menu) menu.remove();
      const trigger = document.querySelector(".ai-mode-trigger");
      if (trigger) trigger.setAttribute("aria-expanded", "false");
    }
    if (state.ai.chatsMenuOpen && !e.target.closest?.(".ai-chats-select")) {
      state.ai.chatsMenuOpen = false;
      const menu = document.querySelector(".ai-chats-menu");
      if (menu) menu.remove();
      const trigger = document.querySelector(".ai-chats-trigger");
      if (trigger) trigger.setAttribute("aria-expanded", "false");
    }
  });
  document.addEventListener("keydown", (e: any) => {
    if (isShortcutsOverlayOpen()) {
      if (e.key === "Escape") { e.preventDefault(); closeKeyboardShortcuts(); }
      return;
    }
    if (isSuperMenuOpen()) {
      if (e.key === "Escape") { e.preventDefault(); closeSuperMenu(); }
      return;
    }
    if (isSuperMenuShortcut(e)) {
      e.preventDefault();
      openSuperMenu("main");
      return;
    }
    if (isFuzzyOpen()) {
      if (e.key === "Escape") { e.preventDefault(); closeFuzzyFinder(); }
      return;
    }
    if (getNewPageMenu()) { getNewPageMenu().onKey(e); if (!getNewPageMenu()) return; return; }
    if ((state.ai.modeMenuOpen || state.ai.chatsMenuOpen) && e.key === "Escape") {
      e.preventDefault();
      state.ai.modeMenuOpen = false;
      state.ai.chatsMenuOpen = false;
      render();
      return;
    }
    // Inline text formatting shortcuts while page text is selected.
    if (handleInlineFormatShortcut(e)) return;
    // Compact sidebar: Ctrl/Cmd+Shift+1..5 jumps to the visible recent page/database.
    const recentIdx = compactRecentShortcutIndex(e);
    if (recentIdx && state.sidebarMode === "compact") {
      const ae = document.activeElement;
      if (!(ae?.matches?.("input, textarea") || (ae as any)?.isContentEditable)) {
        const entry = compactRecentEntries()[recentIdx];
        if (entry) {
          e.preventDefault();
          openElement(entry.kind, entry.id);
          return;
        }
      }
    }
    // Assistant shortcuts: Ctrl/Cmd+Shift+A opens chat; Ctrl/Cmd+Shift+N starts a new chat.
    if (isAiChatShortcut(e)) {
      e.preventDefault();
      toggleAiChat();
      return;
    }
    if (isNewAiChatShortcut(e)) {
      e.preventDefault();
      startNewAiChat();
      return;
    }
    // Shift+Tab cycles assistant modes while the assistant is open.
    if (isAiModeCycleShortcut(e) && aiModeCycleFromKeyboard()) {
      e.preventDefault();
      cycleAiMode();
      return;
    }
    // Ctrl/Cmd+, opens Settings.
    if (isSettingsShortcut(e)) {
      e.preventDefault();
      openSettings();
      return;
    }
    // Git shortcuts: Ctrl/Cmd+Shift+U push, +L pull, +S sync.
    const gitAction = gitShortcutAction(e);
    if (gitAction) {
      const ae = document.activeElement;
      if (ae?.matches?.("input, textarea") || (ae as any)?.isContentEditable) return;
      e.preventDefault();
      triggerGitSync(gitAction);
      return;
    }
    // Ctrl/Cmd+Shift+B (any layout): cycle sidebar modes.
    if (isSidebarToggleShortcut(e)) {
      e.preventDefault();
      toggleSidebar();
      return;
    }
    // Ctrl/Cmd+W: close the active tab.
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "w") {
      if (document.activeElement?.matches?.("input, textarea")) return;
      if (state.activeTab >= 0 && state.tabs[state.activeTab]) {
        e.preventDefault();
        closeTab(state.activeTab);
      }
      return;
    }
    // Ctrl/Cmd+P: fuzzy finder over pages and databases.
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "p") {
      if (document.activeElement?.matches?.("input, textarea")) return;
      e.preventDefault();
      openFuzzyFinder();
      return;
    }
    // New page shortcut: Ctrl/Cmd+N opens the page-or-database menu (then P / D).
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "n") {
      if (document.activeElement?.matches?.("input, textarea")) return;
      e.preventDefault();
      openNewPageMenu();
      return;
    }
    // Ctrl/Cmd+Z: undo a page edit; Ctrl/Cmd+Shift+Z or Ctrl+Y: redo.
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key.toLowerCase() === "z" || e.key.toLowerCase() === "y")) {
      const ae = document.activeElement;
      if (ae?.matches?.("input, textarea")) return; // let native input undo work
      const sel = state.selection;
      if (sel.kind === "page" && sel.data && !currentReadonly()) {
        e.preventDefault();
        if (e.key.toLowerCase() === "y" || e.shiftKey) redoPage(sel.id);
        else undoPage(sel.id);
        return;
      }
    }
    if (e.key === "Escape") {
      if (state.overallCalendar.sourcesOpen) {
        state.overallCalendar.sourcesOpen = false;
        if (state.selection.kind === "calendar") render();
      }
      closeNewPageMenu(); closeBlockMenu(); closeSlash(); closeIconPicker(); closeSidebarMenu(); closeSidebarRename(); hideFormatBar(); closePageMenu(); closeLinkPagePicker(); closeWorkspaceMenu(); closeTableCtxMenu(); closeSidebarOverlay(); clearBlockSelection({ restoreFocus: true });
    }
    // Marquee-selected blocks with focus outside an editable: Delete removes them.
    if ((e.key === "Backspace" || e.key === "Delete") && state.selectedBlocks.size > 0) {
      const ae = document.activeElement;
      const inEditable = ae?.closest?.('[contenteditable="true"]') || ae?.matches?.("input, textarea");
      const sel = window.getSelection();
      if (!inEditable && (!sel || sel.isCollapsed)) {
        e.preventDefault();
        deleteSelectedBlocks();
      }
    }
  });

  // ---------------------------------------------------------------------------
  // Selection formatting toolbar (B, I, U, S, code, link, highlight, clear)
  // ---------------------------------------------------------------------------
  /** Mark editables in a DOM tree that is about to be replaced so their blur
   *  handlers cannot write stale text back into the block model. */
  function markMainStale(root: any) {
    root?.querySelectorAll('[contenteditable="true"], .code-input').forEach((node: any) => { node.__stale = true; });
  }

  /** First block row visible in the main panel, used as a scroll anchor across
   *  rerenders when async blocks change height after the DOM swap. */
  function captureMainScrollAnchor(main: any) {
    if (!main) return null;
    const mainRect = main.getBoundingClientRect();
    const rows = [...main.querySelectorAll(".block-row[data-block-uid]")].map((row: any) => {
      const r = row.getBoundingClientRect();
      return { uid: row.dataset.blockUid, top: r.top, bottom: r.bottom };
    });
    return pickScrollAnchor(rows, mainRect.top, mainRect.bottom);
  }

  /** Restore main-panel scroll after a DOM swap. Keeps the captured block
   *  anchor at the same viewport offset while async content settles via
   *  ResizeObserver; a user wheel/touch gesture cancels the adjustment so it can
   *  never fight intentional scrolling. */
  function restoreMainScroll(fresh: any, scrollTop: any, anchor: any) {
    if (!fresh) return;
    fresh.scrollTop = scrollTop;
    if (!anchor || anchor.uid == null) return;
    const baselineOffset = anchor.offset;
    let cancelled = false;
    let raf = 0;
    let timer: any = 0;
    let ro: any = null;
    let cleanup = () => {};
    const anchorOffsetNow = () => {
      const row = [...fresh.querySelectorAll(".block-row[data-block-uid]")]
        .find((r: any) => r.dataset.blockUid === String(anchor.uid));
      if (!row) return null;
      return row.getBoundingClientRect().top - fresh.getBoundingClientRect().top;
    };
    const apply = () => {
      if (cancelled) return;
      if (!fresh.isConnected) { cleanup(); return; }
      const rel = anchorOffsetNow();
      if (rel == null) return;
      const max = Math.max(0, fresh.scrollHeight - fresh.clientHeight);
      const next = scrollTopForAnchor({
        scrollTop: fresh.scrollTop, currentOffset: rel, anchorOffset: baselineOffset, maxScroll: max,
      });
      if (Math.abs(next - fresh.scrollTop) > 0.5) fresh.scrollTop = next;
    };
    const schedule = () => {
      if (cancelled || raf) return;
      raf = requestAnimationFrame(() => { raf = 0; apply(); });
    };
    cleanup = () => {
      if (cancelled) return;
      cancelled = true;
      clearTimeout(timer);
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      ro?.disconnect();
      fresh.removeEventListener("wheel", cleanup, true);
      fresh.removeEventListener("touchstart", cleanup, true);
      fresh.removeEventListener("touchmove", cleanup, true);
    };
    apply();
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(schedule);
      const pageContent = fresh.querySelector(".page-container");
      if (pageContent) ro.observe(pageContent);
      const coverSlot = fresh.querySelector(".view-cover-slot");
      if (coverSlot) ro.observe(coverSlot);
      ro.observe(fresh);
    }
    fresh.addEventListener("wheel", cleanup, { capture: true, passive: true });
    fresh.addEventListener("touchstart", cleanup, { capture: true, passive: true });
    fresh.addEventListener("touchmove", cleanup, { capture: true, passive: true });
    timer = setTimeout(cleanup, 5000);
    schedule();
  }

  /** Replace only the <main> panel (editor interactions keep the sidebar intact). */
  function rerenderMain() {
    teardownPageToc();
    closeDbRowMenu();
    closeViewPicker();
    resetDbRenderMoreObserver();
    if (state.cardModal) {
      const oldModalMain = document.querySelector(".card-modal-body > main.main");
      if (!oldModalMain) { render(); return; }
      const scrollModal = oldModalMain.scrollTop;
      const modalAnchor = captureMainScrollAnchor(oldModalMain);
      const freshModal = renderMain();
      markMainStale(oldModalMain);
      oldModalMain.replaceWith(freshModal);
      restoreMainScroll(freshModal, scrollModal, modalAnchor);
      const oldToolbar = document.querySelector(".card-modal-toolbar");
      if (oldToolbar) oldToolbar.replaceWith(renderCardModalToolbar());
      syncAudioUi();
      queueViewTabsResponsive();
      return;
    }
    const old = document.querySelector("main.main");
    if (!old) { render(); return; }
    const scroll = old.scrollTop;
    const anchor = captureMainScrollAnchor(old);
    // Keep the database tables' horizontal scroll positions across the rebuild.
    const hscroll = [...old.querySelectorAll(".db-table-editor .tablewrap")].map((w: any) => w.scrollLeft);
    const fresh = renderMain();
    markMainStale(old);
    old.replaceWith(fresh);
    restoreMainScroll(fresh, scroll, anchor);
    const restoreH = () => {
      const wraps = [...fresh.querySelectorAll(".db-table-editor .tablewrap")];
      wraps.forEach((w: any, i: any) => { if (hscroll[i] && w.scrollLeft !== hscroll[i]) w.scrollLeft = hscroll[i]; });
      refreshDbScrollAffordances(fresh);
    };
    restoreH();
    requestAnimationFrame(restoreH);
    // The view top bar + cover banner live in the left column; refresh them too.
    const host = document.querySelector(".content-main");
    const frame = host?.querySelector(":scope > .view-frame");
    const nextFrame = renderViewTopbarRow();
    if (frame && nextFrame) frame.replaceWith(nextFrame);
    else if (frame && !nextFrame) frame.remove();
    else if (!frame && nextFrame && host) host.prepend(nextFrame);
    syncAudioUi();
    queueViewTabsResponsive();
  }



  (async () => {
    const loadFonts = async () => { try { return await api.systemFonts?.(); } catch { return null; } };
    const loadOmarchy = async () => { try { return await api.omarchyTheme?.(); } catch { return null; } };
    const [installed, omarchy] = await Promise.all([loadFonts(), loadOmarchy()]);
    if (installed && installed.groups) {
      state.fontOptions = normalizeFontOptions(installed.groups);
      state.fontSource = installed.source || "system";
    }
    adoptOmarchyTheme(omarchy, { initial: true });
    state.theme = normalizeThemeForApp(state.theme);
    applyTheme();
    api.onOmarchyThemeChanged?.((info: any) => adoptOmarchyTheme(info));
    api.onMenuNewPage?.(() => {
      if (document.activeElement?.matches?.("input, textarea") || workspaceReadonly()) return;
      openNewPageMenu();
    });
    api.onMenuFuzzyFinder?.(() => {
      if (document.activeElement?.matches?.("input, textarea")) return;
      openFuzzyFinder();
    });
    api.onMenuCloseTab?.(() => {
      if (state.activeTab >= 0 && state.tabs[state.activeTab]) closeTab(state.activeTab);
    });
    api.onUpdateAvailable?.((info: any) => {
      // Startup check result: show the tiny sidebar indicator and Settings CTA.
      if (!info || !info.newer) return;
      if (state.update.status === "idle") state.update = { status: "available", info, error: "", path: "", sha256: "", progress: null };
      else if (state.update.status === "available" && state.update.info?.latest !== info.latest) {
        state.update = { ...state.update, info };
      }
      if (state.root) render();
    });
    api.onUpdateProgress?.((progress: any) => applyUpdateProgress(progress));
    api.onUiPrefsChanged?.((prefs: any) => {
      if (!prefs) return;
      adoptUiPrefs(prefs);
      if (state.uiPrefs.customTopBarActive) render();
      else if (state.selection?.kind === "settings") render();
    });
    api.onWindowMaximized?.((maximized: any) => {
      state.windowMaximized = !!maximized;
      updateCustomTopBarMaxButton();
    });

    api.onGitLocalChange?.((info: any) => {
      if (info && info.path) scheduleGitSyncOnChange();
    });
    api.onWorkspaceFileChanged?.((info: any) => {
      if (info && info.path) handleWorkspaceFileChange(info.path);
    });
    api.onOtherWindowPages?.((pages: any) => {
      state.otherWindowPages = new Set(Array.isArray(pages) ? pages : []);
      updatePagePresenceBanners();
    });
    api.onSlidesPresenterCommand?.((cmd: any) => handleSlidesPresenterCommand(cmd));
    api.onSlidesPresenterClosed?.(() => handleSlidesPresenterClosed());
    state.embedOrigin = (await api.embedOrigin?.()) || "";
    const uiPrefs = await api.uiPrefs?.();
    if (uiPrefs) adoptUiPrefs(uiPrefs);
    try { state.windowMaximized = !!(await api.windowIsMaximized?.()); } catch { /* optional */ }
    const info = await api.workspaceInfo();
    adoptMeta(info);
    if (!(await ensureWorkspaceMigrations(info))) return;
    // Pick up a startup update check that finished before this window loaded.
    try {
      const st = await api.updateStatus?.();
      if (st && st.ok && st.newer && state.update.status === "idle") {
        state.update = { status: "available", info: st, error: "", path: "", sha256: "", progress: null };
      }
    } catch { /* offline or unavailable */ }
    await api.request("ingest");
    await refresh();
    await refreshGitStatus();
    await Promise.all([refreshAiPrefs(), refreshAiWorkspace(), refreshAiChats()]);
    // Deep link (new window): #open=<kind>:<id>
    const m = /^#open=([^:]+):(.+)$/.exec(location.hash || "");
    let initial = null;
    if (m) {
      const kind = decodeURIComponent(String(m[1]));
      const id = decodeURIComponent(String(m[2]));
      if (state.elements.some((e: any) => e.kind === kind && e.id === id)) initial = { kind, id };
    }
    if (!initial && homeConfig().enabled) initial = { kind: "home", id: "home" };
    if (!initial) {
      const first = firstWorkspaceElement(state.elements, state.meta.sections);
      if (first) initial = { kind: first.kind, id: first.id };
    }
    if (initial) {
      state.tabs.push({ kind: initial.kind, id: initial.id, title: "" });
      state.activeTab = 0;
      pushHistory(initial.kind, initial.id);
      await loadElement(initial.kind, initial.id);
    }
    render();
  })();

  /** Default column widths (px) for the database table's fixed layout. */
  return {
    render, renderCoverBanner, renderViewTopbarRow, renderViewCoverSlot, renderSidebarResizer,
    markMainStale, captureMainScrollAnchor, restoreMainScroll, rerenderMain,
  };
}
