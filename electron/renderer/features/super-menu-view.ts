// Super tool menu (Ctrl/Cmd+Shift+P): context-aware action palette, recent and
// frequency memory, theme preview, action dispatch registry and shortcut overlay.
import { displayWorkspaceName, isElementLocked, isElementPrivate } from "../workspace-ui.js";
import { MAX_WIDTH_MIN, validateMaxWidth } from "../view-options.js";
import { mediaDisplayName } from "../media-model.js";
import { SLIDES_PAGE_TYPE } from "../slides-model.js";
import { parseMarkdownBlocks } from "../md-blocks.js";
import { shiftCalendarMonth, todayIso } from "../calendar-model.js";
import { normalizeThemeSettings, generalScheme } from "../themes.js";
import { superMenuItems, themeMenuItems, filterSuperMenuItems, rememberSuperAction, recordSuperFrequency, superMenuNavIndex, highlightSuperLabel, superMenuFallbackItems, selectionPageDraft } from "../super-menu.js";
import { keyboardShortcutGroups, filterKeyboardShortcuts } from "../keyboard-shortcuts.js";
import type { ElBuilder } from "./types.js";

export interface SuperMenuContext {
  el: ElBuilder;
  state: any;
  api: Record<string, any>;
  platform: string;
  showToast: (message: string) => void;
  render: () => void;
  themeSchemeList: (includeSystem?: boolean) => any[];
  closeFuzzyFinder: (...args: any[]) => any;
  isFuzzyOpen: () => boolean;
  openFuzzyFinder: (...args: any[]) => any;
  applyTheme: (...args: any[]) => any;
  applyViewOption: (...args: any[]) => any;
  applyWorkspaceInfo: (...args: any[]) => any;
  checkForUpdatesNow: (...args: any[]) => any;
  confirmAndDeleteElement: (...args: any[]) => any;
  confirmAndDeleteRowPage: (...args: any[]) => any;
  contentSettings: () => any;
  createElement: (...args: any[]) => any;
  currentTableData: (...args: any[]) => any;
  dbRequest: (...args: any[]) => any;
  deleteMediaItem: (...args: any[]) => any;
  deleteOrphanMedia: (...args: any[]) => any;
  exitRevisionMode: (...args: any[]) => any;
  exportDatabaseSpreadsheet: (...args: any[]) => any;
  exportPagePdf: (...args: any[]) => any;
  gitCloseBranchPrompt: (...args: any[]) => any;
  gitMergeBranchPrompt: (...args: any[]) => any;
  gitNewBranchPrompt: (...args: any[]) => any;
  gitSwitchBranchPrompt: (...args: any[]) => any;
  homeConfig: () => any;
  immediateOpenDocs: (...args: any[]) => any;
  loadLibrary: (...args: any[]) => any;
  loadMediaLibrary: (...args: any[]) => any;
  mediaStorageAction: (...args: any[]) => any;
  openAiChat: (...args: any[]) => any;
  openCalendarGotoDialog: (...args: any[]) => any;
  openCoverPopover: (...args: any[]) => any;
  openCreateExtensionDialog: (...args: any[]) => any;
  openElement: (...args: any[]) => any;
  openGitConflictResolver: (...args: any[]) => any;
  openGitSetupDialog: (...args: any[]) => any;
  openHome: (...args: any[]) => any;
  openIconPicker: (...args: any[]) => any;
  openLibrary: (...args: any[]) => any;
  openMediaLibrary: (...args: any[]) => any;
  openMergeExtensionDialog: (...args: any[]) => any;
  openOverallCalendar: (...args: any[]) => any;
  openPullArticleDialog: (...args: any[]) => any;
  openPullOutOfDatabaseDialog: (...args: any[]) => any;
  openRevisionMode: (...args: any[]) => any;
  openSettings: (...args: any[]) => any;
  openSpreadsheetImport: (...args: any[]) => any;
  openSwitchWorkspaceDialog: (...args: any[]) => any;
  openTemplatesForTable: (...args: any[]) => any;
  openWorkspaceView: (...args: any[]) => any;
  pickMediaUpload: (...args: any[]) => any;
  promptText: (...args: any[]) => any;
  redoPage: (...args: any[]) => any;
  refresh: (...args: any[]) => any;
  reload: (...args: any[]) => any;
  reloadTable: (...args: any[]) => any;
  reloadTableData: (...args: any[]) => any;
  rowDefaultsFields: (...args: any[]) => any;
  savePageRequest: (...args: any[]) => any;
  selectedTextOutsideAi: (...args: any[]) => any;
  sendAiMessage: (...args: any[]) => any;
  setMediaView: (...args: any[]) => any;
  setPageType: (...args: any[]) => any;
  setTableViewOptions: (...args: any[]) => any;
  setViewCover: (...args: any[]) => any;
  sidebarAction: (...args: any[]) => any;
  startNewAiChat: (...args: any[]) => any;
  toggleFullWidth: (...args: any[]) => any;
  toggleLocked: (...args: any[]) => any;
  toggleMediaGitExcluded: (...args: any[]) => any;
  togglePrivate: (...args: any[]) => any;
  togglePropsPanel: (...args: any[]) => any;
  toggleSidebar: (...args: any[]) => any;
  triggerGitSync: (...args: any[]) => any;
  undoPage: (...args: any[]) => any;
  updateTheme: (...args: any[]) => any;
  viewOptionsOf: (...args: any[]) => any;
  workspaceReadonly: () => boolean;
}

export function createSuperMenuFeature(ctx: SuperMenuContext) {
  const {
    el, state, api, platform, showToast, render, themeSchemeList, closeFuzzyFinder, isFuzzyOpen,
    openFuzzyFinder, applyTheme, applyViewOption, applyWorkspaceInfo, checkForUpdatesNow,
    confirmAndDeleteElement, confirmAndDeleteRowPage, contentSettings, createElement, currentTableData,
    dbRequest, deleteMediaItem, deleteOrphanMedia, exitRevisionMode, exportDatabaseSpreadsheet,
    exportPagePdf, gitCloseBranchPrompt, gitMergeBranchPrompt, gitNewBranchPrompt,
    gitSwitchBranchPrompt, homeConfig, immediateOpenDocs, loadLibrary, loadMediaLibrary,
    mediaStorageAction, openAiChat, openCalendarGotoDialog, openCoverPopover,
    openCreateExtensionDialog, openElement, openGitConflictResolver, openGitSetupDialog, openHome,
    openIconPicker, openLibrary, openMediaLibrary, openMergeExtensionDialog, openOverallCalendar,
    openPullArticleDialog, openPullOutOfDatabaseDialog, openRevisionMode, openSettings,
    openSpreadsheetImport, openSwitchWorkspaceDialog, openTemplatesForTable, openWorkspaceView,
    pickMediaUpload, promptText, redoPage, refresh, reload, reloadTable, reloadTableData,
    rowDefaultsFields, savePageRequest, selectedTextOutsideAi, sendAiMessage, setMediaView,
    setPageType, setTableViewOptions, setViewCover, sidebarAction, startNewAiChat, toggleFullWidth,
    toggleLocked, toggleMediaGitExcluded, togglePrivate, togglePropsPanel, toggleSidebar,
    triggerGitSync, undoPage, updateTheme, viewOptionsOf, workspaceReadonly,
  } = ctx;
  let superMenu: any = null;
  let themePreviewTransitionTimer: any = null;
  const SUPER_RECENT_KEY = "baseless.superRecent";
  const SUPER_FREQUENCY_KEY = "baseless.superFrequency";
  const SUPER_RECENT_MAX = 6;
  const SUPER_FREQUENCY_MAX = 40;

  function readSuperRecents() {
    try {
      const raw = JSON.parse(localStorage.getItem(SUPER_RECENT_KEY) || "[]");
      return Array.isArray(raw) ? raw.filter((id: any) => typeof id === "string" && id).slice(0, SUPER_RECENT_MAX) : [];
    } catch {
      return [];
    }
  }

  function readSuperFrequencies() {
    try {
      const raw = JSON.parse(localStorage.getItem(SUPER_FREQUENCY_KEY) || "{}");
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
      const out: any = {};
      for (const [k, v] of Object.entries(raw)) {
        const n = Number(v);
        if (k && Number.isFinite(n) && n > 0) out[k] = n;
      }
      return out;
    } catch {
      return {};
    }
  }

  function markSuperActionUsed(id: any) {
    if (!id || String(id).startsWith("theme:") || id === "fallback-search" || id === "fallback-ai") return;
    try {
      localStorage.setItem(SUPER_RECENT_KEY, JSON.stringify(rememberSuperAction(readSuperRecents(), id, SUPER_RECENT_MAX)));
      localStorage.setItem(SUPER_FREQUENCY_KEY, JSON.stringify(recordSuperFrequency(readSuperFrequencies(), id, SUPER_FREQUENCY_MAX)));
    } catch { /* ignore */ }
  }

  function endThemePreviewTransition() {
    if (!document.documentElement.classList.contains("theme-previewing")) return;
    if (themePreviewTransitionTimer) clearTimeout(themePreviewTransitionTimer);
    themePreviewTransitionTimer = setTimeout(() => {
      themePreviewTransitionTimer = null;
      document.documentElement.classList.remove("theme-previewing");
    }, 220);
  }

  function closeSuperMenu(opts: any = {}) {
    if (!superMenu) return;
    const keepPreview = opts && opts.keepPreview === true;
    const previousFocus = superMenu.previousFocus;
    const appRoot = superMenu.appRoot;
    if (!keepPreview && superMenu.mode === "theme") restoreSuperThemePreview();
    endThemePreviewTransition();
    superMenu.overlay?.remove();
    if (appRoot && !superMenu.appRootHadInert) appRoot.removeAttribute("inert");
    superMenu = null;
    if (opts.restoreFocus !== false && previousFocus && previousFocus.isConnected) {
      try { previousFocus.focus({ preventScroll: true }); } catch { try { previousFocus.focus(); } catch { /* ignore */ } }
    }
  }

  function currentSelectedMediaItem() {
    const path = state.media && state.media.selectedPath;
    if (!path) return null;
    return (state.media.items || []).find((it: any) => it.path === path) || null;
  }

  function selectedMediaForSuperMenu() {
    const item = currentSelectedMediaItem();
    if (!item) return null;
    return { path: item.path, name: mediaDisplayName(item), orphan: !!item.orphan, remote: !!item.remote, local: !!item.local };
  }

  function currentSuperMenuItems() {
    if (superMenu?.mode === "theme") return themeMenuItems(themeSchemeList(state.omarchy.available), superMenu.previewBaseTheme?.general || state.theme.general);
    if (superMenu?.all) return superMenu.all;
    const items = superMenuItems({
      selection: state.selection,
      gitStatus: state.gitStatus,
      aiEnabled: state.ai.prefs.enabled,
      aiConfigured: aiConfigured(),
      platform: platform,
      readonly: workspaceReadonly(),
      locked: !!(state.selection && state.selection.data && isElementLocked(state.selection.data)),
      selectedText: selectedTextOutsideAi().trim(),
      revisionActive: !!(state.revision && state.selection && state.revision.kind === state.selection.kind && state.revision.id === state.selection.id),
      propsPanelOpen: !!state.propsPanelOpen,
      libraryTab: (state.library && state.library.tab) || "pages",
      mediaView: (state.media && state.media.view) || "cards",
      mediaOrphans: (state.media && state.media.summary && Number(state.media.summary.orphan_count)) || 0,
      mediaGitIgnored: !!((state.media && state.media.gitIgnored) || (state.meta && state.meta.media && state.meta.media.exclude_from_git)),
      mediaSelected: selectedMediaForSuperMenu(),
      allowCoverImages: contentSettings().allow_cover_images,
      hasRecentActions: readSuperRecents().length > 0,
      hasFrequencyStats: Object.keys(readSuperFrequencies()).length > 0,
      homeEnabled: homeConfig().enabled,
    });
    if (superMenu) superMenu.all = items;
    return items;
  }

  /** Live-preview a color theme while navigating the theme picker. Previewing
   *  mutates state + DOM only; nothing is persisted until Enter/click commits. */
  function previewSuperTheme(themeId: any) {
    if (!superMenu || superMenu.mode !== "theme") return;
    if (!superMenu.previewBaseTheme) superMenu.previewBaseTheme = JSON.parse(JSON.stringify(state.theme));
    if (!themeId || superMenu.previewThemeId === themeId) return;
    superMenu.previewThemeId = themeId;
    if (themePreviewTransitionTimer) { clearTimeout(themePreviewTransitionTimer); themePreviewTransitionTimer = null; }
    document.documentElement.classList.add("theme-previewing");
    state.theme = normalizeThemeSettings({ ...superMenu.previewBaseTheme, general: themeId, generalRandom: "" }, state.fontOptions);
    applyTheme();
  }

  function previewSelectedSuperTheme() {
    if (!superMenu || superMenu.mode !== "theme") return;
    const item = superMenu.filtered[superMenu.index];
    if (item && String(item.id).startsWith("theme:")) previewSuperTheme(String(item.id).slice("theme:".length));
  }

  /** Cancel a live theme preview and return to the committed theme. */
  function restoreSuperThemePreview() {
    if (!superMenu || superMenu.mode !== "theme" || !superMenu.previewBaseTheme) return;
    const base = superMenu.previewBaseTheme;
    const changed = JSON.stringify(state.theme) !== JSON.stringify(base);
    superMenu.previewThemeId = base.general;
    if (!changed) return;
    state.theme = normalizeThemeSettings(superMenu.previewBaseTheme, state.fontOptions);
    applyTheme();
  }

  function superHighlightedLabel(label: any, positions: any) {
    return highlightSuperLabel(label, positions).map((seg: any) => seg.match
      ? el("mark", { class: "fuzzy-mark" }, seg.text)
      : seg.text);
  }

  function updateSuperActive() {
    if (!superMenu) return;
    const rows = superMenu.listEl.querySelectorAll(".super-item");
    rows.forEach((row: any, idx: any) => {
      const active = idx === superMenu.index;
      row.classList.toggle("active", active);
      row.setAttribute("aria-selected", active ? "true" : "false");
    });
    const activeRow = rows[superMenu.index];
    if (activeRow) {
      superMenu.input.setAttribute("aria-activedescendant", activeRow.id || "");
      activeRow.scrollIntoView?.({ block: "nearest" });
    } else {
      superMenu.input.removeAttribute("aria-activedescendant");
    }
  }

  function renderSuperMenu() {
    if (!superMenu) return;
    const { input, listEl, panel } = superMenu;
    input.placeholder = superMenu.mode === "theme" ? "Search color themes…" : "Search tools and actions…";
    panel.classList.toggle("theme-mode", superMenu.mode === "theme");
    const all = currentSuperMenuItems();
    const query = input.value.trim();
    const filtered = filterSuperMenuItems(all, input.value, { recentIds: superMenu.recents, frequencies: superMenu.frequencies });
    if (!filtered.length && superMenu.mode !== "theme") {
      for (const fb of superMenuFallbackItems(input.value, { aiEnabled: state.ai.prefs.enabled, aiConfigured: aiConfigured() })) {
        filtered.push(fb);
      }
    }
    superMenu.filtered = filtered;
    if (!filtered.length) superMenu.index = -1;
    else if (superMenu.index < 0 || superMenu.index >= filtered.length) superMenu.index = 0;
    if (superMenu.statusEl) {
      superMenu.statusEl.textContent = filtered.length
        ? `${filtered.length} action${filtered.length === 1 ? "" : "s"}`
        : "No matching actions";
    }
    listEl.replaceChildren();
    if (!filtered.length) {
      listEl.append(el("div", { class: "super-empty" }, query ? "No matching actions" : "No actions available"));
      updateSuperActive();
      return;
    }
    const grouped = !query;
    let lastGroup = "";
    filtered.forEach((it: any, idx: any) => {
      if (grouped && it.group !== lastGroup) {
        listEl.append(el("div", { class: "super-group" }, it.group));
        lastGroup = it.group;
      }
      const active = idx === superMenu.index;
      const hint = it.disabled && it.reason
        ? (it.hint ? `${it.hint} · ${it.reason}` : it.reason)
        : it.hint;
      const row = el("button", {
        id: `super-option-${idx}`,
        class: `super-item${active ? " active" : ""}${it.active ? " current" : ""}${it.disabled ? " disabled" : ""}`,
        type: "button", role: "option", tabindex: "-1", "aria-selected": active ? "true" : "false",
        "aria-disabled": it.disabled ? "true" : "false",
        title: it.disabled && it.reason ? it.reason : "",
        onmousedown: (e: any) => { e.preventDefault(); superMenu.index = idx; runSuperItem(it); },
        onmouseenter: () => { if (superMenu && superMenu.index !== idx) { superMenu.index = idx; updateSuperActive(); previewSelectedSuperTheme(); } },
      },
        el("span", { class: "super-item-icon mi", "aria-hidden": "true" }, it.icon || "dots"),
        el("span", { class: "super-item-text" },
          el("span", { class: "super-item-label" }, ...superHighlightedLabel(it.label, it.matchPositions)),
          hint ? el("span", { class: "super-item-hint" }, hint) : null,
        ),
        it.shortcut ? el("span", { class: "super-item-shortcut" }, it.shortcut) : null,
      );
      listEl.append(row);
    });
    updateSuperActive();
  }

  function openSuperMenu(mode: any = "main") {
    const previousFocus = superMenu?.previousFocus || (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    closeSuperMenu({ restoreFocus: false });
    if (isFuzzyOpen()) closeFuzzyFinder();
    const overlay = el("div", { class: "super-overlay" });
    const panel = el("div", { class: "super-panel", role: "dialog", "aria-label": "Super tool menu", "aria-modal": "true" });
    const listId = "super-list";
    const input = el("input", {
      class: "super-input", type: "text", placeholder: "Search tools and actions…", spellcheck: "false", autocomplete: "off",
      role: "combobox", "aria-expanded": "true", "aria-controls": listId, "aria-autocomplete": "list", "aria-label": "Search tools and actions",
    });
    const listEl = el("div", { class: "super-list", id: listId, role: "listbox", "aria-label": "Actions" });
    const themeMode = mode === "theme";
    const workspaceLabel = displayWorkspaceName(state.meta, state.root) || "No workspace";
    const readonlyNow = workspaceReadonly();
    const head = el("div", { class: "super-head" },
      el("span", { class: "super-head-icon mi", "aria-hidden": "true" }, "folder"),
      el("span", { class: "super-head-name", title: state.root || "" }, workspaceLabel),
      readonlyNow ? el("span", { class: "super-head-badge", title: "Workspace is read-only" }, "Read-only") : null,
    );
    const crumb = themeMode ? el("div", { class: "super-crumb" },
      el("button", { class: "super-crumb-back", type: "button", onclick: () => { restoreSuperThemePreview(); openSuperMenu("main"); } },
        el("span", { class: "mi", "aria-hidden": "true" }, "chevron-left"), "Super tool"),
      el("span", { class: "super-crumb-sep", "aria-hidden": "true" }, "/"),
      el("span", { class: "super-crumb-current" }, "Color theme"),
    ) : null;
    const statusEl = el("span", { class: "super-status", role: "status", "aria-live": "polite" });
    const foot = el("div", { class: "super-foot" },
      el("span", {}, el("kbd", { class: "fuzzy-kbd" }, "↑↓"), themeMode ? " preview" : " navigate"),
      el("span", {}, el("kbd", { class: "fuzzy-kbd" }, "Enter"), themeMode ? " apply theme" : " run"),
      el("span", {}, el("kbd", { class: "fuzzy-kbd" }, "Esc"), themeMode ? " cancel preview" : " close"),
      statusEl,
    );
    panel.append(head, ...(crumb ? [crumb] : []), input, listEl, foot);
    overlay.append(panel);
    overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) closeSuperMenu(); });
    input.addEventListener("input", () => { if (superMenu) { superMenu.index = 0; renderSuperMenu(); previewSelectedSuperTheme(); } });
    input.addEventListener("keydown", (e: any) => {
      if (!superMenu) return;
      if (e.key === "Tab") {
        const focusables = [...panel.querySelectorAll('button:not([disabled]):not([tabindex="-1"]), input:not([disabled])')]
          .filter((node: any) => !node.hasAttribute("disabled") && node.getClientRects().length);
        if (!focusables.length) { e.preventDefault(); e.stopPropagation(); return; }
        const idx = focusables.indexOf(document.activeElement);
        const next = e.shiftKey
          ? (idx <= 0 ? focusables.length - 1 : idx - 1)
          : (idx < 0 || idx === focusables.length - 1 ? 0 : idx + 1);
        e.preventDefault(); e.stopPropagation();
        focusables[next].focus();
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault(); e.stopPropagation();
        if (superMenu.mode === "theme") { restoreSuperThemePreview(); openSuperMenu("main"); }
        else closeSuperMenu();
        return;
      }
      if (e.key === "Backspace" && !input.value && superMenu.mode === "theme") {
        e.preventDefault(); e.stopPropagation();
        restoreSuperThemePreview(); openSuperMenu("main");
        return;
      }
      if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Home" || e.key === "End" || e.key === "PageDown" || e.key === "PageUp" || ((e.ctrlKey || e.metaKey) && /^[np]$/i.test(e.key))) {
        e.preventDefault(); e.stopPropagation();
        if (superMenu.filtered.length) {
          superMenu.index = superMenuNavIndex(e.key, superMenu.index, superMenu.filtered.length, { ctrlKey: e.ctrlKey, metaKey: e.metaKey });
          updateSuperActive();
          previewSelectedSuperTheme();
        }
        return;
      }
      if (e.key === "ArrowRight") {
        const item = superMenu.filtered[superMenu.index];
        if (item && item.id === "theme-change") {
          e.preventDefault(); e.stopPropagation(); openSuperMenu("theme");
          return;
        }
      }
      if (e.key === "Enter") {
        e.preventDefault(); e.stopPropagation();
        const item = superMenu.filtered[superMenu.index];
        if (item) runSuperItem(item);
        return;
      }
      e.stopPropagation();
    });
    const appRoot = document.getElementById("app");
    const appRootHadInert = !!(appRoot && appRoot.hasAttribute("inert"));
    if (appRoot && !appRootHadInert) appRoot.setAttribute("inert", "");
    document.body.append(overlay);
    superMenu = {
      overlay, panel, input, listEl, statusEl, mode, filtered: [], index: 0,
      previousFocus, recents: readSuperRecents(), frequencies: readSuperFrequencies(), all: null,
      appRoot, appRootHadInert,
      previewBaseTheme: themeMode ? JSON.parse(JSON.stringify(state.theme)) : null,
      previewThemeId: themeMode ? state.theme.general : null,
    };
    if (themeMode) {
      const activeIdx = currentSuperMenuItems().findIndex((it: any) => it.id === `theme:${state.theme.general}`);
      if (activeIdx >= 0) superMenu.index = activeIdx;
    }
    renderSuperMenu();
    requestAnimationFrame(() => { input.focus(); input.select(); });
  }

  function runSuperItem(it: any) {
    if (!superMenu) return;
    if (!it) return;
    if (it.disabled) { showToast(it.reason || "This action is unavailable"); return; }
    const keepPreview = !!(it && String(it.id).startsWith("theme:"));
    if (!keepPreview) markSuperActionUsed(it.id);
    closeSuperMenu({ keepPreview });
    Promise.resolve(executeSuperAction(it)).catch((e: any) => showToast(String((e && e.message) || e)));
  }

  function chooseSuperDatabase(tables: any): Promise<any> {
    return new Promise((resolve: any) => {
      const overlay = el("div", { class: "confirm-overlay" });
      const close = (value: any) => {
        overlay.remove();
        document.removeEventListener("keydown", onKey, true);
        resolve(value);
      };
      const onKey = (e: any) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(null); } };
      const list = el("div", { class: "super-db-list" },
        ...tables.map((t: any) => el("button", {
          class: "super-db-option", type: "button",
          onmousedown: (e: any) => { e.preventDefault(); close(t); },
        }, el("span", { class: "mi" }, "table"), el("span", {}, t.name || "Untitled database"))),
      );
      overlay.append(el("div", { class: "confirm-dialog super-db-dialog" },
        el("h3", {}, "Add to database"),
        el("p", { class: "form-hint" }, "Choose a database. A new page is created with this page's title and note."),
        list,
        el("div", { class: "form-actions" },
          el("button", { class: "small-btn", type: "button", onmousedown: (e: any) => { e.preventDefault(); close(null); } }, "Cancel"),
        ),
      ));
      overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(null); });
      document.addEventListener("keydown", onKey, true);
      document.body.append(overlay);
    });
  }

  async function addCurrentPageToDatabase() {
    const sel = state.selection;
    if (sel.kind !== "page" || !sel.data) return;
    const res = await api.request("tables", {});
    if (!res || !res.ok) { showToast((res && res.error) || "Could not load databases"); return; }
    const tables = (res.result && res.result.tables) || [];
    if (!tables.length) { showToast("Create a database first"); return; }
    const picked = await chooseSuperDatabase(tables);
    if (!picked) return;
    const title = sel.data.title || "Untitled";
    const row = await dbRequest("add_row", { tableId: picked.id, fields: { title } });
    if (!row) return;
    if (row.page && sel.data.body) {
      await savePageRequest( { id: row.page, title, body: sel.data.body });
    }
    await reload();
    if (row.page) await openElement("page", row.page, { newTab: true });
    showToast(`Added to ${picked.name || "database"}`);
  }

  let shortcutsOverlay: any = null;

  function closeKeyboardShortcuts() {
    shortcutsOverlay?.remove();
    shortcutsOverlay = null;
  }

  /** Searchable keyboard-shortcut reference overlay (from the Super tool menu). */
  function openKeyboardShortcuts() {
    closeKeyboardShortcuts();
    closeSuperMenu();
    const overlay = el("div", { class: "shortcuts-overlay" });
    const panel = el("div", { class: "shortcuts-panel", role: "dialog", "aria-label": "Keyboard shortcuts" });
    const input = el("input", { class: "shortcuts-input", type: "text", placeholder: "Search keyboard shortcuts…", spellcheck: "false", autocomplete: "off" });
    const listEl = el("div", { class: "shortcuts-list" });
    const draw = () => {
      const groups = filterKeyboardShortcuts(keyboardShortcutGroups({ platform: platform, aiEnabled: state.ai.prefs.enabled }), input.value);
      if (!groups.length) {
        listEl.replaceChildren(el("div", { class: "shortcuts-empty" }, "No matching shortcuts"));
        return;
      }
      listEl.replaceChildren(...groups.map((g: any) =>
        el("section", { class: "shortcuts-group" },
          el("h4", { class: "shortcuts-group-title" }, g.name),
          ...g.items.map((it: any) =>
            el("div", { class: "shortcuts-row" },
              el("kbd", { class: "shortcuts-keys" }, it.keys),
              el("span", { class: "shortcuts-label" }, it.label),
            ),
          ),
        ),
      ));
    };
    const foot = el("div", { class: "shortcuts-foot" }, "Type to filter · Esc to close");
    panel.append(
      el("div", { class: "shortcuts-head" },
        el("span", { class: "mi" }, "keyboard"),
        input,
        el("button", { class: "shortcuts-close mi", type: "button", title: "Close", "aria-label": "Close keyboard shortcuts", onclick: closeKeyboardShortcuts }, "close"),
      ),
      listEl,
      foot,
    );
    overlay.append(panel);
    overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) closeKeyboardShortcuts(); });
    input.addEventListener("input", draw);
    input.addEventListener("keydown", (e: any) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeKeyboardShortcuts(); }
    });
    document.body.append(overlay);
    shortcutsOverlay = overlay;
    draw();
    requestAnimationFrame(() => input.focus());
  }

  function shiftOverallCalendarMonth(delta: any) {
    const parts = String(todayIso() || "2000-01-01").split("-").map(Number);
    const saved = state.calendarMonth && state.calendarMonth.overall;
    const cur = saved && Number.isFinite(saved.year) && Number.isFinite(saved.month)
      ? saved
      : { year: parts[0], month: parts[1] };
    state.calendarMonth.overall = shiftCalendarMonth(cur.year, cur.month, delta);
    render();
  }

  function superPopupAnchor() {
    const width = 320;
    const height = 28;
    const left = Math.max(12, Math.round((window.innerWidth - width) / 2));
    const top = Math.max(12, Math.round(window.innerHeight / 2 - height));
    const rect = { left, right: left + width, top, bottom: top + height, width, height };
    return { getBoundingClientRect: () => rect };
  }

  async function openElementMaxWidthDialog() {
    const sel = state.selection;
    if ((sel.kind !== "page" && sel.kind !== "database") || !sel.id || !sel.data) return;
    const fullWidthNow = sel.kind === "page" && !!(sel.data.properties && sel.data.properties.full_width);
    const maxWidthNow = viewOptionsOf(sel.data, sel.kind).maxWidth ?? null;
    const overlay = el("div", { class: "confirm-overlay" });
    const close = () => overlay.remove();
    const input = el("input", { class: "form-input", type: "text", inputmode: "numeric", placeholder: sel.kind === "page" ? "e.g. 1200" : "e.g. 1400", value: maxWidthNow != null ? String(maxWidthNow) : "" });
    const warning = el("div", { class: "form-warning", role: "alert" });
    const hint = el("div", { class: "form-hint" }, `Width in pixels, minimum ${MAX_WIDTH_MIN}px. ${sel.kind === "page" ? "Leave empty for the default narrow width." : "Leave empty for full width."}`);
    let valid = true;
    const applyBtn = el("button", { class: "small-btn primary", onclick: () => { if (valid) apply(); } }, "Apply");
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
      if (sel.kind === "page" && value != null && fullWidthNow) await toggleFullWidth(sel.id);
      await applyViewOption(sel.kind, sel.id, { max_width: value });
    };
    overlay.append(el("div", { class: "confirm-dialog" },
      el("h3", {}, "Max width"),
      input, warning, hint,
      el("div", { class: "form-actions" },
        el("button", { class: "small-btn", onclick: async () => { close(); if (maxWidthNow != null) await applyViewOption(sel.kind, sel.id, { max_width: null }); } }, "Default"),
        el("button", { class: "small-btn", onclick: close }, "Cancel"),
        applyBtn,
      ),
    ));
    input.addEventListener("input", validate);
    input.addEventListener("keydown", (e: any) => { if (e.key === "Enter") { e.preventDefault(); if (valid) apply(); else validate(); } if (e.key === "Escape") { e.preventDefault(); close(); } });
    overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(); });
    document.body.append(overlay);
    validate();
    input.focus(); input.select();
  }

  async function applyElementViewOption(patch: any) {
    const sel = state.selection;
    if ((sel.kind !== "page" && sel.kind !== "database") || !sel.id || !sel.data) return;
    await applyViewOption(sel.kind, sel.id, patch);
  }

  async function applySuperRowLimit(value: any) {
    const sel = state.selection;
    if (sel.kind !== "database" || !sel.id) return;
    await applyViewOption("database", sel.id, { row_limit: value });
    delete state.tablePage[sel.inlineKey || sel.id];
    await reloadTableData(sel.inlineKey || sel.id);
  }

  async function applyDatabaseViewListPatch(patch: any) {
    const sel = state.selection;
    if (sel.kind !== "database" || !sel.id) return;
    const r = await setTableViewOptions("database", sel.id, patch);
    if (!r || !r.ok) { showToast(`Database option failed: ${(r && r.error) || "unknown error"}`); return; }
    await reloadTable(sel.id);
  }

  const SUPER_ACTION_HANDLERS: Record<string, any> = {
    "db-add-row": async () => {
      const sel = state.selection;
      if (sel.kind !== "database" || !sel.id) return;
      const key = sel.inlineKey || sel.id;
      const data = currentTableData(key) || sel.data;
      const row = await dbRequest("add_row", { tableId: key, fields: rowDefaultsFields(key, data, {}) });
      if (row) await reloadTable(key);
    },
    "db-import-data": async () => {
      const sel = state.selection;
      if (sel.kind === "database" && sel.id) await openSpreadsheetImport(sel.id, sel.data);
    },
    "db-export-xlsx": async () => {
      const sel = state.selection;
      if (sel.kind === "database" && sel.id) await exportDatabaseSpreadsheet(sel.id, sel.data, "xlsx");
    },
    "db-export-ods": async () => {
      const sel = state.selection;
      if (sel.kind === "database" && sel.id) await exportDatabaseSpreadsheet(sel.id, sel.data, "ods");
    },
    "db-templates": async () => {
      const sel = state.selection;
      if (sel.kind === "database" && sel.id) await openTemplatesForTable(sel.id, sel.data);
    },
    "db-create-extension": async () => {
      const sel = state.selection;
      if (sel.kind === "database" && sel.id) openCreateExtensionDialog(sel.id, sel.data);
    },
    "db-merge-extension": async () => {
      const sel = state.selection;
      if (sel.kind === "database" && sel.id) await openMergeExtensionDialog(sel.id, sel.data);
    },
    "page-add-to-db": async () => { await addCurrentPageToDatabase(); },
    "page-open-new-tab": async () => {
      const sel = state.selection;
      if (sel.kind === "page" && sel.id) await openElement("page", sel.id, { newTab: true });
    },
    "page-export-pdf": async () => {
      const sel = state.selection;
      if (sel.kind === "page" && sel.id) await exportPagePdf(sel.id, sel.data?.title || "page");
    },
    "page-open-file": async () => {
      const sel = state.selection;
      if (sel.kind !== "page" || !sel.data?.path) return;
      const rel = ["docs", sel.data.path].join("/");
      try {
        const r = await api.openPath(rel);
        if (r && !r.ok) showToast(`Couldn't open file: ${r.error || "unknown error"}`);
      } catch (err: any) {
        showToast(`Couldn't open file: ${err?.message || err}`);
      }
    },
    "page-pull-out-of-db": async () => {
      const sel = state.selection;
      if (sel.kind !== "page" || !sel.id || !sel.data?.row) return;
      openPullOutOfDatabaseDialog(sel.id, sel.data.row, sel.data.title || "");
    },
    "undo-page": async () => {
      const sel = state.selection;
      if (sel.kind === "page" && sel.id) await undoPage(sel.id);
    },
    "redo-page": async () => {
      const sel = state.selection;
      if (sel.kind === "page" && sel.id) await redoPage(sel.id);
    },
    "element-rename": async () => {
      const sel = state.selection;
      if ((sel.kind !== "page" && sel.kind !== "database") || !sel.id || !sel.data) return;
      const current = sel.kind === "database" ? (sel.data.name || "") : (sel.data.title || "");
      const value = await promptText(sel.kind === "database" ? "Rename database" : "Rename page", "Title", current);
      const next = value == null ? "" : value.trim();
      if (!next || next === current) return;
      const res = await api.request("rename_element", { kind: sel.kind, id: sel.id, title: next });
      if (!res || !res.ok) { showToast((res && res.error) || "Rename failed"); return; }
      await refresh();
      const tab = state.tabs.find((t: any) => t.kind === sel.kind && t.id === sel.id);
      if (tab) tab.title = next;
      const cur = state.selection;
      if (cur.kind === sel.kind && cur.id === sel.id && cur.data) {
        if (sel.kind === "page") cur.data.title = next; else cur.data.name = next;
      }
      render();
    },
    "element-duplicate": async () => {
      const sel = state.selection;
      if ((sel.kind === "page" || sel.kind === "database") && sel.id) {
        await sidebarAction("duplicate", sel.kind, sel.id, state.elements.find((e: any) => e.kind === sel.kind && e.id === sel.id));
      }
    },
    "element-favorite": async () => {
      const sel = state.selection;
      if ((sel.kind === "page" || sel.kind === "database") && sel.id) {
        await sidebarAction("favorite", sel.kind, sel.id, state.elements.find((e: any) => e.kind === sel.kind && e.id === sel.id));
      }
    },
    "element-copy-link": async () => {
      const sel = state.selection;
      if ((sel.kind === "page" || sel.kind === "database") && sel.id) {
        await sidebarAction("copy-link", sel.kind, sel.id, state.elements.find((e: any) => e.kind === sel.kind && e.id === sel.id));
      }
    },
    "element-lock": async () => {
      const sel = state.selection;
      if ((sel.kind === "page" || sel.kind === "database") && sel.id && sel.data) {
        await toggleLocked(sel.kind, sel.id, !isElementLocked(sel.data));
      }
    },
    "element-private": async () => {
      const sel = state.selection;
      if ((sel.kind === "page" || sel.kind === "database") && sel.id && sel.data) {
        const localPrivate = (sel.data.private_local ?? sel.data.private ?? (sel.data.properties && sel.data.properties.private)) === true;
        await togglePrivate(sel.kind, sel.id, !localPrivate);
      }
    },
    "element-delete": async () => {
      const sel = state.selection;
      if ((sel.kind !== "page" && sel.kind !== "database") || !sel.id) return;
      if (sel.kind === "page" && sel.data?.row?.row_id) {
        await confirmAndDeleteRowPage(sel.data.row, sel.id, sel.data.title || "");
      } else {
        await confirmAndDeleteElement(sel.kind, sel.id, sel.data || null);
      }
    },
    "element-icon": async () => {
      const sel = state.selection;
      if ((sel.kind !== "page" && sel.kind !== "database") || !sel.id) return;
      openIconPicker(sel.kind, sel.id, superPopupAnchor());
    },
    "element-cover": async () => {
      const sel = state.selection;
      if ((sel.kind !== "page" && sel.kind !== "database") || !sel.id || !sel.data) return;
      const cover = sel.kind === "page" ? sel.data.properties?.cover : sel.data.cover;
      openCoverPopover(superPopupAnchor(), sel.kind, sel.id, cover || null, "upload");
    },
    "element-remove-cover": async () => {
      const sel = state.selection;
      if ((sel.kind !== "page" && sel.kind !== "database") || !sel.id) return;
      await setViewCover(sel.kind, sel.id, null);
    },
    "optimize-database": async () => {
      const r = await api.request("optimize_database", {});
      if (!r || !r.ok) { showToast(`Optimize failed: ${(r && r.error) || "unknown error"}`); return; }
      const res = r.result || {};
      const fmt = (n: any) => {
        n = Number(n) || 0;
        if (n < 1024) return `${n} B`;
        if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
        return `${(n / (1024 * 1024)).toFixed(1)} MB`;
      };
      const saved = Number(res.saved_bytes) || 0;
      showToast(saved > 0 ? `Database optimized — saved ${fmt(saved)} in ${res.elapsed_ms ?? 0} ms` : `Database optimized in ${res.elapsed_ms ?? 0} ms`);
    },
    "rebuild-search-index": async () => {
      const r = await api.request("rebuild_search_index", {});
      if (!r || !r.ok) { showToast(`Rebuild failed: ${(r && r.error) || "unknown error"}`); return; }
      const res = r.result || {};
      showToast(`Search index rebuilt — ${res.indexed ?? 0} entries in ${res.elapsed_ms ?? 0} ms`);
    },
    "workspace-clean-assets": async () => {
      const r = await api.request("clean_orphaned_assets", {});
      if (!r || !r.ok) { showToast(`Clean failed: ${(r && r.error) || "unknown error"}`); return; }
      const n = (r.result?.removed || []).length;
      showToast(n ? `Removed ${n} unused asset${n === 1 ? "" : "s"}` : "No unused assets");
    },
    "element-history": async () => {
      const sel = state.selection;
      if ((sel.kind !== "page" && sel.kind !== "database") || !sel.id) return;
      const active = !!(state.revision && state.revision.kind === sel.kind && state.revision.id === sel.id);
      if (active) exitRevisionMode();
      else await openRevisionMode(sel.kind, sel.id);
    },
    "element-properties-panel": async () => {
      const sel = state.selection;
      if ((sel.kind !== "page" && sel.kind !== "database") || !sel.data) return;
      state.propsPanelOpen = !state.propsPanelOpen;
      togglePropsPanel();
    },
    "element-toggle-toc": async () => {
      const sel = state.selection;
      if ((sel.kind !== "page" && sel.kind !== "database") || !sel.id || !sel.data) return;
      const opts = viewOptionsOf(sel.data, sel.kind);
      await applyViewOption(sel.kind, sel.id, { toc: !opts.toc });
    },
    "element-max-width": async () => { await openElementMaxWidthDialog(); },
    "element-density-compact": async () => { await applyElementViewOption({ density: "compact" }); },
    "element-density-normal": async () => { await applyElementViewOption({ density: "normal" }); },
    "element-density-comfy": async () => { await applyElementViewOption({ density: "comfy" }); },
    "element-font-sans": async () => { await applyElementViewOption({ font: "sans" }); },
    "element-font-serif": async () => { await applyElementViewOption({ font: "serif" }); },
    "element-font-mono": async () => { await applyElementViewOption({ font: "mono" }); },
    "db-row-limit-50": async () => { await applySuperRowLimit(50); },
    "db-row-limit-200": async () => { await applySuperRowLimit(200); },
    "db-row-limit-unlimited": async () => { await applySuperRowLimit(null); },
    "db-row-limit-custom": async () => {
      const sel = state.selection;
      if (sel.kind !== "database" || !sel.id || !sel.data) return;
      const cur = viewOptionsOf(sel.data, sel.kind).rowLimit;
      const answer = await promptText("Page limit", "Number of pages loaded at a time", cur ? String(cur) : "");
      if (answer === null) return;
      const text = answer.trim();
      const n = Number(text);
      if (!text || !Number.isInteger(n) || n <= 0) { showToast("Enter a positive whole number"); return; }
      await applySuperRowLimit(n);
    },
    "db-view-tabs-left": async () => { await applyDatabaseViewListPatch({ view_tabs_position: "left" }); },
    "db-view-tabs-top": async () => { await applyDatabaseViewListPatch({ view_tabs_position: "top" }); },
    "db-toggle-page-counts": async () => {
      const sel = state.selection;
      if (sel.kind !== "database" || !sel.id || !sel.data) return;
      await applyDatabaseViewListPatch({ show_view_counts: sel.data.show_view_counts === false });
    },
    "db-toggle-all-pages-tab": async () => {
      const sel = state.selection;
      if (sel.kind !== "database" || !sel.id || !sel.data) return;
      await applyDatabaseViewListPatch({ hide_all_rows: !sel.data.hide_all_rows });
    },
    "page-toggle-full-width": async () => {
      const sel = state.selection;
      if (sel.kind === "page" && sel.id) await toggleFullWidth(sel.id);
    },
    "page-type-document": async () => {
      const sel = state.selection;
      if (sel.kind === "page" && sel.id) await setPageType(sel.id, "document");
    },
    "page-type-slides": async () => {
      const sel = state.selection;
      if (sel.kind === "page" && sel.id) await setPageType(sel.id, SLIDES_PAGE_TYPE);
    },
    "new-page": async () => { await createElement("page"); },
    "new-database": async () => { await createElement("database"); },
    "search-pages": async () => { openFuzzyFinder(); },
    "fallback-search": async (it: any) => { openFuzzyFinder({ query: it.query || "" }); },
    "fallback-ai": async (it: any) => {
      if (!aiConfigured()) {
        openSettings({ tab: "ai" });
        showToast("Configure AI in Settings → AI first");
        return;
      }
      const text = String(it.query || "").trim();
      if (!text) return;
      state.ai.open = true;
      await sendAiMessage(`Help me with: ${text}`);
    },
    "search-selection": async (it: any) => { openFuzzyFinder({ query: it.query || selectedTextOutsideAi().trim() }); },
    "page-from-selection": async (it: any) => {
      const text = String(it.query || selectedTextOutsideAi() || "").trim();
      const draft = selectionPageDraft(text);
      if (!draft) return;
      const r = await api.request("create", { kind: "page", title: draft.title });
      if (!r || !r.ok) { showToast((r && r.error) || "Could not create page"); return; }
      const blocks = parseMarkdownBlocks(draft.markdown);
      const save = await savePageRequest( { id: r.result.id, title: draft.title, blocks });
      if (!save || !save.ok) { showToast((save && save.error) || "Could not save page"); return; }
      await reload();
      await openElement("page", r.result.id);
      showToast(`Created page “${draft.title}”`);
    },
    "home": async () => { await openHome(); },
    "library": async () => { await openLibrary(); },
    "library-tab-pages": async () => {
      state.library.tab = "pages";
      if (state.selection.kind === "library") render(); else await openLibrary();
    },
    "library-tab-ai": async () => {
      if (!state.ai.prefs.enabled) { openSettings({ tab: "ai" }); showToast("Enable AI in Settings → AI first"); return; }
      state.library.tab = "ai";
      if (state.selection.kind === "library") render(); else await openLibrary();
    },
    "library-refresh": async () => { await loadLibrary(); },
    "library-search": async () => {
      if (state.library.tab === "ai") state.library.tab = "pages";
      if (state.selection.kind !== "library") await openLibrary(); else render();
      requestAnimationFrame(() => (document.querySelector(".library-search") as any)?.focus?.());
    },
    "media": async () => { await openMediaLibrary(); },
    "media-add": async () => {
      if (workspaceReadonly()) return;
      const path = await pickMediaUpload("all");
      if (path) await loadMediaLibrary({ silent: state.selection.kind === "media" });
    },
    "media-refresh": async () => { await loadMediaLibrary({ silent: state.selection.kind === "media" }); },
    "media-toggle-view": async () => { setMediaView(state.media.view === "list" ? "cards" : "list"); },
    "media-show-orphans": async () => { state.media.filter = "orphans"; render(); },
    "media-delete-orphans": async () => { await deleteOrphanMedia(); },
    "media-toggle-git": async () => {
      const excluded = !!(state.media.gitIgnored || state.meta.media?.exclude_from_git);
      await toggleMediaGitExcluded(!excluded);
    },
    "media-selected-copy-path": async () => {
      const item = currentSelectedMediaItem();
      if (!item) return;
      try { await navigator.clipboard.writeText(item.path); showToast(`Copied path: ${item.path}`); }
      catch { showToast(item.path); }
    },
    "media-selected-download": async () => {
      const item = currentSelectedMediaItem();
      if (!item) return;
      await mediaStorageAction("download", item, `Downloaded “${mediaDisplayName(item)}”`);
    },
    "media-selected-remove-local": async () => {
      const item = currentSelectedMediaItem();
      if (!item) return;
      await mediaStorageAction("remove_local", item, `Removed local copy of “${mediaDisplayName(item)}”`);
    },
    "media-selected-remove-s3": async () => {
      const item = currentSelectedMediaItem();
      if (!item) return;
      await mediaStorageAction("delete_remote", item, `Removed “${mediaDisplayName(item)}” from S3`);
    },
    "media-selected-delete": async () => {
      const item = currentSelectedMediaItem();
      if (!item) return;
      await deleteMediaItem(item);
    },
    "calendar": async () => { await openOverallCalendar(); },
    "calendar-today": async () => {
      const parts = String(todayIso() || "2000-01-01").split("-").map(Number);
      state.calendarMonth.overall = { year: parts[0], month: parts[1] };
      render();
    },
    "calendar-prev-month": async () => { shiftOverallCalendarMonth(-1); },
    "calendar-next-month": async () => { shiftOverallCalendarMonth(1); },
    "calendar-sources": async () => { state.overallCalendar.sourcesOpen = true; render(); },
    "calendar-goto-month": async () => {
      const parts = String(todayIso() || "2000-01-01").split("-").map(Number);
      const saved = state.calendarMonth && state.calendarMonth.overall;
      const cur = saved && Number.isFinite(saved.year) && Number.isFinite(saved.month) ? saved : { year: parts[0], month: parts[1] };
      openCalendarGotoDialog(cur, (next: any) => { state.calendarMonth.overall = next; render(); });
    },
    "toggle-sidebar": async () => { toggleSidebar(); },
    "ai-open": async () => { openAiChat(); },
    "ai-new-chat": async () => { startNewAiChat(); },
    "ai-summarize": async () => {
      if (!aiConfigured()) {
        openSettings({ tab: "ai" });
        showToast("Configure AI in Settings → AI first");
        return;
      }
      const sel = state.selection;
      const what = sel.kind === "database"
        ? `database “${(sel.data && sel.data.name) || sel.id}”`
        : `page “${(sel.data && sel.data.title) || sel.id}”`;
      state.ai.open = true;
      await sendAiMessage(`Summarise the current ${what} in a few clear bullet points using the current context.`);
    },
    "ai-selection": async (it: any) => {
      if (!aiConfigured()) {
        openSettings({ tab: "ai" });
        showToast("Configure AI in Settings → AI first");
        return;
      }
      const text = String(it.query || selectedTextOutsideAi().trim()).trim();
      if (!text) return;
      const quoted = text.split(/\r?\n/).map((line: any) => `> ${line}`).join("\n");
      state.ai.open = true;
      await sendAiMessage(`Help me with this selected text:\n\n${quoted}`);
    },
    "ai-enable": async () => { openSettings({ tab: "ai" }); },
    "keyboard-shortcuts": async () => { openKeyboardShortcuts(); },
    "check-updates": async () => {
      await checkForUpdatesNow();
      openSettings({ tab: "about" });
    },
    "palette-clear-recents": async () => {
      try { localStorage.removeItem(SUPER_RECENT_KEY); } catch { /* ignore */ }
      showToast("Recent actions cleared");
    },
    "palette-reset-frequency": async () => {
      try { localStorage.removeItem(SUPER_FREQUENCY_KEY); } catch { /* ignore */ }
      showToast("Action usage stats reset");
    },
    "theme-change": async () => { openSuperMenu("theme"); },
    "zoom-in": async () => { await api.zoom?.("in"); },
    "zoom-out": async () => { await api.zoom?.("out"); },
    "zoom-reset": async () => { await api.zoom?.("reset"); },
    "reload": async () => { await reload(); },
    "switch-workspace": async () => { openSwitchWorkspaceDialog(); },
    "workspace-reveal": async () => {
      const res = await api.revealWorkspace?.(state.root);
      if (res && res.ok === false) showToast(`Could not open workspace folder: ${res.error || "unavailable"}`);
    },
    "workspace-backup": async () => {
      let r = null;
      try { r = await api.backupWorkspace?.(); } catch (e: any) { r = { ok: false, error: String((e && e.message) || e) }; }
      if (!r || !r.ok) { showToast(`Backup failed: ${(r && r.error) || "unknown error"}`); return; }
      showToast(`Workspace backed up to ${r.path}`);
    },
    "workspace-restore-backup": async () => {
      if (!api.restoreWorkspaceBackup) { showToast("Restore from backup is unavailable"); return; }
      let info = null;
      try { info = await api.restoreWorkspaceBackup?.(); } catch (e: any) { info = { ok: false, error: String((e && e.message) || e) }; }
      if (!info) return;
      if (info.ok === false) { showToast(`Restore failed: ${info.error || "unknown error"}`); return; }
      if (info.root) await applyWorkspaceInfo(info);
    },
    "settings": async () => { openSettings(); },
    "settings-regional": async () => { openSettings({ tab: "regional" }); },
    "settings-themes": async () => { openSettings({ tab: "themes" }); },
    "settings-application": async () => { openSettings({ tab: "application" }); },
    "settings-ai": async () => { openSettings({ tab: "ai" }); },
    "settings-maintenance": async () => { openSettings({ tab: "maintenance" }); },
    "settings-about": async () => { openSettings({ tab: "about" }); },
    "documentation": async () => { await immediateOpenDocs(); },
    "git-sync": async () => { await triggerGitSync("sync"); },
    "git-pull": async () => { await triggerGitSync("pull"); },
    "git-push": async () => { await triggerGitSync("push"); },
    "git-switch-branch": async () => { await gitSwitchBranchPrompt(); },
    "git-new-branch": async () => { await gitNewBranchPrompt(); },
    "git-merge-branch": async () => { await gitMergeBranchPrompt(); },
    "git-close-branch": async () => { await gitCloseBranchPrompt(); },
    "git-enable": async () => { openGitSetupDialog({ mode: "enable" }); },
    "git-clone": async () => { openGitSetupDialog({ mode: "clone" }); },
    "git-resolve-conflicts": async () => { await openGitConflictResolver(); },
    "git-hosting": async () => { openWorkspaceView(); },
    "pull-article": async () => { openPullArticleDialog(); },
  };

  async function executeSuperAction(it: any) {
    const id = it && it.id ? it.id : "";
    if (id.startsWith("theme:")) {
      const themeId = id.slice("theme:".length);
      updateTheme({ ...state.theme, general: themeId, generalRandom: "" });
      render();
      showToast(`Theme: ${generalScheme(themeId).name}`);
      return;
    }
    const handler = Object.prototype.hasOwnProperty.call(SUPER_ACTION_HANDLERS, id) ? SUPER_ACTION_HANDLERS[id] : null;
    if (!handler) return;
    return handler(it);
  }

  // ---------------------------------------------------------------------------
  // Optional AI assistant: chat panel, settings, Library workspace files and
  // renderer-side tool execution (with confirmation for destructive actions).
  // ---------------------------------------------------------------------------

  const AI_PROVIDER_FALLBACK = [
    { id: "anthropic", label: "Anthropic", defaultModel: "claude-sonnet-4-5", needsKey: true, needsBaseUrl: false, cli: false },
    { id: "openai", label: "OpenAI", defaultModel: "gpt-4.1-mini", needsKey: true, needsBaseUrl: false, cli: false },
    { id: "deepseek", label: "DeepSeek", defaultModel: "deepseek-flash", needsKey: true, needsBaseUrl: false, cli: false },
    { id: "openai-compatible", label: "OpenAI-compatible", defaultModel: "", needsKey: false, needsBaseUrl: true, cli: false },
    { id: "claude-cli", label: "Claude CLI", defaultModel: "", needsKey: false, needsBaseUrl: false, cli: true },
  ];

  function aiConfigured() {
    const p = state.ai.prefs;
    if (!p.enabled) return false;
    if (p.needsKey && !p.hasApiKey) return false;
    if (p.needsBaseUrl && !p.baseUrl) return false;
    if (p.isCli && !p.claudeCliAvailable) return false;
    return true;
  }

  /** Inline AI assistance in the Button/Formula editors is only offered when the
   *  assistant is enabled and the current item is not Private. */
  function aiInlineAssistEnabled() {
    if (!state.ai || !state.ai.prefs || !state.ai.prefs.enabled) return false;
    if (isElementPrivate(state.selection && state.selection.data)) return false;
    return true;
  }
  return {
    openSuperMenu, closeSuperMenu, executeSuperAction, superHighlightedLabel, openKeyboardShortcuts,
    closeKeyboardShortcuts, shiftOverallCalendarMonth, openElementMaxWidthDialog,
    aiConfigured, aiInlineAssistEnabled, AI_PROVIDER_FALLBACK,
    isSuperMenuOpen: () => !!superMenu,
    isShortcutsOverlayOpen: () => !!shortcutsOverlay,
  };
}
