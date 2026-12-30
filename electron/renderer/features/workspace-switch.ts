// Workspace switching and cache/migration lifecycle: applyWorkspaceInfo,
// workspace switch dialog, prompt helper and cache reset.
import { displayWorkspaceName, migrationWarning } from "../workspace-ui.js";
import { firstWorkspaceElement } from "../sidebar-model.js";
import { normalizeMediaViewMode } from "../media-model.js";
import type { ElBuilder, IconRenderer } from "./types.js";

export interface WorkspaceSwitchContext {
  el: ElBuilder;
  state: any;
  api: Record<string, any>;
  render: () => void;
  renderIconEl: IconRenderer;
  showToast: (message: string) => void;
  workspaceReadonly: () => boolean;
  adoptMeta: (info: any) => void;
  closePageConflictDialogs: (id?: any) => void;
  closePageMergeDialogs: () => void;
  homeConfig: () => any;
  loadElement: (kind: string, id: string) => Promise<any>;
  loadHome: (opts?: any) => Promise<any>;
  pushHistory: (kind: string, id: string, extra?: any) => void;
  refresh: () => Promise<any>;
  refreshAiChats: () => Promise<any>;
  refreshAiPrefs: () => Promise<any>;
  refreshAiWorkspace: () => Promise<any>;
  refreshGitStatus: () => Promise<any>;
  clearChartTableCache: () => void;
  clearButtonColumnDefsCache: () => void;
}

export function createWorkspaceSwitchFeature(ctx: WorkspaceSwitchContext) {
  const {
    el, state, api, render, renderIconEl, showToast, workspaceReadonly, adoptMeta,
    closePageConflictDialogs, closePageMergeDialogs, homeConfig, loadElement, loadHome, pushHistory,
    refresh, refreshAiChats, refreshAiPrefs, refreshAiWorkspace, refreshGitStatus,
    clearChartTableCache, clearButtonColumnDefsCache,
  } = ctx;
  function ensureWorkspaceMigrations(info: any) {
    const warning = migrationWarning(info && info.migrations);
    if (!warning) return Promise.resolve(true);
    return new Promise((resolve: any) => {
      const overlay = el("div", { class: "confirm-overlay migration-overlay" });
      const dialog = el("div", { class: "confirm-dialog migration-dialog", role: "dialog", "aria-modal": "true" });
      const wsName = displayWorkspaceName(state.meta, state.root);
      const count = warning.pending.length;
      const readonlyBlocked = !warning.newer && workspaceReadonly();
      const lastClient = state.meta.lastClient;
      const title = warning.newer ? "Workspace needs a newer version of Baseless" : "Upgrade workspace database?";
      const intro = warning.newer
        ? `“${wsName}” uses database format ${warning.schemaVersion}, but this build only supports up to ${warning.latest}. Open it with a newer version of Baseless.`
        : `“${wsName}” is stale — it was last used by ${lastClient ? `Baseless ${lastClient}` : "an older version of Baseless"}${state.meta.appVersion ? ` (this app is ${state.meta.appVersion})` : ""}. ${count === 1 ? "1 database migration" : `${count} database migrations`} must be applied to upgrade the workspace database. Do you want to upgrade this workspace?${readonlyBlocked ? " This workspace is marked read-only, so it cannot be upgraded here." : ""}`;
      const warningBox = warning.newer ? null : el("div", { class: "migration-warning" },
        el("strong", {}, "Possible data loss. "),
        "Migrations modify workspace database files and could change or remove data. We strongly recommend backing up the workspace folder before upgrading.",
        el("div", { class: "migration-path" }, state.root || "—"),
      );
      const list = count
        ? el("div", { class: "migration-list" }, ...warning.pending.map((m: any) =>
            el("div", { class: "migration-item" },
              el("div", { class: "migration-item-title" }, m.title),
              el("div", { class: "migration-item-meta" },
                `Database version ${m.version}${m.appVersion ? ` · introduced in ${m.appVersion}` : ""}${m.dataLossRisk ? " · may affect data" : ""}`),
              m.description ? el("div", { class: "migration-item-desc" }, m.description) : null,
            )))
        : null;
      const messageEl = el("div", { class: "migration-error" });
      const setMessage = (kind: any, text: any) => {
        messageEl.className = kind === "error" ? "migration-error" : kind === "success" ? "migration-success" : "migration-error";
        messageEl.textContent = text;
      };
      const quitBtn = el("button", { class: "small-btn", onclick: () => { api.quitApp?.(); } }, "Quit Baseless");
      const actions = el("div", { class: "confirm-actions migration-actions" }, quitBtn);
      let backupPath: any = null;
      let backupBtn: any = null, dryBtn: any = null, migrateBtn: any = null;
      const syncBusy = (busy: any) => {
        quitBtn.disabled = busy;
        if (backupBtn) backupBtn.disabled = busy || !!backupPath;
        if (dryBtn) dryBtn.disabled = busy;
        if (migrateBtn) migrateBtn.disabled = busy;
      };
      if (!warning.newer) {
        backupBtn = el("button", { class: "small-btn", onclick: async () => {
          if (backupPath) return;
          setMessage("", "");
          syncBusy(true);
          let r = null;
          try { r = await api.backupWorkspace?.(); } catch (e: any) { r = { ok: false, error: String((e && e.message) || e) }; }
          if (!r || !r.ok) {
            setMessage("error", `Backup failed: ${(r && r.error) || "unknown error"}`);
            syncBusy(false);
            return;
          }
          backupPath = r.path;
          backupBtn.textContent = "Backed up";
          setMessage("success", `Backup saved to ${r.path}`);
          showToast("Workspace backed up");
          syncBusy(false);
        } }, "Back up workspace");
        dryBtn = el("button", { class: "small-btn", onclick: async () => {
          setMessage("", "");
          syncBusy(true);
          dryBtn.textContent = "Running dry run…";
          let r = null;
          try { r = await api.dryRunMigrations?.(); } catch (e: any) { r = { ok: false, error: String((e && e.message) || e) }; }
          dryBtn.textContent = "Dry run";
          if (!r || !r.ok) {
            setMessage("error", `Dry run failed: ${(r && r.error) || "unknown error"}. Your workspace was not changed.`);
            syncBusy(false);
            return;
          }
          const res = (r && r.result) || {};
          const would = Array.isArray(res.wouldApply) ? res.wouldApply : (Array.isArray(res.applied) ? res.applied : []);
          setMessage("success", `Dry run passed: ${would.length ? `migration${would.length === 1 ? "" : "s"} ${would.join(", ")} would apply cleanly.` : "no migrations would run."} Your workspace was not changed.`);
          syncBusy(false);
        } }, "Dry run");
        actions.append(backupBtn, dryBtn);
        if (!readonlyBlocked) {
          migrateBtn = el("button", { class: "small-btn primary migration-confirm", onclick: async () => {
            setMessage("", "");
            syncBusy(true);
            migrateBtn.textContent = "Upgrading…";
            let r = null;
            try { r = await api.migrateWorkspace?.(); } catch (e: any) { r = { ok: false, error: String((e && e.message) || e) }; }
            if (!r || !r.ok) {
              setMessage("error", `Upgrade failed: ${(r && r.error) || "unknown error"}. Your workspace stays at the last successful version — restore your backup before retrying if needed.`);
              migrateBtn.textContent = "Upgrade workspace";
              syncBusy(false);
              return;
            }
            overlay.remove();
            state.meta.migrations = r.migrations || { schema_version: warning.latest, latest: warning.latest, newer: false, pending: [] };
            showToast(backupPath ? "Workspace upgraded — backup kept" : "Workspace upgraded");
            resolve(true);
          } }, "Upgrade workspace");
          actions.append(migrateBtn);
        }
      }
      dialog.append(
        el("div", { class: "confirm-title" }, title),
        el("div", { class: "confirm-msg" }, intro),
        warningBox,
        list,
        messageEl,
        actions,
      );
      overlay.append(dialog);
      document.body.append(overlay);
    });
  }

  /** Release workspace-scoped caches before switching to another workspace. */
  let windowPresenceKey = "";

  function resetWorkspaceCaches() {
    state.drawingFocus = null;
    state.pageHashes.clear();
    state.pageBases.clear();
    state.pageConflicts.clear();
    state.otherWindowPages = new Set();
    windowPresenceKey = "";
    closePageConflictDialogs();
    closePageMergeDialogs();
    state.drawingRefs = {};
    state.drawingLinks = {};
    state.inlineTables = {};
    state.tableSort = {};
    state.tablePage = {};
    state.tableView = {};
    state.calendarMonth = {};
    state.dashboardEdit = {};
    state.timelineZoom = {};
    state.rowSelection = {};
    state.pageLayoutTab = {};
    state.pageSectionCollapsed = {};
    state.overallCalendar = { loading: false, error: "", sources: [], fieldHidden: new Map(), sourcesOpen: false };
    state.library.elements = [];
    state.home = { loading: false, error: "", library: [], tables: [], stats: null, subtypes: {}, loadedAt: 0 };
    const mediaView = normalizeMediaViewMode(state.media?.view);
    state.media = { items: [], summary: null, query: "", kind: "all", filter: "all", loading: false, error: "", gitIgnored: false, selectedPath: "", view: mediaView };
    state.selectedBlocks = new Set();
    state.revealedSpoilers = new Set();
    clearChartTableCache();
    clearButtonColumnDefsCache();
  }

  /** Adopt a workspace switch: refresh meta, gate migrations, re-ingest, reset tabs/selection. */
  async function applyWorkspaceInfo(info: any) {
    resetWorkspaceCaches();
    adoptMeta(info);
    if (!(await ensureWorkspaceMigrations(info))) return;
    await api.request("ingest");
    await refresh();
    await refreshGitStatus();
    await Promise.all([refreshAiPrefs(), refreshAiWorkspace(), refreshAiChats()]);
    state.ai.open = false;
    state.ai.busy = false;
    state.ai.error = "";
    state.ai.pendingConfirm = null;
    state.tabs = [];
    state.activeTab = -1;
    state.selection = { kind: "welcome" };
    state.history = [];
    state.historyIndex = -1;
    // Entering a non-empty workspace opens its first sidebar page/database;
    // only an empty workspace shows the welcome screen.
    if (homeConfig().enabled) {
      state.tabs.push({ kind: "home", id: "home", title: "Home" });
      state.activeTab = 0;
      pushHistory("home", "home");
      await loadHome();
    } else {
      const first = firstWorkspaceElement(state.elements, state.meta.sections);
      if (first) {
        state.tabs.push({ kind: first.kind, id: first.id, title: "" });
        state.activeTab = 0;
        pushHistory(first.kind, first.id);
        await loadElement(first.kind, first.id);
      }
    }
    showToast(`Workspace: ${displayWorkspaceName(state.meta, state.root)}`);
    render();
  }

  /** Switch workspace dialog: recent workspaces (missing hidden, broken flagged)
   *  plus "Choose folder…". Clicking an entry opens it. */
  let switchDialogEl: any = null;
  function closeSwitchDialog() {
    switchDialogEl?.remove();
    switchDialogEl = null;
  }

  async function openSwitchWorkspaceDialog() {
    closeSwitchDialog();
    const overlay = el("div", { class: "confirm-overlay switch-overlay" });
    switchDialogEl = overlay;
    overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) closeSwitchDialog(); });
    const dialog = el("div", { class: "confirm-dialog switch-dialog" },
      el("h3", {}, "Switch workspace"),
      el("div", { class: "switch-list" }, el("div", { class: "switch-empty" }, "Loading…")),
      el("div", { class: "form-actions" },
        el("button", { class: "small-btn", onclick: closeSwitchDialog }, "Cancel"),
        el("button", { class: "small-btn primary", onclick: async () => {
          closeSwitchDialog();
          const info = await api.chooseWorkspace?.();
          if (info && info.root) await applyWorkspaceInfo(info);
        } }, "Choose folder…"),
      ),
    );
    overlay.append(dialog);
    document.body.append(overlay);
    requestAnimationFrame(() => {
      const r = dialog.getBoundingClientRect();
      if (r.top < 8) dialog.style.marginTop = `${8 - r.top}px`;
    });

    const draw = async () => {
      const recents = (await api.recentWorkspaces?.()) || [];
      const list = dialog.querySelector(".switch-list");
      if (!list) return;
      list.replaceChildren();
      if (recents.length === 0) {
        list.append(el("div", { class: "switch-empty" }, "No recent workspaces yet."));
        return;
      }
      for (const r of recents) {
        const row = el("div", { class: `switch-row${r.root === state.root ? " current" : ""}${r.broken ? " broken" : ""}` },
          el("button", {
            class: "switch-open",
            disabled: r.broken,
            title: r.broken ? (r.reason || "Broken workspace") : r.root,
            onclick: async () => {
              if (r.broken) return;
              closeSwitchDialog();
              const info = await api.openWorkspace?.(r.root);
              if (info && info.root) await applyWorkspaceInfo(info);
            },
          },
            el("span", { class: "switch-name" }, renderIconEl(r.icon, r.iconImage, { className: "switch-icon", color: r.iconColor }), " ", r.name, r.root === state.root ? el("span", { class: "switch-current" }, " (current)") : null),
            el("span", { class: "switch-path" }, r.root),
            r.broken ? el("span", { class: "switch-broken" }, `broken — ${r.reason || "unavailable"}`) : null,
          ),
          el("button", { class: "switch-remove", title: "Remove from recents", onclick: async (e: any) => {
            e.stopPropagation();
            await api.removeRecentWorkspace?.(r.root);
            draw();
          } }, "×"),
        );
        list.append(row);
      }
    };
    draw();
  }

  /** Small text prompt dialog (Promise resolves to the string, or null on cancel). */
  function promptText(title: any, label: any, initial: any = "") {
    return new Promise((resolve: any) => {
      const overlay = el("div", { class: "confirm-overlay" });
      const input = el("input", { class: "form-input", type: "text", value: initial });
      let done = false;
      const close = (v: any) => { if (done) return; done = true; overlay.remove(); resolve(v); };
      const dialog = el("div", { class: "confirm-dialog" },
        el("h3", {}, title),
        label ? el("label", { class: "form-label" }, label) : null,
        input,
        el("div", { class: "form-actions" },
          el("button", { class: "small-btn", onclick: () => close(null) }, "Cancel"),
          el("button", { class: "small-btn primary", onclick: () => close(input.value) }, "OK"),
        ),
      );
      input.addEventListener("keydown", (e: any) => {
        if (e.key === "Enter") { e.preventDefault(); close(input.value); }
        if (e.key === "Escape") close(null);
      });
      overlay.append(dialog);
      overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(null); });
      document.body.append(overlay);
      input.focus(); input.select();
    });
  }

  // Built-in ("locked") page properties: always present, read-only from the
  // editor; viewable in the hidden right-side properties panel.
  return {
    ensureWorkspaceMigrations, resetWorkspaceCaches, applyWorkspaceInfo, closeSwitchDialog,
    openSwitchWorkspaceDialog, promptText,
    getWindowPresenceKey: () => windowPresenceKey,
    setWindowPresenceKey: (key: string) => { windowPresenceKey = key; },
  };
}
