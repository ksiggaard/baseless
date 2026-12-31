// Sidebar and workspace menus: expanded/compact sidebar, reload menu, workspace
// menu, sidebar foot/update dot, customize dialog and sidebar action dispatch.
import { workspaceMenuItems, displayWorkspaceName, isElementPrivate, updateIndicator, reloadMenuItems, gitSyncIndicator, formatShortcut } from "../workspace-ui.js";
import { moveSection, compactRecentLimit } from "../sidebar-model.js";
import type { ElBuilder, IconRenderer } from "./types.js";

export interface SidebarViewContext {
  el: ElBuilder;
  state: any;
  api: Record<string, any>;
  platform: string;
  brandSvg: () => any;
  defaultTypeIcon: (kind: string, extraClass?: string) => any;
  renderIconEl: IconRenderer;
  showToast: (message: string) => void;
  workspaceReadonly: () => boolean;
  homeConfig: () => any;
  setSidebarMode: (mode: string) => void;
  toggleSidebar: () => void;
  closeSidebarOverlay: () => void;
  toggleSidebarOverlay: () => void;
  openElement: (kind: string, id: string) => Promise<any>;
  openHome: (opts?: any) => Promise<any>;
  openLibrary: (opts?: any) => Promise<any>;
  openMediaLibrary: (opts?: any) => Promise<any>;
  openOverallCalendar: (opts?: any) => Promise<any>;
  openSettings: (opts?: any) => void;
  openNewPageMenu: (evOrAnchor: any, opts?: any) => void;
  openSwitchWorkspaceDialog: () => Promise<any>;
  openWorkspaceView: () => void;
  applyWorkspaceInfo: (info: any) => Promise<any>;
  promptText: (title: string, label: string, initial?: string) => Promise<string | null>;
  refresh: () => Promise<any>;
  refreshSidebarItems: () => void;
  refreshWorkspaceMeta: () => Promise<any>;
  render: () => void;
  reload: () => Promise<any>;
  renderSidebarItems: () => any;
  openFuzzyFinder: (opts?: any) => void;
  confirmDialog: (opts: any) => Promise<boolean>;
  triggerGitSync: (kind: string) => Promise<any>;
  openGitConflictResolver: () => Promise<any>;
  openGitSetupDialog: (opts?: any) => void;
}

export function createSidebarViewFeature(ctx: SidebarViewContext) {
  const {
    el, state, api, platform, brandSvg, defaultTypeIcon, renderIconEl, showToast, workspaceReadonly,
    homeConfig, setSidebarMode, toggleSidebar, closeSidebarOverlay, toggleSidebarOverlay, openElement,
    openHome, openLibrary, openMediaLibrary, openOverallCalendar, openSettings, openNewPageMenu,
    openSwitchWorkspaceDialog, openWorkspaceView, applyWorkspaceInfo, promptText, refresh,
    refreshSidebarItems, refreshWorkspaceMeta, render, reload, renderSidebarItems, openFuzzyFinder,
    confirmDialog, triggerGitSync, openGitConflictResolver, openGitSetupDialog,
  } = ctx;
  const PAGE_ICONS = {

  slides: '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3" width="12" height="8.5" rx="1.4"/><path d="M8 11.5v2M5.5 13.5h5"/></svg>',
  layout: '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" aria-hidden="true"><path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11"/><circle cx="5.5" cy="4.5" r="1.4" fill="currentColor" stroke="none"/><circle cx="10" cy="8" r="1.4" fill="currentColor" stroke="none"/><circle cx="7" cy="11.5" r="1.4" fill="currentColor" stroke="none"/></svg>',
  lock: '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="7" width="9" height="6.5" rx="1.5"/><path d="M5.5 7V5.2a2.5 2.5 0 0 1 5 0V7"/></svg>',
  unlock: '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="7" width="9" height="6.5" rx="1.5"/><path d="M5.5 7V5.2a2.5 2.5 0 0 1 5 0"/></svg>',
  private: '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 8s2-4 5.5-4 5.5 4 5.5 4-2 4-5.5 4S2.5 8 2.5 8Z"/><circle cx="8" cy="8" r="1.6"/><path d="m3 3 10 10"/></svg>',
  image: '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="3" width="11" height="10" rx="1.6"/><circle cx="6" cy="6.5" r="1.1" fill="currentColor" stroke="none"/><path d="m2.8 11.5 3.2-3 2.5 2.2 2-1.8 2.7 2.4"/></svg>',
  coverOff: '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="3" width="11" height="10" rx="1.6"/><path d="m6.5 6.5 3 3m0-3-3 3"/></svg>',
  panel: '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3" width="12" height="10" rx="1.6"/><path d="M9.5 3v10"/></svg>',
  clean: '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 13h10M4.5 13 9.8 4l1.8 1.1L6.3 13M11.6 2.2l.4 1.2 1.2.4-1.2.4-.4 1.2-.4-1.2-1.2-.4 1.2-.4z"/></svg>',
  openFile: '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 2.5h4.5V7M13.5 2.5 7.5 8.5M12 9.5v3a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5.5a1 1 0 0 1 1-1h3"/></svg>',
  pullOut: '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 3H3.5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h3M9 11l3-3-3-3M12 8H6"/></svg>',
  trash: '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5M6.8 7v4M9.2 7v4"/></svg>',
  fullWidth: '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 8h12M5 5l-3 3 3 3M11 5l3 3-3 3"/></svg>',
  maxWidth: '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 3v10M12.5 3v10M3.5 8h9M6 6 4 8l2 2M10 6l2 2-2 2"/></svg>',
  toc: '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" aria-hidden="true"><path d="M3 4.5h10M3 8h7M3 11.5h9"/></svg>',
  densityCompact: '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M3 5h10M3 8h10M3 11h10"/></svg>',
  densityNormal: '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" aria-hidden="true"><path d="M3 3.5h10M3 8h10M3 12.5h10"/></svg>',
  densityComfy: '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" aria-hidden="true"><path d="M3 2.5h10M3 8h10M3 13.5h10"/></svg>',
  font: '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 13 6.5 3.5 10.5 13M4 9.8h5"/><path d="M11 10.5c0-1.2 1-1.9 2.4-1.9.4 0 .8 0 1.1.2v2.9c0 .8-.6 1.3-1.5 1.3-1 0-1.7-.6-1.7-1.3 0-.9.9-1.3 2-1.3h1.2" stroke-width="1.1"/></svg>',
  rows: '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="3" width="11" height="10" rx="1.6"/><path d="M2.5 6.5h11M2.5 9.8h11"/></svg>',
  check: '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3.5 8.5 3 3 6-7"/></svg>',
  history: '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8a5 5 0 1 0 1.5-3.5"/><path d="M2.5 3v3h3"/><path d="M8 5.2v3l2 1.2"/></svg>',
  icon: '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="5.6"/><path d="M5.8 6.8h.01M10.2 6.8h.01M5.4 9.6c.7.9 1.6 1.3 2.6 1.3s1.9-.4 2.6-1.3"/></svg>',
  importData: '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2.5v7M5.2 7l2.8 2.8L10.8 7M3 13h10"/></svg>',
  exportData: '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 10.5v-7M5.2 6l2.8-2.8L10.8 6M3 13h10"/></svg>',
  share: '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="4" r="1.8"/><circle cx="4" cy="8" r="1.8"/><circle cx="12" cy="12" r="1.8"/><path d="m5.6 7 4.8-2M5.6 9l4.8 2"/></svg>',
};
  let lastCompactRecentLimit: any = null;

  /** Recent pages/databases currently visible in the compact rail, newest first. */
  function compactRecentEntries() {
    const fmt = compactRecentLimit(window.innerHeight);
    lastCompactRecentLimit = fmt;
    return state.recentElements.filter((r: any) =>
      state.elements.some((e: any) => e.kind === r.kind && e.id === r.id)
      || (state.selection.kind === r.kind && state.selection.id === r.id)).slice(0, fmt);
  }

  /** Compact sidebar: a slim icon rail with brand/search/new/library, the most
   *  recently opened pages/databases (1–5 by viewport height), a small button
   *  that opens the full sidebar as an overlay, and the workspace menu. */
  function renderCompactSidebar() {
    const ro = workspaceReadonly();
    const iconBtn = (glyph: any, title: any, onclick: any, opts: any = {}) => el("button", {
      class: `compact-btn${opts.active ? " active" : ""}${opts.className ? " " + opts.className : ""}`,
      type: "button",
      title,
      "aria-label": title,
      onclick,
    }, glyph);
    const customTopBarActive = state.uiPrefs.customTopBarActive === true;
    const brandBtn = customTopBarActive ? null : iconBtn(brandSvg(), `Expand sidebar (${formatShortcut("Shift+B", platform)})`, () => setSidebarMode("expanded"), { className: "compact-brand" });
    const searchBtn = customTopBarActive ? null : iconBtn(el("span", { class: "mi" }, "search"), `Search pages and databases (${formatShortcut("P", platform)})`, () => openFuzzyFinder());
    const newBtn = ro ? null : el("button", {
      class: "compact-btn",
      type: "button",
      title: `New page or database (${formatShortcut("N", platform)})`,
      "aria-label": "New page or database",
      onmousedown: (e: any) => { e.preventDefault(); openNewPageMenu(e.currentTarget, {}); },
      onclick: (e: any) => { if (e.detail === 0) openNewPageMenu(e.currentTarget, {}); },
    }, el("span", { class: "mi" }, "edit_square"));
    const homeBtn = homeConfig().enabled
      ? iconBtn(el("span", { class: "mi" }, "home"), "Home — workspace overview", () => openHome(), { active: state.selection.kind === "home" })
      : null;
    const libraryBtn = iconBtn(el("span", { class: "mi" }, "library_books"), "Library — all pages and databases",
      () => openLibrary(), { active: state.selection.kind === "library" });
    const mediaBtn = iconBtn(el("span", { class: "mi" }, "image"), "Media — images, videos, audio and files",
      () => openMediaLibrary(), { active: state.selection.kind === "media" });
    const calendarBtn = iconBtn(el("span", { class: "mi" }, "calendar_month"), "Calendar — dates across all databases",
      () => openOverallCalendar(), { active: state.selection.kind === "calendar" });

    const recentAll = compactRecentEntries();
    const recentBtns = recentAll.map((r: any, i: any) => {
      const entry = state.elements.find((e: any) => e.kind === r.kind && e.id === r.id);
      const active = state.selection.kind === r.kind && state.selection.id === r.id;
      const iconEl = renderIconEl(entry?.icon, entry?.icon_image, { className: "sidebar-icon compact-el-icon", color: entry?.icon_color });
      // The first recent item is the current/most-recent one and needs no
      // shortcut; item two is 1 so repeating Ctrl/Cmd+Shift+1 toggles the two
      // latest pages.
      const shortcut = i > 0 ? formatShortcut(`Shift+${i}`, platform) : "";
      const title = `${r.title || entry?.title || r.id} — ${r.kind === "database" ? "Database" : "Page"}${isElementPrivate(entry) ? " — Private (hidden from AI and MCP)" : ""}${shortcut ? ` — ${shortcut}` : ""}`;
      return el("button", {
        class: `compact-btn compact-recent-btn${active ? " active" : ""}`,
        type: "button",
        "data-kind": r.kind,
        "data-id": r.id,
        title,
        "aria-label": title,
        onclick: async () => { await openElement(r.kind, r.id); },
      }, iconEl || defaultTypeIcon(r.kind, "compact-el-icon"),
      i > 0 ? el("span", { class: "compact-shortcut-badge", "aria-hidden": "true" }, String(i)) : null);
    });
    const overlayBtn = el("button", {
      class: "compact-overlay-btn",
      type: "button",
      title: state.sidebarOverlayOpen ? "Hide full sidebar" : "Show full sidebar",
      "aria-label": state.sidebarOverlayOpen ? "Hide full sidebar" : "Show full sidebar",
      onclick: (e: any) => { e.preventDefault(); e.stopPropagation(); toggleSidebarOverlay(); },
    }, el("span", { class: "mi" }, "chevron_right"));

    const wsName = displayWorkspaceName(state.meta, state.root);
    const wsIcon = renderIconEl(state.meta.icon, state.meta.iconImage, { className: "compact-ws-icon", color: state.meta.iconColor });
    const updateInd = updateIndicator(state.update);
    const wsBtn = el("button", {
      class: "compact-btn compact-workspace",
      type: "button",
      title: `${wsName}${ro ? " (read-only)" : ""}${updateInd ? ` — ${updateInd.title}` : ""} — workspace menu`,
      "aria-label": `${wsName} workspace menu`,
      onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); toggleWorkspaceMenu(e.currentTarget); },
      onclick: (e: any) => { if (e.detail === 0) { e.preventDefault(); toggleWorkspaceMenu(e.currentTarget); } },
    }, wsIcon || el("span", { class: "mi" }, "folder"), updateInd ? el("span", { class: "compact-update-dot" }) : null);

    const panel = el("div", {
      class: "sidebar-hover-panel",
      "aria-label": "Sidebar",
      onclick: (e: any) => { if (e.target.closest?.("button")) closeSidebarOverlay(); },
    }, ...renderSidebarContent());

    return el("aside", { class: `sidebar sidebar-compact${state.sidebarOverlayOpen ? " overlay-open" : ""}`, "aria-label": "Compact sidebar" },
      el("div", { class: "compact-rail" },
        el("div", { class: "compact-top" },
          brandBtn,
          el("div", { class: "compact-group" }, searchBtn, newBtn, homeBtn, libraryBtn, mediaBtn, calendarBtn),
        ),
        recentBtns.length ? el("div", { class: "compact-sep", role: "separator", "aria-hidden": "true" }) : null,
        el("div", { class: "compact-recents" }, ...recentBtns, overlayBtn),
        el("div", { class: "spacer" }),
        el("div", { class: "compact-bottom" }, wsBtn),
      ),
      panel,
    );
  }

  /** Full sidebar contents (shared by the expanded sidebar and compact peeks). */
  function gitLogoSvg() {
    return `<svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="4" cy="3" r="1.5"/><circle cx="4" cy="13" r="1.5"/><circle cx="12" cy="6" r="1.5"/><path d="M4 4.5v7M4 9c0-2 2-3 4-3h2.5"/></svg>`;
  }

  let reloadMenuEl: any = null;
  function closeReloadMenu() {
    reloadMenuEl?.remove();
    reloadMenuEl = null;
  }

  function openReloadMenu(anchor: any) {
    const existing = document.querySelector(".workspace-reload-menu");
    if (existing) {
      existing.remove();
      if (reloadMenuEl === existing) reloadMenuEl = null;
      const prev = document.querySelector(".workspace-reload-btn.active");
      if (prev) { prev.classList.remove("active"); prev.setAttribute("aria-expanded", "false"); }
      return;
    }
    const menu = el("div", { class: "page-menu workspace-reload-menu" });
    anchor.classList.add("active");
    anchor.setAttribute("aria-expanded", "true");
    const close = () => {
      menu.remove();
      if (reloadMenuEl === menu) reloadMenuEl = null;
      anchor.classList.remove("active");
      anchor.setAttribute("aria-expanded", "false");
      document.removeEventListener("mousedown", onDoc, true);
      document.removeEventListener("keydown", onKey, true);
    };
    const onDoc = (e: any) => { if (!menu.isConnected) { close(); return; } if (e.target.closest?.(".workspace-reload-menu, .workspace-reload-btn")) return; close(); };
    const onKey = (e: any) => { if (e.key === "Escape") { e.preventDefault(); close(); } };
    const icons: Record<string, string> = { reload: "refresh", sync: "sync", pull: "download", push: "upload", resolve: "warning", hosting: "settings", "enable-git": "add_link", "clone-git": "download" };
    if (state.gitStatus && state.gitStatus.repo && state.gitStatus.branch) {
      menu.append(el("div", { class: "workspace-reload-branch", title: "Active Git branch" },
        el("span", { class: "mi", "aria-hidden": "true" }, "call_split"),
        el("span", {}, `Branch: ${state.gitStatus.branch}`),
      ));
    }
    const sync = gitSyncIndicator(state.gitStatus);
    if (sync) menu.append(el("div", { class: `workspace-reload-status ${sync.tone}` }, sync.title));
    for (const item of reloadMenuItems(state.gitStatus, platform)) {
      menu.append(el("button", {
        class: "page-menu-item workspace-reload-item",
        type: "button",
        onclick: () => {
          close();
          if (item.id === "reload") { reload(); return; }
          if (item.id === "sync" || item.id === "pull" || item.id === "push") { triggerGitSync(item.id); return; }
          if (item.id === "resolve") { openGitConflictResolver(); return; }
          if (item.id === "hosting") { openWorkspaceView(); return; }
          if (item.id === "enable-git") { openGitSetupDialog({ mode: "enable" }); return; }
          if (item.id === "clone-git") { openGitSetupDialog({ mode: "clone" }); return; }
        },
      },
        el("span", { class: "page-menu-icon mi" }, icons[item.id] || "chevron_right"),
        el("span", { class: "page-menu-label" }, item.label),
        item.shortcut ? el("span", { class: "page-menu-shortcut" }, item.shortcut) : null,
      ));
    }
    document.body.append(menu);
    reloadMenuEl = menu;
    const r = anchor.getBoundingClientRect();
    const width = 285;
    menu.style.width = `${width}px`;
    menu.style.left = `${Math.round(Math.max(8, Math.min(r.right - width, window.innerWidth - width - 8)))}px`;
    menu.style.top = `${Math.round(r.bottom + 6)}px`;
    setTimeout(() => {
      document.addEventListener("mousedown", onDoc, true);
      document.addEventListener("keydown", onKey, true);
    }, 0);
  }

  function renderWorkspaceReloadButton() {
    const isGit = !!(state.gitStatus && state.gitStatus.repo);
    const sync = gitSyncIndicator(state.gitStatus);
    const reloadBase = isGit
      ? `Reload or Git actions${state.gitStatus.branch ? ` · branch ${state.gitStatus.branch}` : ""}`
      : "Reload workspace options";
    const reloadTitle = sync ? `${reloadBase} · ${sync.title}` : reloadBase;
    const busy = !!state.gitBusy;
    return el("button", {
      class: `sidebar-icon-btn workspace-reload-btn${isGit ? " is-git" : ""}${busy ? " is-busy" : ""}${sync ? ` needs-sync ${sync.tone}` : ""}`,
      title: busy ? `${state.gitBusyLabel}…` : reloadTitle,
      "aria-label": busy ? `${state.gitBusyLabel}…` : reloadTitle,
      "data-default-title": reloadTitle,
      "aria-busy": busy ? "true" : "false",
      "aria-haspopup": "menu",
      "aria-expanded": "false",
      onclick: (e: any) => { e.preventDefault(); e.stopPropagation(); openReloadMenu(e.currentTarget); },
    },
      el("span", { class: "workspace-reload-glyph" }, "↻"),
      isGit ? el("span", { class: "sidebar-git-logo", title: "Git workspace", html: gitLogoSvg() }) : null,
      sync ? el("span", { class: `workspace-sync-badge ${sync.tone}`, title: sync.title, "aria-hidden": "true" }, sync.badge) : null,
    );
  }

  function renderSidebarSearchButton() {
    return el("button", {
      class: "sidebar-icon-btn", title: `Search pages and databases (${formatShortcut("P", platform)})`, "aria-label": "Search",
      onmousedown: (e: any) => { e.preventDefault(); openFuzzyFinder(); },
    }, el("span", { class: "mi" }, "search"));
  }

  /** Pinned workspace tools: Home (when enabled), Library, Media and Calendar
   *  as a compact icon-only dock at the top of the expanded sidebar. */
  function renderSidebarPinnedTools() {
    const tools = [];
    if (homeConfig().enabled) {
      tools.push({ id: "home", icon: "home", title: "Home — workspace overview", active: state.selection.kind === "home", run: () => openHome() });
    }
    tools.push(
      { id: "library", icon: "library_books", title: "Library — all pages and databases", active: state.selection.kind === "library", run: () => openLibrary() },
      { id: "media", icon: "image", title: "Media — images, videos, audio and files", active: state.selection.kind === "media", run: () => openMediaLibrary() },
      { id: "calendar", icon: "calendar_month", title: "Calendar — dates across all databases", active: state.selection.kind === "calendar", run: () => openOverallCalendar() },
    );
    return el("div", { class: "sidebar-pinned-tools", role: "group", "aria-label": "Workspace tools" },
      ...tools.map((t: any) => el("button", {
        class: `sidebar-pinned-btn${t.active ? " active" : ""}`,
        type: "button", title: t.title, "aria-label": t.title, "data-tool": t.id,
        onclick: () => { void t.run(); },
      }, el("span", { class: "mi", "aria-hidden": "true" }, t.icon))),
    );
  }

  function renderSidebarContent() {
    const searchBtn = renderSidebarSearchButton();
    const reloadBtn = renderWorkspaceReloadButton();
    const brandRow = state.uiPrefs.customTopBarActive ? null : el("div", { class: "brand" }, brandSvg(), el("span", { class: "brand-name" }, "Baseless"), searchBtn, reloadBtn);
    return [
      brandRow,
      renderSidebarPinnedTools(),
      renderSidebarItems(),
      el("button", { class: "sidebar-customize-btn", title: "Customize sidebar", onmousedown: (e: any) => { e.preventDefault(); openCustomizeSidebarDialog(); } },
        el("span", { class: "page-menu-icon", html: PAGE_ICONS.layout }), el("span", {}, "Customize sidebar")),
      renderSidebarFoot(),
    ];
  }

  function renderSidebar() {
    if (state.sidebarMode === "compact") return renderCompactSidebar();
    return el("aside", { class: "sidebar" }, ...renderSidebarContent());
  }

  // ---- Custom sections: add / rename / delete dialog -------------------------
  function openCustomizeSidebarDialog() {
    const overlay = el("div", { class: "confirm-overlay" });
    const close = () => overlay.remove();
    const listEl = el("div", { class: "customize-sections-list" });
    const nameInput = el("input", { class: "form-input", type: "text", placeholder: "New section name" });
    const persistOrder = async (next: any) => {
      const r = await api.request("reorder_sections", { ids: next.map((s: any) => s.id) });
      if (!r.ok) { showToast(r.error); return; }
      await refreshWorkspaceMeta();
      refreshSidebarItems();
      draw();
    };
    const moveTo = async (from: any, to: any) => {
      const secs = state.meta.sections || [];
      if (to < 0 || to >= secs.length || from === to) return;
      await persistOrder(moveSection(secs, from, to));
    };
    let dragFrom = -1;
    const draw = () => {
      listEl.replaceChildren();
      const secs = state.meta.sections || [];
      if (secs.length === 0) listEl.append(el("div", { class: "switch-empty" }, "No custom sections yet."));
      secs.forEach((sec: any, idx: any) => {
        const row = el("div", {
          class: "customize-section-row",
          draggable: "true",
          ondragstart: (e: any) => { dragFrom = idx; e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", sec.id); } catch {} row.classList.add("dragging"); },
          ondragend: () => { dragFrom = -1; row.classList.remove("dragging"); listEl.querySelectorAll(".drag-over").forEach((x: any) => x.classList.remove("drag-over")); },
          ondragover: (e: any) => { if (dragFrom >= 0) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; row.classList.add("drag-over"); } },
          ondragleave: () => row.classList.remove("drag-over"),
          ondrop: (e: any) => { e.preventDefault(); row.classList.remove("drag-over"); const from = dragFrom; dragFrom = -1; if (from >= 0 && from !== idx) moveTo(from, idx); },
        },
          el("span", { class: "customize-drag-handle", title: "Drag to reorder" }, "⋮⋮"),
          el("span", { class: "customize-section-name" }, sec.name),
          el("button", { class: "small-btn icon-btn", title: "Move up", disabled: idx === 0 ? "" : null, onclick: () => moveTo(idx, idx - 1) }, "↑"),
          el("button", { class: "small-btn icon-btn", title: "Move down", disabled: idx === secs.length - 1 ? "" : null, onclick: () => moveTo(idx, idx + 1) }, "↓"),
          el("button", { class: "small-btn", onclick: async () => {
            const name = await promptText("Rename section", "Name", sec.name);
            if (name === null || !name.trim()) return;
            const r = await api.request("rename_section", { id: sec.id, name: name.trim() });
            if (!r.ok) { showToast(r.error); return; }
            await refreshWorkspaceMeta(); refreshSidebarItems(); draw();
          } }, "Rename"),
          el("button", { class: "small-btn", onclick: async () => {
            const ok = await confirmDialog({ title: `Delete section “${sec.name}”?`, message: "Pages and databases in it move back to Pages." });
            if (!ok) return;
            const r = await api.request("delete_section", { id: sec.id });
            if (!r.ok) { showToast(r.error); return; }
            await refreshWorkspaceMeta();
            await refresh();
            refreshSidebarItems(); draw();
          } }, "Delete"),
        );
        listEl.append(row);
      });
    };
    const add = async () => {
      const name = nameInput.value.trim();
      if (!name) { showToast("Section name is required"); return; }
      const r = await api.request("add_section", { name });
      if (!r.ok) { showToast(r.error); return; }
      nameInput.value = "";
      await refreshWorkspaceMeta(); refreshSidebarItems(); draw();
    };
    nameInput.addEventListener("keydown", (e: any) => { if (e.key === "Enter") { e.preventDefault(); add(); } if (e.key === "Escape") close(); });
    const dialog = el("div", { class: "confirm-dialog customize-sidebar-dialog" },
      el("h3", {}, "Customize sidebar"),
      el("p", { class: "form-hint" }, "Create sections and drag pages or databases into them in the sidebar."),
      listEl,
      el("div", { class: "customize-add-row" }, nameInput, el("button", { class: "small-btn primary", onclick: add }, "Add section")),
      el("div", { class: "form-actions" }, el("button", { class: "small-btn", onclick: close }, "Done")),
    );
    draw();
    overlay.append(dialog);
    overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(); });
    document.body.append(overlay);
    nameInput.focus();
  }

  // Workspace popup menu (footer): Settings, Switch workspace, New workspace,
  // Documentation. Also shows the workspace pretty name + read-only badge.
  let workspaceMenuEl: any = null;

  function closeWorkspaceMenu() {
    workspaceMenuEl?.remove();
    workspaceMenuEl = null;
  }

  function closeWorkspaceMenuIfOutside(target: any): void {
    if (workspaceMenuEl && !workspaceMenuEl.contains(target) && !target.closest?.(".workspace-btn")) closeWorkspaceMenu();
  }

  function compactSidebarNeedsRender(): boolean {
    return state.sidebarMode === "compact" && compactRecentLimit(window.innerHeight) !== lastCompactRecentLimit;
  }

  function openUpdateSettings() {
    closeWorkspaceMenu();
    openSettings({ tab: "about" });
  }

  function renderSidebarUpdateDot() {
    const ind = updateIndicator(state.update);
    if (!ind) return null;
    return el("button", {
      class: `workspace-update-dot${ind.status === "downloading" ? " busy" : ""}`,
      type: "button",
      title: ind.title,
      "aria-label": ind.title,
      onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); },
      onclick: (e: any) => { e.preventDefault(); e.stopPropagation(); openUpdateSettings(); },
    });
  }

  function renderSidebarFoot() {
    const name = displayWorkspaceName(state.meta, state.root);
    const ro = workspaceReadonly();
    const iconEl = renderIconEl(state.meta.icon, state.meta.iconImage, { className: "workspace-icon", color: state.meta.iconColor });
    const branch = state.gitStatus && state.gitStatus.repo ? state.gitStatus.branch : "";
    // One clickable row (icon + name) with a hover background; clicking anywhere
    // on it opens the workspace popup menu (the menu matches the row's width).
    return el("div", { class: "sidebar-foot" },
      el("button", {
        class: "workspace-btn workspace-row",
        type: "button",
        title: `${state.root || ""}${branch ? `\nGit branch: ${branch}` : ""}`,
        onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); toggleWorkspaceMenu(e.currentTarget); },
      },
        el("span", { class: "workspace-icon-wrap" }, iconEl || el("span", { class: "workspace-icon-empty" }, "▢")),
        el("span", { class: "workspace-btn-name" }, name),
        branch ? el("span", { class: "workspace-branch-badge", title: `Current Git branch: ${branch}` }, branch) : null,
        ro ? el("span", { class: "workspace-ro-badge", title: "Read-only workspace" }, "read-only") : null,
      ),
      renderSidebarUpdateDot(),
    );
  }

  function toggleWorkspaceMenu(anchor: any) {
    if (workspaceMenuEl) { closeWorkspaceMenu(); return; }
    const menu = el("div", { class: "page-menu workspace-menu" });
    const addItem = (item: any, onPick: any) => menu.append(el("button", {
      class: "page-menu-item",
      onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); closeWorkspaceMenu(); onPick(); },
    }, el("span", { class: "page-menu-icon mi" }, item.icon), el("span", {}, item.label)));
    for (const item of workspaceMenuItems()) {
      addItem(item, () => runWorkspaceMenu(item.id));
    }
    document.body.append(menu);
    workspaceMenuEl = menu;
    // Match the trigger row's position and width.
    const r = anchor.getBoundingClientRect();
    const width = Math.max(210, Math.round(r.width));
    menu.style.left = `${Math.round(Math.max(8, Math.min(r.left, window.innerWidth - width - 8)))}px`;
    menu.style.width = `${width}px`;
    menu.style.minWidth = "0";
    menu.style.bottom = `${Math.round(window.innerHeight - r.top + 6)}px`;
    menu.style.top = "auto";
  }

  async function runWorkspaceMenu(id: any) {
    if (id === "workspace") { openWorkspaceView(); return; }
    if (id === "settings") { openSettings(); return; }
    if (id === "switch") {
      openSwitchWorkspaceDialog();
      return;
    }
    if (id === "new") {
      // Ask for a name first, then choose/create the folder.
      const name = await promptText("New workspace", "Workspace name", "");
      if (name === null) return;
      const info = await api.createWorkspace?.({ name });
      if (info && info.root) await applyWorkspaceInfo(info);
      return;
    }
    if (id === "documentation") {
      const info = await api.openDocumentation?.();
      if (info && info.root) await applyWorkspaceInfo(info);
      return;
    }
  }

  /** Blocking, front-and-center warning before workspace database migrations.
   *  Shown only when the core reports pending migrations (or a workspace newer
   *  than this build); no pending migrations means no warning. Offers a backup,
   *  a sandboxed dry run and the explicit upgrade confirmation. */
  return {
    renderCompactSidebar, renderWorkspaceReloadButton, renderSidebarSearchButton,
    renderSidebarPinnedTools, renderSidebarContent, renderSidebar, closeReloadMenu, openReloadMenu,
    closeWorkspaceMenu, toggleWorkspaceMenu, runWorkspaceMenu, openCustomizeSidebarDialog,
    renderSidebarUpdateDot, renderSidebarFoot, gitLogoSvg, PAGE_ICONS, compactRecentEntries,
    closeWorkspaceMenuIfOutside, compactSidebarNeedsRender,
  };
}
