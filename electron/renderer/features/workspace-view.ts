// Workspace view: switch current/other workspaces, edit workspace meta,
// content settings, Home settings, and remote hosting tabs.
import { FILE_FORMATS, FILE_FORMAT_LABELS, normalizeContentSettings } from "../content-settings.js";
import { displayWorkspaceName } from "../workspace-ui.js";
import { normalizeWorkspaceShare, describeItemShare, visibleTree } from "../share-model.js";
import type { ElBuilder, IconRenderer } from "./types.js";

interface WorkspaceMeta {
  name?: string;
  root?: string;
  readonly?: boolean;
  allowMcp?: boolean;
  allowMcpWrites?: boolean;
  icon?: any;
  iconColor?: any;
  iconImage?: any;
  content?: unknown;
  home?: unknown;
  allowWeb?: boolean;
  allowWebWrites?: boolean;
  [key: string]: unknown;
}

interface WorkspaceState {
  root?: string;
  meta: WorkspaceMeta;
  uiPrefs?: { mcpEnabled?: boolean; mcpWritesEnabled?: boolean };
  elements: Array<Record<string, any>>;
  workspaceTab?: string;
}

interface WorkspaceApi {
  request(cmd: string, args?: Record<string, unknown>): Promise<any>;
  renameWorkspace?(name: string): Promise<any>;
  createWorkspace?(opts: { name: string }): Promise<any>;
  openDocumentation?(): Promise<any>;
  recentWorkspaces?(): Promise<any[]>;
  openWorkspace?(root: string): Promise<any>;
  revealWorkspace?(root: string): Promise<any>;
  removeRecentWorkspace?(root: string): Promise<any>;
  webInfo?: () => Promise<any>;
  webStart?: (opts: any) => Promise<any>;
  webStop?: () => Promise<any>;
  webSetPassword?: (password: string) => Promise<any>;
  webAddShare?: (opts: any) => Promise<any>;
  webRemoveShare?: (token: string) => Promise<any>;
  webAllowFirewall?: () => Promise<any>;
  webSetWorkspaceShare?: (token: string, patch: any) => Promise<any>;
  webSetItemPermission?: (token: string, id: string, permission: string) => Promise<any>;
}

export interface WorkspaceViewContext {
  el: ElBuilder;
  state: WorkspaceState;
  api: WorkspaceApi;
  showToast: (message: string) => void;
  render: () => void;
  renderIconEl: IconRenderer;
  brandSvg: () => any;
  isBundledDocs: () => boolean;
  workspaceReadonly: () => boolean;
  openIconPicker: (kind: string, id: null, anchor: any) => void;
  adoptMeta: (info: any) => void;
  applyWorkspaceInfo: (info: any) => Promise<unknown>;
  promptText: (title: string, label: string, value: string) => Promise<string | null>;
  refreshWorkspaceMeta: () => Promise<unknown>;
  homeConfig: () => any;
  updateHomeConfig: (patch: Record<string, unknown>) => Promise<unknown>;
  toggleHomePinEntry: (entry: any) => Promise<unknown>;
  contentSettings: () => any;
  chooseWorkspaceFolder: () => void;
  drawGitHostingCard: (host: any) => void;
  drawStorageCard: (host: any) => void;
}

export function createWorkspaceFeature(ctx: WorkspaceViewContext) {
  const { el, state, api, showToast, render, renderIconEl, brandSvg, isBundledDocs, workspaceReadonly,
    openIconPicker, adoptMeta, applyWorkspaceInfo, promptText, refreshWorkspaceMeta, homeConfig,
    updateHomeConfig, toggleHomePinEntry, contentSettings, chooseWorkspaceFolder,
    drawGitHostingCard, drawStorageCard } = ctx;
  /** Build the dedicated **Share on LAN** workspace tab: start/stop controls,
   * whole-workspace switch, per-item page/database permissions (inherited from
   * parents) and the share link + QR code. */
  function buildLanSharePanel(): any {
    const panel = el("div", { class: "workspace-tab-panel workspace-lan-panel", role: "tabpanel", "aria-label": "Share on LAN" });
    let info: any = null;
    let workspaceShare: any = null;
    const status = el("div", { class: "form-hint web-share-status" });
    const addressSel = el("select", { class: "form-input", "aria-label": "LAN interface address" });
    const portInput = el("input", { class: "form-input", type: "number", min: "1024", max: "65535", value: "47860", "aria-label": "Port" });
    const passwordInput = el("input", { class: "form-input", type: "password", placeholder: "Set or change sharing password", "aria-label": "Sharing password" });
    const startBtn = el("button", { class: "small-btn primary", type: "button" }, "Start sharing");
    const stopBtn = el("button", { class: "small-btn", type: "button" }, "Stop sharing");
    const firewallHost = el("div", { class: "web-share-firewall" });
    const linkHost = el("div", { class: "web-share-link-host" });
    const treeHost = el("div", { class: "web-share-tree" });
    const wholeRow = el("div", { class: "web-share-whole" });

    const renderLink = (sh: any) => {
      linkHost.replaceChildren();
      if (!sh) return;
      if (sh.url) {
        const url = el("div", { class: "form-hint web-share-url" }, sh.url);
        const copy = el("button", { class: "small-btn", type: "button", onclick: async () => { try { await navigator.clipboard.writeText(sh.url); showToast("Share link copied"); } catch { showToast("Could not copy link"); } } }, "Copy link");
        linkHost.append(el("div", { class: "web-share-link-row" }, url, copy));
      }
      if (sh.qrSvg) {
        const q = el("div", { class: "web-share-qr-img" }); q.innerHTML = sh.qrSvg;
        linkHost.append(el("div", { class: "web-share-qr", "aria-label": "QR code" }, q));
      }
    };

    const renderTree = (share: any) => {
      treeHost.replaceChildren();
      if (!share) return;
      const view = normalizeWorkspaceShare(share);
      const elements = state.elements || [];
      const visible = new Set(visibleTree(elements, view.items, { workspace: view.workspace, defaultPermission: view.workspacePermission }).map((t: any) => t.id));
      const childrenOf = (id: any) => elements.filter((e: any) => (e.parent_id || "") === (id || ""));
      const all: any[] = [];
      const walk = (e: any, depth: number) => {
        all.push({ ...e, depth });
        for (const c of childrenOf(e.id)) walk(c, depth + 1);
      };
      for (const e of childrenOf("")) walk(e, 0);
      if (!all.length) {
        treeHost.append(el("div", { class: "form-hint" }, "No pages or databases in this workspace."));
        return;
      }
      for (const e of all) {
        const desc = describeItemShare(e.id, elements, view.items, { workspace: view.workspace, defaultPermission: view.workspacePermission });
        const sel = el("select", { class: "form-input web-share-perm", "aria-label": `Permission for ${e.title || e.id}` },
          el("option", { value: "inherit" }, desc.source === "inherited" ? `Inherit (${desc.permission})` : "Inherit / default"),
          el("option", { value: "read" }, "Can view"),
          el("option", { value: "write" }, "Can edit"),
          el("option", { value: "none" }, "No access"),
        );
        sel.value = desc.explicit === "none" ? "none" : (desc.explicit || "inherit");
        sel.addEventListener("change", async () => {
          if (!share) return;
          const perm = sel.value;
          const r = await api.webSetItemPermission?.(share.token, e.id, perm);
          if (!r || !r.ok) { showToast(r?.error || "Could not update permission"); return; }
          workspaceShare = r.share;
          renderTree(workspaceShare);
          renderLink(workspaceShare);
        });
        const row = el("div", { class: `web-share-item${visible.has(e.id) ? "" : " hidden-item"}`, style: `padding-left:${8 + e.depth * 14}px` },
          el("span", { class: "web-share-item-title" }, `${e.kind === "database" ? "▦" : "▤"} ${e.title || e.id}`),
          desc.source === "inherited" ? el("span", { class: "form-hint" }, `inherited: ${desc.permission === "write" ? "can edit" : "can view"}`) : null,
          desc.source === "explicit-none" ? el("span", { class: "form-hint" }, "no access") : null,
          sel,
        );
        treeHost.append(row);
      }
    };

    const drawFirewall = (firewall: any) => {
      if (!firewall || !firewall.enabled || firewall.needsAllow === false) { firewallHost.replaceChildren(); return; }
      const allowBtn = el("button", {
        class: "small-btn primary web-allow-firewall-btn", type: "button",
        onclick: async () => {
          allowBtn.disabled = true; allowBtn.textContent = "Waiting for permission…";
          const r = await api.webAllowFirewall?.();
          if (!r || !r.ok) { showToast(r?.error || "Could not allow firewall access"); await refresh(); return; }
          showToast("Phone connections allowed through the firewall");
          await refresh();
        },
      }, "Allow through firewall");
      firewallHost.replaceChildren(el("div", { class: "form-hint web-share-firewall-hint" },
        `The host firewall may block phones on TCP port ${firewall.port}${firewall.interfaceName ? ` (${firewall.interfaceName})` : ""}. `, allowBtn));
    };

    const refresh = async () => {
      try { info = await api.webInfo?.(); } catch { info = null; }
      if (!info) { status.textContent = "Web sharing is unavailable."; return; }
      if (!addressSel.options.length) {
        for (const a of info.addresses || []) addressSel.append(el("option", { value: a.address }, `${a.name} — ${a.address}`));
        if (!addressSel.options.length) addressSel.append(el("option", { value: "" }, "No LAN interface found"));
      }
      portInput.value = String(info.port || 47860);
      const st = info.state || {};
      status.textContent = st.running ? `Listening on ${st.bindAddress}:${st.port} · ${st.sessions} session(s) · password ${st.passwordSet ? "set" : "not set"}` : `Stopped · password ${info.passwordSet ? "set" : "not set"} · allow_web ${info.allowWeb ? "on" : "off"} · web writes ${info.allowWebWrites ? "on" : "off"}`;
      startBtn.disabled = !!st.running;
      stopBtn.disabled = !st.running;
      workspaceShare = (st.shares || []).find((s: any) => s.kind === "workspace") || null;
      drawFirewall(info.firewall);
      drawWhole();
      renderTree(workspaceShare);
      renderLink(workspaceShare);
    };

    const wholeBox = el("input", { type: "checkbox" });
    const drawWhole = () => {
      wholeRow.replaceChildren();
      if (!workspaceShare) {
        const createBtn = el("button", { class: "small-btn primary", type: "button" }, "Share workspace on LAN");
        createBtn.addEventListener("click", async () => {
          if (!info?.state?.running) { status.textContent = "Start sharing first."; return; }
          const r = await api.webAddShare?.({ kind: "workspace", targetId: "workspace", permission: "read", title: "Workspace" });
          if (!r || !r.ok) { showToast(r?.error || "Could not create workspace share"); return; }
          await refresh();
        });
        wholeRow.append(createBtn);
        return;
      }
      const view = normalizeWorkspaceShare(workspaceShare);
      wholeBox.checked = view.workspace;
      wholeBox.disabled = !info?.allowWeb;
      wholeBox.onchange = async () => {
        const r = await api.webSetWorkspaceShare?.(workspaceShare.token, { workspace: wholeBox.checked });
        if (!r || !r.ok) { showToast(r?.error || "Could not update share"); return; }
        workspaceShare = r.share; renderTree(workspaceShare); await refresh();
      };
      const editBox = el("input", { type: "checkbox", checked: view.workspacePermission === "write" });
      const writesAllowed = !!(info?.allowWeb && info?.allowWebWrites && info?.passwordSet);
      editBox.disabled = !view.workspace || !writesAllowed;
      editBox.onchange = async () => {
        const r = await api.webSetWorkspaceShare?.(workspaceShare.token, { workspacePermission: editBox.checked ? "write" : "read" });
        if (!r || !r.ok) { showToast(r?.error || "Could not update share"); return; }
        workspaceShare = r.share; renderTree(workspaceShare);
      };
      const removeBtn = el("button", { class: "small-btn danger-btn", type: "button", onclick: async () => { await api.webRemoveShare?.(workspaceShare.token); await refresh(); } }, "Stop sharing workspace");
      wholeRow.append(
        el("label", { class: "settings-check" }, wholeBox, el("span", {}, "Share the entire workspace (all pages and databases)")),
        el("label", { class: "settings-check" }, editBox, el("span", {}, "Allow editing the entire workspace (requires workspace web writes and a sharing password)")),
        removeBtn,
      );
      if (!view.workspace) editBox.checked = false;
      if (!writesAllowed) wholeRow.append(el("div", { class: "form-hint" }, "Editing requires “Allow LAN web sharing”, “Allow shared web pages and databases to be edited”, and a sharing password."));
      if (!info?.allowWeb) wholeRow.append(el("div", { class: "form-hint" }, "Enable “Allow LAN web sharing for this workspace” first."));
    };

    startBtn.addEventListener("click", async () => {
      const opts: any = { bindAddress: addressSel.value, port: Number(portInput.value) || 47860 };
      if (passwordInput.value.trim()) opts.password = passwordInput.value.trim();
      const r = await api.webStart?.(opts);
      if (!r || !r.ok) { status.textContent = (r && r.error) || "Could not start sharing"; return; }
      passwordInput.value = "";
      await refresh();
    });
    stopBtn.addEventListener("click", async () => { await api.webStop?.(); await refresh(); });

    panel.append(
      el("section", { class: "welcome-card workspace-web-card" },
        el("h2", { class: "welcome-h2" }, "Share on LAN"),
        el("p", { class: "welcome-p" }, "Serve shared pages and databases to other devices on this local network while Baseless is running. Off by default, session-scoped and plain HTTP — use only on a trusted network."),
        el("div", { class: "web-share-controls" },
          el("label", { class: "form-label" }, "LAN interface", addressSel),
          el("label", { class: "form-label" }, "Port", portInput),
          el("label", { class: "form-label" }, "Password", passwordInput),
        ),
        el("div", { class: "welcome-actions" }, startBtn, stopBtn),
        status,
        firewallHost,
      ),
      el("section", { class: "welcome-card workspace-web-card" },
        el("h2", { class: "welcome-h2" }, "Workspace share"),
        wholeRow,
        linkHost,
      ),
      el("section", { class: "welcome-card workspace-web-card" },
        el("h2", { class: "welcome-h2" }, "What is accessible"),
        el("p", { class: "welcome-p" }, "Pages and databases inherit the permission of their parent — sharing a database shares all pages inside it, and sharing a page shares its child pages. Override any item here."),
        treeHost,
      ),
    );
    void refresh();
    return panel;
  }

  function renderWorkspaceView(): any {
    const docs = isBundledDocs();
    const ro = workspaceReadonly();
    const meta = state.meta;
    // ---- Current workspace ---------------------------------------------------
    const nameInput = docs ? null : el("input", {
      class: "form-input settings-name-input", type: "text",
      value: displayWorkspaceName(meta, state.root || ""), placeholder: "Workspace name",
    });
    const wsIconBtn = docs || ro ? null : el("button", {
      class: "workspace-icon-btn settings-icon-btn workspace-view-icon icon-picker-anchor",
      title: meta.icon || meta.iconImage ? "Change workspace icon" : "Add workspace icon",
      onmousedown: (e: any) => { e.preventDefault(); openIconPicker("workspace", null, e.currentTarget); },
    }, renderIconEl(meta.icon, meta.iconImage, { className: "workspace-icon", color: meta.iconColor }) || el("span", { class: "workspace-icon-empty" }, "▢"));
    const saveName = async () => {
      if (!nameInput) return;
      const name = nameInput.value.trim();
      if (!name) { showToast("Name is required"); return; }
      const info = await api.renameWorkspace?.(name);
      if (info && info.root) { adoptMeta(info); showToast("Workspace renamed"); render(); }
    };
    const roToggle = docs ? null : el("input", {
      type: "checkbox", checked: !!meta.readonly,
      onchange: async (e: any) => {
        const res = await api.request("set_workspace_readonly", { readonly: e.target.checked });
        if (!res.ok) { showToast(`Failed: ${res.error}`); return; }
        await refreshWorkspaceMeta(); render();
        showToast(e.target.checked ? "Workspace is now read-only" : "Workspace is editable");
      },
    });
    const createNew = async () => {
      const name = await promptText("New workspace", "Workspace name", "");
      if (name === null) return;
      const info = await api.createWorkspace?.({ name });
      if (info && info.root) await applyWorkspaceInfo(info);
    };
    const editRow = docs ? null : el("div", { class: "workspace-edit-row" },
      wsIconBtn,
      el("label", { class: "form-label workspace-name-field" }, el("span", {}, "Name"),
        el("div", { class: "workspace-name-inputs" }, nameInput,
          el("button", { class: "small-btn", type: "button", onclick: saveName }, "Rename"))),
    );
    const hostingHost = el("div", { class: "git-hosting-host" });
    const storageHost = el("div", { class: "storage-hosting-host" });
    const mcpBox = docs ? null : el("input", {
      type: "checkbox", checked: meta.allowMcp !== false,
      onchange: async (e: any) => {
        const res = await api.request("workspace_set_mcp", { allow_mcp: e.target.checked });
        if (!res.ok) { showToast(`MCP setting failed: ${res.error}`); e.target.checked = !e.target.checked; return; }
        await refreshWorkspaceMeta(); render();
        showToast(e.target.checked ? "MCP allowed for this workspace" : "MCP disallowed for this workspace");
      },
    });
    const mcpWritesBox = docs ? null : el("input", {
      type: "checkbox", checked: meta.allowMcpWrites === true,
      onchange: async (e: any) => {
        const res = await api.request("workspace_set_mcp_writes", { allow_mcp_writes: e.target.checked });
        if (!res.ok) { showToast(`MCP write setting failed: ${res.error}`); e.target.checked = !e.target.checked; return; }
        await refreshWorkspaceMeta(); render();
        showToast(e.target.checked ? "MCP writes allowed for this workspace" : "MCP writes disallowed for this workspace");
      },
    });
    const mcpGlobal = state.uiPrefs?.mcpEnabled === true;
    const mcpWritesGlobal = state.uiPrefs?.mcpWritesEnabled === true;
    const currentCard = el("section", { class: "welcome-card" },
      el("h2", { class: "welcome-h2" }, docs ? "Documentation" : "This workspace"),
      docs ? el("p", { class: "welcome-p" }, "This is the bundled documentation. It is read-only and follows the app version; it cannot be renamed or edited.") : null,
      editRow,
      roToggle ? el("label", { class: "settings-check" }, roToggle, el("span", {}, "Read-only (blocks all edits in this workspace)")) : null,
      mcpBox ? el("label", { class: "settings-check" }, mcpBox, el("span", {}, "Allow MCP access to this workspace")) : null,
      mcpBox ? el("div", { class: "form-hint" }, mcpGlobal
        ? "MCP is enabled globally in Settings → Application. Uncheck this to disallow MCP for this workspace (stored in workspace.json and synced with Git)."
        : "MCP access is off globally in Settings → Application. Workspace access becomes effective only when global MCP access is also enabled.") : null,
      mcpWritesBox ? el("label", { class: "settings-check" }, mcpWritesBox, el("span", {}, "Allow MCP write tools to this workspace")) : null,
      mcpWritesBox ? el("div", { class: "form-hint" }, mcpWritesGlobal && mcpGlobal
        ? "MCP write tools are enabled globally in Settings → Application. Check this to allow MCP clients to create and edit content here (stored in workspace.json and synced with Git). Read-only workspaces and Private items still reject writes."
        : "MCP write tools are off globally in Settings → Application. Workspace write access becomes effective only when both global MCP access and MCP write tools are enabled.") : null,
      el("div", { class: "form-hint" }, "Pages and databases marked Private (page/database menu → Keep private from AI & MCP) are hidden from the built-in assistant and MCP. Lock only blocks edits — use Private to keep content away from AI. Private content is still stored in the workspace and syncs with Git."),
      el("p", { class: "welcome-p" }, "Your pages and databases are saved in this folder, so copying the folder copies everything."),
      el("div", { class: "welcome-path" }, state.root || "—"),
    );
  
    // ---- Workspace content settings ------------------------------------------
    const policy = contentSettings();
    const applyContent = async (patch: Record<string, unknown>) => {
      const res = await api.request("workspace_set_content", patch);
      if (!res.ok) { showToast(`Content settings failed: ${res.error}`); render(); return; }
      state.meta.content = normalizeContentSettings(res.result.content);
      render();
    };
    const contentToggle = (label: string, key: string, hint?: string) => {
      const box = el("input", {
        type: "checkbox", checked: policy[key],
        onchange: (e: any) => { applyContent({ [key]: !!e.target.checked }); },
      });
      return el("div", { class: "workspace-content-row" },
        el("label", { class: "settings-check" }, box, el("span", {}, label)),
        hint ? el("div", { class: "form-hint" }, hint) : null,
      );
    };
    const formatToggles = FILE_FORMATS.map((fmt) => {
      const box = el("input", {
        type: "checkbox", checked: policy.allowed_file_formats.includes(fmt),
        onchange: (e: any) => {
          const cur = contentSettings().allowed_file_formats;
          const wanted = e.target.checked;
          const next = FILE_FORMATS.filter((f) => (f === fmt ? wanted : cur.includes(f)));
          applyContent({ allowed_file_formats: next });
        },
      });
      return el("label", { class: "settings-check workspace-content-format" }, box, el("span", {}, FILE_FORMAT_LABELS[fmt]));
    });
    const contentCard = el("section", { class: "welcome-card workspace-content-card" },
      el("h2", { class: "welcome-h2" }, "Content settings"),
      el("p", { class: "welcome-p" }, "Choose which content this workspace allows. Icons are always supported (Tabler icons); these settings only restrict extra icon options, images, covers and uploaded file formats."),
      el("div", { class: "workspace-content-settings" },
        el("div", { class: "workspace-content-group" },
          el("div", { class: "workspace-content-title" }, "Icons & images"),
          contentToggle("Allow emojis", "allow_emojis", "For page, database and workspace icons. Icons remain available."),
          contentToggle("Allow images", "allow_images", "Allow inserting images into pages (paste, drop, /image and link embeds)."),
          contentToggle("Allow cover images", "allow_cover_images", "Allow cover images and gradients on pages and databases."),
          contentToggle("Allow icon images", "allow_icon_images", "Allow uploading images as page, database and workspace icons."),
          contentToggle("Allow colored icons", "allow_icon_colors", "Otherwise icons stay in the theme default colour."),
        ),
        el("div", { class: "workspace-content-group" },
          el("div", { class: "workspace-content-title" }, "Allowed file formats"),
          el("div", { class: "workspace-content-formats" }, ...formatToggles),
          el("div", { class: "form-hint" }, "Files uploaded to this workspace are checked against these categories. New Git-enabled workspaces start with all file formats off to save space."),
        ),
      ),
    );
  
    // ---- Workspace Home settings ----------------------------------------------
    const homeCfg = homeConfig();
    const homeSettingRow = (key: string, label: string, hint?: string) => {
      const box = el("input", {
        type: "checkbox", checked: homeCfg[key] === true, disabled: !homeCfg.enabled ? "" : null,
        onchange: async (e: any) => { await updateHomeConfig({ [key]: !!e.target.checked }); },
      });
      return el("div", { class: "workspace-home-setting-row" },
        el("label", { class: "settings-check" }, box, el("span", {}, label)),
        hint ? el("div", { class: "form-hint" }, hint) : null,
      );
    };
    const homeEnableBox = docs ? null : el("input", {
      type: "checkbox", checked: homeCfg.enabled,
      onchange: async (e: any) => {
        await updateHomeConfig({ enabled: !!e.target.checked });
        showToast(e.target.checked ? "Home enabled" : "Home disabled");
      },
    });
    const homePinLabel = (entry: any) => {
      if (entry.kind === "row") return `Database row ${entry.id}${entry.table_id ? ` · ${entry.table_id}` : ""}`;
      const el = state.elements.find((x: any) => x.kind === entry.kind && x.id === entry.id);
      return `${entry.kind === "database" ? "Database" : "Page"} · ${el?.title || entry.id}`;
    };
    const webBox = el("input", { type: "checkbox", checked: meta.allowWeb === true, disabled: ro ? "disabled" : null });
    webBox.addEventListener("change", async () => {
      const wanted = !!webBox.checked;
      const r = await api.request("workspace_set_web", { allow_web: wanted });
      if (!r || !r.ok) { webBox.checked = !wanted; showToast((r && r.error) || "Could not update web sharing"); return; }
      state.meta.allowWeb = r.result.allow_web === true;
      state.meta.allowWebWrites = r.result.allow_web_writes === true;
      render();
    });
    const webWritesBox = el("input", { type: "checkbox", checked: meta.allowWebWrites === true, disabled: ro || meta.allowWeb !== true ? "disabled" : null });
    webWritesBox.addEventListener("change", async () => {
      const wanted = !!webWritesBox.checked;
      const r = await api.request("workspace_set_web_writes", { allow_web_writes: wanted });
      if (!r || !r.ok) { webWritesBox.checked = !wanted; showToast((r && r.error) || "Could not update web writes"); return; }
      state.meta.allowWebWrites = r.result.allow_web_writes === true;
      render();
    });
    const webCard = docs ? null : el("section", { class: "welcome-card workspace-web-card" },
      el("h2", { class: "welcome-h2" }, "Share on LAN"),
      el("p", { class: "welcome-p" }, "Optionally serve explicitly shared pages or databases to other devices on this local network while Baseless is running. Off by default, session-scoped and plain HTTP — use only on a trusted network. The global switch is in Settings → Application."),
      el("label", { class: "settings-check" }, webBox, el("span", {}, "Allow LAN web sharing for this workspace")),
      el("label", { class: "settings-check" }, webWritesBox, el("span", {}, "Allow shared web pages and databases to be edited (requires a password)")),
      el("div", { class: "welcome-actions" },
        el("button", { class: "small-btn", type: "button", onclick: () => { state.workspaceTab = "share"; render(); } }, "Open Share on LAN tab"),
      ),
    );

    const homeCard = docs ? null : el("section", { class: "welcome-card workspace-home-card" },
      el("h2", { class: "welcome-h2" }, "Home"),
      el("p", { class: "welcome-p" }, "Home is a dynamic, read-only landing space for this workspace: recent pages, databases, drawings and slides, upcoming database dates, workspace-size insights and pinned items."),
      el("label", { class: "settings-check" }, homeEnableBox, el("span", {}, "Enable Home in the sidebar and open it when entering this workspace")),
      el("div", { class: `workspace-home-sections${homeCfg.enabled ? "" : " is-disabled"}` },
        homeSettingRow("show_recent", "Show recent items", "Most recently opened and edited pages, databases, drawings and slides."),
        homeSettingRow("show_dates", "Show upcoming dates", "Database entries dated today, in the last week or in the next two weeks."),
        homeSettingRow("show_insights", "Show workspace insights", "Counts for pages, databases, database pages, drawings, slides and stored media."),
        homeSettingRow("show_pinned", "Show pinned items", "Pages and database rows you pin from their right-click menu."),
      ),
      el("div", { class: "workspace-home-pins" },
        el("div", { class: "workspace-content-title" }, `Pinned items (${homeCfg.pinned.length})`),
        homeCfg.pinned.length
          ? el("div", { class: "workspace-home-pin-list" }, ...homeCfg.pinned.map((entry: any) => el("div", { class: "workspace-home-pin-row" },
              el("span", { class: "workspace-home-pin-name" }, homePinLabel(entry)),
              el("button", { class: "small-btn", type: "button", onclick: () => void toggleHomePinEntry(entry) }, "Unpin"),
            )))
          : el("div", { class: "form-hint" }, "No pinned items yet. Right-click a page or database row and choose Pin to Home."),
      ),
      el("div", { class: "form-hint" }, "Home is generated from your workspace; it is not an editable page. Settings are stored in workspace.json."),
    );
  
    // ---- Other workspaces (previously opened) ---------------------------------
    const recentsHost = el("div", { class: "switch-list workspace-recents" }, el("div", { class: "switch-empty" }, "Loading…"));
    const drawRecents = async () => {
      const recents: any[] = (await api.recentWorkspaces?.()) || [];
      const current = recents.find((r: any) => r.root === state.root);
      const others = recents.filter((r: any) => r.root !== state.root);
      const rowFor = (r: any) => {
        const isCurrent = r.root === state.root;
        return el("div", { class: `switch-row${isCurrent ? " current" : ""}${r.broken ? " broken" : ""}` },
          el("button", {
            class: "switch-open", disabled: r.broken || isCurrent,
            title: r.broken ? (r.reason || "Broken workspace") : r.root,
            onclick: async () => {
              if (r.broken || isCurrent) return;
              const info = await api.openWorkspace?.(r.root);
              if (info && info.root) await applyWorkspaceInfo(info);
            },
          },
            el("span", { class: "switch-name" }, renderIconEl(r.icon, r.iconImage, { className: "switch-icon", color: r.iconColor }), r.name, isCurrent ? el("span", { class: "switch-current" }, "(current)") : null),
            el("span", { class: "switch-path" }, r.root),
            r.broken ? el("span", { class: "switch-broken" }, `broken — ${r.reason || "unavailable"}`) : null,
          ),
          el("button", {
            class: "switch-action switch-reveal mi", title: "Open location in file browser", "aria-label": "Open location in file browser",
            onclick: async (e: any) => {
              e.stopPropagation();
              const res = await api.revealWorkspace?.(r.root);
              if (res && res.ok === false) showToast(`Could not open location: ${res.error || "unavailable"}`);
            },
          }, "folder_open"),
          isCurrent ? null : el("button", { class: "switch-remove", title: "Remove from recents", onclick: async (e: any) => {
            e.stopPropagation();
            await api.removeRecentWorkspace?.(r.root);
            drawRecents();
          } }, "×"),
        );
      };
      recentsHost.replaceChildren(
        ...(current ? [rowFor(current)] : []),
        ...(others.length
          ? [el("div", { class: "workspace-recents-title" }, "Other workspaces"), ...others.map(rowFor)]
          : (current ? [el("div", { class: "switch-empty" }, "No other workspaces opened yet.")] : [el("div", { class: "switch-empty" }, "No recent workspaces yet.")])),
      );
    };
    drawRecents();
    if (!docs) drawGitHostingCard(hostingHost);
    if (!docs) drawStorageCard(storageHost);
    const otherCard = el("section", { class: "welcome-card workspace-others-card" },
      el("h2", { class: "welcome-h2" }, "Switch workspace"),
      el("p", { class: "welcome-p" }, "Open another workspace on this computer, choose a folder, or create a new workspace."),
      recentsHost,
      el("div", { class: "welcome-actions" },
        el("button", { class: "welcome-btn primary", onclick: chooseWorkspaceFolder }, "Choose folder…"),
        el("button", { class: "welcome-btn", onclick: createNew }, "New workspace…"),
        el("button", { class: "welcome-btn", onclick: immediateOpenDocs }, "Documentation"),
      ),
    );
  
    const remoteIntro = el("section", { class: "welcome-card remote-hosting-intro" },
      el("h2", { class: "welcome-h2" }, "Remote hosting"),
      el("p", { class: "welcome-p" }, "Remote hosting is a way to share a workspace with other people or your own devices, and to have more control over where its files live and who can access them."),
      el("p", { class: "welcome-p" }, "Git hosting syncs pages and databases with a repository. S3 file storage keeps large files such as images and attachments in object storage. Both are optional and this workspace works normally without them."),
    );
  
    // ---- Tabs ------------------------------------------------------------------
    const tabs = [
      ["workspaces", "Workspaces"],
      ["current", "This workspace"],
      ...(docs ? [] : [["share", "Share on LAN"]]),
      ...(docs ? [] : [["remote", "Remote hosting"]]),
    ];
    if (!tabs.some(([id]) => id === state.workspaceTab)) state.workspaceTab = tabs[0]?.[0] ?? "workspaces";
    const activeTab = state.workspaceTab;
    const tabBar = el("div", { class: "settings-tabs workspace-tabs", role: "tablist", "aria-label": "Workspace view" },
      ...tabs.map(([id, label]) => el("button", {
        class: `settings-tab${activeTab === id ? " active" : ""}`,
        type: "button",
        role: "tab",
        "aria-selected": activeTab === id ? "true" : "false",
        onclick: () => { state.workspaceTab = id; render(); },
      }, label)),
    );
  
    const mountRemoteCards = () => {
      if (!docs) drawGitHostingCard(hostingHost);
      if (!docs) drawStorageCard(storageHost);
    };
    let panel = null;
    if (activeTab === "workspaces") {
      panel = el("div", { class: "workspace-tab-panel", role: "tabpanel", "aria-label": "Workspaces" }, otherCard);
    } else if (activeTab === "current") {
      panel = el("div", { class: "workspace-tab-panel", role: "tabpanel", "aria-label": "This workspace" },
        currentCard,
        homeCard,
        webCard,
        docs ? null : contentCard,
      );
    } else if (activeTab === "share") {
      panel = buildLanSharePanel();
    } else if (activeTab === "remote") {
      panel = el("div", { class: "workspace-tab-panel workspace-remote-panel", role: "tabpanel", "aria-label": "Remote hosting" },
        remoteIntro,
        hostingHost,
        storageHost,
      );
      mountRemoteCards();
    }
  
    return el("main", { class: "main" },
      el("div", { class: "page-container narrow" },
        el("div", { class: "welcome workspace-view" },
          el("div", { class: "welcome-head" },
            el("div", { class: "welcome-logo" }, brandSvg()),
            el("div", {},
              el("h1", { class: "welcome-title" }, "Workspace"),
              el("p", { class: "welcome-sub" }, docs ? "Bundled read-only documentation workspace." : "Switch workspaces, adjust this workspace or set up remote hosting."),
            ),
          ),
          tabBar,
          panel,
        ),
      ),
    );
  }
  
  /** Open the bundled documentation workspace (from the workspace view). */
  async function immediateOpenDocs(): Promise<void> {
    const info = await api.openDocumentation?.();
    if (info && info.root) await applyWorkspaceInfo(info);
  }
  /** Open a compact Share on LAN dialog for one page/database from the page
   * ⋯ menu: sets the item's permission on the workspace share (creating and
   * starting one if needed). */
  async function openShareOnLanDialog(kind: string, id: string, title: string): Promise<void> {
    document.querySelectorAll(".share-item-overlay").forEach((n: any) => n.remove());
    let info: any = null;
    try { info = await api.webInfo?.(); } catch { info = null; }
    const overlay: any = el("div", { class: "confirm-overlay share-item-overlay" });
    const dialog: any = el("div", { class: "confirm-dialog share-item-dialog" });
    const close = () => overlay.remove();
    overlay.addEventListener("mousedown", (e: any) => { if (e.target === overlay) close(); });
    dialog.append(el("h3", {}, `Share on LAN — ${title || id}`));
    const status = el("div", { class: "form-hint" });
    if (!info) { status.textContent = "Web sharing is unavailable."; dialog.append(status); overlay.append(dialog); document.body.append(overlay); return; }
    let share = (info.state?.shares || []).find((s: any) => s.kind === "workspace");
    const ensureShare = async (): Promise<any> => {
      if (share) return share;
      if (!info.state?.running) {
        const address = (info.addresses || [])[0]?.address;
        if (!address) { status.textContent = "No LAN interface found."; return null; }
        const started = await api.webStart?.({ bindAddress: address, port: info.port || 47860 });
        if (!started?.ok) { status.textContent = started?.error || "Could not start sharing"; return null; }
        info = await api.webInfo?.();
      }
      const added = await api.webAddShare?.({ kind: "workspace", targetId: "workspace", permission: "read", title: "Workspace" });
      if (!added?.ok) { status.textContent = added?.error || "Could not create workspace share"; return null; }
      info = await api.webInfo?.();
      share = (info.state?.shares || []).find((s: any) => s.kind === "workspace") || null;
      return share;
    };
    const view = share ? normalizeWorkspaceShare(share) : { workspace: false, items: {} as Record<string, string> };
    const cur = describeItemShare(id, state.elements || [], view.items, { workspace: view.workspace });
    const sel = el("select", { class: "form-input web-share-perm", "aria-label": "Permission" },
      el("option", { value: "inherit" }, cur.source === "inherited" ? `Inherit (${cur.permission})` : "Inherit"),
      el("option", { value: "read" }, "Can view (and child pages)"),
      el("option", { value: "write" }, "Can edit (and child pages)"),
      el("option", { value: "none" }, "No access"),
    );
    sel.value = cur.explicit === "none" ? "none" : (cur.explicit || "inherit");
    const linkHost = el("div", { class: "web-share-link-host" });
    const apply = async () => {
      const created = await ensureShare();
      if (!created) return;
      const r = await api.webSetItemPermission?.(created.token, id, sel.value);
      if (!r || !r.ok) { status.textContent = r?.error || "Could not update permission"; return; }
      share = r.share;
      status.textContent = sel.value === "inherit" ? "Using inherited permission." : sel.value === "none" ? "Hidden from the LAN share." : `Shared as ${sel.value === "write" ? "can edit" : "can view"}.`;
      linkHost.replaceChildren();
      const st = (r.state?.shares || []).find((s: any) => s.kind === "workspace");
      if (st?.url) {
        linkHost.append(el("div", { class: "form-hint web-share-url" }, st.url));
        if (st.qrSvg) { const q = el("div", { class: "web-share-qr-img" }); q.innerHTML = st.qrSvg; linkHost.append(el("div", { class: "web-share-qr" }, q)); }
      }
    };
    const saveBtn = el("button", { class: "small-btn primary", type: "button", onclick: async () => { saveBtn.disabled = true; await apply(); saveBtn.disabled = false; } }, "Save permission");
    dialog.append(
      el("div", { class: "form-hint" }, "Sharing parent pages and databases shares their child pages too. Manage every page in Workspace → Share on LAN."),
      el("label", { class: "form-label" }, "Permission", sel),
      status,
      linkHost,
      el("div", { class: "form-actions" }, saveBtn, el("button", { class: "small-btn", type: "button", onclick: close }, "Close")),
    );
    overlay.append(dialog);
    document.body.append(overlay);
  }

  return { renderWorkspaceView, immediateOpenDocs, openShareOnLanDialog };
}
