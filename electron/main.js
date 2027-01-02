import { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, net, protocol, screen, session, shell, safeStorage } from "electron";
import { createServer } from "node:http";
import { networkInterfaces } from "node:os";
import { readFile } from "node:fs/promises";
import { stat } from "node:fs/promises";
import { basename, extname, normalize } from "node:path";
import { readFile as readFileAsync } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve, sep } from "node:path";
const __dirname = dirname(fileURLToPath(import.meta.url));
const appDir = join(__dirname, "..");
import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync, watch, unlinkSync, createWriteStream, createReadStream } from "node:fs";
import { once } from "node:events";
import { Readable } from "node:stream";
import { syncGuide } from "./guide-sync.js";
import { workspaceIndexPath } from "./workspace-index.js";
import { touchRecent, resolvedRecents, removeRecent, readRecents, writeActiveWorkspace, startupWorkspaceRoot } from "./recents.js";
import { CoreClient, resolveCoreBin } from "./core-client.js";
import { createLogWriter } from "./logs.js";
import { planGithubIssue } from "./log-model.js";
import { mcpConfigInfo } from "./mcp-config.js";
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { checkGithubRelease, platformAssetName, checksumForAsset, verifyChecksum, updatePercent } from "./update-check.js";
import { isInsideDir } from "./node-paths.js";
import { readUiPrefs, writeUiPrefs, applyMenuBarVisibility, toggleAppMenuPrefs, customTopBarWindowOptions } from "./ui-prefs.js";
import { viewMenuItems } from "./app-menu.js";
import { listSystemFonts } from "./system-fonts.js";
import { nextZoomFactor, readZoomFactor, writeZoomFactor, zoomAction } from "./zoom.js";
import { appImageTarget, installAppImageUpdate, relaunchPlan } from "./appimage-update.js";
import { macAppBundlePath, macRelaunchPlan, installMacUpdate } from "./macos-update.js";
import { installWindowsUpdate } from "./windows-update.js";
import { backupWorkspace, restoreWorkspaceBackup } from "./workspace-backup.js";
import { editContextMenuTemplate } from "./edit-context-menu.js";
import { gitStatus, configureGitWorkspace, isGitRepo } from "./git-workspace.js";
import { runGitJobAsync } from "./git-worker-client.js";
import { watchWorkspaceChanges } from "./workspace-watch.js";
import { updateWindowPresence, removeWindowPresence, otherWindowPages } from "./window-presence.js";
import { createWebShareServer, networkInfoForAddress } from "./web-server/server.js";
import { detectFirewallStatus, firewallAllowCommand } from "./firewall.js";
import { choosePresenterPlacement } from "./presenter-window.js";
import { AI_PROVIDERS, mergeAiPrefs, validateAiConfig, publicAiPrefs, readAiPrefs, writeAiPrefs } from "./ai-prefs.js";
import { readWorkspaceAi, writeWorkspaceInstructions, writeWorkspaceMemory, saveWorkspaceSkill, deleteWorkspaceSkill, readClientMemory, writeClientMemory, readAiChats, writeAiChats } from "./ai-workspace.js";
import { callProvider, claudeCliAvailable } from "./ai-providers.js";
import { buildSystemPrompt } from "./ai-prompt.js";
import { aiModelCapabilities, prepareMessagesForCapability } from "./ai-capabilities.js";
import { buildAiAssistRequest } from "./ai-assist.js";
import { AI_TOOLS } from "./ai-tools.js";
import { aiModeTools, normalizeAiMode } from "./ai-modes.js";
import { searchWeb, fetchWebPage, fetchWebImage } from "./ai-web.js";

/** Some sites answer Node's HTTP client with a 403 challenge while serving the
 *  same public page to Chromium. Retry a 403 through Electron's browser
 *  network stack (generic across hosts, no site-specific rules). */
async function fetchWebPageForApp(url, opts = {}) {
  try {
    return await fetchWebPage(url, opts);
  } catch (e) {
    if (/^HTTP 403\b/.test(String((e && e.message) || "")) && typeof net?.fetch === "function") {
      try { return await fetchWebPage(url, { ...opts, fetchImpl: net.fetch }); }
      catch { /* rethrow the original error below */ }
    }
    throw e;
  }
}
async function fetchWebImageForApp(url) {
  try {
    return await fetchWebImage(url);
  } catch (e) {
    if (/^HTTP 403\b/.test(String((e && e.message) || "")) && typeof net?.fetch === "function") {
      try { return await fetchWebImage(url, { fetchImpl: net.fetch }); }
      catch { /* rethrow the original error below */ }
    }
    throw e;
  }
}
import { applySystemPath } from "./system-path.js";
import { readSpreadsheetFile, writeSpreadsheetFile } from "./spreadsheet.js";
import { pdfFileName } from "./pdf-export.js";
import { parseOmarchyColors, omarchyThemeSchemes } from "./omarchy-theme.js";
import { deleteRemoteFile, downloadStorageFile, ensureLocalFile, getStorageInfo, mimeTypeForPath, normalizeStoragePath, removeLocalCopy, saveStorageSettings, setStorageSelection, syncStorage, testStorageConnection } from "./workspace-storage.js";
import { parseRangeHeader, assetCacheControl } from "./asset-response.js";

// GUI launches (especially macOS Finder/Dock) lack the login shell PATH.
// BASELESS_SYSTEM_PATH lets the user supply it for Baseless' child tools
// without changing PATH for every other app.
applySystemPath(process.env);

// On Linux the ozone backend (Wayland on Wayland sessions, X11 otherwise) is
// selected by the launcher (scripts/launch.mjs) via argv — app.commandLine is
// too late for the browser process. Disable GPU acceleration here as a
// belt-and-braces measure for software rendering.
if (process.platform === "linux") {
  app.disableHardwareAcceleration();
}

app.setName("Baseless");

// Custom protocol for workspace assets so on-demand S3 files can be fetched
// transparently when an image/audio/file is requested (see workspace-storage).
protocol.registerSchemesAsPrivileged([{
  scheme: "baseless-asset",
  privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true, bypassCSP: true },
}]);

// Loopback wrapper host for YouTube embeds: YouTube rejects the player (error
// 153) when the embedding page has no http(s) origin. A tiny local HTTP server
// serves a wrapper page per video; the renderer iframes the wrapper, which
// iframes the nocookie player with the matching `origin` param.
let embedOrigin = "";
const YOUTUBE_EMBED_PLAYER_JS = `(() => {
  const frame = document.getElementById("yt");
  if (!frame) return;
  const videoId = frame.dataset.videoId || "";
  const end = Number(frame.dataset.end || 0);
  let lastState = null;
  let endedSent = false;
  const post = (payload) => { try { window.parent.postMessage({ type: "baseless-youtube", videoId, ...payload }, "*"); } catch {} };
  const send = (func, args = []) => { try { frame.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args }), "*"); } catch {} };
  const listen = () => { try { frame.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: 1 }), "*"); } catch {} };
  const autoplay = frame.dataset.autoplay === "1";
  const control = () => {
    listen();
    if (autoplay) {
      send("unMute");
      send("playVideo");
      try { const v = frame.contentWindow?.document?.querySelector("video"); if (v) { v.muted = false; v.play?.()?.catch?.(() => {}); } } catch {}
    }
  };
  frame.addEventListener("load", () => { control(); for (const ms of [300, 800, 1500, 3000]) setTimeout(control, ms); });
  window.addEventListener("message", (ev) => {
    if (ev.source !== frame.contentWindow) return;
    let data = ev.data;
    if (typeof data === "string") { try { data = JSON.parse(data); } catch { return; } }
    if (!data || typeof data !== "object") return;
    const info = data.info || {};
    const state = data.event === "infoDelivery" && typeof info.playerState === "number"
      ? info.playerState
      : (data.event === "onStateChange" && typeof data.info === "number" ? data.info : null);
    if (state === null) return;
    const currentTime = typeof info.currentTime === "number" ? info.currentTime : undefined;
    if (state !== lastState) { lastState = state; post({ event: "state", state, currentTime, duration: info.duration }); }
    const hitEnd = state === 1 && end > 0 && currentTime != null && currentTime >= end - 0.2;
    if ((state === 0 || hitEnd) && !endedSent) {
      endedSent = true;
      post({ event: "ended", state: 0, currentTime, duration: info.duration });
    }
  });
})();`;
function startEmbedHost() {
  return new Promise((resolve) => {
    const server = createServer((req, res) => {
      try {
        const hostHdr = req.headers.host || "";
        if (req.method !== "GET" || hostHdr !== new URL(embedOrigin).host) { res.writeHead(404).end(); return; }
        const u = new URL(req.url || "/", embedOrigin);
        if (u.pathname === "/youtube/player.js") {
          res.writeHead(200, { "content-type": "application/javascript; charset=utf-8", "content-security-policy": "default-src 'none'" });
          res.end(YOUTUBE_EMBED_PLAYER_JS);
          return;
        }
        const m = /^\/youtube\/([A-Za-z0-9_-]{11})$/.exec(u.pathname);
        if (!m) { res.writeHead(404).end(); return; }
        const player = new URL(`/embed/${m[1]}`, "https://www.youtube-nocookie.com");
        for (const k of ["rel", "start", "end"]) { const v = u.searchParams.get(k); if (v && /^\d+$/.test(v)) player.searchParams.set(k, v); }
        // Quiz embeds hide controls/title/related chrome and start playing on
        // their own. Mute is applied by the embed API in player.js.
        if (u.searchParams.get("autoplay") === "1") {
          player.searchParams.set("autoplay", "1");
          player.searchParams.set("mute", "1");
          player.searchParams.set("controls", "0");
          player.searchParams.set("modestbranding", "1");
          player.searchParams.set("rel", "0");
          player.searchParams.set("showinfo", "0");
          player.searchParams.set("iv_load_policy", "3");
          player.searchParams.set("disablekb", "1");
          player.searchParams.set("fs", "0");
          player.searchParams.set("cc_load_policy", "0");
        }
        if (player.searchParams.has("end") && player.searchParams.has("start") && Number(player.searchParams.get("end")) <= Number(player.searchParams.get("start"))) {
          player.searchParams.delete("end");
        }
        player.searchParams.set("enablejsapi", "1");
        player.searchParams.set("playsinline", "1");
        player.searchParams.set("origin", embedOrigin);
        const endAttr = player.searchParams.get("end") || "";
        const autoplayAttr = player.searchParams.get("autoplay") === "1" ? "1" : "";
        const allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen";
        const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="referrer" content="strict-origin-when-cross-origin"><style>html,body{margin:0;width:100%;height:100%;background:#000;overflow:hidden}iframe{margin:0;width:100%;height:100%;border:0;display:block;background:#000}</style></head><body><iframe id="yt" data-video-id="${m[1]}" data-end="${endAttr}" data-autoplay="${autoplayAttr}" src="${player.toString().replaceAll("&", "&amp;")}" allow="${allow}" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" title="YouTube embed"></iframe><script src="/youtube/player.js"></script></body></html>`;
        res.writeHead(200, { "content-type": "text/html; charset=utf-8", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'self'; frame-src https://www.youtube-nocookie.com" });
        res.end(html);
      } catch { res.writeHead(404).end(); }
    });
    server.on("error", () => resolve(null));
    server.listen(0, "127.0.0.1", () => {
      const port = server.address().port;
      // YouTube rejects the 127.0.0.1 host as an embed origin ("This video is
      // unavailable"); `localhost` is accepted by the player and still loops
      // back to the same 127.0.0.1 listener above.
      embedOrigin = `http://localhost:${port}`;
      resolve(embedOrigin);
    });
  });
}
let win;
let core;
let currentRoot = null;
let webServer = null;
let workspaceWatcher = null;
let gitWorkerActive = 0;
let workspaceWatchSuppressUntil = 0;
let windowPagePresence = new Map(); // BrowserWindow id -> open page ids
let slidesPresenterWindow = null; // second-screen presenter window
let slidesPresenterOwner = null; // webContents of the main slide window
let slidesPresenterState = null; // last state pushed from the main slide window

function broadcastWindowPresence() {
  if (!app?.isReady?.()) return;
  for (const w of BrowserWindow.getAllWindows()) {
    if (w.isDestroyed?.()) continue;
    w.webContents.send("window:other-pages", { pages: otherWindowPages(windowPagePresence, w.id) });
  }
}
let currentMigrations = null;

function dataDir() {
  return join(app.getPath("userData"), "baseless");
}

// Diagnostics log (warnings and errors only, 30-day retention). Created lazily
// once Electron's userData path is available.
let appLogs = null;
function logsDirPath() {
  return join(dataDir(), "logs");
}
function getLogs() {
  if (!appLogs) {
    appLogs = createLogWriter(logsDirPath(), {
      appVersion,
      platform: process.platform,
      workspace: () => currentRoot || "",
    });
  }
  return appLogs;
}
function logWarn(source, message, extra = {}) {
  try { return getLogs().write("warn", source, message, extra); } catch { return null; }
}
function logError(source, message, extra = {}) {
  try { return getLogs().write("error", source, message, extra); } catch { return null; }
}
function logFromError(source, err, extra = {}) {
  const message = String((err && err.message) || err || "Unknown error");
  const stack = err && err.stack ? String(err.stack) : "";
  return logError(source, message, { ...extra, ...(stack ? { stack } : {}) });
}
process.on("uncaughtException", (err) => { logFromError("main", err, { context: "uncaughtException" }); });
process.on("unhandledRejection", (reason) => {
  logFromError("main", reason instanceof Error ? reason : new Error(String(reason)), { context: "unhandledRejection" });
});

let uiPrefs = null;
function uiPrefsFile() {
  return join(dataDir(), "ui-prefs.json");
}
function getUiPrefs() {
  if (!uiPrefs) uiPrefs = readUiPrefs(uiPrefsFile());
  return uiPrefs;
}
function defaultAuthorName(env = process.env) {
  const candidates = [env.BASELESS_AUTHOR, env.USER, env.USERNAME];
  for (const c of candidates) { if (typeof c === "string" && c.trim()) return c.trim(); }
  return "local";
}
function windowForEvent(e) {
  const fromEvent = e && e.sender ? BrowserWindow.fromWebContents(e.sender) : null;
  const w = fromEvent && !fromEvent.isDestroyed() ? fromEvent : win;
  return w && !w.isDestroyed() ? w : null;
}
function uiPrefsInfo(targetWindow = null) {
  const prefs = getUiPrefs();
  const active = !!(targetWindow && targetWindow.__customTopBar === true);
  return {
    ...prefs,
    defaultAuthor: defaultAuthorName(),
    canHideAppMenu: process.platform !== "darwin",
    windowControlsSide: (process.platform === "linux" || (process.platform === "darwin" && prefs.windowControlsStyle === "mac")) && prefs.windowControlsSide === "left" ? "left" : (process.platform === "darwin" ? null : "right"),
    windowControlsStyle: prefs.windowControlsStyle || "baseless",
    canChooseWindowControlsSide: process.platform === "linux",
    drawsWindowControls: process.platform !== "darwin" || prefs.windowControlsStyle === "mac",
    customTopBarActive: active,
    customTopBarRestartRequired: prefs.customTopBar !== active,
  };
}
function persistUiPrefs(patch, sourceWindow = null) {
  uiPrefs = writeUiPrefs(uiPrefsFile(), patch);
  if (uiPrefs.webServerEnabled !== true) { try { webServer?.stop("app-gate-disabled"); } catch { /* ignore */ } }
  if (core) core.request("set_author", { name: uiPrefs.author || "" }).catch(() => {});
  for (const w of BrowserWindow.getAllWindows()) {
    if (typeof w.isDestroyed === "function" && w.isDestroyed()) continue;
    applyMenuBarVisibility(w, uiPrefs);
    w.webContents.send("ui:prefs-changed", uiPrefsInfo(w));
  }
  return uiPrefsInfo(sourceWindow);
}
function toggleAppMenuBar() {
  if (process.platform === "darwin") return;
  persistUiPrefs(toggleAppMenuPrefs(getUiPrefs()));
}

// ---- Optional Omarchy desktop theme following (Linux) --------------------
let omarchyThemeCache = null;
let omarchyThemeWatcher = null;
let omarchyFileWatcher = null;
let omarchyThemeWatchTimer = null;
function omarchyThemeDir() {
  return process.env.BASELESS_OMARCHY_DIR || join(app.getPath("home"), ".local", "state", "omarchy", "current", "theme");
}
function readOmarchyThemeInfo() {
  const dir = omarchyThemeDir();
  const colorsPath = join(dir, "colors.toml");
  if (!existsSync(colorsPath)) return { available: false };
  try {
    const colors = parseOmarchyColors(readFileSync(colorsPath, "utf8"));
    const schemes = omarchyThemeSchemes(colors);
    if (!schemes) return { available: false };
    let name = "";
    try { name = readFileSync(join(dir, "..", "theme.name"), "utf8").trim(); } catch { /* optional */ }
    return { available: true, name, colors, general: schemes.general, code: schemes.code };
  } catch {
    return { available: false };
  }
}
function broadcastOmarchyTheme(info) {
  for (const w of BrowserWindow.getAllWindows()) {
    if (typeof w.isDestroyed === "function" && w.isDestroyed()) continue;
    w.webContents.send("omarchy:theme-changed", info);
  }
}
function refreshOmarchyThemeInfo({ broadcast = true } = {}) {
  const next = readOmarchyThemeInfo();
  const changed = JSON.stringify(next) !== JSON.stringify(omarchyThemeCache);
  omarchyThemeCache = next;
  if (broadcast && changed) broadcastOmarchyTheme(next);
  return next;
}
function scheduleOmarchyThemeRefresh({ rearm = false } = {}) {
  clearTimeout(omarchyThemeWatchTimer);
  omarchyThemeWatchTimer = setTimeout(() => {
    refreshOmarchyThemeInfo();
    if (rearm) watchOmarchyThemeDir(true);
  }, 120);
}
function watchOmarchyThemeDir(force = false) {
  const dir = omarchyThemeDir();
  if (!force && omarchyFileWatcher) return;
  try { omarchyFileWatcher?.close(); } catch { /* ignore */ }
  omarchyFileWatcher = null;
  if (!existsSync(dir)) return;
  try {
    omarchyFileWatcher = watch(dir, { persistent: false }, (_event, filename) => {
      const name = filename ? String(filename) : "";
      if (name && !name.startsWith("colors")) return;
      scheduleOmarchyThemeRefresh();
    });
    omarchyFileWatcher.on("error", () => {
      try { omarchyFileWatcher?.close(); } catch { /* ignore */ }
      omarchyFileWatcher = null;
    });
  } catch {
    omarchyFileWatcher = null;
  }
}
function startOmarchyThemeWatch() {
  if (!omarchyThemeWatcher) {
    const parent = dirname(omarchyThemeDir());
    if (existsSync(parent)) {
      try {
        omarchyThemeWatcher = watch(parent, { persistent: false }, (_event, filename) => {
          const name = filename ? String(filename) : "";
          if (name && !name.startsWith("theme")) return;
          scheduleOmarchyThemeRefresh({ rearm: true });
        });
        omarchyThemeWatcher.on("error", () => {
          try { omarchyThemeWatcher?.close(); } catch { /* ignore */ }
          omarchyThemeWatcher = null;
        });
      } catch {
        omarchyThemeWatcher = null;
      }
    }
  }
  watchOmarchyThemeDir();
}

// ---- Optional AI assistant (off by default, key kept in main process) ----
let aiPrefsCache = null;
let claudeCliCache = null;
function aiPrefsFile() {
  return join(dataDir(), "ai-prefs.json");
}
function aiClientMemoryFile() {
  return join(dataDir(), "ai-client-memory.md");
}
function protectSecret(text) {
  const value = String(text || "");
  if (!value) return "";
  try {
    if (safeStorage && typeof safeStorage.isEncryptionAvailable === "function" && safeStorage.isEncryptionAvailable()) {
      return "enc:" + safeStorage.encryptString(value).toString("base64");
    }
  } catch { /* fall back to local encoding */ }
  return "plain:" + Buffer.from(value, "utf8").toString("base64");
}
function unprotectSecret(stored) {
  const s = String(stored || "");
  if (!s) return "";
  try {
    if (s.startsWith("enc:")) {
      if (!safeStorage || !safeStorage.isEncryptionAvailable?.()) return "";
      return safeStorage.decryptString(Buffer.from(s.slice(4), "base64"));
    }
    if (s.startsWith("plain:")) return Buffer.from(s.slice(6), "base64").toString("utf8");
  } catch { return ""; }
  return s;
}
function getAiPrefs() {
  if (!aiPrefsCache) aiPrefsCache = readAiPrefs(aiPrefsFile(), { unprotect: unprotectSecret });
  return aiPrefsCache;
}
function aiHasClaudeCli() {
  if (claudeCliCache == null) claudeCliCache = claudeCliAvailable();
  return claudeCliCache;
}
function aiPrefsInfo() {
  const prefs = getAiPrefs();
  return {
    ...publicAiPrefs(prefs),
    capabilities: aiModelCapabilities(prefs),
    claudeCliAvailable: aiHasClaudeCli(),
    providers: AI_PROVIDERS.map((p) => ({ ...p })),
  };
}
function persistAiPrefs(patch) {
  const next = mergeAiPrefs(getAiPrefs(), patch || {});
  if (next.enabled) {
    const check = validateAiConfig(next, { claudeCliAvailable: aiHasClaudeCli() });
    if (!check.ok) return { ok: false, error: check.error || "AI configuration is incomplete." };
  }
  aiPrefsCache = writeAiPrefs(aiPrefsFile(), next, { protect: protectSecret });
  return { ok: true, prefs: aiPrefsInfo() };
}
function aiWorkspacePayload() {
  if (!currentRoot) throw new Error("no workspace open");
  const meta = readWorkspaceMeta(currentRoot);
  return { ...readWorkspaceAi(currentRoot), clientMemory: readClientMemory(aiClientMemoryFile()), readonly: meta.readonly };
}

let zoomFactor = null;
function getZoomFactor() {
  if (zoomFactor == null) zoomFactor = readZoomFactor(join(dataDir(), "zoom.json"));
  return zoomFactor;
}
function setZoomFactor(factor) {
  zoomFactor = writeZoomFactor(join(dataDir(), "zoom.json"), factor);
  for (const w of BrowserWindow.getAllWindows()) {
    if (!w.isDestroyed()) w.webContents.setZoomFactor(zoomFactor);
  }
}
function zoomBy(action) {
  setZoomFactor(nextZoomFactor(getZoomFactor(), action));
}

const appVersion = (() => {
  try { return JSON.parse(readFileSync(join(appDir, "package.json"), "utf8")).version || "0.0.0"; } catch { return "0.0.0"; }
})();

/** Where the bundled guide workspace source lives (dev repo copy or packaged extraResource). */
function guideSourceDir() {
  const packaged = join(process.resourcesPath || "", "guide");
  if (existsSync(join(packaged, "workspace.json"))) return packaged;
  return join(appDir, "docs", "guide");
}

/** Installed writable copy of the bundled guide (readonly via workspace.json). */
function guideDestDir() {
  return join(app.getPath("userData"), "guide");
}

function ensureGuide() {
  try {
    return syncGuide(guideSourceDir(), guideDestDir(), appVersion);
  } catch {
    return { updated: false, version: null };
  }
}

/** Workspace meta read from <root>/workspace.json (name/readonly/version). */
function recentsFile() {
  return join(app.getPath("userData"), "baseless", "recent-workspaces.json");
}
function activeWorkspaceFile() {
  return join(app.getPath("userData"), "baseless", "active-workspace.json");
}

/** Check a workspace root directly with a throwaway core-independent read. */
function simpleCheck(root) {
  if (!existsSync(root)) return { exists: false, broken: true, reason: "folder does not exist" };
  const p = join(root, "workspace.json");
  if (!existsSync(p)) return { exists: true, broken: false, reason: null };
  let v;
  try { v = JSON.parse(readFileSync(p, "utf8")); } catch { return { exists: true, broken: true, reason: "workspace.json is not valid JSON" }; }
  if (!v || typeof v !== "object" || Array.isArray(v)) return { exists: true, broken: true, reason: "workspace.json is not an object" };
  const lc = typeof v.last_client === "string" ? v.last_client : null;
  if (lc && cmpVersions(lc, appVersion) > 0) return { exists: true, broken: true, reason: `workspace needs a newer app version (last used by ${lc}, this app is ${appVersion})` };
  return { exists: true, broken: false, reason: null };
}

/** Dotted numeric version compare (a > b => 1). */
function cmpVersions(a, b) {
  const pa = String(a).replace(/^v/, "").split(".").map((x) => parseInt(x, 10) || 0);
  const pb = String(b).replace(/^v/, "").split(".").map((x) => parseInt(x, 10) || 0);
  const n = Math.max(pa.length, pb.length);
  for (let i = 0; i < n; i++) {
    const x = pa[i] || 0, y = pb[i] || 0;
    if (x !== y) return x > y ? 1 : -1;
  }
  return 0;
}

function readWorkspaceMeta(root) {
  try {
    const v = JSON.parse(readFileSync(join(root, "workspace.json"), "utf8"));
    return {
      name: typeof v.name === "string" && v.name.trim() ? v.name : basename(root),
      readonly: v.readonly === true,
      version: v.version || null,
      schema_version: Number.isInteger(v.schema_version) ? v.schema_version : 0,
      last_client: typeof v.last_client === "string" ? v.last_client : null,
      allow_mcp: v.allow_mcp !== false,
      allow_mcp_writes: v.allow_mcp_writes === true,
      allow_web: v.allow_web === true,
      allow_web_writes: v.allow_web === true && v.allow_web_writes === true,
      icon: typeof v.icon === "string" && v.icon ? v.icon : null,
      icon_color: typeof v.icon_color === "string" && v.icon_color ? v.icon_color : null,
      icon_image: typeof v.icon_image === "string" && v.icon_image ? v.icon_image : null,
      sections: Array.isArray(v.sections) ? v.sections.filter((x) => x && typeof x.id === "string" && x.id && typeof x.name === "string" && x.name).map((x) => ({ id: x.id, name: x.name })) : [],
      regional: v.regional && typeof v.regional === "object" ? v.regional : null,
      content: v.content && typeof v.content === "object" && !Array.isArray(v.content) ? v.content : null,
      media: { exclude_from_git: !!(v.media && typeof v.media === "object" && v.media.exclude_from_git === true) },
      home: v.home && typeof v.home === "object" && !Array.isArray(v.home) ? v.home : null,
    };
  } catch {
    return { name: basename(root), readonly: false, version: null, schema_version: 0, last_client: null, allow_mcp: true, allow_mcp_writes: false, allow_web: false, allow_web_writes: false, icon: null, icon_color: null, icon_image: null, sections: [], content: null, media: { exclude_from_git: false }, home: null };
  }
}

function workspaceInfo(root = currentRoot) {
  const meta = readWorkspaceMeta(root);
  return { root, defaultRoot: join(dataDir(), "workspace"), name: meta.name, readonly: meta.readonly, version: meta.version, schemaVersion: meta.schema_version, lastClient: meta.last_client, allowMcp: meta.allow_mcp !== false, allowMcpWrites: meta.allow_mcp_writes === true, allowWeb: meta.allow_web === true, allowWebWrites: meta.allow_web_writes === true, migrations: currentMigrations, icon: meta.icon, icon_color: meta.icon_color, icon_image: meta.icon_image, sections: meta.sections || [], regional: meta.regional || null, content: meta.content || null, media: meta.media || { exclude_from_git: false }, home: meta.home || null, appVersion, guideRoot: guideDestDir() };
}

/** Ask the core for this workspace's migration status (cached for workspaceInfo). */
async function refreshMigrationStatus() {
  if (!core || !currentRoot) { currentMigrations = null; return null; }
  try {
    currentMigrations = await core.request("workspace_migrations", {});
  } catch {
    currentMigrations = null;
  }
  return currentMigrations;
}

function startWorkspaceWatch(root) {
  try { workspaceWatcher?.close?.(); } catch { /* ignore */ }
  workspaceWatcher = null;
  if (!root) return;
  workspaceWatcher = watchWorkspaceChanges(root, (rel) => {
    if (gitWorkerActive > 0 || Date.now() < workspaceWatchSuppressUntil) return;
    for (const w of BrowserWindow.getAllWindows()) {
      if (!w.isDestroyed?.()) {
        w.webContents.send("git:local-change", { path: rel });
        w.webContents.send("workspace:file-changed", { path: rel });
      }
    }
  }, { debounceMs: 1200 });
}

async function openRoot(root, { fresh = false, remember = true } = {}) {
  try { webServer?.stop("workspace-switch"); } catch { /* ignore */ }
  const brandNew = fresh || (!existsSync(join(root, "workspace.json")) && !existsSync(join(root, "docs")) && !existsSync(join(root, "log")));
  mkdirSync(root, { recursive: true });
  // One index per workspace: the index is derived from that workspace's own
  // files, so sharing one across workspaces leaks stale rows between them.
  const index = workspaceIndexPath(root);
  mkdirSync(join(root, "local"), { recursive: true });
  core?.stop();
  core = new CoreClient({
    root, index, bin: resolveCoreBin(appDir, app.isPackaged),
    onLog: (line) => { logWarn("core", line.message); },
  }).start();
  currentRoot = root;
  startWorkspaceWatch(root);
  currentMigrations = null;
  await core.request("set_author", { name: getUiPrefs().author || "" }).catch(() => {});
  if (brandNew) {
    // A brand-new workspace already matches the latest format; stamp it so
    // the migration warning does not fire on an empty workspace.
    try { await core.request("workspace_migrate", { fresh: true }); } catch { /* best effort */ }
  }
  await refreshMigrationStatus();
  // Record the client version in workspace.json (unless the workspace is
  // read-only: the guide copy must stay untouched) and remember it as recent.
  // Do not stamp last_client while migrations await confirmation: cancelling
  // must leave the workspace openable by the older app version.
  try {
    const meta = readWorkspaceMeta(root);
    const pending = Array.isArray(currentMigrations?.pending) ? currentMigrations.pending.length : 0;
    // Git workspaces keep workspace.json clean: per-client version noise would
    // make every open dirty the working tree and conflict across devices.
    if (!meta.readonly && pending === 0 && !isGitRepo(root)) await core.request("workspace_touch_client", { appVersion }).catch(() => {});
    touchRecent(recentsFile(), { root, name: meta.name, icon: meta.icon, iconColor: meta.icon_color, iconImage: meta.icon_image });
    if (remember) writeActiveWorkspace(activeWorkspaceFile(), root);
  } catch { /* best effort */ }
}

// ---- In-app update check (GitHub Releases) --------------------------------
// One check per app launch (silent, non-blocking, short timeout); the latest
// result is cached and pushed to the renderer so Settings → About can show a
// quiet "Update to X.Y.Z" button. Download fetches the platform asset, checks
// its SHA-256 against the release SHA256SUMS.txt, then reveals it.
let updateResult = null;
let updateInFlight = null;
let lastUpdateDownload = null; // { path, sha256 } of the last verified update download
let lastUpdateApplied = false; // macOS bundle already replaced by this download

async function runUpdateCheck() {
  if (updateInFlight) return updateInFlight;
  updateInFlight = (async () => {
    try {
      const r = await checkGithubRelease({ current: appVersion });
      updateResult = r;
      if (r && r.ok && r.newer && win && !win.isDestroyed()) {
        const name = platformAssetName(process.platform, r.latest, process.arch);
        const asset = (r.assets || []).find((a) => a && a.name === name) || null;
        for (const w of BrowserWindow.getAllWindows()) {
          if (w && !w.isDestroyed()) w.webContents.send("updates:available", {
            current: r.current, latest: r.latest, newer: true, url: r.url, notes: r.notes || "",
            asset: updateAssetInfo(r),
          });
        }
      }
      return r;
    } finally {
      updateInFlight = null;
    }
  })();
  return updateInFlight;
}

const UPDATE_CHECK_INTERVAL_MS = 2 * 60 * 60 * 1000;
let updateCheckTimer = null;
function scheduleUpdateCheck() {
  if (updateCheckTimer) clearTimeout(updateCheckTimer);
  updateCheckTimer = setTimeout(async () => {
    await runUpdateCheck().catch(() => {});
    scheduleUpdateCheck();
  }, UPDATE_CHECK_INTERVAL_MS);
}

function updateAssetInfo(info) {
  const name = platformAssetName(process.platform, info.latest, process.arch);
  if (!name) return null;
  const asset = (info.assets || []).find((a) => a && a.name === name);
  if (!asset || !/^https:\/\//i.test(asset.browser_download_url || "")) return null;
  return { name, url: asset.browser_download_url };
}

/** fetch with a timeout (ms); returns a Response or throws. */
async function fetchWithTimeout(url, { timeoutMs = 15000, headers = {} } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { headers, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** Fetch SHA256SUMS.txt for a release and return the expected hash for `assetName`. */
async function expectedChecksumFor(info, assetName) {
  const sumsAsset = (info.assets || []).find((a) => a && a.name === "SHA256SUMS.txt" && /^https:\/\//i.test(a.browser_download_url || ""));
  if (!sumsAsset) return { ok: false, error: "release has no SHA256SUMS.txt" };
  try {
    const res = await fetchWithTimeout(sumsAsset.browser_download_url, { timeoutMs: 15000, headers: { "user-agent": `Baseless/${appVersion} (update check)` } });
    if (!res.ok) return { ok: false, error: `SHA256SUMS.txt HTTP ${res.status}` };
    const expected = checksumForAsset(await res.text(), assetName);
    if (!expected) return { ok: false, error: "checksum missing for this platform build" };
    return { ok: true, expected };
  } catch (e) {
    return { ok: false, error: e && e.name === "AbortError" ? "could not fetch SHA256SUMS.txt (timeout)" : String((e && e.message) || e) };
  }
}

function updateDownloadDir() {
  return join(app.getPath("downloads"), "baseless-update");
}

/** Stream the asset to a .partial file while hashing it; only rename into
 *  place when the SHA-256 matches. Never hold the whole installer in RAM and
 *  never leave a partial file under the final name. */
async function downloadUpdate(info, onProgress = null) {
  const report = (loaded, total) => {
    if (!onProgress) return;
    try { onProgress({ loaded, total, percent: updatePercent(loaded, total) }); } catch { /* ignore */ }
  };
  const asset = updateAssetInfo(info);
  if (!asset) return { ok: false, error: "no build available for this platform" };
  const sum = await expectedChecksumFor(info, asset.name);
  if (!sum.ok) return sum;
  const dir = updateDownloadDir();
  mkdirSync(dir, { recursive: true });
  const filePath = join(dir, asset.name);
  const partial = `${filePath}.partial`;
  let out = null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10 * 60 * 1000);
  try {
    const res = await fetch(asset.url, { signal: ctrl.signal, headers: { "user-agent": `Baseless/${appVersion} (update download)` } });
    if (!res.ok) return { ok: false, error: `download HTTP ${res.status}` };
    const len = Number(res.headers.get("content-length") || 0);
    if (len > 600 * 1024 * 1024) return { ok: false, error: "download too large" };
    const hash = createHash("sha256");
    out = createWriteStream(partial);
    const nodeStream = Readable.fromWeb(res.body);
    let loaded = 0;
    let lastReport = 0;
    report(0, len);
    for await (const chunk of nodeStream) {
      hash.update(chunk);
      loaded += chunk.length;
      if (!out.write(chunk)) await once(out, "drain");
      const now = Date.now();
      if (now - lastReport >= 100 || (len > 0 && loaded >= len)) {
        report(loaded, len);
        lastReport = now;
      }
    }
    await new Promise((resolve, reject) => out.end((err) => (err ? reject(err) : resolve())));
    out = null;
    report(loaded, len || loaded);
    if (!verifyChecksum(hash.digest("hex"), sum.expected)) {
      try { unlinkSync(partial); } catch { /* ignore */ }
      return { ok: false, error: "checksum mismatch — download discarded" };
    }
    renameSync(partial, filePath);
    return { ok: true, path: filePath, sha256: sum.expected };
  } catch (e) {
    try { unlinkSync(partial); } catch { /* ignore */ }
    return { ok: false, error: e && e.name === "AbortError" ? "download timed out" : String((e && e.message) || e) };
  } finally {
    clearTimeout(timer);
    try { out?.destroy(); } catch { /* ignore */ }
  }
}

let cascade = 0; // cascading offset counter for new windows

/** Bounds for a new window: offset (cascaded) from the window that opened it,
 *  clamped to the display work area so it never lands off-screen. */
function offsetBounds(fromWindow) {
  const WIDTH = 1200;
  const HEIGHT = 820;
  const STEP = 32;
  const anchor = fromWindow && !fromWindow.isDestroyed() ? fromWindow.getBounds() : null;
  const area = screen.getDisplayMatching(anchor || screen.getPrimaryDisplay().workArea).workArea;
  cascade = (cascade + 1) % 8; // cycle within 8 steps
  const base = anchor || { x: Math.round(area.x + (area.width - WIDTH) / 2), y: Math.round(area.y + (area.height - HEIGHT) / 2) };
  let x = base.x + STEP * cascade;
  let y = base.y + STEP * cascade;
  // Keep the window inside the work area.
  if (x + WIDTH > area.x + area.width) x = Math.max(area.x, area.x + area.width - WIDTH);
  if (y + HEIGHT > area.y + area.height) y = Math.max(area.y, area.y + area.height - HEIGHT);
  return { x: Math.round(x), y: Math.round(y), width: WIDTH, height: HEIGHT };
}

function createWindow(openTarget, fromWindow) {
  const bounds = fromWindow ? offsetBounds(fromWindow) : {};
  const prefs = getUiPrefs();
  const customTopBar = prefs.customTopBar === true;
  win = new BrowserWindow({
    width: 1200,
    height: 820,
    ...bounds,
    backgroundColor: "#12141a",
    title: "Baseless",
    icon: join(appDir, "electron", "assets", process.platform === "win32" ? "icon.ico" : "icon.png"),
    ...customTopBarWindowOptions(prefs, process.platform),
    webPreferences: {
      preload: join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  win.__customTopBar = customTopBar;
  applyMenuBarVisibility(win, prefs);
  win.webContents.on("context-menu", (_event, params) => {
    const template = editContextMenuTemplate(params);
    if (!template) return;
    Menu.buildFromTemplate(template).popup({ window: win });
  });
  win.webContents.on("render-process-gone", (_event, details) => {
    logError("renderer", `Renderer process gone (${(details && details.reason) || "unknown"})`, { context: { exitCode: details && details.exitCode } });
  });
  win.webContents.on("unresponsive", () => { logWarn("renderer", "Window became unresponsive"); });
  win.webContents.on("did-fail-load", (_event, code, desc, url) => {
    if (!url || url.startsWith("devtools://")) return;
    logWarn("renderer", `Failed to load ${url} (${code} ${desc || ""})`.trim());
  });
  const thisWin = win;
  const applyZoom = () => {
    if (!thisWin.isDestroyed()) thisWin.webContents.setZoomFactor(getZoomFactor());
  };
  applyZoom();
  win.webContents.on("did-finish-load", applyZoom);
  const sendWindowMaximized = () => {
    if (!thisWin.isDestroyed()) thisWin.webContents.send("window:maximized", thisWin.isMaximized());
  };
  win.on("maximize", sendWindowMaximized);
  win.on("unmaximize", sendWindowMaximized);
  win.on("enter-full-screen", sendWindowMaximized);
  win.on("leave-full-screen", sendWindowMaximized);
  win.webContents.on("before-input-event", (event, input) => {
    const action = zoomAction(input);
    if (!action) return;
    event.preventDefault();
    zoomBy(action);
  });
  thisWin.on("closed", () => {
    windowPagePresence = removeWindowPresence(windowPagePresence, thisWin.id);
    broadcastWindowPresence();
  });
  const hash = openTarget ? `#open=${encodeURIComponent(openTarget.kind)}:${encodeURIComponent(openTarget.id)}` : "";
  win.loadFile(join(__dirname, "renderer", "index.html"), hash ? { hash } : undefined);
  // Never navigate the app window to a dropped file/URL.
  win.webContents.on("will-navigate", (e, url) => {
    if (!url.startsWith("file://" + join(__dirname, "renderer"))) e.preventDefault();
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  return win;
}

// Dev mode (launcher passes --watch-dev): reload the window when renderer or
// preload files change, so the running app stays current without a restart.
function startRendererWatcher() {
  const reload = debounce(() => {
    for (const w of BrowserWindow.getAllWindows()) {
      if (!w.isDestroyed()) w.webContents.reloadIgnoringCache();
    }
  }, 150);
  const targets = [join(__dirname, "renderer"), join(__dirname, "preload.cjs")];
  for (const p of targets) {
    try {
      watch(p, { recursive: true }, reload).on("error", () => {});
    } catch {
      try { watch(p, reload).on("error", () => {}); } catch { /* ignore */ }
    }
  }
}

function debounce(fn, ms) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

app.whenReady().then(async () => {
  ensureGuide();
  omarchyThemeCache = readOmarchyThemeInfo();
  startOmarchyThemeWatch();
  const defaultRoot = join(dataDir(), "workspace");
  const startRoot = startupWorkspaceRoot({
    envRoot: process.env.BASELESS_ROOT || "",
    activeFile: activeWorkspaceFile(),
    defaultRoot,
    check: simpleCheck,
  });
  try {
    await openRoot(startRoot, { remember: false });
  } catch (e) {
    try {
      dialog.showErrorBox("Baseless could not start", String((e && e.message) || e));
    } catch { /* best effort */ }
  }
  // Startup update check: silent, non-blocking; result is pushed to the
  // renderer (Settings → About) when newer — it never steals focus. Repeat
  // every two hours while the app stays open.
  runUpdateCheck().catch(() => {});
  scheduleUpdateCheck();

  startEmbedHost();
  ipcMain.handle("links:embed-origin", () => embedOrigin);
  webServer = createWebShareServer({
    core: { request: (cmd, args) => core.request(cmd, args) },
    getRoot: () => currentRoot,
    configFile: join(dataDir(), "web-server.json"),
    onChange: (st) => {
      for (const w of BrowserWindow.getAllWindows()) {
        if (typeof w.isDestroyed === "function" && w.isDestroyed()) continue;
        w.webContents.send("web:state-changed", st);
      }
    },
  });
  const webFirewallStatus = () => {
    const st = webServer.getState();
    if (!st.running || !st.bindAddress) return { tool: "none", enabled: false, port: st.port || 47860, interfaceName: "", needsAllow: false, canAllow: false };
    const net = networkInfoForAddress(st.bindAddress);
    return detectFirewallStatus({ platform: process.platform, port: st.port, interfaceName: net.interfaceName });
  };
  const webInfo = async () => {
    const info = workspaceInfo();
    const st = webServer.getState();
    const cfg = webServer.getConfig();
    return {
      ok: true,
      enabled: getUiPrefs().webServerEnabled === true,
      allowWeb: info.allowWeb === true,
      allowWebWrites: info.allowWebWrites === true,
      addresses: Object.entries(networkInterfaces()).flatMap(([name, list]) => (list || []).filter((a) => a && !a.internal && a.family === "IPv4").map((a) => ({ name, address: a.address }))),
      port: cfg.port, configurePort: cfg.port, passwordSet: st.passwordSet,
      firewall: webFirewallStatus(),
      state: st,
    };
  };
  ipcMain.handle("web:info", () => webInfo());
  ipcMain.handle("web:set-password", (_e, password) => {
    try { webServer.setPassword(password === undefined ? "" : password); return { ok: true, info: webServer.getState() }; }
    catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
  });
  ipcMain.handle("web:start", async (_e, opts = {}) => {
    try {
      const info = await webInfo();
      if (!info.enabled) return { ok: false, error: "Enable Web sharing in Settings → Application first" };
      if (!info.allowWeb) return { ok: false, error: "Enable Allow LAN web sharing in Workspace settings first" };
      if (opts && typeof opts.password === "string" && opts.password) webServer.setPassword(opts.password);
      const st = await webServer.start({ bindAddress: opts.bindAddress, port: opts.port != null ? Number(opts.port) : info.port });
      return { ok: true, state: st };
    } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
  });
  ipcMain.handle("web:stop", () => { try { webServer.stop("user"); return { ok: true, state: webServer.getState() }; } catch (e) { return { ok: false, error: String((e && e.message) || e) }; } });
  ipcMain.handle("web:add-share", async (_e, opts = {}) => {
    try { return { ok: true, share: await webServer.addShare(opts) }; }
    catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
  });
  ipcMain.handle("web:remove-share", (_e, token) => ({ ok: webServer.removeShare(token), state: webServer.getState() }));
  ipcMain.handle("web:set-workspace-share", async (_e, token, patch) => {
    try {
      const share = await webServer.setWorkspaceShare(token, patch || {});
      if (!share) return { ok: false, error: "workspace share not found" };
      return { ok: true, share, state: webServer.getState() };
    } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
  });
  ipcMain.handle("web:set-item-permission", (_e, token, id, permission) => {
    try {
      const share = webServer.setItemPermission(token, id, permission);
      if (!share) return { ok: false, error: "workspace share not found" };
      return { ok: true, share, state: webServer.getState() };
    } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
  });
  ipcMain.handle("web:allow-firewall", async () => {
    try {
      const st = webServer.getState();
      if (!st.running || !st.bindAddress) return { ok: false, error: "Sharing is not running" };
      const net = networkInfoForAddress(st.bindAddress);
      const status = detectFirewallStatus({ platform: process.platform, port: st.port, interfaceName: net.interfaceName });
      if (!status.needsAllow) return { ok: true, status };
      if (!status.canAllow) return { ok: false, error: "No automatic firewall permission is needed on this system", status };
      const ufwPath = existsSync("/usr/sbin/ufw") ? "/usr/sbin/ufw" : "ufw";
      const cmd = firewallAllowCommand({ platform: process.platform, port: st.port, interfaceName: net.interfaceName, ufwPath });
      if (!cmd) return { ok: false, error: "No automatic firewall helper is available on this system", status };
      const result = await new Promise((resolve) => {
        let err = "";
        let child;
        try { child = spawn(cmd.command, cmd.args, { stdio: ["ignore", "pipe", "pipe"] }); }
        catch (e) { resolve({ code: -1, err: String((e && e.message) || e) }); return; }
        child.stderr?.on("data", (d) => { err += d.toString(); });
        child.stdout?.on("data", () => {});
        child.on("error", (e) => resolve({ code: -1, err: String((e && e.message) || e) }));
        child.on("exit", (code) => resolve({ code: code == null ? -1 : code, err }));
      });
      if (result.code !== 0) {
        const msg = /not authorized|polkit|dismiss|126|127/i.test(result.err)
          ? "Firewall permission was not granted"
          : (result.err.trim() || `Firewall command failed (${result.code})`);
        return { ok: false, error: msg, status };
      }
      return { ok: true, status: detectFirewallStatus({ platform: process.platform, port: st.port, interfaceName: net.interfaceName }) };
    } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
  });
  ipcMain.handle("quiz:room-state", (_e, token) => {
    try {
      const state = webServer.quizState(token, true);
      if (!state) return { ok: false, error: "quiz room not found" };
      return { ok: true, state: { ...state, firewall: webFirewallStatus() } };
    } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
  });
  ipcMain.handle("quiz:room-command", (_e, token, command, opts) => {
    try { return webServer.quizCommand(token, command, opts || {}); }
    catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
  });
  ipcMain.handle("core:request", async (_e, cmd, args) => {
    try {
      const result = await core.request(cmd, args);
      if (cmd === "workspace_set_web" && result && result.allow_web !== true) {
        try { webServer?.stop("workspace-gate-disabled"); } catch { /* ignore */ }
      }
      return { ok: true, result };
    } catch (e) {
      return { ok: false, error: String(e.message || e) };
    }
  });
  ipcMain.handle("window:open", (e, kind, id) => {
    const from = BrowserWindow.fromWebContents(e.sender) || win;
    const w = createWindow({ kind, id }, from);
    return { opened: true, id: w.id };
  });
  ipcMain.handle("window:set-pages", (e, pages) => {
    const w = BrowserWindow.fromWebContents(e.sender);
    if (!w) return { ok: false, pages: [] };
    windowPagePresence = updateWindowPresence(windowPagePresence, w.id, pages);
    broadcastWindowPresence();
    return { ok: true, pages: otherWindowPages(windowPagePresence, w.id) };
  });
  ipcMain.handle("slides:presenter-open", (e, info = {}) => {
    const owner = e.sender;
    const ownerWin = BrowserWindow.fromWebContents(owner) || win;
    if (slidesPresenterWindow && !slidesPresenterWindow.isDestroyed()) {
      slidesPresenterOwner = owner;
      if (slidesPresenterState) slidesPresenterWindow.webContents.send("slides:presenter-state", slidesPresenterState);
      slidesPresenterWindow.show();
      slidesPresenterWindow.focus();
      return { ok: true, reused: true, secondScreen: !!slidesPresenterWindow.__secondScreen };
    }
    const ownerDisplay = ownerWin && !ownerWin.isDestroyed() ? screen.getDisplayMatching(ownerWin.getBounds()) : screen.getPrimaryDisplay();
    const displays = screen.getAllDisplays();
    const placement = choosePresenterPlacement({
      displays: displays.map((d) => ({ id: d.id, label: d.label, workArea: d.workArea, bounds: d.bounds })),
      currentDisplayId: ownerDisplay.id,
    });
    const title = typeof info.title === "string" && info.title.trim() ? info.title.trim() : "Slides";
    const pw = new BrowserWindow({
      ...placement.bounds,
      minWidth: 640,
      minHeight: 420,
      backgroundColor: "#0b0f17",
      title: `Presenter — ${title}`,
      alwaysOnTop: placement.alwaysOnTop,
      show: false,
      webPreferences: {
        preload: join(__dirname, "presenter-preload.cjs"),
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    pw.__secondScreen = placement.secondScreen;
    pw.once("ready-to-show", () => { if (!pw.isDestroyed()) pw.show(); });
    pw.webContents.setWindowOpenHandler(({ url }) => {
      if (/^https?:/.test(url)) shell.openExternal(url);
      return { action: "deny" };
    });
    pw.webContents.on("will-navigate", (ev, url) => {
      if (!url.startsWith("file://" + join(__dirname, "renderer"))) ev.preventDefault();
    });
    pw.on("closed", () => {
      if (slidesPresenterWindow === pw) {
        slidesPresenterWindow = null;
        slidesPresenterOwner = null;
        slidesPresenterState = null;
      }
      if (!pw.__closedByOwner && !owner.isDestroyed()) owner.send("slides:presenter-closed");
    });
    owner.once("destroyed", () => { if (!pw.isDestroyed()) pw.close(); });
    slidesPresenterWindow = pw;
    slidesPresenterOwner = owner;
    slidesPresenterState = null;
    pw.loadFile(join(__dirname, "renderer", "presenter.html"));
    const label = displays.find((d) => String(d.id) === String(placement.displayId))?.label || "";
    return { ok: true, secondScreen: placement.secondScreen, displayId: placement.displayId, label };
  });
  ipcMain.handle("slides:presenter-update", (e, state) => {
    if (!slidesPresenterOwner || e.sender !== slidesPresenterOwner) return { ok: false };
    slidesPresenterState = state && typeof state === "object" ? state : null;
    if (slidesPresenterWindow && !slidesPresenterWindow.isDestroyed() && slidesPresenterState) {
      slidesPresenterWindow.webContents.send("slides:presenter-state", slidesPresenterState);
    }
    return { ok: true };
  });
  ipcMain.handle("slides:presenter-command", (e, cmd) => {
    if (!slidesPresenterWindow || e.sender !== slidesPresenterWindow.webContents) return { ok: false };
    const owner = slidesPresenterOwner;
    if (!owner || owner.isDestroyed()) return { ok: false };
    owner.send("slides:presenter-command", cmd && typeof cmd === "object" ? cmd : {});
    return { ok: true };
  });
  ipcMain.handle("slides:presenter-ready", (e) => {
    if (!slidesPresenterWindow || e.sender !== slidesPresenterWindow.webContents) return { ok: false };
    if (slidesPresenterState) slidesPresenterWindow.webContents.send("slides:presenter-state", slidesPresenterState);
    return { ok: true };
  });
  ipcMain.handle("slides:presenter-close", (e) => {
    const pw = slidesPresenterWindow;
    if (!pw || pw.isDestroyed()) return { ok: true };
    if (slidesPresenterOwner && e.sender !== slidesPresenterOwner) return { ok: false };
    if (slidesPresenterWindow === pw) {
      slidesPresenterWindow = null;
      slidesPresenterOwner = null;
      slidesPresenterState = null;
    }
    // Suppress the owner notification for an owner-initiated close.
    pw.__closedByOwner = true;
    pw.close();
    return { ok: true };
  });
  ipcMain.handle("slides:presenter-close-window", (e) => {
    if (!slidesPresenterWindow || e.sender !== slidesPresenterWindow.webContents) return { ok: false };
    slidesPresenterWindow.close();
    return { ok: true };
  });
  ipcMain.handle("window:minimize", (e) => {
    windowForEvent(e)?.minimize();
    return { ok: true };
  });
  ipcMain.handle("window:toggle-maximize", (e) => {
    const w = windowForEvent(e);
    if (!w) return { ok: false, maximized: false };
    if (w.isMaximized()) w.unmaximize();
    else w.maximize();
    return { ok: true, maximized: w.isMaximized() };
  });
  ipcMain.handle("window:close", (e) => {
    windowForEvent(e)?.close();
    return { ok: true };
  });
  ipcMain.handle("window:is-maximized", (e) => !!windowForEvent(e)?.isMaximized());
  ipcMain.handle("app:relaunch", () => {
    app.relaunch();
    app.exit(0);
    return { ok: true };
  });
  ipcMain.handle("workspace:info", () => workspaceInfo());
  ipcMain.handle("fonts:list", () => listSystemFonts());
  ipcMain.handle("omarchy:theme", () => omarchyThemeCache || (omarchyThemeCache = readOmarchyThemeInfo()));
  ipcMain.handle("ui:prefs", (e) => uiPrefsInfo(windowForEvent(e)));
  ipcMain.handle("mcp:config", () => {
    try {
      const command = resolveCoreBin(appDir, app.isPackaged);
      return { ok: true, ...mcpConfigInfo({ command, platform: process.platform }) };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  });
  ipcMain.handle("zoom:action", (_e, action) => {
    if (action !== "in" && action !== "out" && action !== "reset") return { ok: false, error: "unknown zoom action" };
    zoomBy(action);
    return { ok: true, factor: getZoomFactor() };
  });
  ipcMain.handle("ui:set-prefs", (e, patch) => {
    try {
      return { ok: true, prefs: persistUiPrefs(patch, windowForEvent(e)) };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  });
  ipcMain.handle("ai:prefs", () => ({ ok: true, prefs: aiPrefsInfo() }));
  ipcMain.handle("ai:set-prefs", (_e, patch) => {
    try { return persistAiPrefs(patch || {}); }
    catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
  });
  ipcMain.handle("ai:test", async (_e, overrides = {}) => {
    try {
      const merged = mergeAiPrefs(getAiPrefs(), overrides || {});
      const check = validateAiConfig({ ...merged, enabled: true }, { claudeCliAvailable: aiHasClaudeCli() });
      if (!check.ok) return { ok: false, error: check.error || "AI configuration is incomplete." };
      const res = await callProvider({ ...merged, enabled: true }, {
        systemPrompt: "You are a connection test. Reply with a short OK.",
        messages: [{ role: "user", content: "Reply with OK." }],
        tools: [],
      }, { claudeCliAvailable: aiHasClaudeCli() });
      return { ok: true, reply: (res && res.content) || "(empty reply)" };
    } catch (e) {
      logFromError("ai", e, { context: "ai:test" });
      return { ok: false, error: String((e && e.message) || e) };
    }
  });
  ipcMain.handle("ai:chat", async (_e, payload = {}) => {
    if (!currentRoot) return { ok: false, error: "no workspace open" };
    const prefs = getAiPrefs();
    if (!prefs.enabled) return { ok: false, error: "AI assistant is disabled. Enable it in Settings → AI." };
    const check = validateAiConfig(prefs, { claudeCliAvailable: aiHasClaudeCli() });
    if (!check.ok) return { ok: false, error: check.error || "AI configuration is incomplete." };
    try {
      const wsAi = readWorkspaceAi(currentRoot);
      const meta = readWorkspaceMeta(currentRoot);
      const mode = normalizeAiMode(payload.mode);
      const tools = aiModeTools(mode);
      const capabilities = aiModelCapabilities(prefs);
      const systemPrompt = buildSystemPrompt({
        workspaceName: meta.name,
        platform: process.platform,
        context: payload.context || {},
        instructions: wsAi.instructions,
        memory: wsAi.memory,
        skills: wsAi.skills,
        clientMemory: readClientMemory(aiClientMemoryFile()),
        tools,
        includeToolSchemas: prefs.provider === "claude-cli",
        mode,
        capabilities,
      });
      // Text-only models cannot see images: attachments are dropped and the
      // assistant is told images were attached (so it tells the user and asks).
      const prepared = prepareMessagesForCapability(Array.isArray(payload.messages) ? payload.messages : [], capabilities);
      const result = await callProvider(prefs, {
        systemPrompt,
        messages: prepared.messages,
        tools,
        cwd: currentRoot,
      }, { claudeCliAvailable: aiHasClaudeCli() });
      return { ok: true, content: result.content || "", toolCalls: result.toolCalls || [], capabilities, omittedImages: prepared.omittedImages };
    } catch (e) {
      logFromError("ai", e, { context: "ai:chat" });
      return { ok: false, error: String((e && e.message) || e) };
    }
  });
  ipcMain.handle("ai:generate", async (_e, payload = {}) => {
    if (!currentRoot) return { ok: false, error: "no workspace open" };
    const prefs = getAiPrefs();
    if (!prefs.enabled) return { ok: false, error: "AI assistant is disabled. Enable it in Settings → AI." };
    const check = validateAiConfig(prefs, { claudeCliAvailable: aiHasClaudeCli() });
    if (!check.ok) return { ok: false, error: check.error || "AI configuration is incomplete." };
    try {
      const wsAi = readWorkspaceAi(currentRoot);
      const meta = readWorkspaceMeta(currentRoot);
      const built = buildAiAssistRequest(payload || {}, {
        workspaceName: meta.name,
        instructions: wsAi.instructions,
        memory: wsAi.memory,
        skills: wsAi.skills,
        clientMemory: readClientMemory(aiClientMemoryFile()),
      });
      const result = await callProvider(prefs, {
        systemPrompt: built.systemPrompt,
        messages: built.messages,
        tools: [],
        cwd: currentRoot,
      }, { claudeCliAvailable: aiHasClaudeCli() });
      return { ok: true, content: result.content || "" };
    } catch (e) {
      logFromError("ai", e, { context: "ai:generate" });
      return { ok: false, error: String((e && e.message) || e) };
    }
  });
  ipcMain.handle("web:article-fetch", async (_e, payload = {}) => {
    try {
      const url = String(payload && payload.url != null ? payload.url : "").trim();
      if (!url) return { ok: false, error: "A URL is required." };
      const page = await fetchWebPageForApp(url, { maxChars: payload && payload.maxChars });
      return { ok: true, page };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  });
  ipcMain.handle("web:article-image", async (_e, payload = {}) => {
    try {
      const url = String(payload && payload.url != null ? payload.url : "").trim();
      if (!url) return { ok: false, error: "A URL is required." };
      const image = await fetchWebImageForApp(url);
      return { ok: true, image };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  });
  ipcMain.handle("ai:web-search", async (_e, payload = {}) => {
    const prefs = getAiPrefs();
    if (!prefs.enabled) return { ok: false, error: "AI assistant is disabled. Enable it in Settings → AI." };
    try {
      const query = String(payload && payload.query != null ? payload.query : "").trim();
      if (!query) return { ok: false, error: "A search query is required." };
      const r = await searchWeb(query, { limit: payload && payload.limit });
      return { ok: true, ...r };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  });
  ipcMain.handle("ai:web-fetch", async (_e, payload = {}) => {
    const prefs = getAiPrefs();
    if (!prefs.enabled) return { ok: false, error: "AI assistant is disabled. Enable it in Settings → AI." };
    try {
      const url = String(payload && payload.url != null ? payload.url : "").trim();
      if (!url) return { ok: false, error: "A URL is required." };
      const page = await fetchWebPageForApp(url, { maxChars: payload && payload.maxChars });
      return { ok: true, page };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  });
  ipcMain.handle("ai:web-image", async (_e, payload = {}) => {
    const prefs = getAiPrefs();
    if (!prefs.enabled) return { ok: false, error: "AI assistant is disabled. Enable it in Settings → AI." };
    try {
      const url = String(payload && payload.url != null ? payload.url : "").trim();
      if (!url) return { ok: false, error: "A URL is required." };
      const image = await fetchWebImageForApp(url);
      return { ok: true, image };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  });
  ipcMain.handle("ai:workspace-read", () => {
    try { return { ok: true, ...aiWorkspacePayload() }; }
    catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
  });
  ipcMain.handle("ai:workspace-save", (_e, kind, payload = {}) => {
    if (!currentRoot) return { ok: false, error: "no workspace open" };
    try {
      if (kind === "instructions") writeWorkspaceInstructions(currentRoot, payload.content ?? "");
      else if (kind === "memory") writeWorkspaceMemory(currentRoot, payload.content ?? "");
      else if (kind === "skill") saveWorkspaceSkill(currentRoot, payload || {});
      else if (kind === "clientMemory") writeClientMemory(aiClientMemoryFile(), payload.content ?? "");
      else return { ok: false, error: "unknown AI workspace file" };
      return { ok: true, workspace: aiWorkspacePayload() };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  });
  ipcMain.handle("ai:workspace-delete-skill", (_e, slug) => {
    if (!currentRoot) return { ok: false, error: "no workspace open" };
    try { deleteWorkspaceSkill(currentRoot, slug); return { ok: true, workspace: aiWorkspacePayload() }; }
    catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
  });
  ipcMain.handle("ai:chats", () => {
    if (!currentRoot) return { ok: true, chats: [] };
    try { return { ok: true, chats: readAiChats(currentRoot) }; }
    catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
  });
  ipcMain.handle("ai:chats-save", (_e, chats) => {
    if (!currentRoot) return { ok: false, error: "no workspace open" };
    try { writeAiChats(currentRoot, Array.isArray(chats) ? chats : []); return { ok: true }; }
    catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
  });
  ipcMain.handle("updates:status", () => {
    const r = updateResult;
    if (!r || !r.ok || !r.newer) {
      return { ok: true, current: appVersion, latest: r && r.ok ? r.latest : null, newer: false, url: r && r.url ? r.url : null, notes: r && r.notes ? r.notes : "", asset: null };
    }
    return { ok: true, current: appVersion, latest: r.latest, newer: true, url: r.url, notes: r.notes || "", asset: updateAssetInfo(r) };
  });
  ipcMain.handle("updates:check", async () => {
    const r = await runUpdateCheck();
    if (!r || !r.ok) return { ok: false, current: appVersion, error: r ? r.error : "check failed" };
    // runUpdateCheck already cached `updateResult = r`, so an on-demand
    // check that finds an update makes updates:download work immediately.
    return {
      ok: true, current: appVersion, latest: r.latest, newer: !!r.newer, url: r.url,
      notes: r.notes || "", asset: r.newer ? updateAssetInfo(r) : null,
    };
  });
  ipcMain.handle("updates:download", async () => {
    const r = updateResult;
    if (!r || !r.ok || !r.newer) return { ok: false, error: "no update available" };
    const sendProgress = (progress) => {
      for (const w of BrowserWindow.getAllWindows()) {
        if (w && !w.isDestroyed()) w.webContents.send("updates:download-progress", progress);
      }
    };
    const res = await downloadUpdate(r, sendProgress);
    if (!res || !res.ok) return res;
    lastUpdateDownload = res;
    lastUpdateApplied = false;
    // Linux AppImage: replace the running AppImage in place right away (the
    // next launch runs the new version); the renderer offers "Restart & update".
    const target = appImageTarget();
    if (target) {
      const applied = installAppImageUpdate({ target, downloaded: res.path });
      return applied.ok
        ? { ...res, applied: true, canApply: true }
        : { ...res, applied: false, canApply: true, applyError: applied.error || "could not replace the AppImage" };
    }
    // Windows NSIS installer: the verified installer is ready for the
    // one-click Restart & update flow (run silently on apply).
    if (process.platform === "win32") return { ...res, applied: false, canApply: true };
    // macOS .app bundle: extract the zip, strip quarantine and swap the
    // bundle in place; the downloaded zip stays as a manual fallback.
    const macTarget = process.platform === "darwin" ? macAppBundlePath(process.execPath) : null;
    if (!macTarget) return { ...res, applied: false, canApply: false };
    const applied = installMacUpdate({ targetApp: macTarget, downloaded: res.path });
    if (applied.ok) lastUpdateApplied = true;
    return applied.ok
      ? { ...res, applied: true, canApply: true }
      : { ...res, applied: false, canApply: true, applyError: applied.error || "could not replace the app bundle" };
  });
  ipcMain.handle("updates:apply", () => {
    // Restart into the updated build. If the in-place replace did not happen
    // at download time (or it happened from a different location), try again
    // now before relaunching.
    const target = appImageTarget();
    if (target) {
      const plan = relaunchPlan();
      if (!plan) return { ok: false, error: "this build cannot update itself — open the downloaded file instead" };
      if (lastUpdateDownload && existsSync(lastUpdateDownload.path)) {
        const res = installAppImageUpdate({ target, downloaded: lastUpdateDownload.path });
        if (!res.ok) return { ok: false, error: res.error || "could not replace the AppImage" };
      }
      app.relaunch(plan);
      setImmediate(() => app.exit(0));
      return { ok: true };
    }
    if (process.platform === "win32") {
      const installerPath = lastUpdateDownload && lastUpdateDownload.path;
      if (!installerPath || !isInsideDir(updateDownloadDir(), installerPath) || !existsSync(installerPath)) {
        return { ok: false, error: "downloaded installer not found — download the update again" };
      }
      const launched = installWindowsUpdate({ installerPath });
      if (!launched.ok) return { ok: false, error: launched.error || "could not launch the installer" };
      setImmediate(() => app.exit(0));
      return { ok: true };
    }
    const plan = process.platform === "darwin" ? macRelaunchPlan(process.execPath) : null;
    if (!plan) return { ok: false, error: "this build cannot update itself — open the downloaded file instead" };
    if (!lastUpdateApplied && lastUpdateDownload && existsSync(lastUpdateDownload.path)) {
      const targetApp = macAppBundlePath(process.execPath);
      const res = targetApp
        ? installMacUpdate({ targetApp, downloaded: lastUpdateDownload.path })
        : { ok: false, error: "not running from an app bundle" };
      if (!res.ok) return { ok: false, error: res.error || "could not replace the app bundle" };
      lastUpdateApplied = true;
    }
    app.relaunch(plan);
    setImmediate(() => app.exit(0));
    return { ok: true };
  });
  ipcMain.handle("updates:reveal", (_e, filePath) => {
    // Only reveal files the updater itself downloaded into its folder.
    const p = String(filePath || "");
    if (!isInsideDir(updateDownloadDir(), p) || !existsSync(p)) return { ok: false, error: "file not found" };
    shell.showItemInFolder(p);
    return { ok: true };
  });
  ipcMain.handle("workspace:open", async (_e, root) => {
    await openRoot(root);
    return workspaceInfo();
  });
  ipcMain.handle("workspace:migrations", async () => refreshMigrationStatus());
  ipcMain.handle("workspace:migrate", async () => {
    if (!core || !currentRoot) return { ok: false, error: "no workspace open" };
    try {
      const result = await core.request("workspace_migrate", {});
      const meta = readWorkspaceMeta(currentRoot);
      if (!meta.readonly) await core.request("workspace_touch_client", { appVersion }).catch(() => {});
      await refreshMigrationStatus();
      return { ok: true, result, migrations: currentMigrations };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  });
  ipcMain.handle("workspace:backup", () => {
    if (!currentRoot) return { ok: false, error: "no workspace open" };
    return backupWorkspace(currentRoot);
  });
  ipcMain.handle("workspace:restore-backup", async () => {
    const pick = await dialog.showOpenDialog(win, {
      title: "Choose a workspace backup folder",
      properties: ["openDirectory"],
      defaultPath: currentRoot ? dirname(currentRoot) : undefined,
    });
    if (pick.canceled || !pick.filePaths[0]) return null;
    const dest = await dialog.showOpenDialog(win, {
      title: "Choose an empty folder for the restored workspace",
      properties: ["openDirectory", "createDirectory"],
      defaultPath: dirname(pick.filePaths[0]),
    });
    if (dest.canceled || !dest.filePaths[0]) return null;
    const restored = restoreWorkspaceBackup(pick.filePaths[0], dest.filePaths[0]);
    if (!restored.ok) return restored;
    await openRoot(restored.path);
    return workspaceInfo();
  });
  const gitGuard = (fn) => {
    if (!currentRoot) return { ok: false, error: "no workspace open" };
    try { return fn(); } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
  };
  const gitWorkerUrl = new URL("./git-worker.js", import.meta.url);
  const runGitWorker = (op, args = {}) => {
    if (!currentRoot) return Promise.resolve({ ok: false, error: "no workspace open" });
    gitWorkerActive += 1;
    return runGitJobAsync(gitWorkerUrl, { op, root: currentRoot, args: args || {} }).finally(() => {
      gitWorkerActive = Math.max(0, gitWorkerActive - 1);
      workspaceWatchSuppressUntil = Date.now() + 1200;
    });
  };
  const gitWorkerHandler = (op, argsFromPayload) => async (_e, payload) => {
    if (!currentRoot) return { ok: false, error: "no workspace open" };
    try {
      const args = argsFromPayload ? argsFromPayload(payload) : (payload && typeof payload === "object" ? payload : {});
      return await runGitWorker(op, args || {});
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  };
  ipcMain.handle("media:set-git-excluded", async (_e, excluded) => {
    if (!currentRoot) return { ok: false, error: "no workspace open" };
    if (readWorkspaceMeta(currentRoot).readonly) return { ok: false, error: "workspace is read-only: media Git settings cannot be changed" };
    try {
      const saved = await core.request("workspace_set_media", { exclude_from_git: !!excluded });
      const gitRes = await runGitWorker("media-ignore", { exclude: !!excluded });
      if (gitRes && gitRes.ok === false) return { ok: false, error: gitRes.error || "Could not update Git ignore rules" };
      return { ok: true, media: saved.media, info: workspaceInfo(), git: gitRes };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  });
  ipcMain.handle("git:status", () => gitGuard(() => ({ ok: true, status: gitStatus(currentRoot) })));
  ipcMain.handle("git:auto-check", gitWorkerHandler("auto-check"));
  ipcMain.handle("git:auto-sync", gitWorkerHandler("auto-sync"));
  ipcMain.handle("git:configure", (_e, patch) => gitGuard(() => ({ ok: true, status: configureGitWorkspace(currentRoot, patch || {}) })));
  ipcMain.handle("git:test", gitWorkerHandler("test"));
  ipcMain.handle("git:init", async (_e, opts = {}) => {
    if (!currentRoot) return { ok: false, error: "no workspace open" };
    try { return await runGitWorker("init", opts || {}); }
    catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
  });
  ipcMain.handle("git:pick-folder", async () => {
    const res = await dialog.showOpenDialog(win, { title: "Choose a folder for the Git workspace", properties: ["openDirectory", "createDirectory"] });
    return res.canceled || !res.filePaths[0] ? null : res.filePaths[0];
  });
  ipcMain.handle("git:pick-ssh-key", async () => {
    const res = await dialog.showOpenDialog(win, { title: "Choose an SSH private key", properties: ["openFile", "showHiddenFiles"] });
    return res.canceled || !res.filePaths[0] ? null : res.filePaths[0];
  });
  ipcMain.handle("git:clone", async (_e, opts = {}) => {
    try {
      const dest = opts && typeof opts.dest === "string" ? opts.dest : "";
      if (!dest) return { ok: false, error: "Choose a destination folder first" };
      const res = await runGitWorker("clone", { ...opts, dest });
      if (!res || res.ok === false) return res || { ok: false, error: "Clone failed" };
      await openRoot(dest);
      return { ok: true, info: workspaceInfo(), status: gitStatus(dest) };
    } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
  });
  ipcMain.handle("git:pull", gitWorkerHandler("pull"));
  ipcMain.handle("git:push", gitWorkerHandler("push"));
  ipcMain.handle("git:sync", gitWorkerHandler("sync"));
  ipcMain.handle("git:branches", gitWorkerHandler("branches"));
  ipcMain.handle("git:create-branch", gitWorkerHandler("create-branch", (name) => ({ name })));
  ipcMain.handle("git:checkout-branch", gitWorkerHandler("checkout-branch", (name) => ({ name })));
  ipcMain.handle("git:merge-branch", gitWorkerHandler("merge-branch", (name) => ({ name })));
  ipcMain.handle("git:close-branch", gitWorkerHandler("close-branch", (name) => ({ name })));
  ipcMain.handle("git:conflicts", gitWorkerHandler("conflicts"));
  ipcMain.handle("git:resolve-conflict", gitWorkerHandler("resolve-conflict"));
  ipcMain.handle("git:abort-merge", gitWorkerHandler("abort-merge"));
  ipcMain.handle("git:file-history", gitWorkerHandler("file-history", (path) => ({ path })));
  ipcMain.handle("git:file-diff", gitWorkerHandler("file-diff"));
  ipcMain.handle("git:file-at-commit", gitWorkerHandler("file-at-commit"));
  ipcMain.handle("git:restore-file", gitWorkerHandler("restore-file"));
  ipcMain.handle("git:database-history", gitWorkerHandler("database-history", (tableId) => ({ tableId })));
  ipcMain.handle("git:database-diff", gitWorkerHandler("database-diff"));
  ipcMain.handle("git:row-history", gitWorkerHandler("row-history"));
  ipcMain.handle("git:row-at-commit", gitWorkerHandler("row-at-commit"));
  ipcMain.handle("git:row-diff", gitWorkerHandler("row-diff"));
  ipcMain.handle("workspace:dry-run", async () => {
    if (!core || !currentRoot) return { ok: false, error: "no workspace open" };
    try {
      const result = await core.request("workspace_migrate", { dry_run: true });
      return { ok: true, result };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  });
  ipcMain.handle("app:quit", () => { app.quit(); return { ok: true }; });
  ipcMain.handle("workspace:recents", () => {
    // Resolve with the simple check: missing folders dropped, broken flagged.
    return resolvedRecents(recentsFile(), simpleCheck);
  });
  ipcMain.handle("workspace:reveal", (_e, root) => {
    // Open a (recent) workspace folder in the default file browser. Only
    // folders the app knows as workspaces may be revealed.
    const target = resolve(String(root || ""));
    const known = resolvedRecents(recentsFile(), simpleCheck).some((r) => resolve(r.root) === target);
    if (!known || !existsSync(target)) return { ok: false, error: "workspace not found" };
    const error = shell.openPath(target);
    return error.then((msg) => (msg ? { ok: false, error: msg } : { ok: true }));
  });
  ipcMain.handle("workspace:recent-remove", (_e, root) => {
    removeRecent(recentsFile(), root);
    return resolvedRecents(recentsFile(), simpleCheck);
  });
  ipcMain.handle("workspace:check", (_e, root) => simpleCheck(root));
  ipcMain.handle("workspace:stats", () => core.request("workspace_stats", {}));
  ipcMain.handle("spreadsheet:import", async () => {
    const res = await dialog.showOpenDialog(win, {
      title: "Import spreadsheet",
      properties: ["openFile"],
      filters: [{ name: "Spreadsheets (Excel / OpenDocument)", extensions: ["xlsx", "ods", "xls"] }],
    });
    if (res.canceled || !res.filePaths?.[0]) return { canceled: true };
    const filePath = res.filePaths[0];
    try {
      const parsed = readSpreadsheetFile(filePath);
      return { ok: true, path: filePath, fileName: basename(filePath), sheets: parsed.sheets };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  });
  ipcMain.handle("spreadsheet:export", async (_e, payload = {}) => {
    const format = payload.format === "ods" ? "ods" : "xlsx";
    const baseName = String(payload.fileName || "Database").replace(/[\\/:*?"<>|]+/g, " ").trim() || "Database";
    const defaultPath = join(app.getPath("documents"), `${baseName}.${format}`);
    const res = await dialog.showSaveDialog(win, {
      title: format === "ods" ? "Export as OpenDocument spreadsheet" : "Export as Excel workbook",
      defaultPath,
      filters: [{ name: format === "ods" ? "OpenDocument spreadsheet" : "Excel workbook", extensions: [format] }],
    });
    if (res.canceled || !res.filePath) return { canceled: true };
    try {
      const out = writeSpreadsheetFile(res.filePath, { format, sheets: payload.sheets || [] });
      return { ok: true, path: out.path, format: out.format };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  });
  ipcMain.handle("page:export-pdf", async (e, payload = {}) => {
    const target = windowForEvent(e);
    if (!target) return { ok: false, error: "Window is not available" };
    const res = await dialog.showSaveDialog(target, {
      title: "Export page as PDF",
      defaultPath: join(app.getPath("documents"), pdfFileName(payload.title || "page")),
      filters: [{ name: "PDF", extensions: ["pdf"] }],
    });
    if (res.canceled || !res.filePath) return { canceled: true };
    try {
      const outPath = /\.pdf$/i.test(res.filePath) ? res.filePath : `${res.filePath}.pdf`;
      const pdf = await target.webContents.printToPDF({ printBackground: true, preferCSSPageSize: true });
      writeFileSync(outPath, pdf);
      return { ok: true, path: outPath };
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err) };
    }
  });
  ipcMain.handle("diagram:export-svg", async (_e, payload = {}) => {
    const rawName = String(payload.fileName || "diagram.svg").replace(/[\\/:*?"<>|]+/g, " ").trim() || "diagram.svg";
    const fileName = /\.svg$/i.test(rawName) ? rawName : `${rawName}.svg`;
    const defaultPath = join(app.getPath("documents"), fileName);
    const res = await dialog.showSaveDialog(win, {
      title: "Save diagram as SVG",
      defaultPath,
      filters: [{ name: "SVG image", extensions: ["svg"] }],
    });
    if (res.canceled || !res.filePath) return { canceled: true };
    try {
      const outPath = /\.svg$/i.test(res.filePath) ? res.filePath : `${res.filePath}.svg`;
      writeFileSync(outPath, String(payload.svg || ""), "utf8");
      return { ok: true, path: outPath };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  });
  ipcMain.handle("workspace:rename", async (_e, name) => {
    const r = await core.request("workspace_set_name", { name });
    if (currentRoot) touchRecent(recentsFile(), { root: currentRoot, name: r.name });
    return workspaceInfo();
  });
  // Allow microphone capture only for the local app renderer (audio recording
  // blocks); deny camera and other media requests.
  const isAppRenderer = (url) => String(url || "").startsWith("file://" + join(__dirname, "renderer"));
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const url = details && details.requestingUrl ? details.requestingUrl : (webContents && webContents.getURL ? webContents.getURL() : "");
    const types = details && Array.isArray(details.mediaTypes) ? details.mediaTypes : [];
    const allowedMedia = types.length ? types.every((t) => t === "audio" || t === "video") : true;
    callback(permission === "media" && allowedMedia && isAppRenderer(url));
  });
  session.defaultSession.setPermissionCheckHandler((webContents, permission, requestingOrigin, details) => {
    if (permission !== "media") return false;
    const type = details && details.mediaType ? details.mediaType : "audio";
    const url = webContents && webContents.getURL ? webContents.getURL() : "";
    return (type === "audio" || type === "video") && (isAppRenderer(url) || isAppRenderer(requestingOrigin));
  });
  // Clipboard writes from the renderer. navigator.clipboard.writeText is denied
  // by the permission handlers above, so "Copy link" and similar actions go
  // through Electron's native clipboard instead of silently failing.
  // Diagnostics logs (warnings/errors only). Writes are accepted from the
  // app renderer only, and are rate limited to avoid a console-error loop
  // flooding the files.
  const logWriteWindow = { start: 0, count: 0 };
  ipcMain.handle("logs:write", async (e, payload = {}) => {
    try {
      const url = String((e && e.sender && e.sender.getURL && e.sender.getURL()) || "");
      if (!url.startsWith("file://")) return { ok: false, error: "logs are only accepted from the app window" };
      const now = Date.now();
      if (now - logWriteWindow.start > 60_000) { logWriteWindow.start = now; logWriteWindow.count = 0; }
      logWriteWindow.count += 1;
      if (logWriteWindow.count > 120) return { ok: false, error: "rate limited" };
      const p = payload && typeof payload === "object" ? payload : {};
      const level = p.level === "warn" || p.level === "warning" ? "warn" : "error";
      const source = String(p.source || "renderer").slice(0, 40);
      const message = String(p.message || "").trim();
      if (!message) return { ok: false };
      const extra = {};
      if (p.stack) extra.stack = String(p.stack);
      if (p.context !== undefined && p.context !== null) extra.context = p.context;
      const entry = getLogs().write(level, source, message, extra);
      return { ok: true, stored: !!entry };
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err) };
    }
  });
  ipcMain.handle("logs:read", async (_e, opts = {}) => {
    try {
      const o = opts && typeof opts === "object" ? opts : {};
      const r = getLogs().read({
        levels: o.levels || o.level || "all",
        days: Number.isFinite(Number(o.days)) && Number(o.days) > 0 ? Number(o.days) : undefined,
        limit: Number.isFinite(Number(o.limit)) ? Number(o.limit) : 200,
        query: typeof o.query === "string" ? o.query : "",
      });
      return { ok: true, ...r, dir: logsDirPath(), appVersion, platform: process.platform };
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err) };
    }
  });
  ipcMain.handle("logs:clear", async () => {
    try { getLogs().flushNow(); getLogs().clear(); return { ok: true }; }
    catch (err) { return { ok: false, error: String((err && err.message) || err) }; }
  });
  ipcMain.handle("logs:reveal", async () => {
    try {
      const dir = logsDirPath();
      mkdirSync(dir, { recursive: true });
      const err = await shell.openPath(dir);
      return err ? { ok: false, error: err } : { ok: true, dir };
    } catch (err) { return { ok: false, error: String((err && err.message) || err) }; }
  });
  ipcMain.handle("logs:open-issue", async (_e, payload = {}) => {
    try {
      const plan = planGithubIssue({ title: payload && payload.title, body: payload && payload.body });
      if (plan.copyBody) clipboard.writeText(plan.body);
      await shell.openExternal(plan.url);
      return { ok: true, url: plan.url, copyBody: plan.copyBody };
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err) };
    }
  });
  ipcMain.handle("clipboard:write-text", async (e, text) => {
    const sender = e && e.sender;
    const url = sender && sender.getURL ? sender.getURL() : "";
    if (!isAppRenderer(url)) return { ok: false, error: "not allowed" };
    try {
      // Electron's clipboard.writeText may return a promise (Electron 45+).
      await clipboard.writeText(String(text == null ? "" : text));
      return { ok: true };
    } catch (err) {
      return { ok: false, error: String((err && err.message) || err) };
    }
  });
  ipcMain.handle("assets:pick-audio", async () => {
    const res = await dialog.showOpenDialog(win, {
      title: "Choose an audio file",
      properties: ["openFile"],
      filters: [
        { name: "Audio", extensions: ["mp3", "wav", "ogg", "oga", "m4a", "aac", "flac", "opus", "weba", "wma", "mid", "midi", "aiff", "aif", "webm", "mp4", "mkv", "mov"] },
        { name: "All files", extensions: ["*"] },
      ],
    });
    if (res.canceled || !res.filePaths[0]) return null;
    const p = res.filePaths[0];
    try {
      const buf = await readFile(p);
      return { name: basename(p), base64: buf.toString("base64") };
    } catch (e) {
      return { error: String(e.message || e) };
    }
  });
  ipcMain.handle("assets:pick-video", async () => {
    const res = await dialog.showOpenDialog(win, {
      title: "Choose a video file",
      properties: ["openFile"],
      filters: [{ name: "Video", extensions: ["mp4", "m4v", "mov", "webm", "mkv", "avi", "wmv", "flv", "mpeg", "mpg", "3gp", "ogv"] }],
    });
    if (res.canceled || !res.filePaths[0]) return null;
    const p = res.filePaths[0];
    try {
      const buf = await readFile(p);
      return { name: basename(p), base64: buf.toString("base64") };
    } catch (e) {
      return { error: String(e.message || e) };
    }
  });
  ipcMain.handle("assets:pick-file", async (_e, kind = "") => {
    const filters = kind === "image" ? [{ name: "Images", extensions: ["png", "jpg", "jpeg", "gif", "webp", "bmp", "svg", "avif"] }]
      : kind === "video" ? [{ name: "Video", extensions: ["mp4", "m4v", "mov", "webm", "mkv", "avi", "wmv", "flv", "mpeg", "mpg", "3gp", "ogv"] }]
      : kind === "audio" ? [{ name: "Audio", extensions: ["mp3", "wav", "ogg", "oga", "m4a", "aac", "flac", "opus", "weba", "wma", "mid", "midi", "aiff", "aif", "webm", "mp4", "mkv", "mov"] }, { name: "All files", extensions: ["*"] }]
      : [{ name: "All files", extensions: ["*"] }];
    const res = await dialog.showOpenDialog(win, { title: "Add media", properties: ["openFile"], filters });
    if (res.canceled || !res.filePaths[0]) return null;
    const p = res.filePaths[0];
    try {
      const buf = await readFile(p);
      return { name: basename(p), base64: buf.toString("base64") };
    } catch (e) {
      return { error: String(e.message || e) };
    }
  });
  ipcMain.handle("assets:pick-image", async () => {
    const res = await dialog.showOpenDialog(win, {
      title: "Choose an image",
      properties: ["openFile"],
      filters: [{ name: "Images", extensions: ["png", "jpg", "jpeg", "gif", "webp", "bmp", "svg", "avif"] }],
    });
    if (res.canceled || !res.filePaths[0]) return null;
    const p = res.filePaths[0];
    try {
      const buf = await readFile(p);
      return { name: basename(p), base64: buf.toString("base64") };
    } catch (e) {
      return { error: String(e.message || e) };
    }
  });
  ipcMain.handle("links:preview", async (_e, rawUrl) => {
    const url = String(rawUrl || "");
    if (!/^https?:\/\//i.test(url)) return { ok: false, error: "only http(s) links" };
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 6000);
      let res;
      try {
        res = await fetch(url, {
          signal: ctrl.signal, redirect: "follow",
          headers: { "user-agent": "Mozilla/5.0 (compatible; Baseless/0.1)", accept: "text/html,application/xhtml+xml" },
        });
      } finally { clearTimeout(timer); }
      const finalUrl = res.url || url;
      const ct = res.headers.get("content-type") || "";
      if (ct.startsWith("image/")) {
        return { ok: true, url: finalUrl, title: "", description: "", site: new URL(finalUrl).hostname, imageBase64: null, imageName: null, isImage: true };
      }
      if (!ct.includes("html")) return { ok: true, url: finalUrl, title: "", description: "", site: new URL(finalUrl).hostname, imageBase64: null, imageName: null, isImage: false };
      const html = (await res.text()).slice(0, 500_000);
      const decode = (s) => s
        .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")
        .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
        .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)));
      const meta = (prop) => {
        const patterns = [
          new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]*content=["']([^"']*)["']`, "i"),
          new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${prop}["']`, "i"),
        ];
        for (const re of patterns) { const m = re.exec(html); if (m) return decode(m[1]).trim(); }
        return "";
      };
      const titleTag = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
      const title = meta("og:title") || (titleTag ? decode(titleTag[1]).replace(/\s+/g, " ").trim() : "") || new URL(finalUrl).hostname;
      const description = meta("og:description") || meta("description");
      const site = meta("og:site_name") || new URL(finalUrl).hostname;
      let imageBase64 = null, imageName = null;
      const ogImage = meta("og:image") || meta("twitter:image");
      if (ogImage) {
        try {
          const imgUrl = new URL(ogImage, finalUrl).toString();
          if (/^https?:/i.test(imgUrl)) {
            const cls = new AbortController();
            const it = setTimeout(() => cls.abort(), 6000);
            let ir;
            try { ir = await fetch(imgUrl, { signal: cls.signal, redirect: "follow" }); } finally { clearTimeout(it); }
            const ict = ir.headers.get("content-type") || "image/png";
            if (ir.ok && ict.startsWith("image/")) {
              const buf = Buffer.from(await ir.arrayBuffer());
              if (buf.length <= 5 * 1024 * 1024) {
                imageBase64 = buf.toString("base64");
                const ext = ({ "image/jpeg": "jpg", "image/png": "png", "image/gif": "gif", "image/webp": "webp", "image/svg+xml": "svg" })[ict.split(";")[0]] || "img";
                imageName = `link-preview.${ext}`;
              }
            }
          }
        } catch { /* image optional */ }
      }
      return { ok: true, url: finalUrl, title, description, site, imageBase64, imageName };
    } catch (e) {
      return { ok: false, error: String(e?.message || e) };
    }
  });
  // Download a remote image URL and return it as base64 (for pasting/embedding
  // image links as local assets).
  ipcMain.handle("links:image", async (_e, rawUrl) => {
    const url = String(rawUrl || "");
    if (!/^https?:\/\//i.test(url)) return { ok: false, error: "only http(s) links" };
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 10000);
      let res;
      try {
        res = await fetch(url, { signal: ctrl.signal, redirect: "follow", headers: { "user-agent": "Mozilla/5.0 (compatible; Baseless/0.1)" } });
      } finally { clearTimeout(timer); }
      const ct = (res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
      if (!res.ok || !ct.startsWith("image/")) return { ok: false, error: res.ok ? `not an image (${ct || "unknown type"})` : `HTTP ${res.status}`, contentType: ct };
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > 10 * 1024 * 1024) return { ok: false, error: "image too large" };
      const ext = ({ "image/jpeg": "jpg", "image/png": "png", "image/gif": "gif", "image/webp": "webp", "image/svg+xml": "svg", "image/bmp": "bmp", "image/avif": "avif" })[ct] || "img";
      let base = "image";
      try { base = decodeURIComponent(new URL(res.url || url).pathname.split("/").filter(Boolean).pop() || "image").replace(/[^A-Za-z0-9._-]+/g, "_").slice(0, 60); } catch { /* ignore */ }
      if (!/\.[A-Za-z0-9]+$/.test(base)) base = `${base}.${ext}`;
      return { ok: true, name: base, base64: buf.toString("base64"), contentType: ct };
    } catch (e) {
      return { ok: false, error: String(e?.message || e) };
    }
  });
  // Keyless place search / reverse geocoding via OpenStreetMap Nominatim
  // (public instance; a descriptive User-Agent is required by its usage policy).
  const nominatim = async (path) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org${path}`, {
        signal: ctrl.signal,
        headers: { "user-agent": `Baseless/${appVersion} (local desktop notes app)`, accept: "application/json" },
      });
      if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
      return { ok: true, data: await res.json() };
    } catch (e) {
      return { ok: false, error: String(e?.message || e) };
    } finally { clearTimeout(timer); }
  };
  ipcMain.handle("place:search", async (_e, rawQuery) => {
    const q = String(rawQuery || "").trim();
    if (!q) return { ok: true, results: [] };
    const r = await nominatim(`/search?format=jsonv2&limit=8&q=${encodeURIComponent(q)}`);
    if (!r.ok) return r;
    const results = (Array.isArray(r.data) ? r.data : []).map((x) => ({
      name: x.display_name || x.name || "",
      short: x.name || String(x.display_name || "").split(",")[0] || "",
      lat: Number(x.lat), lng: Number(x.lon),
    })).filter((x) => Number.isFinite(x.lat) && Number.isFinite(x.lng));
    return { ok: true, results };
  });
  ipcMain.handle("place:reverse", async (_e, lat, lng) => {
    const la = Number(lat), lo = Number(lng);
    if (!Number.isFinite(la) || !Number.isFinite(lo)) return { ok: false, error: "bad coordinates" };
    const r = await nominatim(`/reverse?format=jsonv2&zoom=18&lat=${la}&lon=${lo}`);
    if (!r.ok) return r;
    const d = r.data || {};
    return { ok: true, name: d.name || "", display: d.display_name || "" };
  });
  ipcMain.handle("links:open", async (_e, rawUrl) => {
    const url = String(rawUrl || "");
    if (/[\r\n]/.test(url)) return { ok: false };
    if (!/^(https?:\/\/|mailto:|tel:)/i.test(url)) return { ok: false };
    await shell.openExternal(url);
    return { ok: true };
  });
  ipcMain.handle("workspace:open-path", async (_e, rel) => {
    if (!currentRoot) return { ok: false, error: "no workspace open" };
    const relStr = String(rel || "");
    const abs = resolve(currentRoot, relStr);
    // Stay inside the workspace folder.
    const rootAbs = resolve(currentRoot);
    if (abs !== rootAbs && !abs.startsWith(rootAbs + sep)) return { ok: false, error: "path outside workspace" };
    if (!existsSync(abs)) {
      const normalized = normalizeStoragePath(relStr);
      if (normalized) {
        const ensured = await ensureLocalFile(currentRoot, normalized, storageOpts());
        if (!ensured.ok) return { ok: false, error: ensured.error || "File not found" };
      }
    }
    const error = await shell.openPath(abs);
    return error ? { ok: false, error } : { ok: true };
  });
  ipcMain.handle("workspace:choose", async () => {
    const res = await dialog.showOpenDialog(win, {
      title: "Choose a workspace folder",
      properties: ["openDirectory", "createDirectory"],
      defaultPath: currentRoot,
    });
    if (res.canceled || !res.filePaths[0]) return null;
    await openRoot(res.filePaths[0]);
    return workspaceInfo();
  });
  ipcMain.handle("workspace:create", async (_e, opts = {}) => {
    // New workspace: choose a folder (or use opts.root) and write workspace.json
    // plus docs/ and log/ there. Existing workspace.json is opened as-is.
    let root = typeof opts.root === "string" && opts.root ? opts.root : null;
    if (!root) {
      const res = await dialog.showOpenDialog(win, {
        title: "Choose a folder for the new workspace",
        properties: ["openDirectory", "createDirectory"],
        defaultPath: currentRoot,
      });
      if (res.canceled || !res.filePaths[0]) return null;
      root = res.filePaths[0];
    }
    mkdirSync(join(root, "docs"), { recursive: true });
    mkdirSync(join(root, "log"), { recursive: true });
    let created = false;
    if (!existsSync(join(root, "workspace.json"))) {
      const name = (typeof opts.name === "string" && opts.name.trim()) || basename(root);
      writeFileSync(join(root, "workspace.json"), JSON.stringify({ name, readonly: false }, null, 2) + "\n");
      created = true;
    }
    await openRoot(root, { fresh: created });
    return workspaceInfo();
  });
  ipcMain.handle("workspace:documentation", async () => {
    ensureGuide();
    const dest = guideDestDir();
    mkdirSync(join(dest, "docs"), { recursive: true });
    mkdirSync(join(dest, "log"), { recursive: true });
    await openRoot(dest, { remember: false });
    return workspaceInfo();
  });
  ipcMain.handle("workspace:sync-guide", async () => ensureGuide());

  // Workspace S3-compatible file storage (ADR-0083). Non-secret settings and
  // the uploaded manifest live in workspace.json; credentials are protected
  // locally in .baseless/storage-auth.json via safeStorage.
  const storageOpts = () => ({ protect: protectSecret, unprotect: unprotectSecret });
  const storageInfoResult = () => {
    if (!currentRoot) return { ok: false, error: "no workspace open" };
    try { return { ok: true, info: getStorageInfo(currentRoot, { unprotect: unprotectSecret }) }; }
    catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
  };
  ipcMain.handle("storage:info", () => storageInfoResult());
  ipcMain.handle("storage:save", (_e, patch = {}) => {
    if (!currentRoot) return { ok: false, error: "no workspace open" };
    try {
      const info = saveStorageSettings(currentRoot, patch || {}, storageOpts());
      return { ok: true, info };
    } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
  });
  ipcMain.handle("storage:test", async (_e, patch = null) => {
    if (!currentRoot) return { ok: false, error: "no workspace open" };
    try { return await testStorageConnection(currentRoot, { ...storageOpts(), patch: patch || null }); }
    catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
  });
  ipcMain.handle("storage:select", (_e, paths = []) => {
    if (!currentRoot) return { ok: false, error: "no workspace open" };
    try {
      const info = setStorageSelection(currentRoot, Array.isArray(paths) ? paths : [], storageOpts());
      return { ok: true, info };
    } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
  });
  ipcMain.handle("storage:sync", async () => {
    if (!currentRoot) return { ok: false, error: "no workspace open" };
    try {
      const result = await syncStorage(currentRoot, storageOpts());
      return { ok: result.errors.length === 0, result, info: result.info, ...(result.errors.length ? { error: result.errors[0].error || "Some files failed to upload" } : {}) };
    } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
  });
  ipcMain.handle("storage:download", async (_e, rel) => {
    if (!currentRoot) return { ok: false, error: "no workspace open" };
    try {
      const r = await downloadStorageFile(currentRoot, rel, storageOpts());
      if (!r.ok) return r;
      return { ok: true, info: getStorageInfo(currentRoot, { unprotect: unprotectSecret }) };
    } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
  });
  ipcMain.handle("storage:remove-local", (_e, rel) => {
    if (!currentRoot) return { ok: false, error: "no workspace open" };
    try { return { ok: true, info: removeLocalCopy(currentRoot, rel, storageOpts()) }; }
    catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
  });
  ipcMain.handle("storage:delete-remote", async (_e, rel) => {
    if (!currentRoot) return { ok: false, error: "no workspace open" };
    try { return { ok: true, info: await deleteRemoteFile(currentRoot, rel, storageOpts()) }; }
    catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
  });

  protocol.handle("baseless-asset", async (request) => {
    try {
      if (!currentRoot) return new Response("No workspace open", { status: 404 });
      const u = new URL(request.url);
      if (u.hostname !== "workspace") return new Response("Not found", { status: 404 });
      const rawRel = decodeURIComponent(u.pathname.replace(/^\/+/, ""));
      const rel = normalizeStoragePath(rawRel);
      if (!rel) return new Response("Invalid path", { status: 400 });
      const abs = resolve(currentRoot, ...rel.split("/"));
      if (!isInsideDir(currentRoot, abs)) return new Response("Forbidden", { status: 403 });
      if (!existsSync(abs)) {
        const ensured = await ensureLocalFile(currentRoot, rel, storageOpts());
        if (!ensured.ok) return new Response(ensured.error || "Not found", { status: 404 });
      }
      const info = await stat(abs).catch(() => null);
      if (!info || !info.isFile()) return new Response("Not found", { status: 404 });
      const size = info.size;
      const headers = {
        "content-type": mimeTypeForPath(abs),
        "accept-ranges": "bytes",
        "cache-control": assetCacheControl(rel),
        "access-control-allow-origin": "*",
      };
      const range = parseRangeHeader(request.headers.get("range"), size);
      if (range && range.invalid) {
        return new Response(null, { status: 416, headers: { ...headers, "content-range": `bytes */${size}` } });
      }
      const head = request.method === "HEAD";
      if (range) {
        const length = range.end - range.start + 1;
        return new Response(head ? null : Readable.toWeb(createReadStream(abs, { start: range.start, end: range.end })), {
          status: 206,
          headers: {
            ...headers,
            "content-length": String(length),
            "content-range": `bytes ${range.start}-${range.end}/${size}`,
          },
        });
      }
      return new Response(head ? null : Readable.toWeb(createReadStream(abs)), {
        status: 200,
        headers: { ...headers, "content-length": String(size) },
      });
    } catch (e) {
      return new Response(String((e && e.message) || e), { status: 500 });
    }
  });

  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      { label: "Baseless", submenu: [
        { label: "New page…", accelerator: "CmdOrCtrl+N", click: () => { for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send("menu:new-page"); } },
        { label: "Go to page…", accelerator: "CmdOrCtrl+P", click: () => { for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send("menu:fuzzy-finder"); } },
        { label: "Close tab", accelerator: "CmdOrCtrl+W", click: () => { for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send("menu:close-tab"); } },
        { type: "separator" },
        { role: "quit" },
      ] },
      { label: "View", submenu: viewMenuItems({ toggleAppMenuBar: () => toggleAppMenuBar(), zoomBy: (action) => zoomBy(action) }) },
    ]),
  );

  createWindow();
  if (process.argv.includes("--watch-dev")) startRendererWatcher();
  app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on("before-quit", () => { try { appLogs?.flushNow(); } catch { /* ignore */ } });
app.on("before-quit", () => { try { webServer?.stop("app-quit"); } catch { /* ignore */ } });
app.on("window-all-closed", () => {
  try { webServer?.stop("app-quit"); } catch { /* ignore */ }
  core?.stop();
  if (process.platform !== "darwin") app.quit();
});
