// Git workspace UI: setup dialog, branch/conflict dialogs, merge editor,
// progress dock/busy state, sync triggers, branch prompts and hosting card.
import { gitShortcutLabel } from "../workspace-ui.js";
import { threeWayMerge, resolveMergeChunks, conflictChunks, hasConflictMarkers, canUseMergeEditor } from "../merge-model.js";
import type { ElBuilder } from "./types.js";

const GIT_AUTO_SYNC_INTERVALS = [1, 2, 5, 10, 30, 60];

export interface GitViewContext {
  el: ElBuilder;
  state: any;
  api: Record<string, any>;
  platform: string;
  applyWorkspaceInfo: (info: any) => Promise<any>;
  confirmDialog: (opts: any) => Promise<boolean>;
  promptText: (title: string, label: string, initial?: string) => Promise<string | null>;
  refreshGitStatus: () => Promise<any>;
  reload: () => Promise<any>;
  render: () => void;
  showToast: (message: string) => void;
}

export function createGitViewFeature(ctx: GitViewContext) {
  const { el, state, api, platform, applyWorkspaceInfo, confirmDialog, promptText, refreshGitStatus, reload, render, showToast } = ctx;
  let gitProgressDockEl: any = null;
  async function gitOpError(r: any, fallback: any = "Git operation failed") {
    if (!r) { showToast(fallback); return false; }
    if (r.conflicted) {
      showToast(r.error || "Merge stopped with conflicts — resolve them to continue");
      await openGitConflictResolver();
      return false;
    }
    if (r.ok === false) { showToast(r.error || fallback); return false; }
    return true;
  }

  async function finishGitChange(r: any, { reloadWorkspace = true, fallback = "Git operation failed" } = {}) {
    if (!(await gitOpError(r, fallback))) return false;
    if (reloadWorkspace) await reload();
    else { await refreshGitStatus(); render(); }
    return true;
  }

  async function pickGitFolder() {
    const p = await api.gitPickFolder?.();
    return p || null;
  }

  /** Shared modal form for enabling Git hosting, cloning or editing remote/auth. */
  function openGitSetupDialog({ title = "Git hosting", mode = "enable", status = null }: any = {}) {
    const overlay = el("div", { class: "confirm-overlay" });
    const close = () => overlay.remove();
    let dest = status && status.repo && mode === "settings" ? "" : (mode === "clone" ? "" : state.root);
    const destInput = el("input", { class: "form-input", type: "text", value: dest, placeholder: "/path/to/workspace", readonly: "readonly" });
    const destRow = mode === "clone" ? el("label", { class: "form-label" }, "Destination folder",
      el("div", { class: "git-field-row" },
        destInput,
        el("button", { class: "small-btn", type: "button", onclick: async () => {
          const picked = await pickGitFolder();
          if (picked) destInput.value = picked;
        } }, "Choose…"),
      ),
    ) : null;
    const remoteInput = el("input", { class: "form-input", type: "text", value: status?.remoteUrl || "", placeholder: "https://… or git@host:user/repo.git" });
    const branchInput = el("input", { class: "form-input", type: "text", value: mode === "settings" ? (status?.branch || "main") : "main", placeholder: "main" });
    const authSel = el("select", { class: "form-input settings-select" },
      el("option", { value: "" }, "Auto-detect from URL"),
      el("option", { value: "https" }, "HTTPS (system Git credentials)"),
      el("option", { value: "ssh" }, "SSH (key file or ssh-agent)"),
    );
    authSel.value = status?.auth === "ssh" ? "ssh" : status?.auth === "https" ? "https" : "";
    const autoCheckManual = el("input", { type: "checkbox", checked: status?.autoCheckMinutes === 0 });
    const autoCheckInput = el("input", {
      class: "form-input", type: "number", min: "1", max: "60", step: "1",
      value: String(status && Number(status.autoCheckMinutes) > 0 ? status.autoCheckMinutes : 5),
      disabled: status?.autoCheckMinutes === 0 ? "disabled" : null,
    });
    const autoCheckRow = el("label", { class: "form-label" }, "Online check",
      el("div", { class: "git-field-row" },
        autoCheckInput,
        el("label", { class: "settings-check" }, autoCheckManual, el("span", {}, "Manual only")),
      ),
      el("span", { class: "form-hint" }, "Check the remote branch in the background every 1–60 minutes (default 5). Manual only disables the periodic check; Sync and Pull still check."),
    );
    autoCheckManual.addEventListener("change", () => {
      autoCheckInput.disabled = autoCheckManual.checked;
      if (!autoCheckManual.checked && !autoCheckInput.value) autoCheckInput.value = "5";
    });
    const curAutoSync = status && status.autoSyncMinutes !== undefined && Number(status.autoSyncMinutes) >= 0 ? Number(status.autoSyncMinutes) : 2;
    const autoSyncSel = el("select", { class: "form-input settings-select" },
      el("option", { value: "0", selected: curAutoSync === 0 }, "Off (manual sync)"),
      ...GIT_AUTO_SYNC_INTERVALS.map((n: any) => el("option", { value: String(n), selected: curAutoSync === n }, `Every ${n} minute${n === 1 ? "" : "s"}`)),
    );
    const autoSyncRow = el("label", { class: "form-label" }, "Auto-sync",
      autoSyncSel,
      el("span", { class: "form-hint" }, "Commits local changes, pulls remote changes and pushes in the background. For a local-only repository it commits local versions without syncing. Runs at this interval only when the workspace or remote branch changed; unchanged runs are skipped. Intervals: 1, 2, 5, 10, 30 or 60 minutes (default 2)."),
    );
    const syncOnChangeChk = el("input", { type: "checkbox", checked: status?.syncOnChange === true });
    const syncOnChangeRow = el("label", { class: "form-label" }, "Sync on local change",
      el("label", { class: "settings-check" }, syncOnChangeChk, el("span", {}, "Sync shortly after workspace files change")),
      el("span", { class: "form-hint" }, "Watches synced workspace files (ignoring .git, local cache and .baseless) and runs auto-sync after a short quiet period. Works even when the interval auto-sync is Off; unchanged runs are still skipped."),
    );
    const keyInput = el("input", { class: "form-input", type: "text", value: status?.sshKeyPath || "", placeholder: "~/.ssh/id_rsa (optional)" });
    const keyRow = el("label", { class: "form-label" }, "SSH private key (optional)",
      el("div", { class: "git-field-row" },
        keyInput,
        el("button", { class: "small-btn", type: "button", onclick: async () => {
          const picked = await api.gitPickSshKey?.();
          if (picked) keyInput.value = picked;
        } }, "Choose…"),
      ),
      el("span", { class: "form-hint" }, "References the key file path; RSA, ed25519 and ECDSA OpenSSH keys are supported. Passphrase-protected keys need ssh-agent."),
    );
    const error = el("div", { class: "form-warning", role: "alert" });
    const submitBtn = el("button", { class: "small-btn primary", type: "button", onclick: () => submit() }, mode === "clone" ? "Clone" : mode === "enable" ? "Enable Git hosting" : "Save");
    const submit = async () => {
      error.textContent = "";
      const opts = {
        remoteUrl: remoteInput.value.trim(),
        branch: branchInput.value.trim() || "main",
        auth: authSel.value || "",
        sshKeyPath: keyInput.value.trim(),
        autoCheckMinutes: autoCheckManual.checked ? 0 : (Number(autoCheckInput.value) || 5),
        autoSyncMinutes: Number(autoSyncSel.value) || 0,
        syncOnChange: syncOnChangeChk.checked,
      };
      if (mode === "clone" && !opts.remoteUrl) { error.textContent = "Remote URL is required."; remoteInput.focus(); return; }
      const kind = mode === "clone" ? "clone" : mode === "enable" ? "init" : "configure";
      const label = GIT_BUSY_LABELS[kind];
      const r = await withGitBusy(kind, label, async () => {
        showToast(`${label}…`);
        if (mode === "enable") return await api.gitInit?.(opts);
        if (mode === "clone") {
          if (!destInput.value.trim()) return { ok: false, error: "Choose a destination folder." };
          return await api.gitClone?.({ ...opts, dest: destInput.value.trim() });
        }
        return await api.gitConfigure?.(opts);
      });
      if (r === null) return;
      if (!r || !r.ok) {
        error.textContent = (r && r.error) || "Git operation failed";
        return;
      }
      close();
      if (mode === "clone") {
        showToast("Cloned Git workspace");
        if (r.info && r.info.root) await applyWorkspaceInfo(r.info);
        else render();
        return;
      }
      if (r.pushError) showToast(`Git hosting enabled; push failed: ${r.pushError}`);
      else showToast(mode === "enable" ? "Git hosting enabled" : "Git settings saved");
      await refreshGitStatus();
      render();
    };
    const dialog = el("div", { class: "confirm-dialog git-setup-dialog" },
      el("h3", {}, mode === "clone" ? "Clone from Git" : mode === "enable" ? "Enable Git hosting" : "Git remote & auth"),
      mode === "enable" ? el("p", { class: "form-hint" }, "Creates a Git repository in this workspace on branch main, adds .gitignore/.gitattributes and commits the current files. Add a remote URL to sync with Git hosting; leave it empty for local version history only.") : null,
      destRow,
      el("label", { class: "form-label" }, mode === "enable" ? "Remote URL (optional for local versions)" : "Remote URL", remoteInput),
      el("label", { class: "form-label" }, "Branch", branchInput),
      el("label", { class: "form-label" }, "Authentication", authSel),
      el("div", { class: "form-hint" }, "Private repositories need credentials: over HTTPS configure a Git credential helper (for GitHub CLI run `gh auth setup-git`); over SSH register your key with the hosting account or choose a key file below."),
      keyRow,
      mode === "clone" ? null : autoCheckRow,
      mode === "clone" ? null : autoSyncRow,
      syncOnChangeRow,
      error,
      el("div", { class: "form-actions" },
        el("button", { class: "small-btn", type: "button", onclick: close }, "Cancel"),
        submitBtn,
      ),
    );
    overlay.append(dialog);
    overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(); });
    document.body.append(overlay);
    remoteInput.focus();
  }

  function chooseGitBranchDialog({ title, branches, current = "", allowRemote = true }: any) {
    return new Promise((resolve: any) => {
      const overlay = el("div", { class: "confirm-overlay" });
      const close = (v: any) => { overlay.remove(); resolve(v); };
      const options = [];
      for (const b of branches.local || []) if (b !== current) options.push({ value: b, label: b });
      if (allowRemote) for (const b of branches.remote || []) if (b !== current) options.push({ value: b, label: `${b} (remote)` });
      const sel = el("select", { class: "form-input settings-select" },
        ...options.map((o: any) => el("option", { value: o.value }, o.label)));
      const dialog = el("div", { class: "confirm-dialog" },
        el("h3", {}, title),
        options.length ? el("label", { class: "form-label" }, "Branch", sel) : el("p", { class: "form-hint" }, "No other branches found."),
        el("div", { class: "form-actions" },
          el("button", { class: "small-btn", onclick: () => close(null) }, "Cancel"),
          options.length ? el("button", { class: "small-btn primary", onclick: () => close(sel.value) }, "Continue") : null,
        ),
      );
      overlay.append(dialog);
      overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(null); });
      document.body.append(overlay);
    });
  }

  function openGitManualConflictDialog(conflict: any, onResolved: any) {
    const overlay = el("div", { class: "confirm-overlay git-manual-overlay" });
    const close = () => overlay.remove();
    const area = el("textarea", { class: "form-input git-conflict-editor", rows: "16", spellcheck: "false" }, conflict.local ?? conflict.remote ?? "");
    const error = el("div", { class: "form-warning", role: "alert" });
    const save = async () => {
      error.textContent = "";
      let r = null;
      try { r = await api.gitResolveConflict?.({ path: conflict.path, resolution: "manual", content: area.value }); }
      catch (e: any) { r = { ok: false, error: String((e && e.message) || e) }; }
      if (!r || !r.ok) { error.textContent = (r && r.error) || "Could not save resolution"; return; }
      close();
      await onResolved(r);
    };
    overlay.append(el("div", { class: "confirm-dialog git-conflict-dialog wide" },
      el("h3", {}, `Edit ${conflict.path}`),
      el("p", { class: "form-hint" }, "Edit the resolved text below. Pages need their header section, and database change files must stay intact."),
      area,
      error,
      el("div", { class: "form-actions" },
        el("button", { class: "small-btn", onclick: close }, "Cancel"),
        el("button", { class: "small-btn primary", onclick: save }, "Save resolution"),
      ),
    ));
    document.body.append(overlay);
    area.focus();
  }

  /** Compact first-view preview: show only the overlapping sections that
   *  actually caused the conflict (Base / Local / Remote), never whole files. */
  function renderConflictSectionPreview(c: any) {
    if (c.binary) {
      return el("div", { class: "form-hint" }, "Binary file — choose local or remote, or keep both as a conflict copy.");
    }
    const sections = conflictChunks(threeWayMerge({ base: c.base ?? "", local: c.local ?? "", remote: c.remote ?? "" }));
    if (!sections.length) {
      return el("div", { class: "form-hint" }, "No overlapping line changes — the merge editor can auto-merge this file.");
    }
    const side = (name: any, text: any) => el("div", { class: `git-conflict-section-side ${name.toLowerCase()}` },
      el("div", { class: "git-conflict-side" }, name),
      el("pre", {}, text === "" ? "(empty)" : text),
    );
    return el("div", { class: "git-conflict-sections" },
      el("div", { class: "git-conflict-sections-title" }, `${sections.length} conflicting section${sections.length === 1 ? "" : "s"} — only the overlapping lines are shown`),
      ...sections.map((sec: any, idx: any) => el("div", { class: "git-conflict-section" },
        el("div", { class: "git-conflict-section-head" }, `Section ${idx + 1}`),
        el("div", { class: "git-conflict-section-sides" },
          side("Base", sec.base),
          side("Local", sec.local),
          side("Remote", sec.remote),
        ),
      )),
    );
  }

  /** Three-way merge editor for a conflicted text file: auto-merges
   *  non-conflicting lines and lets the user resolve each conflict section
   *  independently, with an editable result and no saved conflict markers. */
  function openGitMergeEditorDialog(conflict: any, onResolved: any) {
    const overlay = el("div", { class: "confirm-overlay git-manual-overlay" });
    const close = () => overlay.remove();
    const chunks = threeWayMerge({
      base: conflict.base ?? "",
      local: conflict.local ?? "",
      remote: conflict.remote ?? "",
    });
    const sections = conflictChunks(chunks);
    const choices = new Map();
    const hunkList = el("div", { class: "git-merge-hunks" });
    const statusEl = el("div", { class: "form-hint git-merge-status" });
    const error = el("div", { class: "form-warning", role: "alert" });
    const area = el("textarea", {
      class: "form-input git-conflict-editor git-merge-result", rows: "14", spellcheck: "false",
    });
    const renderResult = () => {
      area.value = resolveMergeChunks(chunks, Object.fromEntries(choices));
      updateSaveState();
    };
    const updateSaveState = () => {
      const markers = hasConflictMarkers(area.value);
      if (markers) {
        const unresolved = sections.filter((c: any) => !choices.has(c.id)).length;
        statusEl.textContent = unresolved
          ? `${unresolved} conflict section${unresolved === 1 ? "" : "s"} still need a choice — select a side below, or edit the markers out of the result.`
          : "The result still contains conflict markers — edit them before saving.";
      } else {
        statusEl.textContent = "Ready to save — choose another side below to rebuild the result, or edit it directly.";
      }
      saveBtn.disabled = markers;
    };
    const drawSections = () => {
      hunkList.replaceChildren(...sections.map((c: any, idx: any) => {
        const chosen = choices.get(c.id);
        const side = (name: any, text: any) => el("div", {},
          el("div", { class: "git-conflict-side" }, name),
          el("pre", {}, text === "" ? "(empty)" : text),
        );
        const btn = (choice: any, label: any) => el("button", {
          class: `small-btn${chosen === choice ? " active" : ""}`,
          type: "button",
          onclick: () => {
            choices.set(c.id, choice);
            renderResult();
            drawSections();
          },
        }, label);
        return el("div", { class: `git-merge-hunk${chosen ? " resolved" : ""}` },
          el("div", { class: "git-merge-hunk-head" },
            el("strong", {}, `Conflict section ${idx + 1} of ${sections.length}`),
            el("span", { class: "git-merge-hunk-status" }, chosen === "local" ? "Using local" : chosen === "remote" ? "Using remote" : chosen === "both" ? "Using both" : "Not resolved"),
          ),
          el("div", { class: "git-merge-sides" },
            side("Base", c.base),
            side("Local", c.local),
            side("Remote", c.remote),
          ),
          el("div", { class: "git-merge-hunk-actions" },
            btn("local", "Use local"),
            btn("remote", "Use remote"),
            btn("both", "Use both"),
          ),
        );
      }));
      if (!sections.length) {
        hunkList.append(el("div", { class: "form-hint" }, "No overlapping line changes needed a choice — the result was merged automatically. Review it below and save."));
      }
    };
    const saveBtn = el("button", { class: "small-btn primary", type: "button", onclick: () => save() }, "Save resolution");
    async function save() {
      error.textContent = "";
      if (hasConflictMarkers(area.value)) {
        error.textContent = "Resolve every conflict section before saving.";
        return;
      }
      let r = null;
      try { r = await api.gitResolveConflict?.({ path: conflict.path, resolution: "manual", content: area.value }); }
      catch (e: any) { r = { ok: false, error: String((e && e.message) || e) }; }
      if (!r || !r.ok) { error.textContent = (r && r.error) || "Could not save resolution"; return; }
      close();
      await onResolved(r);
    }
    area.addEventListener("input", updateSaveState);
    const hint = conflict.kind === "workspace"
      ? "Changes that do not conflict were merged automatically. Keep the workspace settings valid."
      : conflict.kind === "page"
        ? "Changes that do not conflict were merged automatically. Keep the page header valid with one id and no duplicate fields."
        : "Changes that do not conflict were merged automatically. Review the result and edit it directly if needed.";
    overlay.append(el("div", { class: "confirm-dialog git-conflict-dialog git-merge-dialog" },
      el("h3", {}, `Merge editor — ${conflict.path}`),
      el("p", { class: "form-hint" }, `${hint} Conflicts are never saved with markers; choose a side for each section or edit the result directly.`),
      hunkList,
      el("label", { class: "form-label git-merge-result-label" }, "Merged result", area),
      statusEl,
      error,
      el("div", { class: "form-actions" },
        el("button", { class: "small-btn", type: "button", onclick: close }, "Cancel"),
        saveBtn,
      ),
    ));
    overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(); });
    document.body.append(overlay);
    drawSections();
    renderResult();
    area.focus();
  }

  /** Conflict resolver modal for a paused Git merge (pull/sync/merge branch). */
  async function openGitConflictResolver() {
    let conflicts = [];
    try {
      const r = await api.gitConflicts?.();
      conflicts = r && r.ok && Array.isArray(r.conflicts) ? r.conflicts : [];
    } catch { conflicts = []; }
    if (!conflicts.length) {
      showToast("No conflicts to resolve");
      await reload();
      render();
      return;
    }
    const overlay = el("div", { class: "confirm-overlay git-conflict-overlay" });
    const closeAll = () => overlay.remove();
    const list = el("div", { class: "git-conflict-list" });
    const statusEl = el("div", { class: "form-hint" });
    const draw = (items: any) => {
      conflicts = items;
      const afterResolved = async (r: any) => {
        if (r.remaining === 0 && r.merged) {
          closeAll();
          showToast("Merge completed — workspace reloaded");
          await reload();
          render();
          return;
        }
        const next = r.conflicts || [];
        if (next.length) { draw(next); statusEl.textContent = `${next.length} conflict(s) remaining.`; }
        else { closeAll(); await reload(); render(); }
      };
      list.replaceChildren(...items.map((c: any) => {
        const preview = renderConflictSectionPreview(c);
        const resolve = async (resolution: any, content?: any) => {
          let r = null;
          try { r = await api.gitResolveConflict?.({ path: c.path, resolution, content }); }
          catch (e: any) { r = { ok: false, error: String((e && e.message) || e) }; }
          if (!r || !r.ok) { showToast((r && r.error) || "Could not resolve conflict"); return; }
          await afterResolved(r);
        };
        const mergeable = canUseMergeEditor(c);
        return el("div", { class: "git-conflict-row" },
          el("div", { class: "git-conflict-head" },
            el("strong", {}, c.path),
            el("span", { class: "git-conflict-kind" }, c.kind === "page" ? "Page" : c.kind === "log" ? "Database log" : c.kind === "workspace" ? "Workspace settings" : c.kind === "binary" ? "Binary file" : "File"),
          ),
          preview,
          c.kind === "log" ? el("div", { class: "form-hint" }, "Database changes are immutable log segments. Keep both applies both change sets; Use local or Use remote keeps only that segment version.") : null,
          el("div", { class: "git-conflict-actions" },
            el("button", { class: "small-btn", onclick: () => resolve("local") }, "Use local"),
            el("button", { class: "small-btn", onclick: () => resolve("remote") }, "Use remote"),
            c.kind !== "workspace" ? el("button", { class: "small-btn", onclick: () => resolve("both") }, "Keep both") : null,
            mergeable ? el("button", { class: "small-btn primary", onclick: () => openGitMergeEditorDialog(c, afterResolved) }, "Merge editor…") : null,
            !mergeable && !c.binary ? el("button", { class: "small-btn", onclick: () => openGitManualConflictDialog(c, afterResolved) }, "Edit manually…") : null,
          ),
        );
      }));
      statusEl.textContent = `${items.length} conflict(s) remaining. Resolve each file to finish the merge.`;
    };
    const abort = async () => {
      let r = null;
      try { r = await api.gitAbortMerge?.(); } catch (e: any) { r = { ok: false, error: String((e && e.message) || e) }; }
      if (!r || !r.ok) { showToast((r && r.error) || "Could not abort merge"); return; }
      closeAll();
      showToast("Merge aborted");
      await reload();
      render();
    };
    overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) closeAll(); });
    overlay.append(el("div", { class: "confirm-dialog git-conflict-dialog" },
      el("h3", {}, "Resolve merge conflicts"),
      el("p", { class: "form-hint" }, "The merge is paused. Choose a version for each conflicted file, or open the merge editor to combine changes section by section. The workspace will reload after the merge commit is created."),
      statusEl,
      list,
      el("div", { class: "form-actions" },
        el("button", { class: "small-btn confirm-danger", onclick: abort }, "Abort merge"),
        el("button", { class: "small-btn", onclick: closeAll }, "Close"),
      ),
    ));
    document.body.append(overlay);
    draw(conflicts);
  }

  const GIT_BUSY_LABELS: Record<string, string> = {
    sync: "Syncing with Git", pull: "Pulling from Git", push: "Pushing from Git",
    test: "Testing Git connection", merge: "Merging branch", checkout: "Switching branch",
    create: "Creating branch", abort: "Aborting merge", init: "Enabling Git hosting",
    clone: "Cloning repository", configure: "Saving Git settings", close: "Closing branch",
  };

  /** Keep the compact bottom progress bar's visibility and label in sync. */
  function syncGitProgressDock(dock: any) {
    if (!dock) return;
    const busy = !!state.gitBusy;
    dock.classList.toggle("visible", busy);
    dock.setAttribute("aria-hidden", busy ? "false" : "true");
    const label = dock.querySelector(".git-progress-label");
    if (label && busy) label.textContent = `${state.gitBusyLabel}…`;
  }

  /** Persistent Git progress dock, mounted inside .content (never over the sidebar). */
  function renderGitProgressDock() {
    if (!gitProgressDockEl) {
      gitProgressDockEl = el("div", {
        class: "git-progress-dock",
        role: "status",
        "aria-live": "polite",
        "aria-hidden": "true",
      },
        el("div", { class: "git-progress-head" },
          el("span", { class: "git-spinner", "aria-hidden": "true" }),
          el("span", { class: "git-progress-label" }),
        ),
        el("div", { class: "git-progress-track", role: "progressbar", "aria-label": "Git progress" },
          el("div", { class: "git-progress-fill" }),
        ),
      );
    }
    syncGitProgressDock(gitProgressDockEl);
    return gitProgressDockEl;
  }

  /** Reflect a slow Git operation in the sidebar button, Git card and progress dock. */
  function updateGitBusyDom() {
    const busy = !!state.gitBusy;
    document.body.classList.toggle("git-busy", busy);
    syncGitProgressDock(document.querySelector(".git-progress-dock"));
    const reloadBtn: any = document.querySelector(".workspace-reload-btn");
    if (reloadBtn) {
      reloadBtn.classList.toggle("is-busy", busy);
      reloadBtn.setAttribute("aria-busy", busy ? "true" : "false");
      const title = busy ? `${state.gitBusyLabel}…` : (reloadBtn.getAttribute("data-default-title") || "Reload workspace options");
      reloadBtn.title = title;
      reloadBtn.setAttribute("aria-label", title);
    }
    for (const act of document.querySelectorAll(".git-activity")) {
      act.classList.toggle("idle", !busy);
      const label = act.querySelector(".git-activity-label");
      if (label) label.textContent = busy ? `${state.gitBusyLabel}…` : "";
    }
    for (const btn of document.querySelectorAll(".git-action-btn")) (btn as HTMLButtonElement).disabled = busy;
  }

  function setGitBusy(kind: any, label: any = "") {
    state.gitBusy = kind || "";
    state.gitBusyLabel = kind ? (label || GIT_BUSY_LABELS[kind] || "Git operation") : "";
    updateGitBusyDom();
  }

  /** Run one slow Git operation at a time, keeping the spinner state until it settles. */
  async function withGitBusy(kind: any, label: any, fn: any) {
    if (state.gitBusy) {
      showToast(`${state.gitBusyLabel} is already running…`);
      return null;
    }
    setGitBusy(kind, label);
    try {
      return await fn();
    } catch (e: any) {
      return { ok: false, error: String((e && e.message) || e) };
    } finally {
      setGitBusy("");
    }
  }

  async function triggerGitSync(kind: any) {
    if (!state.gitStatus || !state.gitStatus.repo) {
      showToast("This workspace is not connected to Git");
      return;
    }
    const localOnly = !state.gitStatus.remoteUrl;
    if (localOnly && (kind === "pull" || kind === "push" || kind === "test")) {
      showToast("This workspace has no Git remote configured");
      return;
    }
    if (state.gitBusy) {
      showToast(`${state.gitBusyLabel} is already running…`);
      return;
    }
    const label = localOnly && kind === "sync" ? "Saving local version" : (GIT_BUSY_LABELS[kind] || "Git operation");
    const r = await withGitBusy(kind, label, async () => {
      showToast(`${label}…`);
      if (kind === "pull") return await api.gitPull?.();
      if (kind === "push") return await api.gitPush?.();
      if (kind === "sync") return await api.gitSync?.();
      if (kind === "test") return await api.gitTest?.();
      return null;
    });
    if (r === null) return;
    if (kind === "test") {
      if (r && r.ok) showToast("Git connection OK");
      else showToast(`Git connection failed: ${(r && r.error) || "unknown error"}`);
      return;
    }
    const ok = await finishGitChange(r, { reloadWorkspace: true, fallback: `Git ${kind} failed` });
    if (ok) showToast(localOnly && kind === "sync" ? "Saved local version" : kind === "pull" ? "Pulled from Git" : kind === "push" ? "Pushed to Git" : "Synced with Git");
  }

  async function gitSwitchBranchPrompt() {
    if (!state.gitStatus || !state.gitStatus.repo) { showToast("This workspace is not a Git repository"); return; }
    const br = await api.gitBranches?.();
    if (!br || !br.ok) { showToast((br && br.error) || "Could not list branches"); return; }
    const picked = await chooseGitBranchDialog({ title: "Switch branch", branches: br.branches, current: br.branches.current });
    if (!picked) return;
    const r = await withGitBusy("checkout", `${GIT_BUSY_LABELS.checkout} to ${picked}`, () => api.gitCheckoutBranch?.(picked));
    if (r && await finishGitChange(r, { reloadWorkspace: true, fallback: "Switch branch failed" })) showToast(`Switched to ${picked}`);
  }

  async function gitNewBranchPrompt() {
    if (!state.gitStatus || !state.gitStatus.repo) { showToast("This workspace is not a Git repository"); return; }
    const name = await promptText("New branch", "Branch name (from current branch)", "");
    if (name === null || !name.trim()) return;
    const r = await withGitBusy("create", `${GIT_BUSY_LABELS.create} ${name.trim()}`, () => api.gitCreateBranch?.(name.trim()));
    if (r && await finishGitChange(r, { reloadWorkspace: false, fallback: "Create branch failed" })) showToast(`On branch ${name.trim()}`);
  }

  async function gitMergeBranchPrompt() {
    if (!state.gitStatus || !state.gitStatus.repo) { showToast("This workspace is not a Git repository"); return; }
    const br = await api.gitBranches?.();
    if (!br || !br.ok) { showToast((br && br.error) || "Could not list branches"); return; }
    const picked = await chooseGitBranchDialog({ title: "Merge branch into current", branches: br.branches, current: br.branches.current });
    if (!picked) return;
    const r = await withGitBusy("merge", `${GIT_BUSY_LABELS.merge} ${picked}`, () => api.gitMergeBranch?.(picked));
    if (r && await finishGitChange(r, { reloadWorkspace: true, fallback: "Merge failed" })) showToast(`Merged ${picked}`);
  }

  async function gitCloseBranchPrompt() {
    if (!state.gitStatus || !state.gitStatus.repo) { showToast("This workspace is not a Git repository"); return; }
    const branch = state.gitStatus.branch || "";
    if (!branch) { showToast("No active branch to close"); return; }
    if (branch === "main") { showToast("You are on main — switch to a branch to close it"); return; }
    const ok = await confirmDialog({
      title: `Close branch “${branch}”?`,
      message: `This merges “${branch}” into main and deletes the branch. This can't be undone.`,
      confirmLabel: "Close branch",
    });
    if (!ok) return;
    const r = await withGitBusy("close", `Closing ${branch}`, () => api.gitCloseBranch?.(branch));
    if (r && await finishGitChange(r, { reloadWorkspace: true, fallback: "Close branch failed" })) showToast(`Closed ${branch} into main`);
  }

  /** Render the Git hosting card in the Workspace view, refreshing from disk. */
  async function drawGitHostingCard(host: any) {
    if (!api.gitStatus) { host.replaceChildren(); return; }
    let res = null;
    try { res = await api.gitStatus(); } catch { res = null; }
    if (!res || !res.ok) {
      host.replaceChildren(el("section", { class: "welcome-card git-hosting-card" },
        el("h2", { class: "welcome-h2" }, "Git hosting"),
        el("p", { class: "welcome-p" }, `Git status unavailable${res && res.error ? `: ${res.error}` : ""}.`),
      ));
      return;
    }
    const st = res.status;
    state.gitStatus = st;
    const card = el("section", { class: "welcome-card git-hosting-card" });
    if (!st.repo) {
      card.append(
        el("h2", { class: "welcome-h2" }, "Git hosting"),
        el("p", { class: "welcome-p" }, "This workspace is stored only in this folder. Enable Git hosting to sync it with a remote repository over HTTPS or SSH, or leave the remote empty to use local Git version history."),
        el("div", { class: "welcome-actions" },
          el("button", { class: "welcome-btn primary", type: "button", onclick: () => openGitSetupDialog({ mode: "enable" }) }, "Enable Git hosting…"),
          el("button", { class: "welcome-btn", type: "button", onclick: () => openGitSetupDialog({ mode: "clone" }) }, "Clone from Git…"),
        ),
        el("div", { class: "form-hint git-privacy-hint" }, "A Git repository is not necessarily private — check who can access it before syncing. Large images and attachments are a poor fit for Git because history grows quickly."),
      );
      host.replaceChildren(card);
      return;
    }
    const conflictCount = (st.conflicts || []).length;
    const hasRemote = !!st.remoteUrl;
    const syncBits = [
      st.dirty ? `${st.changedCount || 0} uncommitted change${(st.changedCount || 0) === 1 ? "" : "s"}` : "Clean working tree",
      st.ahead ? `${st.ahead} ahead` : null,
      st.behind ? `${st.behind} behind` : null,
      conflictCount ? `${conflictCount} conflict${conflictCount === 1 ? "" : "s"}` : null,
    ].filter(Boolean);
    const run = async (fn: any) => { try { await fn(); } catch (e: any) { showToast(String((e && e.message) || e)); } };
    card.append(...[
      el("h2", { class: "welcome-h2" }, "Git hosting"),
      el("div", { class: `git-activity${state.gitBusy ? "" : " idle"}`, role: "status", "aria-live": "polite" },
        el("span", { class: "git-spinner", "aria-hidden": "true" }),
        el("span", { class: "git-activity-label" }, state.gitBusy ? `${state.gitBusyLabel}…` : ""),
      ),
      el("div", { class: "git-status-grid" },
        el("div", {}, el("span", { class: "git-status-label" }, "Repository"), el("span", { class: "git-status-value" }, st.remoteUrl || "Local only — no remote configured")),
        el("div", {}, el("span", { class: "git-status-label" }, "Branch"), el("span", { class: "git-status-value" }, st.branch || "—")),
        el("div", {}, el("span", { class: "git-status-label" }, "Auth"), el("span", { class: "git-status-value" }, !hasRemote ? "Not used (local only)" : st.auth === "ssh" ? `SSH${st.sshKeyPath ? ` · ${st.sshKeyPath}` : ""}` : st.auth === "https" ? "HTTPS (system Git credentials)" : "Auto")),
        el("div", {}, el("span", { class: "git-status-label" }, "Sync"), el("span", { class: `git-status-value${conflictCount ? " danger" : ""}` }, syncBits.join(" · "))),
        el("div", {}, el("span", { class: "git-status-label" }, "Online check"), el("span", { class: "git-status-value" }, !hasRemote ? "Not needed (local only)" : st.autoCheckMinutes === 0 ? "Manual only" : `Every ${st.autoCheckMinutes || 5} min`)),
        el("div", {}, el("span", { class: "git-status-label" }, "Auto-sync"), el("span", { class: "git-status-value" }, st.autoSyncMinutes > 0 ? `${hasRemote ? `Every ${st.autoSyncMinutes} min (only when changed)` : `Every ${st.autoSyncMinutes} min (local versions)`}` : "Off")),
        el("div", {}, el("span", { class: "git-status-label" }, "On local change"), el("span", { class: "git-status-value" }, st.syncOnChange ? (hasRemote ? "Sync after changes" : "Save version after changes") : "Off")),
      ),
      conflictCount ? el("div", { class: "git-conflict-banner" },
        `Merge paused with ${conflictCount} conflicted file${conflictCount === 1 ? "" : "s"}. Resolve them to finish merging.`,
        el("div", { class: "welcome-actions" },
          el("button", { class: "welcome-btn primary git-action-btn", type: "button", onclick: () => run(openGitConflictResolver) }, "Resolve conflicts…"),
          el("button", { class: "welcome-btn git-action-btn", type: "button", disabled: state.gitBusy ? "" : null, onclick: async () => {
            const r = await withGitBusy("abort", GIT_BUSY_LABELS.abort, () => api.gitAbortMerge?.());
            if (r && r.ok) { showToast("Merge aborted"); await reload(); render(); }
            else if (r) showToast((r && r.error) || "Could not abort merge");
          } }, "Abort merge"),
        ),
      ) : null,
      el("div", { class: "welcome-actions" },
        ...(hasRemote ? [
          el("button", { class: "welcome-btn primary git-action-btn", type: "button", disabled: state.gitBusy ? "" : null, title: `Sync with Git (${gitShortcutLabel("sync", platform)})`, onclick: () => run(() => triggerGitSync("sync")) }, "Sync"),
          el("button", { class: "welcome-btn git-action-btn", type: "button", disabled: state.gitBusy ? "" : null, title: `Pull from Git (${gitShortcutLabel("pull", platform)})`, onclick: () => run(() => triggerGitSync("pull")) }, "Pull"),
          el("button", { class: "welcome-btn git-action-btn", type: "button", disabled: state.gitBusy ? "" : null, title: `Push to Git (${gitShortcutLabel("push", platform)})`, onclick: () => run(() => triggerGitSync("push")) }, "Push"),
          el("button", { class: "welcome-btn git-action-btn", type: "button", disabled: state.gitBusy ? "" : null, onclick: () => run(() => triggerGitSync("test")) }, "Test connection"),
        ] : [
          el("button", { class: "welcome-btn primary git-action-btn", type: "button", disabled: state.gitBusy ? "" : null, title: "Commit the current workspace as a local version", onclick: () => run(() => triggerGitSync("sync")) }, "Save version"),
        ]),
      ),
      el("div", { class: "form-hint git-shortcuts-hint" },
        hasRemote
          ? `Shortcuts: Sync ${gitShortcutLabel("sync", platform)} · Pull ${gitShortcutLabel("pull", platform)} · Push ${gitShortcutLabel("push", platform)}`
          : "Local Git repository — commits are saved locally for revision history; no remote sync is configured."),
      el("div", { class: "welcome-actions" },
        el("button", { class: "welcome-btn git-action-btn", type: "button", disabled: state.gitBusy ? "" : null, onclick: () => run(gitSwitchBranchPrompt) }, "Switch branch…"),
        el("button", { class: "welcome-btn git-action-btn", type: "button", disabled: state.gitBusy ? "" : null, onclick: () => run(gitNewBranchPrompt) }, "New branch…"),
        el("button", { class: "welcome-btn git-action-btn", type: "button", disabled: state.gitBusy ? "" : null, onclick: () => run(gitMergeBranchPrompt) }, "Merge branch…"),
        el("button", { class: "welcome-btn git-action-btn", type: "button", disabled: state.gitBusy || (st.branch || "") === "main" ? "" : null, title: "Merge the current branch into main and delete it", onclick: () => run(gitCloseBranchPrompt) }, "Close branch…"),
        el("button", { class: "welcome-btn git-action-btn", type: "button", disabled: state.gitBusy ? "" : null, onclick: () => openGitSetupDialog({ mode: "settings", status: st }) }, hasRemote ? "Remote & auth…" : "Add remote…"),
      ),
      el("div", { class: "form-hint git-privacy-hint" }, "Reminder: this Git repository might not be private and large files bloat history. Check repository visibility and avoid syncing large binaries."),
    ].filter(Boolean));
    host.replaceChildren(card);
  }

  /** S3-compatible workspace file storage card (ADR-0083). */
  return {
    openGitSetupDialog, openGitConflictResolver, renderGitProgressDock, updateGitBusyDom,
    setGitBusy, withGitBusy, triggerGitSync, gitSwitchBranchPrompt, gitNewBranchPrompt,
    gitMergeBranchPrompt, gitCloseBranchPrompt, drawGitHostingCard, gitOpError, finishGitChange,
    pickGitFolder, chooseGitBranchDialog, openGitManualConflictDialog, renderConflictSectionPreview,
    openGitMergeEditorDialog,
  };
}
