// Workspace Settings S3 storage card: provider config, test/save, file
// selection, sync/download/remove actions and usage overview.
import type { ElBuilder } from "./types.js";

export interface StorageCardContext {
  el: ElBuilder;
  api: Record<string, any>;
  confirmDialog: (opts: any) => Promise<boolean>;
  showToast: (message: string) => void;
}

export function createStorageCardFeature(ctx: StorageCardContext) {
  const { el, api, confirmDialog, showToast } = ctx;
  async function drawStorageCard(host: any) {
    if (!host) return;
    if (!api.storageInfo) { host.replaceChildren(); return; }
    let res = null;
    try { res = await api.storageInfo(); } catch (e: any) { res = { ok: false, error: String((e && e.message) || e) }; }
    if (!res || !res.ok) {
      host.replaceChildren(el("section", { class: "welcome-card storage-hosting-card" },
        el("h2", { class: "welcome-h2" }, "S3 file storage"),
        el("p", { class: "welcome-p" }, `Storage status unavailable${res && res.error ? `: ${res.error}` : ""}.`),
      ));
      return;
    }
    const info = res.info || {};
    const cfg = info.config || {};
    const creds = info.credentials || {};
    const rows = Array.isArray(info.rows) ? info.rows : [];
    const usage = info.usage || {};
    const providers = Array.isArray(info.providers) ? info.providers : [];
    const modes = Array.isArray(info.modes) ? info.modes : [];
    const ro = !!info.readonly;
    const fmtBytes = (n: any) => {
      n = Number(n) || 0;
      if (n < 1024) return `${n} B`;
      if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
      if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
      return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
    };
    const statusLine = el("div", { class: "storage-action-status form-hint", role: "status", "aria-live": "polite" });
    const setStatus = (text: string, isError = false) => {
      statusLine.textContent = text || "";
      statusLine.classList.toggle("is-error", !!isError);
    };
    const selected = new Set((cfg.selected || []).filter(Boolean));

    const providerSel = el("select", { class: "form-input storage-provider", "aria-label": "Storage provider" },
      ...providers.map((p: any) => el("option", { value: p.id }, p.label)));
    providerSel.value = cfg.provider || "custom";
    const initialProvider = providers.find((p: any) => p.id === (cfg.provider || "custom")) || providers[0] || {};
    const endpointInput = el("input", {
      class: "form-input storage-endpoint", type: "text", value: cfg.endpoint || "",
      placeholder: initialProvider.endpointPlaceholder || "https://s3.example.com", "aria-label": "S3 endpoint",
    });
    const regionInput = el("input", {
      class: "form-input storage-region", type: "text", value: cfg.region || "",
      placeholder: initialProvider.regionPlaceholder || "eu-central-1", "aria-label": "S3 region",
    });
    const bucketInput = el("input", { class: "form-input storage-bucket", type: "text", value: cfg.bucket || "", placeholder: "my-bucket", "aria-label": "S3 bucket" });
    const prefixInput = el("input", { class: "form-input storage-prefix", type: "text", value: cfg.prefix || "", placeholder: "baseless/workspace", "aria-label": "Root folder prefix" });
    const accessInput = el("input", { class: "form-input storage-access-key", type: "text", value: creds.accessKeyId || "", placeholder: "Access key ID", autocomplete: "off", "aria-label": "Access key ID" });
    const secretInput = el("input", {
      class: "form-input storage-secret-key", type: "password", value: "",
      placeholder: creds.hasSecretAccessKey ? "Stored — leave blank to keep" : "Secret access key",
      autocomplete: "new-password", "aria-label": "Secret access key",
    });
    const sessionInput = el("input", {
      class: "form-input storage-session-token", type: "password", value: "",
      placeholder: creds.hasSessionToken ? "Stored — leave blank to keep" : "Optional session token",
      autocomplete: "new-password", "aria-label": "Session token",
    });
    providerSel.addEventListener("change", () => {
      const p = providers.find((x: any) => x.id === providerSel.value) || {};
      endpointInput.placeholder = p.endpointPlaceholder || "https://s3.example.com";
      regionInput.placeholder = p.regionPlaceholder || "eu-central-1";
    });
    const pathStyleBox = el("input", { type: "checkbox", checked: cfg.pathStyle !== false ? "checked" : null, disabled: ro ? "" : null });
    const enabledBox = el("input", { type: "checkbox", checked: cfg.enabled ? "checked" : null, disabled: ro ? "" : null });
    const modeSel = el("select", { class: "form-input storage-mode", "aria-label": "Storage mode" },
      ...modes.map((m: any) => el("option", { value: m.id }, m.label)));
    modeSel.value = cfg.mode || "backup";
    const modeHint = el("span", { class: "form-hint" }, (modes.find((m: any) => m.id === modeSel.value) || modes[0] || {}).description || "");
    modeSel.addEventListener("change", () => {
      modeHint.textContent = (modes.find((m: any) => m.id === modeSel.value) || {}).description || "";
    });
    const field = (label: string, control: any, hint: string | null = null, cls = "") => el("label", { class: `form-label storage-field${cls ? ` ${cls}` : ""}` },
      el("span", { class: "form-label-text" }, label), control,
      hint ? el("span", { class: "form-hint" }, hint) : null,
    );
    const collectPatch = () => {
      const patch: any = {
        enabled: !!enabledBox.checked,
        mode: modeSel.value,
        provider: providerSel.value,
        endpoint: endpointInput.value.trim(),
        region: regionInput.value.trim(),
        bucket: bucketInput.value.trim(),
        prefix: prefixInput.value,
        pathStyle: !!pathStyleBox.checked,
        accessKeyId: accessInput.value.trim(),
      };
      if (secretInput.value) patch.secretAccessKey = secretInput.value;
      if (sessionInput.value) patch.sessionToken = sessionInput.value;
      return patch;
    };
    const saveBtn = el("button", {
      class: "welcome-btn primary storage-save-btn", type: "button", disabled: ro ? "" : null,
      onclick: async () => {
        saveBtn.disabled = true;
        setStatus("Saving storage settings…");
        try {
          const r = await api.storageSave(collectPatch());
          if (!r || !r.ok) { setStatus((r && r.error) || "Could not save storage settings", true); saveBtn.disabled = false; return; }
          showToast("Storage settings saved");
          await drawStorageCard(host);
        } catch (e: any) { setStatus(String((e && e.message) || e), true); saveBtn.disabled = false; }
      },
    }, "Save settings");
    const testBtn = el("button", {
      class: "welcome-btn storage-test-btn", type: "button",
      onclick: async () => {
        testBtn.disabled = true;
        setStatus("Testing connection…");
        try {
          const r = await api.storageTest(collectPatch());
          if (r && r.ok) setStatus("Connection OK — bucket reachable and credentials accepted.");
          else setStatus((r && r.error) || "Connection failed", true);
        } catch (e: any) { setStatus(String((e && e.message) || e), true); }
        finally { testBtn.disabled = false; }
      },
    }, "Test connection");
    const syncBtn = el("button", {
      class: "welcome-btn primary storage-sync-btn", type: "button",
      disabled: ro || !cfg.enabled || !creds.configured ? "" : null,
      title: !cfg.enabled ? "Enable S3 storage and save settings first" : !creds.configured ? "Enter complete endpoint, bucket and credentials first" : "Upload selected local files to S3",
      onclick: async () => {
        syncBtn.disabled = true;
        setStatus("Syncing selected files…");
        try {
          const r = await api.storageSync();
          if (!r || !r.ok) {
            const infoR = r && r.info;
            const failMsg = (r && r.error) || "Sync failed";
            if (infoR) await drawStorageCard(host);
            if (host.isConnected) setStatus(failMsg, true);
            showToast(failMsg);
            return;
          }
          const result = r.result || {};
          const n = (result.uploaded || []).length;
          const removed = (result.removedLocal || []).length;
          await drawStorageCard(host);
          showToast(n ? `Uploaded ${n} file${n === 1 ? "" : "s"}${removed ? ` · removed ${removed} local cop${removed === 1 ? "y" : "ies"}` : ""}` : "Storage is up to date");
        } catch (e: any) { setStatus(String((e && e.message) || e), true); if (host.isConnected && !statusLine.isConnected) showToast(String((e && e.message) || e)); }
        finally { if (syncBtn.isConnected) syncBtn.disabled = false; }
      },
    }, "Sync selected");

    const callRowAction = async (btn: any, label: any, fn: any) => {
      if (btn) btn.disabled = true;
      setStatus(`${label}…`);
      try {
        const r = await fn();
        if (!r || !r.ok) { setStatus((r && r.error) || `${label} failed`, true); if (btn) btn.disabled = false; return; }
        await drawStorageCard(host);
        showToast(`${label} complete`);
      } catch (e: any) {
        setStatus(String((e && e.message) || e), true);
        if (btn) btn.disabled = false;
      }
    };
    const updateSelection = async (nextPaths: any) => {
      setStatus("Saving selection…");
      const r = await api.storageSelect(nextPaths);
      if (!r || !r.ok) { setStatus((r && r.error) || "Could not save selection", true); return; }
      await drawStorageCard(host);
    };
    const statusLabels: Record<string, string> = {
      local: "Local only",
      pending: "Pending upload",
      changed: "Changed — needs upload",
      backed_up: "Backed up",
      cached: "Cached from S3",
      remote_only: "In S3 — load on demand",
      stored: "Stored in S3",
      remote_only_unselected: "In S3 (not selected)",
      missing: "Missing",
    };
    const fileRows = rows.map((row: any) => {
      const cb = el("input", {
        type: "checkbox", checked: row.selected ? "checked" : null, disabled: ro ? "" : null,
        "aria-label": `Store ${row.path} in S3`,
        onchange: () => {
          if (cb.checked) selected.add(row.path); else selected.delete(row.path);
          void updateSelection([...selected]);
        },
      });
      const actions = [];
      if (row.remote && !row.local) actions.push(el("button", {
        class: "small-btn storage-file-action storage-download", type: "button", title: "Download from S3 to this workspace",
        onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); },
        onclick: (e: any) => { e.preventDefault(); void callRowAction(e.currentTarget, `Downloaded ${row.path}`, () => api.storageDownload(row.path)); },
      }, "Download"));
      if (row.remote && row.local) actions.push(el("button", {
        class: "small-btn storage-file-action storage-remove-local", type: "button", title: "Remove the local copy; keep the S3 copy",
        onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); },
        onclick: (e: any) => { e.preventDefault(); void callRowAction(e.currentTarget, `Removed local copy of ${row.path}`, () => api.storageRemoveLocal(row.path)); },
      }, "Remove local"));
      if (row.remote) actions.push(el("button", {
        class: "small-btn storage-file-action storage-delete-remote danger-btn", type: "button", title: "Delete the remote copy from S3",
        onmousedown: (e: any) => { e.preventDefault(); e.stopPropagation(); },
        onclick: async (e: any) => {
          e.preventDefault();
          const ok = await confirmDialog({
            title: `Remove “${row.path}” from S3?`,
            message: "This deletes the object from remote storage and unselects the file. Any local copy is kept.",
            confirmLabel: "Remove from S3",
            danger: true,
          });
          if (!ok) return;
          void callRowAction(e.currentTarget, `Removed ${row.path} from S3`, () => api.storageDeleteRemote(row.path));
        },
      }, "Remove from S3"));
      return el("div", { class: `storage-file-row${row.selected ? " selected" : ""}`, "data-path": row.path },
        cb,
        el("span", { class: "storage-file-path", title: row.path }, row.path),
        el("span", { class: "storage-file-size" }, fmtBytes(row.size)),
        el("span", { class: `storage-file-status storage-status-${row.status}` }, statusLabels[row.status] || row.status),
        el("span", { class: "storage-file-actions" }, ...actions),
      );
    });
    const pct = usage.workspaceBytes > 0 ? Math.min(100, Math.round((Number(usage.storedBytes) || 0) / usage.workspaceBytes * 100)) : 0;
    const overview = (cfg.enabled || usage.storedCount > 0 || usage.selectedCount > 0 || rows.length > 0)
      ? el("div", { class: "storage-overview" },
          el("div", { class: "storage-usage-grid" },
            el("div", { class: "storage-usage-tile" }, el("span", { class: "storage-usage-label" }, "Stored in S3"), el("span", { class: "storage-usage-value" }, `${usage.storedCount || 0} file${(usage.storedCount || 0) === 1 ? "" : "s"}`), el("span", { class: "storage-usage-sub" }, fmtBytes(usage.storedBytes))),
            el("div", { class: "storage-usage-tile" }, el("span", { class: "storage-usage-label" }, "Selected"), el("span", { class: "storage-usage-value" }, `${usage.selectedCount || 0} file${(usage.selectedCount || 0) === 1 ? "" : "s"}`), el("span", { class: "storage-usage-sub" }, fmtBytes(usage.selectedBytes))),
            el("div", { class: "storage-usage-tile" }, el("span", { class: "storage-usage-label" }, "Local copies"), el("span", { class: "storage-usage-value" }, `${usage.localSelectedCount || 0} selected local`), el("span", { class: "storage-usage-sub" }, fmtBytes(usage.localSelectedBytes))),
            el("div", { class: "storage-usage-tile" }, el("span", { class: "storage-usage-label" }, "Pending upload"), el("span", { class: "storage-usage-value" }, `${usage.pendingCount || 0} file${(usage.pendingCount || 0) === 1 ? "" : "s"}`), el("span", { class: "storage-usage-sub" }, fmtBytes(usage.pendingBytes))),
            el("div", { class: "storage-usage-tile" }, el("span", { class: "storage-usage-label" }, "Workspace files"), el("span", { class: "storage-usage-value" }, `${usage.workspaceCount || 0} file${(usage.workspaceCount || 0) === 1 ? "" : "s"}`), el("span", { class: "storage-usage-sub" }, fmtBytes(usage.workspaceBytes))),
          ),
          el("div", { class: "storage-usage-bar-row" },
            el("div", { class: "storage-usage-bar", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(pct) },
              el("div", { class: "storage-usage-fill", style: `width:${pct}%` }),
            ),
            el("span", { class: "storage-usage-pct" }, `${pct}% of workspace files stored in S3`),
          ),
          el("div", { class: "storage-file-toolbar" },
            el("span", { class: "storage-file-count" }, `${rows.length} eligible file${rows.length === 1 ? "" : "s"} · ${selected.size} selected`),
            el("div", { class: "storage-file-bulk" },
              el("button", { class: "small-btn", type: "button", disabled: ro || !rows.length ? "" : null, onclick: () => { void updateSelection(rows.map((r: any) => r.path)); } }, "Select all"),
              el("button", { class: "small-btn", type: "button", disabled: ro || !selected.size ? "" : null, onclick: () => { void updateSelection([]); } }, "Clear"),
              syncBtn,
            ),
          ),
          el("div", { class: "storage-file-list" },
            ...(rows.length ? fileRows : [el("div", { class: "storage-empty" }, "No workspace files available yet. Add images, audio or attachments, then select them here.")]),
          ),
        )
      : null;

    const card = el("section", { class: "welcome-card storage-hosting-card" },
      el("h2", { class: "welcome-h2" }, "S3 file storage"),
      el("p", { class: "welcome-p" }, "Store selected workspace files in any S3-compatible provider. Settings and the file manifest are saved with this workspace in workspace.json; credentials stay only on this computer in .baseless/."),
      el("div", { class: "storage-form-grid" },
        field("Provider", providerSel, "Preset hints for common S3-compatible providers; use Custom for any endpoint."),
        field("S3 endpoint", endpointInput, "Base endpoint, e.g. https://s3.fr-par.scw.cloud or a MinIO/Garage URL."),
        field("Bucket", bucketInput, "Bucket name that holds workspace objects."),
        field("Root folder (prefix)", prefixInput, "S3 has no real folders — this key prefix acts as the workspace root folder inside the bucket. Leave it empty to use the bucket root."),
        field("Region", regionInput, "Signing region (e.g. eu-central-1, fr-par or auto for R2)."),
        field("Access key ID", accessInput, "Use a scoped key limited to this bucket/prefix when possible."),
        field("Secret access key", secretInput, "Stored encrypted on this computer via .baseless/storage-auth.json; never synced or shown again."),
        field("Session token", sessionInput, "Optional temporary credential token."),
        field("Mode", modeSel, null),
        field("Path-style URLs", pathStyleBox, "Bucket in the path (http://endpoint/bucket/key). Disable for virtual-hosted bucket URLs."),
      ),
      el("div", { class: "storage-mode-hint" }, modeHint),
      el("label", { class: "settings-check storage-enable-row" }, enabledBox, el("span", {}, "Enable S3 file storage for this workspace")),
      el("div", { class: "welcome-actions storage-actions" }, saveBtn, testBtn),
      statusLine,
      overview,
    );
    host.replaceChildren(card);
  }

  /** Workspace view (workspace menu → Workspace): current workspace (name, icon,
   *  read-only, folder, switch/new) and the other previously opened workspaces. */


  /** Refresh only workspace meta from main (after rename / read-only toggle). */
  return { drawStorageCard };
}
