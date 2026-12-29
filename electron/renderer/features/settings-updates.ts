// Settings update-check state, progress helpers, banner and About update block.
import { formatUpdateProgress, shortChecksum } from "../../update-check.js";
import { updateIndicator } from "../workspace-ui.js";
import type { SettingsContext } from "./settings-types.js";

export function createSettingsUpdates(ctx: SettingsContext) {
  const { el, state, api, showToast, render } = ctx;
  function updateProgressBar(progress: any): any {
  const raw = progress && progress.percent != null ? Number(progress.percent) : null;
  const pct = raw != null && Number.isFinite(raw) ? Math.max(0, Math.min(100, Math.round(raw))) : null;
  return el("div", {
    class: "update-progress", role: "progressbar", "aria-label": "Update download progress",
    "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": pct == null ? null : String(pct),
  }, el("div", { class: `update-progress-fill${pct == null ? " indeterminate" : ""}`, style: pct == null ? "" : `width:${pct}%` }));
}

/** Live IPC progress updates: keep state fresh and update visible DOM
 *  without re-rendering the whole settings view on every chunk. */
function applyUpdateProgress(progress: any): void {
  if (!state.update) return;
  state.update = { ...state.update, progress: progress || null };
  const label = formatUpdateProgress(progress);
  const raw = progress && progress.percent != null ? Number(progress.percent) : null;
  const pct = raw != null && Number.isFinite(raw) ? Math.max(0, Math.min(100, Math.round(raw))) : null;
  for (const fill of document.querySelectorAll(".update-progress-fill")) {
    const node = fill as HTMLElement;
    node.classList.toggle("indeterminate", pct == null);
    if (pct == null) node.style.removeProperty("width");
    else node.style.width = `${pct}%`;
  }
  for (const node of document.querySelectorAll(".update-progress-text")) node.textContent = label;
  for (const elBtn of document.querySelectorAll(".update-download-btn")) {
    const btn = elBtn as HTMLButtonElement;
    if (btn.disabled) btn.textContent = pct == null ? "Downloading…" : `Downloading ${pct}%…`;
  }
}

/** Run an update check and reflect the result in state. */
async function checkForUpdatesNow({ quiet = false }: { quiet?: boolean } = {}): Promise<any> {
  if (state.update.status === "checking" || !api.checkForUpdates) return null;
  state.update = { status: "checking", info: null, error: "", path: "", sha256: "", progress: null };
  render();
  let r: any = null;
  try { r = await api.checkForUpdates(); } catch (e: any) { r = { ok: false, error: String((e && e.message) || e) }; }
  if (!r || !r.ok) {
    state.update = { status: "error", info: null, error: (r && r.error) || "offline", path: "", sha256: "", progress: null };
    render();
    if (!quiet) showToast(`Couldn’t check for updates: ${(r && r.error) || "offline"}`);
    return r;
  }
  state.update = {
    status: r.newer ? "available" : "current",
    info: r, error: "", path: "", sha256: "", progress: null,
  };
  render();
  if (!quiet) showToast(r.newer ? `Update available: ${r.latest}` : `Baseless ${r.current || ""} is up to date`.replace("  ", " "));
  return r;
}

/** Download the available update, verify it and reflect the result in state. */
async function downloadUpdateNow(): Promise<void> {
  if (state.update.status === "downloading") return;
  const base = state.update;
  state.update = { ...base, status: "downloading", error: "", path: "", sha256: "", progress: { loaded: 0, total: 0, percent: null } };
  render();
  let r: any = null;
  try { r = await api.downloadUpdate?.(); } catch (e: any) { r = { ok: false, error: String((e && e.message) || e) }; }
  if (!r || !r.ok) {
    state.update = { ...base, status: "available", error: (r && r.error) || "download failed", path: "", sha256: "", progress: null };
    render();
    return;
  }
  state.update = { ...base, status: "downloaded", error: "", path: r.path || "", sha256: r.sha256 || "", applied: !!r.applied, canApply: !!r.canApply, applyError: r.applyError || "", progress: null };
  render();
  showToast(r.applied ? "Update downloaded and verified — restart to finish" : "Update downloaded and verified");
}

/** Relaunch into the downloaded/replaced update. */
async function applyUpdateNow(): Promise<void> {
  if (!api.applyUpdate) return;
  let r: any = null;
  try { r = await api.applyUpdate(); } catch (e: any) { r = { ok: false, error: String((e && e.message) || e) }; }
  if (!r || !r.ok) showToast(`Could not restart into the update: ${(r && r.error) || "unknown error"}`);
}

/** Compact update card shown inside Settings (other tabs) when an update is
 *  available, downloading or ready to restart. */
function renderSettingsUpdateBanner(): any {
  const u = state.update;
  const ind = updateIndicator(u);
  if (!ind) return null;
  const actions = [];
  if (ind.status === "available" && u.info?.asset) {
    actions.push(el("button", { class: "small-btn primary", onclick: downloadUpdateNow }, `Update to ${ind.latest}`));
  }
  if (ind.status === "downloaded") {
    if (u.canApply) actions.push(el("button", { class: "small-btn primary", onclick: applyUpdateNow }, "Restart & update"));
    if (u.path) actions.push(el("button", { class: "small-btn", onclick: () => api.revealUpdate?.(u.path) }, "Show in folder"));
  }
  actions.push(el("button", { class: "small-btn", onclick: () => { state.settingsTab = "about"; render(); } }, "Details"));
  const title = ind.status === "downloading" ? `Downloading update ${ind.latest}…`
    : ind.status === "downloaded" ? `Update ${ind.latest} ready`
    : `Update available: ${ind.latest}`;
  const downloading = ind.status === "downloading";
  return el("div", { class: "settings-update-banner" },
    el("span", { class: "mi settings-update-banner-icon" }, ind.status === "downloaded" ? "system_update_alt" : "new_releases"),
    el("div", { class: "settings-update-banner-text" },
      el("strong", {}, title),
      downloading
        ? el("span", { class: "update-progress-text" }, formatUpdateProgress(u.progress))
        : el("span", {}, "A newer version of Baseless is ready."),
      downloading ? updateProgressBar(u.progress) : null,
    ),
    el("div", { class: "settings-update-banner-actions" }, ...actions),
  );
}

/** Quiet update-check block in Settings → About. A check runs once at app
 *  start (result pushed from main); this also offers an on-demand check and,
 *  when a newer release exists, download+verify (SHA-256) or open the release. */
function renderUpdateBlock(): any {
  const u = state.update;
  const info = u.info;
  const check = async () => { await checkForUpdatesNow({ quiet: true }); };
  const row = (text: any, ...children: any[]) => el("div", { class: "update-row" }, text ? el("span", { class: "update-text" }, text) : null, ...children);
  const parts = [];
  if (u.status === "checking") parts.push(row("Checking for updates…"));
  else if (u.status === "error") parts.push(row(`Couldn’t check for updates (${u.error}).`));
  else if (u.status === "current") parts.push(row("You’re up to date."));
  else if (info && info.newer) {
    const asset = info.asset;
    if (asset) {
      const pct = u.progress && u.progress.percent != null ? u.progress.percent : null;
      parts.push(row(`Update available: ${info.latest}`,
        el("button", { class: "small-btn primary update-download-btn", onclick: downloadUpdateNow, disabled: u.status === "downloading" ? "" : null }, u.status === "downloading" ? (pct != null ? `Downloading ${pct}%…` : "Downloading…") : `Update to ${info.latest}`),
        el("button", { class: "small-btn", title: "Open the release page in your browser", onclick: () => { if (info.url) api.openExternal?.(info.url); } }, "Release page"),
      ));
      if (u.status === "downloading") {
        parts.push(el("div", { class: "update-progress-row" },
          updateProgressBar(u.progress),
          el("span", { class: "update-progress-text" }, formatUpdateProgress(u.progress)),
        ));
      }
      parts.push(row(`Build: ${asset.name}`, el("span", { class: "update-hash", title: "SHA-256 of the verified download (from SHA256SUMS.txt)" },
        u.sha256 ? `sha256 ${shortChecksum(u.sha256)}… verified` : "sha256 checked against SHA256SUMS.txt on download")));
    } else {
      parts.push(row(`Update available: ${info.latest} — no build for this platform (${navigator.platform || "unknown"}).`,
        el("button", { class: "small-btn", title: "Open the release page in your browser", onclick: () => { if (info.url) api.openExternal?.(info.url); } }, "Release page"),
      ));
    }
    if (u.status === "downloaded" && u.path) {
      parts.push(row(`Downloaded: ${u.path}`,
        u.canApply ? el("button", { class: "small-btn primary", title: "Restart Baseless into the new version", onclick: applyUpdateNow }, "Restart & update") : null,
        el("button", { class: "small-btn", onclick: () => api.revealUpdate?.(u.path) }, "Show in folder"),
      ));
      if (u.applied) parts.push(row("The update is installed in place — restart Baseless to use the new version."));
      else if (u.applyError) parts.push(row(`Could not replace the running app automatically (${u.applyError}); install the downloaded build manually.`));
      else if (u.canApply) parts.push(row("Restart & update installs the downloaded update and reopens Baseless."));
      else if (!u.canApply) parts.push(row("Open the downloaded file to install the update."));
    }
    if (u.error) parts.push(row(`Update failed: ${u.error}`));
  }
  parts.push(row("",
    el("button", { class: "small-btn", disabled: u.status === "checking" ? "" : null, onclick: check }, "Check for updates"),
  ));
  return el("div", { class: "update-block" }, ...parts);
}
  return { updateProgressBar, applyUpdateProgress, checkForUpdatesNow, downloadUpdateNow, applyUpdateNow, renderSettingsUpdateBanner, renderUpdateBlock };
}
