// Settings → Application card (top bar, menu bar, author, MCP, etc.).
import { normalizeImageQuality, MIN_IMAGE_QUALITY, MAX_IMAGE_QUALITY, MAX_IMAGE_EDGE } from "../../image-compress.js";
import type { SettingsContext } from "./settings-types.js";

export function renderApplicationSettingsCard(ctx: SettingsContext): any {
  const { el, state, api, showToast, render, adoptUiPrefs, formatShortcut, platform, openLogs } = ctx;
  const prefs = state.uiPrefs || {};
  const canHide = prefs.canHideAppMenu !== false;
  const customTopBarBox = el("input", { type: "checkbox", checked: prefs.customTopBar === true });
  customTopBarBox.addEventListener("change", async () => {
    const wanted = !!customTopBarBox.checked;
    customTopBarBox.disabled = true;
    let r = null;
    try { r = await api.setUiPrefs?.({ customTopBar: wanted }); } catch (e: any) { r = { ok: false, error: String((e && e.message) || e) }; }
    if (!r || !r.ok) {
      customTopBarBox.checked = !wanted;
      customTopBarBox.disabled = false;
      showToast(`Top bar setting failed: ${(r && r.error) || "unavailable"}`);
      return;
    }
    adoptUiPrefs(r.prefs || {});
    showToast(wanted ? "Custom top bar enabled — restart to apply" : "Native title bar enabled — restart to apply");
    render();
  });
  const restartBtn = prefs.customTopBarRestartRequired === true
    ? el("button", { class: "small-btn primary settings-restart-btn", type: "button", onclick: () => api.relaunchApp?.() }, "Restart Baseless")
    : null;
  const controlsSideSelect = el("select", { class: "settings-select", "aria-label": "Window controls side", disabled: platform === "linux" ? null : "disabled" },
    el("option", { value: "right" }, "Right"),
    el("option", { value: "left" }, "Left"),
  );
  controlsSideSelect.value = prefs.windowControlsSide === "left" ? "left" : "right";
  controlsSideSelect.addEventListener("change", async () => {
    const wanted = controlsSideSelect.value === "left" ? "left" : "right";
    controlsSideSelect.disabled = true;
    let r = null;
    try { r = await api.setUiPrefs?.({ windowControlsSide: wanted }); } catch (e: any) { r = { ok: false, error: String((e && e.message) || e) }; }
    if (!r || !r.ok) {
      controlsSideSelect.value = prefs.windowControlsSide === "left" ? "left" : "right";
      controlsSideSelect.disabled = platform === "linux" ? null : "disabled";
      showToast(`Window controls setting failed: ${(r && r.error) || "unavailable"}`);
      return;
    }
    adoptUiPrefs(r.prefs || {});
    showToast(wanted === "left" ? "Window controls moved to the left" : "Window controls moved to the right");
    render();
  });
  const controlsSideRow = el("label", { class: "settings-regional-row" },
    el("span", { class: "settings-regional-label" }, "Window controls",
      el("span", { class: "settings-regional-hint" }, platform === "linux"
        ? "Put minimize, maximize and close on the left or right of the custom top bar."
        : "Customizing the window controls side is available on Linux only."),
    ),
    controlsSideSelect,
  );
  // Control looks: each option is a small preview of the three buttons.
  const STYLES: Array<[string, string, string]> = [
    ["baseless", "Baseless", "Flat square buttons in the theme colours (default)."],
    ["windows", "Windows", "Square caption buttons; close turns red."],
    ["gnome", "GNOME", "Round buttons in a compact cluster."],
    ["kde", "KDE", "Round buttons with a soft ring on hover."],
    ["mac", "macOS", "Coloured traffic-light dots."],
  ];
  const styleDots = ["dot-min", "dot-max", "dot-close"];
  const styleGrid = el("div", { class: "settings-win-style-grid", role: "radiogroup", "aria-label": "Window controls style" });
  const paintStyleGrid = () => {
    styleGrid.replaceChildren(...STYLES.map(([id, label, hint]) => {
      const active = (prefs.windowControlsStyle || "baseless") === id;
      return el("button", {
        class: `settings-win-style${active ? " active" : ""}`, type: "button", role: "radio", "aria-checked": active ? "true" : "false",
        title: hint, "data-style": id,
        onclick: async () => {
          let r = null;
          try { r = await api.setUiPrefs?.({ windowControlsStyle: id }); } catch (e: any) { r = { ok: false, error: String((e && e.message) || e) }; }
          if (!r || !r.ok) { showToast(`Window controls style failed: ${(r && r.error) || "unavailable"}`); return; }
          adoptUiPrefs(r.prefs || {});
          showToast(`Window controls style: ${label}`);
          render();
        },
      },
        el("span", { class: `settings-win-style-preview preview-${id}`, "aria-hidden": "true" },
          ...styleDots.map((cls: string) => el("span", { class: `settings-win-style-dot ${cls}` })),
        ),
        el("span", { class: "settings-win-style-name" }, label),
      );
    }));
  };
  paintStyleGrid();
  const controlsStyleBlock = el("div", { class: "settings-win-style-block" },
    el("span", { class: "settings-regional-label" }, "Window controls look",
      el("span", { class: "settings-regional-hint" }, platform === "darwin"
        ? "macOS keeps the native traffic lights unless you pick the macOS look (or another look) for the custom bar."
        : "Pick the look of the minimize, maximize and close buttons in the custom top bar."),
    ),
    styleGrid,
  );
  const topBarCard = el("section", { class: "welcome-card settings-topbar-card" },
    el("h2", { class: "welcome-h2" }, "Window top bar"),
    el("p", { class: "welcome-p" }, "Replace the operating system title bar with a custom Baseless top bar: a themed draggable strip with the workspace name and window controls. On macOS the native traffic-light buttons stay in place."),
    el("label", { class: "settings-check" }, customTopBarBox, el("span", {}, "Use custom top bar")),
    controlsSideRow,
    controlsStyleBlock,
    el("div", { class: "form-hint" }, "Optional and off by default. Takes effect after restarting Baseless."),
    prefs.customTopBarRestartRequired === true
      ? el("div", { class: "settings-restart-row" },
          el("span", { class: "form-hint" }, "Restart Baseless to apply the window frame change."),
          restartBtn,
        )
      : null,
  );
  const hideBox = el("input", { type: "checkbox", checked: prefs.hideAppMenu === true, disabled: !canHide });
  hideBox.addEventListener("change", async () => {
    const wanted = !!hideBox.checked;
    hideBox.disabled = true;
    let r = null;
    try { r = await api.setUiPrefs?.({ hideAppMenu: wanted }); } catch (e: any) { r = { ok: false, error: String((e && e.message) || e) }; }
    if (!r || !r.ok) {
      hideBox.checked = !wanted;
      hideBox.disabled = !canHide;
      showToast(`Menu setting failed: ${(r && r.error) || "unavailable"}`);
      return;
    }
    adoptUiPrefs(r.prefs || {});
    render();
  });
  const menuCard = el("section", { class: "welcome-card settings-application-card" },
    el("h2", { class: "welcome-h2" }, "Application menu"),
    el("p", { class: "welcome-p" }, "The native menu bar at the top of the window holds New page, Go to page, Close tab, Quit and View commands."),
    el("label", { class: "settings-check" }, hideBox, el("span", {}, "Hide the application menu bar")),
    el("div", { class: "form-hint" }, canHide
      ? `Hides the menu bar on Linux and Windows. Press ${formatShortcut("Shift+M", platform)} to show or hide it; keyboard shortcuts (${formatShortcut("N", platform)}, ${formatShortcut("P", platform)}, ${formatShortcut("W", platform)}) and the in-app controls still work.`
      : "The application menu lives in the macOS system menu bar and cannot be hidden."),
  );
  const authorInput = el("input", {
    class: "form-input author-input", type: "text",
    value: prefs.author || "",
    placeholder: prefs.defaultAuthor ? `System default (${prefs.defaultAuthor})` : "Your name",
  });
  const saveAuthor = async () => {
    const author = authorInput.value.trim();
    let r = null;
    try { r = await api.setUiPrefs?.({ author }); } catch (e: any) { r = { ok: false, error: String((e && e.message) || e) }; }
    if (!r || !r.ok) { showToast(`Author setting failed: ${(r && r.error) || "unavailable"}`); return; }
    adoptUiPrefs(r.prefs || {});
    showToast(author ? `Author set to ${author}` : `Using system author (${state.uiPrefs.defaultAuthor || "system"})`);
    render();
  };
  const gitUser = state.gitStatus && state.gitStatus.userName ? String(state.gitStatus.userName) : "";
  const authorCard = el("section", { class: "welcome-card settings-author-card" },
    el("h2", { class: "welcome-h2" }, "Author"),
    el("p", { class: "welcome-p" }, "The name written to created_by and last_edited_by on pages you create or edit. Useful when several people sync a workspace through Git."),
    el("label", { class: "form-label" }, "Your author name",
      el("div", { class: "git-field-row" },
        authorInput,
        el("button", { class: "small-btn primary", type: "button", onclick: saveAuthor }, "Save author"),
      ),
    ),
    el("div", { class: "form-hint" }, `Leave blank to use the system username (${prefs.defaultAuthor || "system"}). Saved per installation, not inside workspace data.`),
    gitUser ? el("div", { class: "welcome-actions" },
      el("button", { class: "small-btn", type: "button", onclick: () => { authorInput.value = gitUser; saveAuthor(); } }, `Use Git username: ${gitUser}`),
    ) : null,
  );
  authorInput.addEventListener("keydown", (e: any) => { if (e.key === "Enter") { e.preventDefault(); saveAuthor(); } });
  const imageQuality = normalizeImageQuality(prefs.imageQuality);
  const imageQualityValue = el("span", { class: "theme-contrast-value" }, `${imageQuality}%`);
  const imageQualityInput = el("input", {
    class: "theme-contrast-slider image-quality-slider",
    type: "range", min: String(MIN_IMAGE_QUALITY), max: String(MAX_IMAGE_QUALITY), step: "5",
    value: String(imageQuality),
    "aria-label": "Image quality",
    title: "Higher keeps more detail; lower makes smaller files",
  });
  imageQualityInput.addEventListener("input", () => {
    state.uiPrefs = { ...state.uiPrefs, imageQuality: normalizeImageQuality(imageQualityInput.value) };
    imageQualityValue.textContent = `${state.uiPrefs.imageQuality}%`;
  });
  imageQualityInput.addEventListener("change", async () => {
    const q = normalizeImageQuality(imageQualityInput.value);
    let r = null;
    try { r = await api.setUiPrefs?.({ imageQuality: q }); } catch (e: any) { r = { ok: false, error: String((e && e.message) || e) }; }
    if (!r || !r.ok) { showToast(`Image quality setting failed: ${(r && r.error) || "unavailable"}`); return; }
    adoptUiPrefs(r.prefs || {});
    showToast(`New images will use ${state.uiPrefs.imageQuality}% quality`);
  });
  const imageCard = el("section", { class: "welcome-card settings-images-card" },
    el("h2", { class: "welcome-h2" }, "Images"),
    el("p", { class: "welcome-p" }, `New images are resized to fit within 4K (${MAX_IMAGE_EDGE} px on the longest side) and saved as WebP files to keep workspaces small and syncing fast. Existing images are left unchanged.`),
    el("div", { class: "settings-regional-row" },
      el("span", { class: "settings-regional-label" }, "Image quality",
        el("span", { class: "settings-regional-hint" }, "Higher keeps more detail; lower makes smaller files"),
      ),
      el("span", { class: "theme-contrast-control" },
        el("span", { class: "theme-contrast-end" }, "Smaller"),
        imageQualityInput,
        el("span", { class: "theme-contrast-end" }, "Best"),
        imageQualityValue,
      ),
    ),
    el("div", { class: "form-hint" }, "SVG and animated GIF images keep their original format."),
  );
  const mcpBox = el("input", { type: "checkbox", checked: prefs.mcpEnabled === true });
  mcpBox.addEventListener("change", async () => {
    const wanted = !!mcpBox.checked;
    mcpBox.disabled = true;
    let r = null;
    try { r = await api.setUiPrefs?.({ mcpEnabled: wanted }); } catch (e: any) { r = { ok: false, error: String((e && e.message) || e) }; }
    if (!r || !r.ok) {
      mcpBox.checked = !wanted;
      mcpBox.disabled = false;
      showToast(`MCP setting failed: ${(r && r.error) || "unavailable"}`);
      return;
    }
    adoptUiPrefs(r.prefs || {});
    showToast(wanted ? "MCP access enabled" : "MCP access disabled");
    render();
  });
  const mcpWritesBox = el("input", { type: "checkbox", checked: prefs.mcpWritesEnabled === true, disabled: prefs.mcpEnabled === true ? null : "disabled" });
  mcpWritesBox.addEventListener("change", async () => {
    const wanted = !!mcpWritesBox.checked;
    mcpWritesBox.disabled = true;
    let r = null;
    try { r = await api.setUiPrefs?.({ mcpWritesEnabled: wanted }); } catch (e: any) { r = { ok: false, error: String((e && e.message) || e) }; }
    if (!r || !r.ok) {
      mcpWritesBox.checked = !wanted;
      mcpWritesBox.disabled = false;
      showToast(`MCP write setting failed: ${(r && r.error) || "unavailable"}`);
      return;
    }
    adoptUiPrefs(r.prefs || {});
    showToast(wanted ? "MCP write tools enabled" : "MCP write tools disabled");
    render();
  });
  const configPre = el("pre", { class: "settings-mcp-json" }, "Loading configuration…");
  const copyBtn = el("button", { class: "small-btn", type: "button", disabled: true, onclick: async () => {
    const text = configPre.dataset.config || "";
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      showToast("MCP configuration copied");
    } catch {
      showToast("Could not copy MCP configuration");
    }
  } }, "Copy configuration");
  api.mcpConfig?.().then((r: any) => {
    if (r && r.ok && typeof r.json === "string") {
      configPre.textContent = r.json;
      configPre.dataset.config = r.json;
      copyBtn.disabled = false;
    } else {
      configPre.textContent = `MCP server unavailable: ${(r && r.error) || "unknown error"}`;
    }
  }).catch((e: any) => {
    configPre.textContent = `MCP server unavailable: ${String((e && e.message) || e)}`;
  });
  const mcpCard = el("section", { class: "welcome-card settings-mcp-card" },
    el("h2", { class: "welcome-h2" }, "MCP access"),
    el("p", { class: "welcome-p" }, "Let MCP-capable AI clients use this app as a local MCP server over stdio (no network port). Read tools cover workspace overview, Library, search, pages, databases, views, media, SQL and health. Write tools are separately opt-in."),
    el("label", { class: "settings-check" }, mcpBox, el("span", {}, "Enable MCP access for this installation (off by default)")),
    el("div", { class: "form-hint" }, "Each workspace can also disallow MCP in the Workspace section. MCP access is available only when this switch is on and the workspace allows it."),
    el("label", { class: "settings-check" }, mcpWritesBox, el("span", {}, "Allow MCP write tools for this installation")),
    el("div", { class: "form-hint" }, "Off by default. MCP clients can create and update pages, databases, rows, columns, views and sidebar sections only when this is on, the workspace also allows MCP writes in the Workspace section, and the workspace is not read-only. Destructive tools require confirm:true; Private items stay protected."),
    el("div", { class: "settings-mcp-config" },
      el("div", { class: "settings-mcp-config-head" },
        el("span", { class: "form-label" }, "Configuration for this device"),
        copyBtn,
      ),
      configPre,
      el("div", { class: "form-hint" }, "Generated from this installation's MCP server path (your OS and install location may differ from other devices). Paste it into your MCP-capable AI client. With no --root, the server starts in your last active workspace and can switch between recent workspaces."),
    ),
  );
  const webBox = el("input", { type: "checkbox", checked: prefs.webServerEnabled === true });
  webBox.addEventListener("change", async () => {
    const wanted = !!webBox.checked;
    webBox.disabled = true;
    let r = null;
    try { r = await api.setUiPrefs?.({ webServerEnabled: wanted }); } catch (e: any) { r = { ok: false, error: String((e && e.message) || e) }; }
    if (!r || !r.ok) { webBox.checked = !wanted; webBox.disabled = false; showToast(`Web sharing setting failed: ${(r && r.error) || "unavailable"}`); return; }
    adoptUiPrefs(r.prefs || {});
    showToast(wanted ? "LAN web sharing enabled — configure workspaces and start it in Workspace settings" : "LAN web sharing disabled");
    render();
  });
  const webCard = el("section", { class: "welcome-card settings-web-card" },
    el("h2", { class: "welcome-h2" }, "Web sharing (LAN)"),
    el("p", { class: "welcome-p" }, "Optionally share explicit pages or databases with other devices on your local network while this app is open. Off by default; no listener starts until you choose an interface and Start in Workspace → Share on LAN. Traffic is plain HTTP — use only on a trusted network."),
    el("label", { class: "settings-check" }, webBox, el("span", {}, "Enable LAN web sharing for this installation (off by default)")),
    el("div", { class: "form-hint" }, "Each workspace must also allow web sharing in Workspace settings, and you must explicitly start/stop it there. No internet exposure, no file uploads, no raw SQL; web writes require a sharing password."),
  );
  // Diagnostics are for rare troubleshooting: hidden at the bottom of the
  // Application tab, opening a modal rather than adding a Settings tab.
  const diagnosticsCard = el("section", { class: "welcome-card settings-diagnostics-card" },
    el("h2", { class: "welcome-h2" }, "Diagnostics & logs"),
    el("p", { class: "welcome-p" }, "If something goes wrong, Baseless records warnings and errors (never normal activity) and keeps them for 30 days. Most people never need this."),
    el("div", { class: "settings-diagnostics-actions" },
      el("button", { class: "small-btn settings-logs-btn", type: "button", onclick: () => openLogs?.() }, "View logs"),
    ),
    el("div", { class: "form-hint" }, "View recent warnings and errors, copy them, or draft a GitHub issue from them. The assistant can also read the logs with its read_logs tool."),
  );
  return [topBarCard, menuCard, imageCard, authorCard, mcpCard, webCard, diagnosticsCard];
}
