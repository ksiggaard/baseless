// Top chrome: custom top bar, strip/history nav, tab bar, top strip, responsive
// refresh and main content shell dispatch.
import { formatShortcut } from "../workspace-ui.js";
import { moveTab, tabDropIndex } from "../tab-drag.js";
import { windowControlsOrder } from "../window-controls.js";
import type { ElBuilder, IconRenderer } from "./types.js";

export interface TopbarViewContext {
  el: ElBuilder;
  state: any;
  api: Record<string, any>;
  platform: string;
  brandSvg: () => any;
  chevronIcon: (dir: string) => any;
  closeTab: (i: number) => Promise<any>;
  defaultTypeIcon: (kind: string, extraClass?: string) => any;
  goHistory: (delta: number) => Promise<any>;
  hideTabTitlePop: () => void;
  render: () => void;
  renderAiToggleButton: () => any;
  renderIconEl: IconRenderer;
  renderMainContent: (opts?: any) => any;
  setTablerIcon: (node: any, icon: string) => void;
  showTabTitlePop: (tabEl: any, text: string) => void;
  switchTab: (i: number) => Promise<any>;
  toggleSidebar: () => void;
  renderSidebarSearchButton: () => any;
  renderWorkspaceReloadButton: () => any;
  openFuzzyFinder: (opts?: any) => void;
}

export function createTopbarViewFeature(ctx: TopbarViewContext) {
  const {
    el, state, api, platform, brandSvg, chevronIcon, closeTab, defaultTypeIcon, goHistory,
    hideTabTitlePop, render, renderAiToggleButton, renderIconEl, renderMainContent, setTablerIcon,
    showTabTitlePop, switchTab, toggleSidebar, renderSidebarSearchButton, renderWorkspaceReloadButton,
    openFuzzyFinder,
  } = ctx;
  let tabDrag: any = null; // { from, startX, active, lastTo }

  function tabRects() {
    return [...document.querySelectorAll(".tabbar .tab")].map((n: any) => {
      const r = n.getBoundingClientRect();
      return { left: r.left, right: r.right };
    });
  }

  function clearTabDropMarks() {
    for (const n of document.querySelectorAll(".tabbar .tab")) n.classList.remove("tab-drop-before", "tab-drop-after");
  }

  function markTabDrop(to: any, from: any) {
    clearTabDropMarks();
    const tabs = [...document.querySelectorAll(".tabbar .tab")] as any[];
    if (tabs.length === 0 || to < 0) return;
    // `to` is an index in the list WITHOUT the dragged tab; highlight the gap.
    // Show a line before the tab at `to` (or after the last tab if to == n-1).
    const without = tabs.filter((_: any, i: any) => i !== from);
    const before = without[to];
    if (before) before.classList.add("tab-drop-before");
    else if (tabs[tabs.length - 1]) tabs[tabs.length - 1].classList.add("tab-drop-after");
  }

  function startTabDrag(ev: any, i: any) {
    if (ev.button !== 0) return;
    tabDrag = { from: i, startX: ev.clientX, active: false, lastTo: i };
    const move = (e: any) => {
      if (!tabDrag) return;
      if (!tabDrag.active) {
        if (Math.abs(e.clientX - tabDrag.startX) < 5) return;
        tabDrag.active = true;
        document.body.classList.add("dragging-tab");
        hideTabTitlePop();
      }
      const to = tabDropIndex(tabRects(), e.clientX, tabDrag.from);
      tabDrag.lastTo = to;
      markTabDrop(to, tabDrag.from);
    };
    const up = async (e: any) => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
      document.body.classList.remove("dragging-tab");
      clearTabDropMarks();
      const d = tabDrag;
      tabDrag = null;
      if (!d || !d.active) return; // plain click — let onclick handle it
      // Swallow the click that follows a drag (the tab is replaced by render(),
      // but a click can still land on the new element at the same position).
      const swallow = (ce: any) => { ce.stopPropagation(); ce.preventDefault(); };
      window.addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", swallow, true), 0);
      const to = tabDropIndex(tabRects(), e.clientX, d.from);
      if (to === d.from) return;
      const res = moveTab(state.tabs, d.from, to, state.activeTab);
      state.tabs = res.tabs;
      state.activeTab = res.activeIndex;
      render();
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  }

  /** Update the maximize/restore glyph/state without rebuilding the whole app. */
  function updateCustomTopBarMaxButton() {
    const btn: any = document.querySelector(".custom-topbar-max-btn");
    if (!btn) return;
    const label = state.windowMaximized ? "Restore" : "Maximize";
    btn.title = label;
    btn.setAttribute("aria-label", label);
    const mi = btn.querySelector(".mi");
    if (mi) setTablerIcon(mi, state.windowMaximized ? "box-multiple" : "square");
  }

  /** Optional custom window top bar (replaces the OS title bar when enabled). */
  function renderCustomTopBar() {
    const isMac = platform === "darwin";
    const style = state.uiPrefs?.windowControlsStyle || "baseless";
    const drawsControls = state.uiPrefs?.drawsWindowControls !== false;
    const controlsLeft = drawsControls && state.uiPrefs?.windowControlsSide === "left";
    const brand = el("div", { class: `custom-topbar-brand${controlsLeft ? " brand-right" : ""}` },
      el("span", { class: "custom-topbar-mark", "aria-hidden": "true" }, brandSvg()),
      el("span", { class: "custom-topbar-title" }, "Baseless"),
    );
    const actions = el("div", { class: "custom-topbar-actions" },
      renderWorkspaceReloadButton(),
      renderSidebarSearchButton(),
    );
    const maxLabel = state.windowMaximized ? "Restore" : "Maximize";
    const minBtn = el("button", {
      class: "custom-topbar-btn custom-topbar-min-btn", type: "button", title: "Minimize", "aria-label": "Minimize",
      onclick: () => api.minimizeWindow?.(),
    }, el("span", { class: "mi", "aria-hidden": "true" }, "remove"));
    const maxBtn = el("button", {
      class: "custom-topbar-btn custom-topbar-max-btn", type: "button", title: maxLabel, "aria-label": maxLabel,
      onclick: async () => {
        const r = await api.toggleMaximizeWindow?.();
        if (r && typeof r.maximized === "boolean") state.windowMaximized = r.maximized;
        else state.windowMaximized = !state.windowMaximized;
        updateCustomTopBarMaxButton();
      },
    }, el("span", { class: "mi", "aria-hidden": "true" }, state.windowMaximized ? "box-multiple" : "square"));
    const closeBtn = el("button", {
      class: "custom-topbar-btn custom-topbar-close", type: "button", title: "Close", "aria-label": "Close",
      onclick: () => api.closeWindow?.(),
    }, el("span", { class: "mi", "aria-hidden": "true" }, "close"));
    const byId: any = { min: minBtn, max: maxBtn, close: closeBtn };
    const order = windowControlsOrder(style, controlsLeft ? "left" : "right");
    const controls = drawsControls ? el("div", { class: `custom-topbar-controls controls-style-${style}${controlsLeft ? " controls-left" : ""}` }, ...order.map((id: string) => byId[id])) : null;
    return el("header", {
      class: `custom-topbar controls-style-${style}${isMac ? " is-mac" : ""}${controlsLeft ? " controls-left" : ""}`,
      ondblclick: (e: any) => {
        if (isMac || e.target.closest?.("button")) return;
        api.toggleMaximizeWindow?.().then((r: any) => {
          if (r && typeof r.maximized === "boolean") state.windowMaximized = r.maximized;
          updateCustomTopBarMaxButton();
        }).catch(() => {});
      },
    }, renderStripNav(), actions, renderHistoryNav(), renderTabBar(), renderAiToggleButton(), brand, controls);
  }

  function renderStripNav() {
    const sidebarGlyph = ({ expanded: "◧", compact: "▥", hidden: "☰" } as Record<string, string>)[state.sidebarMode] || "◧";
    const sidebarShortcut = formatShortcut("Shift+B", platform);
    const sidebarTitle = ({
      expanded: `Sidebar: expanded — switch to compact (${sidebarShortcut})`,
      compact: `Sidebar: compact — hide (${sidebarShortcut})`,
      hidden: `Sidebar: hidden — expand (${sidebarShortcut})`,
    } as Record<string, string>)[state.sidebarMode] || `Toggle sidebar (${sidebarShortcut})`;
    return el("div", { class: "strip-nav" },
      el("button", {
        class: "nav-btn sidebar-toggle",
        title: sidebarTitle,
        "aria-label": sidebarTitle,
        onclick: toggleSidebar,
      }, sidebarGlyph),
    );
  }

  function renderHistoryNav() {
    const canBack = state.historyIndex > 0;
    const canForward = state.historyIndex < state.history.length - 1;
    return el("div", { class: "strip-nav strip-history-nav" },
      el("button", {
        class: "nav-btn nav-back",
        title: "Back",
        disabled: canBack ? null : "disabled",
        onclick: () => goHistory(-1),
      }, chevronIcon("left")),
      el("button", {
        class: "nav-btn nav-forward",
        title: "Forward",
        disabled: canForward ? null : "disabled",
        onclick: () => goHistory(1),
      }, chevronIcon("right")),
    );
  }

  function renderTabBar() {
    return el(
      "div",
      { class: "tabbar" },
      ...state.tabs.map((t: any, i: any) => {
        const elInfo = state.elements.find((e: any) => e.kind === t.kind && e.id === t.id);
        const fixedIcon = ({ library: "library_books", media: "image", settings: "settings", workspace: "workspaces" } as Record<string, string>)[t.kind];
        const iconEl = fixedIcon
          ? el("span", { class: "el-icon mi tab-icon sidebar-default-icon" }, fixedIcon)
          : elInfo ? renderIconEl(elInfo.icon, elInfo.icon_image, { className: "tab-icon", color: elInfo.icon_color }) : null;
        return el(
          "div",
          {
            class: `tab${i === state.activeTab ? " active" : ""}`, title: t.title || t.id, onclick: () => switchTab(i),
            onmouseenter: (e: any) => showTabTitlePop(e.currentTarget, t.title || t.id),
            onmouseleave: hideTabTitlePop,
            onmousedown: (e: any) => {
              if (e.button === 1) { e.preventDefault(); closeTab(i); return; }
              startTabDrag(e, i);
            },
          },
          iconEl || defaultTypeIcon(t.kind, "tab-icon-default"),
          el("span", { class: "tab-title" }, t.title || t.id),
          el("button", {
            class: "tab-close",
            title: "Close tab",
            onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); closeTab(i); },
          }, "×"),
        );
      }),
      el("button", {
        class: "tab-new-btn",
        title: "Open a page or database in a new tab",
        onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); openFuzzyFinder({ openInNewTab: true }); },
      }, "+"),
    );
  }

  function renderTopStrip() {
    if (state.uiPrefs.customTopBarActive === true) return null;
    return el(
      "div",
      { class: "topstrip" },
      renderStripNav(),
      renderHistoryNav(),
      renderTabBar(),
      renderAiToggleButton(),
    );
  }

  /** Refresh the tab strip where it lives (custom top bar or native topstrip). */
  function refreshTopChrome() {
    const strip = document.querySelector(".topstrip");
    if (strip) { strip.replaceWith(renderTopStrip()); return; }
    if (state.uiPrefs.customTopBarActive === true) {
      const bar = document.querySelector(".custom-topbar");
      if (bar) bar.replaceWith(renderCustomTopBar());
    }
  }

  function renderMain(opts: any = {}) {
    return renderMainContent(opts);
  }
  return {
    startTabDrag, updateCustomTopBarMaxButton, renderCustomTopBar, renderStripNav, renderHistoryNav,
    renderTabBar, renderTopStrip, refreshTopChrome, renderMain,
  };
}
