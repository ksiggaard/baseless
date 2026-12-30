// Welcome/onboarding view and database row card/panel modal.
import { formatShortcutSpaced } from "../workspace-ui.js";
import { resolveOpenMode } from "../row-open-mode.js";
import { pickWelcomeThemes } from "../themes.js";
import type { ElBuilder } from "./types.js";

export interface WelcomeCardModalContext {
  el: ElBuilder;
  state: any;
  api: any;
  platform: string;
  brandSvg: any;
  chooseWorkspaceFolder: any;
  clearBodySaveTimer: () => any;
  createElement: any;
  favoriteStarButton: any;
  getBodySaveTimer: () => any;
  openElement: any;
  openElementMenu: any;
  openKeyboardShortcuts: any;
  openSettings: any;
  openWorkspaceView: any;
  queueViewTabsResponsive: any;
  reload: any;
  reloadTable: any;
  rememberPageBase: any;
  render: any;
  renderMainContent: any;
  savePage: any;
  showToast: any;
  syncAudioUi: any;
  syncWindowPresence: any;
  updateTheme: any;
}

export function createWelcomeCardModalFeature(ctx: WelcomeCardModalContext) {
  const { el, state, api, platform, brandSvg, chooseWorkspaceFolder, clearBodySaveTimer, createElement, favoriteStarButton, getBodySaveTimer, openElement, openElementMenu, openKeyboardShortcuts, openSettings, openWorkspaceView, queueViewTabsResponsive, reload, reloadTable, rememberPageBase, render, renderMainContent, savePage, showToast, syncAudioUi, syncWindowPresence, updateTheme } = ctx;
  function renderWelcomeView() {
    if (!state.welcomeThemes) state.welcomeThemes = pickWelcomeThemes();
    const themeCard = (scheme: any) => {
      const active = state.theme.general === scheme.id;
      return el("button", {
        class: `welcome-theme-card${active ? " active" : ""}`,
        type: "button",
        title: `Use ${scheme.name} (${scheme.dark ? "dark" : "light"}) theme`,
        "aria-pressed": active ? "true" : "false",
        onclick: () => {
          updateTheme({ ...state.theme, general: scheme.id, generalRandom: "" });
          render();
          showToast(`Theme: ${scheme.name}`);
        },
      },
        el("div", { class: "welcome-theme-mock", style: `background:${scheme.bg};border-color:${scheme.line}` },
          el("div", { class: "welcome-theme-mock-bar", style: `background:${scheme.topbar};border-color:${scheme.line}` },
            el("span", { class: "welcome-theme-mock-dot", style: `background:${scheme.accent}` }),
            el("span", { class: "welcome-theme-mock-dot", style: `background:${scheme.muted}` }),
            el("span", { class: "welcome-theme-mock-dot", style: `background:${scheme.muted}` }),
          ),
          el("div", { class: "welcome-theme-mock-body" },
            el("div", { class: "welcome-theme-mock-side", style: `background:${scheme.panel};border-color:${scheme.line}` },
              el("span", { class: "welcome-theme-line", style: `background:${scheme.accent};width:72%` }),
              el("span", { class: "welcome-theme-line", style: `background:${scheme.muted};width:88%;opacity:.65` }),
              el("span", { class: "welcome-theme-line", style: `background:${scheme.muted};width:60%;opacity:.45` }),
            ),
            el("div", { class: "welcome-theme-mock-main", style: `background:${scheme.bg}` },
              el("span", { class: "welcome-theme-line", style: `background:${scheme.text};width:56%` }),
              el("span", { class: "welcome-theme-line", style: `background:${scheme.muted};width:82%` }),
              el("span", { class: "welcome-theme-line", style: `background:${scheme.muted};width:68%` }),
              el("span", { class: "welcome-theme-chip", style: `background:${scheme.accent}` }),
            ),
          ),
        ),
        el("div", { class: "welcome-theme-meta" },
          el("span", { class: "welcome-theme-name" }, scheme.name),
          el("span", { class: `welcome-theme-kind${scheme.dark ? "" : " light"}` }, scheme.dark ? "Dark" : "Light"),
        ),
      );
    };
    const shortcuts = [
      [formatShortcutSpaced("N", platform), "New page (or database)"],
      [formatShortcutSpaced("P", platform), "Search pages & databases"],
      [formatShortcutSpaced("W", platform), "Close tab"],
      [formatShortcutSpaced("Shift + B", platform), "Cycle sidebar: expanded → compact → hidden"],
      ["/", "Insert a block (text, heading, image, link…)"],
      [formatShortcutSpaced("B", platform), "Bold selected text"],
      [formatShortcutSpaced("Shift + P", platform), "Super tool menu (themes, AI, zoom, Git, workspace actions)"],
      [formatShortcutSpaced("Shift + U / L / S", platform), "Git push / pull / sync (Git workspaces)"],
      [formatShortcutSpaced(",", platform), "Open Settings"],
    ];
    if (state.ai.prefs.enabled) {
      shortcuts.push([formatShortcutSpaced("Shift + A", platform), "Open or close assistant"]);
      shortcuts.push([formatShortcutSpaced("Shift + N", platform), "New assistant chat"]);
    }
    const steps = [
      { n: 1, title: "Pick a workspace folder", text: "Choose where your pages and databases live on disk. You can change it later in Settings.", action: el("button", { class: "welcome-btn primary", onclick: chooseWorkspaceFolder }, "Choose folder…") },
      { n: 2, title: "Create a page", text: "Write notes with blocks, images, links and annotations.", action: el("button", { class: "welcome-btn", onclick: () => createElement("page") }, "+ New page") },
      { n: 3, title: "Create a database", text: "Databases are tables of pages you can edit inline and query with SQL.", action: el("button", { class: "welcome-btn", onclick: () => createElement("database") }, "+ New database") },
    ];
    return el("main", { class: "main" },
      el("div", { class: "page-container narrow" },
        el("div", { class: "welcome" },
          el("div", { class: "welcome-head" },
            el("div", { class: "welcome-logo" }, brandSvg()),
            el("div", {},
              el("h1", { class: "welcome-title" }, "Welcome to Baseless"),
              el("p", { class: "welcome-sub" }, "A calm, private home for your notes and databases — everything saved in a folder you choose, with no account or cloud required."),
            ),
          ),
          el("div", { class: "welcome-workspace" },
            el("div", { class: "welcome-workspace-label" }, "Workspace folder"),
            el("div", { class: "welcome-workspace-row" },
              el("span", { class: "welcome-path", title: state.root || "" }, state.root || "No workspace selected"),
              el("button", { class: "welcome-btn", onclick: chooseWorkspaceFolder }, "Change folder…"),
            ),
          ),
          el("section", { class: "welcome-themes-section" },
            el("div", { class: "welcome-section-head" },
              el("div", {},
                el("h2", { class: "welcome-h2" }, "Theme"),
                el("p", { class: "welcome-p" }, "Click a preview to switch instantly. Showing the default theme plus three random themes, always including at least one light theme."),
              ),
              el("button", {
                class: "welcome-btn welcome-theme-settings-btn", type: "button",
                onclick: () => openSettings({ tab: "themes" }),
              }, "Theme settings…"),
            ),
            el("div", { class: "welcome-theme-grid" }, ...state.welcomeThemes.map(themeCard)),
          ),
          el("section", {},
            el("h2", { class: "welcome-h2" }, "Getting started"),
            el("div", { class: "welcome-steps" },
              ...steps.map((st: any) =>
                el("div", { class: "welcome-step" },
                  el("div", { class: "welcome-step-n" }, String(st.n)),
                  el("div", { class: "welcome-step-body" },
                    el("div", { class: "welcome-step-title" }, st.title),
                    el("div", { class: "welcome-step-text" }, st.text),
                    el("div", { class: "welcome-step-action" }, st.action),
                  ),
                ),
              ),
            ),
          ),
          el("div", { class: "welcome-cols" },
            el("section", { class: "welcome-card" },
              el("div", { class: "welcome-section-head" },
                el("h2", { class: "welcome-h2" }, "Keyboard shortcuts"),
                el("button", { class: "welcome-btn", type: "button", onclick: openKeyboardShortcuts }, "View all…"),
              ),
              el("div", { class: "welcome-keys" },
                ...shortcuts.map(([k, v]: any) => el("div", { class: "welcome-key-row" },
                  el("kbd", { class: "welcome-kbd" }, k),
                  el("span", { class: "welcome-key-desc" }, v),
                )),
              ),
            ),
            el("section", { class: "welcome-card" },
              el("h2", { class: "welcome-h2" }, "More"),
              el("p", { class: "welcome-p" }, "Pick an item in the sidebar, or use ",
                el("kbd", { class: "welcome-kbd" }, formatShortcutSpaced("P", platform)), " to jump to any page or database."),
              el("div", { class: "welcome-actions" },
                el("button", { class: "welcome-btn", onclick: () => openWorkspaceView() }, "Workspace"),
                el("button", { class: "welcome-btn", onclick: () => openSettings() }, "Settings"),
              ),
            ),
          ),
        ),
      ),
    );
  }

  /** Open a database row/card page using the view's configured open mode:
   *  "page" navigates to the full page, "modal" opens the centered overlay and
   *  "panel" opens the right-side slide-in panel (same overlay chrome). */
  async function openDatabaseRow(pageId: any, data: any = null) {
    if (!pageId) return;
    const sel = state.selection;
    const tableData = data || (sel.kind === "database" ? sel.data : null);
    const mode = resolveOpenMode(tableData && tableData.open_mode, tableData && tableData.layout);
    if (mode === "page") { await openElement("page", pageId); return; }
    await openBoardCard(pageId, mode);
  }

  /** Open a row page in the modal or side-panel overlay. */
  async function openBoardCard(pageId: any, mode: any = "modal") {
    if (!pageId) return;
    const presentation = mode === "panel" ? "panel" : "modal";
    const prevSelection = state.cardModal ? state.cardModal.previous.selection : state.selection;
    const prevScroll = state.cardModal ? state.cardModal.previous.scroll : (document.querySelector("main.main")?.scrollTop || 0);
    let r = null;
    try { r = await api.request("page", { id: pageId }); } catch { r = null; }
    if (!r || !r.ok || !r.result) { showToast((r && r.error) || "Could not open card page"); return; }
    state.pageHashes.set(pageId, r.result.content_hash || "");
    rememberPageBase(pageId, r.result.title, r.result.blocks || []);
    state.cardModal = { pageId, mode: presentation, previous: { selection: prevSelection, scroll: prevScroll } };
    state.selection = { kind: "page", id: pageId, data: r.result, error: "" };
    state.revision = null;
    renderCardModal();
    syncWindowPresence();
  }

  async function closeCardModal(reload: any = true) {
    const modal = state.cardModal;
    if (!modal) return;
    if (getBodySaveTimer()) {
      clearBodySaveTimer();
      const sel = state.selection;
      if (sel.kind === "page" && sel.data) await savePage(sel.id, sel.data.title || "", sel.data.blocks || []);
    }
    document.querySelector(".card-modal-overlay")?.remove();
    const prev = modal.previous;
    state.cardModal = null;
    state.selection = prev.selection;
    render();
    requestAnimationFrame(() => {
      const m = document.querySelector("main.main");
      if (m) m.scrollTop = prev.scroll || 0;
    });
    if (reload && prev.selection && prev.selection.kind === "database") {
      const target = prev.selection.inlineKey || prev.selection.id;
      try { await reloadTable(target); } catch { /* keep previous board */ }
      if (state.selection.kind === "database") render();
    }
  }

  /** Leave the board modal and open the same page in the normal full page view. */
  async function openCardAsPage() {
    const modal = state.cardModal;
    if (!modal) return;
    if (getBodySaveTimer()) {
      clearBodySaveTimer();
      const sel = state.selection;
      if (sel.kind === "page" && sel.data) await savePage(sel.id, sel.data.title || "", sel.data.blocks || []);
    }
    document.querySelector(".card-modal-overlay")?.remove();
    state.cardModal = null;
    await openElement("page", modal.pageId);
  }

  function renderCardModalToolbar() {
    const sel = state.selection;
    const modal = state.cardModal;
    if (!modal) return el("div", { class: "card-modal-toolbar" });
    if (sel.kind !== "page" || !sel.data) {
      return el("div", { class: "card-modal-toolbar" },
        el("div", { class: "card-modal-db-title" }, sel.data?.name || sel.data?.title || ""),
        el("button", {
          class: "card-modal-btn card-modal-close mi", type: "button", title: "Close", "aria-label": "Close",
          onclick: () => closeCardModal(),
        }, "close"),
      );
    }
    const favorite = !!sel.data.properties?.favorite;
    const favBtn = favoriteStarButton("page", sel.id, favorite);
    const moreBtn = el("button", {
      class: "small-btn page-more-btn",
      title: "Page options",
      onmousedown: (e: any) => openElementMenu(e, "page", sel.id),
    }, "⋯");
    const openPageBtn = el("button", {
      class: "card-modal-btn card-modal-open-page mi", type: "button",
      title: "Open as full page",
      "aria-label": "Open as full page",
      onclick: () => { openCardAsPage(); },
    }, "open_in_full");
    const closeBtn = el("button", {
      class: "card-modal-btn card-modal-close mi", type: "button", title: "Close", "aria-label": "Close card",
      onclick: () => closeCardModal(),
    }, "close");
    return el("div", { class: "card-modal-toolbar" },
      favBtn,
      moreBtn,
      openPageBtn,
      closeBtn,
    );
  }

  function renderCardModal() {
    const modal = state.cardModal;
    if (!modal) return;
    let overlay: any = document.querySelector(".card-modal-overlay");
    const freshOverlay = !overlay;
    if (!overlay) {
      overlay = el("div", { class: "card-modal-overlay" });
      overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) closeCardModal(); });
      document.body.append(overlay);
    }
    overlay.classList.toggle("panel", modal.mode === "panel");
    overlay.classList.toggle("modal", modal.mode !== "panel");
    if (freshOverlay && modal.mode === "panel") {
      overlay.classList.add("entering");
      setTimeout(() => overlay.classList.remove("entering"), 260);
    }
    const toolbar = renderCardModalToolbar();
    const body = el("div", { class: "card-modal-body" }, renderMainContent());
    overlay.replaceChildren(el("div", { class: "card-modal-panel" }, toolbar, body));
    syncAudioUi();
    queueViewTabsResponsive();
  }
  return {
    renderWelcomeView, openDatabaseRow, openBoardCard, closeCardModal, openCardAsPage,
    renderCardModalToolbar, renderCardModal,
  };
}
