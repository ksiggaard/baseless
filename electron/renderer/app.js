import { EMOJI_KEYWORDS } from "./emoji-data.js";
import { MATERIAL_ICONS } from "./material-icons.js";
import hljs from "./hljs.bundle.js";
import { computeSidebarDrop } from "./sidebar-drag.js";
import { breadcrumbChain } from "./view-chrome.js";
import { workspaceMenuItems, displayWorkspaceName, isElementLocked, isReadonlyMeta, favoritesSectionVisible, settingsTabs, migrationWarning, updateIndicator, reloadMenuItems, gitShortcutAction, gitShortcutLabel, gitSyncIndicator, isSettingsShortcut, isAiChatShortcut, isNewAiChatShortcut, shortcutModifier, formatShortcut, formatShortcutSpaced, adaptShortcutText } from "./workspace-ui.js";
import { viewSelectionMode, tableLoadParams } from "./view-session.js";
import { CREDITS_SECTIONS, CREDITS_ENTRY, creditsSelection, creditsBackSelection } from "./credits-data.js";
import { shortChecksum, formatUpdateProgress } from "../update-check.js";
import { compressImageBase64, normalizeImageQuality, MIN_IMAGE_QUALITY, MAX_IMAGE_QUALITY, DEFAULT_IMAGE_QUALITY, MAX_IMAGE_EDGE } from "../image-compress.js";
import { revisionDocumentModel } from "./revision-doc.js";
import { threeWayMerge, resolveMergeChunks, conflictChunks, hasConflictMarkers, canUseMergeEditor } from "./merge-model.js";
import { rankResults } from "./fuzzy.js";
import { extractHeadings, activeHeadingIndex } from "./toc.js";
import { nextCtrlAStep } from "./selection.js";
import { moveTab, tabDropIndex } from "./tab-drag.js";
import { normalizeViewOptions, viewClasses, DENSITIES, FONTS, containerMaxWidth, MAX_WIDTH_MIN, validateMaxWidth } from "./view-options.js";
import { scrollAffordanceState } from "./scroll-affordance.js";
import { horizontalDragScrollVelocity } from "./drag-autoscroll.js";
import { appendPageRef, pageRefLine, isSingleBaselessLink, convertBaselessLinks } from "./page-refs.js";
import { moveBlock, moveBlockForSelection, deleteBlockAt, backspaceIntent, deleteIntent } from "./block-nav.js";
import { normalizeSections, partitionSidebar, moveSection, normalizeSidebarMode, nextSidebarMode, isSidebarToggleShortcut, pushRecentElement, compactRecentLimit, compactRecentShortcutIndex, firstWorkspaceElement } from "./sidebar-model.js";
import { filterLibraryElements, sortLibraryElements, libraryFilters, formatLibraryDate } from "./library-model.js";
import { sortTableRows, nextSort } from "./table-sort.js";
import { LIST_ITEM_KINDS, titleKeyOf, defaultListItems, normalizeListItems, listDisplayItems, editorListItems, addListItem, moveListItem } from "./list-model.js";
import { boardPropertyOrder, boardPropertiesValue, boardInsertIndex, boardCardTone, boardCardUsesModal } from "./board-model.js";
import { DEFAULT_REGIONAL, normalizeRegional, normalizeNumberFormat, formatNumber, numberParts, formatDateRegional, DECIMAL_SEPARATORS, THOUSANDS_SEPARATORS, REGIONAL_DATE_FORMATS, NUMBER_STYLES, NUMBER_RULE_OPS, NUMBER_RULE_COLORS, numberFraction, numberRuleColor } from "./number-format.js";
import { emptyGroup, emptyRule, normalizeFilter, filterIsEmpty, countRules, describeFilter, opsForColumn, applyFilter, effectiveFilter, normalizeGroupBy, describeGroupBy, groupRows, sortRows, DATE_BUCKETS, normalizeGroupDisplay, groupKeyString, applyGroupDisplay, reorderGroups, filterFields, isTitleColumnDef, visibleColumnKeys, hiddenColumnKeys, toggleVisibleColumn, columnLayout, layoutDisplayKeys, layoutHiddenKeys, moveColumnInLayout, setLayoutDivider, layoutToView, normalizeViewLayout, cleanFilterDraft } from "./filter-model.js";
import { parsePlace, formatPlace, parseCoords, formatCoords, clampLat, clampLng, worldPixel, latLngFromWorldPixel, tileView, tileUrl } from "./place.js";
import { relationConfig, relationTargets, relationSetValue, relationDisplayValue, relationExtras } from "./relation-model.js";
import { rollupConfig, rollupSources, rollupFieldOptions, formatRollupValue } from "./rollup-model.js";
import { PROPERTY_TYPES, TYPE_DEFAULTS, normalizeTypes, normalizeMeta, propertyEntries, visibleEntries, coerceValue, parsePropertyValue, optionsFor, statusColor, longShapeOf, longShapeFromConfig, inferType, rowPropertyEntries, columnSpecFor, propTypeForColumn, columnKeyFor, OPTION_COLORS, optionColorMap, optionNames, nextOptionColor, unlistedOptionValues, columnIcon, columnWidth, clampColumnWidth, columnOverflow, COLUMN_OVERFLOWS, DATE_FORMATS, DATE_DYNAMICS, DATE_DISPLAYS, DEFAULT_DATE_PATTERN, normalizeDateConfig, dateConfigForColumn, formatDateDisplay, formatDateValue, dateValueForInput, dateInputFollowsPattern, dateInputPattern, parseDateWithPattern, hiddenRowEntries, hasTitleColumn, rowPropertyVisibility, databasePropertyEntries, editableDatabasePropsPatch } from "./properties-model.js";
import { createHistory } from "./page-history.js";
import { createTable, parseTable, serializeTable, cellText, setCellText, insertRow, deleteRow, insertCol, deleteCol, setColWidth, setRowHeight, toggleHeaderRow, toggleHeaderCol, mergeCells, splitCell, cellCoverage, isMerged, clampTableSize, duplicateCol, duplicateRow, clearCol, clearRow, moveCell, nearAddButton, setColumnType, setColumnSort, parseColumnOptions, TABLE_COLUMN_TYPES } from "./table-block.js";
import { parseMarkdownBlocks, looksLikeMarkdown, todoInputRule } from "./md-blocks.js";
import { parseInlineConfig, serializeInlineConfig, newInlineConfig, upsertInlineView, deleteInlineView, setInlineActiveView, reorderInlineViews, updateInlineViewOptions, inlineViewOptions, buildInlineTableData } from "./inline-database.js";
import { inferNewRowFields } from "./row-defaults.js";
import { isSingleUrl, parseLinkLine, formatLinkLine, youtubeId } from "./link-block.js";
import { parseImageLine, formatImageLine, cropGeometry } from "./image-block.js";
import { clampPoint, clamp01, strokePx, layerBounds, hitTestLayer, arrowHeadPoints, drawLayers, textFont, wrapText, linePoints, lineMidpoint, lineEndTangent, resizeLayerFromHandle, resizeRotatedLayer, rotatePoint } from "./annotate.js";
import { DEFAULT_THEME_SETTINGS, GENERAL_SCHEMES, CODE_SCHEMES, THEME_HIGHLIGHT_COLORS, HIGHLIGHT_PALETTES, FONT_OPTIONS, CONTRAST_MIN, CONTRAST_MAX, normalizeThemeSettings, normalizeFontOptions, themeCssVars, normalizeSavedThemes, saveThemePreset, removeThemePreset, generalScheme, pickWelcomeThemes } from "./themes.js";
import { AI_TOOLS, aiTool, toolRequiresConfirmation, describeToolCall } from "../ai-tools.js";
import { AI_SHEET_DEFAULT_FRACTION, resolveAiPanelPlacement, clampAiSheetHeight, aiSheetHeightToFraction } from "./ai-sheet.js";
import { buildAiContext, aiContextLabel, clipText as clipAiText } from "./ai-context.js";
import { superMenuItems, themeMenuItems, filterSuperMenuItems, moveSuperSelection, isSuperMenuShortcut } from "./super-menu.js";

const api = window.baseless;
// Current OS for contextual shortcut labels: Cmd on macOS, Ctrl elsewhere.
const APP_PLATFORM = api.platform || (typeof navigator !== "undefined" && /mac/i.test(`${navigator.platform || ""} ${navigator.userAgent || ""}`) ? "darwin" : "linux");
const PRIMARY_MOD = shortcutModifier(APP_PLATFORM);

// Page undo/redo history: per page id, snapshots of {title, blocks} (runtime
// __uid fields stripped). Recorded on every page save; typing coalesces.
const pageHistories = new Map();
let applyingHistory = false;

function stripBlockRuntime(block) {
  const out = {};
  for (const [k, v] of Object.entries(block || {})) {
    if (k.startsWith("__")) continue;
    out[k] = v;
  }
  return out;
}

function pageSnapshotFrom(title, blocks) {
  return JSON.parse(JSON.stringify({
    title: title || "",
    blocks: (blocks || []).map(stripBlockRuntime),
  }));
}

function historyForPage(id) {
  let h = pageHistories.get(id);
  if (!h) { h = createHistory(100); pageHistories.set(id, h); }
  return h;
}

/** Record the page's current content snapshot (skipped while applying undo/redo
 *  and when unchanged). `coalesce` ms folds rapid typing into one undo step. */
function recordPageHistory(id, title, blocks, coalesce = 0) {
  if (applyingHistory) return;
  historyForPage(id).record(pageSnapshotFrom(title, blocks), { coalesce });
}

/** Apply a restored snapshot to the open page and persist it. */
async function applyPageSnapshot(id, snap) {
  const sel = state.selection;
  if (!(sel.kind === "page" && sel.id === id && sel.data)) return;
  applyingHistory = true;
  try {
    const blocks = JSON.parse(JSON.stringify(snap.blocks || []));
    blocks.forEach((b) => { b.__uid = blockEditorData().__uid.next++; });
    sel.data.blocks = blocks;
    sel.data.title = snap.title || "";
    clearTimeout(bodySaveTimer);
    await savePage(id, sel.data.title, blocks);
    const tab = state.tabs.find((t) => t.kind === "page" && t.id === id);
    if (tab) tab.title = sel.data.title;
    render();
  } finally {
    applyingHistory = false;
  }
}

async function undoPage(id) {
  const h = pageHistories.get(id);
  if (!h || !h.canUndo()) { showToast("Nothing to undo"); return; }
  const snap = h.undo();
  await applyPageSnapshot(id, snap);
}

async function redoPage(id) {
  const h = pageHistories.get(id);
  if (!h || !h.canRedo()) { showToast("Nothing to redo"); return; }
  const snap = h.redo();
  await applyPageSnapshot(id, snap);
}

/** True when the whole workspace is read-only (workspace.json readonly). */
function workspaceReadonly() {
  return isReadonlyMeta(state.meta);
}

/** View options (density/font/toc) of the current selection's data. */
function viewOptionsOf(data, kind) {
  if (!data) return normalizeViewOptions({});
  if (kind === "page") return normalizeViewOptions(data.view || data.properties || {});
  return normalizeViewOptions(data.view || {});
}

/** Change one or more view options on the currently open element. */
async function applyViewOption(kind, id, patch) {
  const r = await api.request("set_view_options", { kind, id, ...patch });
  if (!r.ok) { showToast(`View option failed: ${r.error}`); return; }
  const sel = state.selection;
  if (sel.kind === kind && sel.id === id && sel.data) {
    sel.data.view = r.result;
    if (kind === "database" && r.result.row_limit !== undefined) sel.data.row_limit = r.result.row_limit;
    if (kind === "page" && sel.data.properties) {
      if (r.result.density !== undefined) sel.data.properties.density = r.result.density;
      if (r.result.font !== undefined) sel.data.properties.font = r.result.font;
      if (r.result.toc !== undefined) sel.data.properties.toc = r.result.toc;
      if (r.result.max_width === null) delete sel.data.properties.max_width;
      else if (r.result.max_width !== undefined) sel.data.properties.max_width = r.result.max_width;
    }
  }
  // The sidebar element carries a `view` too (not critical to refresh here).
  rerenderMain();
}

/** True when the current workspace is the bundled read-only Documentation. */
function isBundledDocs() {
  return !!state.meta.guideRoot && state.root === state.meta.guideRoot;
}

/** Fill state.meta from a workspaceInfo response. */
function adoptMeta(info) {
  state.root = info.root;
  state.meta = {
    name: info.name || "",
    readonly: !!info.readonly,
    version: info.version || null,
    appVersion: info.appVersion || "",
    lastClient: info.lastClient || null,
    schemaVersion: info.schemaVersion || 0,
    migrations: info.migrations || null,
    guideRoot: info.guideRoot || "",
    icon: info.icon || null,
    iconColor: info.icon_color || info.iconColor || null,
    iconImage: info.icon_image || info.iconImage || null,
    sections: normalizeSections(info.sections),
    regional: normalizeRegional(info.regional),
  };
}

/** True when the current selection is read-only: workspace readonly or the
 *  element is locked (page/database). */
function currentReadonly() {
  if (workspaceReadonly()) return true;
  const sel = state.selection;
  if (sel && sel.data && isElementLocked(sel.data)) return true;
  return false;
}

function readStoredJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

const state = {
  root: "",
  meta: { name: "", readonly: false, version: null, appVersion: "", lastClient: null, schemaVersion: 0, migrations: null, guideRoot: "" }, // workspace.json meta (via workspaceInfo)
  elements: [], // root-level sidebar elements: {kind: "page"|"database", id, title, path}
  library: { elements: [], filter: "all", query: "" }, // flat Library view: all pages + databases
  selection: { kind: "welcome" },
  tabs: [],       // [{kind, id, title}] — tabs open in the main area
  activeTab: -1,
  expanded: new Set(), // sidebar tree: ids of expanded pages
  sidebarSections: { favorites: true, pages: true }, // collapsible sidebar sections
  sidebarMode: normalizeSidebarMode(localStorage.getItem("baseless.sidebarMode")), // expanded | compact | hidden
  sidebarOverlayOpen: false, // compact rail overlay (transient; closed on outside click/choice)
  recentElements: [], // most-recently-opened pages/databases: [{kind,id,title}] (newest first)
  embedOrigin: "",
  selectedBlocks: new Set(), // uids of blocks selected by marquee (block selection)
  propsPanelOpen: false, // right-side properties panel (locked page props / editable database props; hidden by default)
  propsExpandedOpen: true, // collapsible inline properties section under the icon
  tableSort: {},         // tableId -> { key: column label, dir: "asc"|"desc" } (session sort; cleared = custom row order)
  tablePage: {},         // tableId -> { limit } (loaded page size when the database has a row limit)
  tableView: {},         // tableId -> { activeViewId, draft, dirty, tempFilter } (views/filter state; persisted via set_view)  
  rowSelection: {},      // tableId -> Set(rowId) (checkbox-selected rows for bulk actions)
  inlineTables: {},      // inline scope key -> {pageId, inlineId, tableId, config, data, error, loading}
  pageMenu: null,        // { x, y } — page "…" menu in the upper-right of the page header
  revision: null,        // active Revision history mode: { kind, id, path, commits, selected, diff, ... }
  cardModal: null,       // board card page open in a modal: { pageId, fullscreen, previous: { selection, scroll } }
  sidebarWidth: (() => {
    const saved = Number(localStorage.getItem("baseless.sidebarWidth"));
    return Number.isFinite(saved) && saved >= 180 && saved <= 640 ? saved : 250;
  })(),
  history: [],          // navigation history: [{kind, id}]
  historyIndex: -1,
  queryText: "",
  queryResult: null,
  queryError: "",
  update: { status: "idle", info: null, error: "", path: "", sha256: "", progress: null }, // in-app update check (Settings → About)
  gitStatus: null, // latest Git hosting status for the current workspace
  gitBusy: "", // active slow Git operation id (sync/pull/push/merge/…) or empty
  gitBusyLabel: "",
  uiPrefs: { hideAppMenu: false, author: "", defaultAuthor: "", imageQuality: 80, canHideAppMenu: true }, // per-install UI preferences (from main process)
  theme: normalizeThemeSettings(readStoredJson("baseless.theme", null)), // install-wide theme settings
  welcomeThemes: null, // random theme previews on the welcome page (stable while shown)
  fontOptions: FONT_OPTIONS, // static fallback until system fonts are enumerated
  fontSource: null, // "fc-list" when installed fonts were loaded
  themePresets: normalizeSavedThemes(readStoredJson("baseless.themePresets", [])), // named saved themes
  settingsTab: "regional", // active tab in the Settings view: regional | themes | application | ai | maintenance | about
  ai: {
    prefs: { enabled: false, provider: "anthropic", model: "", effectiveModel: "", baseUrl: "", hasApiKey: false, needsKey: true, needsBaseUrl: false, isCli: false, claudeCliAvailable: false, providers: [], panelPosition: "auto" },
    workspace: { instructions: "", memory: "", skills: [], clientMemory: "", readonly: false },
    chats: [], activeChatId: null, open: false, busy: false, draft: "", error: "", pendingConfirm: null,
    sheetHeight: AI_SHEET_DEFAULT_FRACTION,
  },
};

// ---- Inline database scopes ----------------------------------------------
// Inline blocks use a synthetic view key (`inline:<pageId>:<inlineId>`) so
// their page-local views and session filters never touch the real database's
// saved views.
const INLINE_KEY_PREFIX = "inline:";

function isInlineKey(key) {
  return typeof key === "string" && key.startsWith(INLINE_KEY_PREFIX);
}

function inlineKeyFor(pageId, inlineId) {
  return `${INLINE_KEY_PREFIX}${pageId}:${inlineId}`;
}

function realTableId(key) {
  if (!isInlineKey(key)) return key;
  return state.inlineTables[key]?.tableId || key;
}

function ensureInlineScope(key, pageId, config) {
  let scope = state.inlineTables[key];
  if (!scope || scope.pageId !== pageId || scope.inlineId !== config.id) {
    scope = { pageId, inlineId: config.id, tableId: config.table_id, config, data: null, error: "", loading: false };
    state.inlineTables[key] = scope;
  } else {
    scope.config = config;
    scope.tableId = config.table_id;
  }
  return scope;
}

function findInlineBlockInPage(pageData, inlineId) {
  const blocks = Array.isArray(pageData?.blocks) ? pageData.blocks : [];
  for (const block of blocks) {
    if (block && block.type === "inlinedb") {
      const cfg = parseInlineConfig(block.text);
      if (cfg && cfg.id === inlineId) return { block, config: cfg };
    }
  }
  return null;
}

function findInlineKeyForViewId(viewId) {
  if (!viewId) return null;
  for (const [key, scope] of Object.entries(state.inlineTables)) {
    if (scope.config && (scope.config.views || []).some((v) => v.id === viewId)) return key;
  }
  const sel = state.selection;
  if (sel.kind === "page" && sel.data) {
    for (const block of sel.data.blocks || []) {
      if (block && block.type === "inlinedb") {
        const cfg = parseInlineConfig(block.text);
        if (cfg && (cfg.views || []).some((v) => v.id === viewId)) return inlineKeyFor(sel.id, cfg.id);
      }
    }
  }
  return null;
}

function tabKey(t) { return `${t.kind}:${t.inlineKey || t.id}`; }

/** Open a page/database in the current tab (or a new tab). */
function pushHistory(kind, id, extra = {}) {
  const cur = state.history[state.historyIndex];
  const inlineKey = extra.inlineKey || null;
  if (cur && cur.kind === kind && cur.id === id && (cur.inlineKey || null) === inlineKey) return;
  state.history = state.history.slice(0, state.historyIndex + 1);
  state.history.push({ kind, id, ...(inlineKey ? { inlineKey } : {}) });
  state.historyIndex = state.history.length - 1;
}

async function openElement(kind, id, { newTab = false, fromHistory = false } = {}) {
  if (newTab || state.activeTab < 0 || !state.tabs[state.activeTab]) {
    state.tabs.push({ kind, id, title: "" });
    state.activeTab = state.tabs.length - 1;
  } else {
    state.tabs[state.activeTab] = { kind, id, title: "" };
  }
  if (!fromHistory) pushHistory(kind, id);
  await loadElement(kind, id);
  syncActiveTabTitle();
  render();
}

async function goHistory(delta) {
  const next = state.historyIndex + delta;
  if (next < 0 || next >= state.history.length) return;
  state.historyIndex = next;
  const entry = state.history[next];
  // History navigation opens in the current tab (like a browser).
  if (state.activeTab < 0 || !state.tabs[state.activeTab]) {
    state.tabs.push({ kind: entry.kind, id: entry.id, title: "" });
    state.activeTab = state.tabs.length - 1;
  } else {
    state.tabs[state.activeTab] = { kind: entry.kind, id: entry.id, title: "" };
  }
  if (entry.kind === "database" && entry.inlineKey) await loadInlineDatabaseSelection(entry.inlineKey);
  else await loadElement(entry.kind, entry.id);
  syncActiveTabTitle();
  render();
}

async function switchTab(i) {
  if (i < 0 || i >= state.tabs.length) return;
  state.activeTab = i;
  const t = state.tabs[i];
  if (!t) return;
  pushHistory(t.kind, t.id, t.inlineKey ? { inlineKey: t.inlineKey } : {});
  if (t.kind === "database" && t.inlineKey) await loadInlineDatabaseSelection(t.inlineKey);
  else await loadElement(t.kind, t.id);
  render();
}

/** Switch the sidebar display mode (expanded icon+labels, compact icon rail,
 *  or hidden) and persist it per installation. */
function setSidebarMode(mode) {
  state.sidebarMode = normalizeSidebarMode(mode);
  state.sidebarOverlayOpen = false;
  try { localStorage.setItem("baseless.sidebarMode", state.sidebarMode); } catch { /* ignore */ }
  render();
}

function toggleSidebar() {
  setSidebarMode(nextSidebarMode(state.sidebarMode));
}

/** Push the active theme's CSS variables onto :root and persist the choice. */
function applyTheme() {
  const root = document.documentElement;
  for (const [k, v] of Object.entries(themeCssVars(state.theme, state.fontOptions))) root.style.setProperty(k, v);
  root.style.colorScheme = generalScheme(state.theme.general).dark ? "dark" : "light";
}
function updateTheme(next) {
  state.theme = normalizeThemeSettings(next, state.fontOptions);
  try { localStorage.setItem("baseless.theme", JSON.stringify(state.theme)); } catch { /* ignore */ }
  applyTheme();
}
function persistThemePresets() {
  try { localStorage.setItem("baseless.themePresets", JSON.stringify(state.themePresets)); } catch { /* ignore */ }
}

/** Show/hide the compact sidebar's full-sidebar overlay (class-only toggle so
 *  clicks outside don't lose their target; the panel contents are already in
 *  the DOM). */
function setSidebarOverlayOpen(open) {
  state.sidebarOverlayOpen = !!open;
  document.querySelector(".sidebar-compact")?.classList.toggle("overlay-open", state.sidebarOverlayOpen);
}
function closeSidebarOverlay() {
  if (state.sidebarOverlayOpen) setSidebarOverlayOpen(false);
}
function toggleSidebarOverlay() {
  setSidebarOverlayOpen(!state.sidebarOverlayOpen);
}

/** Expand every ancestor of the given element in the sidebar so the active row is visible. */
function revealInSidebar(kind, id) {
  const byId = new Map(state.elements.map((e) => [e.id, e]));
  let cur = byId.get(id);
  const seen = new Set();
  while (cur && cur.parent_id && !seen.has(cur.id)) {
    seen.add(cur.id);
    if (!state.expanded.has(cur.parent_id)) state.expanded.add(cur.parent_id);
    cur = byId.get(cur.parent_id);
  }
}

async function loadElement(kind, id) {
  if (kind === "library") { await loadLibrary(); return; }
  if (kind === "page") await loadPage(id);
  else await loadTable(id);
  revealInSidebar(kind, id);
  noteRecentElement(kind, id);
  syncActiveTabTitle();
}

/** Remember a page/database the user opened (newest first, max 5). */
function noteRecentElement(kind, id) {
  if (kind !== "page" && kind !== "database") return;
  const sel = state.selection;
  const entry = state.elements.find((e) => e.kind === kind && e.id === id);
  const dataTitle = sel.kind === kind && sel.id === id && sel.data ? (sel.data.title || sel.data.name || "") : "";
  state.recentElements = pushRecentElement(state.recentElements, { kind, id, title: dataTitle || entry?.title || id });
}

/** Re-fetch the flat Library list (all pages + databases). */
async function loadLibrary() {
  const r = await api.request("library");
  state.library.elements = r.ok ? (r.result.elements || []) : [];
  state.selection = { kind: "library" };
  render();
}

/** Open the Library view in the current tab (or a new tab). */
async function openLibrary({ newTab = false } = {}) {
  if (newTab || state.activeTab < 0 || !state.tabs[state.activeTab]) {
    state.tabs.push({ kind: "library", id: "library", title: "Library" });
    state.activeTab = state.tabs.length - 1;
  } else {
    state.tabs[state.activeTab] = { kind: "library", id: "library", title: "Library" };
  }
  await loadLibrary();
}

function syncActiveTabTitle() {
  const t = state.tabs[state.activeTab];
  if (!t || t.kind === "library") return;
  if (state.selection.kind !== t.kind || state.selection.id !== t.id) return;
  const d = state.selection.data;
  if (!d) return;
  t.title = d.title || d.name || t.id;
}

async function closeTab(i) {
  state.tabs.splice(i, 1);
  if (state.tabs.length === 0) {
    state.activeTab = -1;
    state.selection = { kind: "welcome" };
    render();
    return;
  }
  if (state.activeTab >= state.tabs.length) state.activeTab = state.tabs.length - 1;
  else if (i < state.activeTab) state.activeTab -= 1;
  const t = state.tabs[state.activeTab];
  if (t.kind === "database" && t.inlineKey) await loadInlineDatabaseSelection(t.inlineKey);
  else await loadElement(t.kind, t.id);
  render();
}

const el = (tag, attrs = {}, ...children) => {
  if (attrs == null) attrs = {};
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (k === "class") node.className = v;
    else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
    else if (v === null || v === undefined || v === false) continue; // e.g. disabled: null → not disabled
    else if (v === true) node.setAttribute(k, "");
    else node.setAttribute(k, v);
  }
  for (const c of children.flat()) {
    if (c == null) continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return node;
};

async function refresh() {
  const r = await api.request("sidebar");
  state.elements = r.ok ? r.result.elements : [];
  if (state.selection.kind === "library") {
    const lr = await api.request("library");
    state.library.elements = lr.ok ? (lr.result.elements || []) : [];
  }
}

let gitAutoCheckTimer = null;
let gitAutoCheckedRoot = null;

function refreshWorkspaceReloadButton() {
  const old = document.querySelector(".workspace-reload-btn");
  if (old) old.replaceWith(renderWorkspaceReloadButton());
}

async function runGitAutoCheck() {
  if (!api.gitAutoCheck || state.gitBusy) return;
  if (!(state.gitStatus && state.gitStatus.repo)) return;
  let r = null;
  try { r = await api.gitAutoCheck?.(); } catch { r = null; }
  if (r && r.ok && r.status) {
    state.gitStatus = r.status;
    refreshWorkspaceReloadButton();
  }
}

function scheduleGitAutoCheck(immediate = false) {
  if (gitAutoCheckTimer) { clearTimeout(gitAutoCheckTimer); gitAutoCheckTimer = null; }
  const st = state.gitStatus;
  const mins = st && st.repo ? Number(st.autoCheckMinutes ?? 5) : 0;
  if (!Number.isFinite(mins) || mins <= 0) return;
  const minutes = Math.max(1, Math.min(60, Math.round(mins)));
  const delay = immediate ? 0 : minutes * 60_000;
  gitAutoCheckTimer = setTimeout(async () => {
    gitAutoCheckTimer = null;
    await runGitAutoCheck();
    scheduleGitAutoCheck(false);
  }, delay);
}

async function refreshGitStatus() {
  try {
    const r = await api.gitStatus?.();
    state.gitStatus = r && r.ok ? r.status : null;
  } catch {
    state.gitStatus = null;
  }
  const rootChanged = gitAutoCheckedRoot !== state.root;
  gitAutoCheckedRoot = state.root;
  scheduleGitAutoCheck(rootChanged);
  return state.gitStatus;
}

async function refreshAiPrefs() {
  try {
    const r = await api.aiPrefs?.();
    if (r && r.ok && r.prefs) state.ai.prefs = { ...state.ai.prefs, ...r.prefs };
  } catch { /* AI is optional */ }
  if (!state.ai.prefs.enabled) state.ai.open = false;
}

async function refreshAiWorkspace() {
  try {
    const r = await api.aiWorkspaceRead?.();
    if (r && r.ok) {
      state.ai.workspace = {
        instructions: r.instructions || "",
        memory: r.memory || "",
        skills: Array.isArray(r.skills) ? r.skills : [],
        clientMemory: r.clientMemory || "",
        readonly: !!r.readonly,
      };
    }
  } catch { /* AI workspace files are optional */ }
}

async function refreshAiChats() {
  try {
    const r = await api.aiChats?.();
    if (r && r.ok) state.ai.chats = Array.isArray(r.chats) ? r.chats : [];
  } catch { state.ai.chats = []; }
  if (state.ai.activeChatId && !state.ai.chats.some((c) => c.id === state.ai.activeChatId)) state.ai.activeChatId = null;
}

async function reload() {
  const r = await api.request("ingest");
  if (!r.ok) {
    state.queryError = r.error;
    render();
    return;
  }
  await refresh();
  await refreshGitStatus();
  await refreshAiWorkspace();
  await reopenSelection();
  render();
}

async function reopenSelection() {
  const sel = state.selection;
  if (sel.kind === "library") { const r = await api.request("library"); state.library.elements = r.ok ? (r.result.elements || []) : []; return; }
  if (sel.kind === "page") await loadPage(sel.id);
  else if (sel.kind === "database" && sel.inlineKey) await loadInlineDatabaseSelection(sel.inlineKey);
  else if (sel.kind === "database") await loadTable(sel.id);
  if (sel.kind === "page" || sel.kind === "database") revealInSidebar(sel.kind, sel.id);
}

async function loadPage(id) {
  if (state.revision && (state.revision.kind !== "page" || state.revision.id !== id)) state.revision = null;
  const r = await api.request("page", { id });
  if (r.ok && r.result && isBundledDocs()) {
    r.result.blocks = (r.result.blocks || []).map((b) =>
      b && typeof b.text === "string" ? { ...b, text: adaptShortcutText(b.text, APP_PLATFORM) } : b);
  }
  state.pendingBody = undefined;
  state.selection = { kind: "page", id, data: r.ok ? r.result : null, error: r.ok ? "" : r.error };
  if (r.ok && r.result) {
    const h = historyForPage(id);
    // First load of this page: establish the baseline snapshot. Later reloads
    // (e.g. after an external change) update the current state without adding
    // an undo step.
    if (h.current() === null) h.record(pageSnapshotFrom(r.result.title, r.result.blocks));
  }
}

async function loadInlineTable(key) {
  const scope = state.inlineTables[key];
  if (!scope) return;
  scope.loading = true;
  try {
    let pageData = null;
    const sel = state.selection;
    if (sel.kind === "page" && sel.id === scope.pageId && sel.data) {
      pageData = sel.data;
    } else {
      const pg = await api.request("page", { id: scope.pageId });
      if (pg.ok) pageData = pg.result;
    }
    const located = pageData ? findInlineBlockInPage(pageData, scope.inlineId) : null;
    if (located) scope.config = located.config;
    if (!scope.config) {
      scope.data = null;
      scope.error = "Inline database block not found";
      return;
    }
    scope.tableId = scope.config.table_id;
    const r = await api.request("table", { tableId: scope.tableId, raw: true });
    if (!r.ok) {
      scope.data = null;
      scope.error = r.error || "Could not load database";
      return;
    }
    scope.data = buildInlineTableData(r.result, scope.config);
    scope.error = "";
    const st = tableViewState(key);
    if (!st.sessionView) st.activeViewId = scope.data.active_view_id ?? null;
    if (state.selection.kind === "database" && state.selection.inlineKey === key) {
      state.selection.data = scope.data;
      state.selection.error = scope.error;
    }
  } catch (e) {
    scope.data = null;
    scope.error = String((e && e.message) || e);
  } finally {
    scope.loading = false;
  }
}

async function loadInlineDatabaseSelection(key) {
  const scope = state.inlineTables[key];
  if (!scope) return false;
  await loadInlineTable(key);
  const tableId = scope.tableId;
  const data = scope.data;
  if (state.revision) state.revision = null;
  state.selection = { kind: "database", id: tableId, inlineKey: key, data, error: scope.error || "" };
  revealInSidebar("page", scope.pageId);
  return true;
}

/** Open an inline database in its full database view (optionally on a local view). */
async function openInlineDatabase(pageId, inlineId, { viewId = null, newTab = false } = {}) {
  let config = null;
  const cur = state.selection;
  if (cur.kind === "page" && cur.id === pageId && cur.data) config = findInlineBlockInPage(cur.data, inlineId)?.config || null;
  if (!config) {
    const pg = await api.request("page", { id: pageId });
    if (pg.ok) config = findInlineBlockInPage(pg.result, inlineId)?.config || null;
  }
  if (!config) { showToast("Inline database not found"); return; }
  const key = inlineKeyFor(pageId, config.id);
  ensureInlineScope(key, pageId, config);
  await loadInlineTable(key);
  if (viewId) await selectTableView(key, viewId);
  const scope = state.inlineTables[key];
  if (!scope || !scope.data) { showToast(scope?.error || "Could not open database"); return; }
  const tab = { kind: "database", id: scope.tableId, title: scope.data.name || "Untitled database", inlineKey: key };
  if (newTab || state.activeTab < 0 || !state.tabs[state.activeTab]) {
    state.tabs.push(tab);
    state.activeTab = state.tabs.length - 1;
  } else {
    state.tabs[state.activeTab] = tab;
  }
  pushHistory("database", scope.tableId, { inlineKey: key });
  state.expanded.add(pageId);
  state.selection = { kind: "database", id: scope.tableId, inlineKey: key, data: scope.data, error: scope.error || "" };
  syncActiveTabTitle();
  render();
}

async function loadTable(id) {
  if (isInlineKey(id)) { await loadInlineTable(id); return; }
  if (state.revision && (state.revision.kind !== "database" || state.revision.id !== id)) state.revision = null;
  // Metadata first: which view is active, the database row limit and the
  // views list. The row payload itself is fetched through `table` with the
  // active view's filter/sort/group applied by the core (paged when the
  // database has a row limit), so large tables never ship every row.
  const st = tableViewState(id);
  const prevPage = state.tablePage[id];
  const params = { tableId: id, ...tableLoadParams(st) };
  if (st.tempFilter) params.filter = st.tempFilter;
  if (st.tempSort) params.sort = st.tempSort;
  if (st.tempGroupBy) params.group_by = st.tempGroupBy;
  if (st.tempGroupDisplay) {
    params.hidden_groups = [...st.tempGroupDisplay.hidden];
    params.hide_ungrouped = !!st.tempGroupDisplay.hideUngrouped;
    params.group_order = st.tempGroupDisplay.order || [];
  }
  if (prevPage && prevPage.limit != null) params.limit = prevPage.limit;
  const r = await api.request("table", params);
  state.selection = { kind: "database", id, data: r.ok ? r.result : null, error: r.ok ? "" : r.error };
  if (r.ok && r.result) {
    const sessionView = !!(st && st.sessionView);
    const activeViewId = sessionView ? (st.activeViewId ?? null) : (r.result.active_view_id ?? null);
    const rowLimit = r.result.row_limit ?? null;
    // Keep the sidebar's view list in sync with the database's saved views.
    const elEntry = state.elements.find((e) => e.kind === "database" && e.id === id);
    if (elEntry) elEntry.views = (r.result.views || []).map((v) => ({ id: v.id, name: v.name, icon: v.icon || null, layout: v.layout || "table" }));
    if (document.querySelector(".sidebar .items")) refreshSidebarItems();
    state.tableView[id] = {
      activeViewId,
      draft: st && st.draft ? st.draft : null,
      dirty: !!(st && st.dirty),
      tempFilter: st && st.tempFilter ? st.tempFilter : null,
      tempSort: st && st.tempSort ? st.tempSort : null,
      tempGroupBy: st && st.tempGroupBy ? st.tempGroupBy : null,
      tempGroupDisplay: st && st.tempGroupDisplay ? st.tempGroupDisplay : null,
      tempColumnLayout: st && st.tempColumnLayout ? st.tempColumnLayout : null,
      sessionView,
    };
    // Page size: the database row limit (or null = all rows). Never carry a
    // larger page from a previous table session than the limit allows unless
    // the user already pressed Load more.
    const pageLimit = prevPage && prevPage.limit != null ? prevPage.limit : rowLimit;
    state.tablePage[id] = { limit: pageLimit };
    if (prevPage && prevPage.limit != null && (rowLimit == null || prevPage.limit <= rowLimit)) state.tablePage[id].limit = prevPage.limit;
  }
}

/** True when the loaded table response is a page of a larger result set. */
function isTablePaged(data) {
  return !!(data && data.has_more);
}

/** Re-fetch the current table after a state change (filter/sort/group/view). */
async function reloadTableData(id) {
  await loadTable(id);
  rerenderMain();
}

/** Load the next page of the current table (append in place, keep scroll). */
async function loadMoreRows(tableId) {
  const sel = state.selection;
  if (sel.kind !== "database" || sel.id !== tableId || !sel.data) return;
  const data = sel.data;
  const page = state.tablePage[tableId] || { limit: null };
  const loaded = data.loaded || 0;
  const pageSize = page.limit || data.row_limit || 50;
  const st = tableViewState(tableId);
  const params = { tableId, ...tableLoadParams(st) };
  if (st.tempFilter) params.filter = st.tempFilter;
  if (st.tempSort) params.sort = st.tempSort;
  if (st.tempGroupBy) params.group_by = st.tempGroupBy;
  if (st.tempGroupDisplay) {
    params.hidden_groups = [...st.tempGroupDisplay.hidden];
    params.hide_ungrouped = !!st.tempGroupDisplay.hideUngrouped;
    params.group_order = st.tempGroupDisplay.order || [];
  }
  // Ask for everything loaded so far plus one more page to keep one
  // canonical response (simple, correct ordering across groups).
  params.limit = loaded + pageSize;
  const r = await api.request("table", params);
  if (!r.ok) { showToast(r.error || "Load more failed"); return; }
  // Preserve scroll position of the main scroll container.
  const main = document.querySelector("main.main");
  const scrollTop = main ? main.scrollTop : 0;
  state.selection.data = r.result;
  state.tablePage[tableId] = { limit: loaded + pageSize };
  rerenderMain();
  const m2 = document.querySelector("main.main");
  if (m2) m2.scrollTop = scrollTop;
}

/** Current view/filter/edit state of a database table (created lazily). */
function tableViewState(tableId) {
  if (!state.tableView[tableId]) state.tableView[tableId] = { activeViewId: null, draft: null, dirty: false, tempFilter: null, tempSort: null, tempGroupBy: null, tempGroupDisplay: null, sessionView: false };
  return state.tableView[tableId];
}

/** Effective group display settings for a table: temporary > active view > default. */
function effectiveGroupDisplay(tableId, data) {
  const st = tableViewState(tableId);
  if (st.tempGroupDisplay) return st.tempGroupDisplay;
  const active = st.activeViewId ? (data.views || []).find((v) => v.id === st.activeViewId) : null;
  return normalizeGroupDisplay(active || null);
}

/** Effective sort list for a table: temporary sort > active view's sort > null. */
function effectiveSorts(tableId, data) {
  const st = tableViewState(tableId);
  if (st.tempSort) return st.tempSort;
  const active = st.activeViewId ? (data.views || []).find((v) => v.id === st.activeViewId) : null;
  return active && Array.isArray(active.sort) && active.sort.length ? active.sort : null;
}

/** Effective group-by for a table: temporary group-by > active view's group-by > null. */
function effectiveGroupBy(tableId, data) {
  const st = tableViewState(tableId);
  if (st.tempGroupBy) return st.tempGroupBy;
  const active = st.activeViewId ? (data.views || []).find((v) => v.id === st.activeViewId) : null;
  return active ? normalizeGroupBy(active.group_by) : null;
}

/** Values for a newly added row so it matches the active filter and group. */
function rowDefaultsFields(tableId, data, fields = {}, group = null) {
  const st = tableViewState(tableId);
  const views = data?.views || [];
  return inferNewRowFields({
    filter: effectiveFilter(st, views),
    groupBy: effectiveGroupBy(tableId, data || {}),
    group,
    defs: data?.column_defs || [],
    fields,
  });
}

/** Rows as displayed for a table: active filter + view's visible columns. */
function displayTableRows(tableId, data) {
  const st = tableViewState(tableId);
  const views = data.views || [];
  const defs = data.column_defs || [];
  const filter = effectiveFilter(st, views);
  let rows = filterIsEmpty(filter) ? (data.rows || []).slice() : applyFilter(data.rows || [], filter, defs);
  return rows;
}

/** Rows as displayed for a table after sort (view/temp sort or session sort). */
function displaySortedRows(tableId, data) {
  const rows = displayTableRows(tableId, data);
  const defs = data.column_defs || [];
  const sorts = effectiveSorts(tableId, data);
  if (sorts) return sortRows(rows, sorts, defs);
  const session = state.tableSort[tableId] || null;
  if (session) return sortTableRows(rows, session.key, session.dir);
  return rows;
}

/** Header-sort state for a column: view sort list (by column key) or session sort. */
function headerSortState(tableId, data, c) {
  const def = columnDefByLabel(data.column_defs || [], c);
  const sorts = effectiveSorts(tableId, data);
  if (sorts) {
    const hit = sorts.find((s) => (def ? s.field === def.key : false) || s.field === c);
    return hit ? { key: c, dir: hit.direction, viewSort: true } : null;
  }
  const session = state.tableSort[tableId];
  return session && session.key === c ? { key: c, dir: session.dir, viewSort: false } : null;
}

/** Clicking a column header cycles asc → desc → off. With an active view the
 *  view's sort list is edited (persisted via upsert_view); otherwise the
 *  session-only sort is set. */
async function cycleHeaderSort(tableId, data, c) {
  const def = columnDefByLabel(data.column_defs || [], c);
  if (!def) return;
  const cur = headerSortState(tableId, data, c);
  const st = tableViewState(tableId);
  const active = st.activeViewId ? (data.views || []).find((v) => v.id === st.activeViewId) : null;
  if (active) {
    if (data.locked || currentReadonly()) return;
    const nextDir = !cur ? "asc" : cur.dir === "asc" ? "desc" : null;
    const others = (active.sort || []).filter((s) => s.field !== def.key);
    const sorts = nextDir ? [...others, { field: def.key, direction: nextDir }] : others;
    const res = await dbRequest("upsert_view", { id: active.id, name: active.name, sort: sorts });
    if (res) await reloadTable(tableId);
    return;
  }
  const next = nextSort(st.tableSort[tableId] || null, c);
  if (next) state.tableSort[tableId] = next; else delete state.tableSort[tableId];
  rerenderMain();
}

/** Column layout `{ keys, visibleCount }` for the active view: the saved
 *  view's visible/hidden lists, or the session layout when no saved view is
 *  active (ADR-0017 §9). */
function currentColumnLayout(tableId, data) {
  const st = tableViewState(tableId);
  const active = st.activeViewId ? (data.views || []).find((v) => v.id === st.activeViewId) : null;
  const view = active || st.tempColumnLayout || null;
  return columnLayout(data.column_defs || [], view);
}

/** Visible column labels in display order for a table (view layout aware:
 *  columns below the divider are hidden; the title column is locked visible
 *  and the order is the layout order). */
function displayTableColumns(tableId, data) {
  const defs = data.column_defs || [];
  const cols = (data.columns || []).filter((c) => c !== "id");
  const layout = currentColumnLayout(tableId, data);
  const wanted = new Set();
  const order = [];
  for (const k of layoutDisplayKeys(layout)) {
    const d = defs.find((x) => x.key === k);
    const label = d ? (d.label || d.key) : k;
    wanted.add(label);
    order.push(label);
  }
  for (const d of defs) if (isTitleColumnDef(d) && cols.includes(d.label || d.key)) wanted.add(d.label || d.key);
  // Model order when nothing is customized and no view is active.
  const hasView = !!(tableViewState(tableId).activeViewId) || !!tableViewState(tableId).tempColumnLayout;
  if (!hasView) return cols.filter((c) => wanted.has(c));
  return order.filter((c) => cols.includes(c));
}

/** Current data of the open database (when that database is selected). */
function currentTableData(tableId) {
  if (isInlineKey(tableId)) return state.inlineTables[tableId]?.data || null;
  const sel = state.selection;
  return sel.kind === "database" && !sel.inlineKey && sel.id === tableId ? sel.data : null;
}

/** Save a column layout on the active view (persisted via upsert_view) or as
 *  session state when the "All rows" tab is active. */
async function saveColumnLayout(tableId, data, layout) {
  const st = tableViewState(tableId);
  const active = st.activeViewId ? (data.views || []).find((v) => v.id === st.activeViewId) : null;
  const locked = !!(data.locked || currentReadonly());
  if (locked) return;
  const defs = data.column_defs || [];
  const { visible_columns, hidden_columns } = layoutToView(layout, defs);
  if (active) {
    const res = await dbRequest("upsert_view", { id: active.id, name: active.name, visible_columns: visible_columns || null, hidden_columns: hidden_columns || [] });
    if (!res) return;
    await reloadTable(tableId);
    return;
  }
  st.tempColumnLayout = visible_columns == null && !hidden_columns ? null : { visible_columns, hidden_columns };
  rerenderMain();
}

/** Toggle one column hidden/visible in the active view (or session), then save. */
async function toggleColumnVisibility(tableId, data, def, hide) {
  const st = tableViewState(tableId);
  const active = st.activeViewId ? (data.views || []).find((v) => v.id === st.activeViewId) : null;
  const view = active || st.tempColumnLayout || null;
  const cur = view ? (Array.isArray(view.visible_columns) && view.visible_columns.length ? view.visible_columns : null) : null;
  const hid = view && Array.isArray(view.hidden_columns) ? view.hidden_columns : null;
  const { visible_columns, hidden_columns } = toggleVisibleColumn(data.column_defs || [], cur, hid, def.key, hide);
  await saveColumnLayout(tableId, data, columnLayout(data.column_defs || [], { visible_columns, hidden_columns }));
}

/** Save group display settings (hidden groups / hide ungrouped / order) on the
 *  active view when one is active and editable, else as temporary state.
 *  Re-renders (or reloads after persisting). */
async function saveGroupDisplay(tableId, data, display) {
  const st = tableViewState(tableId);
  const active = st.activeViewId ? (data.views || []).find((v) => v.id === st.activeViewId) : null;
  const hidden_groups = [...display.hidden];
  const hide_ungrouped = !!display.hideUngrouped;
  const group_order = [...display.order];
  if (active && !data.locked && !currentReadonly()) {
    const res = await dbRequest("upsert_view", { id: active.id, name: active.name, hidden_groups, hide_ungrouped, group_order });
    if (!res) return;
    await reloadTable(tableId);
    return;
  }
  st.tempGroupDisplay = display;
  if (isTablePaged(data)) { await loadTable(tableId); }
  rerenderMain();
}

/** Select a view. In a writable, unlocked database this persists the choice
 *  via set_view; in a read-only workspace or locked database it switches the
 *  view for this session only (views remain accessible without edits). */
async function selectTableView(tableId, viewId) {
  const initialData = currentTableData(tableId);
  const mode = viewSelectionMode({ readonly: currentReadonly(), locked: !!(initialData && initialData.locked) });
  let selected = viewId || null;
  if (mode === "persist") {
    const res = await dbRequest("set_view", { tableId, viewId: selected });
    if (!res) return;
    selected = res.active_view_id ?? null;
  }
  const st = tableViewState(tableId);
  st.activeViewId = selected;
  st.sessionView = mode === "session";
  st.tempFilter = null;
  st.tempSort = null;
  st.tempGroupBy = null;
  st.tempGroupDisplay = null;
  st.draft = null;
  st.dirty = false;
  delete state.tablePage[tableId]; // back to the database row limit for the new view
  await reloadTable(tableId);
}

/** Toggle the lock on a page or database (set_locked), then refresh. */
async function toggleLocked(kind, id, locked) {
  const r = await api.request("set_locked", { kind, id, locked });
  if (!r.ok) { showToast(`Lock failed: ${r.error}`); return; }
  await reload();
  await reopenSelection();
  render();
  showToast(locked ? "Locked (read-only)" : "Unlocked");
}

async function savePage(id, title, blocks, properties, historyOpts = {}) {
  const r = await api.request("save_page", { id, title, blocks, ...(properties ? { properties } : {}) });
  if (r.ok) {
    const sel = state.selection;
    if (sel.kind === "page" && sel.id === id && sel.data) {
      // Keep the client-side block objects (they carry __uid and are what the
      // editor/DOM reference); only adopt server-side properties. Replacing
      // `data` wholesale would orphan the blocks the DOM is currently editing.
      sel.data.title = r.result.title;
      sel.data.properties = r.result.properties;
      sel.data.body = r.result.body;
    }
    // Record the saved content for page undo/redo (typing coalesces).
    recordPageHistory(id, r.result.title, (sel.kind === "page" && sel.id === id && sel.data ? sel.data.blocks : blocks), historyOpts.coalesce || 0);
    await refresh();
  } else {
    state.queryError = r.error;
  }
  return r;
}

let bodySaveTimer = null;
function scheduleBodySave() {
  clearTimeout(bodySaveTimer);
  bodySaveTimer = setTimeout(async () => {
    const sel = state.selection;
    if (sel.kind !== "page" || !sel.data) return;
    await savePage(sel.id, sel.data.title || "", sel.data.blocks || [], undefined, { coalesce: 1200 });
    // Do not re-render the editor: the editable is the source of focus/cursor.
    // Refresh only the sidebar so the title/order follows.
    await refresh();
    const items = document.querySelector(".sidebar .items");
    if (items) items.replaceWith(renderSidebarItems());
  }, 500);
}

/** Rename a database from its in-view title input (rename_element). */
async function renameDatabase(id, name) {
  const r = await api.request("rename_element", { kind: "database", id, title: name });
  if (!r.ok) { showToast(r.error || "Rename failed"); return; }
  if (state.selection.kind === "database" && state.selection.id === id && state.selection.data) {
    state.selection.data.name = name;
  }
  const tab = state.tabs.find((t) => t.kind === "database" && t.id === id);
  if (tab) tab.title = name;
  await refresh();
  render();
}

function saveTitle(id, title) {
  const sel = state.selection;
  if (sel.kind !== "page" || !sel.data) return;
  savePage(id, title, sel.data.blocks || []).then(async () => {
    await refresh();
    const tab = state.tabs.find((t) => t.kind === "page" && t.id === id);
    if (tab) tab.title = title;
    const items = document.querySelector(".sidebar .items");
    if (items) items.replaceWith(renderSidebarItems());
    const strip = document.querySelector(".topstrip");
    if (strip) strip.replaceWith(renderTopStrip());
    if (state.cardModal && state.selection.id === id) {
      const mt = document.querySelector(".card-modal-title");
      if (mt) mt.textContent = title || "Untitled";
    }
  });
}

// ---------------------------------------------------------------------------
// Block model + Notion-style block editor
// ---------------------------------------------------------------------------
// A block: { type, text, checked? }. Types: paragraph, h1, h2, h3, bullet,
// numbered, todo, quote, code, divider, raw. The core serializes blocks to
// markdown on save and parses them back on load, so markdown is the on-disk format.

const BLOCK_COMMANDS = [
  { type: "__page", keywords: ["page", "child", "subpage", "sub-page"], label: "Page", hint: "Create a child page inside this page" },
  { type: "__linkpage", keywords: ["link", "link-to-page", "link to page", "reference", "mention", "page link"], label: "Link to page", hint: "Link to an existing page with its icon and title" },
  { type: "__database", keywords: ["database", "db", "table", "child"], label: "Database", hint: "Create a database inside this page" },
  { type: "__inlinedb", keywords: ["inline", "inline-database", "inline database", "embedded database", "embed database", "database"], label: "Inline database", hint: "Embed a database in this page (existing or new)" },
  { type: "paragraph", keywords: ["text", "paragraph", "p"], label: "Text", hint: "Just start typing" },
  { type: "h1", keywords: ["h1", "heading", "title"], label: "Heading 1", hint: "Big section title" },
  { type: "h2", keywords: ["h2", "heading"], label: "Heading 2", hint: "Medium section title" },
  { type: "h3", keywords: ["h3", "heading"], label: "Heading 3", hint: "Small section title" },
  { type: "h4", keywords: ["h4", "heading"], label: "Heading 4", hint: "Tiny section title" },
  { type: "bullet", keywords: ["bullet", "list", "ul", "unordered"], label: "Bulleted list", hint: "Simple list" },
  { type: "numbered", keywords: ["numbered", "ordered", "ol", "number"], label: "Numbered list", hint: "List with numbers" },
  { type: "todo", keywords: ["todo", "task", "checkbox", "check"], label: "To-do list", hint: "Track tasks with checkboxes" },
  { type: "quote", keywords: ["quote", "blockquote"], label: "Quote", hint: "Capture a quote" },
  { type: "code", keywords: ["code", "codeblock", "pre"], label: "Code", hint: "Capture a code snippet" },
  { type: "divider", keywords: ["divider", "hr", "separator", "line"], label: "Divider", hint: "Visually divide blocks" },
  { type: "__image", keywords: ["image", "img", "picture", "photo", "picture", "asset"], label: "Image", hint: "Insert an image from a file" },
  { type: "table", keywords: ["table", "grid", "spreadsheet", "sheet"], label: "Table", hint: "Insert a table with rows, columns and merges" },
];

const TEXT_TYPES = new Set(["paragraph", "h1", "h2", "h3", "h4", "bullet", "numbered", "todo", "quote"]);

function newBlock(type = "paragraph", text = "", checked = false, depth = 0) {
  const b = type === "todo" ? { type, text, checked } : { type, text };
  if (depth > 0) b.depth = depth;
  return b;
}

const LIST_TYPES = new Set(["bullet", "numbered", "todo"]);
const NON_EDITABLE_BLOCKS = new Set(["divider", "image", "link", "table", "inlinedb", "pagelink"]);

/** Table and inline database blocks can opt into near-full-width layout. */
function blockIsFullWidth(block) {
  if (!block) return false;
  if (block.type === "table") return parseTable(block.text).full_width === true;
  if (block.type === "inlinedb") return parseInlineConfig(block.text)?.full_width === true;
  return false;
}

/** Toggle the remembered full-width flag inside a table or inline DB block. */
function toggleBlockFullWidth(block, blocks) {
  if (!block) return false;
  if (block.type === "table") {
    const model = parseTable(block.text);
    block.text = serializeTable({ ...model, full_width: !model.full_width });
    return true;
  }
  if (block.type === "inlinedb") {
    const cfg = parseInlineConfig(block.text);
    if (!cfg) return false;
    cfg.full_width = !cfg.full_width;
    block.text = serializeInlineConfig(cfg);
    const sel = state.selection;
    if (sel.kind === "page" && sel.id && sel.data) {
      const scope = state.inlineTables[inlineKeyFor(sel.id, cfg.id)];
      if (scope) scope.config = cfg;
    }
    return true;
  }
  return false;
}

/** Unique block id for DOM/state mapping (not persisted). */
let blockSeq = 0;
function tagBlocks(blocks) {
  return { ...blocks };
}

function blockEditorData() {
  const d = state.selection.kind === "page" ? state.selection.data : null;
  if (!d) return null;
  if (!d.blocks) d.blocks = [];
  if (!d.__uid) d.__uid = { next: 1 };
  // An empty page always has one empty paragraph to type into (like Notion).
  if (d.blocks.length === 0) {
    const p = newBlock("paragraph", "");
    p.__uid = d.__uid.next++;
    d.blocks.push(p);
  }
  if (!d.blocks.every((b) => b.__uid)) d.blocks.forEach((b) => { b.__uid = d.__uid.next++; });
  return d;
}

function editorBlocks() {
  return blockEditorData()?.blocks ?? [];
}

function blocksCommit() {
  scheduleBodySave();
}

/** Slash-menu state: { blockUid, query, index } */
let slash = null;

function openSlash(blockUid, query = "") {
  slash = { blockUid, query, index: 0 };
  renderSlashMenu();
}

function closeSlash() {
  if (!slash) return;
  slash = null;
  renderSlashMenu();
}

function filteredCommands() {
  const q = (slash?.query || "").toLowerCase();
  if (!q) return BLOCK_COMMANDS;
  return BLOCK_COMMANDS.filter((c) => c.keywords.some((k) => k.includes(q)) || c.label.toLowerCase().includes(q));
}

function renderSlashMenu() {
  let menu = document.querySelector(".slash-menu");
  const editor = document.querySelector(".block-editor");
  if (!slash || !editor) {
    menu?.remove();
    return;
  }
  if (!menu) {
    // Fixed-position so the menu floats above the whole app frame instead of
    // being clipped by the scrollable editor column.
    menu = el("div", { class: "slash-menu" });
    document.body.append(menu);
  }
  const items = filteredCommands();
  menu.replaceChildren(
    ...[
      ...items.map((c, i) =>
        el(
          "button",
          {
            class: `slash-item${i === slash.index ? " active" : ""}`,
            onmousedown: (e) => {
              e.preventDefault();
              applyCommand(c.type);
            },
          },
          el("span", { class: "slash-label" }, c.label),
          el("span", { class: "slash-hint" }, c.hint),
        ),
      ),
      items.length === 0 ? el("div", { class: "slash-empty" }, "No matching blocks") : null,
    ].filter(Boolean),
  );
  // Keep the active item scrolled into view when navigating with arrows.
  const activeItem = menu.querySelector(".slash-item.active");
  if (activeItem) {
    const mr = menu.getBoundingClientRect();
    const ar = activeItem.getBoundingClientRect();
    if (ar.top < mr.top) menu.scrollTop -= mr.top - ar.top + 4;
    else if (ar.bottom > mr.bottom) menu.scrollTop += ar.bottom - mr.bottom + 4;
  }
  // Position near the active block in viewport coordinates (the editor
  // scrolls, and the menu is fixed so it can overlay the app frame).
  const row = document.querySelector(`[data-block-uid="${slash.blockUid}"]`);
  if (row) {
    const rr = row.getBoundingClientRect();
    const mr = menu.getBoundingClientRect();
    const vw = window.innerWidth, vh = window.innerHeight;
    let left = rr.left + 40;
    if (left + mr.width > vw - 8) left = vw - mr.width - 8;
    let top = rr.bottom + 4;
    if (top + mr.height > vh - 8) {
      // Not enough room below: flip above the block.
      top = Math.max(8, rr.top - mr.height - 4);
    }
    menu.style.left = `${Math.round(left)}px`;
    menu.style.top = `${Math.round(top)}px`;
  }
}

async function createChildElement(kind, slashUid) {
  // Create a page/database as a child of the currently open page and open it.
  const sel = state.selection;
  if (sel.kind !== "page" || !sel.data) return;
  const parentId = sel.id;
  const blocks = editorBlocks();
  const b = blocks.find((x) => x.__uid === slashUid);
  const prefix = b && typeof b.text === "string" ? b.text.replace(/\s*\/[^\s]*$/, "").trimEnd() : "";
  const title = kind === "page" ? "Untitled" : "Untitled database";
  const r = await api.request("create", { kind, title, parent_id: parentId });
  if (!r.ok) { console.warn(r.error); return; }
  state.expanded.add(parentId);
  // Ingest + refresh so the new element (and its parent link) is indexed before we open it.
  await api.request("ingest");
  await refresh();
  if (kind === "page") {
    // Leave a link to the new page in the block we were typing in: the block
    // becomes "[[DOC-id]]" (rendered with the page's icon + title).
    if (b) {
      b.text = `${prefix}${prefix ? " " : ""}[[${r.result.id}]]`.replace(/^\s+/, "");
      // Flush the save now: the debounced save would read the (new) selection
      // after we navigate away, losing this block edit.
      clearTimeout(bodySaveTimer);
      await savePage(sel.id, sel.data.title || "", editorBlocks());
    }
    await openElement("page", r.result.id);
    render();
    // Open the new page with the title field focused (ready to type its name).
    requestAnimationFrame(() => {
      const t = document.querySelector(".page-title");
      if (t) { t.focus(); t.select(); }
    });
  } else {
    if (b && typeof b.text === "string") {
      b.text = prefix;
      clearTimeout(bodySaveTimer);
      await savePage(sel.id, sel.data.title || "", editorBlocks());
    }
    await openElement(kind, r.result.id);
    render();
  }
}

/** Insert an inline database block at the slash-command block. */
async function insertInlineDatabaseBlock(slashUid, tableId) {
  const sel = state.selection;
  if (sel.kind !== "page" || !sel.data) return false;
  const config = newInlineConfig(tableId);
  const blocks = editorBlocks();
  const b = blocks.find((x) => x.__uid === slashUid);
  const prefix = b && typeof b.text === "string" ? b.text.replace(/\s*\/[^\s]*$/, "").trimEnd() : "";
  const block = newBlock("inlinedb", serializeInlineConfig(config));
  block.__uid = blockEditorData().__uid.next++;
  if (b) {
    const at = blocks.indexOf(b);
    if (prefix) {
      b.text = prefix;
      b.type = "paragraph";
      blocks.splice(at + 1, 0, block);
    } else {
      blocks.splice(at, 1, block);
    }
  } else {
    blocks.push(block);
  }
  const idx = blocks.indexOf(block);
  const next = blocks[idx + 1];
  if (!next || next.type !== "paragraph" || (next.text || "").trim()) {
    const after = newBlock("paragraph", "");
    after.__uid = blockEditorData().__uid.next++;
    blocks.splice(idx + 1, 0, after);
  }
  blocksCommit();
  clearTimeout(bodySaveTimer);
  const save = await savePage(sel.id, sel.data.title || "", blocks);
  if (!save.ok) { showToast(save.error || "Could not save page"); return false; }
  const key = inlineKeyFor(sel.id, config.id);
  state.expanded.add(sel.id);
  ensureInlineScope(key, sel.id, config);
  await loadInlineTable(key);
  if (document.querySelector(".sidebar .items")) refreshSidebarItems();
  rerenderMain();
  return true;
}

/** "/inline-database" chooser: embed an existing database or create a new one. */
function openInlineDatabaseChooser(slashUid) {
  const overlay = el("div", { class: "confirm-overlay" });
  const close = () => overlay.remove();
  const dbs = state.elements.filter((e) => e.kind === "database");
  let mode = dbs.length ? "existing" : "new";
  const err = el("div", { class: "form-warning", role: "alert" });
  const existingSel = el("select", { class: "form-input" },
    ...dbs.map((d) => el("option", { value: d.id }, d.title || d.id)));
  const newName = el("input", { class: "confirm-input", type: "text", value: "Untitled database", placeholder: "Database name" });
  const existingRadio = el("input", { type: "radio", name: "inline-db-mode" });
  existingRadio.checked = mode === "existing";
  existingRadio.disabled = dbs.length === 0;
  const newRadio = el("input", { type: "radio", name: "inline-db-mode" });
  newRadio.checked = mode === "new";
  const body = el("div", { class: "inline-db-chooser-body" });
  const draw = () => {
    existingRadio.checked = mode === "existing";
    newRadio.checked = mode === "new";
    const field = (child) => el("div", { class: "inline-db-choice-field" }, child);
    body.replaceChildren(
      el("label", { class: "inline-db-choice" },
        existingRadio,
        el("span", {},
          el("strong", {}, "Use an existing database"),
          el("span", { class: "form-hint" }, dbs.length ? "Choose a database from this workspace." : "No databases in this workspace yet."),
        ),
      ),
      ...(mode === "existing" && dbs.length ? [field(existingSel)] : []),
      el("label", { class: "inline-db-choice" },
        newRadio,
        el("span", {},
          el("strong", {}, "Create a new database"),
          el("span", { class: "form-hint" }, "Adds a new database as a child of this page."),
        ),
      ),
      ...(mode === "new" ? [field(newName)] : []),
    );
  };
  existingRadio.addEventListener("change", () => { if (existingRadio.checked) { mode = "existing"; draw(); } });
  newRadio.addEventListener("change", () => { if (newRadio.checked) { mode = "new"; draw(); } });
  draw();
  const submit = async () => {
    err.textContent = "";
    let tableId = "";
    if (mode === "new") {
      const title = newName.value.trim() || "Untitled database";
      const pageId = state.selection.kind === "page" ? state.selection.id : null;
      const r = await api.request("create", { kind: "database", title, parent_id: pageId });
      if (!r.ok) { err.textContent = r.error || "Could not create database"; return; }
      tableId = r.result.id;
      await api.request("ingest");
      await refresh();
      if (pageId) state.expanded.add(pageId);
    } else {
      tableId = existingSel.value;
      if (!tableId) { err.textContent = "Choose a database."; return; }
    }
    close();
    await insertInlineDatabaseBlock(slashUid, tableId);
  };
  overlay.append(el("div", { class: "confirm-dialog inline-db-chooser" },
    el("h3", {}, "Inline database"),
    el("div", { class: "form-hint" }, "Embed a database in this page. Its views stay exclusive to this page; the rows and columns come from the database."),
    body,
    err,
    el("div", { class: "form-actions" },
      el("button", { class: "small-btn", type: "button", onclick: close }, "Cancel"),
      el("button", { class: "small-btn primary", type: "button", onclick: submit }, "Insert database"),
    ),
  ));
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(); });
  overlay.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { e.preventDefault(); close(); }
    if (e.key === "Enter" && e.target?.tagName === "INPUT") { e.preventDefault(); submit(); }
  });
  document.body.append(overlay);
  if (mode === "existing" && dbs.length) existingSel.focus(); else newName.focus();
}

// Picker for "/link-to-page": choose an existing page to reference.
let linkPagePicker = null; // { slashUid }

function closeLinkPagePicker() {
  linkPagePicker = null;
  document.querySelector(".linkpage-picker")?.remove();
}

function openLinkPagePicker(slashUid) {
  linkPagePicker = { slashUid };
  renderLinkPagePicker("");
}

function renderLinkPagePicker(query) {
  document.querySelector(".linkpage-picker")?.remove();
  if (!linkPagePicker) return;
  const blocks = editorBlocks();
  const b = blocks.find((x) => x.__uid === linkPagePicker.slashUid);
  const anchor = b ? document.querySelector(`[data-block-uid="${b.__uid}"]`) : null;
  const pages = state.elements.filter((e) => e.kind === "page" && (!query || (e.title || "").toLowerCase().includes(query.toLowerCase())));
  const pop = el("div", { class: "linkpage-picker" });
  const input = el("input", { class: "linkpage-input", type: "text", placeholder: "Link to page…", value: query });
  input.addEventListener("input", () => {
    const v = input.value;
    const pos = input.selectionStart;
    renderLinkPagePicker(v);
    const next = document.querySelector(".linkpage-input");
    if (next) { next.focus(); try { next.setSelectionRange(pos, pos); } catch {} }
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { e.preventDefault(); closeLinkPagePicker(); }
    if (e.key === "Enter") {
      e.preventDefault();
      const first = pages[0];
      if (first) chooseLinkPage(first.id);
    }
  });
  const list = el("div", { class: "linkpage-list" });
  for (const p of pages) {
    const iconEl = renderIconEl(p.icon, p.icon_image, { className: "linkpage-icon", color: p.icon_color });
    list.append(el("button", {
      class: "linkpage-item",
      onmousedown: (e) => { e.preventDefault(); chooseLinkPage(p.id); },
    }, iconEl || el("span", { class: "linkpage-icon linkpage-nicon" }, "□"), el("span", {}, p.title || p.id)));
  }
  if (pages.length === 0) list.append(el("div", { class: "linkpage-empty" }, "No pages found"));
  pop.append(input, list);
  document.body.append(pop);
  if (anchor) {
    const r = anchor.getBoundingClientRect();
    pop.style.left = `${Math.round(r.left + 40)}px`;
    pop.style.top = `${Math.round(r.bottom + 4)}px`;
  }
  const inp = pop.querySelector(".linkpage-input");
  inp.focus();
  try { inp.setSelectionRange(query.length, query.length); } catch {}
}

function chooseLinkPage(pageId) {
  const uid = linkPagePicker?.slashUid;
  closeLinkPagePicker();
  const blocks = editorBlocks();
  const b = blocks.find((x) => x.__uid === uid);
  if (!b) return;
  // A page link is its own block (not inline text). If the triggering block
  // had text before "/link", keep that text as a paragraph above the link.
  const prefix = (b.text || "").replace(/\s*\/[^\s]*$/, "").trimEnd();
  const link = newBlock("pagelink", `[[${pageId}]]`);
  link.__uid = blockEditorData().__uid.next++;
  const at = blocks.indexOf(b);
  if (prefix) {
    b.text = prefix;
    b.type = "paragraph";
    blocks.splice(at + 1, 0, link);
  } else {
    blocks.splice(at, 1, link);
  }
  // Give the user an empty paragraph right after the link block to keep typing.
  const after = newBlock("paragraph", "");
  after.__uid = blockEditorData().__uid.next++;
  const linkIdx = blocks.indexOf(link);
  const next = blocks[linkIdx + 1];
  if (!next || next.type !== "paragraph" || (next.text || "").trim()) blocks.splice(linkIdx + 1, 0, after);
  blocksCommit();
  rerenderMain();
  focusBlock(after.__uid, "end");
}

function applyCommand(type) {
  if (!slash) return;
  const slashUid = slash.blockUid;
  if (type === "__page" || type === "__database") {
    const kind = type === "__page" ? "page" : "database";
    // applyCommand is invoked from mousedown/keydown handlers; run it async.
    closeSlash();
    createChildElement(kind, slashUid);
    return;
  }
  if (type === "__inlinedb") {
    closeSlash();
    openInlineDatabaseChooser(slashUid);
    return;
  }
  if (type === "__linkpage") {
    closeSlash();
    openLinkPagePicker(slashUid);
    return;
  }
  if (type === "table") {
    const slashUid = slash.blockUid;
    closeSlash();
    openTableChooser(slashUid);
    return;
  }
  if (type === "__image") {
    const uid = slash.blockUid;
    const b = editorBlocks().find((x) => x.__uid === uid);
    if (b && typeof b.text === "string") {
      // Strip the "/image" trigger like every other slash command.
      b.text = b.text.replace(/\s*\/[^\s]*$/, "").trimEnd();
      blocksCommit();
      rerenderMain();
    }
    closeSlash();
    pickImageForBlock(uid);
    return;
  }
  const blocks = editorBlocks();
  const b = blocks.find((x) => x.__uid === slash.blockUid);
  const uid = slash.blockUid;
  closeSlash();
  if (!b) return;
  // Strip the "/query" trigger from the block's text (Notion-like: the slash
  // command converts the block, it isn't content).
  if (typeof b.text === "string") {
    b.text = b.text.replace(/\s*\/[^\s]*$/, "").trimEnd();
  }
  b.type = type;
  if (type === "divider") {
    b.text = "";
  } else if (type === "todo") {
    b.checked = !!b.checked;
  }
  // Re-render edits and focus keeps the same block at the end of its text.
  blocksCommit();
  rerenderMain();
  focusBlock(uid, type === "divider" ? "none" : "end");
}

function focusBlock(uid, where = "end") {
  requestAnimationFrame(() => {
    const row = document.querySelector(`[data-block-uid="${uid}"]`);
    if (!row || !row.isConnected) return;
    // Code blocks are a textarea; everything else is a contenteditable div.
    const codeInput = row.querySelector(".code-input");
    if (codeInput && codeInput.isConnected) {
      setActiveBlock(uid);
      codeInput.focus();
      const pos = where === "start" ? 0 : codeInput.value.length;
      try { codeInput.setSelectionRange(pos, pos); } catch { /* ignore */ }
      return;
    }
    const editable = row.querySelector('[contenteditable="true"]');
    if (!editable || !editable.isConnected) return;
    setActiveBlock(uid);
    try {
      editable.focus();
      const range = document.createRange();
      if (where === "start") range.setStart(editable, 0);
      else range.selectNodeContents(editable);
      range.collapse(where !== "end" && where !== "none");
      if (!editable.contains(range.startContainer)) return;
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    } catch { /* the block may have been re-rendered between scheduling and now */ }
  });
}

/** Select a single non-text block (pagelink/image/link) for keyboard nav. */
/** Delete a text block via keyboard and move focus to the resulting neighbour. */
function removeBlockWithKeyboard(block, blocks) {
  const index = blocks.indexOf(block);
  if (index < 0) return;
  const { blocks: next, focus } = deleteBlockAt(blocks, index);
  blocks.splice(0, blocks.length, ...next);
  blocksCommit();
  rerenderMain();
  if (focus) focusBlock(next[focus.index].__uid, focus.caret);
}

function selectBlockForKeyboard(uid) {
  // Drop any caret/selection left in a previously focused editable.
  window.getSelection()?.removeAllRanges?.();
  state.selectedBlocks = new Set([String(uid)]);
  for (const row of document.querySelectorAll(".block-editor .block-row")) {
    row.classList.toggle("block-selected", state.selectedBlocks.has(String(row.dataset.blockUid)));
  }
  setActiveBlock(uid);
  const row = document.querySelector(`[data-block-uid="${uid}"]`);
  if (row) {
    try { row.focus({ preventScroll: false }); } catch { /* ignore */ }
    row.scrollIntoView?.({ block: "nearest" });
  }
}

function textOffsetIn(root, node, offset) {
  try {
    const pre = document.createRange();
    pre.selectNodeContents(root);
    pre.setEnd(node, offset);
    return pre.toString().length;
  } catch { return null; }
}

function pointAtTextOffset(root, offset) {
  let remaining = Math.max(0, offset);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let last = null;
  let node;
  while ((node = walker.nextNode())) {
    const len = node.nodeValue ? node.nodeValue.length : 0;
    if (remaining <= len) return { node, offset: remaining };
    remaining -= len;
    last = node;
  }
  return last ? { node: last, offset: last.nodeValue.length } : { node: root, offset: root.childNodes.length };
}

/** Viewport rect for a collapsed caret range. Chromium can report an empty
 *  zero rect for collapsed ranges in contenteditable blocks; temporarily
 *  measure a zero-width marker at the caret and restore the selection. */
function caretClientRect(editable, range) {
  const direct = range.getBoundingClientRect?.();
  if (direct && (direct.top || direct.bottom || direct.height || direct.width)) return direct;
  for (const r of range.getClientRects?.() || []) {
    if (r && (r.top || r.bottom || r.height || r.width)) return r;
  }
  if (!editable || !range) return direct || null;
  const offset = textOffsetIn(editable, range.endContainer, range.endOffset);
  if (offset == null) return direct || null;
  const marker = document.createElement("span");
  marker.textContent = "\u200b";
  marker.style.cssText = "display:inline;line-height:inherit;";
  const clone = range.cloneRange();
  try {
    clone.insertNode(marker);
    const rect = marker.getBoundingClientRect();
    marker.remove();
    editable.normalize();
    const sel = window.getSelection();
    if (sel) {
      const pt = pointAtTextOffset(editable, offset);
      const restored = document.createRange();
      restored.setStart(pt.node, pt.offset);
      restored.collapse(true);
      sel.removeAllRanges();
      sel.addRange(restored);
    }
    return rect;
  } catch {
    marker.remove();
    return direct || null;
  }
}

/** Move keyboard focus/caret to the page title (caret at the end). */
function focusTitleEnd() {
  const t = document.querySelector(".page-title");
  if (!t) return;
  t.focus();
  try { t.setSelectionRange(t.value.length, t.value.length); } catch { /* ignore */ }
}

/**
 * Apply an arrow-key navigation result from `moveBlock`:
 * - focus a text block with the caret at the start (down) or end (up);
 * - select a non-text block (page-link, image, link) as a block;
 * - go back to the title (up from the first block).
 */
function applyBlockNav(blocks, result) {
  if (!result) return;
  if (result.mode === "title") { focusTitleEnd(); return; }
  const b = blocks[result.index];
  if (!b) return;
  if (result.mode === "select") { selectBlockForKeyboard(b.__uid); return; }
  clearBlockSelection();
  focusBlock(b.__uid, result.caret);
}

/** Editable element and the end (last text position) of a block row. */
function editableEnd(editable) {
  const r = document.createRange();
  r.selectNodeContents(editable);
  r.collapse(false);
  return { node: r.startContainer, offset: r.startOffset };
}

/**
 * Shift+ArrowUp/Down across blocks: extend the text selection from the
 * current anchor (base) to the boundary of the previous/next text block.
 * Returns true when the selection was extended (the caller prevents default).
 */
function extendSelectionAcrossBlocks(e, blocks, index, editable) {
  const dir = e.key === "ArrowUp" ? "up" : "down";
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return false;
  // Where is the moving end (focus) of the selection, and is it on the
  // boundary line of the current block?
  const focusRange = document.createRange();
  try { focusRange.setStart(sel.focusNode, sel.focusOffset); } catch { return false; }
  focusRange.collapse(true);
  const caret = caretClientRect(editable, focusRange);
  const box = editable.getBoundingClientRect();
  const lineHeight = parseFloat(getComputedStyle(editable).lineHeight) || 24;
  const caretTop = caret && (caret.top || caret.bottom) ? caret.top : box.top;
  const caretBottom = caret && (caret.top || caret.bottom) ? caret.bottom : caretTop + lineHeight;
  const onFirstLine = caretTop - box.top < lineHeight / 2;
  const onLastLine = box.bottom - caretBottom < lineHeight / 2;
  if (dir === "up" && !onFirstLine) return false;
  if (dir === "down" && !onLastLine) return false;

  const targetIdx = moveBlockForSelection(blocks, index, dir);
  if (targetIdx === null) return false;
  const targetBlock = blocks[targetIdx];
  const targetRow = document.querySelector(`[data-block-uid="${targetBlock.__uid}"]`);
  if (!targetRow) return false;
  const targetEditable = targetRow.querySelector('.code-input') || targetRow.querySelector('[contenteditable="true"]');
  if (!targetEditable) return false;

  const anchorNode = sel.anchorNode;
  const anchorOffset = sel.anchorOffset;
  // Focus the target editable (keydowns keep arriving for the moving end),
  // then restore the anchored selection extended to the target boundary.
  try {
    if (targetEditable.classList?.contains("code-input")) {
      targetEditable.focus();
      const pos = dir === "down" ? 0 : targetEditable.value.length;
      // textarea cannot be part of a DOM range selection: fall back to native.
      return false;
    }
    targetEditable.focus();
    const end = dir === "down" ? { node: targetEditable, offset: 0 } : editableEnd(targetEditable);
    window.getSelection().setBaseAndExtent(anchorNode, anchorOffset, end.node, end.offset);
  } catch {
    return false;
  }
  return true;
}

// ---- Sidebar element context menu (Delete / Rename / Copy link / Duplicate /
// Add to favorite / Open in new window / Open in new tab) ----
let sidebarMenu = null; // { kind, id, x, y }
let sidebarRename = null; // { kind, id, x, y }
let sidebarToast = null;

function closeSidebarMenu() {
  sidebarMenu = null;
  document.querySelector(".sidebar-menu")?.remove();
}

function closeSidebarRename() {
  sidebarRename = null;
  document.querySelector(".sidebar-rename")?.remove();
}

function showToast(text) {
  document.querySelector(".toast")?.remove();
  const t = el("div", { class: "toast" }, text);
  document.body.append(t);
  sidebarToast = setTimeout(() => t.remove(), 1600);
}

function linkFor(kind, id) {
  return `baseless://${kind}/${id}`;
}

/** Ids of every descendant of `id` in the sidebar tree (cycle-safe). */
function descendantIds(id) {
  const out = new Set();
  const kids = (pid) => state.elements.filter((e) => e.parent_id === pid);
  const walk = (pid) => {
    for (const c of kids(pid)) {
      if (out.has(c.id)) continue;
      out.add(c.id);
      walk(c.id);
    }
  };
  walk(id);
  return [...out];
}

/** Styled confirmation dialog; resolves true on confirm. */
function confirmDialog({ title, message, confirmLabel = "Delete", danger = true }) {
  return new Promise((resolve) => {
    const overlay = el("div", { class: "confirm-overlay" });
    const close = (v) => { overlay.remove(); document.removeEventListener("keydown", onKey, true); resolve(v); };
    const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(false); } };
    overlay.append(el("div", { class: "confirm-dialog", role: "dialog" },
      el("div", { class: "confirm-title" }, title),
      el("div", { class: "confirm-msg" }, message),
      el("div", { class: "confirm-actions" },
        el("button", { class: "small-btn", onmousedown: (e) => { e.preventDefault(); close(false); } }, "Cancel"),
        el("button", { class: `small-btn${danger ? " confirm-danger" : ""}`, onmousedown: (e) => { e.preventDefault(); close(true); } }, confirmLabel),
      ),
    ));
    overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(false); });
    document.addEventListener("keydown", onKey, true);
    document.body.append(overlay);
  });
}

/** Delete-choice dialog when the element has descendants. Resolves
 *  "cascade" | "orphan" | null (cancel). Deliberately no default focus on
 *  delete: both buttons act explicitly on pointer press. */
function confirmDeleteDialog({ title, message }) {
  return new Promise((resolve) => {
    const overlay = el("div", { class: "confirm-overlay" });
    const close = (v) => { overlay.remove(); document.removeEventListener("keydown", onKey, true); resolve(v); };
    const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(null); } };
    overlay.append(el("div", { class: "confirm-dialog", role: "dialog" },
      el("div", { class: "confirm-title" }, title),
      el("div", { class: "confirm-msg" }, message),
      el("div", { class: "confirm-actions" },
        el("button", { class: "small-btn", onmousedown: (e) => { e.preventDefault(); close(null); } }, "Cancel"),
        el("button", { class: "small-btn", title: "Delete only this element; its children stay in the Library", onmousedown: (e) => { e.preventDefault(); close("orphan"); } }, "Keep child elements in Library"),
        el("button", { class: "small-btn confirm-danger", onmousedown: (e) => { e.preventDefault(); close("cascade"); } }, "Delete child elements"),
      ),
    ));
    overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(null); });
    document.addEventListener("keydown", onKey, true);
    document.body.append(overlay);
  });
}

/** Duplicate-property choice dialog: structure only or with content (the
 *  values of every row). Resolves "structure" | "with_data" | null (cancel). */
function duplicatePropertyDialog(label) {
  return new Promise((resolve) => {
    const overlay = el("div", { class: "confirm-overlay" });
    const close = (v) => { overlay.remove(); document.removeEventListener("keydown", onKey, true); resolve(v); };
    const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(null); } };
    overlay.append(el("div", { class: "confirm-dialog duplicate-property-dialog", role: "dialog" },
      el("div", { class: "confirm-title" }, `Duplicate property “${label}”`),
      el("div", { class: "confirm-msg" }, "Copy just the property (same type and settings, empty cells), or the property with its content (copies the values of every row too)?"),
      el("div", { class: "confirm-actions duplicate-property-actions" },
        el("button", { class: "small-btn", onmousedown: (e) => { e.preventDefault(); close(null); } }, "Cancel"),
        el("button", { class: "small-btn", title: "Copy the property definition only — cells in the copy stay empty", onmousedown: (e) => { e.preventDefault(); close("structure"); } }, "Property only"),
        el("button", { class: "small-btn primary-btn", title: "Copy the property and all row values", onmousedown: (e) => { e.preventDefault(); close("with_data"); } }, "Property with content"),
      ),
    ));
    overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(null); });
    document.addEventListener("keydown", onKey, true);
    document.body.append(overlay);
  });
}

/** Confirm deleting a property: warns that the values in every row go too. */
function confirmDeleteProperty(label, extra = null) {
  return confirmDialog({
    title: `Delete property “${label}”?`,
    message: extra || "Its values in every row will be permanently removed. This cannot be undone.",
    confirmLabel: "Delete property",
  });
}

/** Ask how to duplicate, then duplicate the column (with_data or structure). */
async function duplicatePropertyFlow(def, onDone) {
  const choice = await duplicatePropertyDialog(def.label || def.key || def.name);
  if (!choice) return null;
  const res = await dbRequest("duplicate_column", { columnId: def.id || def.columnId, with_data: choice === "with_data" });
  if (res && onDone) await onDone(res);
  return res;
}

async function deleteElement(kind, id, mode = "cascade") {
  const r = await api.request("delete_element", { kind, id, mode });
  if (!r.ok) { state.queryError = r.error; console.warn(r.error); return; }
  const gone = new Set(r.result?.deleted_ids || [id]);
  gone.add(id);
  // Drop tabs pointing at any deleted element.
  state.tabs = state.tabs.filter((t) => !gone.has(t.id));
  if (gone.has(state.selection.id)) {
    state.activeTab = Math.min(state.activeTab, state.tabs.length - 1);
    if (state.activeTab >= 0) { const t = state.tabs[state.activeTab]; await loadElement(t.kind, t.id); }
    else state.selection = { kind: "welcome" };
  }
  await refresh();
  render();
}

async function sidebarAction(action, kind, id, element) {
  closeSidebarMenu();
  if (action === "delete") {
    const descendants = descendantIds(id);
    const name = element?.title || element?.name || id;
    if (descendants.length > 0) {
      const mode = await confirmDeleteDialog({
        title: `Delete “${name}”?`,
        message: `It has ${descendants.length} child element${descendants.length === 1 ? "" : "s"} (pages and databases inside it). Delete them too, or keep them in the Library as parentless pages/databases? This can't be undone.`,
      });
      if (!mode) return;
      await deleteElement(kind, id, mode);
      return;
    }
    await deleteElement(kind, id, "cascade");
    return;
  }
  if (action === "rename") {
    return; // handled via the inline rename popover
  }
  if (action === "copy-link") {
    const link = linkFor(kind, id);
    try { await navigator.clipboard.writeText(link).catch(() => {}); } catch { /* clipboard unavailable */ }
    showToast(`Link copied: ${link}`);
    return;
  }
  if (action === "duplicate") {
    const r = await api.request("duplicate_element", { kind, id });
    if (!r.ok) { console.warn(r.error); return; }
    await refresh();
    render();
    return;
  }
  if (action === "favorite") {
    const fav = !(element && element.favorite);
    const r = await api.request("set_favorite", { kind, id, favorite: fav });
    if (!r.ok) { console.warn(r.error); return; }
    await refresh();
    render();
    return;
  }
  if (action === "new-window") {
    await api.openWindow(kind, id);
    return;
  }
  if (action === "new-tab") {
    await openElement(kind, id, { newTab: true });
    return;
  }
}

function openSidebarRename(kind, id, anchor, title) {
  closeSidebarMenu();
  closeSidebarRename();
  const r = anchor.getBoundingClientRect();
  const pop = el("div", { class: "sidebar-rename", style: `left:${Math.round(r.left)}px; top:${Math.round(r.bottom + 4)}px` });
  const input = el("input", { class: "sidebar-rename-input", type: "text", value: title || "", placeholder: "Title" });
  const commit = async () => {
    const value = input.value.trim();
    closeSidebarRename();
    if (!value || value === title) return;
    const res = await api.request("rename_element", { kind, id, title: value });
    if (!res.ok) { console.warn(res.error); return; }
    await refresh();
    const tab = state.tabs.find((t) => t.kind === kind && t.id === id);
    if (tab) tab.title = value;
    if (state.selection.kind === kind && state.selection.id === id && state.selection.data) {
      if (kind === "page") state.selection.data.title = value;
      else state.selection.data.name = value;
    }
    render();
  };
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); commit(); }
    if (e.key === "Escape") { e.preventDefault(); closeSidebarRename(); }
  });
  pop.append(input);
  document.body.append(pop);
  requestAnimationFrame(() => { input.focus(); input.select(); });
}

function renderSidebarMenu() {
  document.querySelector(".sidebar-menu")?.remove();
  if (!sidebarMenu) return;
  const { kind, id, x, y } = sidebarMenu;
  const element = state.elements.find((e) => e.kind === kind && e.id === id);
  const renameRef = { current: null };
  const menu = el("div", { class: "sidebar-menu", style: `left:${x}px; top:${y}px` });
  const item = (label, action, extra) =>
    el("button", {
      class: `sidebar-menu-item${extra ? " " + extra : ""}`,
      onmousedown: (e) => {
        e.preventDefault();
        if (action === "rename") {
          const kind = sidebarMenu.kind, id = sidebarMenu.id;
          const title = element?.title || "";
          closeSidebarMenu();
          openSidebarRename(kind, id, e.currentTarget, title);
          return;
        }
        sidebarAction(action, kind, id, element);
      },
    }, label);
  menu.append(
    item("Delete", "delete", "danger"),
    item("Rename", "rename"),
    el("div", { class: "menu-sep" }),
    item("Copy link", "copy-link"),
    item("Duplicate", "duplicate"),
    item(element?.favorite ? "Remove from favorites" : "Add to favorite", "favorite"),
    el("div", { class: "menu-sep" }),
    item("Open in new window", "new-window"),
    item("Open in new tab", "new-tab"),
  );
  document.body.append(menu);
  requestAnimationFrame(() => {
    const r = menu.getBoundingClientRect();
    if (r.right > window.innerWidth - 8) menu.style.left = `${Math.max(8, window.innerWidth - r.width - 8)}px`;
    if (r.bottom > window.innerHeight - 8) menu.style.top = `${Math.max(8, window.innerHeight - r.height - 8)}px`;
  });
}

function openSidebarMenu(kind, id, anchor, point) {
  if (point) {
    sidebarMenu = { kind, id, x: Math.round(point.x), y: Math.round(point.y) };
  } else {
    const r = anchor.getBoundingClientRect();
    sidebarMenu = { kind, id, x: Math.round(r.left), y: Math.round(r.bottom + 4) };
  }
  closeSidebarRename();
  renderSidebarMenu();
}

/** "+" on a sidebar element: add a new block inside the page (or open a database). */
/**
 * "+" on a sidebar element:
 * - page: create a new child page inside it, append a page-reference block
 *   (`[[child-id]]`) to the parent page's body, and open the child.
 * - database: add a new (empty) row entry to the database.
 */
async function addInsideElement(e) {
  if (e.kind === "database") {
    const data = currentTableData(e.id);
    const fields = data ? rowDefaultsFields(e.id, data, {}) : {};
    const r = await api.request("add_row", { tableId: e.id, fields });
    if (!r.ok) { console.warn(r.error); return; }
    if (state.selection.kind === "database" && state.selection.id === e.id) {
      await loadTable(e.id);
      rerenderMain();
    }
    return;
  }
  if (e.kind !== "page") return;
  const r = await api.request("create", { kind: "page", title: "Untitled", parent_id: e.id });
  if (!r.ok) { console.warn(r.error); return; }
  const childId = r.result.id;
  state.expanded.add(e.id);
  // Append a reference to the new child at the end of the parent page.
  await appendPageReference(e.id, childId);
  // Ingest + refresh so the new page (and the parent link) is indexed before opening.
  await api.request("ingest");
  await refresh();
  await openElement("page", childId);
  render();
}

/**
 * Append a `[[pageId]]` page-link block at the end of the page `parentId`.
 * Uses the live editor blocks when that page is the open one (so unsaved
 * edits are kept), otherwise reads the page from disk and saves it back.
 */
async function appendPageReference(parentId, pageId) {
  const ref = pageRefLine(pageId);
  const sel = state.selection;
  if (sel.kind === "page" && sel.id === parentId && sel.data) {
    const d = blockEditorData();
    const blocks = editorBlocks();
    const nb = newBlock("pagelink", ref);
    nb.__uid = d.__uid.next++;
    blocks.push(nb);
    clearTimeout(bodySaveTimer);
    await savePage(parentId, sel.data.title || "", blocks);
    return;
  }
  const p = await api.request("page", { id: parentId });
  if (!p.ok) return;
  const nextBody = appendPageRef(p.result.body || "", pageId);
  await api.request("save_page", { id: parentId, title: p.result.title || "", body: nextBody });
}

function toggleExpanded(id) {
  if (state.expanded.has(id)) state.expanded.delete(id);
  else state.expanded.add(id);
  const items = document.querySelector(".sidebar .items");
  if (items) items.replaceWith(renderSidebarItems());
}

function toggleSidebarSection(key) {
  state.sidebarSections[key] = !state.sidebarSections[key];
  const items = document.querySelector(".sidebar .items");
  if (items) items.replaceWith(renderSidebarItems());
}

function renderSidebarSection(key, label, count, body, opts = {}) {
  const open = state.sidebarSections[key] !== false;
  const head = el("button", {
    class: "sidebar-section-head",
    onmousedown: (e) => { e.preventDefault(); toggleSidebarSection(key); },
  }, el("span", { class: "sidebar-section-chevron" }, open ? "▾" : "▸"), el("span", { class: "sidebar-section-label" }, label), el("span", { class: "sidebar-section-count" }, String(count)));
  const headRow = el("div", { class: "sidebar-section-headrow" }, head);
  if (opts.plus) {
    headRow.append(el("button", {
      class: "sidebar-section-plus",
      title: opts.plusTitle || "New page in this section",
      onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); openNewPageMenu({ currentTarget: e.currentTarget, preventDefault() {} }, opts.plus); },
    }, "＋"));
  }
  return el("div", { class: `sidebar-section${open ? " open" : ""}`, "data-sidebar-section": key },
    headRow,
    open ? body : null,
  );
}

/** Default type icon (Material, monochrome white): page vs database. */
function defaultTypeIcon(kind, extraClass = "") {
  const name = kind === "database" ? "table_chart" : kind === "library" ? "library_books" : "description";
  return el("span", { class: `el-icon mi sidebar-icon sidebar-default-icon ${extraClass}`.trim() }, name);
}

// ---- Sidebar drag & drop: reorder and change parent level ------------------
let sidebarDragJustHappened = false;

function startSidebarDrag(e, element, depth) {
  const startX = e.clientX;
  const startY = e.clientY;
  let dragging = false;
  let drop = null; // tree drop (computeSidebarDrop) or { kind: "section", sectionKey }
  let ghost = null;
  let childTargetRow = null;
  let sectionTarget = null;

  const treeRows = (scope) => [...(scope || document).querySelectorAll('.sidebar-row[data-tree="1"]')];

  const cleanup = () => {
    ghost?.remove();
    ghost = null;
    childTargetRow?.classList.remove("sd-child-target");
    childTargetRow = null;
    sectionTarget?.classList.remove("sd-section-target");
    sectionTarget = null;
    document.body.classList.remove("dragging-sidebar-item");
    document.querySelectorAll(".sidebar-row.sd-dragging").forEach((r) => r.classList.remove("sd-dragging"));
  };

  const renderGhost = (d) => {
    if (!ghost) {
      ghost = el("div", { class: "sidebar-ghost" },
        defaultTypeIcon(element.kind, "sidebar-ghost-icon"),
        el("span", { class: "sidebar-ghost-label" }, element.title || element.id));
    }
    ghost.style.top = `${Math.round(d.y)}px`;
    ghost.style.left = `${Math.round(d.left)}px`;
    ghost.style.width = `${Math.round(d.width)}px`;
    if (!ghost.isConnected) document.body.append(ghost);
  };

  const computeDrop = (cx, cy) => {
    const under = document.elementFromPoint(cx, cy);
    if (!under) return null;
    // Dropping onto a section header or a section's empty area assigns the
    // element to that section (Pages section clears the section).
    const sectionEl = under.closest?.("[data-sidebar-section]");
    const rowEl = under.closest?.('.sidebar-row[data-tree="1"]');
    if (sectionEl && !rowEl) {
      const secKey = sectionEl.getAttribute("data-sidebar-section");
      // Only root-level elements can be moved into sections.
      if (element.parent_id) return null;
      const currentSection = element.section ? `sec:${element.section}` : "pages";
      if (secKey === currentSection) return null;
      const rect = sectionEl.getBoundingClientRect();
      return { kind: "section", sectionKey: secKey, x: rect.left, y: Math.max(rect.top + 8, Math.min(cy, rect.bottom - 8)), left: rect.left, width: rect.width };
    }
    if (!sectionEl) return null;
    const domRows = treeRows(sectionEl);
    if (domRows.length === 0 || !rowEl) return null;
    const container = sectionEl.querySelector(".items") || sectionEl;
    const treeRect = container.getBoundingClientRect();
    const rows = domRows.map((r) => {
      const rect = r.getBoundingClientRect();
      return {
        id: r.dataset.id,
        kind: r.dataset.kind,
        depth: Number(r.dataset.depth || 0),
        parent: r.dataset.parent || "",
        top: rect.top,
        height: rect.height,
      };
    });
    const d = computeSidebarDrop({ x: cx, y: cy, rows, dragged: { id: element.id }, treeRect });
    if (d) { d.kind = "tree"; }
    return d;
  };

  const updateHighlight = (d) => {
    const next = d && d.kind === "tree" && d.mode === "child"
      ? document.querySelector(`.sidebar-row[data-tree="1"][data-kind="page"][data-id="${CSS.escape(d.targetId)}"]`)
      : null;
    if (childTargetRow !== next) {
      childTargetRow?.classList.remove("sd-child-target");
      childTargetRow = next;
      childTargetRow?.classList.add("sd-child-target");
    }
    const nextSec = d && d.kind === "section"
      ? document.querySelector(`[data-sidebar-section="${CSS.escape(d.sectionKey)}"]`)
      : null;
    if (sectionTarget !== nextSec) {
      sectionTarget?.classList.remove("sd-section-target");
      sectionTarget = nextSec;
      sectionTarget?.classList.add("sd-section-target");
    }
  };

  const onMove = (ev) => {
    if (!dragging && Math.hypot(ev.clientX - startX, ev.clientY - startY) < 5) return;
    if (!dragging) {
      dragging = true;
      document.body.classList.add("dragging-sidebar-item");
      const row = treeRows().find((r) => r.dataset.id === element.id && r.dataset.kind === element.kind);
      row?.classList.add("sd-dragging");
    }
    ev.preventDefault();
    drop = computeDrop(ev.clientX, ev.clientY);
    updateHighlight(drop);
    if (!drop) { ghost?.remove(); return; }
    renderGhost(drop);
  };

  const onUp = async () => {
    document.removeEventListener("mousemove", onMove);
    document.removeEventListener("mouseup", onUp);
    cleanup();
    if (!dragging || !drop) { drop = null; return; }
    sidebarDragJustHappened = true;
    setTimeout(() => { sidebarDragJustHappened = false; }, 50);
    const d = drop;
    drop = null;
    if (d.kind === "section") {
      const section = d.sectionKey === "pages" ? null : d.sectionKey.replace(/^sec:/, "");
      const r = await api.request("set_element_section", { kind: element.kind, id: element.id, section });
      if (!r.ok) { console.warn(r.error); return; }
      await refresh();
      render();
      return;
    }
    const { parentId, index } = d;
    const r = await api.request("move_element", { kind: element.kind, id: element.id, parent_id: parentId, index });
    if (!r.ok) { console.warn(r.error); return; }
    if (parentId) state.expanded.add(parentId);
    await refresh();
    render();
  };

  document.addEventListener("mousemove", onMove);
  document.addEventListener("mouseup", onUp);
}

function renderSidebarItems() {
  const sel = state.selection;
  const all = state.elements;
  // Children of any element (in search mode, partitionSidebar keeps the
  // descendants of matching parents too).
  const childrenOf = (id) => all.filter((e) => e.parent_id === id);
  const isActive = (e) =>
    (sel.kind === "page" && e.kind === "page" && sel.id === e.id) ||
    (sel.kind === "database" && !sel.inlineKey && e.kind === "database" && sel.id === e.id);
  const q = "";
  const part = partitionSidebar(all, state.meta.sections || [], q);
  // Tree children lookup must respect the search filter too.
  const visibleIds = (() => {
    if (!q) return null;
    const keep = new Set();
    for (const s of part.sections) for (const e of s.items) { keep.add(e.id); const stack = [e.id]; while (stack.length) { const id = stack.pop(); for (const c of childrenOf(id)) { if (!keep.has(c.id)) { keep.add(c.id); stack.push(c.id); } } } }
    for (const e of part.pages) { keep.add(e.id); const stack = [e.id]; while (stack.length) { const id = stack.pop(); for (const c of childrenOf(id)) { if (!keep.has(c.id)) { keep.add(c.id); stack.push(c.id); } } } }
    for (const e of part.favorites) keep.add(e.id);
    return keep;
  })();

  // View rows: a database's saved views listed under the database like
  // subpages (click opens the database with that view selected). Inline
  // database views are page-local: clicking them opens the inline database
  // full view on that local view.
  const viewRowFor = (view, owner, depth, inlineCtx = null) => {
    const inlineKey = inlineCtx ? inlineKeyFor(inlineCtx.pageId, inlineCtx.inlineId) : null;
    const st = state.tableView[inlineKey || owner.id];
    const active = inlineKey
      ? sel.kind === "database" && sel.inlineKey === inlineKey && !!(st && st.activeViewId === view.id)
      : sel.kind === "database" && !sel.inlineKey && sel.id === owner.id && !!(st && st.activeViewId === view.id);
    return el("div", {
      class: `sidebar-row sidebar-view-row${active ? " active" : ""}`,
      style: depth > 0 ? `--tree-depth:${depth * 16}px` : "",
      "data-kind": "view",
      "data-view-id": view.id,
      "data-table-id": owner.id,
      ...(inlineKey ? { "data-inline-page-id": inlineCtx.pageId, "data-inline-id": inlineCtx.inlineId } : {}),
      "data-depth": String(depth),
    },
      el("button", {
        class: "item",
        title: view.name,
        onclick: async (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          if (inlineCtx) {
            await openInlineDatabase(inlineCtx.pageId, inlineCtx.inlineId, { viewId: view.id });
            return;
          }
          if (state.selection.kind === "database" && !state.selection.inlineKey && state.selection.id === owner.id) {
            await selectTableView(owner.id, view.id);
          } else {
            await openElement("database", owner.id);
            await selectTableView(owner.id, view.id);
          }
        },
      },
        el("span", { class: "sidebar-icon-wrap" },
          (() => {
            const icon = view && view.icon ? String(view.icon) : "";
            if (icon.startsWith("material:")) return el("span", { class: "el-icon mi sidebar-icon", "data-material-icon": icon.slice(9) }, icon.slice(9));
            if (icon) return el("span", { class: "sidebar-icon sidebar-view-emoji" }, icon);
            const def = view && view.layout === "list" ? "format_list_bulleted" : view && view.layout === "board" ? "view_kanban" : "table_chart";
            return el("span", { class: "el-icon mi sidebar-icon", "data-material-icon": def }, def);
          })(),
        ),
        el("span", { class: "item-label" }, view.name || view.id),
      ),
    );
  };

  // A synthetic sidebar row for an inline database that embeds an existing
  // database (not already a child of this page). It lists the page-local views.
  const inlineDatabaseRowFor = (pageEl, entry, depth) => {
    const sid = inlineKeyFor(pageEl.id, entry.id);
    const dbEl = all.find((x) => x.kind === "database" && x.id === entry.table_id);
    const views = Array.isArray(entry.views) ? entry.views : [];
    const expanded = state.expanded.has(sid);
    const active = sel.kind === "database" && sel.inlineKey === sid;
    const row = el("div", {
      class: `sidebar-row sidebar-inline-row${active ? " active" : ""}${views.length ? " has-children" : ""}${expanded ? " expanded" : ""}`,
      style: depth > 0 ? `--tree-depth:${depth * 16}px` : "",
      "data-kind": "inline-database",
      "data-inline-id": entry.id,
      "data-table-id": entry.table_id,
      "data-page-id": pageEl.id,
      "data-depth": String(depth),
    },
      el("button", {
        class: "item",
        title: dbEl?.title || entry.table_id,
        onclick: async (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          if (ev.target.closest?.(".tree-chevron")) return;
          await openInlineDatabase(pageEl.id, entry.id);
        },
      },
        el("span", { class: "sidebar-icon-wrap" },
          renderIconEl(dbEl?.icon, dbEl?.icon_image, { className: "sidebar-icon", color: dbEl?.icon_color }) || defaultTypeIcon("database"),
          views.length
            ? el("span", {
                class: `tree-chevron${expanded ? " open" : ""}`,
                title: expanded ? "Collapse" : "Expand",
                onmousedown: (ev) => { ev.preventDefault(); ev.stopPropagation(); toggleExpanded(sid); },
              }, expanded ? "▾" : "▸")
            : null,
        ),
        el("span", { class: "item-label" }, dbEl?.title || entry.table_id),
      ),
    );
    const nodes = [row];
    if (expanded) {
      for (const v of views) nodes.push(viewRowFor(v, { id: entry.table_id }, depth + 1, { pageId: pageEl.id, inlineId: entry.id }));
    }
    return nodes;
  };

  // One sidebar row. In the tree (`treeMode`) a page/database with children
  // gets the hover chevron that replaces its icon; favourite rows are flat.
  // A database's children are its child pages plus its saved views.
  const rowFor = (e, depth, treeMode = true, inlineCtx = null) => {
    const active = isActive(e);
    const kids = treeMode ? childrenOf(e.id).filter((k) => !visibleIds || visibleIds.has(k.id)) : [];
    const baseViews = treeMode && e.kind === "database" ? (e.views || []) : [];
    const localViews = inlineCtx
      ? (inlineCtx.entries || []).flatMap((entry) => (entry.views || []).map((v) => ({ view: v, ctx: { pageId: inlineCtx.pageId, inlineId: entry.id } })))
      : [];
    const pageInlineCount = treeMode && e.kind === "page" ? (e.inline_databases || []).length : 0;
    const hasChildren = kids.length + baseViews.length + localViews.length + pageInlineCount > 0;
    const expanded = state.expanded.has(e.id);
    const iconEl = renderIconEl(e.icon, e.icon_image, { className: "sidebar-icon", color: e.icon_color });
    const nodes = [];
    nodes.push(
      el(
        "div",
        {
          class: `sidebar-row${active ? " active" : ""}${hasChildren ? " has-children" : ""}${expanded ? " expanded" : ""}`,
          style: depth > 0 ? `--tree-depth:${depth * 16}px` : "",
          "data-kind": e.kind,
          "data-id": e.id,
          "data-depth": String(depth),
          "data-parent": e.parent_id || "",
          "data-tree": treeMode ? "1" : null,
          oncontextmenu: (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            if (sidebarMenu && sidebarMenu.kind === e.kind && sidebarMenu.id === e.id) { closeSidebarMenu(); return; }
            openSidebarMenu(e.kind, e.id, null, { x: ev.clientX, y: ev.clientY });
          },
        },
        el(
          "button",
          { class: "item", onclick: async (ev) => {
            if (ev.target.closest?.(".tree-chevron")) return;
            if (sidebarDragJustHappened) { sidebarDragJustHappened = false; return; }
            if (inlineCtx && inlineCtx.entries && inlineCtx.entries.length) {
              await openInlineDatabase(inlineCtx.pageId, inlineCtx.entries[0].id);
              return;
            }
            await openElement(e.kind, e.id);
          },
            onmousedown: (ev) => {
              if (!treeMode || ev.button !== 0) return;
              if (ev.target.closest?.(".tree-chevron") || ev.target.closest?.(".sidebar-actions")) return;
              startSidebarDrag(ev, e, depth);
            } },
          // Icon and chevron share one 16px box: on hover the chevron replaces
          // the icon (rows with/without children align at the same x).
          el("span", { class: "sidebar-icon-wrap" },
            iconEl || defaultTypeIcon(e.kind),
            hasChildren
              ? el("span", {
                  class: `tree-chevron${expanded ? " open" : ""}`,
                  title: expanded ? "Collapse" : "Expand",
                  onmousedown: (ev) => { ev.preventDefault(); ev.stopPropagation(); toggleExpanded(e.id); },
                }, expanded ? "▾" : "▸")
              : null,
          ),
          el("span", { class: "item-label" }, e.title || e.id),
        ),
        el(
          "div",
          { class: "sidebar-actions" },
          el("button", {
            class: "sidebar-ctl sidebar-plus",
            title: e.kind === "database" ? "Add a row entry" : "Add a child page inside",
            onmousedown: (ev) => { ev.preventDefault(); ev.stopPropagation(); addInsideElement(e); },
          }, "+"),
          el("button", {
            class: "sidebar-ctl sidebar-dots",
            title: "More actions",
            onmousedown: (ev) => {
              ev.preventDefault();
              ev.stopPropagation();
              if (sidebarMenu && sidebarMenu.kind === e.kind && sidebarMenu.id === e.id) { closeSidebarMenu(); return; }
              closeSidebarRename();
              openSidebarMenu(e.kind, e.id, ev.currentTarget);
            },
          }, "⋮"),
        ),
      ),
    );
    if (expanded) {
      for (const v of baseViews) nodes.push(viewRowFor(v, e, depth + 1));
      for (const lv of localViews) nodes.push(viewRowFor(lv.view, e, depth + 1, lv.ctx));
      const pageInline = treeMode && e.kind === "page" ? (e.inline_databases || []) : [];
      const childDbInline = new Map();
      const orphanInline = [];
      for (const entry of pageInline) {
        const childDb = kids.find((k) => k.kind === "database" && k.id === entry.table_id);
        if (childDb) {
          const list = childDbInline.get(childDb.id) || [];
          list.push(entry);
          childDbInline.set(childDb.id, list);
        } else {
          orphanInline.push(entry);
        }
      }
      for (const entry of orphanInline) nodes.push(...inlineDatabaseRowFor(e, entry, depth + 1));
      for (const k of kids) {
        const entries = childDbInline.get(k.id) || null;
        nodes.push(...rowFor(k, depth + 1, true, entries ? { pageId: e.id, entries } : null));
      }
    }
    return nodes;
  };

  const itemsBody = (list, treeMode) => el("div", { class: "items" }, ...list.flatMap((e) => rowFor(e, 0, treeMode)));

  // "+ New page" as a page-like row at the top of the sidebar.
  const newPageRow = workspaceReadonly() ? null : el("div", {
    class: "sidebar-row sidebar-newpage",
  },
    el("button", {
      class: "item newpage-item",
      title: "New page or database",
      onmousedown: (e) => { e.preventDefault(); openNewPageMenu({ currentTarget: e.currentTarget, preventDefault() {} }); },
    },
      el("span", { class: "sidebar-icon-wrap" }, el("span", { class: "newpage-icon mi" }, "edit_square")),
      el("span", { class: "item-label" }, "New page"),
    ),
  );

  const sectionsEls = [];
  for (const sec of part.sections) {
    const key = `sec:${sec.id}`;
    sectionsEls.push(renderSidebarSection(key, sec.name, sec.items.length,
      sec.items.length ? itemsBody(sec.items, true) : el("div", { class: "sidebar-section-empty" }, "Drag pages here"),
      { plus: { section: sec.id }, plusTitle: `New page in ${sec.name}` }));
  }
  const pagesSection = part.showPages
    ? renderSidebarSection("pages", "Pages", part.pages.length, itemsBody(part.pages, true), { plus: {}, plusTitle: "New page" })
    : null;
  const favSection = part.showFavorites
    ? renderSidebarSection("favorites", "Favorites", part.favorites.length, itemsBody(part.favorites, false))
    : null;

  const emptyNote = part.favorites.length === 0 && part.sections.every((s) => s.items.length === 0) && !part.showPages
    ? el("div", { class: "rootline sidebar-empty-note" }, "Empty workspace — create a page or database above.")
    : null;

  return el(
    "div",
    { class: "items sidebar-sections" },
    newPageRow,
    emptyNote,
    favSection,
    ...sectionsEls,
    pagesSection,
  );
}

/**
 * "+ New page" popover: an empty page needs to know what it is — a page or a
 * database. (Page templates will join this menu later.)
 */
let newPageMenu = null; // { pop, keys: Map<key, fn>, index, items }
function closeNewPageMenu() {
  newPageMenu?.pop?.remove();
  newPageMenu = null;
}

/**
 * "+ New page" popover: an empty page needs to know what it is — a page or a
 * database. (Page templates will join this menu later.)
 * `anchor` may be a button element or a rect. Opens from the button, keyboard
 * shortcut (Ctrl/Cmd+N), or the "New page" menu; keys P / D / arrows / Enter
 * also work while it is open.
 */
function openNewPageMenu(evOrAnchor, opts = {}) {
  if (evOrAnchor?.preventDefault) evOrAnchor.preventDefault();
  closeNewPageMenu();
  const section = (opts && opts.section) || null;
  const r = evOrAnchor?.getBoundingClientRect?.() || evOrAnchor?.currentTarget?.getBoundingClientRect?.() || { left: 14, top: 90, bottom: 112 };
  const pop = el("div", { class: "sidebar-menu new-page-menu", style: `left:${Math.round(r.left)}px; top:${Math.round(r.bottom + 4)}px` });
  const choose = (kind) => { closeNewPageMenu(); createElement(kind, section ? { section } : {}); };
  const items = [
    { key: "p", label: "Page", hint: "A blank page with blocks", hintKey: "P", fn: () => choose("page") },
    { key: "d", label: "Database", hint: "A table of rows", hintKey: "D", fn: () => choose("database") },
  ];
  const buttons = items.map((it) =>
    el("button", { class: "sidebar-menu-item", onmousedown: (e) => { e.preventDefault(); it.fn(); } },
      el("span", { class: "new-page-item-label" }, it.label, el("kbd", { class: "new-page-kbd" }, it.hintKey)),
      el("span", { class: "new-page-item-hint" }, it.hint)));
  pop.append(el("div", { class: "new-page-menu-head" }, "New page"), ...buttons);
  document.body.append(pop);
  const state = { pop, index: 0 };
  const highlight = () => buttons.forEach((b, i) => b.classList.toggle("active", i === state.index));
  highlight();
  newPageMenu = {
    pop,
    onKey: (e) => {
      const k = e.key.toLowerCase();
      if (k === "escape") { e.preventDefault(); closeNewPageMenu(); return; }
      if (k === "arrowdown" || k === "arrowup") {
        e.preventDefault();
        state.index = (state.index + (k === "arrowdown" ? 1 : items.length - 1)) % items.length;
        highlight();
        return;
      }
      if (k === "enter") { e.preventDefault(); items[state.index].fn(); return; }
      const it = items.find((x) => x.key === k);
      if (it) { e.preventDefault(); it.fn(); }
    },
  };
  const onDown = (e) => {
    if (!pop.isConnected) { document.removeEventListener("mousedown", onDown, true); return; }
    if (e.target.closest?.(".new-page-menu, .new-page-btn, .sidebar-newpage, .sidebar-section-plus")) return;
    closeNewPageMenu();
    document.removeEventListener("mousedown", onDown, true);
  };
  setTimeout(() => document.addEventListener("mousedown", onDown, true), 0);
}

async function createElement(kind, opts = {}) {
  const title = kind === "page" ? "Untitled" : "Untitled database";
  const r = await api.request("create", { kind, title });
  if (!r.ok) {
    state.queryError = r.error;
    render();
    return;
  }
  if (opts.section) {
    // Put the new element in the sidebar section it was created from.
    await api.request("set_element_section", { kind, id: r.result.id, section: opts.section });
  }
  await reload();
  await openElement(kind, r.result.id);
}

async function runQuery() {
  const r = await api.request("query", { sql: state.queryText });
  if (r.ok) {
    state.queryResult = r.result;
    state.queryError = "";
  } else {
    state.queryError = r.error;
    state.queryResult = null;
  }
  render();
}

function renderValue(val) {
  if (val == null) return el("td", { class: "empty" }, "—");
  if (Array.isArray(val)) {
    return el("td", {}, ...val.map((x) => el("span", { class: "chip" }, String(x))));
  }
  return el("td", {}, typeof val === "object" ? JSON.stringify(val) : String(val));
}

// ---------------------------------------------------------------------------
// Database view editing (Phase 2): columns, rows, cells.
// `table` returns `column_defs` (id/key/label/field_type/config) and rows with
// their `id`. Edits call the mutation commands and reload the table.
// ---------------------------------------------------------------------------

/** Resolve a label (as used in `rows` keys) to its column definition. */
function columnDefByLabel(defs, label) {
  return (defs || []).find((d) => d.label === label || d.key === label) || null;
}

/** Candidate targets for an edge_ref picker: active refs from all tables/pages,
 *  or only the rows of `tableId` when the relation targets a database. */
async function refCandidates(tableId = null) {
  // Active pages + live rows are in `refs`; rows' titles are best-effort, so
  // show the title if present else the id.
  const esc = (v) => String(v).replaceAll("'", "''");
  const where = tableId
    ? `active = 1 AND deleted = 0 AND kind = 'row' AND table_id = '${esc(tableId)}'`
    : "active = 1 AND deleted = 0";
  const r = await api.request("query", { sql: `SELECT entity_id, kind, table_id, title FROM refs WHERE ${where} ORDER BY title COLLATE NOCASE` });
  if (!r.ok) return [];
  return r.result.rows || [];
}

/** Candidate items for a relation picker, optionally limited to a target
 *  database's rows with a filter tree and augmented with chosen display
 *  properties (`displayProperties`: target column keys, e.g. level, title).
 *  Returns refs-shaped items `{entity_id, kind, table_id, title, extras}`. */
async function relationPickerCandidates(tableId, displayProperties, filter) {
  const props = Array.isArray(displayProperties) ? displayProperties.filter((k) => typeof k === "string" && k) : [];
  const hasFilter = !!(filter && !filterIsEmpty(filter));
  if (!tableId || (props.length === 0 && !hasFilter)) {
    const rows = await refCandidates(tableId);
    return rows.map((r) => ({ entity_id: r.entity_id, kind: r.kind, table_id: r.table_id, title: r.title, extras: [] }));
  }
  const res = await api.request("table", { tableId, raw: true });
  if (!res.ok) return [];
  const defs = res.result.column_defs || [];
  const labelOf = (key) => { const d = defs.find((x) => x.key === key); return d ? (d.label || d.key) : key; };
  const titleDef = defs.find(isTitleColumnDef) || null;
  const titleLabel = titleDef ? (titleDef.label || titleDef.key) : "title";
  let rows = res.result.rows || [];
  if (hasFilter) rows = applyFilter(rows, filter, defs);
  const extraMap = relationExtras(defs, rows, props);
  return rows.map((row) => {
    const title = row[titleLabel] == null ? "" : String(row[titleLabel]);
    return { entity_id: row.id, kind: "row", table_id: tableId, title: title || row.id, extras: extraMap[row.id] || [] };
  });
}

/** Load the target table (raw rows + column defs) for relation display. */
async function loadRelationTarget(tableId) {
  if (!tableId) return null;
  const res = await api.request("table", { tableId, raw: true });
  if (!res.ok) return null;
  return { defs: res.result.column_defs || [], rows: res.result.rows || [] };
}

/** Relation picker popover. Shows the current selection at the top as links
 *  that can be removed (×), a search box that filters both the selection and
 *  the candidates, and the candidate list (titles only). Clicking a candidate
 *  adds it (a one-cardinality relation replaces the selection and closes;
 *  otherwise the picker stays open for more picks).
 *  opts: { tableId, selected: [{id, title}], cardinality, onAdd(id), onRemove(id) } */
function openRefPicker(anchor, opts = {}) {
  const { tableId = null, cardinality = "many", onAdd = null, onRemove = null, displayProperties = [], filter = null } = opts;
  let selected = (opts.selected || []).map((x) => (typeof x === "string" ? { id: x, title: x } : { id: String(x.id), title: x.title || x.id }));
  const pop = el("div", { class: "ref-picker" });
  const selHost = el("div", { class: "ref-picker-selected" });
  const input = el("input", { class: "ref-picker-input", type: "text", placeholder: tableId ? "Search…" : "Search pages and rows…" });
  const list = el("div", { class: "ref-picker-list" });
  let items = [];
  const close = () => {
    pop.remove();
    document.removeEventListener("mousedown", onDoc, true);
    document.removeEventListener("keydown", onKey, true);
  };
  const onDoc = (e) => { if (!pop.contains(e.target)) close(); };
  const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); close(); } };
  const draw = () => {
    const q = input.value.trim().toLowerCase();
    const matches = (it) => !q || (it.title || it.id).toLowerCase().includes(q) || it.id.toLowerCase().includes(q);
    const selShown = selected.filter(matches);
    selHost.replaceChildren(
      ...(selected.length ? [el("div", { class: "ref-picker-sel-head" }, "Selected")] : []),
      ...selShown.map((it) => el("div", { class: "ref-picker-sel-item" },
        el("span", { class: "mi ref-picker-link-icon", "aria-hidden": "true" }, "link"),
        el("span", { class: "ref-picker-sel-title", title: it.title }, it.title),
        el("button", {
          class: "ref-picker-sel-x mi", type: "button", title: "Remove",
          onmousedown: async (e) => {
            e.preventDefault(); e.stopPropagation();
            selected = selected.filter((x) => x.id !== it.id);
            draw();
            if (onRemove) await onRemove(it.id);
          },
        }, "close"),
      )),
    );
    selHost.style.display = selected.length ? "" : "none";
    const selIds = new Set(selected.map((x) => x.id));
    const itemText = (it) => [(it.title || it.entity_id), ...((it.extras || []).map((x) => `${x.label}: ${x.text}`))].join(" ").toLowerCase();
    const filtered = items
      .filter((it) => !selIds.has(it.entity_id))
      .filter((it) => !q || itemText(it).includes(q) || it.entity_id.toLowerCase().includes(q));
    list.replaceChildren(
      ...filtered.slice(0, 50).map((it) => el("button", {
        class: "ref-picker-item",
        type: "button",
        title: it.title || it.entity_id,
        onmousedown: async (e) => {
          e.preventDefault(); e.stopPropagation();
          const picked = { id: it.entity_id, title: it.title || it.entity_id };
          selected = cardinality === "one" ? [picked] : [...selected, picked];
          draw();
          if (onAdd) await onAdd(picked.id);
          if (cardinality === "one") close();
        },
      },
        el("span", { class: "ref-picker-item-title" }, it.title || it.entity_id),
        (it.extras && it.extras.length)
          ? el("span", { class: "ref-picker-item-sub" }, ...it.extras.flatMap((x, i) => [
              ...(i ? [" · "] : []),
              el("b", {}, x.label), ": ", x.text,
            ]))
          : null)),
      ...(filtered.length ? [] : [el("div", { class: "ref-picker-empty" }, selected.length ? "No more results" : "No results")]),
    );
  };
  input.addEventListener("input", draw);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      const first = list.querySelector(".ref-picker-item");
      if (first) first.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 }));
    }
  });
  pop.append(selHost, input, list);
  document.body.append(pop);
  const r = anchor.getBoundingClientRect();
  pop.style.left = `${Math.round(r.left)}px`;
  pop.style.top = `${Math.round(r.bottom + 4)}px`;
  requestAnimationFrame(() => {
    if (!pop.isConnected) return;
    const pr = pop.getBoundingClientRect();
    if (pr.right > window.innerWidth - 8) pop.style.left = `${Math.max(8, window.innerWidth - pr.width - 8)}px`;
    if (pr.bottom > window.innerHeight - 8) pop.style.top = `${Math.max(8, r.top - pr.height - 4)}px`;
  });
  relationPickerCandidates(tableId, displayProperties, filter).then((rows) => { items = rows; draw(); });
  draw();
  input.focus();
  document.addEventListener("mousedown", onDoc, true);
  document.addEventListener("keydown", onKey, true);
}

/** Save an inline block's local view config back into its page markdown. */
async function persistInlineConfig(key, config) {
  const scope = state.inlineTables[key];
  if (!scope) return false;
  const normalized = parseInlineConfig(serializeInlineConfig(config)) || config;
  scope.config = normalized;
  scope.tableId = normalized.table_id;
  const text = serializeInlineConfig(normalized);
  const sel = state.selection;
  if (sel.kind === "page" && sel.id === scope.pageId && sel.data) {
    const located = findInlineBlockInPage(sel.data, scope.inlineId);
    if (!located) return false;
    located.block.text = text;
    clearTimeout(bodySaveTimer);
    const r = await api.request("save_page", { id: sel.id, title: sel.data.title || "", blocks: sel.data.blocks || [] });
    if (!r.ok) { showToast(r.error || "Could not save inline database"); return false; }
    sel.data.properties = r.result.properties;
    sel.data.body = r.result.body;
    recordPageHistory(sel.id, r.result.title, sel.data.blocks, 1200);
  } else {
    const pg = await api.request("page", { id: scope.pageId });
    if (!pg.ok) { showToast(pg.error || "Could not load page"); return false; }
    const blocks = pg.result.blocks || [];
    const located = findInlineBlockInPage({ blocks }, scope.inlineId);
    if (!located) return false;
    located.block.text = text;
    const r = await api.request("save_page", { id: scope.pageId, title: pg.result.title || "", blocks });
    if (!r.ok) { showToast(r.error || "Could not save inline database"); return false; }
  }
  await refresh();
  if (document.querySelector(".sidebar .items")) refreshSidebarItems();
  return true;
}

/** Inline database view operations (stored on the page block, not the database). */
async function inlineViewRequest(cmd, args = {}) {
  let key = isInlineKey(args.tableId) ? args.tableId : null;
  if (!key && args.id) key = findInlineKeyForViewId(args.id);
  if (!key) return null;
  const scope = state.inlineTables[key];
  if (!scope) return null;
  let config = scope.config;
  let result = null;
  if (cmd === "upsert_view") {
    const out = upsertInlineView(config, { ...args, tableId: scope.tableId });
    if (!out.config) return null;
    config = out.config;
    result = out.view;
  } else if (cmd === "set_view") {
    const out = setInlineActiveView(config, args.viewId ?? null);
    config = out.config;
    result = { active_view_id: out.active_view_id };
  } else if (cmd === "delete_view") {
    const out = deleteInlineView(config, args.id);
    config = out.config;
    result = { deleted: args.id };
  } else if (cmd === "reorder_views") {
    const out = reorderInlineViews(config, args.ids || []);
    config = out.config;
    result = { ids: out.ids };
  } else {
    return null;
  }
  if (!(await persistInlineConfig(key, config))) return null;
  return result;
}

/** Inline database view options (stored on the page block, not the database). */
async function setTableViewOptions(kind, id, patch) {
  if (kind === "database" && isInlineKey(id)) {
    const scope = state.inlineTables[id];
    if (!scope) return { ok: false, error: "Inline database is not loaded" };
    const next = updateInlineViewOptions(scope.config, patch);
    if (!next) return { ok: false, error: "Could not update inline database" };
    const ok = await persistInlineConfig(id, next);
    return ok ? { ok: true, result: inlineViewOptions(next) } : { ok: false, error: "Could not save inline database" };
  }
  return api.request("set_view_options", { kind, id, ...patch });
}

async function apiTableRequest(cmd, args) {
  let a = args;
  if (a && typeof a === "object" && isInlineKey(a.tableId)) a = { ...a, tableId: realTableId(a.tableId) };
  return api.request(cmd, a);
}

async function dbRequest(cmd, args) {
  const viewCmd = cmd === "upsert_view" || cmd === "set_view" || cmd === "delete_view" || cmd === "reorder_views";
  if (viewCmd && (isInlineKey(args?.tableId) || (args?.id && findInlineKeyForViewId(args.id)))) {
    return inlineViewRequest(cmd, args);
  }
  let reqArgs = args;
  if (reqArgs && typeof reqArgs === "object" && isInlineKey(reqArgs.tableId)) {
    reqArgs = { ...reqArgs, tableId: realTableId(reqArgs.tableId) };
  }
  const r = await api.request(cmd, reqArgs);
  if (!r.ok) { showToast(r.error || "request failed"); return null; }
  return r.result;
}

async function reloadTable(id) {
  if (isInlineKey(id)) {
    await loadInlineTable(id);
    const scope = state.inlineTables[id];
    if (state.selection.kind === "database" && state.selection.inlineKey === id) {
      state.selection.data = scope?.data || null;
      state.selection.error = scope?.error || "";
    }
    if (state.selection.kind === "page" || (state.selection.kind === "database" && state.selection.inlineKey === id)) rerenderMain();
    if (document.querySelector(".sidebar .items")) refreshSidebarItems();
    return;
  }
  // From a row page, a column-level change reloads that row page instead of
  // navigating away to the database table.
  const sel = state.selection;
  if (sel.kind === "page" && sel.id && sel.data && sel.data.row && sel.data.row.table_id === id) {
    await reloadRowPage(sel.id);
    return;
  }
  await loadTable(id);
  rerenderMain();
}

/** "+ Add column": Notion-style property picker (name + type list). */
function openAddColumnDialog(tableId, tableData, rowPageId = null) {
  const overlay = el("div", { class: "confirm-overlay" });
  const close = () => overlay.remove();
  const existingKeys = (tableData?.column_defs || []).map((d) => d.key);
  // Row-page entry: the database's columns (minus the title) are in `entries`
  // so a same-named column is rejected/renamed with a suffix instead of
  // failing server-side.
  if (rowPageId && !tableData) {
    const sel = state.selection;
    const defs = sel.kind === "page" && sel.id === rowPageId && sel.data ? (sel.data.row_properties || []) : [];
    for (const d of defs) if (d.name && !existingKeys.includes(d.name)) existingKeys.push(d.name);
  }
  const nameInput = el("input", { class: "prop-add-name", type: "text", placeholder: "Property name" });
  const pick = async (propType) => {
    const typed = nameInput.value.trim();
    const label = typed || TYPE_BY_ID_LABEL(propType);
    if (propType === "relation") {
      close();
      await openRelationSetupDialog({
        tableId, label, existingKeys,
        onDone: async () => {
          if (rowPageId) await reloadRowPage(rowPageId);
          else await reloadTable(tableId);
        },
      });
      return;
    }
    if (propType === "rollup") {
      close();
      await openRollupSetupDialog({
        tableId, label, existingKeys,
        onDone: async () => {
          if (rowPageId) await reloadRowPage(rowPageId);
          else await reloadTable(tableId);
        },
      });
      return;
    }
    if (propType === "formula") {
      close();
      await openFormulaDialog({
        tableId, label: label || "Formula", existingKeys, rowPageId,
        onDone: async (newDef) => {
          if (rowPageId) await reloadRowPage(rowPageId);
          else await reloadTable(tableId);
          void newDef;
        },
      });
      return;
    }
    // Row page: the database's existing keys are already in `existingKeys`;
    // re-derive a free key server-side too if a stale list collides (e.g.
    // "Priority" taken → "Priority 2"), so adding from a row page never fails
    // just because another column has the same name.
    let key = columnKeyFor(label, existingKeys);
    const spec = columnSpecFor(propType);
    const payload = (k) => ({ tableId, key: k, label, field_type: spec.field_type, ...(spec.config ? { config: spec.config } : {}) });
    // Work on the raw API so a key collision ("column 'x' already exists") can
    // be retried with a suffixed key instead of showing a toast and failing.
    let r = await apiTableRequest("add_column", payload(key));
    if (!r.ok && /already exists/.test(String(r.error || ""))) {
      key = columnKeyFor(label, [...existingKeys, key, `${key}_2`]);
      r = await apiTableRequest("add_column", payload(key));
    }
    if (!r.ok) { showToast(r.error || "request failed"); return; }
    const res = r.result;
    if (!res) return;
    close();
    // On a row page the new column is added to the row's database: reload the
    // row page (its property list is the database's columns) as well as the
    // sidebar so the table view picks it up too.
    if (rowPageId) await reloadRowPage(rowPageId);
    else await reloadTable(tableId);
  };
  const { search, list } = propertyTypeList(pick, null);
  const dialog = el("div", { class: "confirm-dialog prop-add-dialog" },
    el("div", { class: "prop-add-body" },
      el("div", { class: "prop-add-head" },
        el("span", { class: "prop-add-icon mi" }, "view_column"),
        el("div", { class: "prop-add-namewrap" }, nameInput),
      ),
      el("div", { class: "prop-add-typesearch" }, el("span", { class: "mi" }, "search"), search),
      list,
    ),
  );
  nameInput.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); if (e.key === "Enter") { e.preventDefault(); search.focus(); } });
  dialog.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
  overlay.append(dialog);
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(); });
  document.body.append(overlay);
  nameInput.focus();
}
const TYPE_BY_ID_LABEL = (id) => (PROPERTY_TYPES.find((t) => t.id === id)?.label || "Property");

/** Relation setup dialog for a new or existing column:
 *  Related database (target_table), hard limit to one item (cardinality), and
 *  whether the relation shows on the linked item as a reverse column.
 *  - New column (`columnDef` absent): `add_column` with create_reverse_column.
 *  - Existing column (`columnDef` present): `update_column` with the new
 *    config (+ create_reverse_column when not paired yet; unpair when the
 *    "show on linked item" box is unchecked on a paired column).
 *  `onDone` runs after the write (e.g. reload the table). */
async function openRelationSetupDialog({ tableId, columnDef = null, label = "", existingKeys = [], onDone = null, onClose = null }) {
  const overlay = el("div", { class: "confirm-overlay" });
  const close = () => { overlay.remove(); if (onClose) onClose(); };
  const tablesRes = await api.request("tables");
  const tables = (tablesRes.ok ? tablesRes.result.tables || [] : []);
  const cur = columnDef ? relationConfig(columnDef) : null;
  const curTable = tables.find((t) => t.id === realTableId(tableId));
  const sourceName = curTable?.name || "Untitled";

  const targetSel = el("select", { class: "form-input" },
    ...tables.map((t) => el("option", { value: t.id, selected: cur?.target_table === t.id }, t.name || t.id)));
  const oneBox = el("input", { type: "checkbox" });
  if (cur?.cardinality === "one") oneBox.checked = true;
  const reverseBox = el("input", { type: "checkbox" });
  reverseBox.checked = true;
  if (columnDef && cur?.paired_column) reverseBox.checked = true;
  const reverseInput = el("input", { class: "form-input", type: "text", value: sourceName, placeholder: "Reverse property name" });
  const reverseOne = el("input", { type: "checkbox" });
  const reverseHint = el("div", { class: "form-hint" }, "creates a linked column on the related database");
  const alreadyPaired = !!(columnDef && cur && cur.paired_column);
  if (alreadyPaired) {
    // Already paired: the box controls whether the pair is kept or removed.
    // Unchecking removes the pair (both columns keep their values as
    // independent data); the reverse name/one controls only apply when a
    // new reverse column is created.
    reverseInput.disabled = true;
    reverseOne.disabled = true;
    reverseHint.textContent = "paired with an existing column — uncheck to remove the pair (values are kept on both sides)";
  }
  // A relation whose target database was deleted has no live target: fall
  // back to the first database (or none) instead of leaving the select blank.
  if (cur?.target_table && !tables.some((t) => t.id === cur.target_table)) {
    targetSel.value = tables[0]?.id || "";
  } else if (!cur?.target_table && columnDef && tables.length) {
    targetSel.value = tables[0]?.id || "";
  }
  // ---- Picker display properties + target filter ----------------------------
  // The relation can show chosen properties of the target row in the picker
  // (e.g. Level + Title of an employee) and limit which target rows can be
  // picked with a filter over the target's columns (e.g. Soft delete = No).
  const viewHost = el("div", { class: "relation-picker-config" });
  let targetDefs = [];
  let displayKeys = new Set(cur?.display_properties || []);
  let filterDraft = normalizeFilter(cur?.filter || emptyGroup());
  const loadTargetConfig = async (preserve) => {
    const tid = targetSel.value;
    const res = tid ? await api.request("table", { tableId: tid, raw: true }) : null;
    targetDefs = res && res.ok ? (res.result.column_defs || []) : [];
    if (!preserve) { displayKeys = new Set(); filterDraft = emptyGroup(); }
    viewHost.replaceChildren(
      el("div", { class: "relation-sec-title" }, "Show in picker"),
      el("div", { class: "form-hint" }, "Properties of the related row shown next to its title in the picker. The title is always shown."),
      el("div", { class: "relation-display-list" }, ...targetDefs.map((d) => {
        const isTitle = isTitleColumnDef(d);
        const box = el("input", { type: "checkbox", checked: isTitle || displayKeys.has(d.key) });
        if (isTitle) box.disabled = true;
        box.addEventListener("change", () => { if (box.checked) displayKeys.add(d.key); else displayKeys.delete(d.key); });
        return el("label", { class: "form-check-row relation-display-row" }, box,
          el("span", { class: "prop-type-icon mi" }, columnIcon(d)), el("span", {}, d.label || d.key));
      })),
      el("div", { class: "relation-sec-title" }, "Filter"),
      el("div", { class: "form-hint" }, "Only rows of the related database that match this filter can be picked."),
      targetDefs.length ? renderFilterEditor(targetDefs, filterDraft, () => {}) : el("div", { class: "form-hint" }, "No columns in the related database."),
    );
  };
  await loadTargetConfig(true);
  targetSel.addEventListener("change", () => { loadTargetConfig(false); });
  const errorEl = el("div", { class: "form-warning", role: "alert" });
  const submit = async () => {
    errorEl.textContent = "";
    const target = targetSel.value;
    if (!target) { errorEl.textContent = "Pick a related database."; return; }
    const cardinality = oneBox.checked ? "one" : "many";
    const displayProps = targetDefs.map((d) => d.key).filter((k) => {
      const d = targetDefs.find((x) => x.key === k);
      return d && (isTitleColumnDef(d) || displayKeys.has(k));
    });
    const targetFilter = filterIsEmpty(filterDraft) ? null : structuredClone(filterDraft);
    const relCfg = { target_table: target, cardinality };
    if (displayProps.length) relCfg.display_properties = displayProps;
    if (targetFilter) relCfg.filter = targetFilter;
    const cfg = {
      ...(columnDef?.config || {}),
      prop_type: "relation",
      relation: relCfg,
    };
    if (alreadyPaired && reverseBox.checked && cur?.paired_column) {
      // keep the existing pair pointer
      cfg.relation.paired_column = cur.paired_column;
    }
    const showOnLinked = reverseBox.checked;
    let r;
    if (!columnDef) {
      const props = { prop_type: "relation", relation: relCfg };
      const payload = {
        tableId, key: columnKeyFor(label, existingKeys), label, field_type: "edge_ref",
        config: props,
        ...(showOnLinked ? { create_reverse_column: true, reverse_label: reverseInput.value.trim() || sourceName } : {}),
        ...(showOnLinked && reverseOne.checked ? { reverse_cardinality: "one" } : {}),
      };
      r = await apiTableRequest("add_column", payload);
      if (!r.ok && /already exists/.test(String(r.error || ""))) {
        payload.key = columnKeyFor(label, [...existingKeys, payload.key, `${payload.key}_2`]);
        r = await apiTableRequest("add_column", payload);
      }
    } else {
      const payload = { columnId: columnDef.id, field_type: "edge_ref", config: cfg };
      if (showOnLinked && !alreadyPaired) {
        payload.create_reverse_column = true;
        payload.reverse_label = reverseInput.value.trim() || sourceName;
        if (reverseOne.checked) payload.reverse_cardinality = "one";
      }
      r = await api.request("update_column", payload);
    }
    if (!r.ok) { errorEl.textContent = r.error || "request failed"; return; }
    close();
    if (onDone) await onDone();
  };
  overlay.append(el("div", { class: "confirm-dialog relation-setup-dialog" },
    el("h3", {}, columnDef ? `Relation — ${columnDef.label || columnDef.key}` : `Relation — ${label}`),
    el("label", { class: "form-label" }, "Related database", targetSel),
    el("label", { class: "form-check-row" }, oneBox, el("span", {}, "Limit to one item")),
    viewHost,
    el("label", { class: "form-check-row" }, reverseBox, el("span", {}, "Show on the linked item")),
    el("label", { class: "form-label" }, "Reverse property name", reverseInput),
    el("label", { class: "form-check-row" }, reverseOne, el("span", {}, "Limit the reverse relation to one item")),
    reverseHint,
    errorEl,
    el("div", { class: "form-actions" },
      el("button", { class: "small-btn", onclick: close }, "Cancel"),
      el("button", { class: "small-btn primary", onclick: submit }, columnDef ? "Save" : "Create relation"),
    ),
  ));
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(); });
  overlay.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); close(); } });
  document.body.append(overlay);
  targetSel.focus();
}

function openRelationOptionsDialog(def, tableId) {
  return openRelationSetupDialog({
    tableId,
    columnDef: def,
    onDone: async () => { await dbRequest("ingest", {}); await reloadTable(tableId); },
  });
}

/** "Change type": pick a Notion-style property type for an existing column. */
function openChangeColumnTypeDialog(def, tableId) {
  const overlay = el("div", { class: "confirm-overlay" });
  const close = () => overlay.remove();
  const current = propTypeForColumn(def);
  const pick = async (propType) => {
    if (propType === "relation") {
      close();
      await openRelationSetupDialog({ tableId, columnDef: def, onDone: async () => { await dbRequest("ingest", {}); await reloadTable(tableId); } });
      return;
    }
    if (propType === "rollup") {
      close();
      await openRollupSetupDialog({ tableId, columnDef: def, onDone: async () => { await dbRequest("ingest", {}); await reloadTable(tableId); } });
      return;
    }
    if (propType === "formula") {
      close();
      await openFormulaDialog({ tableId, def, label: def.label || def.key, onDone: async () => { await reloadTable(tableId); } });
      return;
    }
    const spec = columnSpecFor(propType);
    const cfg = { ...(def.config || {}), ...(spec.config || {}) };
    delete cfg.rollup;
    const res = await dbRequest("update_column", { columnId: def.id, field_type: spec.field_type, config: cfg });
    if (!res) return;
    close();
    await reloadTable(tableId);
  };
  const { search, list } = propertyTypeList(pick, current);
  const dialog = el("div", { class: "confirm-dialog prop-add-dialog" },
    el("div", { class: "prop-add-body" },
      el("div", { class: "prop-add-section" }, `Type of “${def.label || def.key}”`),
      el("div", { class: "prop-add-typesearch" }, el("span", { class: "mi" }, "search"), search),
      list,
    ),
  );
  dialog.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
  overlay.append(dialog);
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(); });
  document.body.append(overlay);
  search.focus();
}

/** Column (property) menu opened by clicking the column header. Notion-style:
 *  inline name input, Change type ▸, Sort ▸, Edit options…, Icon…, Duplicate,
 *  Configure rollup…, Delete property. */
function openColumnMenu(anchor, def, tableId, colLabel) {
  closePropPopover();
  document.querySelectorAll(".column-menu").forEach((n) => n.remove());
  const label = colLabel || def.label || def.key;
  const menu = el("div", { class: "page-menu column-menu" });
  let sub = null;
  const closeSub = () => { sub?.remove(); sub = null; };

  const closeMenu = () => {
    document.removeEventListener("mousedown", onDown, true);
    document.removeEventListener("keydown", onKey, true);
    window.removeEventListener("scroll", onScroll, true);
    window.removeEventListener("resize", onScroll);
    closeSub();
    menu.remove();
  };
  const onDown = (e) => {
    if (!menu.isConnected) { closeMenu(); return; }
    if (e.target.closest?.(".column-menu, .prop-popover, .confirm-overlay")) return;
    closeMenu();
  };
  const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); closeMenu(); } };
  // Close on scrolls of the page/table, but keep the menu open when the user
  // scrolls inside the menu itself (e.g. the Change type submenu's type list).
  const onScroll = (e) => {
    const t = e && e.target;
    if (t && t.nodeType === 1 && t.closest?.(".column-menu")) return;
    closeMenu();
  };

  const openSub = (items) => {
    closeSub();
    const r = menu.getBoundingClientRect();
    sub = el("div", { class: "page-menu column-menu column-submenu", style: `left:${Math.round(Math.min(window.innerWidth - 230, r.right + 2))}px; top:${Math.round(r.top)}px` }, ...items);
    document.body.append(sub);
    requestAnimationFrame(() => {
      if (!sub || !sub.isConnected) return;
      const sr = sub.getBoundingClientRect();
      if (sr.bottom > window.innerHeight - 8) sub.style.top = `${Math.max(8, window.innerHeight - sr.height - 8)}px`;
    });
  };

  const item = (text, fn, opts = {}) =>
    el("button", {
      class: `page-menu-item prop-menu-item${opts.danger ? " danger" : ""}${opts.sub ? " sub-arrow" : ""}${opts.checked ? " checked" : ""}`,
      onmousedown: (e) => {
        e.preventDefault(); e.stopPropagation();
        if (opts.sub) { opts.sub(e); return; }
        closeMenu(); fn();
      },
    },
      opts.icon ? el("span", { class: "prop-menu-icon mi" }, opts.icon) : null,
      el("span", { class: "prop-menu-label" }, text),
      opts.checked ? el("span", { class: "prop-menu-check" }, "✓") : null,
      opts.sub ? el("span", { class: "prop-menu-arrow" }, "›") : null,
    );

  const setType = async (propType) => {
    if (propType === "rollup") {
      await openRollupSetupDialog({ tableId, columnDef: def, onDone: async () => { await dbRequest("ingest", {}); await reloadTable(tableId); } });
      return;
    }
    if (propType === "formula") {
      await openFormulaDialog({ tableId, def, label: def.label || def.key, onDone: async () => { await reloadTable(tableId); } });
      return;
    }
    const spec = columnSpecFor(propType);
    const cfg = { ...(def.config || {}), ...(spec.config || {}) };
    delete cfg.rollup;
    const res = await dbRequest("update_column", { columnId: def.id, field_type: spec.field_type, config: cfg });
    if (res) await reloadTable(tableId);
  };
  const applySort = async (dir) => {
    const tableData = currentTableData(tableId);
    const st = tableViewState(tableId);
    const active = tableData && st.activeViewId ? (tableData.views || []).find((v) => v.id === st.activeViewId) : null;
    if (active) {
      const others = (active.sort || []).filter((x) => x.field !== def.key);
      const sorts = dir ? [...others, { field: def.key, direction: dir }] : others;
      const res = await dbRequest("upsert_view", { id: active.id, name: active.name, sort: sorts });
      if (res) { closeMenu(); await reloadTable(tableId); }
      return;
    }
    if (dir) state.tableSort[tableId] = { key: label, dir };
    else delete state.tableSort[tableId];
    rerenderMain();
  };
  const setOverflow = async (mode) => {
    const cfg = { ...(def.config || {}) };
    if (mode === "ellipsis") delete cfg.overflow; else cfg.overflow = mode;
    const res = await dbRequest("update_column", { columnId: def.id, config: cfg });
    if (res) await reloadTable(tableId);
  };
  const rename = async (newLabel) => {
    const v = String(newLabel || "").trim();
    if (!v || v === (def.label || def.key)) return;
    const res = await dbRequest("update_column", { columnId: def.id, label: v });
    if (res) {
      // Keep an active sort attached to the renamed column.
      if (state.tableSort[tableId] && state.tableSort[tableId].key === label) state.tableSort[tableId].key = v;
      await reloadTable(tableId);
    }
  };

  // Inline property name input (Notion style), with the property icon.
  const nameInput = el("input", { class: "col-menu-name", type: "text", value: label, "aria-label": "Property name" });
  nameInput.addEventListener("blur", () => { const v = nameInput.value.trim(); if (v && v !== label) rename(v); });
  nameInput.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); nameInput.blur(); } if (e.key === "Escape") { e.preventDefault(); closeMenu(); } });
  nameInput.addEventListener("mousedown", (e) => e.stopPropagation());
  // Clicking the icon next to the name opens the icon picker (the menu stays
  // open underneath so the new icon shows immediately).
  const iconBtn = el("button", {
    class: "prop-type-icon mi col-menu-icon", title: "Change property icon",
    onmousedown: (e) => {
      e.preventDefault(); e.stopPropagation();
      openColumnIconPicker(iconBtn, def, tableId, label, async () => { closeMenu(); await reloadTable(tableId); });
    },
  }, columnIcon(def));
  menu.append(el("div", { class: "col-menu-head" }, iconBtn, nameInput));

  const sortSpec = state.tableSort[tableId] || null;
  const isSortedHere = sortSpec && sortSpec.key === label;
  const pt = propTypeForColumn(def);
  const selectLike = ["select", "multi_select"].includes(pt);

  menu.append(
    isTitleColumnDef(def) ? null : item("Change type", () => {}, { icon: "swap_horiz", sub: () => {
      const { search, list } = propertyTypeList((type) => { closeMenu(); setType(type); }, pt);
      openSub([el("div", { class: "prop-add-typesearch" }, el("span", { class: "mi" }, "search"), search), list]);
      search.focus();
    } }),
    item("Sort", () => {}, { icon: "swap_vert", sub: () => {
      openSub([
        item("Ascending", () => { closeMenu(); applySort("asc"); }, { icon: "arrow_upward", checked: isSortedHere && sortSpec.dir === "asc" }),
        item("Descending", () => { closeMenu(); applySort("desc"); }, { icon: "arrow_downward", checked: isSortedHere && sortSpec.dir === "desc" }),
        item("Custom order", () => { closeMenu(); applySort(null); }, { icon: "close", checked: !sortSpec || !isSortedHere }),
      ]);
    } }),
    item("Long content", () => {}, { icon: "format_text_wrap", sub: () => {
      const cur = columnOverflow(def);
      openSub([
        item("Ellipsis", () => { closeMenu(); setOverflow("ellipsis"); }, { icon: "more_horiz", checked: cur === "ellipsis" }),
        item("Wrap", () => { closeMenu(); setOverflow("wrap"); }, { icon: "wrap_text", checked: cur === "wrap" }),
        item("Resize to fit", () => { closeMenu(); setOverflow("resize"); }, { icon: "open_in_full", checked: cur === "resize" }),
      ]);
    } }),
    selectLike ? item("Edit options…", () => openEditOptionsDialog(def, tableId), { icon: "checklist" }) : null,
    pt === "date" ? item("Date options…", () => openDateOptionsDialog(def, tableId), { icon: "event" }) : null,
    pt === "number" ? item("Number format…", () => openNumberFormatDialog(def, tableId), { icon: "tag" }) : null,
    pt === "relation" ? item("Relation options…", () => openRelationOptionsDialog(def, tableId), { icon: "hub" }) : null,
    el("div", { class: "prop-menu-sep" }),
    isTitleColumnDef(def) ? null : item("Hide column", async () => {
      closeMenu();
      const td = currentTableData(tableId);
      if (td) await toggleColumnVisibility(tableId, td, def, true);
    }, { icon: "visibility_off" }),
    item("Duplicate property", () => { closeMenu(); duplicatePropertyFlow(def, () => reloadTable(tableId)); }, { icon: "content_copy" }),
    pt === "formula" ? item("Edit formula…", () => openFormulaDialog({ tableId, def, label: def.label || def.key, onDone: async () => { await reloadTable(tableId); } }), { icon: "functions" }) : null,
    pt === "rollup" ? item("Configure rollup…", () => openRollupDialog(def, tableId), { icon: "functions" }) : null,
    isTitleColumnDef(def) ? null : item("Delete property", async () => {
      closeMenu();
      const ok = await confirmDeleteProperty(label);
      if (!ok) return;
      const res = await dbRequest("delete_column", { columnId: def.id });
      if (res) {
        if (state.tableSort[tableId] && state.tableSort[tableId].key === label) delete state.tableSort[tableId];
        await reloadTable(tableId);
      }
    }, { icon: "delete", danger: true }),
  );
  // Drop the null placeholder (non-select columns have no Edit options item).
  for (const n of [...menu.childNodes]) if (n.nodeType === 3) n.remove();

  document.body.append(menu);
  const r = anchor.getBoundingClientRect();
  menu.style.left = `${Math.round(r.left)}px`;
  menu.style.top = `${Math.round(r.bottom + 4)}px`;
  requestAnimationFrame(() => {
    const mr = menu.getBoundingClientRect();
    if (mr.right > window.innerWidth - 8) menu.style.left = `${Math.max(8, window.innerWidth - mr.width - 8)}px`;
    if (mr.bottom > window.innerHeight - 8) menu.style.top = `${Math.max(8, r.top - mr.height - 4)}px`;
  });
  // Defer so the opening mousedown does not immediately close it.
  setTimeout(() => {
    if (!menu.isConnected) return;
    document.addEventListener("mousedown", onDown, true);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onScroll);
  }, 0);
}

let columnsMenuEl = null;
let columnsMenuCleanup = null;
function closeColumnsVisibilityMenu() {
  columnsMenuCleanup?.();
  columnsMenuCleanup = null;
  columnsMenuEl?.remove();
  columnsMenuEl = null;
}

/** Show / hide & order properties menu (the ⋯ button in the table header):
 *  the database's columns in order with a divider line — everything above the
 *  line is visible in the table (in that order), everything below is hidden.
 *  Drag a property across the line to show/hide it, drag properties to
 *  reorder them, or drag the line itself. The title column is locked visible
 *  (it can still be reordered above the line). The menu stays open while
 *  editing; it closes on a click outside, Escape, or clicking ⋯ again. */
function openColumnsVisibilityMenu(anchor, tableId, data) {
  closeColumnsVisibilityMenu();
  const d = data || currentTableData(tableId);
  if (!d) return;
  const pop = el("div", { class: "page-menu column-menu columns-visibility-menu" });
  pop.addEventListener("mousedown", (e) => e.stopPropagation());
  const roCheck = () => currentReadonly() || !!((currentTableData(tableId) || d).locked);
  const curData = () => currentTableData(tableId) || d;
  const curLayout = () => currentColumnLayout(tableId, curData());
  let drag = null; // { kind: "item", key } | { kind: "divider" }
  const clearDrop = () => pop.querySelectorAll(".drag-over-top, .drag-over-bottom, .divider-drag-over").forEach((n) => n.classList.remove("drag-over-top", "drag-over-bottom", "divider-drag-over"));
  const save = async (layout) => {
    if (roCheck()) return;
    await saveColumnLayout(tableId, curData(), layout);
    if (columnsMenuEl === pop) draw();
  };
  const dropOnRow = (e, idx) => {
    e.preventDefault();
    clearDrop();
    if (!drag) return;
    const r = e.currentTarget.getBoundingClientRect();
    const after = e.clientY > r.top + r.height / 2;
    const defs = curData().column_defs || [];
    const layout = curLayout();
    if (drag.kind === "divider") {
      const vc = after ? idx + 1 : idx;
      drag = null;
      save(setLayoutDivider(layout, defs, vc));
      return;
    }
    const key = drag.key;
    const from = layout.keys.indexOf(key);
    if (from < 0) { drag = null; return; }
    // Final index of the dropped row: the target row's index in the list
    // without the dragged row, plus one when dropped on its lower half.
    const target = idx - (from < idx ? 1 : 0) + (after ? 1 : 0);
    drag = null;
    save(moveColumnInLayout(layout, defs, key, target));
  };
  // Show/hide a property by key (drop on the divider line toggles it: hidden
  // above the line shows at the end of the visible part; visible goes to the
  // top of the hidden part).
  const toggleByKey = (key, forceHide = null) => {
    const defs = curData().column_defs || [];
    const l = curLayout();
    const def = defs.find((x) => x.key === key);
    if (!def) return;
    const visible = l.keys.indexOf(key) < l.visibleCount;
    const hide = forceHide == null ? visible : forceHide;
    const { visible_columns, hidden_columns } = toggleVisibleColumn(defs, l.keys.slice(0, l.visibleCount), l.keys.slice(l.visibleCount), key, hide);
    save(columnLayout(defs, { visible_columns, hidden_columns }));
  };
  const draw = () => {
    const cur = curData();
    const defs = cur.column_defs || [];
    const layout = curLayout();
    const ro = roCheck();
    const rows = [];
    layout.keys.forEach((key, idx) => {
      if (idx === layout.visibleCount) rows.push(dividerRow(layout));
      const def = defs.find((x) => x.key === key);
      if (!def) return;
      const lockedTitle = isTitleColumnDef(def);
      const visible = idx < layout.visibleCount;
      const row = el("div", {
        class: `columns-menu-item menu-row${visible ? " visible" : " hidden"}${lockedTitle ? " locked" : ""}`,
        "data-key": key,
        draggable: ro ? null : "true",
        title: lockedTitle ? "The title column is always shown (drag to reorder)" : (visible ? "Visible — drag below the line to hide" : "Hidden — drag above the line to show"),
        ondragstart: (e) => { if (ro) return; drag = { kind: "item", key }; row.classList.add("dragging"); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", key); },
        ondragend: () => { row.classList.remove("dragging"); drag = null; clearDrop(); },
        ondragover: (e) => {
          if (ro || !drag) return;
          if (drag.kind === "item" && drag.key === key) return;
          e.preventDefault();
          clearDrop();
          const r = row.getBoundingClientRect();
          row.classList.add(e.clientY > r.top + r.height / 2 ? "drag-over-bottom" : "drag-over-top");
        },
        ondragleave: () => row.classList.remove("drag-over-top", "drag-over-bottom"),
        ondrop: (e) => dropOnRow(e, idx),
      },
        el("span", { class: "columns-menu-handle mi", title: "Drag to reorder / show / hide" }, "drag_indicator"),
        el("span", { class: "prop-menu-icon mi" }, columnIcon(def)),
        el("span", { class: "prop-menu-label" }, def.label || def.key),
        lockedTitle ? el("span", { class: "prop-menu-check mi cols-lock", title: "Always shown" }, "lock") : null,
      );
      rows.push(row);
    });
    if (layout.visibleCount >= layout.keys.length) rows.push(dividerRow(layout));
    // Tail drop zone below the line: drop a property here to hide it (or drag
    // the line here to show every property).
    rows.push(el("div", {
      class: "columns-drop-tail",
      title: "Drop a property here to hide it",
      ondragover: (e) => { if (roCheck() || !drag) return; e.preventDefault(); e.currentTarget.classList.add("divider-drag-over"); },
      ondragleave: (e) => e.currentTarget.classList.remove("divider-drag-over"),
      ondrop: (e) => {
        e.preventDefault();
        e.currentTarget.classList.remove("divider-drag-over");
        if (!drag) return;
        const defs = curData().column_defs || [];
        const l = curLayout();
        if (drag.kind === "divider") { drag = null; save(setLayoutDivider(l, defs, l.keys.length)); return; }
        const key = drag.key;
        drag = null;
        toggleByKey(key, true); // hide it (top of the hidden part)
      },
    }, "drop here to hide"));
    if (ro) {
      // read-only: nothing to change
    } else {
      rows.push(el("div", { class: "columns-menu-foot" },
        el("button", { class: "columns-menu-showall", type: "button", title: "Show every property (keep the order)", onmousedown: (e) => {
          e.preventDefault(); e.stopPropagation();
          if (roCheck()) return;
          const defs = curData().column_defs || [];
          const l = curLayout();
          save(setLayoutDivider(l, defs, l.keys.length));
        } }, "Show all properties"),
      ));
    }
    pop.replaceChildren(
      el("div", { class: "columns-menu-head" }, "Show / hide properties"),
      el("div", { class: "columns-menu-hint" }, "Above the line: visible (in this order). Below: hidden. Drag to reorder."),
      el("div", { class: "columns-menu-list" }, ...rows),
    );
  };
  const dividerRow = (layout) => {
    const ro = roCheck();
    const nVisible = layout.visibleCount;
    return el("div", {
      class: "columns-divider",
      draggable: ro ? null : "true",
      title: "Drag the line to show / hide properties",
      ondragstart: (e) => { if (ro) return; drag = { kind: "divider" }; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", "divider"); },
      ondragend: () => { drag = null; clearDrop(); },
      ondragover: (e) => {
        if (ro || !drag || drag.kind !== "item") return;
        e.preventDefault();
        clearDrop();
        // Dropping a property on the line shows it at the end of the visible part.
        e.currentTarget.classList.add("divider-drag-over");
      },
      ondragleave: (e) => e.currentTarget.classList.remove("divider-drag-over"),
      ondrop: (e) => {
        e.preventDefault();
        clearDrop();
        if (!drag || drag.kind !== "item") { drag = null; return; }
        const key = drag.key;
        drag = null;
        // Dropping on the line shows a hidden property (at the end of the
        // visible part) or hides a visible one (at the top of the hidden part).
        toggleByKey(key);
      },
    },
      el("span", { class: "columns-divider-line" }),
      el("span", { class: "columns-divider-label" }, nVisible > 0 ? `${nVisible} visible · ${layout.keys.length - nVisible} hidden` : "all hidden"),
      el("span", { class: "columns-divider-line" }),
    );
  };
  draw();
  document.body.append(pop);
  columnsMenuEl = pop;
  const r = anchor.getBoundingClientRect();
  pop.style.left = `${Math.round(r.left)}px`;
  pop.style.top = `${Math.round(r.bottom + 4)}px`;
  requestAnimationFrame(() => {
    if (!pop.isConnected) return;
    const mr = pop.getBoundingClientRect();
    if (mr.right > window.innerWidth - 8) pop.style.left = `${Math.max(8, window.innerWidth - mr.width - 8)}px`;
    if (mr.bottom > window.innerHeight - 8) pop.style.top = `${Math.max(8, r.top - mr.height - 4)}px`;
  });
  const onDown = (e) => {
    if (!pop.isConnected) { closeColumnsVisibilityMenu(); return; }
    if (e.target.closest?.(".columns-visibility-menu")) return;
    if (e.target.closest?.(".th-columns-btn")) { closeColumnsVisibilityMenu(); e.stopPropagation(); e.preventDefault(); return; }
    closeColumnsVisibilityMenu();
  };
  document.addEventListener("mousedown", onDown, true);
  const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); closeColumnsVisibilityMenu(); } };
  document.addEventListener("keydown", onKey, true);
  columnsMenuCleanup = () => {
    document.removeEventListener("mousedown", onDown, true);
    document.removeEventListener("keydown", onKey, true);
  };
}

/** Searchable Material Symbols picker for a database property's icon (stored
 *  as `config.icon` on the column; default is the property type's icon). */
function openColumnIconPicker(anchor, def, tableId, label, after = null) {
  document.querySelectorAll(".col-icon-picker").forEach((n) => n.remove());
  const r = anchor.getBoundingClientRect();
  const pop = el("div", { class: "prop-popover col-icon-picker", style: `left:${Math.round(r.left)}px; top:${Math.round(r.bottom + 4)}px` });
  const search = el("input", { class: "prop-pop-input", type: "text", placeholder: "Search icons…" });
  const grid = el("div", { class: "col-icon-grid" });
  const current = def.config && def.config.icon;
  const closeColIconPicker = () => { pop.remove(); document.removeEventListener("mousedown", onDown, true); document.removeEventListener("keydown", onKey, true); };
  const setColumnIcon = async (icon) => {
    const cfg = { ...(def.config || {}) };
    if (icon) cfg.icon = icon; else delete cfg.icon;
    closeColIconPicker();
    const res = await dbRequest("update_column", { columnId: def.id, config: cfg });
    if (res) { if (after) await after(); else await reloadTable(tableId); }
  };
  const onDown = (e) => { if (!pop.isConnected) { closeColIconPicker(); return; } if (e.target.closest?.(".col-icon-picker, .column-menu")) return; closeColIconPicker(); };
  const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); closeColIconPicker(); } };
  const draw = () => {
    const q = search.value.trim().toLowerCase();
    const list = (q ? MATERIAL_ICONS.filter((n) => n.includes(q)) : MATERIAL_ICONS).slice(0, 240);
    grid.replaceChildren(...list.map((n) => el("button", {
      class: `col-icon-item mi${n === current ? " on" : ""}`, title: n,
      onmousedown: async (e) => { e.preventDefault(); e.stopPropagation(); await setColumnIcon(n); },
    }, n)));
  };
  search.addEventListener("input", draw);
  const resetBtn = el("button", { class: "small-btn", title: "Use the default icon for the property type", onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); setColumnIcon(null); } }, "Default icon");
  pop.append(
    el("div", { class: "col-icon-head" }, el("span", { class: "col-icon-title" }, `Icon — ${label}`), resetBtn),
    search,
    grid,
  );
  draw();
  document.body.append(pop);
  requestAnimationFrame(() => {
    const pr = pop.getBoundingClientRect();
    if (pr.right > window.innerWidth - 8) pop.style.left = `${Math.max(8, window.innerWidth - pr.width - 8)}px`;
    if (pr.bottom > window.innerHeight - 8) pop.style.top = `${Math.max(8, r.top - pr.height - 4)}px`;
  });
  setTimeout(() => { document.addEventListener("mousedown", onDown, true); document.addEventListener("keydown", onKey, true); }, 0);
  pop.addEventListener("mousedown", (e) => e.stopPropagation());
  search.focus();
}

/** "Edit options…": manage a select / multi-select column's option list —
 *  ordered options with color swatches, inline rename (cascades to every row),
 *  delete, reorder (drag or ↑/↓) and add. Stored on the column config. */
function openEditOptionsDialog(def, tableId) {
  const overlay = el("div", { class: "confirm-overlay edit-options-overlay" });
  const close = () => overlay.remove();
  let cur = def;
  let palette = null;
  const closePalette = () => { palette?.remove(); palette = null; };
  const listEl = el("div", { class: "opt-list" });
  const addInput = el("input", { class: "form-input", type: "text", placeholder: "New option name" });
  let addColor = null; // explicit color for the next added option; null = automatic
  let dragFrom = -1;

  const refreshDef = async () => {
    // `table` is a read command: ingest first so the just-written option ops are indexed.
    await dbRequest("ingest", {});
    await loadTable(tableId);
    rerenderMain();
    const fresh = currentTableData(tableId);
    const nd = (fresh?.column_defs || []).find((d) => d.id === cur.id);
    if (nd) { cur = nd; titleEl.textContent = `Options — ${cur.label || cur.key}`; }
  };
  const opts = () => (cur.config && Array.isArray(cur.config.options) ? cur.config.options : []);
  // The whole `table` payload is re-read after each write anyway; the config
  // options are also returned by add/rename/reorder commands (`{options}`),
  // so adopt them immediately for the redraw.
  const adoptOptions = (res) => {
    const o = res && res.options;
    if (Array.isArray(o)) cur = { ...cur, config: { ...(cur.config || {}), options: o } };
  };

  const openColorPalette = (anchor, name, color) => {
    closePalette();
    const r = anchor.getBoundingClientRect();
    const pop = el("div", { class: "opt-color-pop", style: `left:${Math.round(r.left)}px; top:${Math.round(r.bottom + 4)}px` },
      ...OPTION_COLORS.map((c) => el("button", {
        class: `opt-color-swatch pill-color-${c}${c === color ? " on" : ""}`, title: c,
        onmousedown: async (e) => {
          e.preventDefault(); e.stopPropagation();
          closePalette();
          const res = await dbRequest("set_column_option_color", { columnId: cur.id, name, color: c });
          if (res) { adoptOptions(res); await refreshDef(); draw(); }
        },
      })));
    document.body.append(pop);
    palette = pop;
    setTimeout(() => {
      const onDown = (e) => {
        if (!pop.isConnected) { document.removeEventListener("mousedown", onDown, true); return; }
        if (e.target.closest?.(".opt-color-pop, .opt-swatch-btn")) return;
        closePalette(); document.removeEventListener("mousedown", onDown, true);
      };
      document.addEventListener("mousedown", onDown, true);
    }, 0);
  };

  const draw = () => {
    listEl.replaceChildren();
    const list = opts();
    if (list.length === 0) listEl.append(el("div", { class: "form-hint" }, "No options yet — add one below."));
    list.forEach((o, idx) => {
      const row = el("div", {
        class: "opt-row",
        draggable: "true",
        ondragstart: (e) => { dragFrom = idx; e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", o.name); } catch {} row.classList.add("dragging"); },
        ondragend: () => { dragFrom = -1; row.classList.remove("dragging"); listEl.querySelectorAll(".drag-over").forEach((x) => x.classList.remove("drag-over")); },
        ondragover: (e) => { if (dragFrom >= 0) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; row.classList.add("drag-over"); } },
        ondragleave: () => row.classList.remove("drag-over"),
        ondrop: async (e) => {
          e.preventDefault(); row.classList.remove("drag-over");
          const from = dragFrom; dragFrom = -1;
          if (from < 0 || from === idx) return;
          const names = opts().map((x) => x.name);
          const [moved] = names.splice(from, 1);
          names.splice(idx, 0, moved);
          const res = await dbRequest("reorder_column_options", { columnId: cur.id, names });
          if (res) { adoptOptions(res); await refreshDef(); draw(); }
        },
      },
        el("span", { class: "opt-drag", title: "Drag to reorder" }, "⋮⋮"),
        el("button", {
          class: `opt-swatch-btn pill-color-${o.color || "gray"}`, title: "Background color",
          onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); openColorPalette(e.currentTarget, o.name, o.color); },
        }),
        (() => {
          const inp = el("input", { class: "opt-name-input", type: "text", value: o.name, "aria-label": "Option name" });
          const commit = async () => {
            const to = inp.value.trim();
            if (!to || to === o.name) { inp.value = o.name; return; }
            const res = await api.request("rename_column_option", { columnId: cur.id, from: o.name, to });
            if (!res.ok) { showToast(res.error || "Rename failed"); inp.value = o.name; return; }
            adoptOptions(res.result);
            await refreshDef(); draw();
          };
          inp.addEventListener("blur", commit);
          inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); inp.blur(); } if (e.key === "Escape") { e.preventDefault(); inp.value = o.name; inp.blur(); } });
          return inp;
        })(),
        el("button", { class: "small-btn icon-btn", title: "Move up", disabled: idx === 0 ? "" : null, onclick: async () => {
          const names = opts().map((x) => x.name); [names[idx - 1], names[idx]] = [names[idx], names[idx - 1]];
          const res = await dbRequest("reorder_column_options", { columnId: cur.id, names });
          if (res) { adoptOptions(res); await refreshDef(); draw(); }
        } }, "↑"),
        el("button", { class: "small-btn icon-btn", title: "Move down", disabled: idx === list.length - 1 ? "" : null, onclick: async () => {
          const names = opts().map((x) => x.name); [names[idx + 1], names[idx]] = [names[idx], names[idx + 1]];
          const res = await dbRequest("reorder_column_options", { columnId: cur.id, names });
          if (res) { adoptOptions(res); await refreshDef(); draw(); }
        } }, "↓"),
        el("button", { class: "small-btn icon-btn danger-btn", title: "Delete option (removed from every row)", onclick: async () => {
          const res = await api.request("delete_column_option", { columnId: cur.id, name: o.name });
          if (!res.ok) { showToast(res.error || "Delete failed"); return; }
          adoptOptions(res.result);
          await refreshDef(); draw();
        } }, "✕"),
      );
      listEl.append(row);
    });
    // Legacy values used by rows that are not in the stored option list yet.
    const label = cur.label || cur.key;
    const rows = currentTableData(tableId)?.rows || [];
    const unlisted = unlistedOptionValues(rows, label, list);
    if (unlisted.length > 0) {
      listEl.append(el("div", { class: "opt-unlisted-head" }, "Used in rows but not in the list"));
      for (const name of unlisted) {
        listEl.append(el("div", { class: "opt-row" },
          el("span", { class: "opt-drag", style: "visibility:hidden" }, "⋮⋮"),
          propertyPill(name),
          el("span", { class: "opt-name-input", style: "flex:1" }, name),
          el("button", { class: "small-btn", title: "Add to the option list", onclick: async () => {
            const res = await api.request("add_column_option", { columnId: cur.id, name });
            if (!res.ok) { showToast(res.error || "Add failed"); return; }
            adoptOptions(res.result); await refreshDef(); draw();
          } }, "Add"),
        ));
      }
    }
    syncAddSwatch();
  };
  const addSwatch = el("button", {
    type: "button", class: "opt-swatch-btn", title: "Color for the new option",
    onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); openAddColorPalette(e.currentTarget); },
  });
  const syncAddSwatch = () => {
    const auto = nextOptionColor(opts());
    const shown = addColor || auto;
    addSwatch.className = `opt-swatch-btn pill-color-${shown}`;
    addSwatch.title = addColor
      ? `New option color: ${addColor} (click to change)`
      : `Automatic color: ${auto} (first unused or least-used — click to pick)`;
  };
  const openAddColorPalette = (anchor) => {
    closePalette();
    const r = anchor.getBoundingClientRect();
    const choose = (c) => { addColor = c; closePalette(); syncAddSwatch(); };
    const pop = el("div", { class: "opt-color-pop opt-color-pop-add", style: `left:${Math.round(r.left)}px; top:${Math.round(r.bottom + 4)}px` },
      el("button", {
        class: `opt-color-swatch opt-auto-swatch${addColor == null ? " on" : ""}`,
        title: "Automatic (first unused color, else least-used)",
        onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); choose(null); },
      }, "A"),
      ...OPTION_COLORS.map((c) => el("button", {
        class: `opt-color-swatch pill-color-${c}${addColor === c ? " on" : ""}`, title: c,
        onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); choose(c); },
      })),
    );
    document.body.append(pop);
    palette = pop;
    setTimeout(() => {
      const onDown = (e) => {
        if (!pop.isConnected) { document.removeEventListener("mousedown", onDown, true); return; }
        if (e.target.closest?.(".opt-color-pop, .opt-swatch-btn")) return;
        closePalette(); document.removeEventListener("mousedown", onDown, true);
      };
      document.addEventListener("mousedown", onDown, true);
    }, 0);
  };
  const add = async () => {
    const name = addInput.value.trim();
    if (!name) return;
    const args = { columnId: cur.id, name };
    if (addColor) args.color = addColor;
    const res = await api.request("add_column_option", args);
    if (!res.ok) { showToast(res.error || "Add failed"); return; }
    addInput.value = "";
    addColor = null;
    adoptOptions(res.result);
    await refreshDef(); draw();
    addInput.focus();
  };
  addInput.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); add(); } if (e.key === "Escape") close(); });
  const titleEl = el("h3", {}, `Options — ${cur.label || cur.key}`);
  const dialog = el("div", { class: "confirm-dialog edit-options-dialog" },
    titleEl,
    el("p", { class: "form-hint" }, "Rename an option to rename it on every row. Click a color square to pick any color (colors can repeat); new options get the first unused color, or the least-used one when all are taken. Drag or use ↑/↓ to reorder. Deleting removes it from every row."),
    listEl,
    el("div", { class: "customize-add-row" }, addInput, addSwatch, el("button", { class: "small-btn primary", onclick: add }, "Add option")),
    el("div", { class: "form-actions" }, el("button", { class: "small-btn", onclick: close }, "Done")),
  );
  draw();
  overlay.append(dialog);
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) { closePalette(); close(); } });
  document.body.append(overlay);
  addInput.focus();
}

/** Rollup setup dialog: pick the relation property to source from, the
 *  property to get on the related table, the aggregate (List default) and the
 *  list display (Inline / Multiple lines). Used for a new column (`columnDef`
 *  absent → add_column) or an existing one (update_column). */
async function openRollupSetupDialog({ tableId, columnDef = null, label = "", existingKeys = [], onDone = null, onClose = null }) {
  const overlay = el("div", { class: "confirm-overlay" });
  const close = () => { overlay.remove(); if (onClose) onClose(); };
  const tablesRes = await api.request("tables");
  const tables = (tablesRes.ok ? tablesRes.result.tables || [] : []);
  const sourceTableId = realTableId(tableId);
  const sources = rollupSources(sourceTableId, tables);
  if (sources.length === 0) {
    showToast("Add a relation column first");
    close();
    return;
  }
  const cur = columnDef ? rollupConfig(columnDef) : null;
  const curTable = tables.find((t) => t.id === sourceTableId);
  const sourceName = curTable?.name || "Untitled";
  const sourceSel = el("select", { class: "form-input" });
  const fieldSel = el("select", { class: "form-input" });
  const aggSel = el("select", { class: "form-input" },
    ...["list", "count", "sum", "min", "max", "avg"].map((a) => el("option", { value: a, selected: (cur?.aggregate || "list") === a }, a === "list" ? "List (default)" : a[0].toUpperCase() + a.slice(1))));
  const displaySel = el("select", { class: "form-input" },
    ...[["inline", "Inline"], ["lines", "Multiple lines"]].map(([v, l]) => el("option", { value: v, selected: (cur?.display || "inline") === v }, l)));
  const displayHost = el("label", { class: "form-label" }, "List display", displaySel);
  const fieldHost = el("label", { class: "form-label" }, "Property to get", fieldSel);
  const errorEl = el("div", { class: "form-warning", role: "alert" });

  // Prefill from the column's existing rollup config when it names a source.
  const sourceIndex = () => {
    const want = cur ? sources.findIndex((s) => s.key === cur.relation && (!cur.direction || s.direction === cur.direction)) : -1;
    return want >= 0 ? want : 0;
  };
  const drawSources = () => {
    sourceSel.replaceChildren(...sources.map((s, i) => el("option", { value: String(i), selected: i === sourceIndex() },
      `${s.label} (${s.tableName || s.tableId}${s.direction === "forward" ? "" : " → this table"})`)));
  };
  const currentSource = () => sources[Number(sourceSel.value)] || sources[0];
  const drawFields = () => {
    const src = currentSource();
    const fields = rollupFieldOptions(src, tables);
    const want = cur && cur.target_field;
    const idx = want ? fields.findIndex((f) => f.key === want) : -1;
    fieldSel.replaceChildren(...fields.map((f, i) => el("option", { value: f.key, selected: i === (idx >= 0 ? idx : 0) }, f.label || f.key)));
  };
  const drawControlVisibility = () => {
    const isCount = aggSel.value === "count";
    fieldHost.style.display = isCount ? "none" : "";
    displayHost.style.display = aggSel.value === "list" ? "" : "none";
  };
  drawSources();
  drawFields();
  drawControlVisibility();
  sourceSel.addEventListener("change", drawFields);
  aggSel.addEventListener("change", drawControlVisibility);

  const submit = async () => {
    errorEl.textContent = "";
    const src = currentSource();
    const aggregate = aggSel.value;
    const rollup = { relation: src.key, direction: src.direction, aggregate, display: displaySel.value };
    if (aggregate !== "count") {
      const field = fieldSel.value;
      if (!field) { errorEl.textContent = "Pick a property to get."; return; }
      rollup.target_field = field;
    }
    if (!columnDef) {
      const key = columnKeyFor(label, existingKeys);
      const payload = { tableId, key, label, field_type: "rollup", config: { prop_type: "rollup", rollup } };
      let r = await apiTableRequest("add_column", payload);
      if (!r.ok && /already exists/.test(String(r.error || ""))) {
        payload.key = columnKeyFor(label, [...existingKeys, key, `${key}_2`]);
        r = await apiTableRequest("add_column", payload);
      }
      if (!r.ok) { errorEl.textContent = r.error || "request failed"; return; }
    } else {
      const cfg = { ...(columnDef.config || {}), prop_type: "rollup", rollup };
      const r = await api.request("update_column", { columnId: columnDef.id, field_type: "rollup", config: cfg });
      if (!r.ok) { errorEl.textContent = r.error || "request failed"; return; }
    }
    close();
    if (onDone) await onDone();
  };

  overlay.append(el("div", { class: "confirm-dialog rollup-setup-dialog" },
    el("h3", {}, columnDef ? `Rollup — ${columnDef.label || columnDef.key}` : `Rollup — ${label}`),
    el("label", { class: "form-label" }, "Relation property", sourceSel),
    fieldHost,
    el("label", { class: "form-label" }, "Aggregate", aggSel),
    displayHost,
    errorEl,
    el("div", { class: "form-actions" },
      el("button", { class: "small-btn", onclick: close }, "Cancel"),
      el("button", { class: "small-btn primary", onclick: submit }, columnDef ? "Save" : "Create rollup"),
    ),
  ));
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(); });
  overlay.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); close(); } });
  document.body.append(overlay);
  sourceSel.focus();
  void sourceName;
}

/** Formula editor dialog (new Formula column or editing an existing one):
 *  expression textarea with a live preview (the core evaluates the
 *  expression for a sample row), a list of the database's properties to
 *  insert (`prop("Label")`) and the available functions. */
async function openFormulaDialog({ tableId, def = null, label = "Formula", existingKeys = [], rowPageId = null, onDone = null }) {
  const overlay = el("div", { class: "confirm-overlay" });
  const close = () => overlay.remove();
  const cur = def && def.config && def.config.formula && typeof def.config.formula === "object" ? def.config.formula : {};
  const exprInput = el("textarea", { class: "formula-input", rows: "4", spellcheck: "false", placeholder: 'e.g. upper(Stage) + ": " + format(Amount * 2)' });
  exprInput.value = cur.expr || "";
  const errorEl = el("div", { class: "formula-error", role: "alert" });
  const previewEl = el("div", { class: "formula-preview" });
  // Sample row for the preview: the row page's row, or the first loaded row.
  let sampleTable = realTableId(tableId), sampleRow = null;
  const sel = state.selection;
  const openTableData = currentTableData(tableId);
  if (sel.kind === "page" && sel.data && sel.data.row) {
    sampleTable = sel.data.row.table_id || realTableId(tableId);
    sampleRow = sel.data.row.row_id || null;
  } else if (openTableData && Array.isArray(openTableData.rows) && openTableData.rows.length) {
    sampleRow = openTableData.rows[0].id || null;
  }
  // The table's properties (for insertion + the docs hint): prefer the open
  // table data; fall back to loading the table.
  let defs = openTableData ? openTableData.column_defs || [] : [];
  if (sel.kind === "page" && sel.data && sel.data.row) defs = sel.data.row_properties || [];
  if (!defs.length && sampleTable) {
    const r = await api.request("table", { tableId: sampleTable, raw: true });
    if (r.ok) defs = r.result.column_defs || [];
  }
  const insertAtCursor = (text) => {
    const start = exprInput.selectionStart ?? exprInput.value.length;
    const end = exprInput.selectionEnd ?? exprInput.value.length;
    exprInput.value = exprInput.value.slice(0, start) + text + exprInput.value.slice(end);
    const pos = start + text.length;
    exprInput.focus();
    exprInput.setSelectionRange(pos, pos);
    schedulePreview();
  };
  let previewSeq = 0;
  let previewTimer = 0;
  const runPreview = async () => {
    const expr = exprInput.value.trim();
    if (!expr) { previewEl.textContent = ""; errorEl.textContent = ""; return; }
    const seq = ++previewSeq;
    const r = await api.request("eval_formula", { tableId: sampleTable || "", rowId: sampleRow || "", expr });
    if (seq !== previewSeq) return;
    if (!r.ok) { errorEl.textContent = r.error || "invalid formula"; previewEl.textContent = ""; return; }
    errorEl.textContent = "";
    previewEl.replaceChildren(el("span", { class: "formula-preview-label" }, "Preview: "), el("span", { class: "formula-preview-value" }, r.result.display === "" ? "—" : String(r.result.display)), el("span", { class: "formula-preview-type" }, ` (${r.result.type})`));
  };
  const schedulePreview = () => { clearTimeout(previewTimer); previewTimer = setTimeout(runPreview, 160); };
  exprInput.addEventListener("input", schedulePreview);
  exprInput.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); close(); } });
  const propBtns = defs.map((d) => el("button", { class: "formula-prop-btn", type: "button", title: `Insert prop("${d.label || d.key}")`, onmousedown: (e) => { e.preventDefault(); insertAtCursor(`prop("${(d.label || d.key).replace(/"/g, '\\"')}")`); } }, d.label || d.key));
  const save = async () => {
    errorEl.textContent = "";
    const expr = exprInput.value.trim();
    if (!expr) { errorEl.textContent = "Enter a formula expression."; exprInput.focus(); return; }
    const cfg = { ...(def && def.config ? def.config : {}), prop_type: "formula", formula: { expr } };
    delete cfg.rollup;
    let r;
    if (def) {
      r = await api.request("update_column", { columnId: def.id, field_type: "formula", config: cfg });
    } else {
      const key = columnKeyFor(label, existingKeys);
      r = await apiTableRequest("add_column", { tableId, key, label, field_type: "formula", config: cfg });
    }
    if (!r.ok) { errorEl.textContent = r.error || "request failed"; return; }
    close();
    if (onDone) await onDone(r.result);
  };
  overlay.append(el("div", { class: "confirm-dialog formula-dialog" },
    el("h3", {}, `Formula — ${label}`),
    el("div", { class: "formula-layout" },
      el("div", { class: "formula-props" },
        el("div", { class: "formula-sec-title" }, "Properties"),
        propBtns.length ? el("div", { class: "formula-prop-list" }, ...propBtns) : el("div", { class: "form-hint" }, "No properties yet."),
      ),
      el("div", { class: "formula-main" },
        el("div", { class: "formula-sec-title" }, "Expression"),
        exprInput,
        errorEl,
        previewEl,
      ),
    ),
    el("div", { class: "form-hint formula-hint" },
      "Operators: + - * / % ^, == != > >= < <=, and/or/not, ternary ? : . Properties: prop(\"Name\") or the property name. Relations: prop(\"Rel\").first().Prop, map(Rel, current.title). Functions: if, ifs, empty, length, upper, lower, trim, substring, contains, test, match, replace, replaceAll, repeat, format, toNumber, add/subtract/multiply/divide/mod/pow, min, max, sum, mean, median, abs, round, ceil, floor, sqrt, now, today, parseDate, dateAdd, dateSubtract, dateBetween, year/month/date/day/hour/minute, formatDate, first, last, at, slice, concat, sort, reverse, join, split, unique, includes, find, findIndex, filter, some, every, map, flat, let, lets."),
    el("div", { class: "form-actions" },
      el("button", { class: "small-btn", onclick: close }, "Cancel"),
      el("button", { class: "small-btn primary", onclick: save }, def ? "Save" : "Create formula"),
    ),
  ));
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(); });
  document.body.append(overlay);
  exprInput.focus();
  if (exprInput.value.trim()) schedulePreview();
}

/** Configure the rollup on an existing column (column menu). */
function openRollupDialog(def, tableId) {
  return openRollupSetupDialog({
    tableId,
    columnDef: def,
    onDone: async () => { await dbRequest("ingest", {}); await reloadTable(tableId); },
  });
}

/** Row hover controls: shown at the left edge of the hovered row (like block
 *  controls); the ⋮⋮ handle opens the row menu popover. */
let dbRowMenu = null;
let dbRowMenuCleanup = null;
function closeDbRowMenu() {
  dbRowMenuCleanup?.();
  dbRowMenuCleanup = null;
  dbRowMenu?.remove();
  dbRowMenu = null;
}

/** Row menu (opened from the in-cell drag handle): open page, insert above/
 *  below, select, delete. Closes on outside click, Escape, scroll, after an
 *  action. */
function openRowMenu(anchor, rowId, tableId) {
  closeDbRowMenu();
  const data = currentTableData(tableId);
  const row = (data?.rows || []).find((r) => r.id === rowId) || null;
  const selected = !!(state.rowSelection[tableId] && state.rowSelection[tableId].has(rowId));
  const item = (label, icon, fn, extra = "") => el("button", {
    class: `prop-menu-item${extra ? " " + extra : ""}`,
    onmousedown: async (e) => {
      e.preventDefault(); e.stopPropagation();
      closeDbRowMenu();
      fn();
    },
  }, el("span", { class: "prop-menu-icon mi" }, icon), el("span", { class: "prop-menu-label" }, label));
  const menu = el("div", { class: "page-menu prop-menu row-menu" },
    row && row.page ? item("Open page", "open_in_new", () => openElement("page", row.page, { newTab: true })) : null,
    item("Insert row above", "arrow_upward", () => addRowNear(tableId, rowId, true)),
    item("Insert row below", "arrow_downward", () => addRowNear(tableId, rowId, false)),
    el("div", { class: "menu-sep" }),
    item(selected ? "Deselect row" : "Select row", "check_box", () => toggleRowSelection(tableId, rowId)),
    item("Delete row", "delete", async () => {
      const res = await dbRequest("delete_row", { rowId });
      if (res) await reloadTable(tableId);
    }, "danger"),
  );

  document.body.append(menu);
  const r = anchor.getBoundingClientRect();
  menu.style.left = `${Math.round(r.left)}px`;
  menu.style.top = `${Math.round(r.bottom + 4)}px`;
  requestAnimationFrame(() => {
    const mr = menu.getBoundingClientRect();
    if (mr.right > window.innerWidth - 8) menu.style.left = `${Math.max(8, window.innerWidth - mr.width - 8)}px`;
    if (mr.bottom > window.innerHeight - 8) menu.style.top = `${Math.max(8, r.top - mr.height - 4)}px`;
  });
  dbRowMenu = menu;
  const onDown = (e) => {
    if (!menu.isConnected) { closeDbRowMenu(); return; }
    if (e.target.closest?.(".row-menu")) return;
    closeDbRowMenu();
  };
  const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); closeDbRowMenu(); } };
  const onScroll = () => closeDbRowMenu();
  const onResize = () => closeDbRowMenu();
  // Defer so the opening mousedown does not immediately close it.
  setTimeout(() => {
    document.addEventListener("mousedown", onDown, true);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
  }, 0);
  dbRowMenuCleanup = () => {
    document.removeEventListener("mousedown", onDown, true);
    document.removeEventListener("keydown", onKey, true);
    window.removeEventListener("scroll", onScroll, true);
    window.removeEventListener("resize", onResize);
  };
}

/** Selected row ids for a table (session state). */
function rowSelectionFor(tableId) {
  if (!state.rowSelection[tableId]) state.rowSelection[tableId] = new Set();
  return state.rowSelection[tableId];
}

function toggleRowSelection(tableId, rowId) {
  const sel = rowSelectionFor(tableId);
  if (sel.has(rowId)) sel.delete(rowId); else sel.add(rowId);
  const tr = document.querySelector(`.db-table-editor tr[data-row-id="${CSS.escape(rowId)}"]`);
  tr?.classList.toggle("row-selected", sel.has(rowId));
  const chk = tr?.querySelector(".cell-row-check");
  if (chk) { chk.classList.toggle("checked", sel.has(rowId)); chk.textContent = sel.has(rowId) ? "✓" : ""; }
  rerenderMain();
}

async function deleteSelectedRows(tableId) {
  const sel = rowSelectionFor(tableId);
  const ids = [...sel];
  for (const id of ids) {
    const res = await dbRequest("delete_row", { rowId: id });
    if (res) sel.delete(id);
  }
  rerenderMain();
  await reloadTable(tableId);
}

// ---- Database row marquee selection (drag across rows) ---------------------
let rowMarquee = null; // { tableId, startX, startY, dragging, rect, base, ids }

/** Rows of one database table currently intersect a viewport rectangle. */
function rowMarqueeHits(tableId, left, top, width, height) {
  const hit = new Set();
  const rows = document.querySelectorAll(`.db-table-editor table.db-grid[data-table-id="${CSS.escape(tableId)}"] tbody tr[data-row-id]`);
  for (const tr of rows) {
    const b = tr.getBoundingClientRect();
    const intersects = b.left < left + width && b.right > left && b.top < top + height && b.bottom > top;
    if (intersects) hit.add(tr.dataset.rowId);
  }
  return hit;
}

function paintRowSelection(tableId, selected) {
  const rows = document.querySelectorAll(`.db-table-editor table.db-grid[data-table-id="${CSS.escape(tableId)}"] tbody tr[data-row-id]`);
  for (const tr of rows) {
    const on = selected.has(tr.dataset.rowId);
    tr.classList.toggle("row-selected", on);
    const chk = tr.querySelector(".cell-row-check");
    if (chk) { chk.classList.toggle("checked", on); chk.textContent = on ? "✓" : ""; }
  }
}

function updateRowMarquee(x, y) {
  const m = rowMarquee;
  if (!m) return;
  const left = Math.min(m.startX, x);
  const top = Math.min(m.startY, y);
  const width = Math.abs(x - m.startX);
  const height = Math.abs(y - m.startY);
  m.rect.style.left = `${left}px`;
  m.rect.style.top = `${top}px`;
  m.rect.style.width = `${width}px`;
  m.rect.style.height = `${height}px`;
  const hits = rowMarqueeHits(m.tableId, left, top, width, height);
  const next = new Set(m.base);
  for (const id of hits) next.add(id);
  m.ids = next;
  paintRowSelection(m.tableId, next);
}

function startRowMarquee(e, tableId) {
  const additive = !!(e.ctrlKey || e.metaKey);
  const base = additive ? new Set(rowSelectionFor(tableId)) : new Set();
  const rect = el("div", { class: "marquee-rect db-row-marquee" });
  rowMarquee = { tableId, startX: e.clientX, startY: e.clientY, dragging: false, rect, base, ids: new Set(base) };
  const onMove = (ev) => {
    if (!rowMarquee) return;
    if (!rowMarquee.dragging) {
      if (Math.hypot(ev.clientX - rowMarquee.startX, ev.clientY - rowMarquee.startY) < 4) return;
      rowMarquee.dragging = true;
      document.body.classList.add("marquee-active", "row-marquee-active");
      document.body.append(rowMarquee.rect);
    }
    ev.preventDefault();
    updateRowMarquee(ev.clientX, ev.clientY);
  };
  const onUp = (ev) => {
    document.removeEventListener("mousemove", onMove, true);
    document.removeEventListener("mouseup", onUp, true);
    if (rowMarquee && rowMarquee.dragging) updateRowMarquee(ev.clientX, ev.clientY);
    const m = rowMarquee;
    rowMarquee = null;
    document.body.classList.remove("marquee-active", "row-marquee-active");
    m?.rect.remove();
    if (!m) return;
    if (m.dragging) {
      state.rowSelection[m.tableId] = new Set(m.ids);
      rerenderMain();
    } else if (!additive) {
      const cur = rowSelectionFor(m.tableId);
      if (cur.size) {
        state.rowSelection[m.tableId] = new Set();
        rerenderMain();
      }
    }
  };
  document.addEventListener("mousemove", onMove, true);
  document.addEventListener("mouseup", onUp, true);
}

/** Insert a new row right below `rowId` (or above with `above`). The new row
 *  is appended by the core, then moved into place in the custom order. */
async function addRowNear(tableId, rowId, above) {
  const data = currentTableData(tableId);
  const order = (data?.rows || []).map((r) => r.id);
  const idx = order.indexOf(rowId);
  const target = idx < 0 ? (above ? 0 : order.length) : (above ? idx : idx + 1);
  // In a grouped view, an inserted row inherits the neighbouring row's group value.
  let groupFields = {};
  const groupBy = data ? effectiveGroupBy(tableId, data) : null;
  if (groupBy && data) {
    const def = (data.column_defs || []).find((d) => d.key === groupBy.field);
    const row = (data.rows || []).find((r) => r.id === rowId);
    const ptype = def ? propTypeForColumn(def) : "";
    if (def && row && !["formula", "rollup", "created_time", "last_edited_time", "relation", "place", "files"].includes(ptype)) {
      const value = row[def.label || def.key] !== undefined ? row[def.label || def.key] : row[def.key];
      if (value !== undefined && value !== null && !(Array.isArray(value) && value.length === 0)) {
        groupFields = { [groupBy.field]: Array.isArray(value) ? value.slice() : value };
      }
    }
  }
  const fields = rowDefaultsFields(tableId, data, groupFields);
  const res = await dbRequest("add_row", { tableId, fields });
  if (!res) return;
  if (target < order.length) {
    await dbRequest("move_row", { rowId: res.id, index: target });
  }
  await reloadTable(tableId);
}

/** Typed cell editor for the database table (ADR-0010/typed columns). */
function renderEditableCell(row, def, tableId) {
  const label = def.label;
  const val = row[label];
  const ftype = def.field_type || "scalar";
  const isTitle = def.key === "title" || def.key === "name";
  const ptype = isTitle ? "text" : propTypeForColumn(def);
  const ro = currentReadonly();
  const isSet = ftype === "set" || ftype === "edge_ref" || ftype === "ordered_list";
  const overflow = columnOverflow(def);
  // Mark the cell with its column's long-content mode (ellipsis | wrap | resize).
  const cell = (attrs, ...kids) => {
    const td = el("td", { ...attrs, class: `${attrs.class || ""} cell-ov-${overflow}`.trim() }, ...kids);
    return td;
  };

  const commit = async (value) => {
    const res = await dbRequest("set_cell", { rowId: row.id, key: def.key, value });
    if (res) await reloadTable(tableId);
  };

  // Formula: computed read-only value (evaluated by the core).
  if (ptype === "formula") return cell({ class: "rollup-cell formula-cell" }, el("span", { class: "rollup-text formula-text", title: (def.config && def.config.formula && def.config.formula.expr) || "" }, formulaValueNode(val, def)));
  // Rollup: computed read-only value (list inline or one value per line).
  const rcfg = rollupConfig(def);
  if (rcfg) {
    const f = formatRollupValue(val, rcfg);
    if (f.lines.length === 0) return cell({ class: "rollup-cell" }, el("span", { class: "prop-placeholder" }, "—"));
    if (rcfg.display === "lines" && rcfg.aggregate === "list") {
      return cell({ class: "rollup-cell cell-ov-wrap" }, el("div", { class: "rollup-lines" }, ...f.lines.map((line) => el("div", { class: "rollup-line" }, line))));
    }
    return cell({ class: "rollup-cell" }, el("span", { class: "rollup-text" }, f.text));
  }

  if (ro) {
    // Read-only cells: plain chips/text, no inputs or add buttons.
    if (ptype === "place") return cell({ class: "place-cell" }, val ? placeChip(val) : el("span", { class: "prop-placeholder" }, "—"));
    if (ptype === "date") return cell({ class: "date-cell" }, dateEditorControl(val, dateConfigForColumn(def), true, () => {}));
    if (ptype === "checkbox") return cell({}, val === true ? "✓" : "—");
    if (val == null || val === "") return cell({ class: "empty" }, "—");
    if (Array.isArray(val)) return cell({}, el("div", { class: "cell-pills" }, ...val.map((x) => el("span", { class: "chip" }, String(x)))));
    if (isTitle) {
      const iconNode = renderIconEl(row.page_icon, row.page_icon_image, { className: "cell-page-icon", color: row.page_icon_color })
        || defaultTypeIcon("page", "cell-page-icon");
      return cell({ class: "cell-title" }, el("div", {
        class: "cell-title-inner",
        title: row.page ? `${PRIMARY_MOD}-click to open row page` : null,
        onmousedown: (e) => {
          if ((e.ctrlKey || e.metaKey) && row.page) {
            e.preventDefault(); e.stopPropagation();
            openElement("page", row.page, { newTab: true });
          }
        },
      }, el("span", { class: "cell-title-icon" }, iconNode), el("span", { class: "cell-title-text" }, typeof val === "object" ? JSON.stringify(val) : String(val))));
    }
    return cell({}, typeof val === "object" ? JSON.stringify(val) : String(val));
  }

  if (ptype === "checkbox") {
    const on = val === true;
    const paint = (btn, state) => {
      btn.classList.toggle("checked", state);
      btn.title = state ? "Checked" : "Unchecked";
      btn.textContent = state ? "✓" : "";
    };
    const btn = el("button", {
      class: `prop-check${on ? " checked" : ""}`, title: on ? "Checked" : "Unchecked",
      onmousedown: async (e) => {
        e.preventDefault(); e.stopPropagation();
        if (ro) return;
        // Optimistic: flip the row model + the button right away, then persist
        // in the background. A full table reload only happens when the active
        // view's filter/sort/grouping depends on this column (so the row may
        // move or disappear), and scroll positions are preserved.
        const next = row[label] !== true;
        row[label] = next;
        paint(btn, next);
        const res = await dbRequest("set_cell", { rowId: row.id, key: def.key, value: next });
        if (!res) { row[label] = !next; paint(btn, !next); return; }
        const data = currentTableData(tableId);
        if (!data) return;
        const st = tableViewState(tableId);
        const views = data.views || [];
        const f = effectiveFilter(st, views);
        const dependsOnFilter = !filterIsEmpty(f) && filterFields(f).has(def.key);
        const sorts = effectiveSorts(tableId, data) || [];
        const dependsOnSort = sorts.some((x) => x && x.field === def.key);
        const gb = effectiveGroupBy(tableId, data);
        const dependsOnGroup = !!(gb && gb.field === def.key);
        if (dependsOnFilter || dependsOnSort || dependsOnGroup) await reloadTable(tableId);
      },
    }, on ? "✓" : "");
    return cell({ class: "cell-edit cell-check" }, btn);
  }

  if (ptype === "select") {
    const shown = val == null || val === "" ? null : String(val);
    const cfgOptions = def.config && Array.isArray(def.config.options) ? def.config.options : null;
    const colorMap = optionColorMap(cfgOptions || []);
    return cell({ class: "cell-edit" }, el("button", {
      class: "prop-select cell-select",
      onmousedown: (e) => {
        e.preventDefault(); e.stopPropagation();
        const rowVals = (currentTableData(tableId)?.rows || []).map((r) => (r[label] == null || r[label] === "" ? null : String(r[label]))).filter(Boolean);
        const options = [...new Set([...(cfgOptions ? optionNames(cfgOptions) : []), ...rowVals])];
        openCellSelectPopover(e.currentTarget, shown, options, async (v) => {
          closePropPopover();
          if (v !== "" && !options.includes(v)) {
            const add = await dbRequest("add_column_option", { columnId: def.id, name: v });
            if (add && def.config) def.config.options = add.options;
          }
          commit(v === "" ? null : v);
        }, colorMap);
      },
    }, shown != null ? propertyPill(shown, colorMap[shown]) : el("span", { class: "prop-placeholder" }, "Empty")));
  }

  if (ptype === "place") {
    const shown = val == null ? "" : String(val);
    return cell({ class: "cell-edit place-cell" }, el("button", { class: "place-btn", title: "Pick a place on the map", onmousedown: (e) => {
      e.preventDefault(); e.stopPropagation();
      openPlacePicker(shown, (v) => { if (v !== shown) commit(v === "" ? null : v); });
    } }, shown ? placeChip(shown) : el("span", { class: "prop-placeholder" }, "Empty")));
  }

  if (ptype === "date") {
    const dcfg = dateConfigForColumn(def);
    return cell({ class: "cell-edit date-cell" }, dateEditorControl(val, dcfg, false, (v) => commit(v)));
  }

  if (ptype === "number") {
    // Display state: formatted value (prefix/suffix, %, bar, donut, conditional
    // formatting color). Editing state: raw number input.
    const td = cell({ class: "cell-edit cell-number-cell" });
    const showView = () => {
      const view = el("button", {
        class: "cell-number-view", type: "button", title: "Edit number",
        onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); showEditor(); },
      }, val == null ? el("span", { class: "prop-placeholder" }, "—") : numberDisplayNode(val, def.config && def.config.number));
      td.replaceChildren(view);
    };
    const showEditor = () => {
      const inp = el("input", { class: "cell-input cell-number", type: "text", inputmode: "decimal", value: val == null ? "" : String(val), placeholder: "0" });
      const submit = async () => {
        const res = parsePropertyValue("number", inp.value);
        if (!res.ok) { inp.classList.add("invalid"); showToast(res.error || "Enter a number"); inp.value = val == null ? "" : String(val); return; }
        inp.classList.remove("invalid");
        const cur = val == null ? null : Number(val);
        if (cur === res.value) { showView(); return; }
        commit(res.value);
      };
      inp.addEventListener("blur", submit);
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") { e.preventDefault(); inp.blur(); }
        if (e.key === "Escape") { e.preventDefault(); inp.value = val == null ? "" : String(val); inp.blur(); showView(); }
      });
      td.replaceChildren(inp);
      inp.focus(); inp.select?.();
    };
    showView();
    return td;
  }
  if (ftype === "edge_ref" && (relationConfig(def) || ptype === "relation")) {
    // Relation cell: resolved titles as chips; a one-cardinality column shows
    // at most one chip. Clicking the cell (chips or the empty placeholder)
    // opens the relation picker (selection on top, searchable) — no "+"
    // button; chips also have a × to remove. Current ids come from the read
    // model because the row value carries resolved titles.
    const rel = relationConfig(def) || { target_table: null, cardinality: "many", paired_column: null };
    // A target database that no longer exists is inert: the picker falls back
    // to all refs (legacy behaviour) instead of showing "No targets".
    const knownTables = state.elements.filter((e) => e.kind === "database").map((e) => e.id);
    const targetTable = rel.target_table && knownTables.includes(rel.target_table) ? rel.target_table : null;
    const cardinality = targetTable ? rel.cardinality : "many";
    const titles = Array.isArray(val) ? val.map(String) : (val == null || val === "" ? [] : [String(val)]);
    const shown = cardinality === "one" ? titles.slice(0, 1) : titles;
    const td = cell({ class: "cell-edit cell-relation-cell" });
    const openPicker = async () => {
      const members = await liveRelationMembers(row.id, def.key);
      // Display order follows the cell's titles when they match resolved ids.
      const selected = members.map((m) => ({ id: String(m.id), title: String(m.title || m.id) }));
      openRefPicker(td, {
        tableId: targetTable,
        cardinality,
        displayProperties: rel.display_properties || [],
        filter: rel.filter || null,
        selected,
        onAdd: async (targetId) => {
          const cur = (await liveRelationMembers(row.id, def.key)).map((m) => String(m.id));
          const next = cardinality === "one" ? [targetId] : [...new Set([...cur, targetId])];
          await setRelationValue(tableId, row.id, def.key, next, cardinality);
        },
        onRemove: async (targetId) => {
          const cur = (await liveRelationMembers(row.id, def.key)).map((m) => String(m.id));
          await setRelationValue(tableId, row.id, def.key, cur.filter((id) => id !== targetId), cardinality);
        },
      });
    };
    // Removal resolves the id that actually carries this title (the display
    // list comes from the table read; ids come from the read model).
    const removeByTitle = async (title) => {
      const members = await liveRelationMembers(row.id, def.key);
      const hit = members.find((m) => String(m.title) === title) || members.find((m) => m.id === title);
      if (!hit) return;
      const ids = members.map((m) => m.id).filter((id) => id !== hit.id);
      await setRelationValue(tableId, row.id, def.key, ids, cardinality);
    };
    const openChip = async (title) => {
      const members = await liveRelationMembers(row.id, def.key);
      const hit = members.find((m) => String(m.title) === title) || members.find((m) => m.id === title);
      if (!hit) { showToast("Reference not found"); return; }
      await openRefTarget(hit.id, hit);
    };
    td.append(el("div", { class: "cell-pills cell-relation-cell" },
      ...(shown.length
        ? shown.map((t) => el("span", {
            class: `chip chip-link${/^ROW-|^DOC-/.test(t) ? " missing" : ""}`,
            title: "Open reference",
            onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); openChip(t); },
          }, t))
        : [el("span", {
            class: "prop-placeholder cell-relation-empty",
            title: "Edit references",
            onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); openPicker(); },
          }, "Empty")]),
      el("button", {
        class: "cell-relation-edit mi", type: "button", title: "Edit references", "aria-label": "Edit references",
        onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); openPicker(); },
      }, "edit")));
    return td;
  }

  if (isSet) {
    const td = cell({ class: "cell-edit" });
    const cfgOptions = def.config && Array.isArray(def.config.options) ? def.config.options : null;
    const colorMap = optionColorMap(cfgOptions || []);
    const chips = (val || []).map((x) => (ptype === "multi_select" ? propertyPill(String(x), colorMap[String(x)]) : el("span", { class: "chip" }, String(x))));
    // Multi-select: the pills (or the empty placeholder) are the popover
    // trigger — no trailing "+" button. Clicking opens the column's option
    // popover (checkboxes, search, create).
    if (ptype === "multi_select") {
      const cur = Array.isArray(val) ? val.map(String) : [];
      const openPop = (anchor) => {
        const rowVals = (currentTableData(tableId)?.rows || []).flatMap((r) => {
          const v = r[label];
          return Array.isArray(v) ? v.map(String) : (v == null || v === "" ? [] : [String(v)]);
        });
        const options = [...new Set([...(cfgOptions ? optionNames(cfgOptions) : []), ...cur, ...rowVals])];
        openCellMultiSelectPopover(anchor, cur, options, colorMap, {
          onToggle: async (next) => { closePropPopover(); commit(next.length ? next : null); },
          onCreate: async (name) => {
            closePropPopover();
            if (!options.includes(name)) {
              const add = await dbRequest("add_column_option", { columnId: def.id, name });
              if (add && def.config) def.config.options = add.options;
            }
            commit([...cur, name]);
          },
        });
      };
      const trigger = el("div", { class: "cell-pills cell-pills-btn", title: "Edit options", onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); openPop(e.currentTarget); } },
        ...(chips.length ? chips : [el("span", { class: "prop-placeholder" }, "Empty")]));
      td.append(trigger);
      return td;
    }
    // Wrap the option pills in a flex row with a gap so multiple selected
    // options are visually separated (and can wrap in "wrap" mode).
    td.append(el("div", { class: "cell-pills" }, ...chips));
    // Relation: ref picker. Other sets: inline tag input.
    if (ftype === "edge_ref") {
      const openLegacyPicker = async () => {
        const cur = (await liveSetMembers(row.id, def.key)).map(String);
        openRefPicker(td, {
          cardinality: "many",
          selected: cur.map((id) => ({ id, title: id })),
          onAdd: (targetId) => setCellMembers(tableId, row.id, def.key, targetId),
          onRemove: async (targetId) => {
            const ids = (await liveSetMembers(row.id, def.key)).map(String).filter((id) => id !== targetId);
            const res = await dbRequest("set_cell", { rowId: row.id, key: def.key, value: ids.length ? ids : null });
            if (res) await reloadTable(tableId);
          },
        });
      };
      const trigger = el("button", { class: "cell-add-btn cell-relation-open mi", title: "Edit references", onmousedown: (e) => {
        e.preventDefault(); e.stopPropagation();
        openLegacyPicker();
      } }, "link");
      td.append(trigger);
    } else {
      const input = el("input", { class: "cell-input chip-input", type: "text", placeholder: "+ tag", onkeydown: async (e) => {
        if (e.key === "Enter" && input.value.trim()) {
          await setCellMembers(tableId, row.id, def.key, input.value.trim());
        }
      } });
      td.append(input);
    }
    return td;
  }

  // Scalar text-like (text, url, email, phone, long_text): inline text input on
  // click/blur. In "wrap" mode a self-sizing textarea lets the row grow taller.
  const wrapOn = overflow === "wrap";
  const input = wrapOn
    ? el("textarea", { class: "cell-input cell-textarea", rows: "1", value: val == null ? "" : String(val) })
    : el("input", { class: "cell-input", type: "text", value: val == null ? "" : String(val) });
  if (val != null) input.value = String(val);
  const autosize = () => {
    if (!wrapOn) return;
    input.style.height = "auto";
    input.style.height = `${input.scrollHeight}px`;
  };
  if (wrapOn) {
    input.addEventListener("input", autosize);
    requestAnimationFrame(autosize);
  }
  input.addEventListener("keydown", async (e) => {
    if (e.key === "Enter" && !(wrapOn && e.shiftKey)) { e.preventDefault(); input.blur(); }
    if (e.key === "Escape") { input.value = val == null ? "" : String(val); input.blur(); }
  });
  input.addEventListener("blur", async () => {
    const text = input.value;
    if (isTitle && text.trim() === "") {
      // Row titles are required (ADR-0010): keep the previous title.
      showToast("The title cannot be empty");
      input.value = val == null ? "" : String(val);
      return;
    }
    if ((ptype === "url" || ptype === "email") && text.trim() !== "") {
      const res = parsePropertyValue(ptype, text);
      if (!res.ok) { showToast(res.error || "Invalid value"); input.value = val == null ? "" : String(val); return; }
    }
    const newVal = text === "" ? null : text;
    if ((val == null ? null : String(val)) === (newVal == null ? null : String(newVal))) return;
    const res = await dbRequest("set_cell", { rowId: row.id, key: def.key, value: newVal });
    if (res) await reloadTable(tableId);
  });
  if (isTitle) {
    // The title column shows the row page's icon (emoji/material/image, or the
    // default page glyph) next to the editable title. On row hover the icon
    // swaps to a larger drag handle (reorder; click for the row menu) and a
    // selection checkbox slides in; Ctrl/Cmd-clicking the name opens the row
    // page directly.
    input.title = row.page ? `${PRIMARY_MOD}-click to open row page` : "";
    input.addEventListener("mousedown", (e) => {
      if ((e.ctrlKey || e.metaKey) && row.page) {
        e.preventDefault(); e.stopPropagation();
        openElement("page", row.page, { newTab: true });
      }
    });
    const iconNode = renderIconEl(row.page_icon, row.page_icon_image, { className: "cell-page-icon", color: row.page_icon_color })
      || defaultTypeIcon("page", "cell-page-icon");
    return cell({ class: "cell-edit cell-title" }, el("div", { class: "cell-title-inner" },
      rowSelectCheck(row, tableId),
      el("span", { class: "cell-title-icon" },
        el("span", { class: "cell-page-glyph" }, iconNode),
        el("button", {
          class: "cell-row-handle mi",
          title: "Drag to reorder · click for row actions",
          onmousedown: (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (dbRowMenu) { closeDbRowMenu(); return; }
            startRowDrag(e, row.id, tableId, e.currentTarget);
          },
        }, "drag_indicator"),
      ),
      input,
    ));
  }
  return cell({ class: "cell-edit" }, input);
}

/** In-cell selection checkbox for a row (visible on row hover / when selected). */
function rowSelectCheck(row, tableId) {
  const on = !!(state.rowSelection[tableId] && state.rowSelection[tableId].has(row.id));
  return el("button", {
    class: `prop-check cell-row-check${on ? " checked" : ""}`,
    title: on ? "Deselect row" : "Select row",
    onmousedown: (e) => {
      e.preventDefault();
      e.stopPropagation();
      toggleRowSelection(tableId, row.id);
    },
  }, on ? "✓" : "");
}

/** Multi-select option popover for a database table cell: checkboxes over the
 *  column's stored options, search, create a new option. */
function openCellMultiSelectPopover(anchor, current, options, colorMap, handlers) {
  const list = el("div", { class: "prop-pop-list" });
  const input = el("input", { class: "prop-pop-input", type: "text", placeholder: "Search or create an option…" });
  const draw = () => {
    const q = input.value.trim().toLowerCase();
    const opts = options.filter((o) => !q || o.toLowerCase().includes(q));
    const exact = options.some((o) => o.toLowerCase() === q);
    const kids = [
      ...opts.map((o) => {
        const on = current.includes(o);
        return el("button", { class: `prop-pop-item${on ? " on" : ""}`, onmousedown: (e) => {
          e.preventDefault(); e.stopPropagation();
          handlers.onToggle(on ? current.filter((x) => x !== o) : [...current, o]);
        } }, el("span", { class: `prop-check${on ? " checked" : ""}` }, on ? "✓" : ""), propertyPill(o, colorMap[o]), el("span", { class: "prop-pop-label" }, o));
      }),
      q && !exact ? el("button", { class: "prop-pop-item prop-pop-create", onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); handlers.onCreate(input.value.trim()); } }, `＋ Create “${input.value.trim()}”`) : null,
      !opts.length && !q ? el("div", { class: "prop-pop-empty" }, "No options yet — type to create one") : null,
    ].filter((x) => x != null);
    list.replaceChildren(...kids);
  };
  input.addEventListener("input", draw);
  input.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const v = input.value.trim();
    if (v) handlers.onCreate(v);
  });
  draw();
  const pop = showPropPopover(anchor, [input, list], { cls: "prop-pop-select" });
  pop?.addEventListener("mousedown", (e) => e.stopPropagation());
  input.focus();
}

/** Small select option popover for a database table cell. */
function openCellSelectPopover(anchor, current, options, onPick, colorMap = {}) {
  const list = el("div", { class: "prop-pop-list" });
  const input = el("input", { class: "prop-pop-input", type: "text", placeholder: "Search or create an option…" });
  const draw = () => {
    const q = input.value.trim().toLowerCase();
    const opts = options.filter((o) => !q || o.toLowerCase().includes(q));
    const exact = options.some((o) => o.toLowerCase() === q);
    const kids = [
      ...opts.map((o) => el("button", { class: `prop-pop-item${current === o ? " on" : ""}`, onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); onPick(o); } }, propertyPill(o, colorMap[o]))),
      q && !exact ? el("button", { class: "prop-pop-item prop-pop-create", onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); onPick(input.value.trim()); } }, `＋ Create “${input.value.trim()}”`) : null,
      !opts.length && !q ? el("div", { class: "prop-pop-empty" }, "No options yet — type to create one") : null,
      current ? el("button", { class: "prop-pop-item prop-pop-clear", onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); onPick(""); } }, "Clear") : null,
    ].filter((x) => x != null);
    list.replaceChildren(...kids);
  };
  input.addEventListener("input", draw);
  input.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const v = input.value.trim();
    if (v) onPick(v);
  });
  draw();
  const pop = showPropPopover(anchor, [input, list], { cls: "prop-pop-select" });
  pop?.addEventListener("mousedown", (e) => e.stopPropagation());
  input.focus();
}

/**
 * Replace a set/edge_ref cell's members, keeping the existing member ids and
 * adding `change`. The table view shows resolved titles for edge_ref, so the
 * current member ids are read from the read model and only the new entry is
 * taken verbatim (an id from the ref picker, or a tag string for a set).
 */
async function setCellMembers(tableId, rowId, key, change) {
  const ids = await liveSetMembers(rowId, key);
  if (!ids.includes(change)) ids.push(change);
  const res = await dbRequest("set_cell", { rowId, key, value: ids });
  if (res) await reloadTable(tableId);
}

/** Current live member ids of a set/edge_ref cell (read model query). */
async function liveSetMembers(rowId, key) {
  const q = (v) => String(v).replaceAll("'", "''");
  const cur = await api.request("query", {
    sql: `SELECT value FROM row_field_set WHERE row_id = '${q(rowId)}' AND field_key = '${q(key)}'
          AND (tomb_hlc IS NULL OR add_hlc > tomb_hlc OR (add_hlc = tomb_hlc AND add_node > tomb_node)) ORDER BY value`,
  });
  return cur.ok ? (cur.result.rows || []).map((x) => x.value) : [];
}

/** A relation cell's live members as `{id, title}` in the same order as the
 *  resolved titles shown by `table` (value order = member id order; the
 *  title is the refs title, raw id fallback). The read-model id order is the
 *  canonical one, so removing by id is always correct. */
async function liveRelationMembers(rowId, key) {
  const q = (v) => String(v).replaceAll("'", "''");
  const cur = await api.request("query", {
    sql: `SELECT s.value AS id, COALESCE(NULLIF(r.title, ''), s.value) AS title,
                 COALESCE(r.kind, '') AS kind,
                 (SELECT json_extract(p.value_json, '$') FROM row_field_scalar p
                   WHERE p.row_id = s.value AND p.field_key = 'page' AND p.overlay = '' AND p.deleted = 0 LIMIT 1) AS page
          FROM row_field_set s LEFT JOIN refs r ON r.entity_id = s.value AND r.overlay = ''
          WHERE s.row_id = '${q(rowId)}' AND s.field_key = '${q(key)}'
            AND (s.tomb_hlc IS NULL OR s.add_hlc > s.tomb_hlc OR (s.add_hlc = s.tomb_hlc AND s.add_node > s.tomb_node))
          ORDER BY s.value`,
  });
  return cur.ok ? (cur.result.rows || []) : [];
}

/** Open the page a relation points at: a page target opens itself; a row
 *  target opens its row page (the row's `page` field). */
async function openRefTarget(entityId, known = null) {
  const id = String(entityId || "");
  if (!id) return;
  const q = (v) => String(v).replaceAll("'", "''");
  let kind = known && known.kind ? String(known.kind) : "";
  let page = known && known.page ? String(known.page) : "";
  if (!kind || (kind === "row" && !page)) {
    const r = await api.request("query", { sql: `SELECT kind FROM refs WHERE entity_id = '${q(id)}' AND overlay = '' AND active = 1 LIMIT 1` });
    if (!kind) kind = r.ok ? (r.result.rows?.[0]?.kind || "") : "";
    if (kind === "row" && !page) {
      const pg = await api.request("query", { sql: `SELECT json_extract(value_json, '$') AS page FROM row_field_scalar WHERE row_id = '${q(id)}' AND field_key = 'page' AND overlay = '' AND deleted = 0 LIMIT 1` });
      page = pg.ok ? (pg.result.rows?.[0]?.page || "") : "";
    }
  }
  if (kind === "page") { await openElement("page", id); return; }
  if (kind === "row" && page) { await openElement("page", page); return; }
  showToast("Reference not found");
}

/** Set a relation cell's member ids (one-cardinality clamps to one id). */
async function setRelationValue(tableId, rowId, key, ids, cardinality) {
  const next = relationSetValue([], ids, cardinality);
  const res = await dbRequest("set_cell", { rowId, key, value: next.length ? next : null });
  if (res) await reloadTable(tableId);
}

/**
 * Editable table for a database view: `column_defs` carries the keys/labels
 * and row ids are in `rows[i].id`. `renderTable` stays read-only for the SQL
 * console and fuzzy previews.
 */
/** Wrap a horizontally scrollable table area with subtle edge fades and
 *  arrow buttons that only appear on sides where more content is hidden. */
function dbScrollArea(scroll) {
  const holder = el("div", { class: "db-scroll-area" }, scroll);
  const step = () => Math.max(180, Math.round(scroll.clientWidth * 0.72));
  const arrow = (side) => el("button", {
    class: `db-scroll-btn ${side} mi`,
    type: "button",
    title: side === "left" ? "Scroll left" : "Scroll right",
    "aria-label": side === "left" ? "Scroll table left" : "Scroll table right",
    tabIndex: -1,
    onclick: (e) => {
      e.preventDefault();
      e.stopPropagation();
      scroll.scrollBy({ left: side === "left" ? -step() : step(), behavior: "smooth" });
    },
  }, side === "left" ? "chevron_left" : "chevron_right");
  const left = arrow("left");
  const right = arrow("right");
  holder.append(left, right);
  const update = () => {
    const state = scrollAffordanceState(scroll);
    holder.classList.toggle("can-scroll-left", state.left);
    holder.classList.toggle("can-scroll-right", state.right);
    for (const [btn, on] of [[left, state.left], [right, state.right]]) {
      btn.tabIndex = on ? 0 : -1;
      btn.setAttribute("aria-hidden", on ? "false" : "true");
    }
  };
  holder.__updateScrollAffordance = update;
  scroll.addEventListener("scroll", update, { passive: true });
  if (typeof ResizeObserver !== "undefined") {
    const ro = new ResizeObserver(update);
    ro.observe(scroll);
    if (scroll.firstElementChild) ro.observe(scroll.firstElementChild);
  }
  requestAnimationFrame(update);
  return holder;
}

function refreshDbScrollAffordances(root = document) {
  root.querySelectorAll?.(".db-scroll-area").forEach((area) => area.__updateScrollAffordance?.());
}

let boardDragAuto = null;
function stopBoardDragAutoScroll() {
  if (boardDragAuto) {
    cancelAnimationFrame(boardDragAuto.raf);
    boardDragAuto.raf = 0;
    document.removeEventListener("dragover", boardDragAuto.onDragOver, true);
    document.removeEventListener("drop", boardDragAuto.onDrop, true);
    document.removeEventListener("dragend", boardDragAuto.onDragEnd, true);
    boardDragAuto = null;
  }
  document.body.classList.remove("dragging-board-card");
}

/** While a board card is dragged, scroll the board horizontally when the
 *  pointer nears the left/right edge (over the fade or arrow). */
function startBoardDragAutoScroll(scroll) {
  if (!scroll) return;
  stopBoardDragAutoScroll();
  const state = { scroll, x: null, raf: 0 };
  state.onDragOver = (e) => { state.x = e.clientX; };
  state.onDrop = () => stopBoardDragAutoScroll();
  state.onDragEnd = () => stopBoardDragAutoScroll();
  const tick = () => {
    if (boardDragAuto !== state) return;
    state.raf = 0;
    if (state.x != null) {
      const delta = horizontalDragScrollVelocity(state.x, scroll.getBoundingClientRect());
      if (delta) {
        const max = Math.max(0, scroll.scrollWidth - scroll.clientWidth);
        const next = Math.max(0, Math.min(max, scroll.scrollLeft + delta));
        if (next !== scroll.scrollLeft) scroll.scrollLeft = next;
      }
    }
    state.raf = requestAnimationFrame(tick);
  };
  boardDragAuto = state;
  document.body.classList.add("dragging-board-card");
  document.addEventListener("dragover", state.onDragOver, true);
  document.addEventListener("drop", state.onDrop, true);
  document.addEventListener("dragend", state.onDragEnd, true);
  state.raf = requestAnimationFrame(tick);
}

function renderEditableTable(tableId, data) {
  const ro = currentReadonly();
  const defs = data.column_defs || [];
  const paged = isTablePaged(data);
  const layout = data.layout === "list" ? "list" : data.layout === "board" ? "board" : "table";
  const boardMode = layout === "board";
  const columns = displayTableColumns(tableId, data);
  const rows = displayTableRows(tableId, data);
  const sortSpec = state.tableSort[tableId] || null;
  const setSort = (next) => {
    if (next) state.tableSort[tableId] = next; else delete state.tableSort[tableId];
    rerenderMain();
  };
  const displayRows = displaySortedRows(tableId, data);
  const groupBy = effectiveGroupBy(tableId, data);
  const sorts = effectiveSorts(tableId, data);
  // Paged responses already carry the server-filtered/sorted/groups slice.
  // When grouping is set, board layout renders one board per group stacked
  // under its group headline; within each board the columns are the options
  // of the board's base select property.
  const groups = groupBy ? (paged && Array.isArray(data.groups) ? data.groups : groupRows(rows, groupBy, defs, sorts || null)) : null;
  const groupCounts = Array.isArray(data.group_counts) ? data.group_counts : null;

  // Build one editable db-grid for a set of rows (shared header builder).
  const buildGrid = (gridRows, opts = {}) => {
    const table = el("table", { class: "db-grid", "data-table-id": tableId });
    const colgroup = el("colgroup", {});
    let totalMin = 30;
    for (const c of columns) {
      const def = columnDefByLabel(defs, c);
      const w = columnWidth(def);
      const autoFit = w == null && !(def && columnOverflow(def) === "wrap");
      const colW = w != null ? w : (autoFit ? 24 : DEFAULT_COL_WIDTH);
      const col = el("col", { "data-key": c, class: autoFit ? "col-autofit" : "" });
      col.style.width = `${colW}px`;
      col.style.minWidth = `${colW}px`;
      totalMin += colW;
      colgroup.append(col);
    }
    if (!ro) colgroup.append(el("col", { class: "col-actions-col" }));
    colgroup.append(el("col", { class: "col-filler" }));
    table.append(colgroup);
    table.style.width = `${totalMin}px`;
    const headRow = el("tr", {});
    for (const c of columns) {
      const def = columnDefByLabel(defs, c);
      const hs = headerSortState(tableId, data, c);
      const sorted = hs ? hs.dir : null;
      const th = el("th", { class: `th-sortable${sorted ? " sorted" : ""}`, title: sorted ? `Sorted ${sorted === "asc" ? "ascending" : "descending"}` : "Column options", "data-col-key": c, "data-col-id": def ? def.id : "" });
      const w = columnWidth(def);
      if (w != null) th.style.width = `${w}px`;
      if (def) {
        const pt = propTypeForColumn(def);
        const tdef = PROPERTY_TYPES.find((t) => t.id === pt);
        th.append(el("span", { class: "prop-type-icon mi th-type-icon", title: tdef ? tdef.label : "" }, columnIcon(def)));
      }
      th.append(el("span", { class: "th-label" }, c));
      if (sorted) th.append(el("span", { class: `th-sort-arrow${sorted === "desc" ? " desc" : ""}`, "aria-hidden": "true" }, "↑"));
      if (def && !ro) {
        th.classList.add("th-clickable");
        th.addEventListener("mousedown", (e) => {
          if (e.button !== 0) return;
          if (e.target.closest?.(".th-resize")) return;
          startColumnDrag(e, th, def, tableId, c);
        });
        th.append(el("span", {
          class: "th-resize", title: "Drag to resize · double-click to reset",
          onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); startColumnResize(e, th, def, tableId, c); },
          ondblclick: async (e) => { e.preventDefault(); e.stopPropagation(); await resetColumnWidth(def, tableId); },
        }));
      }
      headRow.append(th);
    }
    if (!ro) {
      headRow.append(el("th", { class: "th-actions" },
        el("button", { class: "th-add-btn", title: "Add column", "aria-label": "Add column", onmousedown: (e) => {
          e.preventDefault();
          e.stopPropagation();
          openAddColumnDialog(tableId, data);
        } }, el("span", { class: "mi" }, "add")),
        el("button", { class: "th-menu-btn th-columns-btn", title: "Show / hide properties", "aria-label": "Show or hide properties", onmousedown: (e) => {
          e.preventDefault();
          e.stopPropagation();
          openColumnsVisibilityMenu(e.currentTarget, tableId, data);
        } }, el("span", { class: "mi" }, "more_horiz")),
      ));
    }
    headRow.append(el("th", { class: "th-filler" }));
    table.append(el("thead", {}, headRow));
    const tbody = el("tbody", {});
    for (const row of gridRows) {
      const tr = el("tr", { "data-row-id": row.id, class: (state.rowSelection[tableId] && state.rowSelection[tableId].has(row.id)) ? "row-selected" : "" });
      for (const c of columns) {
        const def = columnDefByLabel(defs, c);
        if (def) {
          tr.append(renderEditableCell(row, def, tableId));
        } else {
          tr.append(renderValue(row[c]));
        }
      }
      if (!ro) tr.append(el("td", { class: "cell-actions" }));
      tr.append(el("td", { class: "cell-filler" }));
      tbody.append(tr);
    }
    table.append(tbody);
    return table;
  };

  // List layout: a simple list of row titles; clicking a title navigates to
  // the row's page.
  const titleDef = defs.find((d) => d.key === "title" || d.key === "name") || defs[0] || null;
  const titleLabel = titleDef ? (titleDef.label || titleDef.key) : "title";
  // List layout display items (`list_items`: columns, spacers, flex, separators).
  const listItems = listDisplayItems(data.list_items, defs);
  const listDefByKey = (key) => defs.find((d) => d.key === key) || null;
  const listValueNode = (row, def) => {
    const label = def.label || def.key;
    const val = row[label];
    const ptype = propTypeForColumn(def);
    if (val == null || val === "" || (Array.isArray(val) && val.length === 0)) return el("span", { class: "db-list-value db-list-empty" }, "—");
    if (ptype === "checkbox") return el("span", { class: "db-list-value" }, val === true ? "✓" : "—");
    if (ptype === "select") {
      const cfgOptions = def.config && Array.isArray(def.config.options) ? def.config.options : null;
      const colorMap = optionColorMap(cfgOptions || []);
      return el("span", { class: "db-list-value" }, propertyPill(String(val), colorMap[String(val)]));
    }
    if (Array.isArray(val)) {
      const cfgOptions = def.config && Array.isArray(def.config.options) ? def.config.options : null;
      const colorMap = optionColorMap(cfgOptions || []);
      return el("span", { class: "db-list-value" },
        ...val.slice(0, 4).map((x) => (ptype === "multi_select" ? propertyPill(String(x), colorMap[String(x)]) : el("span", { class: "chip" }, String(x)))),
        val.length > 4 ? el("span", { class: "db-list-more" }, `+${val.length - 4}`) : null,
      );
    }
    if (ptype === "number") {
      return el("span", { class: "db-list-value db-list-number" }, numberDisplayNode(val, def.config && def.config.number));
    }
    if (ptype === "date" || ptype === "created_time" || ptype === "last_edited_time") {
      return el("span", { class: "db-list-value" }, formatDateRegional(val, state.meta.regional));
    }
    if (ptype === "rollup") {
      const rc = rollupConfig(def);
      return el("span", { class: "db-list-value" }, rc ? formatRollupValue(val, rc).text : String(val));
    }
    if (ptype === "formula") return el("span", { class: "db-list-value formula-text" }, formulaValueNode(val, def));
    return el("span", { class: "db-list-value" }, typeof val === "object" ? JSON.stringify(val) : String(val));
  };
  const buildList = (listRows) => {
    if (!listRows.length) return el("div", { class: "placeholder" }, "No rows.");
    return el("div", { class: "db-list", role: "list" },
      ...listRows.map((row) => {
        const iconNode = renderIconEl(row.page_icon, row.page_icon_image, { className: "db-list-icon", color: row.page_icon_color })
          || defaultTypeIcon("page", "db-list-icon");
        const title = row[titleLabel] == null ? "" : String(row[titleLabel]);
        return el("button", {
          class: "db-list-item", type: "button", role: "listitem", "data-row-id": row.id,
          title: row.page ? "Open page" : title,
          onclick: () => { if (row.page) openElement("page", row.page); },
        },
          el("span", { class: "db-list-leading" }, iconNode, el("span", { class: "db-list-title" }, title || "Untitled")),
          ...listItems.map((it) => {
            if (it.kind === "spacer") return el("span", { class: "db-list-spacer", style: `width:${it.width}px`, "aria-hidden": "true" });
            if (it.kind === "flex") return el("span", { class: "db-list-flex", "aria-hidden": "true" });
            if (it.kind === "separator") return el("span", { class: "db-list-separator", "aria-hidden": "true" });
            const def = listDefByKey(it.key);
            return def ? el("span", { class: "db-list-prop", "data-key": it.key }, listValueNode(row, def)) : null;
          }),
        );
      }),
    );
  };
  // ---- Board layout ------------------------------------------------------
  // Columns = options of the board's base single-select property (ordered by
  // the board's option order, hidden options omitted), plus a "No value"
  // column for rows without an option. Cards show the row title, its chosen
  // properties and optionally the row page's cover image. Dragging a card to
  // another column sets that row's base property.
  const boardCfg = data.board && typeof data.board === "object" ? data.board : {};
  const boardByDef = boardCfg.by ? (defs.find((d) => d.key === boardCfg.by) || null) : null;
  const boardBaseDef = boardByDef && propTypeForColumn(boardByDef) === "select" && !isTitleColumnDef(boardByDef) ? boardByDef : null;
  const boardCardSize = ["small", "medium", "large"].includes(boardCfg.card_size) ? boardCfg.card_size : "medium";
  const boardProps = (Array.isArray(boardCfg.properties) ? boardCfg.properties : [])
    .map((k) => defs.find((d) => d.key === k))
    .filter((d) => d && d.key !== boardCfg.by && !isTitleColumnDef(d));
  const boardShowCover = boardCfg.show_cover === true;
  const boardColoredCards = boardCfg.colored_cards === true;
  const boardHidden = new Set(Array.isArray(boardCfg.hidden_options) ? boardCfg.hidden_options.map(String) : []);
  const boardOrder = Array.isArray(boardCfg.order) ? boardCfg.order.map(String) : [];
  const boardOptionDefs = () => {
    const opts = boardBaseDef && boardBaseDef.config && Array.isArray(boardBaseDef.config.options) ? boardBaseDef.config.options : [];
    const names = opts.map((o) => String(o.name));
    const colorMap = optionColorMap(opts);
    return { names, colorMap };
  };
  const buildBoard = (boardRows, outerGroup = null) => {
    if (!boardBaseDef) {
      return el("div", { class: "db-board-empty placeholder" },
        el("div", {}, "Board view — choose the Select property to base the columns on."),
        ro ? null : el("button", { class: "small-btn primary-btn", onmousedown: (e) => { e.preventDefault(); openBoardSetupDialog(tableId, data, () => reloadTable(tableId)); } }, "Choose property…"));
    }
    const { names: optionNamesRaw, colorMap } = boardOptionDefs();
    const baseLabel = boardBaseDef.label || boardBaseDef.key;
    // Values used in rows that are not in the stored option list also get a column.
    const used = [];
    for (const r of boardRows) {
      const v = r[baseLabel];
      const name = v == null || v === "" ? "" : String(v);
      if (name && !optionNamesRaw.includes(name) && !used.includes(name)) used.push(name);
    }
    const allNames = [...optionNamesRaw, ...used];
    const ordered = [
      ...boardOrder.filter((n) => n === "" || allNames.includes(n)),
      ...allNames.filter((n) => !boardOrder.includes(n)),
    ];
    // "No value" column at the end (unless ordered explicitly).
    if (!ordered.includes("")) ordered.push("");
    const visibleNames = ordered.filter((n) => !boardHidden.has(n));
    let dragCard = null;
    let dropLine = null;
    let boardDrop = null; // { colName, slot, colEl }
    const ro2 = ro || !!data.locked;
    const sortedBoard = !!(effectiveSorts(tableId, data) || state.tableSort[tableId]);
    const clearBoardDrop = () => {
      boardDrop = null;
      dropLine?.remove();
      dropLine = null;
      document.querySelectorAll(".db-board-col.drop-over").forEach((n) => n.classList.remove("drop-over"));
    };
    const cardsInCol = (colEl) => [...colEl.querySelectorAll(".db-board-card")].filter((c) => c.dataset.rowId !== dragCard?.rowId);
    const boardDropSlot = (colEl, clientY) => {
      const cards = cardsInCol(colEl);
      let slot = 0;
      for (const c of cards) {
        const r = c.getBoundingClientRect();
        if (clientY >= r.top + r.height / 2) slot++;
      }
      return slot;
    };
    const showBoardDropLine = (colEl, slot) => {
      const cards = cardsInCol(colEl);
      const host = colEl.querySelector(".db-board-cards") || colEl;
      if (!dropLine) {
        dropLine = el("div", { class: "drop-indicator db-board-drop" });
        document.body.append(dropLine);
      }
      const hr = host.getBoundingClientRect();
      let y;
      if (!cards.length) y = hr.top + 4;
      else if (slot <= 0) y = cards[0].getBoundingClientRect().top - 4;
      else if (slot >= cards.length) y = cards[cards.length - 1].getBoundingClientRect().bottom + 4;
      else y = cards[slot].getBoundingClientRect().top - 4;
      dropLine.style.left = `${Math.round(hr.left + 3)}px`;
      dropLine.style.width = `${Math.round(Math.max(20, hr.width - 6))}px`;
      dropLine.style.top = `${Math.round(y)}px`;
      dropLine.style.display = "block";
    };
    const card = (row, tone = "gray") => {
      const title = row[titleLabel] == null ? "" : String(row[titleLabel]);
      const props = boardProps.map((def) => {
        const node = listValueNode(row, def);
        return el("div", { class: "db-board-card-prop", "data-key": def.key }, el("span", { class: "db-board-card-prop-label" }, def.label || def.key), node);
      });
      const cover = boardShowCover && row.page_cover ? row.page_cover : null;
      return el("div", {
        class: `db-board-card${boardColoredCards ? ` db-board-card-colored tone-${boardCardTone(tone)}` : ""}`,
        "data-row-id": row.id, draggable: ro || data.locked ? null : "true",
        ondragstart: (e) => {
          if (ro || data.locked) return;
          dragCard = { rowId: row.id, from: row[baseLabel] == null || row[baseLabel] === "" ? "" : String(row[baseLabel]) };
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", row.id);
          e.currentTarget.classList.add("dragging");
          startBoardDragAutoScroll(e.currentTarget.closest(".db-board-wrap"));
        },
        ondragend: () => {
          dragCard = null;
          clearBoardDrop();
          stopBoardDragAutoScroll();
          document.querySelectorAll(".db-board-card.dragging").forEach((n) => n.classList.remove("dragging"));
        },
        onclick: (e) => {
          if (!row.page) return;
          if (e.target.closest?.("button, a, input, select, textarea")) return;
          openBoardCard(row.page);
        },
      },
        cover ? (() => {
          const isGrad = coverKind(cover) === "gradient";
          return el("div", { class: "db-board-card-cover" }, isGrad
            ? el("div", { class: "db-board-card-cover-img view-cover-gradient", style: `background: ${coverGradient(cover)}` })
            : el("img", { class: "db-board-card-cover-img", src: attachmentUrl(cover), alt: "", draggable: "false" }));
        })() : null,
        el("div", { class: "db-board-card-body" },
          el("div", { class: "db-board-card-title" },
            renderIconEl(row.page_icon, row.page_icon_image, { className: "db-board-card-icon", color: row.page_icon_color }) || null,
            row.page
              ? el("button", { class: "db-board-card-title-btn", type: "button", title: "Open page", onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); openBoardCard(row.page); } }, title || "Untitled")
              : el("span", { class: "db-board-card-title-text" }, title || "Untitled"),
          ),
          ...props,
        ),
      );
    };
    const setCardValue = async (rowId, value) => {
      if (ro2) return;
      const res = await dbRequest("set_cell", { rowId, key: boardBaseDef.key, value: value === "" ? null : value });
      if (res) await reloadTable(tableId);
    };
    const cols = visibleNames.map((name) => {
      const rowsIn = boardRows.filter((r) => {
        const v = r[baseLabel];
        return (v == null || v === "" ? "" : String(v)) === name;
      });
      const pill = name === ""
        ? el("span", { class: "db-board-col-label" }, "No value")
        : propertyPill(name, colorMap[name]);
      const addBtn = ro2 ? null : el("button", {
        class: "db-board-col-add mi", type: "button", title: "New card", "aria-label": "New card",
        onmousedown: async (e) => {
          e.preventDefault(); e.stopPropagation();
          const fields = rowDefaultsFields(tableId, data, name === "" ? {} : { [boardBaseDef.key]: name }, outerGroup);
          const res = await dbRequest("add_row", { tableId, fields });
          if (res) await reloadTable(tableId);
        },
      }, "add");
      return el("div", {
        class: "db-board-col", "data-option": name,
        ondragover: (e) => {
          if (ro2 || !dragCard) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
          const colEl = e.currentTarget;
          const slot = boardDropSlot(colEl, e.clientY);
          colEl.classList.add("drop-over");
          boardDrop = { colName: name, slot, colEl };
          showBoardDropLine(colEl, slot);
        },
        ondragleave: (e) => {
          if (e.currentTarget.contains(e.relatedTarget)) return;
          e.currentTarget.classList.remove("drop-over");
          if (boardDrop && boardDrop.colEl === e.currentTarget) {
            boardDrop = null;
            dropLine?.remove();
            dropLine = null;
          }
        },
        ondrop: async (e) => {
          e.preventDefault();
          const colEl = e.currentTarget;
          const dragged = dragCard;
          const slot = boardDrop && boardDrop.colEl === colEl ? boardDrop.slot : boardDropSlot(colEl, e.clientY);
          clearBoardDrop();
          dragCard = null;
          if (!dragged || ro2) return;
          if (dragged.from === name) {
            if (sortedBoard) { showToast("Sorted board — clear the sort (↺ Custom order) to reorder cards"); return; }
            const orderIds = (data.rows || []).map((r) => r.id);
            const columnIds = [...colEl.querySelectorAll(".db-board-card")].map((c) => c.dataset.rowId);
            const index = boardInsertIndex(orderIds, columnIds, slot, dragged.rowId);
            if (orderIds.indexOf(dragged.rowId) === index) return;
            const res = await dbRequest("move_row", { rowId: dragged.rowId, index });
            if (res) await reloadTable(tableId);
            return;
          }
          const res = await dbRequest("set_cell", { rowId: dragged.rowId, key: boardBaseDef.key, value: name === "" ? null : name });
          if (!res) return;
          if (!sortedBoard) {
            const orderIds = (data.rows || []).map((r) => r.id);
            const columnIds = [...colEl.querySelectorAll(".db-board-card")].map((c) => c.dataset.rowId);
            const index = boardInsertIndex(orderIds, columnIds, slot, dragged.rowId);
            if (orderIds.indexOf(dragged.rowId) !== index) await dbRequest("move_row", { rowId: dragged.rowId, index });
          }
          await reloadTable(tableId);
        },
      },
        el("div", { class: "db-board-col-head" }, pill, el("span", { class: "db-board-col-count" }, String(rowsIn.length)), addBtn),
        el("div", { class: "db-board-cards" }, ...rowsIn.map((r) => card(r, colorMap[name]))),
        rowsIn.length === 0 ? el("div", { class: "db-board-col-empty" }, "No cards") : null,
      );
    });
    return el("div", { class: `db-board db-board-${boardCardSize}`, "data-board-by": boardBaseDef.key }, ...cols);
  };
  const buildView = (viewRows, group = null) => {
    if (layout === "list") return dbScrollArea(el("div", { class: "tablewrap db-list-wrap" }, buildList(viewRows)));
    if (layout === "board") return dbScrollArea(el("div", { class: "tablewrap db-board-wrap" }, buildBoard(viewRows, group)));
    return dbScrollArea(el("div", { class: "tablewrap" }, buildGrid(viewRows)));
  };

  const wraps = [];
  if (groups) {
    if (groups.length === 0 && !paged) {
      wraps.push(el("div", { class: "tablewrap" }, el("div", { class: "placeholder" }, "No rows.")));
    }
    const shown = paged ? { groups, hiddenCount: 0 } : applyGroupDisplay(groups, effectiveGroupDisplay(tableId, data));
    if (groups.length > 0 && shown.groups.length === 0) {
      wraps.push(el("div", { class: "placeholder db-groups-hidden" }, "All groups hidden — use Groups to show them."));
    }
    for (const g of shown.groups) {
      const fullCount = g.total_rows != null ? g.total_rows : g.rows.length;
      const countText = fullCount > g.rows.length ? `${g.rows.length} of ${fullCount} rows` : `${g.rows.length} row${g.rows.length === 1 ? "" : "s"}`;
      // Hide this group: add its key to the display's hidden set (saved on the
      // active view, or temporary when no view is active / locked).
      const hideBtn = el("button", {
        class: "db-group-hide mi", title: `Hide group "${g.label}"`, "aria-label": `Hide group ${g.label}`,
        onmousedown: async (e) => {
          e.preventDefault();
          e.stopPropagation();
          const cur = effectiveGroupDisplay(tableId, data);
          const next = { hidden: new Set(cur.hidden), hideUngrouped: !!cur.hideUngrouped, order: [...(cur.order || [])] };
          next.hidden.add(groupKeyString(g));
          await saveGroupDisplay(tableId, data, next);
        },
      }, "visibility_off");
      const addGroupBtn = ro || data.locked ? null : el("button", {
        class: "db-group-add mi", title: "New page in this group", "aria-label": "New page in this group",
        onmousedown: async (e) => {
          e.preventDefault();
          e.stopPropagation();
          const fields = rowDefaultsFields(tableId, data, {}, g);
          const res = await dbRequest("add_row", { tableId, fields });
          if (res) await reloadTable(tableId);
        },
      }, "add");
      const heading = el("div", { class: "db-group-head" },
        el("span", { class: "db-group-label" }, g.label),
        el("span", { class: "db-group-count" }, countText),
        el("span", { class: "db-group-actions" }, addGroupBtn, hideBtn),
      );
      wraps.push(el("section", { class: "db-group", "data-group-label": g.label, "data-group-key": groupKeyString(g) }, heading, buildView(g.rows, g)));
    }
  } else {
    wraps.push(buildView(displayRows));
  }
  const addRow = el("button", { class: "small-btn add-row-btn", onmousedown: async (e) => {
    e.preventDefault();
    const fields = rowDefaultsFields(tableId, data, {});
    const res = await dbRequest("add_row", { tableId, fields });
    if (res) await reloadTable(tableId);
  } }, "+ New page");
  const sortBar = sortSpec && !sorts
    ? el("div", { class: "db-sort-bar" },
        el("span", { class: "db-sort-info" }, "Sorted by ", el("strong", {}, sortSpec.key), sortSpec.dir === "desc" ? " ↓" : " ↑"),
        el("button", { class: "db-sort-clear", title: "Back to the custom row order (drag rows to change it)", onmousedown: (e) => { e.preventDefault(); setSort(null); } }, "↺ Custom order"),
      )
    : null;
  const viewBar = renderDbViewBar(tableId, data);
  const sel = state.rowSelection[tableId] || new Set();
  const rowIds = new Set(rows.map((r) => r.id));
  for (const id of [...sel]) if (!rowIds.has(id)) sel.delete(id);
  const selBar = !ro && layout === "table" && sel.size > 0
    ? el("div", { class: "db-sel-bar" },
        el("span", { class: "db-sel-info" }, `${sel.size} row${sel.size === 1 ? "" : "s"} selected`),
        el("button", { class: "small-btn danger-btn", onmousedown: (e) => { e.preventDefault(); deleteSelectedRows(tableId); } }, "Delete selected"),
        el("button", { class: "small-btn", onmousedown: (e) => { e.preventDefault(); state.rowSelection[tableId] = new Set(); rerenderMain(); } }, "Clear"),
      )
    : null;
  const loaded = data.loaded != null ? data.loaded : displayRows.length;
  const total = data.total != null ? data.total : loaded;
  const loadMore = paged
    ? el("div", { class: "db-load-more-row" },
        el("button", {
          class: "small-btn db-load-more",
          onmousedown: (e) => { e.preventDefault(); loadMoreRows(tableId); },
        }, `Load more (${loaded} of ${total})`),
      )
    : null;
  const editor = el("div", { class: "db-table-editor" }, viewBar, sortBar, selBar, ...wraps,
    loadMore,
    displayRows.length === 0 && !groups && !paged ? el("div", { class: "placeholder" }, "No rows.") : null,
    ro ? null : el("div", { class: "db-table-footer" }, addRow));
  requestAnimationFrame(() => { fitResizeColumns(tableId); observeDbTableResize(); });
  return editor;
}

function labelOfKey(defs, key) {
  const d = (defs || []).find((x) => x && x.key === key);
  return d ? (d.label || d.key) : key;
}

const NUMBER_COLOR_VARS = { red: "#ff7b7b", orange: "#f0a35e", yellow: "#e8c65a", green: "#5fd08a", blue: "#6f9cff", purple: "#b48cff", pink: "#e88cc0", gray: "#9aa1b4" };
function numberCssColor(name) {
  if (!name) return null;
  return /^#|^rgb|^hsl/.test(name) ? name : (NUMBER_COLOR_VARS[name] || name);
}
/** Number display node honouring the column's number format: text (with
 *  prefix/suffix/decimals/separators), percent, progress bar (value / max),
 *  donut chart, and conditional-formatting colors from matching rules. */
/** Display text for a formula result value (read-only): numbers formatted with
 *  the column's number format + regional separators, booleans ✓/—, lists
 *  comma-joined, empty → —. */
const FORMULA_STYLE_COLORS = { gray: "#b0b6c6", brown: "#c99a7a", orange: "#f0a35e", yellow: "#e8c65a", green: "#5fd08a", blue: "#6f9cff", purple: "#b48cff", pink: "#e88cc0", red: "#ff7b7b" };
/** DOM node for a formula result: styled values ({$style, text}) render as a
 *  styled span (bold/italic/underline/code/strikethrough + colours /
 *  _background), everything else as plain formatted text. */
function formulaValueNode(val, def) {
  if (val && typeof val === "object" && !Array.isArray(val) && Array.isArray(val.$style)) {
    const classes = [];
    let color = null;
    let bg = null;
    for (const st of val.$style) {
      if (st === "b") classes.push("fst-b");
      else if (st === "i") classes.push("fst-i");
      else if (st === "u") classes.push("fst-u");
      else if (st === "c") classes.push("fst-c");
      else if (st === "s") classes.push("fst-s");
      else if (typeof st === "string" && st.endsWith("_background")) bg = FORMULA_STYLE_COLORS[st.slice(0, -"_background".length)] || null;
      else if (typeof st === "string") color = FORMULA_STYLE_COLORS[st] || null;
    }
    const style = [color ? `color:${color}` : null, bg ? `background:${bg};border-radius:3px;padding:0 3px` : null].filter(Boolean).join(";");
    return el("span", { class: `formula-styled ${classes.join(" ")}`.trim(), style: style || null }, val.text == null ? "" : String(val.text));
  }
  return formatFormulaValue(val, def);
}

function formatFormulaValue(val, def) {
  if (val == null || val === "") return "—";
  if (typeof val === "boolean") return val ? "✓" : "—";
  if (typeof val === "number") return formatNumber(val, normalizeNumberFormat(def && def.config && def.config.number), state.meta.regional);
  if (Array.isArray(val)) return val.length ? val.map((x) => (x == null ? "" : String(x))).join(", ") : "—";
  if (typeof val === "object") return val.title != null ? String(val.title) : JSON.stringify(val);
  return String(val);
}

function numberDisplayNode(value, format) {
  const f = normalizeNumberFormat(format);
  const floatVal = value === null || value === undefined || value === "" ? null : Number(value);
  const parts = numberParts(value, f, state.meta.regional);
  const text = parts.text;
  const color = numberCssColor(numberRuleColor(value, f));
  const textStyle = color ? `color:${color}` : null;
  // Prefix/suffix are rendered as smaller, dimmer affixes around the number.
  const numText = () => el("span", { class: "num-text", style: textStyle },
    parts.prefix ? el("span", { class: "num-affix num-prefix" }, parts.prefix) : null,
    el("span", { class: "num-value" }, parts.value),
    parts.suffix ? el("span", { class: "num-affix num-suffix" }, parts.suffix) : null,
  );
  if (f.style === "bar") {
    const frac = numberFraction(value, f);
    return el("span", { class: "num-display num-bar-display" },
      el("span", { class: "num-bar", style: color ? `--num-color:${color}` : null },
        el("span", { class: "num-bar-fill", style: `width:${Math.round(frac * 1000) / 10}%` })),
      numText(),
    );
  }
  if (f.style === "donut") {
    const frac = numberFraction(value, f);
    const r = 6.5, c = 2 * Math.PI * r;
    const svg = el("svg", { class: "num-donut", viewBox: "0 0 18 18", "aria-hidden": "true" });
    const mk = (tag, attrs) => { const n = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };
    svg.append(
      mk("circle", { cx: 9, cy: 9, r, class: "num-donut-track" }),
      mk("circle", { cx: 9, cy: 9, r, class: "num-donut-fill", "stroke-dasharray": `${(frac * c).toFixed(2)} ${c.toFixed(2)}`, transform: "rotate(-90 9 9)", style: color ? `stroke:${color}` : null }),
    );
    return el("span", { class: "num-display num-donut-display" }, svg, numText());
  }
  if (floatVal === null && !text) return el("span", { class: "num-display num-empty" }, "");
  return el("span", { class: "num-display" }, numText());
}

/** Icon element for a saved view tab (material:name or emoji); a default
 *  table icon when the view has none. */
function viewIconEl(view) {
  const icon = view && view.icon ? String(view.icon) : "";
  if (icon.startsWith("material:")) return el("span", { class: "el-icon mi db-view-icon", "data-material-icon": icon.slice(9) }, icon.slice(9));
  if (icon) return el("span", { class: "db-view-icon db-view-icon-emoji" }, icon);
  const def = view && view.layout === "list" ? "format_list_bulleted" : view && view.layout === "board" ? "view_kanban" : "table_chart";
  return el("span", { class: "el-icon mi db-view-icon", "data-material-icon": def }, def);
}

/** Visible groups of the current table (display order) for the sidebar group
 *  index: `[{key, label, count}]`. Empty when grouping isn't active. */
function databaseGroupList(tableId, data) {
  const defs = data.column_defs || [];
  const groupBy = effectiveGroupBy(tableId, data);
  if (!groupBy) return [];
  const sorts = effectiveSorts(tableId, data);
  const counts = Array.isArray(data.group_counts) && data.group_counts.length ? data.group_counts : null;
  const full = counts
    ? counts.map((g) => ({ key: g.key, label: g.label, rows: g.total_rows ? new Array(g.total_rows).fill(null) : [], hidden: g.hidden }))
    : groupRows(data.rows || [], groupBy, defs, sorts || null);
  const shown = isTablePaged(data) && counts ? full.filter((g) => !g.hidden) : applyGroupDisplay(full, effectiveGroupDisplay(tableId, data)).groups;
  return shown.map((g) => ({ key: groupKeyString(g), label: g.label, count: g.rows.length }));
}

/** Scroll the rendered section for a group into view in the main scroller. */
function scrollToGroup(tableId, key, label) {
  const root = document.querySelector(`.db-table-editor`);
  const sections = [...document.querySelectorAll(".db-group")];
  const target = sections.find((sec) => (sec.dataset.groupKey != null && sec.dataset.groupKey === key)) || null;
  if (!target) return;
  const main = document.querySelector("main.main");
  if (main && target.scrollIntoView) target.scrollIntoView({ block: "start", behavior: "smooth" });
  else target.scrollIntoView?.({ block: "start" });
}

// Drag state for view reordering: the saved view id being dragged.
let viewTabDragId = null;

/** Drag-and-drop reorder attrs for a saved view tab (persisted via reorder_views). */
function tabDragAttrs(view, tableId, data) {
  const clearHighlights = () => document.querySelectorAll(".db-view-tab.drag-over-top, .db-view-tab.drag-over-bottom").forEach((n) => n.classList.remove("drag-over-top", "drag-over-bottom"));
  return {
      ondragstart: (e) => {
        viewTabDragId = view.id;
        e.currentTarget.classList.add("dragging");
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", view.id);
      },
      ondragend: (e) => {
        e.currentTarget.classList.remove("dragging");
        clearHighlights();
        viewTabDragId = null;
      },
      ondragover: (e) => {
        if (!viewTabDragId || viewTabDragId === view.id) return;
        e.preventDefault();
        const r = e.currentTarget.getBoundingClientRect();
        clearHighlights();
        const tabsEl = e.currentTarget.closest(".db-view-tabs");
        const horizontal = !!tabsEl && (tabsEl.classList.contains("top") || getComputedStyle(tabsEl).flexDirection === "row");
        const afterPos = horizontal ? e.clientX > r.left + r.width / 2 : e.clientY > r.top + r.height / 2;
        e.currentTarget.classList.add(afterPos ? "drag-over-bottom" : "drag-over-top");
      },
      ondragleave: (e) => { e.currentTarget.classList.remove("drag-over-top", "drag-over-bottom"); },
      ondrop: async (e) => {
        e.preventDefault();
        e.stopPropagation();
        const from = viewTabDragId || e.dataTransfer.getData("text/plain");
        clearHighlights();
        if (!from || from === view.id) return;
        const r = e.currentTarget.getBoundingClientRect();
        const tabsEl = e.currentTarget.closest(".db-view-tabs");
        const horizontal = !!tabsEl && (tabsEl.classList.contains("top") || getComputedStyle(tabsEl).flexDirection === "row");
        const after = horizontal ? e.clientX > r.left + r.width / 2 : e.clientY > r.top + r.height / 2;
        const ids = (data.views || []).map((v) => v.id).filter((id) => id !== from);
        const at = ids.indexOf(view.id);
        ids.splice(after ? at + 1 : Math.max(0, at), 0, from);
        viewTabDragId = null;
        const res = await dbRequest("reorder_views", { tableId, ids });
        if (res) await reloadTable(tableId);
      },
  };
}

/** Left-side vertical tabs listing the database's views ("All rows" + saved
 *  views). Right-click (or the ⋯ on the active tab) opens the view context
 *  menu: Rename, Change icon…, Delete view. */
function renderDbViewTabs(tableId, data) {
  const st = tableViewState(tableId);
  const views = data.views || [];
  const position = data.view_tabs_position === "top" ? "top" : "left";
  const ro = currentReadonly();
  const locked = !!data.locked || ro;
  const ro0 = currentReadonly();
  const locked0 = !!data.locked || ro0;
  const tab = (view, label, active, count = null) => {
    const showCount = data.show_view_counts !== false && count != null;
    const node = el("div", {
      class: `db-view-tab${active ? " active" : ""}${view ? " saved" : ""}`,
      title: view ? `${label}\nRight-click for rename, icon and delete · drag to reorder` : label,
      "data-view-id": view ? view.id : "",
      role: "tab",
      "aria-selected": active ? "true" : "false",
      draggable: view && !locked0 ? "true" : null,
      onclick: async () => {
        if (active) return;
        await selectTableView(tableId, view ? view.id : null);
      },
      oncontextmenu: (e) => {
        if (!view) return;
        e.preventDefault();
        e.stopPropagation();
        openViewMenu(view, e.clientX, e.clientY, tableId, data);
      },
      ...(view ? tabDragAttrs(view, tableId, data) : {}),
    },
      viewIconEl(view),
      el("span", { class: "db-view-tab-label" }, label),
      showCount ? el("span", { class: "db-view-tab-count" }, `(${count})`) : null,
      view ? el("button", {
        class: "db-view-tab-dots mi",
        title: "View options",
        onmousedown: (e) => {
          e.preventDefault();
          e.stopPropagation();
          const r = e.currentTarget.getBoundingClientRect();
          openViewMenu(view, r.left, r.bottom + 2, tableId, data);
        },
        onclick: (e) => e.stopPropagation(),
      }, "more_horiz") : null,
    );
    return node;
  };
  // "All rows" is hidden only when the database hides it AND other views exist.
  const showAllRows = !(data.hide_all_rows && views.length > 0);
  const nodes = showAllRows ? [tab(null, "All rows", !st.activeViewId, data.all_rows_count ?? null)] : [];
  for (const v of views) nodes.push(tab(v, v.name, v.id === st.activeViewId, v.count ?? null));
  // Left sidebar: a compact group index below the view tabs (grouped views
  // only). Each group shows an icon; hovering reveals its name like the
  // sidebar's hover chevron; clicking scrolls to the group section.
  let groupIndex = null;
  if (position === "left") {
    const groups = databaseGroupList(tableId, data);
    if (groups.length) {
      groupIndex = el("div", { class: "db-side-groups", role: "navigation", "aria-label": "Groups" },
        el("div", { class: "db-side-groups-title" }, "Groups"),
        ...groups.map((g) => el("button", {
          class: "db-side-group", type: "button", title: g.label,
          "data-group-key": g.key,
          onmousedown: (e) => { e.preventDefault(); scrollToGroup(tableId, g.key, g.label); },
        },
          el("span", { class: "db-side-group-icon mi", "aria-hidden": "true" }, "label"),
          el("span", { class: "db-side-group-name" }, g.label),
        )),
      );
    }
  }
  // "New view" button — in both tab directions (top: after the tabs, left:
  // at the bottom of the vertical tab list).
  nodes.push(el("button", {
    class: "db-view-add-btn mi",
    title: "New view (save the current filter, sort and grouping)",
    disabled: locked ? "disabled" : null,
    onmousedown: (e) => {
      e.preventDefault();
      if (locked) return;
      openNewViewDialog(tableId, data);
    },
  }, "add"));
  return el("div", { class: `db-view-tabs ${position}`, role: "tablist", "aria-label": "Views" }, ...nodes, groupIndex);
}

/** "New view" dialog: name, layout (Table/List/Board + board base property),
 *  grouping and filters all in the first dialog. Sort/current group display
 *  come from the current view; the new view is created and selected. */
function openNewViewDialog(tableId, data) {
  const st = tableViewState(tableId);
  const views = data.views || [];
  const defs = (data.column_defs || []).slice();
  const active = st.activeViewId ? views.find((v) => v.id === st.activeViewId) : null;
  const currentGroup = effectiveGroupBy(tableId, data);
  const currentBoard = active
    ? (active.board && typeof active.board === "object" ? active.board : null)
    : (data.board && typeof data.board === "object" ? data.board : null);
  let layoutDraft = normalizeViewLayout(data.layout);
  const boardChoices = boardBaseColumns(defs);
  let boardBy = (currentBoard && currentBoard.by) || boardChoices[0]?.key || "";
  const filterDraft = normalizeFilter(structuredClone(effectiveFilter(st, views)));
  if (filterIsEmpty(filterDraft)) filterDraft.children = [];
  let groupDraft = normalizeGroupBy(structuredClone(currentGroup));
  const sorts = effectiveSorts(tableId, data);
  const gd = effectiveGroupDisplay(tableId, data);

  const overlay = el("div", { class: "confirm-overlay" });
  const close = () => overlay.remove();
  const input = el("input", { class: "confirm-input", type: "text", placeholder: "e.g. Active" });
  const error = el("div", { class: "form-warning", role: "alert" });
  const layoutHost = el("div", { class: "new-view-section" });
  const groupHost = el("div", { class: "new-view-section" });
  const countEl = el("span", { class: "filter-pop-count" });

  const updateCount = () => {
    const rows = applyFilter(data.rows || [], filterDraft, defs);
    const loadedCount = (data.rows || []).length;
    if (isTablePaged(data)) {
      countEl.textContent = filterIsEmpty(filterDraft)
        ? `${loadedCount} of ${data.total ?? loadedCount} rows loaded`
        : `${rows.length} of ${loadedCount} loaded rows match`;
    } else {
      countEl.textContent = filterIsEmpty(filterDraft) ? `${loadedCount} rows` : `${rows.length} of ${loadedCount} rows match`;
    }
  };

  const drawLayout = () => {
    const layoutSel = el("select", { class: "form-input settings-select" },
      el("option", { value: "table" }, "Table"),
      el("option", { value: "list" }, "List"),
      el("option", { value: "board" }, "Board"),
    );
    layoutSel.value = layoutDraft;
    layoutSel.addEventListener("change", () => { layoutDraft = normalizeViewLayout(layoutSel.value); drawLayout(); });
    const fields = [
      el("label", { class: "new-view-field" },
        el("span", { class: "form-label-text" }, "View layout"),
        layoutSel,
      ),
    ];
    if (layoutDraft === "board") {
      if (!boardChoices.length) {
        fields.push(el("div", { class: "form-warning" }, "Board layout needs a Select property on this database."));
      } else {
        const boardSel = el("select", { class: "form-input settings-select" },
          ...boardChoices.map((d) => el("option", { value: d.key }, d.label || d.key)));
        if (!boardChoices.some((d) => d.key === boardBy)) boardBy = boardChoices[0].key;
        boardSel.value = boardBy;
        boardSel.addEventListener("change", () => { boardBy = boardSel.value; });
        fields.push(el("label", { class: "new-view-field" },
          el("span", { class: "form-label-text" }, "Board columns (Select property)"),
          boardSel,
        ));
      }
    }
    layoutHost.replaceChildren(el("div", { class: "new-view-section-title" }, "Layout"), el("div", { class: "new-view-fields" }, ...fields));
  };

  const drawGroup = () => {
    const fieldSel = el("select", { class: "form-input settings-select" },
      el("option", { value: "" }, "No grouping"),
      ...defs.map((d) => el("option", { value: d.key }, d.label || d.key)),
    );
    fieldSel.value = groupDraft ? groupDraft.field : "";
    const def = groupDraft ? defs.find((d) => d.key === groupDraft.field) : null;
    const pt = def ? propTypeForColumn(def) : "";
    fieldSel.addEventListener("change", () => {
      const key = fieldSel.value;
      if (!key) groupDraft = null;
      else {
        const d = defs.find((x) => x.key === key);
        const t = d ? propTypeForColumn(d) : "";
        const dateDefault = t === "date" || t === "created_time" || t === "last_edited_time" ? "day" : null;
        groupDraft = { field: key, date: dateDefault, number: t === "number" ? { mode: "distinct" } : null };
      }
      drawGroup();
    });
    const extras = [];
    if (groupDraft && pt === "number") {
      const modeSel = el("select", { class: "filter-op", title: "Number grouping" },
        el("option", { value: "distinct" }, "Each number"),
        el("option", { value: "range" }, "Range of"),
      );
      modeSel.value = groupDraft.number && groupDraft.number.mode === "range" ? "range" : "distinct";
      extras.push(el("span", { class: "filter-inline-label" }, "Numbers:"), modeSel);
      if (modeSel.value === "range") {
        const intervalInp = el("input", { class: "filter-value", type: "number", min: "1", step: "any", value: String(groupDraft.number?.interval ?? 10), title: "Range size" });
        intervalInp.addEventListener("input", () => {
          const n = Number(intervalInp.value);
          groupDraft = { field: groupDraft.field, date: null, number: { mode: "range", interval: Number.isFinite(n) && n > 0 ? n : 10 } };
        });
        extras.push(intervalInp);
      }
      modeSel.addEventListener("change", () => {
        groupDraft = modeSel.value === "range"
          ? { field: groupDraft.field, date: null, number: { mode: "range", interval: groupDraft.number?.interval || 10 } }
          : { field: groupDraft.field, date: null, number: { mode: "distinct" } };
        drawGroup();
      });
    }
    if (groupDraft && groupDraft.date) {
      const dateSel = el("select", { class: "filter-op", title: "Date bucket" },
        ...DATE_BUCKETS.map((b) => el("option", { value: b.id }, b.label)),
      );
      dateSel.value = groupDraft.date;
      dateSel.addEventListener("change", () => { groupDraft = { ...groupDraft, date: dateSel.value }; });
      extras.push(el("span", { class: "filter-inline-label" }, "By:"), dateSel);
    }
    groupHost.replaceChildren(
      el("div", { class: "new-view-section-title" }, "Grouping"),
      el("div", { class: "new-view-group-row" }, fieldSel, ...extras),
      el("div", { class: "form-hint" }, "Optional: one sub-table per distinct value."),
    );
  };

  const apply = async () => {
    const name = input.value.trim();
    if (!name) { error.textContent = "Enter a view name."; input.classList.add("invalid"); input.focus(); return; }
    if (layoutDraft === "board" && !boardChoices.length) {
      error.textContent = "Board layout needs a Select property on this database.";
      return;
    }
    error.textContent = "";
    input.classList.remove("invalid");
    const payload = {
      tableId,
      name,
      filter: cleanFilterDraft(filterDraft),
      layout: layoutDraft,
    };
    if (sorts) payload.sort = sorts;
    if (groupDraft) payload.group_by = structuredClone(groupDraft);
    if (layoutDraft === "board") payload.board = { ...(currentBoard || {}), by: boardBy };
    // Preserve current group visibility/order only when grouping is unchanged.
    if (groupDraft && currentGroup && JSON.stringify(groupDraft) === JSON.stringify(currentGroup)) {
      if (gd && gd.hidden && gd.hidden.size) payload.hidden_groups = [...gd.hidden];
      if (gd && gd.hideUngrouped) payload.hide_ungrouped = true;
      if (gd && gd.order && gd.order.length) payload.group_order = gd.order;
    }
    const res = await dbRequest("upsert_view", payload);
    if (!res) return;
    close();
    const sel = await dbRequest("set_view", { tableId, viewId: res.id });
    if (!sel) return;
    const s2 = tableViewState(tableId);
    s2.activeViewId = res.id;
    s2.tempFilter = null; s2.tempSort = null; s2.tempGroupBy = null; s2.tempGroupDisplay = null;
    await reloadTable(tableId);
  };

  const filterHost = el("div", { class: "new-view-section new-view-filter-section" },
    el("div", { class: "new-view-section-title" }, "Filters"),
    renderFilterEditor(defs, filterDraft, updateCount),
  );
  drawLayout();
  drawGroup();
  updateCount();

  overlay.append(el("div", { class: "confirm-dialog new-view-dialog" },
    el("h3", {}, "New view"),
    el("div", { class: "form-hint" }, "Choose the layout, grouping and filters now. Current sort order is kept."),
    el("label", { class: "form-label" },
      el("span", { class: "form-label-text" }, "View name"),
      input,
    ),
    layoutHost,
    groupHost,
    filterHost,
    el("div", { class: "new-view-dialog-foot" }, countEl),
    error,
    el("div", { class: "form-actions" },
      el("button", { class: "small-btn", onclick: close }, "Cancel"),
      el("button", { class: "small-btn primary-btn", onclick: apply }, "Create view"),
    ),
  ));
  input.addEventListener("input", () => { input.classList.remove("invalid"); error.textContent = ""; });
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); apply(); } if (e.key === "Escape") { e.preventDefault(); close(); } });
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(); });
  document.body.append(overlay);
  input.focus();
}

/** Move an entry across a visible/hidden divider in an ordered drag list.
 *  Entries above visibleCount are visible; locked entries cannot cross below. */
function moveAcrossDivider(order, from, target, visibleCount, lockedAt = () => false) {
  const n = order.length;
  let t = Math.max(0, Math.min(n - 1, target));
  let vc = Math.max(0, Math.min(n, visibleCount));
  if (from < 0 || from >= n) return { order: order.slice(), visibleCount: vc };
  if (lockedAt(from)) t = Math.min(t, Math.max(0, vc - 1));
  else if (from < vc) { if (t >= vc) vc = Math.max(0, vc - 1); }
  else if (t < vc) vc = Math.min(n, vc + 1);
  const next = order.slice();
  const [moved] = next.splice(from, 1);
  next.splice(t, 0, moved);
  return { order: next, visibleCount: vc };
}

function dividerRowEl(visibleCount, total, extraClass, locked, onStart, onDrop, onEnd) {
  return el("div", {
    class: `columns-divider ${extraClass}`,
    draggable: locked ? null : "true",
    title: "Drag the line to show / hide items",
    ondragstart: (e) => { if (locked) return; onStart(e); },
    ondragend: onEnd,
    ondragover: (e) => { if (locked) return; e.preventDefault(); e.currentTarget.classList.add("divider-drag-over"); },
    ondragleave: (e) => e.currentTarget.classList.remove("divider-drag-over"),
    ondrop: (e) => { e.preventDefault(); e.currentTarget.classList.remove("divider-drag-over"); onDrop(e); },
  },
    el("span", { class: "columns-divider-line" }),
    el("span", { class: "columns-divider-label" }, visibleCount > 0 ? `${visibleCount} visible · ${total - visibleCount} hidden` : "all hidden"),
    el("span", { class: "columns-divider-line" }),
  );
}

/** List layout editor (per view, or the database for "All rows"): which
 *  columns are shown in a list row and in what order, plus spacers (fixed px),
 *  flexible spacers (fill remaining space) and vertical separators. Items
 *  above the divider are visible; below are hidden. */
function openListLayoutPopover(anchor, tableId, data) {
  document.querySelectorAll(".list-layout-popover").forEach((n) => n.remove());
  const ro = currentReadonly();
  const locked = !!data.locked || ro;
  const defs = data.column_defs || [];
  const st = tableViewState(tableId);
  const activeView = st.activeViewId ? (data.views || []).find((v) => v.id === st.activeViewId) : null;
  const pop = el("div", { class: "prop-popover list-layout-popover" });
  const tk = titleKeyOf(defs);
  let items = editorListItems(data.list_items, defs);
  items = [...items.filter((x) => !x.hidden), ...items.filter((x) => x.hidden)];
  let visibleCount = items.filter((x) => !x.hidden).length;
  const titleLabel = (key) => {
    const d = defs.find((x) => x.key === key);
    return d ? (d.label || d.key) : key;
  };
  const defFor = (key) => defs.find((x) => x.key === key) || null;
  const close = () => { pop.remove(); document.removeEventListener("mousedown", onDoc, true); document.removeEventListener("keydown", onKey, true); };
  const onDoc = (e) => { if (!pop.isConnected) { close(); return; } if (e.target.closest?.(".list-layout-popover, .views-list-settings-btn, .db-views-btn")) return; close(); };
  const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); close(); } };
  const withHidden = (order, vc) => order.map((it, i) => ({ ...it, hidden: i >= vc && !(it.kind === "column" && it.key === tk) }));
  const save = async (next) => {
    if (locked) return;
    items = next;
    if (activeView) {
      const res = await dbRequest("upsert_view", { id: activeView.id, name: activeView.name, list_items: next });
      if (!res) { redraw(); return; }
    } else {
      const r = await setTableViewOptions("database", tableId, { list_items: next });
      if (!r.ok) { showToast(`List layout failed: ${r.error}`); redraw(); return; }
    }
    await loadTable(tableId);
    rerenderMain();
    redraw();
  };
  const commitOrder = (order, vc) => {
    visibleCount = Math.max(0, Math.min(order.length, vc));
    save(withHidden(order, visibleCount));
  };
  let dragFrom = -1;
  let dragKind = null; // "item" | "divider"
  const clearDrop = () => pop.querySelectorAll(".drag-over-top, .drag-over-bottom, .divider-drag-over").forEach((n) => n.classList.remove("drag-over-top", "drag-over-bottom", "divider-drag-over"));
  const dropOnRow = (e, idx) => {
    e.preventDefault();
    clearDrop();
    if (locked || dragKind !== "item") return;
    const from = dragFrom;
    dragKind = null;
    dragFrom = -1;
    if (from < 0 || from === idx) return;
    const r = e.currentTarget.getBoundingClientRect();
    const after = e.clientY > r.top + r.height / 2;
    const target = idx - (from < idx ? 1 : 0) + (after ? 1 : 0);
    const moved = moveAcrossDivider(items, from, target, visibleCount, (i) => items[i]?.kind === "column" && items[i]?.key === tk);
    commitOrder(moved.order, moved.visibleCount);
  };
  const dropOnDivider = (e) => {
    e.preventDefault();
    clearDrop();
    if (locked) return;
    if (dragKind === "divider") {
      const r = e.currentTarget.getBoundingClientRect();
      const after = e.clientY > r.top + r.height / 2;
      dragKind = null;
      commitOrder(items, visibleCount + (after ? 1 : -1));
      return;
    }
    if (dragKind !== "item" || dragFrom < 0) return;
    const from = dragFrom;
    dragKind = null;
    dragFrom = -1;
    const wasVisible = from < visibleCount;
    const order = items.slice();
    const [it] = order.splice(from, 1);
    if (wasVisible) { visibleCount = Math.max(0, visibleCount - 1); order.splice(visibleCount, 0, it); }
    else { order.splice(visibleCount, 0, it); visibleCount = Math.min(order.length, visibleCount + 1); }
    commitOrder(order, visibleCount);
  };
  const rowEl = (it, idx) => {
    let labelHtml;
    if (it.kind === "column") {
      const d = defFor(it.key);
      labelHtml = el("span", { class: `list-layout-label${it.hidden ? " off" : ""}` },
        el("span", { class: "prop-type-icon mi list-layout-type-icon" }, d ? columnIcon(d) : "view_column"),
        it.key === tk ? el("span", { class: "list-layout-title-mark" }, titleLabel(it.key)) : titleLabel(it.key),
      );
    } else if (it.kind === "spacer") {
      labelHtml = el("span", { class: "list-layout-label" },
        el("span", { class: "prop-type-icon mi list-layout-type-icon" }, "horizontal_rule"),
        el("span", {}, "Spacer"),
        (() => {
          const w = el("input", { class: "list-layout-width", type: "number", min: "1", step: "1", value: String(it.width), title: "Spacer width (px)", disabled: locked ? "disabled" : null });
          w.addEventListener("change", () => {
            const n = Number(w.value);
            if (!(Number.isFinite(n) && n > 0)) { w.value = String(it.width); return; }
            const next = items.map((x, i) => (i === idx ? { ...x, width: n } : x));
            save(next);
          });
          return w;
        })(),
        el("span", { class: "list-layout-unit" }, "px"),
      );
    } else if (it.kind === "flex") {
      labelHtml = el("span", { class: "list-layout-label" },
        el("span", { class: "prop-type-icon mi list-layout-type-icon" }, "open_in_full"),
        el("span", {}, "Flexible spacer"),
      );
    } else {
      labelHtml = el("span", { class: "list-layout-label" },
        el("span", { class: "prop-type-icon mi list-layout-type-icon" }, "vertical_split"),
        el("span", {}, "Separator"),
      );
    }
    const remove = it.kind !== "column" ? el("button", {
      class: "list-layout-remove mi", type: "button", disabled: locked ? "disabled" : null,
      title: "Remove", onmousedown: (e) => { e.preventDefault(); if (locked) return; const from = items.indexOf(it); const wasVisible = from >= 0 && from < visibleCount; const next = items.filter((x) => x !== it); if (wasVisible) visibleCount = Math.max(0, visibleCount - 1); save(withHidden(next, visibleCount)); },
    }, "close") : null;
    const row = el("div", {
      class: `list-layout-row ${idx < visibleCount ? "visible" : "hidden"}${it.hidden ? " off" : ""}`, draggable: locked ? null : "true", "data-idx": String(idx),
      ondragstart: (e) => { if (locked) return; dragFrom = idx; dragKind = "item"; row.classList.add("dragging"); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(idx)); },
      ondragend: () => { row.classList.remove("dragging"); dragFrom = -1; dragKind = null; clearDrop(); },
      ondragover: (e) => {
        if (locked || dragKind !== "item" || dragFrom < 0 || dragFrom === idx) return;
        e.preventDefault();
        clearDrop();
        const r = row.getBoundingClientRect();
        row.classList.add(e.clientY > r.top + r.height / 2 ? "drag-over-bottom" : "drag-over-top");
      },
      ondragleave: () => row.classList.remove("drag-over-top", "drag-over-bottom"),
      ondrop: (e) => dropOnRow(e, idx),
    },
      el("span", { class: "list-layout-handle mi", title: "Drag to reorder / show / hide" }, "drag_indicator"),
      labelHtml,
      remove,
    );
    return row;
  };
  const body = el("div", { class: "list-layout-body" });
  const redraw = () => {
    const rows = [];
    items.forEach((it, i) => {
      if (i === visibleCount) rows.push(dividerRowEl(visibleCount, items.length, "list-layout-divider", locked,
        (e) => { dragKind = "divider"; dragFrom = -1; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", "divider"); },
        dropOnDivider,
        () => { dragKind = null; clearDrop(); }));
      rows.push(rowEl(it, i));
    });
    if (visibleCount >= items.length) rows.push(dividerRowEl(visibleCount, items.length, "list-layout-divider", locked,
      (e) => { dragKind = "divider"; dragFrom = -1; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", "divider"); },
      dropOnDivider,
      () => { dragKind = null; clearDrop(); }));
    body.replaceChildren(
      ...rows,
      el("div", { class: "list-layout-add-row" },
        el("button", { class: "small-btn", type: "button", disabled: locked ? "disabled" : null, title: "Add a fixed-width spacer", onmousedown: (e) => { e.preventDefault(); if (!locked) save(withHidden([...items, { kind: "spacer", width: 16 }], visibleCount + 1)); } }, "+ Spacer"),
        el("button", { class: "small-btn", type: "button", disabled: locked ? "disabled" : null, title: "Add a flexible spacer (fills remaining space)", onmousedown: (e) => { e.preventDefault(); if (!locked) save(withHidden([...items, { kind: "flex" }], visibleCount + 1)); } }, "+ Flexible spacer"),
        el("button", { class: "small-btn", type: "button", disabled: locked ? "disabled" : null, title: "Add a divider between properties", onmousedown: (e) => { e.preventDefault(); if (!locked) save(withHidden([...items, { kind: "separator" }], visibleCount + 1)); } }, "+ Separator"),
      ),
      el("div", { class: "filter-name-hint" }, locked ? "Locked — list layout is read-only" : (activeView ? "Saved on this view" : "Saved on the database (All rows)")),
    );
  };
  pop.append(
    el("div", { class: "list-layout-head" },
      el("span", { class: "filter-pop-title" }, "List layout"),
      el("span", { class: "filter-name-hint" }, "Above the line: visible · below: hidden"),
    ),
    body,
  );
  redraw();
  document.body.append(pop);
  const r = anchor.getBoundingClientRect();
  pop.style.left = `${Math.round(r.left - 300)}px`;
  pop.style.top = `${Math.round(r.bottom + 4)}px`;
  requestAnimationFrame(() => {
    const pr = pop.getBoundingClientRect();
    if (pr.left < 8) pop.style.left = "8px";
    if (pr.right > window.innerWidth - 8) pop.style.left = `${Math.max(8, window.innerWidth - pr.width - 8)}px`;
    if (pr.bottom > window.innerHeight - 8) pop.style.top = `${Math.max(8, window.innerHeight - pr.height - 8)}px`;
  });
  setTimeout(() => {
    document.addEventListener("mousedown", onDoc, true);
    document.addEventListener("keydown", onKey, true);
  }, 0);
  pop.addEventListener("mousedown", (e) => e.stopPropagation());
  return pop;
}

/** Save a board config on the active view (upsert_view) or on the database
 *  ("All rows", set_view_options). Optionally also sets the layout. */
async function saveBoardConfig(tableId, data, board, layout = null) {
  const st = tableViewState(tableId);
  const active = st.activeViewId ? (data.views || []).find((v) => v.id === st.activeViewId) : null;
  if (active) {
    const payload = { id: active.id, name: active.name, board };
    if (layout) payload.layout = layout;
    const res = await dbRequest("upsert_view", payload);
    if (!res) return false;
    await reloadTable(tableId);
    return true;
  }
  const r = await setTableViewOptions("database", tableId, { ...(layout ? { layout } : {}), board });
  if (!r.ok) { showToast(`Board setting failed: ${r.error}`); return false; }
  await reloadTable(tableId);
  return true;
}

/** Single-select columns usable as a board's base property (excludes title
 *  and multi-select). */
function boardBaseColumns(defs) {
  return (defs || []).filter((d) => !isTitleColumnDef(d) && propTypeForColumn(d) === "select");
}

/** Board setup dialog: asks which single-select property the board columns
 *  are based on. Optionally switches the layout to "board". */
function openBoardSetupDialog(tableId, data, opts = {}) {
  const { onDone = null, layout = true } = opts;
  const overlay = el("div", { class: "confirm-overlay" });
  const close = () => overlay.remove();
  const defs = data.column_defs || [];
  const st0 = tableViewState(tableId);
  const activeV = st0.activeViewId ? (data.views || []).find((v) => v.id === st0.activeViewId) : null;
  const curBoard = activeV
    ? (activeV.board && typeof activeV.board === "object" ? activeV.board : {})
    : (data.board && typeof data.board === "object" ? data.board : {});
  const choices = boardBaseColumns(defs);
  const sel = el("select", { class: "form-input" },
    ...choices.map((d) => el("option", { value: d.key, selected: curBoard.by === d.key }, d.label || d.key)));
  if (curBoard.by && !choices.some((d) => d.key === curBoard.by)) {
    sel.append(el("option", { value: "" }, "Choose a Select property…"));
    sel.value = "";
  } else if (!curBoard.by) {
    sel.value = choices[0]?.key || "";
  }
  const errorEl = el("div", { class: "form-warning", role: "alert" });
  const submit = async () => {
    errorEl.textContent = "";
    const by = sel.value;
    if (!by) { errorEl.textContent = choices.length ? "Pick a Select property." : "Add a Select property to the database first — a board is based on a single-select property."; return; }
    const board = { ...curBoard, by };
    close();
    const ok = await saveBoardConfig(tableId, data, board, layout ? "board" : null);
    if (ok && onDone) await onDone();
  };
  overlay.append(el("div", { class: "confirm-dialog board-setup-dialog" },
    el("h3", {}, "Board view"),
    el("div", { class: "form-hint" }, "Which property should the boards be based on? Each option of this single-select property becomes a column."),
    choices.length
      ? el("label", { class: "form-label" }, "Base on", sel)
      : el("div", { class: "form-hint" }, "This database has no Select property yet. Add one (e.g. Stage or Status) and choose its options first."),
    errorEl,
    el("div", { class: "form-actions" },
      el("button", { class: "small-btn", onclick: close }, "Cancel"),
      choices.length ? el("button", { class: "small-btn primary", onclick: submit }, "Save") : null,
    ),
  ));
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(); });
  overlay.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); close(); } });
  document.body.append(overlay);
  sel.focus();
}

/** Board options dialog: card size, properties shown on cards, cover image on
 *  top, hidden columns and column order. Items above each divider are shown;
 *  items below are hidden. Ordering uses drag handles only. */
function openBoardOptionsDialog(tableId, data, onDone = null) {
  const overlay = el("div", { class: "confirm-overlay" });
  const close = () => overlay.remove();
  const defs = data.column_defs || [];
  const st0 = tableViewState(tableId);
  const activeV = st0.activeViewId ? (data.views || []).find((v) => v.id === st0.activeViewId) : null;
  const cur = activeV
    ? (activeV.board && typeof activeV.board === "object" ? activeV.board : {})
    : (data.board && typeof data.board === "object" ? data.board : {});
  const baseDef = cur.by ? defs.find((d) => d.key === cur.by && propTypeForColumn(d) === "select" && !isTitleColumnDef(d)) : null;
  const sizeSel = el("select", { class: "form-input" },
    ...[["small", "Small"], ["medium", "Medium (default)"], ["large", "Large"]].map(([v, l]) => el("option", { value: v, selected: (cur.card_size || "medium") === v }, l)));
  const propChoices = defs.filter((d) => d && d.key !== cur.by && !isTitleColumnDef(d));
  let propKeys = boardPropertyOrder(cur.properties, propChoices);
  const selectedProps = (Array.isArray(cur.properties) ? cur.properties : []).filter((k) => propChoices.some((d) => d.key === k));
  let propVisibleCount = Math.min(propKeys.length, new Set(selectedProps).size);
  const coverBox = el("input", { type: "checkbox", checked: cur.show_cover === true });
  const coloredBox = el("input", { type: "checkbox", checked: cur.colored_cards === true });
  const optionList = (() => {
    const opts = baseDef && baseDef.config && Array.isArray(baseDef.config.options) ? baseDef.config.options : [];
    const used = [];
    for (const r of (currentTableData(tableId)?.rows || [])) {
      const v = baseDef ? r[baseDef.label || baseDef.key] : null;
      const n = v == null || v === "" ? "" : String(v);
      if (n && !opts.some((o) => String(o.name) === n) && !used.includes(n)) used.push(n);
    }
    const names = [...opts.map((o) => String(o.name)), ...used];
    names.push("");
    const order = Array.isArray(cur.order) ? cur.order.map(String) : [];
    const ordered = [...order.filter((n) => names.includes(n)), ...names.filter((n) => !order.includes(n))];
    return ordered.filter((n, i) => ordered.indexOf(n) === i);
  })();
  const hiddenSet = new Set(Array.isArray(cur.hidden_options) ? cur.hidden_options.map(String) : []);
  let colOrder = [...optionList.filter((n) => !hiddenSet.has(n)), ...optionList.filter((n) => hiddenSet.has(n))];
  let colVisibleCount = optionList.length - hiddenSet.size;

  const makeDragRow = ({ label, idx, total, visibleCount, isVisible, dragKey, group, onStart, onEnd, onOver, onLeave, onDrop, handleTitle, extra }) => el("div", {
    class: `columns-menu-item menu-row board-options-row ${isVisible ? "visible" : "hidden"}${group === "props" ? " board-options-prop-row" : " board-options-col-row"}`,
    draggable: "true",
    ondragstart: (e) => onStart(e),
    ondragend: onEnd,
    ondragover: onOver,
    ondragleave: onLeave,
    ondrop: onDrop,
  },
    el("span", { class: "columns-menu-handle mi", title: handleTitle }, "drag_indicator"),
    extra || null,
    el("span", { class: "prop-menu-label" }, label),
  );

  let dragProps = null; // { kind:"item", from } | { kind:"divider", index }
  let dragCols = null;
  const clearPropsDrop = () => propsHost.querySelectorAll(".drag-over-top, .drag-over-bottom, .divider-drag-over").forEach((n) => n.classList.remove("drag-over-top", "drag-over-bottom", "divider-drag-over"));
  const clearColsDrop = () => colsHost.querySelectorAll(".drag-over-top, .drag-over-bottom, .divider-drag-over").forEach((n) => n.classList.remove("drag-over-top", "drag-over-bottom", "divider-drag-over"));
  const dropPropsRow = (e, idx) => {
    e.preventDefault(); clearPropsDrop();
    if (!dragProps || dragProps.kind !== "item") return;
    const from = dragProps.from; dragProps = null;
    if (from === idx) return;
    const r = e.currentTarget.getBoundingClientRect();
    const after = e.clientY > r.top + r.height / 2;
    const target = idx - (from < idx ? 1 : 0) + (after ? 1 : 0);
    const moved = moveAcrossDivider(propKeys, from, target, propVisibleCount);
    propKeys = moved.order; propVisibleCount = moved.visibleCount;
    drawProps();
  };
  const dropColsRow = (e, idx) => {
    e.preventDefault(); clearColsDrop();
    if (!dragCols || dragCols.kind !== "item") return;
    const from = dragCols.from; dragCols = null;
    if (from === idx) return;
    const r = e.currentTarget.getBoundingClientRect();
    const after = e.clientY > r.top + r.height / 2;
    const target = idx - (from < idx ? 1 : 0) + (after ? 1 : 0);
    const moved = moveAcrossDivider(colOrder, from, target, colVisibleCount);
    colOrder = moved.order; colVisibleCount = moved.visibleCount;
    drawCols();
  };
  const dropOnDivider = (e, group) => {
    e.preventDefault();
    if (group === "props") clearPropsDrop(); else clearColsDrop();
    const drag = group === "props" ? dragProps : dragCols;
    if (!drag) return;
    if (drag.kind === "divider") {
      const r = e.currentTarget.getBoundingClientRect();
      const after = e.clientY > r.top + r.height / 2;
      if (group === "props") { dragProps = null; propVisibleCount = Math.max(0, Math.min(propKeys.length, propVisibleCount + (after ? 1 : -1))); drawProps(); }
      else { dragCols = null; colVisibleCount = Math.max(0, Math.min(colOrder.length, colVisibleCount + (after ? 1 : -1))); drawCols(); }
      return;
    }
    const order = group === "props" ? propKeys.slice() : colOrder.slice();
    const vc = group === "props" ? propVisibleCount : colVisibleCount;
    const from = drag.from;
    if (group === "props") dragProps = null; else dragCols = null;
    const wasVisible = from < vc;
    const [moved] = order.splice(from, 1);
    let nextVc = vc;
    if (wasVisible) { nextVc = Math.max(0, vc - 1); order.splice(nextVc, 0, moved); }
    else { order.splice(vc, 0, moved); nextVc = Math.min(order.length, vc + 1); }
    if (group === "props") { propKeys = order; propVisibleCount = nextVc; drawProps(); }
    else { colOrder = order; colVisibleCount = nextVc; drawCols(); }
  };
  const divider = (group, visibleCount, total) => dividerRowEl(visibleCount, total, `board-options-divider ${group}-divider`, false,
    (e) => {
      if (group === "props") { dragProps = { kind: "divider" }; } else { dragCols = { kind: "divider" }; }
      e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", "divider");
    },
    (e) => dropOnDivider(e, group),
    () => { if (group === "props") { dragProps = null; clearPropsDrop(); } else { dragCols = null; clearColsDrop(); } });

  const colsHost = el("div", { class: "board-options-cols columns-menu-list" });
  const drawCols = () => {
    const rows = [];
    colOrder.forEach((name, idx) => {
      if (idx === colVisibleCount) rows.push(divider("cols", colVisibleCount, colOrder.length));
      const label = name === "" ? "No value" : name;
      rows.push(makeDragRow({
        label, idx, total: colOrder.length, visibleCount: colVisibleCount, isVisible: idx < colVisibleCount, group: "cols",
        handleTitle: "Drag to reorder / show / hide",
        onStart: (e) => { dragCols = { kind: "item", from: idx }; e.currentTarget.classList.add("dragging"); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", name); },
        onEnd: (e) => { e.currentTarget.classList.remove("dragging"); dragCols = null; clearColsDrop(); },
        onOver: (e) => { if (!dragCols || dragCols.kind !== "item" || dragCols.from === idx) return; e.preventDefault(); clearColsDrop(); const r = e.currentTarget.getBoundingClientRect(); e.currentTarget.classList.add(e.clientY > r.top + r.height / 2 ? "drag-over-bottom" : "drag-over-top"); },
        onLeave: (e) => e.currentTarget.classList.remove("drag-over-top", "drag-over-bottom"),
        onDrop: (e) => dropColsRow(e, idx),
      }));
    });
    if (colVisibleCount >= colOrder.length) rows.push(divider("cols", colVisibleCount, colOrder.length));
    if (!colOrder.length) rows.push(el("div", { class: "filter-empty-hint" }, "No columns"));
    colsHost.replaceChildren(...rows);
  };

  const propsHost = el("div", { class: "board-options-props columns-menu-list" });
  const drawProps = () => {
    const rows = [];
    propKeys.forEach((key, idx) => {
      if (idx === propVisibleCount) rows.push(divider("props", propVisibleCount, propKeys.length));
      const d = propChoices.find((x) => x.key === key);
      if (!d) return;
      rows.push(makeDragRow({
        label: d.label || d.key, idx, total: propKeys.length, visibleCount: propVisibleCount, isVisible: idx < propVisibleCount, group: "props",
        handleTitle: "Drag to reorder / show / hide",
        extra: el("span", { class: "prop-menu-icon mi" }, columnIcon(d)),
        onStart: (e) => { dragProps = { kind: "item", from: idx }; e.currentTarget.classList.add("dragging"); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", key); },
        onEnd: (e) => { e.currentTarget.classList.remove("dragging"); dragProps = null; clearPropsDrop(); },
        onOver: (e) => { if (!dragProps || dragProps.kind !== "item" || dragProps.from === idx) return; e.preventDefault(); clearPropsDrop(); const r = e.currentTarget.getBoundingClientRect(); e.currentTarget.classList.add(e.clientY > r.top + r.height / 2 ? "drag-over-bottom" : "drag-over-top"); },
        onLeave: (e) => e.currentTarget.classList.remove("drag-over-top", "drag-over-bottom"),
        onDrop: (e) => dropPropsRow(e, idx),
      }));
    });
    if (propVisibleCount >= propKeys.length) rows.push(divider("props", propVisibleCount, propKeys.length));
    if (!propKeys.length) rows.push(el("div", { class: "filter-empty-hint" }, "No properties to show"));
    propsHost.replaceChildren(...rows);
  };
  drawCols();
  drawProps();
  const save = async () => {
    const board = {
      ...cur,
      card_size: sizeSel.value,
      properties: propKeys.slice(0, propVisibleCount),
      show_cover: coverBox.checked,
      colored_cards: coloredBox.checked,
      hidden_options: colOrder.slice(colVisibleCount),
      order: colOrder,
    };
    close();
    const ok = await saveBoardConfig(tableId, data, board, null);
    if (ok && onDone) await onDone();
  };
  overlay.append(el("div", { class: "confirm-dialog board-options-dialog" },
    el("h3", {}, `Board options${baseDef ? ` — ${baseDef.label || baseDef.key}` : ""}`),
    baseDef ? null : el("div", { class: "form-hint" }, "Choose the base property first (Board property…)."),
    el("label", { class: "form-label" }, "Card size", sizeSel),
    el("label", { class: "form-check-row" }, coverBox, el("span", {}, "Show the page cover image on top of cards")),
    el("label", { class: "form-check-row" }, coloredBox, el("span", {}, "Use colored cards (tint each card by its Select option color)")),
    el("div", { class: "form-label" }, "Properties on cards (above the line: shown · below: hidden)"),
    propsHost,
    el("div", { class: "form-label" }, "Columns (above the line: visible · below: hidden)"),
    colsHost,
    el("div", { class: "form-actions" },
      el("button", { class: "small-btn", onclick: close }, "Cancel"),
      el("button", { class: "small-btn primary", onclick: save }, "Save"),
    ),
  ));
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(); });
  overlay.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); close(); } });
  document.body.append(overlay);
}

/** Views popover: per-database layout of the view list (left tabs / top tabs)
 *  and whether the "All rows" tab is shown. */
function openViewsSettingsPopover(anchor, tableId, data) {
  document.querySelectorAll(".views-settings-popover").forEach((n) => n.remove());
  const ro = currentReadonly();
  const locked = !!data.locked || ro;
  const position = data.view_tabs_position === "top" ? "top" : "left";
  const pop = el("div", { class: "prop-popover views-settings-popover" });
  anchor.classList.add("open");
  const close = () => { pop.remove(); anchor.classList.remove("open"); document.removeEventListener("mousedown", onDoc, true); document.removeEventListener("keydown", onKey, true); };
  const onDoc = (e) => { if (!pop.isConnected) { close(); return; } if (e.target.closest?.(".views-settings-popover, .db-views-btn")) return; close(); };
  const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); close(); } };
  const set = async (patch) => {
    if (locked) return;
    const r = await setTableViewOptions("database", tableId, patch);
    if (!r.ok) { showToast(`View list setting failed: ${r.error}`); return; }
    const targetData = currentTableData(tableId);
    if (targetData) {
      targetData.view = r.result;
      if (r.result.view_tabs_position !== undefined) targetData.view_tabs_position = r.result.view_tabs_position;
      if (r.result.view_tabs_visibility !== undefined) targetData.view_tabs_visibility = r.result.view_tabs_visibility;
      if (r.result.hide_all_rows !== undefined) targetData.hide_all_rows = r.result.hide_all_rows;
      if (r.result.show_view_counts !== undefined) targetData.show_view_counts = r.result.show_view_counts;
    }
    close();
    await reloadTable(tableId);
  };
  const optBtn = (label, active, fn) => el("button", {
    class: `views-settings-opt${active ? " on" : ""}`, type: "button", disabled: locked ? "disabled" : null,
    onmousedown: (e) => { e.preventDefault(); fn(); },
  }, label);
  // Layout is part of the view: a saved view's layout is saved on the view
  // (upsert_view); the "All rows" tab's layout lives on the database.
  const st = tableViewState(tableId);
  const activeView = st.activeViewId ? (data.views || []).find((v) => v.id === st.activeViewId) : null;
  const layoutNow = data.layout === "list" ? "list" : data.layout === "board" ? "board" : "table";
  const setLayout = async (layout) => {
    if (locked || layout === layoutNow) return;
    if (activeView) {
      const res = await dbRequest("upsert_view", { id: activeView.id, name: activeView.name, layout });
      if (!res) return;
      close();
      await reloadTable(tableId);
      return;
    }
    await set({ layout });
  };
  const setBoardLayout = () => {
    if (locked) return;
    // An active saved view may have its own board config; the database's
    // (All rows) board config doesn't count for a different view.
    const ownBoard = activeView ? (activeView.board && typeof activeView.board === "object" ? activeView.board : null) : (data.board && typeof data.board === "object" ? data.board : null);
    const hasBase = !!(ownBoard && ownBoard.by);
    close();
    if (!hasBase) openBoardSetupDialog(tableId, data, { layout: true });
    else setLayout("board");
  };
  const listSettingsBtn = layoutNow === "list"
    ? el("button", {
        class: "views-settings-opt views-list-settings-btn", type: "button", disabled: locked ? "disabled" : null,
        onmousedown: (e) => {
          e.preventDefault();
          if (locked) return;
          close();
          const a = document.querySelector(".db-views-btn");
          openListLayoutPopover(a || anchor, tableId, data);
        },
      }, "List layout… (visible properties, spacers, separators)")
    : null;
  const boardSettingsBtns = layoutNow === "board"
    ? [el("button", { class: "views-settings-opt views-board-settings-btn", type: "button", disabled: locked ? "disabled" : null, onmousedown: (e) => { e.preventDefault(); close(); openBoardSetupDialog(tableId, data, { layout: false }); } }, "Board property…"),
       el("button", { class: "views-settings-opt views-board-options-btn", type: "button", disabled: locked ? "disabled" : null, onmousedown: (e) => { e.preventDefault(); close(); openBoardOptionsDialog(tableId, data); } }, "Board options…")]
    : [];
  pop.append(
    el("div", { class: "filter-sec-title" }, "Layout"),
    el("div", { class: "views-settings-row" },
      optBtn("Table", layoutNow === "table", () => setLayout("table")),
      optBtn("List", layoutNow === "list", () => setLayout("list")),
      optBtn("Board", layoutNow === "board", () => setBoardLayout()),
    ),
    ...(listSettingsBtn ? [el("div", { class: "views-settings-row" }, listSettingsBtn)] : []),
    ...(boardSettingsBtns.length ? [el("div", { class: "views-settings-row" }, ...boardSettingsBtns)] : []),
    el("div", { class: "filter-sec-title" }, "View list position"),
    el("div", { class: "views-settings-row" },
      optBtn("Left tabs", position === "left", () => set({ view_tabs_position: "left" })),
      optBtn("Top tabs", position === "top", () => set({ view_tabs_position: "top" })),
    ),
    el("div", { class: "filter-sec-title" }, "View list extras"),
    el("div", { class: "views-settings-row" },
      optBtn("Show row counts", data.show_view_counts !== false, () => set({ show_view_counts: true })),
      optBtn("Hide row counts", data.show_view_counts === false, () => set({ show_view_counts: false })),
    ),
    // "All rows" tab visibility only applies when the database has other views.
    ...((data.views || []).length > 0 ? [
      el("div", { class: "filter-sec-title" }, "All rows tab"),
      el("div", { class: "views-settings-row" },
        optBtn("Show \"All rows\" tab", !data.hide_all_rows, () => set({ hide_all_rows: false })),
        optBtn("Hide \"All rows\" tab", !!data.hide_all_rows, () => set({ hide_all_rows: true })),
      ),
    ] : []),
    ...(locked ? [el("div", { class: "filter-name-hint" }, "Locked — view list settings are read-only")] : []),
  );
  document.body.append(pop);
  const r = anchor.getBoundingClientRect();
  pop.style.left = `${Math.round(r.left)}px`;
  pop.style.top = `${Math.round(r.bottom + 4)}px`;
  requestAnimationFrame(() => {
    const pr = pop.getBoundingClientRect();
    if (pr.right > window.innerWidth - 8) pop.style.left = `${Math.max(8, window.innerWidth - pr.width - 8)}px`;
    if (pr.bottom > window.innerHeight - 8) pop.style.top = `${Math.max(8, r.top - pr.height - 4)}px`;
  });
  setTimeout(() => { document.addEventListener("mousedown", onDoc, true); document.addEventListener("keydown", onKey, true); }, 0);
  pop.addEventListener("mousedown", (e) => e.stopPropagation());
  return pop;
}

/** View tab context menu (right-click on a tab, or its ⋯ button): Rename,
 *  Change icon…, Delete view. */
function openViewMenu(view, x, y, tableId, data) {
  document.querySelectorAll(".view-menu").forEach((n) => n.remove());
  const ro = currentReadonly();
  const locked = !!data.locked || ro;
  const menu = el("div", { class: "sidebar-menu view-menu", style: `left:${Math.round(x)}px; top:${Math.round(y)}px` });
  const close = () => { menu.remove(); document.removeEventListener("mousedown", onDoc, true); document.removeEventListener("keydown", onKey, true); };
  const onDoc = (e) => { if (!menu.isConnected) { close(); return; } if (e.target.closest?.(".view-menu, .view-icon-popover, .confirm-overlay")) return; close(); };
  const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); close(); } };
  const item = (label, fn, extra, disabled = false) => el("button", {
    class: `sidebar-menu-item${extra ? " " + extra : ""}${disabled ? " disabled" : ""}`,
    onmousedown: (e) => {
      e.preventDefault();
      if (disabled) return;
      close();
      fn();
    },
  }, label);
  menu.append(
    item("Rename", () => openViewRenameDialog(view, tableId), "", locked),
    item("Change icon…", () => openViewIconPicker(view, tableId), "", locked),
    el("div", { class: "menu-sep" }),
    item("Delete view", async () => {
      if (!window.confirm(`Delete view "${view.name}"?`)) return;
      const res = await dbRequest("delete_view", { id: view.id });
      if (!res) return;
      const st = tableViewState(tableId);
      if (st.activeViewId === view.id) {
        st.activeViewId = null;
        st.tempFilter = null; st.tempSort = null; st.tempGroupBy = null; st.tempGroupDisplay = null;
        st.draft = null; st.dirty = false;
        delete state.tablePage[tableId];
      }
      await reloadTable(tableId);
    }, "danger", locked),
  );
  document.body.append(menu);
  requestAnimationFrame(() => {
    const r = menu.getBoundingClientRect();
    if (r.right > window.innerWidth - 8) menu.style.left = `${Math.max(8, window.innerWidth - r.width - 8)}px`;
    if (r.bottom > window.innerHeight - 8) menu.style.top = `${Math.max(8, window.innerHeight - r.height - 8)}px`;
  });
  setTimeout(() => {
    document.addEventListener("mousedown", onDoc, true);
    document.addEventListener("keydown", onKey, true);
  }, 0);
}

/** In-app rename dialog for a view tab. */
function openViewRenameDialog(view, tableId) {
  const overlay = el("div", { class: "confirm-overlay" });
  const close = () => overlay.remove();
  const input = el("input", { class: "confirm-input", type: "text", value: view.name || "", placeholder: "View name" });
  const apply = async () => {
    const name = input.value.trim();
    if (!name) { input.focus(); return; }
    close();
    if (name === view.name) return;
    const res = await dbRequest("upsert_view", { id: view.id, name });
    if (res) await reloadTable(tableId);
  };
  overlay.append(el("div", { class: "confirm-dialog" },
    el("h3", {}, "Rename view"),
    el("label", { class: "form-label" }, el("span", { class: "form-label-text" }, "View name"), input),
    el("div", { class: "form-actions" },
      el("button", { class: "small-btn", onclick: close }, "Cancel"),
      el("button", { class: "small-btn primary-btn", onclick: apply }, "Rename"),
    ),
  ));
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); apply(); } if (e.key === "Escape") { e.preventDefault(); close(); } });
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(); });
  document.body.append(overlay);
  input.focus(); input.select();
}

/** Icon picker for a view tab: searchable Material icons, an emoji/short
 *  text input, and a Default button (clears to the table icon). Saves via
 *  upsert_view icon. */
function openViewIconPicker(view, tableId) {
  document.querySelectorAll(".view-icon-popover").forEach((n) => n.remove());
  const anchor = document.querySelector(`.db-view-tab[data-view-id="${CSS.escape(view.id)}"]`);
  const r = anchor ? anchor.getBoundingClientRect() : { left: 200, top: 200, right: 220 };
  const pop = el("div", { class: "prop-popover view-icon-popover", style: `left:${Math.round(r.right + 6)}px; top:${Math.round(r.top)}px` });
  const current = view.icon || "";
  let tabMode = current && !current.startsWith("material:") ? "emoji" : "material";
  const search = el("input", { class: "prop-pop-input", type: "text", placeholder: "Search Material icons…" });
  const emojiInput = el("input", { class: "prop-pop-input", type: "text", placeholder: "Emoji or short text", value: current && !current.startsWith("material:") ? current : "" });
  const grid = el("div", { class: "col-icon-grid" });
  const tabs = el("div", { class: "icon-tabs" });
  const body = el("div", { class: "view-icon-body" });
  const close = () => { pop.remove(); document.removeEventListener("mousedown", onDown, true); document.removeEventListener("keydown", onKey, true); };
  const setViewIcon = async (icon) => {
    close();
    const res = await dbRequest("upsert_view", { id: view.id, icon });
    if (res) await reloadTable(tableId);
  };
  const drawGrid = () => {
    const q = search.value.trim().toLowerCase();
    const list = (q ? MATERIAL_ICONS.filter((n) => n.includes(q)) : MATERIAL_ICONS).slice(0, 240);
    grid.replaceChildren(...list.map((n) => el("button", {
      class: `col-icon-item mi${current === `material:${n}` ? " on" : ""}`, title: n, type: "button",
      onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); setViewIcon(`material:${n}`); },
    }, n)));
  };
  const drawTabs = () => {
    tabs.replaceChildren(
      el("button", { class: `icon-tab${tabMode === "material" ? " active" : ""}`, type: "button", onmousedown: (e) => { e.preventDefault(); tabMode = "material"; draw(); } }, "Icons"),
      el("button", { class: `icon-tab${tabMode === "emoji" ? " active" : ""}`, type: "button", onmousedown: (e) => { e.preventDefault(); tabMode = "emoji"; draw(); } }, "Emoji"),
    );
  };
  const draw = () => {
    drawTabs();
    body.replaceChildren(tabMode === "material" ? el("div", {}, search, grid) : el("div", { class: "view-icon-emoji" },
      emojiInput,
      el("button", { class: "small-btn primary-btn", type: "button", onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); const v = emojiInput.value.trim(); if (v) setViewIcon(v); } }, "Use emoji"),
    ));
    if (tabMode === "material") drawGrid();
  };
  const onDown = (e) => { if (!pop.isConnected) { close(); return; } if (e.target.closest?.(".view-icon-popover")) return; close(); };
  const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); close(); } };
  search.addEventListener("input", drawGrid);
  pop.append(
    el("div", { class: "col-icon-head" },
      el("span", { class: "col-icon-title" }, `Icon — ${view.name}`),
      el("button", { class: "small-btn", type: "button", title: "Use the default table icon", onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); setViewIcon(null); } }, "Default"),
    ),
    tabs,
    body,
  );
  draw();
  document.body.append(pop);
  requestAnimationFrame(() => {
    const pr = pop.getBoundingClientRect();
    if (pr.right > window.innerWidth - 8) pop.style.left = `${Math.max(8, r.left - pr.width - 6)}px`;
    if (pr.bottom > window.innerHeight - 8) pop.style.top = `${Math.max(8, window.innerHeight - pr.height - 8)}px`;
  });
  setTimeout(() => { document.addEventListener("mousedown", onDown, true); document.addEventListener("keydown", onKey, true); }, 0);
  pop.addEventListener("mousedown", (e) => e.stopPropagation());
  if (tabMode === "material") search.focus(); else emojiInput.focus();
}

/** Toolbar above a database table, right-aligned: Filter (opens the view
 *  settings popover), Groups (when grouping), Clear, plus the active filter/
 *  grouping/sort summary. View selection lives in the left tab list. */
function renderDbViewBar(tableId, data) {
  const st = tableViewState(tableId);
  const views = data.views || [];
  const defs = data.column_defs || [];
  const filter = effectiveFilter(st, views);
  const ruleCount = countRules(filter);
  const filtered = !filterIsEmpty(filter);

  const filterBtn = el("button", {
    class: `small-btn db-filter-btn${filtered ? " active" : ""}`,
    title: filtered ? describeFilter(filter, defs) : "Filter, sort and group rows",
    onmousedown: (e) => {
      e.preventDefault();
      openFilterPopover(filterBtn, tableId, data);
    },
  },
    el("span", { class: "mi db-filter-icon" }, "filter_alt"),
    "Filter",
    filtered ? el("span", { class: "db-filter-count" }, String(ruleCount)) : null,
  );

  const clearBtn = (filtered || effectiveGroupBy(tableId, data) || effectiveSorts(tableId, data) || st.tempFilter || st.tempSort || st.tempGroupBy || st.tempGroupDisplay)
    ? el("button", {
        class: "small-btn db-filter-clear",
        title: "Clear filters, sort and grouping",
        onmousedown: async (e) => {
          e.preventDefault();
          st.tempFilter = null;
          st.draft = null;
          st.dirty = false;
          st.tempSort = null;
          st.tempGroupBy = null;
          st.tempGroupDisplay = null;
          delete state.tablePage[tableId];
          if (st.activeViewId) {
            await selectTableView(tableId, null);
          } else { await loadTable(tableId); rerenderMain(); }
        },
      }, "Clear filters")
    : null;

  const tempActive = !!(st.tempFilter || st.tempSort || st.tempGroupBy || st.tempGroupDisplay);
  const groupBy = effectiveGroupBy(tableId, data);
  const sorts = effectiveSorts(tableId, data);
  // Group display (hide/unhide/reorder) button — only when grouping is active.
  let groupsBtn = null;
  let hiddenBadge = 0;
  if (groupBy) {
    const full = Array.isArray(data.group_counts) && data.group_counts.length
      ? data.group_counts.map((g) => ({ key: g.key, label: g.label, rows: g.total_rows ? new Array(g.total_rows).fill(null) : [] }))
      : groupRows(data.rows || [], groupBy, defs, sorts || null);
    const shown = applyGroupDisplay(full, effectiveGroupDisplay(tableId, data));
    hiddenBadge = shown.hiddenCount;
    groupsBtn = el("button", {
      class: `small-btn db-groups-btn${hiddenBadge ? " active" : ""}`,
      title: "Show/hide groups and reorder them",
      onmousedown: (e) => {
        e.preventDefault();
        openGroupsPopover(groupsBtn, tableId, data);
      },
    },
      el("span", { class: "mi db-filter-icon" }, "view_agenda"),
      "Groups",
      hiddenBadge ? el("span", { class: "db-filter-count" }, String(hiddenBadge)) : null,
    );
  }
  const summaryParts = [];
  if (filtered) summaryParts.push(describeFilter(filter, defs));
  if (groupBy) summaryParts.push(`Grouped by ${describeGroupBy(groupBy, defs)}`);
  if (sorts) summaryParts.push(`Sorted by ${sorts.map((x) => `${labelOfKey(defs, x.field)} ${x.direction === "desc" ? "↓" : "↑"}`).join(", ")}`);
  const summary = summaryParts.length
    ? el("span", { class: "db-filter-summary" },
        tempActive ? el("span", { class: "db-temp-badge", title: "Temporary filter/sort/grouping — not saved" }, "Temporary") : null,
        summaryParts.join(" · "),
      )
    : null;

  const viewsBtn = el("button", {
    class: "small-btn db-views-btn",
    title: "View list layout (vertical tabs, horizontal tabs, auto-hide)",
    onmousedown: (e) => {
      e.preventDefault();
      openViewsSettingsPopover(viewsBtn, tableId, data);
    },
  },
    el("span", { class: "mi db-filter-icon" }, "view_week"),
    "Views",
  );

  return el("div", { class: "db-view-bar" },
    summary,
    el("div", { class: "db-view-tools" },
      groupsBtn,
      filterBtn,
      clearBtn,
      viewsBtn,
    ),
  );
}

/** Groups popover: show/hide each group, hide-ungrouped toggle, Show all, and
 *  a drag-and-drop order list. Saved per view via upsert_view (or temporary
 *  when no view is active / locked). */
function openGroupsPopover(anchor, tableId, data) {
  const st = tableViewState(tableId);
  const defs = data.column_defs || [];
  const groupBy = effectiveGroupBy(tableId, data);
  if (!groupBy) return;
  const active = st.activeViewId ? (data.views || []).find((v) => v.id === st.activeViewId) : null;
  const sorts = effectiveSorts(tableId, data);
  const baseFull = Array.isArray(data.group_counts) && data.group_counts.length
    ? data.group_counts.map((g) => ({ key: g.key, label: g.label, rows: new Array(g.total_rows || 0).fill(null) }))
    : groupRows(data.rows || [], groupBy, defs, sorts || null);
  // The overlay lists every group (incl. hidden) from the full counts.
  const full = baseFull;
  // Working copy of display settings.
  let display = effectiveGroupDisplay(tableId, data);
  display = { hidden: new Set(display.hidden), hideUngrouped: display.hideUngrouped, order: [...display.order] };

  const pop = el("div", { class: "prop-popover groups-popover" });
  const body = el("div", { class: "groups-pop-body" });
  const hint = el("div", { class: "filter-name-hint" }, data.locked || currentReadonly() ? "Locked — temporary group settings only" : (active ? "Saved on this view" : "Temporary (no view active) — save a view to keep"));

  const orderList = () => {
    // Base order: saved order first, then default full order (all groups, including hidden).
    const keys = full.map((g) => groupKeyString(g));
    const baseOrder = [...display.order.filter((k) => keys.includes(k)), ...keys.filter((k) => !display.order.includes(k))];
    const byKey = new Map(full.map((g) => [groupKeyString(g), g]));
    let draggingKey = null;
    const rowsEls = baseOrder.map((k) => {
      const g = byKey.get(k);
      const ks = groupKeyString(g);
      const isNoValue = g.key === null;
      const checkbox = el("input", { type: "checkbox" });
      checkbox.checked = !(display.hidden.has(ks) || (display.hideUngrouped && isNoValue));
      checkbox.addEventListener("change", async () => {
        if (!checkbox.checked) display.hidden.add(ks);
        else display.hidden.delete(ks);
        if (isNoValue && checkbox.checked) display.hideUngrouped = false;
        display.order = baseOrder;
        void saveGroupDisplay(tableId, data, display).then(() => close());
      });
      const item = el("div", { class: "groups-item", "data-group-key": ks, draggable: "true" },
        el("span", { class: "groups-handle mi", title: "Drag to reorder" }, "drag_indicator"),
        checkbox,
        el("span", { class: "groups-item-label" }, g.label),
        el("span", { class: "groups-item-count" }, String(g.rows.length)),
      );
      item.addEventListener("dragstart", (e) => {
        draggingKey = ks;
        item.classList.add("dragging");
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", ks);
      });
      item.addEventListener("dragend", () => { item.classList.remove("dragging"); draggingKey = null; });
      item.addEventListener("dragover", (e) => {
        if (!draggingKey || draggingKey === ks) return;
        e.preventDefault();
        item.classList.add("drag-over");
      });
      item.addEventListener("dragleave", () => item.classList.remove("drag-over"));
      item.addEventListener("drop", async (e) => {
        e.preventDefault();
        item.classList.remove("drag-over");
        const from = draggingKey || e.dataTransfer.getData("text/plain");
        if (!from || from === ks) return;
        const rect = item.getBoundingClientRect();
        const pos = e.clientY < rect.top + rect.height / 2 ? "before" : "after";
        display.order = reorderGroups(baseOrder, from, ks, pos);
        await saveGroupDisplay(tableId, data, display);
        close();
      });
      return item;
    });
    return el("div", { class: "groups-order" },
      el("div", { class: "filter-sec-title" }, "Order (drag ⋮⋮)"),
      ...rowsEls,
    );
  };

  const redraw = () => {
    const ungrouped = el("label", { class: "groups-ungrouped" },
      (() => {
        const cb = el("input", { type: "checkbox" });
        cb.checked = display.hideUngrouped;
        cb.addEventListener("change", async () => {
          display.hideUngrouped = cb.checked;
          await saveGroupDisplay(tableId, data, { hidden: new Set(display.hidden), hideUngrouped: display.hideUngrouped, order: display.order.slice() });
          close();
        });
        return cb;
      })(),
      "Hide ungrouped (No value) elements",
    );
    const showAll = el("button", { class: "small-btn", onmousedown: async (e) => {
      e.preventDefault();
      display.hidden = new Set();
      display.hideUngrouped = false;
      await saveGroupDisplay(tableId, data, display);
      close();
    } }, "Show all");
    body.replaceChildren(
      el("div", { class: "filter-sec-title" }, "Show groups"),
      ungrouped,
      orderList(),
      el("div", { class: "filter-settings-actions" }, showAll),
    );
  };

  anchor.classList.add("open");
  const close = () => { pop.remove(); anchor.classList.remove("open"); document.removeEventListener("mousedown", onDoc, true); };
  const onDoc = (e) => { if (pop.isConnected && !e.target.closest?.(".groups-popover") && !e.target.closest?.(".db-groups-btn")) close(); };

  pop.append(el("div", { class: "filter-pop-title" }, "Groups"), hint, body);
  redraw();
  document.body.append(pop);
  const r = anchor.getBoundingClientRect();
  pop.style.left = `${Math.round(r.left)}px`;
  pop.style.top = `${Math.round(r.bottom + 4)}px`;
  requestAnimationFrame(() => {
    const pr = pop.getBoundingClientRect();
    if (pr.right > window.innerWidth - 8) pop.style.left = `${Math.max(8, window.innerWidth - pr.width - 8)}px`;
    if (pr.bottom > window.innerHeight - 8) pop.style.top = `${Math.max(8, r.top - pr.height - 4)}px`;
  });
  setTimeout(() => document.addEventListener("mousedown", onDoc, true), 0);
  pop.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); close(); } });
  return pop;
}

/** Filter popover: recursive AND/OR group editor with Apply (save as a view),
 *  Apply temporarily, and Cancel. */
/** Filter tree editor (shared by the view filter popover and the relation
 *  dialog): rules over column defs with Match all (AND) / Match any (OR)
 *  groups, nested groups, and value inputs per property type. Edits mutate
 *  `group` in place and call `onChange()`. Returns a container element. */
let filterEditorSeq = 0;
function renderFilterEditor(defs, group, onChange) {
  const host = el("div", { class: "filter-editor" });
  const editorId = `fe-${++filterEditorSeq}`;
  const defFor = (key) => defs.find((d) => d.key === key) || null;
const valueInput = (rule, def) => {
  const pt = def ? propTypeForColumn(def) : "text";
  const ops = opsForColumn(def).map((o) => o.id);
  if (rule.op === "is_empty" || rule.op === "is_not_empty") return null;
  if (pt === "checkbox") {
    const sel = el("select", { class: "filter-value", onchange: (e) => { rule.value = e.target.value === "true"; onChange(); } },
      el("option", { value: "true" }, "Checked"),
      el("option", { value: "false" }, "Unchecked"),
    );
    sel.value = String(rule.value === true || rule.value === "true");
    return sel;
  }
  if (rule.op === "in" || rule.op === "not_in") {
    const text = Array.isArray(rule.value) ? rule.value.join(", ") : String(rule.value ?? "");
    return el("input", { class: "filter-value", type: "text", placeholder: "Comma-separated values", value: text,
      spellcheck: "false", autocomplete: "off",
      oninput: (e) => { rule.value = e.target.value.split(",").map((s) => s.trim()).filter(Boolean); onChange(); } });
  }
  const isNum = pt === "number";
  const isDate = pt === "date" || pt === "created_time" || pt === "last_edited_time";
  const inp = el("input", {
    class: "filter-value", type: isDate ? "date" : (isNum ? "number" : "text"),
    placeholder: isNum ? "0" : isDate ? "" : "Value",
    value: rule.value == null ? "" : String(rule.value),
    spellcheck: "false", autocomplete: "off",
    oninput: (e) => {
      const raw = e.target.value;
      if (isNum) rule.value = raw === "" ? "" : Number(raw);
      else rule.value = raw;
      onChange();
    },
  });
  if (pt === "select" || pt === "multi_select") {
    const opts = def && def.config && Array.isArray(def.config.options) ? def.config.options : [];
    const dl = el("datalist", { id: `${editorId}-${rule.field}` }, ...opts.map((o) => el("option", { value: o.name })));
    inp.setAttribute("list", dl.id);
    return el("span", { class: "filter-value-wrap" }, inp, dl);
  }
  return inp;
};

const renderRule = (rule, parent) => {
  const fieldSel = el("select", { class: "filter-field" },
    el("option", { value: "" }, "Choose column"),
    ...defs.map((d) => el("option", { value: d.key }, d.label || d.key)),
  );
  fieldSel.value = rule.field || "";
  if (!rule.field || !defFor(rule.field)) {
    // Missing column: keep it visible but flag it (inert in the evaluator).
    if (rule.field && !defFor(rule.field)) fieldSel.append(el("option", { value: rule.field }, `Missing column (${rule.field})`));
    fieldSel.value = rule.field || "";
  }
  const opSel = el("select", { class: "filter-op" });
  const fillOps = (keep) => {
    const def = defFor(rule.field);
    const ops = opsForColumn(def);
    opSel.replaceChildren(...ops.map((o) => el("option", { value: o.id }, o.label)));
    const ids = ops.map((o) => o.id);
    if (keep && ids.includes(rule.op)) opSel.value = rule.op;
    else { opSel.value = ids[0] || "="; rule.op = opSel.value; }
  };
  fillOps(true);
  const valWrap = el("span", { class: "filter-val-wrap" });
  const drawVal = () => {
    const def = defFor(rule.field);
    valWrap.replaceChildren(...[valueInput(rule, def)].filter(Boolean));
  };
  drawVal();
  fieldSel.addEventListener("change", () => {
    rule.field = fieldSel.value;
    rule.value = "";
    fillOps(false);
    drawVal();
    onChange();
  });
  opSel.addEventListener("change", () => {
    rule.op = opSel.value;
    drawVal();
    onChange();
  });
  return el("div", { class: "filter-rule" }, fieldSel, opSel, valWrap,
    el("button", { class: "filter-remove mi", title: "Remove rule", onmousedown: (e) => {
      e.preventDefault();
      parent.children.splice(parent.children.indexOf(rule), 1);
      redraw();
    } }, "close"));
};

const renderGroup = (grp, parent, depth) => {
  const combBtn = el("button", {
    class: "filter-comb", title: "Combine rules with",
    onmousedown: (e) => {
      e.preventDefault();
      grp.combinator = grp.combinator === "or" ? "and" : "or";
      redraw();
    },
  }, grp.combinator === "or" ? "Match any (OR)" : "Match all (AND)");
  const children = [];
  for (const child of grp.children) {
    if (child && Array.isArray(child.children)) children.push(renderGroup(child, grp, depth + 1));
    else children.push(renderRule(child, grp));
  }
  const box = el("div", { class: `filter-group${depth > 0 ? " nested" : ""}` },
    el("div", { class: "filter-group-head" },
      combBtn,
      el("button", { class: "filter-add small-btn", onmousedown: (e) => { e.preventDefault(); grp.children.push(emptyRule()); redraw(); } }, "+ Rule"),
      el("button", { class: "filter-add small-btn", onmousedown: (e) => { e.preventDefault(); grp.children.push(emptyGroup()); redraw(); } }, "+ Group"),
      depth > 0 ? el("button", { class: "filter-remove mi", title: "Remove group", onmousedown: (e) => {
        e.preventDefault();
        parent.children.splice(parent.children.indexOf(grp), 1);
        redraw();
      } }, "close") : null,
    ),
    ...children,
    children.length === 0 ? el("div", { class: "filter-empty-hint" }, "No rules — shows all rows.") : null,
  );
  return box;
};


  const redraw = () => {
    host.replaceChildren(renderGroup(group, null, 0));
  };
  redraw();
  return host;
}

let filterPopoverClose = null;
function closeFilterPopover() {
  if (filterPopoverClose) filterPopoverClose();
}

function openFilterPopover(anchor, tableId, data) {
  closeFilterPopover();
  const st = tableViewState(tableId);
  const views = data.views || [];
  const defs = (data.column_defs || []).slice();
  const active = st.activeViewId ? views.find((v) => v.id === st.activeViewId) : null;
  const ro = currentReadonly();
  const locked = !!data.locked || ro;
  const editingView = !!active;
  let draft = normalizeFilter(structuredClone(effectiveFilter(st, views)));
  if (filterIsEmpty(draft) && draft.children.length === 0) draft = emptyGroup();
  const draftSorts = structuredClone(st.tempSort || (active && active.sort) || []);
  let draftGroupBy = normalizeGroupBy(st.tempGroupBy || (active && active.group_by) || null);

  const pop = el("div", { class: "prop-popover filter-popover" });
  let countTimer = 0;
  const body = el("div", { class: "filter-pop-body" });
  const settingsBody = el("div", { class: "filter-settings-body" });
  const nameRow = el("div", { class: "filter-pop-name" },
    el("input", { class: "filter-name-input", type: "text", placeholder: "View name", value: active ? active.name : "", spellcheck: "false", autocomplete: "off" }),
    el("span", { class: "filter-name-hint" }, locked ? "Locked — temporary filters only" : (editingView ? "Saving updates this view" : "Apply saves a new view")),
  );
  const nameInput = nameRow.querySelector("input");
  const err = el("div", { class: "filter-pop-error" });
  const countEl = el("span", { class: "filter-pop-count" });

  const pagedData = isTablePaged(data);
  const loadedCount = (data.rows || []).length;
  // Edits preview against the rows that are loaded; when the table is paged
  // that is only the current page (tell the user, rather than showing a
  // total that looks like it covers the whole table).
  const updateCount = () => {
    const rows = applyFilter(data.rows || [], draft, defs);
    if (pagedData) {
      countEl.textContent = filterIsEmpty(draft)
        ? `${loadedCount} of ${data.total ?? loadedCount} rows loaded`
        : `${rows.length} of ${loadedCount} loaded rows match`;
      return;
    }
    countEl.textContent = filterIsEmpty(draft) ? `${loadedCount} rows` : `${rows.length} of ${loadedCount} rows match`;
  };
  // Keep typing in a filter value off the hot path: coalesce the row-count
  // preview until the user pauses briefly.
  const scheduleCount = () => {
    clearTimeout(countTimer);
    countTimer = setTimeout(() => {
      countTimer = 0;
      if (pop.isConnected) updateCount();
    }, 80);
  };

  const defFor = (key) => defs.find((d) => d.key === key) || null;

  // ---- Sort list (multi-column) ------------------------------------------
  const renderSorts = () => {
    const rows = draftSorts.map((s, i) => {
      const colSel = el("select", { class: "filter-field" },
        el("option", { value: "" }, "Choose column"),
        ...defs.map((d) => el("option", { value: d.key }, d.label || d.key)),
      );
      colSel.value = s.field || "";
      if (s.field && !defFor(s.field)) {
        colSel.append(el("option", { value: s.field }, `Missing column (${s.field})`));
        colSel.value = s.field;
      }
      const dirSel = el("select", { class: "filter-op" },
        el("option", { value: "asc" }, "Ascending"),
        el("option", { value: "desc" }, "Descending"),
      );
      dirSel.value = s.direction === "desc" ? "desc" : "asc";
      colSel.addEventListener("change", () => { s.field = colSel.value; });
      dirSel.addEventListener("change", () => { s.direction = dirSel.value; });
      return el("div", { class: "filter-rule" }, colSel, dirSel,
        el("button", { class: "filter-remove mi", title: "Move up", disabled: i === 0, onmousedown: (e) => { e.preventDefault(); if (i > 0) { const [x] = draftSorts.splice(i, 1); draftSorts.splice(i - 1, 0, x); renderSettings(); } } }, "arrow_upward"),
        el("button", { class: "filter-remove mi", title: "Remove sort", onmousedown: (e) => { e.preventDefault(); draftSorts.splice(i, 1); renderSettings(); } }, "close"),
      );
    });
    return el("div", { class: "filter-settings-sec" },
      el("div", { class: "filter-sec-title" }, "Sort"),
      ...rows,
      rows.length === 0 ? el("div", { class: "filter-empty-hint" }, "No sort — custom row order.") : null,
      el("div", { class: "filter-settings-actions" },
        el("button", { class: "small-btn", onmousedown: (e) => { e.preventDefault(); draftSorts.push({ field: defs[0]?.key || "", direction: "asc" }); renderSettings(); } }, "+ Sort column"),
      ),
    );
  };

  // ---- Group by -----------------------------------------------------------
  const renderGroupBy = () => {
    const fieldSel = el("select", { class: "filter-field" },
      el("option", { value: "" }, "No grouping"),
      ...defs.map((d) => el("option", { value: d.key }, d.label || d.key)),
    );
    fieldSel.value = draftGroupBy ? draftGroupBy.field : "";
    const def = draftGroupBy ? defFor(draftGroupBy.field) : null;
    const pt = def ? propTypeForColumn(def) : "";
    fieldSel.addEventListener("change", () => {
      const key = fieldSel.value;
      if (!key) draftGroupBy = null;
      else {
        const d = defFor(key);
        const t = d ? propTypeForColumn(d) : "";
        const dateDefault = t === "date" || t === "created_time" || t === "last_edited_time" ? "day" : null;
        draftGroupBy = { field: key, date: dateDefault, number: t === "number" ? { mode: "distinct" } : null };
      }
      renderSettings();
    });
    const extras = [];
    if (draftGroupBy && pt === "number") {
      const modeSel = el("select", { class: "filter-op", title: "Number grouping" },
        el("option", { value: "distinct" }, "Each number"),
        el("option", { value: "range" }, "Range of"),
      );
      modeSel.value = draftGroupBy.number && draftGroupBy.number.mode === "range" ? "range" : "distinct";
      extras.push(el("span", { class: "filter-inline-label" }, "Numbers:"), modeSel);
      if (modeSel.value === "range") {
        const intervalInp = el("input", { class: "filter-value", type: "number", min: "1", step: "any", value: String(draftGroupBy.number?.interval ?? 10), title: "Range size" });
        intervalInp.addEventListener("input", () => {
          const n = Number(intervalInp.value);
          draftGroupBy = { field: draftGroupBy.field, date: null, number: { mode: "range", interval: Number.isFinite(n) && n > 0 ? n : 10 } };
        });
        extras.push(intervalInp);
      }
      modeSel.addEventListener("change", () => {
        if (modeSel.value === "range") draftGroupBy = { field: draftGroupBy.field, date: null, number: { mode: "range", interval: draftGroupBy.number?.interval || 10 } };
        else draftGroupBy = { field: draftGroupBy.field, date: null, number: { mode: "distinct" } };
        renderSettings();
      });
    }
    if (draftGroupBy && draftGroupBy.date) {
      const dateSel = el("select", { class: "filter-op", title: "Date bucket" },
        ...DATE_BUCKETS.map((b) => el("option", { value: b.id }, b.label)),
      );
      dateSel.value = draftGroupBy.date;
      dateSel.addEventListener("change", () => { draftGroupBy = { ...draftGroupBy, date: dateSel.value }; });
      extras.push(el("span", { class: "filter-inline-label" }, "By:"), dateSel);
    }
    return el("div", { class: "filter-settings-sec" },
      el("div", { class: "filter-sec-title" }, "Group by"),
      el("div", { class: "filter-rule" }, fieldSel, ...extras),
      el("div", { class: "filter-empty-hint" }, "One sub-table per distinct value, with the value as the headline."),
    );
  };

  const renderSettings = () => {
    settingsBody.replaceChildren(renderSorts(), renderGroupBy());
  };

  const redraw = () => {
    body.replaceChildren(renderFilterEditor(defs, draft, scheduleCount));
    renderSettings();
    updateCount();
  };

  anchor.classList.add("open");
  const close = () => {
    clearTimeout(countTimer);
    countTimer = 0;
    pop.remove();
    anchor.classList.remove("open");
    document.removeEventListener("mousedown", onDoc, true);
    if (filterPopoverClose === close) filterPopoverClose = null;
  };
  filterPopoverClose = close;
  const onDoc = (e) => { if (pop.isConnected && !e.target.closest?.(".filter-popover") && !e.target.closest?.(".db-filter-btn")) close(); };

  const setError = (msg) => { err.textContent = msg || ""; };

  const cleanSorts = () => draftSorts.filter((s) => s.field && s.field.trim()).map((s) => ({ field: s.field, direction: s.direction === "desc" ? "desc" : "asc" }));

  const applyTemp = async () => {
    st.tempFilter = filterIsEmpty(draft) ? null : structuredClone(draft);
    st.tempSort = cleanSorts().length ? cleanSorts() : null;
    st.tempGroupBy = draftGroupBy ? structuredClone(draftGroupBy) : null;
    st.draft = null;
    st.dirty = false;
    close();
    delete state.tablePage[tableId];
    await loadTable(tableId);
    rerenderMain();
  };

  const applySave = async () => {
    setError("");
    if (locked) { setError("Locked — temporary filters only"); return; }
    const clean = structuredClone(draft);
    // Strip empty placeholder rules, then normalize.
    const strip = (g) => ({ combinator: g.combinator === "or" ? "or" : "and", children: g.children.filter((c) => Array.isArray(c.children) || (c.field && c.field.trim())).map((c) => (Array.isArray(c.children) ? strip(c) : c)) });
    const filter = filterIsEmpty(clean) ? emptyGroup() : strip(clean);
    const sorts = cleanSorts();
    const groupBy = draftGroupBy ? structuredClone(draftGroupBy) : null;
    const payload = { filter, sort: sorts.length ? sorts : null, group_by: groupBy };
    if (editingView) {
      const res = await dbRequest("upsert_view", { id: active.id, name: active.name, ...payload });
      if (!res) return;
      st.tempFilter = null; st.tempSort = null; st.tempGroupBy = null; st.draft = null; st.dirty = false;
      close();
      await reloadTable(tableId);
      return;
    }
    const name = (nameInput.value || "").trim();
    if (!name) { setError("Give the view a name to save it (or use Apply temporarily)."); nameInput.focus(); return; }
    const res = await dbRequest("upsert_view", { tableId, name, ...payload });
    if (!res) return;
    const sel = await dbRequest("set_view", { tableId, viewId: res.id });
    if (!sel) return;
    st.activeViewId = res.id;
    st.tempFilter = null; st.tempSort = null; st.tempGroupBy = null; st.draft = null; st.dirty = false;
    close();
    await reloadTable(tableId);
  };

  const footer = el("div", { class: "filter-pop-footer" },
    countEl,
    el("div", { class: "filter-pop-buttons" },
      el("button", { class: "small-btn", onmousedown: (e) => { e.preventDefault(); close(); } }, "Cancel"),
      el("button", { class: "small-btn", title: "Use this filter for this session only", onmousedown: (e) => { e.preventDefault(); applyTemp(); } }, "Apply temporarily"),
      el("button", { class: "small-btn primary-btn filter-apply", disabled: locked, onmousedown: (e) => { e.preventDefault(); applySave(); } }, editingView ? "Save view" : "Apply"),
    ),
  );

  pop.append(el("div", { class: "filter-pop-title" }, active ? `Edit view: ${active.name}` : "View settings"), ...(locked && !editingView ? [] : [nameRow]), el("div", { class: "filter-sec-title" }, "Filter"), body, settingsBody, err, footer);
  redraw();
  document.body.append(pop);
  const r = anchor.getBoundingClientRect();
  pop.style.left = `${Math.round(r.left)}px`;
  pop.style.top = `${Math.round(r.bottom + 4)}px`;
  requestAnimationFrame(() => {
    const pr = pop.getBoundingClientRect();
    if (pr.right > window.innerWidth - 8) pop.style.left = `${Math.max(8, window.innerWidth - pr.width - 8)}px`;
    if (pr.bottom > window.innerHeight - 8) pop.style.top = `${Math.max(8, r.top - pr.height - 4)}px`;
  });
  setTimeout(() => document.addEventListener("mousedown", onDoc, true), 0);
  pop.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); close(); } });
  return pop;
}

/** Size columns to their content after layout: columns without a saved
 *  `config.width` (except "wrap" columns, which keep a fixed width) are
 *  auto-fitted — the table takes the sum of column widths, leaving any spare
 *  space to the right instead of stretching columns; wide tables scroll. */
function fitResizeColumns(tableId) {
  document.querySelectorAll(`.db-table-editor table[data-table-id="${CSS.escape(tableId)}"]`).forEach((table) => fitResizeColumnsInTable(table));
}
function fitResizeColumnsInTable(table) {
  if (!table) return;
  const cols = [...table.querySelectorAll("colgroup col[data-key]")];
  const headerCells = [...table.querySelectorAll("thead th[data-col-key]")];
  for (const col of cols) {
    if (!col.classList.contains("col-autofit") && !col.classList.contains("col-fit")) continue;
    const key = col.dataset.key;
    const th = headerCells.find((h) => h.dataset.colKey === key);
    if (!th) continue;
    const idx = th.cellIndex;
    // Header: icon + label (+ sort arrow). With the narrow starting width the
    // header overflows, so scrollWidth is its natural content width.
    let need = Math.ceil(th.scrollWidth) + 6;
    for (const tr of table.querySelectorAll("tbody tr[data-row-id]")) {
      const td = tr.cells[idx];
      if (!td) continue;
      const inp = td.querySelector(".cell-input");
      const ico = td.querySelector(".cell-title-icon") ? 40 : 0;
      let w = inp ? inp.scrollWidth + 26 + ico : td.scrollWidth + 10 + ico;
      // Native date/datetime-local inputs and the range button don't report a
      // useful scrollWidth: give them room for their text.
      if (td.querySelector("input[type='datetime-local']")) w = Math.max(w, 190);
      else if (td.querySelector("input[type='date']")) w = Math.max(w, 140);
      const rangeBtn = td.querySelector(".date-range-btn");
      if (rangeBtn) w = Math.max(w, rangeBtn.scrollWidth + 26);
      if (w > need) need = w;
    }
    const w = clampColumnWidth(need);
    if (w != null && Math.round(parseFloat(col.style.width || "0")) !== w) {
      col.style.width = `${w}px`;
      col.style.minWidth = `${w}px`;
      th.style.width = `${w}px`;
    }
  }
  fitTableToFrame(table);
}

/** Size the table to its frame: when the columns don't fill the wrapper the
 *  trailing filler column absorbs the rest (lines continue to the right);
 *  when they overflow, the table takes their sum and scrolls horizontally.
 *  Called after column fitting and again whenever the window / frame resizes. */
function fitTableToFrame(table) {
  if (!table || !table.isConnected) return;
  const total = [...table.querySelectorAll("colgroup col")].filter((c) => !c.classList.contains("col-filler"))
    .reduce((sum, c) => sum + (c.getBoundingClientRect().width || parseFloat(c.style.width) || 0), 0);
  const filler = table.querySelector("colgroup col.col-filler");
  const wrap = table.closest(".tablewrap");
  const avail = wrap ? wrap.clientWidth : 0;
  if (total <= 0) return;
  const actions = table.querySelector("colgroup col.col-actions-col");
  const NARROW_W = 60;
  const ACTIONS_W = 84;
  const curActions = actions ? (parseFloat(actions.style.width) || NARROW_W) : 0;
  // Decide "wide" using the columns' widths (excluding the actions cell's
  // current inline override) so the decision is stable between re-fits.
  const baseTotal = total - curActions;
  const wide = !(avail > 0 && baseTotal + NARROW_W <= avail);
  if (!wide) {
    if (filler) filler.style.width = "";
    if (actions) { actions.style.width = ""; actions.style.minWidth = ""; }
    table.style.width = "100%";
  } else {
    if (filler) filler.style.width = "0px";
    // Wide (horizontally scrolling) tables: the header's add-column / dots
    // actions cell takes a bit more room so the "+" is easy to hit.
    if (actions) { actions.style.width = `${ACTIONS_W}px`; actions.style.minWidth = `${ACTIONS_W}px`; }
    table.style.width = `${baseTotal + (actions ? ACTIONS_W : 0)}px`;
  }
  table.closest(".db-scroll-area")?.__updateScrollAffordance?.();
}

/** Re-fit the open database table after the window or its frame resizes
 *  (maximizing from a small window must let the rows span the frame again).
 *  Uses a timeout (not rAF) so it also runs while the window is moving or
 *  unfocused; coalesced so a resize drag does one re-fit per 60ms. */
let dbTableRefitTimer = 0;
function refitDbTables() {
  clearTimeout(dbTableRefitTimer);
  dbTableRefitTimer = setTimeout(() => {
    dbTableRefitTimer = 0;
    document.querySelectorAll(".db-table-editor table[data-table-id]").forEach(fitTableToFrame);
  }, 60);
}
let dbTableResizeRO = null;
function observeDbTableResize() {
  if (dbTableResizeRO) { dbTableResizeRO.disconnect(); dbTableResizeRO = null; }
  const wrape = document.querySelector(".db-table-editor .tablewrap");
  if (!wrape || typeof ResizeObserver === "undefined") return;
  dbTableResizeRO = new ResizeObserver(() => refitDbTables());
  document.querySelectorAll(".db-table-editor .tablewrap").forEach((w) => dbTableResizeRO.observe(w));
  dbTableResizeRO.observe(wrape);
}
window.addEventListener("resize", () => { if (document.querySelector(".db-table-editor table[data-table-id]")) refitDbTables(); });

function renderTable(columns, rows) {
  if (!rows.length) return el("div", { class: "placeholder" }, "No rows.");
  return el(
    "div",
    { class: "tablewrap" },
    el(
      "table",
      {},
      el("thead", {}, el("tr", {}, ...columns.map((c) => el("th", {}, c)))),
      el(
        "tbody",
        {},
        ...rows.map((row) => el("tr", {}, ...columns.map((c) => renderValue(row[c])))),
      ),
    ),
  );
}

/** Baseless brand mark: stacked folders with list lines (accent-tinted). */
function brandSvg() {
  const wrap = el("span", { class: "brand-mark" });
  wrap.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="22" height="22" fill="none" stroke="currentColor" stroke-width="12" stroke-linecap="round" stroke-linejoin="round">
  <path d="M52 72 V54 a8 8 0 0 1 8 -8 h46 a8 8 0 0 1 6 2.8 l8 9.2 a8 8 0 0 0 6 2.8 H192 a8 8 0 0 1 8 8 V100" />
  <line x1="68" y1="68" x2="180" y2="68" stroke-width="8" />
  <path d="M40 96 V78 a8 8 0 0 1 8 -8 h46 a8 8 0 0 1 6 2.8 l8 9.2 a8 8 0 0 0 6 2.8 H204 a8 8 0 0 1 8 8 V124" />
  <line x1="56" y1="92" x2="192" y2="92" stroke-width="8" />
  <path d="M28 106 a10 10 0 0 1 10 -10 h48 a8 8 0 0 1 6 2.8 l8 9.2 a8 8 0 0 0 6 2.8 H218 a10 10 0 0 1 10 10 V198 a10 10 0 0 1 -10 10 H38 a10 10 0 0 1 -10 -10 Z" fill="var(--bg)" />
  <rect x="48" y="113" width="12" height="12" rx="2" fill="currentColor" stroke="none" />
  <line x1="44" y1="136" x2="212" y2="136" stroke-width="8" />
  <line x1="44" y1="152" x2="212" y2="152" stroke-width="8" />
  <line x1="44" y1="168" x2="212" y2="168" stroke-width="8" />
  <line x1="44" y1="184" x2="212" y2="184" stroke-width="8" />
</svg>`;
  return wrap;
}

let lastCompactRecentLimit = null;

/** Recent pages/databases currently visible in the compact rail, newest first. */
function compactRecentEntries() {
  const fmt = compactRecentLimit(window.innerHeight);
  lastCompactRecentLimit = fmt;
  return state.recentElements.filter((r) =>
    state.elements.some((e) => e.kind === r.kind && e.id === r.id)
    || (state.selection.kind === r.kind && state.selection.id === r.id)).slice(0, fmt);
}

/** Compact sidebar: a slim icon rail with brand/search/new/library, the most
 *  recently opened pages/databases (1–5 by viewport height), a small button
 *  that opens the full sidebar as an overlay, and the workspace menu. */
function renderCompactSidebar() {
  const ro = workspaceReadonly();
  const iconBtn = (glyph, title, onclick, opts = {}) => el("button", {
    class: `compact-btn${opts.active ? " active" : ""}${opts.className ? " " + opts.className : ""}`,
    type: "button",
    title,
    "aria-label": title,
    onclick,
  }, glyph);
  const brandBtn = iconBtn(brandSvg(), `Expand sidebar (${formatShortcut("Shift+B", APP_PLATFORM)})`, () => setSidebarMode("expanded"), { className: "compact-brand" });
  const searchBtn = iconBtn(el("span", { class: "mi" }, "search"), `Search pages and databases (${formatShortcut("P", APP_PLATFORM)})`, () => openFuzzyFinder());
  const newBtn = ro ? null : el("button", {
    class: "compact-btn",
    type: "button",
    title: `New page or database (${formatShortcut("N", APP_PLATFORM)})`,
    "aria-label": "New page or database",
    onmousedown: (e) => { e.preventDefault(); openNewPageMenu(e.currentTarget, {}); },
    onclick: (e) => { if (e.detail === 0) openNewPageMenu(e.currentTarget, {}); },
  }, el("span", { class: "mi" }, "edit_square"));
  const libraryBtn = iconBtn(el("span", { class: "mi" }, "library_books"), "Library — all pages and databases",
    () => openLibrary(), { active: state.selection.kind === "library" });

  const recentAll = compactRecentEntries();
  const recentBtns = recentAll.map((r, i) => {
    const entry = state.elements.find((e) => e.kind === r.kind && e.id === r.id);
    const active = state.selection.kind === r.kind && state.selection.id === r.id;
    const iconEl = renderIconEl(entry?.icon, entry?.icon_image, { className: "sidebar-icon compact-el-icon", color: entry?.icon_color });
    // The first recent item is the current/most-recent one and needs no
    // shortcut; item two is 1 so repeating Ctrl/Cmd+Shift+1 toggles the two
    // latest pages.
    const shortcut = i > 0 ? formatShortcut(`Shift+${i}`, APP_PLATFORM) : "";
    const title = `${r.title || entry?.title || r.id} — ${r.kind === "database" ? "Database" : "Page"}${shortcut ? ` — ${shortcut}` : ""}`;
    return el("button", {
      class: `compact-btn compact-recent-btn${active ? " active" : ""}`,
      type: "button",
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
    onclick: (e) => { e.preventDefault(); e.stopPropagation(); toggleSidebarOverlay(); },
  }, el("span", { class: "mi" }, "chevron_right"));

  const wsName = displayWorkspaceName(state.meta, state.root);
  const wsIcon = renderIconEl(state.meta.icon, state.meta.iconImage, { className: "compact-ws-icon", color: state.meta.iconColor });
  const updateInd = updateIndicator(state.update);
  const wsBtn = el("button", {
    class: "compact-btn compact-workspace",
    type: "button",
    title: `${wsName}${ro ? " (read-only)" : ""}${updateInd ? ` — ${updateInd.title}` : ""} — workspace menu`,
    "aria-label": `${wsName} workspace menu`,
    onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); toggleWorkspaceMenu(e.currentTarget); },
    onclick: (e) => { if (e.detail === 0) { e.preventDefault(); toggleWorkspaceMenu(e.currentTarget); } },
  }, wsIcon || el("span", { class: "mi" }, "folder"), updateInd ? el("span", { class: "compact-update-dot" }) : null);

  const panel = el("div", {
    class: "sidebar-hover-panel",
    "aria-label": "Sidebar",
    onclick: (e) => { if (e.target.closest?.("button")) closeSidebarOverlay(); },
  }, ...renderSidebarContent());

  return el("aside", { class: `sidebar sidebar-compact${state.sidebarOverlayOpen ? " overlay-open" : ""}`, "aria-label": "Compact sidebar" },
    el("div", { class: "compact-rail" },
      el("div", { class: "compact-top" },
        brandBtn,
        el("div", { class: "compact-group" }, searchBtn, newBtn, libraryBtn),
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

let reloadMenuEl = null;
let gitProgressDockEl = null;
function closeReloadMenu() {
  reloadMenuEl?.remove();
  reloadMenuEl = null;
}

function openReloadMenu(anchor) {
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
  const onDoc = (e) => { if (!menu.isConnected) { close(); return; } if (e.target.closest?.(".workspace-reload-menu, .workspace-reload-btn")) return; close(); };
  const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); close(); } };
  const icons = { reload: "refresh", sync: "sync", pull: "download", push: "upload", resolve: "warning", hosting: "settings", "enable-git": "add_link", "clone-git": "download" };
  const sync = gitSyncIndicator(state.gitStatus);
  if (sync) menu.append(el("div", { class: `workspace-reload-status ${sync.tone}` }, sync.title));
  for (const item of reloadMenuItems(state.gitStatus, APP_PLATFORM)) {
    menu.append(el("button", {
      class: "page-menu-item workspace-reload-item",
      type: "button",
      onclick: () => {
        close();
        if (item.id === "reload") { reload(); return; }
        if (item.id === "sync" || item.id === "pull" || item.id === "push") { triggerGitSync(item.id); return; }
        if (item.id === "resolve") { openGitConflictResolver(); return; }
        if (item.id === "hosting") { state.selection = { kind: "workspace" }; render(); return; }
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
    onclick: (e) => { e.preventDefault(); e.stopPropagation(); openReloadMenu(e.currentTarget); },
  },
    el("span", { class: "workspace-reload-glyph" }, "↻"),
    isGit ? el("span", { class: "sidebar-git-logo", title: "Git workspace", html: gitLogoSvg() }) : null,
    sync ? el("span", { class: `workspace-sync-badge ${sync.tone}`, title: sync.title, "aria-hidden": "true" }, sync.badge) : null,
  );
}

function renderSidebarContent() {
  const searchBtn = el("button", {
    class: "sidebar-icon-btn", title: `Search pages and databases (${formatShortcut("P", APP_PLATFORM)})`, "aria-label": "Search",
    onmousedown: (e) => { e.preventDefault(); openFuzzyFinder(); },
  }, el("span", { class: "mi" }, "search"));
  const reloadBtn = renderWorkspaceReloadButton();
  return [
    el("div", { class: "brand" }, brandSvg(), el("span", { class: "brand-name" }, "Baseless"), searchBtn, reloadBtn),
    el("div", { class: "sidebar-library-row" },
      el("div", { class: `sidebar-row${state.selection.kind === "library" ? " active" : ""}` },
        el("button", { class: "item", title: "Library — all pages and databases", onclick: () => openLibrary() },
          el("span", { class: "sidebar-icon-wrap" }, el("span", { class: "el-icon mi sidebar-icon sidebar-default-icon" }, "library_books")),
          el("span", { class: "item-label" }, "Library"),
        ),
      ),
    ),
    renderSidebarItems(),
    el("div", { class: "spacer" }),
    el("button", { class: "sidebar-customize-btn", title: "Customize sidebar", onmousedown: (e) => { e.preventDefault(); openCustomizeSidebarDialog(); } },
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
  const persistOrder = async (next) => {
    const r = await api.request("reorder_sections", { ids: next.map((s) => s.id) });
    if (!r.ok) { showToast(r.error); return; }
    await refreshWorkspaceMeta();
    refreshSidebarItems();
    draw();
  };
  const moveTo = async (from, to) => {
    const secs = state.meta.sections || [];
    if (to < 0 || to >= secs.length || from === to) return;
    await persistOrder(moveSection(secs, from, to));
  };
  let dragFrom = -1;
  const draw = () => {
    listEl.replaceChildren();
    const secs = state.meta.sections || [];
    if (secs.length === 0) listEl.append(el("div", { class: "switch-empty" }, "No custom sections yet."));
    secs.forEach((sec, idx) => {
      const row = el("div", {
        class: "customize-section-row",
        draggable: "true",
        ondragstart: (e) => { dragFrom = idx; e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", sec.id); } catch {} row.classList.add("dragging"); },
        ondragend: () => { dragFrom = -1; row.classList.remove("dragging"); listEl.querySelectorAll(".drag-over").forEach((x) => x.classList.remove("drag-over")); },
        ondragover: (e) => { if (dragFrom >= 0) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; row.classList.add("drag-over"); } },
        ondragleave: () => row.classList.remove("drag-over"),
        ondrop: (e) => { e.preventDefault(); row.classList.remove("drag-over"); const from = dragFrom; dragFrom = -1; if (from >= 0 && from !== idx) moveTo(from, idx); },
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
  nameInput.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); add(); } if (e.key === "Escape") close(); });
  const dialog = el("div", { class: "confirm-dialog customize-sidebar-dialog" },
    el("h3", {}, "Customize sidebar"),
    el("p", { class: "form-hint" }, "Create sections and drag pages or databases into them in the sidebar."),
    listEl,
    el("div", { class: "customize-add-row" }, nameInput, el("button", { class: "small-btn primary", onclick: add }, "Add section")),
    el("div", { class: "form-actions" }, el("button", { class: "small-btn", onclick: close }, "Done")),
  );
  draw();
  overlay.append(dialog);
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(); });
  document.body.append(overlay);
  nameInput.focus();
}

// Workspace popup menu (footer): Settings, Switch workspace, New workspace,
// Documentation. Also shows the workspace pretty name + read-only badge.
let workspaceMenuEl = null;

function closeWorkspaceMenu() {
  workspaceMenuEl?.remove();
  workspaceMenuEl = null;
}

function openUpdateSettings() {
  closeWorkspaceMenu();
  state.selection = { kind: "settings" };
  state.settingsTab = "about";
  render();
}

function renderSidebarUpdateDot() {
  const ind = updateIndicator(state.update);
  if (!ind) return null;
  return el("button", {
    class: `workspace-update-dot${ind.status === "downloading" ? " busy" : ""}`,
    type: "button",
    title: ind.title,
    "aria-label": ind.title,
    onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); },
    onclick: (e) => { e.preventDefault(); e.stopPropagation(); openUpdateSettings(); },
  });
}

function renderSidebarFoot() {
  const name = displayWorkspaceName(state.meta, state.root);
  const ro = workspaceReadonly();
  const iconEl = renderIconEl(state.meta.icon, state.meta.iconImage, { className: "workspace-icon", color: state.meta.iconColor });
  // One clickable row (icon + name) with a hover background; clicking anywhere
  // on it opens the workspace popup menu (the menu matches the row's width).
  return el("div", { class: "sidebar-foot" },
    el("button", {
      class: "workspace-btn workspace-row",
      type: "button",
      title: state.root || "",
      onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); toggleWorkspaceMenu(e.currentTarget); },
    },
      el("span", { class: "workspace-icon-wrap" }, iconEl || el("span", { class: "workspace-icon-empty" }, "▢")),
      el("span", { class: "workspace-btn-name" }, name),
      ro ? el("span", { class: "workspace-ro-badge", title: "Read-only workspace" }, "read-only") : null,
    ),
    renderSidebarUpdateDot(),
  );
}

function toggleWorkspaceMenu(anchor) {
  if (workspaceMenuEl) { closeWorkspaceMenu(); return; }
  const menu = el("div", { class: "page-menu workspace-menu" });
  const addItem = (item, onPick) => menu.append(el("button", {
    class: "page-menu-item",
    onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); closeWorkspaceMenu(); onPick(); },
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

async function runWorkspaceMenu(id) {
  if (id === "workspace") { state.selection = { kind: "workspace" }; render(); return; }
  if (id === "settings") { state.selection = { kind: "settings" }; render(); return; }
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
function ensureWorkspaceMigrations(info) {
  const warning = migrationWarning(info && info.migrations);
  if (!warning) return Promise.resolve(true);
  return new Promise((resolve) => {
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
      ? el("div", { class: "migration-list" }, ...warning.pending.map((m) =>
          el("div", { class: "migration-item" },
            el("div", { class: "migration-item-title" }, m.title),
            el("div", { class: "migration-item-meta" },
              `Database version ${m.version}${m.appVersion ? ` · introduced in ${m.appVersion}` : ""}${m.dataLossRisk ? " · may affect data" : ""}`),
            m.description ? el("div", { class: "migration-item-desc" }, m.description) : null,
          )))
      : null;
    const messageEl = el("div", { class: "migration-error" });
    const setMessage = (kind, text) => {
      messageEl.className = kind === "error" ? "migration-error" : kind === "success" ? "migration-success" : "migration-error";
      messageEl.textContent = text;
    };
    const quitBtn = el("button", { class: "small-btn", onclick: () => { api.quitApp?.(); } }, "Quit Baseless");
    const actions = el("div", { class: "confirm-actions migration-actions" }, quitBtn);
    let backupPath = null;
    let backupBtn = null, dryBtn = null, migrateBtn = null;
    const syncBusy = (busy) => {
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
        try { r = await api.backupWorkspace?.(); } catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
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
        try { r = await api.dryRunMigrations?.(); } catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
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
          try { r = await api.migrateWorkspace?.(); } catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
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

/** Adopt a workspace switch: refresh meta, gate migrations, re-ingest, reset tabs/selection. */
async function applyWorkspaceInfo(info) {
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
  const first = firstWorkspaceElement(state.elements, state.meta.sections);
  if (first) {
    state.tabs.push({ kind: first.kind, id: first.id, title: "" });
    state.activeTab = 0;
    pushHistory(first.kind, first.id);
    await loadElement(first.kind, first.id);
  }
  showToast(`Workspace: ${displayWorkspaceName(state.meta, state.root)}`);
  render();
}

/** Switch workspace dialog: recent workspaces (missing hidden, broken flagged)
 *  plus "Choose folder…". Clicking an entry opens it. */
let switchDialogEl = null;
function closeSwitchDialog() {
  switchDialogEl?.remove();
  switchDialogEl = null;
}

async function openSwitchWorkspaceDialog() {
  closeSwitchDialog();
  const overlay = el("div", { class: "confirm-overlay switch-overlay" });
  switchDialogEl = overlay;
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) closeSwitchDialog(); });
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
        el("button", { class: "switch-remove", title: "Remove from recents", onclick: async (e) => {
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
function promptText(title, label, initial = "") {
  return new Promise((resolve) => {
    const overlay = el("div", { class: "confirm-overlay" });
    const input = el("input", { class: "form-input", type: "text", value: initial });
    let done = false;
    const close = (v) => { if (done) return; done = true; overlay.remove(); resolve(v); };
    const dialog = el("div", { class: "confirm-dialog" },
      el("h3", {}, title),
      label ? el("label", { class: "form-label" }, label) : null,
      input,
      el("div", { class: "form-actions" },
        el("button", { class: "small-btn", onclick: () => close(null) }, "Cancel"),
        el("button", { class: "small-btn primary", onclick: () => close(input.value) }, "OK"),
      ),
    );
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); close(input.value); }
      if (e.key === "Escape") close(null);
    });
    overlay.append(dialog);
    overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(null); });
    document.body.append(overlay);
    input.focus(); input.select();
  });
}

// Built-in ("locked") page properties: always present, read-only from the
// editor; viewable in the hidden right-side properties panel.
const LOCKED_PROPERTIES = ["id", "title", "created_at", "updated_at", "created_by", "last_edited_by", "parent", "favorite", "full_width", "icon", "icon_image", "icon_color", "cover", "cover_pos", "order", "density", "font", "toc", "max_width", "locked", "section", "types", "prop_meta"];

// System properties that are so internal they aren't shown in the panel at all.
const HIDDEN_SYSTEM_PROPERTIES = ["full_width", "icon", "icon_image", "icon_color", "parent", "cover", "cover_pos", "order", "favorite", "density", "font", "toc", "max_width", "locked", "section", "types", "prop_meta"];

function lockedPropertyEntries(d) {
  const p = d.properties || {};
  return [
    ["id", d.id],
    ["created_at", p.created_at ?? "—"],
    ["updated_at", p.updated_at ?? "—"],
    ["created_by", p.created_by ?? "—"],
    ["last_edited_by", p.last_edited_by ?? "—"],
    ["favorite", p.favorite ? "true" : "false"],
  ].filter(([k]) => !HIDDEN_SYSTEM_PROPERTIES.includes(k));
}

// Monochrome lock icon (inline SVG, inherits currentColor).
const LOCK_SVG =
  '<svg viewBox="0 0 16 16" width="11" height="11" fill="currentColor" aria-hidden="true">' +
  '<path d="M5 7V5a3 3 0 0 1 6 0v2h.5A1.5 1.5 0 0 1 13 8.5v4A1.5 1.5 0 0 1 11.5 14h-7A1.5 1.5 0 0 1 3 12.5v-4A1.5 1.5 0 0 1 4.5 7H5zm1.5 0h3V5a1.5 1.5 0 0 0-3 0v2z"/></svg>';

function lockIcon() {
  const s = document.createElement("span");
  s.className = "lock-icon";
  s.title = "Locked property";
  s.innerHTML = LOCK_SVG;
  return s;
}

/** Right-side, hidden-by-default panel listing the locked page properties. */
/** Show/hide the right-side properties panel without re-rendering the main view. */
function togglePropsPanel() {
  const main = document.querySelector(".content-main");
  if (!main) { render(); return; }
  main.querySelector(":scope > .props-panel")?.remove();
  const panel = state.propsPanelOpen ? renderPropsPanel(state.selection) : null;
  if (panel) main.insertBefore(panel, main.querySelector(".main-row"));
}

function renderPropsPanel(sel) {
  if (sel.kind === "database") return sel.data ? renderDatabasePropsPanel(sel) : null;
  if (sel.kind !== "page" || !sel.data) return null;
  const d = sel.data;
  return el(
    "aside",
    { class: "props-panel" },
    el("div", { class: "props-panel-head" },
      el("span", {}, "Page properties"),
      el("button", {
        class: "props-panel-close",
        title: "Close",
        onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); state.propsPanelOpen = false; togglePropsPanel(); },
      }, "✕"),
    ),
    el("div", { class: "props-panel-body" },
      ...lockedPropertyEntries(d).map(([k, v]) =>
        el("div", { class: "prow" },
          el("div", { class: "prow-key" },
            lockIcon(),
            k,
          ),
          el("div", { class: "prow-val", title: String(v) }, String(v)),
        ),
      ),
    ),
  );
}

/** Right-side properties panel for a database page: the editable (non-system)
 *  database properties — name, icon, icon colour and cover. Internal fields
 *  (id, locked, favorite, density, font, toc, max_width, section, …) are
 *  system properties and are never listed. */
function renderDatabasePropsPanel(sel) {
  const d = sel.data;
  const ro = currentReadonly();
  const locked = !!d.locked;
  const entries = databasePropertyEntries(d);
  const save = async (patch) => {
    const p = editableDatabasePropsPatch(patch, locked);
    if (!p) return;
    let r;
    if (p.op === "rename") {
      r = await api.request("rename_element", { kind: "database", id: sel.id, title: p.value });
    } else if (p.op === "set_icon") {
      r = await api.request("set_icon", { kind: "database", id: sel.id, icon_color: p.icon_color });
    } else if (p.op === "set_cover") {
      r = await api.request("set_cover", { kind: "database", id: sel.id, cover: p.cover });
    }
    if (!r || !r.ok) { showToast(r?.error || "Could not update property"); return; }
    await loadElement("database", sel.id);
    await refresh();
    render();
  };
  const rowFor = (entry) => {
    let valueEl;
    if (entry.name === "name") {
      const inp = el("input", { class: "prop-input props-panel-input", type: "text", value: entry.value, placeholder: "Untitled database", disabled: ro ? "" : null });
      const commit = () => {
        const v = inp.value.trim();
        if (!v || v === (d.name || "")) { inp.value = d.name || ""; return; }
        save({ name: v });
      };
      inp.addEventListener("blur", commit);
      inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); inp.blur(); } if (e.key === "Escape") { inp.value = d.name || ""; inp.blur(); } });
      valueEl = inp;
    } else if (entry.name === "icon") {
      const shown = entry.value;
      valueEl = el("button", { class: "prop-select props-panel-btn", title: "Change icon", disabled: ro ? "" : null, onmousedown: (e) => {
        e.preventDefault(); e.stopPropagation();
        if (!ro) openIconPicker("database", sel.id, e.currentTarget);
      } }, shown ? shown.replace(/^material:/, "") : el("span", { class: "prop-placeholder" }, "Empty"));
    } else if (entry.name === "icon_color") {
      valueEl = el("button", { class: "prop-select props-panel-btn", title: "Change icon colour", disabled: ro ? "" : null, onmousedown: (e) => {
        e.preventDefault(); e.stopPropagation();
        if (ro) return;
        openPropsPanelColorPopover(e.currentTarget, entry.value, (c) => save({ icon_color: c }));
      } }, entry.value ? el("span", { class: `props-color-dot pill-color-${entry.value}` }) : el("span", { class: "prop-placeholder" }, "Default"));
      if (entry.value) valueEl.append(el("span", { class: "props-color-name" }, entry.value));
    } else if (entry.name === "cover") {
      valueEl = el("div", { class: "props-panel-cover" },
        entry.value
          ? renderCoverPreviewThumb(entry.value)
          : el("span", { class: "prop-placeholder" }, "None"),
        ro ? null : el("button", { class: "prop-edit-btn", title: "Change cover", onmousedown: (e) => {
          e.preventDefault(); e.stopPropagation();
          openCoverPopover(e.currentTarget, "database", sel.id, entry.value || null);
        } }, entry.value ? "Change" : "Add"),
      );
    }
    return el("div", { class: "prow prow-editable", "data-prop": entry.name },
      el("div", { class: "prow-key" }, el("span", { class: "props-panel-key" }, entry.label)),
      el("div", { class: "prow-val" }, valueEl),
    );
  };
  return el(
    "aside",
    { class: "props-panel" },
    el("div", { class: "props-panel-head" },
      el("span", {}, "Database properties"),
      el("button", {
        class: "props-panel-close",
        title: "Close",
        onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); state.propsPanelOpen = false; togglePropsPanel(); },
      }, "✕"),
    ),
    el("div", { class: "props-panel-body" },
      ...entries.map(rowFor),
      ro ? el("div", { class: "form-hint props-panel-locked" }, "Locked — properties are read-only") : null,
    ),
  );
}

/** Small colour swatch popover for the database icon colour property. */
function openPropsPanelColorPopover(anchor, cur, onPick) {
  closePropPopover();
  const pop = showPropPopover(anchor, [
    el("div", { class: "props-color-swatches" },
      ...["", ...HIGHLIGHT_COLORS].map((c) => el("button", {
        class: `props-color-swatch${cur === c ? " sel" : ""}`,
        title: c || "Default",
        onmousedown: (e) => { e.preventDefault(); closePropPopover(); onPick(c); },
      }, c ? el("span", { class: `props-color-dot pill-color-${c}` }) : el("span", { class: "props-color-none" }, "✕")))),
  ], { cls: "props-color-pop" });
  pop?.addEventListener("mousedown", (e) => e.stopPropagation());
}

function renderCoverPreviewThumb(cover) {
  if (coverKind(cover) === "gradient") return el("span", { class: "props-cover-thumb", style: `background:${coverGradient(cover)}` });
  return el("span", { class: "props-cover-thumb", style: `background-image:url('${String(cover).replace(/'/g, "%27")}')` });
}


/** Star toggle in the page / database header (upper right). */
async function toggleFavorite(kind, id) {
  const cur = state.elements.find((e) => e.kind === kind && e.id === id);
  const fav = !(cur && cur.favorite);
  const r = await api.request("set_favorite", { kind, id, favorite: fav });
  if (!r.ok) { console.warn(r.error); return; }
  await refresh();
  // Update the open element's data so the star reflects the new state at once.
  if (state.selection.kind === kind && state.selection.id === id && state.selection.data) {
    if (kind === "page") {
      const props = { ...(state.selection.data.properties || {}) };
      if (fav) props.favorite = true; else delete props.favorite;
      state.selection.data.properties = props;
    } else {
      state.selection.data.favorite = fav;
    }
  }
  // The sidebar's Favorites section (and its visibility) follows `state.elements`.
  refreshSidebarItems();
  rerenderMain();
}

/** Re-render just the sidebar item list (sections, favorites, tree). */
function refreshSidebarItems() {
  const items = document.querySelector(".sidebar .items");
  if (items) items.replaceWith(renderSidebarItems());
}

function favoriteStarButton(kind, id, favorite) {
  return el("button", {
    class: `small-btn fav-toggle${favorite ? " active" : ""}`,
    title: favorite ? "Remove from favorites" : "Add to favorites",
    onmousedown: (e) => { e.preventDefault(); toggleFavorite(kind, id); },
  }, favorite ? "★" : "☆");
}

// White monochrome icons for the page/database menu items (16px, currentColor).
const PAGE_ICONS = {
  layout: '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" aria-hidden="true"><path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11"/><circle cx="5.5" cy="4.5" r="1.4" fill="currentColor" stroke="none"/><circle cx="10" cy="8" r="1.4" fill="currentColor" stroke="none"/><circle cx="7" cy="11.5" r="1.4" fill="currentColor" stroke="none"/></svg>',
  lock: '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="7" width="9" height="6.5" rx="1.5"/><path d="M5.5 7V5.2a2.5 2.5 0 0 1 5 0V7"/></svg>',
  unlock: '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="7" width="9" height="6.5" rx="1.5"/><path d="M5.5 7V5.2a2.5 2.5 0 0 1 5 0"/></svg>',
  image: '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="3" width="11" height="10" rx="1.6"/><circle cx="6" cy="6.5" r="1.1" fill="currentColor" stroke="none"/><path d="m2.8 11.5 3.2-3 2.5 2.2 2-1.8 2.7 2.4"/></svg>',
  coverOff: '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="3" width="11" height="10" rx="1.6"/><path d="m6.5 6.5 3 3m0-3-3 3"/></svg>',
  panel: '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3" width="12" height="10" rx="1.6"/><path d="M9.5 3v10"/></svg>',
  clean: '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 13h10M4.5 13 9.8 4l1.8 1.1L6.3 13M11.6 2.2l.4 1.2 1.2.4-1.2.4-.4 1.2-.4-1.2-1.2-.4 1.2-.4z"/></svg>',
  openFile: '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 2.5h4.5V7M13.5 2.5 7.5 8.5M12 9.5v3a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5.5a1 1 0 0 1 1-1h3"/></svg>',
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
};

function renderPageMenu() {
  document.querySelectorAll(".page-menu").forEach((n) => n.remove());
  if (!state.pageMenu) return;
  const { x, y } = state.pageMenu;
  const kind = state.pageMenu.kind || "page";
  const id = state.pageMenu.id || state.selection.id;
  const menu = el("div", { class: "page-menu", style: `left:${x}px; top:${y}px` });
  const iconEl = (svg) => {
    const s = el("span", { class: "page-menu-icon" });
    if (svg) s.innerHTML = svg;
    return s;
  };
  const item = (label, onClick, checked, disabled, extra, icon) => {
    // No reserved check column: the icon (or text) starts at the menu's left
    // padding; a check mark is only rendered on the active option.
    const children = [];
    if (checked) children.push(el("span", { class: "page-menu-check" }, "✓"));
    if (icon) children.push(iconEl(icon));
    children.push(el("span", { class: "page-menu-label" }, label));
    return el("button", {
      class: `page-menu-item${disabled ? " disabled" : ""}${extra ? " " + extra : ""}`,
      onmousedown: (e) => { e.preventDefault(); if (disabled) return; onClick(); },
    }, ...children);
  };
  const sel = state.selection;
  const onCurrent = sel.kind === kind && sel.id === id && sel.data;
  const cover = kind === "page" ? sel.data?.properties?.cover : (sel.data?.cover ?? state.elements.find((e) => e.kind === "database" && e.id === id)?.cover);
  const elCfg = state.elements.find((e) => e.kind === kind && e.id === id);
  const isLocked = !!(onCurrent ? isElementLocked(sel.data) : elCfg && isElementLocked(elCfg));
  const lockItem = item(isLocked ? (kind === "page" ? "Unlock page" : "Unlock database") : (kind === "page" ? "Lock page" : "Lock database"), () => {
    closePageMenu();
    toggleLocked(kind, id, !isLocked);
  }, isLocked, false, null, isLocked ? PAGE_ICONS.unlock : PAGE_ICONS.lock);
  const revisionActive = !!(state.revision && state.revision.kind === kind && state.revision.id === id);
  const historyItem = state.gitStatus && state.gitStatus.repo && onCurrent ? item(revisionActive ? "Exit revision history" : "Revision history", () => {
    closePageMenu();
    if (revisionActive) exitRevisionMode(); else openRevisionMode(kind, id);
  }, false, false, null, PAGE_ICONS.history) : null;
  // View / layout options (density, font, TOC — and full width for pages) live
  // in a "Layout" submenu.
  const viewNow = onCurrent ? viewOptionsOf(sel.data, kind) : normalizeViewOptions(elCfg?.view || {});
  const fullWidthNow = !!(onCurrent && kind === "page" && sel.data.properties && sel.data.properties.full_width);
  const maxWidthNow = viewNow.maxWidth ?? null;
  const openMaxWidthDialog = () => {
    closePageMenu();
    const overlay = el("div", { class: "confirm-overlay" });
    const close = () => overlay.remove();
    const input = el("input", { class: "form-input", type: "text", inputmode: "numeric", placeholder: kind === "page" ? "e.g. 1200" : "e.g. 1400", value: maxWidthNow != null ? String(maxWidthNow) : "" });
    const warning = el("div", { class: "form-warning", role: "alert" });
    const hint = el("div", { class: "form-hint" }, `Width in pixels, minimum ${MAX_WIDTH_MIN}px. ${kind === "page" ? "Leave empty for the default narrow width." : "Leave empty for full width."}`);
    let valid = true;
    const applyBtn = el("button", { class: "small-btn primary", onclick: () => { if (!valid) return; apply(); } }, "Apply");
    const validate = () => {
      const res = validateMaxWidth(input.value);
      valid = res.ok;
      warning.textContent = res.ok ? "" : (res.error || "Invalid width");
      input.classList.toggle("invalid", !res.ok);
      if (res.ok) applyBtn.removeAttribute("disabled"); else applyBtn.setAttribute("disabled", "");
      return res;
    };
    const apply = async () => {
      const res = validateMaxWidth(input.value);
      if (!res.ok) { validate(); return; }
      const value = res.value;
      close();
      // Turning on a custom max width on a "Full width" page disables full width.
      if (kind === "page" && value != null && fullWidthNow) await toggleFullWidth(id);
      await applyViewOption(kind, id, { max_width: value });
    };
    overlay.append(el("div", { class: "confirm-dialog" },
      el("h3", {}, "Max width"),
      input, warning, hint,
      el("div", { class: "form-actions" },
        el("button", { class: "small-btn", onclick: async () => { close(); if (maxWidthNow != null) await applyViewOption(kind, id, { max_width: null }); } }, "Default"),
        el("button", { class: "small-btn", onclick: close }, "Cancel"),
        applyBtn,
      ),
    ));
    input.addEventListener("input", validate);
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); if (valid) apply(); else validate(); } if (e.key === "Escape") close(); });
    overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(); });
    document.body.append(overlay);
    validate();
    input.focus(); input.select();
  };
  const submenuSide = { side: "right" };
  const renderRowLimitSubmenu = () => {
    if (state.pageMenu?.submenu !== "rowlimit" || kind !== "database") return;
    const sub = el("div", { class: "page-menu page-submenu" });
    const closeBoth = (fn) => { closePageMenu(); fn(); };
    const custom = rowLimitNow != null && ![50, 200].includes(rowLimitNow);
    sub.append(
      ...[50, 200].map((n) => item(`${n} rows`, () => closeBoth(() => applyRowLimit(n)), rowLimitNow === n, false, null)),
      item("Unlimited", () => closeBoth(() => applyRowLimit(null)), rowLimitNow == null, false, null),
      el("div", { class: "menu-sep" }),
      item(custom ? `Custom… (${rowLimitNow})` : "Custom…", () => { closePageMenu(); openRowLimitDialog(); }, false, false, null),
    );
    document.body.append(sub);
    const mr = menu.getBoundingClientRect();
    const sr = sub.getBoundingClientRect();
    let sx = mr.right + 4, sy = mr.top;
    if (sx + sr.width > window.innerWidth - 8) sx = Math.max(8, mr.left - sr.width - 4);
    if (sy + sr.height > window.innerHeight - 8) sy = Math.max(8, window.innerHeight - sr.height - 8);
    sub.style.left = `${Math.round(sx)}px`;
    sub.style.top = `${Math.round(sy)}px`;
  };
  const renderLayoutSubmenu = () => {
    if (state.pageMenu?.submenu !== "layout") return;
    const sub = el("div", { class: "page-menu page-submenu" });
    const closeBoth = (fn) => { closePageMenu(); fn(); };
    sub.append(
      el("div", { class: "menu-label" }, "Density"),
      ...DENSITIES.map((d) => item(d.label, () => closeBoth(() => applyViewOption(kind, id, { density: d.value })), viewNow.density === d.value, false, null,
        d.value === "compact" ? PAGE_ICONS.densityCompact : d.value === "comfy" ? PAGE_ICONS.densityComfy : PAGE_ICONS.densityNormal)),
      el("div", { class: "menu-label" }, "Font"),
      ...FONTS.map((f) => item(f.label, () => closeBoth(() => applyViewOption(kind, id, { font: f.value })), viewNow.font === f.value, false, null, PAGE_ICONS.font)),
      // Databases are always full width: no max width, full width toggle or
      // table of contents for them (those are page layout options).
      ...(kind === "page" ? [
        el("div", { class: "menu-sep" }),
        item(maxWidthNow != null ? `Max width: ${maxWidthNow}px` : "Max width…", () => openMaxWidthDialog(), maxWidthNow != null, false, null, PAGE_ICONS.maxWidth),
        item("Full width", () => closeBoth(() => toggleFullWidth(id)), fullWidthNow, false, null, PAGE_ICONS.fullWidth),
        item("Show table of contents", () => closeBoth(() => applyViewOption(kind, id, { toc: !viewNow.toc })), viewNow.toc, false, null, PAGE_ICONS.toc),
      ] : []),
    );
    document.body.append(sub);
    const mr = menu.getBoundingClientRect();
    const sr = sub.getBoundingClientRect();
    let sx = mr.right + 4, sy = mr.top;
    if (sx + sr.width > window.innerWidth - 8) {
      sx = Math.max(8, mr.left - sr.width - 4);
      submenuSide.side = "left";
    } else {
      submenuSide.side = "right";
    }
    if (sy + sr.height > window.innerHeight - 8) sy = Math.max(8, window.innerHeight - sr.height - 8);
    sub.style.left = `${Math.round(sx)}px`;
    sub.style.top = `${Math.round(sy)}px`;
    const chev = menu.querySelector(".page-menu-chevron");
    if (chev) chev.textContent = submenuSide.side === "left" ? "‹" : "›";
  };
  const layoutItem = item("Layout", () => {
    state.pageMenu.submenu = state.pageMenu.submenu === "layout" ? null : "layout";
    renderPageMenu();
  }, false, false, "has-submenu", PAGE_ICONS.layout);
  layoutItem.append(el("span", { class: "page-menu-chevron" }, state.pageMenu.submenu === "layout" ? "‹" : "›"));
  // Row limit submenu (databases only): 50 / 200 / Unlimited / Custom…
  const rowLimitNow = viewNow.rowLimit ?? null;
  const openRowLimitDialog = () => {
    const overlay = el("div", { class: "confirm-overlay" });
    const close = () => overlay.remove();
    const input = el("input", { class: "confirm-input", type: "number", min: "1", step: "1", placeholder: "e.g. 100", value: rowLimitNow != null ? String(rowLimitNow) : "" });
    const warning = el("div", { class: "form-warning", role: "alert" });
    const apply = async () => {
      const text = input.value.trim();
      const n = Number(text);
      if (!text || !Number.isInteger(n) || n <= 0) { warning.textContent = "Enter a positive whole number (or choose Unlimited)."; return; }
      close();
      await applyViewOption(kind, id, { row_limit: n });
      delete state.tablePage[id];
      await reloadTableData(id);
    };
    overlay.append(el("div", { class: "confirm-dialog" },
      el("h3", {}, "Row limit"),
      input, warning,
      el("div", { class: "form-hint" }, "How many rows the table loads at a time. More can always be loaded with Load more — the data itself is unchanged."),
      el("div", { class: "form-actions" },
        el("button", { class: "small-btn", onclick: close }, "Cancel"),
        el("button", { class: "small-btn primary-btn", onclick: apply }, "Apply"),
      ),
    ));
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); apply(); } if (e.key === "Escape") { e.preventDefault(); close(); } });
    overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(); });
    document.body.append(overlay);
    input.focus(); input.select();
  };
  const applyRowLimit = async (value) => {
    closePageMenu();
    await applyViewOption(kind, id, { row_limit: value });
    delete state.tablePage[id];
    await reloadTableData(id);
  };
  let rowLimitItem = null;
  if (kind === "database") {
    rowLimitItem = item("Row limit", () => {
      state.pageMenu.submenu = state.pageMenu.submenu === "rowlimit" ? null : "rowlimit";
      renderPageMenu();
    }, false, false, "has-submenu", PAGE_ICONS.rows);
    rowLimitItem.append(el("span", { class: "page-menu-chevron" }, state.pageMenu.submenu === "rowlimit" ? "‹" : "›"));
  }
  if (kind === "page" && onCurrent) {
    const hist = pageHistories.get(id);
    // Undo / redo as icon buttons in the top row (white monochrome svgs).
    const iconBtn = (title, disabled, svg, fn) => {
      const b = el("button", {
        class: `page-menu-icon-btn${disabled ? " disabled" : ""}`,
        title,
        "aria-label": title,
        onmousedown: (e) => { e.preventDefault(); if (disabled) return; closePageMenu(); fn(); },
      }, iconEl(svg));
      return b;
    };
    const undoIcon = '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.5 2.5 7 6 10.5"/><path d="M2.5 7h6.8a3.7 3.7 0 0 1 0 7.4H6.5"/></svg>';
    const redoIcon = '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3.5 13.5 7 10 10.5"/><path d="M13.5 7H6.7a3.7 3.7 0 0 0 0 7.4h2.8"/></svg>';
    menu.append(
      el("div", { class: "page-menu-icons" },
        iconBtn(`Undo (${formatShortcut("Z", APP_PLATFORM)})`, !(hist && hist.canUndo()), undoIcon, () => undoPage(id)),
        iconBtn(`Redo (${formatShortcut("Shift+Z", APP_PLATFORM)})`, !(hist && hist.canRedo()), redoIcon, () => redoPage(id)),
      ),
      el("div", { class: "menu-sep" }),
      layoutItem,
      lockItem,
      ...(historyItem ? [historyItem, el("div", { class: "menu-sep" })] : []),
      ...(historyItem ? [] : [el("div", { class: "menu-sep" })]),
      cover ? item("Change cover", () => { const r = menu.getBoundingClientRect(); closePageMenu(); openCoverPopover({ getBoundingClientRect: () => r }, kind, id, cover, "upload"); }, false, false, null, PAGE_ICONS.image) : "",
      cover ? item("Remove cover", () => { closePageMenu(); setViewCover(kind, id, null); }, false, false, null, PAGE_ICONS.coverOff) : "",
      cover ? el("div", { class: "menu-sep" }) : "",
      item(state.propsPanelOpen ? "Hide properties panel" : "Show properties panel", () => {
        closePageMenu();
        state.propsPanelOpen = !state.propsPanelOpen;
        togglePropsPanel();
      }, state.propsPanelOpen, false, null, PAGE_ICONS.panel),
      el("div", { class: "menu-sep" }),
      item("Clean unused assets", async () => {
        closePageMenu();
        const r = await api.request("clean_orphaned_assets", {});
        if (!r.ok) { showToast(`Clean failed: ${r.error}`); return; }
        const n = (r.result?.removed || []).length;
        showToast(n ? `Removed ${n} unused asset${n === 1 ? "" : "s"}` : "No unused assets");
      }, false, false, null, PAGE_ICONS.clean),
      item("Open file in default app", () => {
        closePageMenu();
        if (!sel.data.path) return;
        const rel = ["docs", sel.data.path].join("/");
        api.openPath(rel).then((r) => {
          if (r && !r.ok) showToast(`Couldn't open file: ${r.error || "unknown error"}`);
        }).catch((err) => showToast(`Couldn't open file: ${err?.message || err}`));
      }, false, false, null, PAGE_ICONS.openFile),
    );
  } else if (kind === "database") {
    menu.append(
      layoutItem,
      rowLimitItem,
      lockItem,
      ...(historyItem ? [historyItem, el("div", { class: "menu-sep" })] : []),
      ...(historyItem ? [] : [el("div", { class: "menu-sep" })]),
      cover ? item("Change cover", () => { const r = menu.getBoundingClientRect(); closePageMenu(); openCoverPopover({ getBoundingClientRect: () => r }, kind, id, cover, "upload"); }, false, false, null, PAGE_ICONS.image) : "",
      cover ? item("Remove cover", () => { closePageMenu(); setViewCover(kind, id, null); }, false, false, null, PAGE_ICONS.coverOff) : "",
      cover ? el("div", { class: "menu-sep" }) : "",
      item(state.propsPanelOpen ? "Hide properties panel" : "Show properties panel", () => {
        closePageMenu();
        state.propsPanelOpen = !state.propsPanelOpen;
        togglePropsPanel();
      }, state.propsPanelOpen, false, null, PAGE_ICONS.panel),
      el("div", { class: "menu-sep" }),
      item("Clean unused assets", async () => {
        closePageMenu();
        const r = await api.request("clean_orphaned_assets", {});
        if (!r.ok) { showToast(`Clean failed: ${r.error}`); return; }
        const n = (r.result?.removed || []).length;
        showToast(n ? `Removed ${n} unused asset${n === 1 ? "" : "s"}` : "No unused assets");
      }, false, false, null, PAGE_ICONS.clean),
    );
  }
  document.body.append(menu);
  requestAnimationFrame(() => {
    const r = menu.getBoundingClientRect();
    if (r.right > window.innerWidth - 8) menu.style.left = `${Math.max(8, window.innerWidth - r.width - 8)}px`;
    if (r.bottom > window.innerHeight - 8) menu.style.top = `${Math.max(8, window.innerHeight - r.height - 8)}px`;
    renderLayoutSubmenu();
    renderRowLimitSubmenu();
  });
}

function closePageMenu() {
  state.pageMenu = null;
  document.querySelectorAll(".page-menu").forEach((n) => n.remove());
}

let lastEditorBlocksKey = "";

// ---- Inline markdown <-> DOM (mirrors core/src/blocks.rs inline_tokens) ----
function escapeHtml(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Render inline markdown (bold/italic/underline/code) into safe HTML. */
const HIGHLIGHT_COLORS = ["yellow", "orange", "red", "pink", "purple", "blue", "cyan", "green", "gray", "brown"];

/** Render a page reference chip (icon + title of the target page) as HTML. */
function renderPageRefHtml(id) {
  const target = state.elements.find((e) => e.id === id);
  const title = target ? (target.title || id) : id;
  const iconHtml = target
    ? target.icon_image
      ? `<img class="page-ref-icon" src="${escapeHtml(attachmentUrl(target.icon_image))}" alt="">`
      : target.icon
        ? `<span class="page-ref-icon">${escapeHtml(target.icon)}</span>`
        : `<span class="page-ref-icon page-ref-nicon">□</span>`
    : `<span class="page-ref-icon page-ref-nicon">□</span>`;
  return `<span class="page-ref" data-page-ref="${escapeHtml(id)}" contenteditable="false">${iconHtml}<span class="page-ref-title">${escapeHtml(title)}</span></span>`;
}

function renderInlineHtml(text) {
  // Copied app links (`baseless://page/<id>` / `baseless://database/<id>`) are
  // page references: convert them before tokenizing so they render as chips.
  const src = convertBaselessLinks(text);
  // Recursive tokenizer (mirrors core/src/blocks.rs inline_tokens): wrappers
  // recurse into their inner text and combine flags on the produced tokens,
  // so nested formats (bold+underline, highlight+bold, ...) work.
  const tokens = [];
  tokenizeInline(src, tokens);
  return tokens.map((t) => {
    let html = escapeHtml(t.text);
    if (t.code) return `<code>${html}</code>`;
    if (t.pageRef) return renderPageRefHtml(t.pageRef);
    if (t.link && /^baseless:\/\/(?:page|database)\//.test(t.link)) {
      const id = t.link.replace(/^baseless:\/\/(?:page|database)\//, "");
      return renderPageRefHtml(id);
    }
    if (t.link) html = `<a href="${escapeHtml(t.link)}" target="_blank" rel="noopener">${html}</a>`;
    if (t.strike) html = `<s>${html}</s>`;
    if (t.highlight) html = `<mark data-color="${t.highlight}" class="hl-${t.highlight}">${html}</mark>`;
    if (t.color) html = `<span data-color="${t.color}" class="fg-${t.color}">${html}</span>`;
    if (t.underline) html = `<u>${html}</u>`;
    if (t.italic) html = `<em>${html}</em>`;
    if (t.bold) html = `<strong>${html}</strong>`;
    return html;
  }).join("");
}

/** Tokenize inline markdown into an array of tokens. */
function inlineTokens(text) {
  const out = [];
  tokenizeInline(text, out);
  return out;
}

/** Serialize inline tokens back to markdown (inverse of tokenizeInline). */
function tokensToMarkdown(tokens) {
  return tokens.map((t) => {
    if (t.code) return "`" + t.text + "`";
    if (t.pageRef) return "[[" + t.pageRef + "]]";
    let s = t.text;
    if (t.strike) s = `~~${s}~~`;
    if (t.highlight) s = `<mark data-color="${t.highlight}">${s}</mark>`;
    if (t.color) s = `<span data-color="${t.color}">${s}</span>`;
    if (t.underline) s = `<u>${s}</u>`;
    if (t.italic) s = `*${s}*`;
    if (t.bold) s = `**${s}**`;
    if (t.link) s = `[${s}](${t.link})`;
    return s;
  }).join("");
}

/** Plain (unformatted) text of a markdown inline string. */
function plainTextOfMarkdown(md) {
  return inlineTokens(md).map((t) => t.text).join("");
}

function tokenizeInline(text, tokens) {
  let plain = "";
  const pushPlain = () => { if (plain) { tokens.push({ text: plain }); plain = ""; } };
  // Recurse into inner, then apply `apply` to the tokens it produced.
  const nested = (inner, apply) => {
    const start = tokens.length;
    tokenizeInline(inner, tokens);
    for (let k = start; k < tokens.length; k++) apply(tokens[k]);
  };
  let i = 0;
  while (i < text.length) {
    const rest = text.slice(i);
    if (rest[0] === "`") {
      const end = rest.indexOf("`", 1);
      if (end > 1) { pushPlain(); tokens.push({ text: rest.slice(1, end), code: true }); i += end + 1; continue; }
    }
    if (rest.startsWith("<u>")) {
      const end = rest.indexOf("</u>", 3);
      if (end > 3) { pushPlain(); nested(rest.slice(3, end), (t) => { t.underline = true; }); i += end + 4; continue; }
    }
    if (rest.startsWith("<mark data-color=\"")) {
      const afterPrefix = rest.slice("<mark data-color=\"".length);
      const q = afterPrefix.indexOf("\"");
      if (q > 0 && afterPrefix.slice(q, q + 2) === "\">") {
        const color = afterPrefix.slice(0, q);
        const innerStart = "<mark data-color=\"".length + q + 2;
        const end = rest.indexOf("</mark>", innerStart);
        if (end > innerStart) {
          pushPlain();
          const c = HIGHLIGHT_COLORS.includes(color) ? color : "yellow";
          nested(rest.slice(innerStart, end), (t) => { t.highlight = c; });
          i += end + 7;
          continue;
        }
      }
    }
    if (rest.startsWith("<span data-color=\"")) {
      const afterPrefix = rest.slice("<span data-color=\"".length);
      const q = afterPrefix.indexOf("\"");
      if (q > 0 && afterPrefix.slice(q, q + 2) === "\">") {
        const color = afterPrefix.slice(0, q);
        const innerStart = "<span data-color=\"".length + q + 2;
        const end = rest.indexOf("</span>", innerStart);
        if (end > innerStart) {
          pushPlain();
          const c = HIGHLIGHT_COLORS.includes(color) ? color : "yellow";
          nested(rest.slice(innerStart, end), (t) => { t.color = c; });
          i += end + 7;
          continue;
        }
      }
    }
    if (rest.startsWith("~~")) {
      const end = rest.indexOf("~~", 2);
      if (end > 2) { pushPlain(); nested(rest.slice(2, end), (t) => { t.strike = true; }); i += end + 2; continue; }
    }
    if (rest.startsWith("[[")) {
      const end = rest.indexOf("]]", 2);
      if (end > 2) {
        const id = rest.slice(2, end);
        if (/^[A-Za-z0-9_-]+$/.test(id)) {
          pushPlain(); tokens.push({ text: id, pageRef: id }); i += end + 2; continue;
        }
      }
    }
    if (rest[0] === "[") {
      const close = rest.indexOf("](");
      if (close > 1) {
        const urlEnd = rest.indexOf(")", close + 2);
        if (urlEnd > close + 2) {
          const t = rest.slice(1, close);
          const url = rest.slice(close + 2, urlEnd);
          if (t && url && !url.includes(" ")) {
            pushPlain(); nested(t, (tok) => { tok.link = url; }); i += urlEnd + 1; continue;
          }
        }
      }
    }
    if (rest.startsWith("***")) {
      const end = rest.indexOf("***", 3);
      if (end > 3) { pushPlain(); nested(rest.slice(3, end), (t) => { t.bold = true; t.italic = true; }); i += end + 3; continue; }
    }
    if (rest.startsWith("**")) {
      const end = rest.indexOf("**", 2);
      if (end > 2) { pushPlain(); nested(rest.slice(2, end), (t) => { t.bold = true; }); i += end + 2; continue; }
    }
    if (rest[0] === "*" && !rest.startsWith("**")) {
      const end = rest.indexOf("*", 1);
      if (end > 1) { pushPlain(); nested(rest.slice(1, end), (t) => { t.italic = true; }); i += end + 1; continue; }
    }
    plain += rest[0];
    i++;
  }
  pushPlain();
}

/** Serialize an editable DOM back to markdown inline source (inverse of renderInlineHtml). */
function domToMarkdown(root) {
  let out = "";
  for (const node of root.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) {
      out += node.textContent;
      continue;
    }
    if (node.nodeName === "BR") { out += "\n"; continue; }
    const inner = domToMarkdown(node);
    // Empty formatting wrappers (e.g. left behind by a cloned range boundary)
    // must not emit `****` / `* *` markers.
    const isEmptyWrapper = inner === "" && ["STRONG", "B", "EM", "I", "U", "CODE", "S", "STRIKE", "DEL", "MARK", "A"].includes(node.nodeName);
    if (isEmptyWrapper) continue;
    switch (node.nodeName) {
      case "STRONG": case "B": out += `**${inner}**`; break;
      case "EM": case "I": out += `*${inner}*`; break;
      case "U": out += `<u>${inner}</u>`; break;
      case "CODE": out += `\`${inner}\``; break;
      case "S": case "STRIKE": case "DEL": out += `~~${inner}~~`; break;
      case "MARK": {
        const color = HIGHLIGHT_COLORS.includes(node.getAttribute("data-color")) ? node.getAttribute("data-color") : "yellow";
        out += `<mark data-color="${color}">${inner}</mark>`;
        break;
      }
      case "A": {
        const href = node.getAttribute("href") || "";
        out += `[${inner}](${href})`;
        break;
      }
      case "SPAN": {
        const pageRef = node.getAttribute("data-page-ref");
        if (pageRef) {
          // Page reference chip: the markdown is just the id, title/icon are resolved at render.
          out += `[[${pageRef}]]`;
          break;
        }
        const dataColor = node.getAttribute("data-color");
        if (dataColor) {
          // Text color span (the same 10-color palette as highlight).
          if (inner === "") break;
          const color = HIGHLIGHT_COLORS.includes(dataColor) ? dataColor : "yellow";
          out += `<span data-color="${color}">${inner}</span>`;
          break;
        }
        // execCommand / styleWithCSS can produce spans with inline styles.
        const st = node.style || {};
        let s = inner;
        if (st.fontWeight === "bold" || st.fontWeight === "700") s = `**${s}**`;
        if (st.fontStyle === "italic") s = `*${s}*`;
        if (st.textDecoration && st.textDecoration.includes("underline")) s = `<u>${s}</u>`;
        if (st.textDecoration && st.textDecoration.includes("line-through")) s = `~~${s}~~`;
        out += s;
        break;
      }
      default: out += inner;
    }
  }
  return out;
}

/** Markdown input rule mirroring core/src/blocks.rs markdown_input_rule. */
function markdownInputRule(text) {
  if (text.length >= 3 && /^-+$/.test(text)) return { type: "divider", text: "", checked: false };
  if (text === "```" || text === "~~~") return { type: "code", text: "", checked: false };
  for (const [prefix, type] of [["#### ", "h4"], ["### ", "h3"], ["## ", "h2"], ["# ", "h1"]]) {
    if (text.startsWith(prefix)) return { type, text: text.slice(prefix.length), checked: false };
  }
  const todo = todoInputRule(text);
  if (todo) return { type: "todo", text: todo.text, checked: todo.checked };
  if (text.startsWith("> ")) return { type: "quote", text: text.slice(2), checked: false };
  if (text.startsWith("- ") || text.startsWith("* ")) return { type: "bullet", text: text.slice(2), checked: false };
  const m = /^\d+[.)] /.exec(text);
  if (m) return { type: "numbered", text: text.slice(m[0].length), checked: false };
  return null;
}

// ---- Icons: emoji picker or image (upload / drag-drop) for pages & databases ----
const EMOJI_SET = [
  "😀","😃","😄","😁","😆","😅","🤣","😂","🙂","🙃","😉","😊","😇","🥰","😍","🤩","😘","😗","😚","😙",
  "😋","😛","😜","🤪","😝","🤑","🤗","🤭","🤫","🤔","🤐","🤨","😐","😑","😶","😏","😒","🙄","😬","🤥",
  "😌","😔","😪","🤤","😴","😷","🤒","🤕","🤢","🤮","🥵","🥶","🥴","😵","🤯","🤠","🥳","😎","🤓","🧐",
  "😕","😟","🙁","😮","😯","😲","😳","🥺","😦","😧","😨","😰","😥","😢","😭","😱","😖","😣","😞","😓",
  "😩","😫","🥱","😤","😡","😠","🤬","😈","👿","💀","💩","🤡","👹","👺","👻","👽","👾","🤖","😺","😸",
  "😹","😻","😼","😽","🙀","😿","😾","🙈","🙉","🙊","💋","💌","💘","💝","💖","💗","💓","💞","💕","💟",
  "❤️","🧡","💛","💚","💙","💜","🖤","🤍","🤎","💔","❣️","💕","💯","💢","💥","💫","💦","💨","💬","🗯️",
  "👍","👎","👌","✌️","🤞","🤟","🤘","🤙","👈","👉","👆","👇","☝️","✋","🤚","🖐️","🖖","👋","🤝","🙏",
  "💪","🦾","🦿","🦵","🦶","👂","🦻","👃","🧠","🦷","🦴","👀","👁️","👅","👄","👶","🧒","👦","👧","🧑",
  "👨","👩","🧓","👴","👵","🙍","🙎","🙅","🙆","💁","🙋","🧏","🙇","🤦","🤷","👮","🕵️","💂","🥷","👷",
  "🤴","👸","👳","👲","🧕","🤵","👰","🤰","🤱","👼","🎅","🤶","🎄","🎁","🎂","🎈","🎉","🎊","🎋","🎍",
  "🎎","🎏","🎐","🎑","🧧","🎀","🎗️","🎟️","🎫","🎖️","🏆","🏅","🥇","🥈","🥉","⚽","🏀","🏈","⚾","🥎",
  "🎾","🏐","🏉","🥏","🎱","🪀","🏓","🏸","🏒","🏑","🥍","🏏","🥅","⛳","🪁","🏹","🎣","🤿","🥊","🥋",
  "🎽","🛹","🛼","🛷","⛸️","🥌","🎿","⛷️","🏂","🏋️","🤼","🤸","🤺","🤾","🏌️","🏇","🧘","🏄","🏊","🤽",
  "🚣","🧗","🚵","🚴","🏆","🎪","🎭","🖼️","🎨","🎬","🎤","🎧","🎼","🎹","🥁","🎷","🎺","🎸","🪕","🎻",
  "🎲","♟️","🎯","🎳","🎮","🎰","🧩","🚀","🛸","🚁","🛰️","🚂","🚗","🚕","🚙","🚌","🚎","🏎️","🚓","🚑",
  "🚒","🚐","🛻","🚚","🚛","🚜","🦯","🦺","🧰","🧲","⚙️","🗜️","🔧","🔨","🛠️","⚒️","🔩","🔗","📎","📌",
  "📍","✂️","🗑️","🖊️","🖋️","✒️","📝","✏️","📚","📖","📕","📗","📘","📙","📓","📔","📒","📃","📄","📑",
  "📊","📈","📉","🗂️","📁","📂","🗃️","🗄️","📋","📅","📆","🗓️","📇","📌","📎","📏","📐","📌","🔖","🏷️",
  "💰","💴","💵","💶","💷","💸","💳","🧾","💎","⚖️","🔑","🗝️","🚪","🪑","🛋️","🛏️","🖥️","💻","⌨️","🖱️",
  "📱","📲","💾","💿","📀","🎥","📷","📸","📹","📼","🔍","🔎","🔬","🔭","📡","💡","🔦","🏮","🪔","📔",
  "⏰","⌛","⏳","📅","🔔","🔕","🔊","🔉","🔈","📢","📣","📯","🔔","🎵","🎶","✅","❌","❎","❓","❔",
  "❗","❕","⚠️","🚫","⛔","🚷","🚯","🔞","🔒","🔓","🔐","🔃","🔄","🔁","🔀","↩️","↪️","🔙","🔚","🔛",
  "🌍","🌎","🌏","🌐","🗺️","🧭","🏔️","⛰️","🌋","🗻","🏕️","🏖️","🏜️","🏝️","🏟️","🏛️","🏗️","🏘️","🏚️","🏠",
  "🏡","🏢","🏣","🏤","🏥","🏦","🏨","🏩","🏪","🏫","🏬","🏭","🏯","🏰","💒","🗼","🗽","⛪","🕌","🛕",
  "🕍","⛩️","🕋","⛲","⛺","🌁","🌃","🏙️","🌄","🌅","🌆","🌇","🌉","♨️","🎠","🛝","🎡","🎢","💈","🎪",
  "🌱","🌲","🌳","🌴","🌵","🌾","🌿","☘️","🍀","🎍","🎋","🍃","🍂","🍁","🍄","🐚","🌰","🍞","🥐","🥖",
  "🥨","🧀","🥚","🍳","🧈","🥞","🧇","🥓","🥩","🍗","🍖","🦴","🌭","🍔","🍟","🍕","🥪","🥙","🧆","🌮",
  "🌯","🥗","🥘","🍝","🍜","🍲","🍛","🍣","🍱","🥟","🦪","🍤","🍙","🍚","🍘","🍥","🥠","🥮","🍢","🍡",
  "🍧","🍨","🍦","🥧","🧁","🍰","🎂","🍮","🍭","🍬","🍫","🍿","🍩","🍪","☕","🫖","🍵","🧃","🥤","🧋",
  "🍺","🍻","🥂","🍷","🥃","🍸","🍹","🧉","🍾","⚽","⭐","🌟","✨","⚡","🔥","💧","🌊","❄️","☀️","🌤️",
  "⛅","🌧️","⛈️","🌈","☔","⛄","🌙","🌛","🌜","🌝","🌞","🪐","🌠","🌌","☄️","⭕","✖️","➕","➖","➗",
];

// The full emoji list shown in the picker: the curated set plus every emoji
// that has search keywords, deduped by base character (ignoring the VS16).
const ALL_EMOJIS = (() => {
  const seen = new Set();
  const out = [];
  for (const e of [...EMOJI_SET, ...Object.keys(EMOJI_KEYWORDS)]) {
    const key = e.replace(/\uFE0F/g, "");
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(e);
  }
  return out;
})();

function attachmentUrl(rel) {
  if (!rel) return "";
  return "file://" + encodeURI(state.root.replace(/\/$/, "") + "/" + rel);
}

/** Render an element's icon (emoji or image) or an empty placeholder. */
function renderIconEl(icon, iconImage, opts = {}) {
  const extra = opts.className ? " " + opts.className : "";
  if (iconImage) {
    return el("img", { class: `el-icon el-icon-img${extra}`, src: attachmentUrl(iconImage), alt: "icon" });
  }
  if (icon && typeof icon === "string" && icon.startsWith("material:")) {
    const name = icon.slice("material:".length);
    const colorClass = HIGHLIGHT_COLORS.includes(opts.color) ? ` ic-${opts.color}` : "";
    return el("span", { class: `el-icon mi${colorClass}${extra}`, "data-material-icon": name }, name);
  }
  if (icon) return el("span", { class: `el-icon${extra}` }, icon);
  return null;
}

let iconPicker = null; // { kind, id, x, y }

function closeIconPicker() {
  iconPicker = null;
  document.querySelector(".icon-picker")?.remove();
}

async function applyIcon(kind, id, payload) {
  let req = { ...(payload || {}) };
  if (req.image_base64) {
    const processed = await compressImageForStorage(req.filename || "icon.png", req.image_base64, req.mime || "");
    req = { ...req, image_base64: processed.base64, filename: processed.name || "icon.webp" };
  }
  delete req.mime;
  const r = await api.request("set_icon", kind === "workspace" ? { kind: "workspace", id: "", ...req } : { kind, id, ...req });
  if (!r.ok) { state.queryError = r.error; console.error(r.error); return; }
  if (payload.icon) rememberIcon(payload.icon);
  closeIconPicker();
  if (kind === "workspace") {
    state.meta.icon = r.result.icon || null;
    state.meta.iconImage = r.result.icon_image || null;
    state.meta.iconColor = r.result.icon_color || null;
    render();
    return;
  }
  await refresh();
  if (state.selection.kind === "page" && state.selection.id === id) {
    if (state.selection.data) {
      state.selection.data.properties = { ...(state.selection.data.properties || {}), icon: r.result.icon, icon_image: r.result.icon_image };
      if (r.result.icon_color) state.selection.data.properties.icon_color = r.result.icon_color;
      else delete state.selection.data.properties.icon_color;
      // Drop nulls so properties panel doesn't show empty icon keys.
      if (!state.selection.data.properties.icon) delete state.selection.data.properties.icon;
      if (!state.selection.data.properties.icon_image) delete state.selection.data.properties.icon_image;
    }
  } else if (state.selection.kind === "database" && state.selection.id === id) {
    if (state.selection.data) { state.selection.data.icon = r.result.icon; state.selection.data.icon_image = r.result.icon_image; state.selection.data.icon_color = r.result.icon_color; }
  }
  render();
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => {
      const s = String(fr.result || "");
      const i = s.indexOf(",");
      resolve(i >= 0 ? s.slice(i + 1) : s);
    };
    fr.onerror = () => reject(fr.error);
    fr.readAsDataURL(file);
  });
}

async function uploadIconFile(kind, id, file) {
  if (!file) return;
  const b64 = await fileToBase64(file);
  await applyIcon(kind, id, { image_base64: b64, filename: file.name || "icon.png", mime: file.type || "" });
}

const RECENT_ICONS_KEY = "baseless.recentIcons";
const RECENT_ICONS_MAX = 12;

function loadRecentIcons() {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_ICONS_KEY) || "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch { return []; }
}

function rememberIcon(value) {
  if (!value || typeof value !== "string") return;
  if (value.startsWith("material:")) { /* icons tab handled as material:<name> */ }
  const list = loadRecentIcons().filter((x) => x !== value);
  list.unshift(value);
  try { localStorage.setItem(RECENT_ICONS_KEY, JSON.stringify(list.slice(0, RECENT_ICONS_MAX))); } catch { /* ignore */ }
}

/** Render the recent-icons strip (emoji or material) used as a quick-access row. */
function recentIconsRow(tab, pending, pick) {
  const recent = loadRecentIcons();
  const items = recent.filter((v) => (tab === "material" ? v.startsWith("material:") : !v.startsWith("material:")));
  if (!items.length) return null;
  return el("div", { class: "icon-recent" },
    el("div", { class: "icon-recent-label" }, "Recently used"),
    el("div", { class: "icon-recent-grid" },
      ...items.map((v) => {
        if (v.startsWith("material:")) {
          return el("button", {
            class: `icon-cell mi${pending === v ? " selected" : ""}`,
            title: v.slice("material:".length).replace(/_/g, " "),
            onmousedown: (ev) => { ev.preventDefault(); pick(v); },
          }, v.slice("material:".length));
        }
        return el("button", {
          class: `icon-cell${pending === v ? " selected" : ""}`,
          title: (EMOJI_KEYWORDS[v] || []).slice(0, 4).join(", "),
          onmousedown: (ev) => { ev.preventDefault(); pick(v); },
        }, v);
      }),
    ),
  );
}

function renderIconPicker() {
  document.querySelector(".icon-picker")?.remove();
  if (!iconPicker) return;
  const { kind, id, x, y } = iconPicker;
  const tab = iconPicker.tab || "emoji";

  const pop = el("div", { class: "icon-picker", style: `left:${x}px; top:${y}px` });

  const tabBtn = (key, label) =>
    el("button", { class: `icon-tab${tab === key ? " active" : ""}`, onmousedown: (e) => { e.preventDefault(); iconPicker.tab = key; iconPicker.pending = null; renderIconPicker(); } }, label);
  const tabs = el("div", { class: "icon-tabs" }, tabBtn("emoji", "Emoji"), tabBtn("material", "Icons"), tabBtn("image", "Image"));

  // Search filter (emoji / icons tabs only).
  const search = el("input", {
    class: "icon-search", type: "text",
    placeholder: tab === "emoji" ? "Search emoji… (e.g. rocket, smile)" : "Search icons… (e.g. home, rocket)",
    value: iconPicker.query || "",
  });
  const grid = el("div", { class: "icon-grid" });

  const pick = (value) => {
    // Emoji are always full-colour: apply straight away, no colour step.
    // Material (monochrome) icons still ask for a colour.
    if (!String(value).startsWith("material:")) {
      applyIcon(kind, id, { icon: value, icon_color: null });
      return;
    }
    iconPicker.pending = value;
    renderIconPicker();
  };

  const fill = (q) => {
    iconPicker.query = q;
    const query = q.toLowerCase();
    if (tab === "emoji") {
      let list;
      if (!query) list = ALL_EMOJIS;
      else {
        const scored = [];
        for (const e of ALL_EMOJIS) {
          const kws = EMOJI_KEYWORDS[e] || [];
          let score = -1;
          if (e === q) score = 100;
          for (const kw of kws) {
            const k = kw.toLowerCase();
            if (k === query) score = Math.max(score, 90);
            else if (k.startsWith(query)) score = Math.max(score, 70);
            else if (k.includes(query)) score = Math.max(score, 50);
          }
          if (score < 0 && e.includes(q)) score = 40;
          if (score >= 0) scored.push([score, e]);
        }
        scored.sort((a, b) => b[0] - a[0]);
        list = scored.map(([, e]) => e);
      }
      const recentRow = !query ? recentIconsRow("emoji", iconPicker.pending, pick) : null;
      grid.replaceChildren(
        ...[
          recentRow,
          ...list.map((e) => el("button", {
            class: `icon-cell${iconPicker.pending === e ? " selected" : ""}`,
            title: (EMOJI_KEYWORDS[e] || []).slice(0, 4).join(", "),
            onmousedown: (ev) => { ev.preventDefault(); pick(e); },
          }, e)),
          list.length === 0 ? el("div", { class: "icon-empty" }, "No emoji found") : null,
        ].filter(Boolean),
      );
    } else {
      const titleCase = (n) => n.replace(/_/g, " ");
      let list;
      if (!query) list = MATERIAL_ICONS;
      else {
        const scored = [];
        for (const n of MATERIAL_ICONS) {
          const readable = titleCase(n);
          let score = -1;
          if (n === query || readable === query) score = 100;
          else if (n.startsWith(query) || readable.startsWith(query)) score = 70;
          else if (n.includes(query) || readable.includes(query)) score = 50;
          if (score >= 0) scored.push([score, n]);
        }
        scored.sort((a, b) => b[0] - a[0] || a[1].localeCompare(b[1]));
        list = scored.map(([, n]) => n);
      }
      const recentRow = !query ? recentIconsRow("material", iconPicker.pending, pick) : null;
      grid.replaceChildren(
        ...[
          recentRow,
          ...list.map((n) => el("button", {
            class: `icon-cell mi${iconPicker.pending === `material:${n}` ? " selected" : ""}`,
            title: titleCase(n),
            onmousedown: (ev) => { ev.preventDefault(); pick(`material:${n}`); },
          }, n)),
          list.length === 0 ? el("div", { class: "material-empty" }, "No icons found") : null,
        ].filter(Boolean),
      );
    }
  };
  search.addEventListener("input", () => fill(search.value.trim()));

  // Colour row: shown once an icon is pending (every selection asks for a colour).
  const colorRow = () => {
    if (!iconPicker.pending) return null;
    const pendingEl = renderIconEl(iconPicker.pending, null, { className: "pending-icon", color: iconPicker.color });
    const swatches = [
      el("button", { class: "icon-color-swatch ic-default", title: "Default", onmousedown: (e) => { e.preventDefault(); applyIcon(kind, id, { icon: iconPicker.pending, icon_color: null }); } }),
      ...HIGHLIGHT_COLORS.map((c) => el("button", {
        class: `icon-color-swatch ic-${c}`,
        title: c,
        onmousedown: (e) => { e.preventDefault(); applyIcon(kind, id, { icon: iconPicker.pending, icon_color: c }); },
      }, " ")),
    ];
    // Fill the colour swatches with the palette colours.
    for (const sw of swatches.slice(1)) {
      const c = sw.title;
      sw.style.background = `var(--hl-${c})`;
    }
    return el("div", { class: "icon-color-row" },
      el("span", { class: "icon-color-label" }, "Pick a color for this icon"),
      pendingEl, ...swatches,
    );
  };

  // Upload button
  const fileInput = el("input", { type: "file", accept: "image/*", style: "display:none" });
  fileInput.addEventListener("change", () => { const f = fileInput.files?.[0]; if (f) uploadIconFile(kind, id, f); });

  // Drop zone
  const drop = el("div", { class: "icon-drop" }, "Drop an image here, or ", el("button", { class: "small-btn", onmousedown: (ev) => { ev.preventDefault(); fileInput.click(); } }, "choose a file"));
  drop.addEventListener("dragover", (ev) => { ev.preventDefault(); drop.classList.add("dragging"); });
  drop.addEventListener("dragleave", () => drop.classList.remove("dragging"));
  drop.addEventListener("drop", async (ev) => {
    ev.preventDefault();
    drop.classList.remove("dragging");
    const f = ev.dataTransfer?.files?.[0];
    if (f) await uploadIconFile(kind, id, f);
  });

  // Image tab: the file upload lives in its own tab (with a preview of the current image icon).
  const currentEl = state.elements.find((e) => e.kind === kind && e.id === id);
  const imageTab = el("div", { class: "icon-image-tab" },
    currentEl?.icon_image
      ? el("div", { class: "icon-image-preview" }, el("img", { src: attachmentUrl(currentEl.icon_image), alt: "" }), el("span", { class: "rootline" }, "Current image icon"))
      : null,
    drop,
  );
  const imageHint = el("div", { class: "icon-image-hint" }, "Upload an image to use as the icon (stored as a content-addressed attachment).");

  const removeBtn = el("button", { class: "small-btn icon-remove", title: "Clear this icon", onmousedown: (ev) => { ev.preventDefault(); applyIcon(kind, id, { icon: null }); } }, "Clear icon");

  pop.append(
    el("div", { class: "icon-head" }, "Icon"),
    tabs,
    tab === "image" ? imageTab : colorRow() || "",
    ...(tab === "image" ? [imageHint] : [search, grid]),
    el("div", { class: "icon-foot" }, fileInput, removeBtn),
  );
  document.body.append(pop);
  if (tab !== "image") fill(iconPicker.query || "");
  // Keep the popover inside the viewport.
  requestAnimationFrame(() => {
    const r = pop.getBoundingClientRect();
    if (r.right > window.innerWidth - 8) pop.style.left = `${Math.max(8, window.innerWidth - r.width - 8)}px`;
    if (r.bottom > window.innerHeight - 8) pop.style.top = `${Math.max(8, window.innerHeight - r.height - 8)}px`;
  });
}

function openIconPicker(kind, id, anchor) {
  const r = anchor.getBoundingClientRect();
  const element = kind === "workspace"
    ? { icon: state.meta.icon, icon_image: state.meta.iconImage, icon_color: state.meta.iconColor }
    : state.elements.find((e) => e.kind === kind && e.id === id);
  const curIcon = element?.icon || "";
  const tab = element?.icon_image ? "image" : curIcon.startsWith("material:") ? "material" : "emoji";
  const color = element?.icon_color || null;
  iconPicker = { kind, id, x: Math.round(r.left), y: Math.round(r.bottom + 6), tab, query: "", color, pending: null };
  renderIconPicker();
}

// ---- Cross-block text selection (mouse drag across block editables) ----
// Each block is its own contenteditable, so the browser's native drag stops at
// the block boundary. We place the caret ourselves from the pointer and drive
// the selection with setBaseAndExtent, which can span separate editables.
let caretDrag = null; // { anchorNode, anchorOffset }

/** Convert a viewport point into a (node, offset) caret position inside a block editable. */
function pointToCaret(x, y) {
  const rows = [...document.querySelectorAll(".block-editor .block-row")];
  if (rows.length === 0) return null;
  const range = document.caretRangeFromPoint ? document.caretRangeFromPoint(x, y) : null;
  if (range) {
    const n = range.startContainer;
    const nodeEl = n.nodeType === Node.ELEMENT_NODE ? n : n.parentElement;
    if (nodeEl?.closest?.('[contenteditable="true"]')) {
      // Clamp inside the closest editable (don't return a position in controls/chips).
      const ed = nodeEl.closest('[contenteditable="true"]');
      if (ed.contains(n) && (n === ed || ed.contains(range.startContainer))) {
        return { node: range.startContainer, offset: range.startOffset };
      }
    }
  }
  // Not over an editable (gutter, marker, block gap, divider): clamp to the nearest row by Y.
  let nearest = rows[0];
  let bestDist = Infinity;
  for (const row of rows) {
    const b = row.getBoundingClientRect();
    const d = y < b.top ? b.top - y : y > b.bottom ? y - b.bottom : 0;
    if (d < bestDist) { bestDist = d; nearest = row; }
  }
  const ed = nearest.querySelector('[contenteditable="true"]');
  if (!ed) return null;
  const b = ed.getBoundingClientRect();
  const r = document.createRange();
  r.selectNodeContents(ed);
  // Above the editable → start; below → end; inside → proportional by vertical position.
  if (y <= b.top) r.collapse(true);
  else if (y >= b.bottom) r.collapse(false);
  else {
    // Find the caret from point in-editable, else approximate at the end.
    const r2 = document.caretRangeFromPoint ? document.caretRangeFromPoint(Math.max(b.left + 1, Math.min(x, b.right - 1)), y) : null;
    if (r2 && ed.contains(r2.startContainer)) return { node: r2.startContainer, offset: r2.startOffset };
    r.collapse(false);
  }
  return { node: r.startContainer, offset: r.startOffset };
}

const WORD_CHAR = /[\p{L}\p{N}_'\u2019-]/u;

/** Select the word under a viewport point (double-click); returns true if selected. */
function selectWordAtPoint(x, y) {
  const range = document.caretRangeFromPoint ? document.caretRangeFromPoint(x, y) : null;
  if (!range) return false;
  const node = range.startContainer;
  if (node.nodeType !== Node.TEXT_NODE) return false;
  const text = node.textContent || "";
  let i = Math.min(range.startOffset, text.length);
  const isWord = (c) => c && WORD_CHAR.test(c);
  if (!isWord(text[i]) && isWord(text[i - 1])) i -= 1; // clicked just after the word
  if (!isWord(text[i])) return false;
  let start = i;
  let end = i + 1;
  while (start > 0 && isWord(text[start - 1])) start--;
  while (end < text.length && isWord(text[end])) end++;
  const r = document.createRange();
  r.setStart(node, start);
  r.setEnd(node, end);
  const sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(r);
  return true;
}

/** Select all text of an editable (triple-click). */
function selectEditableContents(editable) {
  const r = document.createRange();
  r.selectNodeContents(editable);
  const sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(r);
}

function beginCaretDrag(e) {
  const start = pointToCaret(e.clientX, e.clientY);
  const sel = window.getSelection();
  if (!start || !sel) return;
  sel.setBaseAndExtent(start.node, start.offset, start.node, start.offset);
  caretDrag = { anchorNode: start.node, anchorOffset: start.offset };

  const onMove = (ev) => {
    if (!caretDrag) return;
    if (ev.buttons === 0) { endCaretDrag(); return; }
    const pos = pointToCaret(ev.clientX, ev.clientY);
    if (!pos) return;
    ev.preventDefault();
    // Keep the anchor fixed; extend the focus to the pointer.
    // Re-read the live node from the selection anchor: if the anchor node was
    // detached by a re-render, use what we saved.
    window.getSelection().setBaseAndExtent(caretDrag.anchorNode, caretDrag.anchorOffset, pos.node, pos.offset);
  };
  const endCaretDrag = () => {
    caretDrag = null;
    document.removeEventListener("mousemove", onMove, true);
    document.removeEventListener("mouseup", endCaretDrag, true);
  };
  document.addEventListener("mousemove", onMove, true);
  document.addEventListener("mouseup", endCaretDrag, true);
}

/** Is the current selection non-empty and spanning more than one block? */
function isMultiBlockSelection() {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return false;
  const range = sel.getRangeAt(0);
  const anc = range.commonAncestorContainer;
  const el = anc.nodeType === Node.ELEMENT_NODE ? anc : anc.parentElement;
  return !el?.closest?.('[contenteditable="true"]') && !!el?.closest?.(".block-editor");
}

/** Markdown of the content of `range` (a fragment within one block editable). */
function rangeFragmentMarkdown(range) {
  const div = document.createElement("div");
  div.appendChild(range.cloneContents());
  return domToMarkdown(div);
}

/** Delete a multi-block selection, optionally inserting `insertText` at the junction. */
function deleteMultiBlockSelection(insertText = "") {
  const sel = window.getSelection();
  if (!sel.rangeCount) return;
  const range = sel.getRangeAt(0);
  const blocks = editorBlocks();
  const rowOf = (node) => {
    const el = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    return el?.closest?.(".block-row");
  };
  const startRow = rowOf(range.startContainer);
  const endRow = rowOf(range.endContainer);
  if (!startRow || !endRow) return;
  const startIdx = blocks.findIndex((b) => String(b.__uid) === String(startRow.dataset.blockUid));
  const endIdx = blocks.findIndex((b) => String(b.__uid) === String(endRow.dataset.blockUid));
  if (startIdx < 0 || endIdx < 0 || startIdx === endIdx) return;
  const startEd = startRow.querySelector('[contenteditable="true"]');
  const endEd = endRow.querySelector('[contenteditable="true"]');
  if (!startEd || !endEd) return;

  // Prefix = text of the start block before the selection begins.
  const before = document.createRange();
  before.selectNodeContents(startEd);
  before.setEnd(range.startContainer, range.startOffset);
  const prefix = rangeFragmentMarkdown(before);
  // Suffix = text of the end block after the selection ends.
  const after = document.createRange();
  after.selectNodeContents(endEd);
  after.setStart(range.endContainer, range.endOffset);
  const suffix = rangeFragmentMarkdown(after);

  const startBlock = blocks[startIdx];
  const mergedText = `${prefix}${insertText}${suffix}`;
  const isCode = startBlock.type === "code" || startBlock.type === "raw";
  // Drop every block after the start block up to and including the end block.
  blocks.splice(startIdx + 1, endIdx - startIdx);
  startBlock.text = mergedText;
  // Caret: if we inserted text, place it after the inserted text; otherwise at the junction.
  // We re-render and put the caret in the start block (at the junction position).
  const caretOffset = prefix.length + insertText.length;
  sel.removeAllRanges();
  blocksCommit();
  rerenderMain();
  requestAnimationFrame(() => {
    const row = document.querySelector(`[data-block-uid="${startBlock.__uid}"]`);
    const ed = row?.querySelector('[contenteditable="true"]');
    if (!ed) return;
    ed.focus();
    if (!isCode) {
      // Place the caret inside the editable text at the junction where possible.
      try {
        const r = document.createRange();
        r.selectNodeContents(ed);
        // Walk text nodes to find the character offset in plain text.
        const walker = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT);
        let remaining = caretOffset;
        let placed = false;
        let n;
        while ((n = walker.nextNode())) {
          const len = n.textContent.length;
          if (remaining <= len) { r.setStart(n, remaining); r.collapse(true); placed = true; break; }
          remaining -= len;
        }
        if (!placed) { r.selectNodeContents(ed); r.collapse(false); }
        const s = window.getSelection();
        s.removeAllRanges();
        s.addRange(r);
      } catch {
        focusBlock(startBlock.__uid, "end");
      }
    } else {
      focusBlock(startBlock.__uid, "end");
    }
  });
}

/** Set the selection from plain-text character offsets inside two blocks. */
function selectPlainOffsets(startUid, startOff, endUid, endOff) {
  const findPos = (uid, offset) => {
    const row = document.querySelector(`[data-block-uid="${uid}"]`);
    const ed = row?.querySelector('[contenteditable="true"]');
    if (!ed) return null;
    const walker = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT);
    let remaining = offset;
    let n;
    while ((n = walker.nextNode())) {
      const len = n.textContent.length;
      if (remaining <= len) return { node: n, offset: remaining };
      remaining -= len;
    }
    // Past the end: place at the end of the editable.
    const r = document.createRange();
    r.selectNodeContents(ed);
    r.collapse(false);
    return { node: r.startContainer, offset: r.startOffset };
  };
  const a = findPos(startUid, startOff);
  const b = findPos(endUid, endOff);
  if (!a || !b) return;
  window.getSelection()?.setBaseAndExtent(a.node, a.offset, b.node, b.offset);
}

/** Format every selected fragment in a multi-block text selection. */
function applyFormatToMultiBlockSelection(kind, value) {
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount) return;
  const range = sel.getRangeAt(0);
  const blocks = editorBlocks();
  const rowOf = (node) => {
    const el = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    return el?.closest?.(".block-row");
  };
  const startRow = rowOf(range.startContainer);
  const endRow = rowOf(range.endContainer);
  if (!startRow || !endRow) return;
  const startIdx = blocks.findIndex((b) => String(b.__uid) === String(startRow.dataset.blockUid));
  const endIdx = blocks.findIndex((b) => String(b.__uid) === String(endRow.dataset.blockUid));
  if (startIdx < 0 || endIdx < 0 || startIdx >= endIdx) return;

  // Split the selection into per-block fragments of markdown.
  const frags = []; // { block, ed, prefixMd, fragMd, suffixMd }
  for (let i = startIdx; i <= endIdx; i++) {
    const block = blocks[i];
    const row = document.querySelector(`[data-block-uid="${block.__uid}"]`);
    const ed = row?.querySelector('[contenteditable="true"]');
    if (!ed) { frags.push({ block, ed: null, skip: true, prefixMd: "", fragMd: "", suffixMd: "" }); continue; }
    const isCodeBlock = block.type === "code" || block.type === "raw";
    // Code/raw blocks are plain text; inline markdown formatting doesn't apply there.
    if (isCodeBlock) { frags.push({ block, ed, skip: true, prefixMd: "", fragMd: "", suffixMd: "" }); continue; }
    let prefixMd = "";
    let suffixMd = "";
    let fragMd = "";
    if (i === startIdx) {
      const pre = document.createRange();
      pre.selectNodeContents(ed);
      pre.setEnd(range.startContainer, range.startOffset);
      prefixMd = rangeFragmentMarkdown(pre);
      const fr = document.createRange();
      fr.selectNodeContents(ed);
      fr.setStart(range.startContainer, range.startOffset);
      fragMd = rangeFragmentMarkdown(fr);
    } else if (i === endIdx) {
      const fr = document.createRange();
      fr.selectNodeContents(ed);
      fr.setEnd(range.endContainer, range.endOffset);
      fragMd = rangeFragmentMarkdown(fr);
      const suf = document.createRange();
      suf.selectNodeContents(ed);
      suf.setStart(range.endContainer, range.endOffset);
      suffixMd = rangeFragmentMarkdown(suf);
    } else {
      fragMd = block.text || "";
    }
    frags.push({ block, ed, prefixMd, fragMd, suffixMd });
  }

  // Toggle semantics: if every selected token already carries the format, remove it.
  const allTokens = frags.filter((f) => !f.skip).flatMap((f) => inlineTokens(f.fragMd));
  if (allTokens.length === 0) return;
  let add = true;
  if (kind === "clear") add = false;
  else if (kind === "bold" || kind === "italic" || kind === "underline" || kind === "strike" || kind === "code") {
    add = !allTokens.every((t) => !!t[kind]);
  } else if (kind === "highlight" || kind === "color" || kind === "link") {
    add = !allTokens.every((t) => t[kind] === value);
  }
  const applyTokens = (tokens) => {
    for (const t of tokens) {
      if (kind === "bold") t.bold = add;
      else if (kind === "italic") t.italic = add;
      else if (kind === "underline") t.underline = add;
      else if (kind === "strike") t.strike = add;
      else if (kind === "highlight") { if (add) t.highlight = value; else delete t.highlight; }
      else if (kind === "color") { if (add) t.color = value; else delete t.color; }
      else if (kind === "link") { if (add) t.link = value; else delete t.link; }
      else if (kind === "code") { t.code = add; }
      else if (kind === "clear") { t.bold = false; t.italic = false; t.underline = false; t.strike = false; t.code = false; delete t.link; delete t.highlight; delete t.color; }
    }
  };

  // Remember plain-text offsets so the selection can be restored after re-render.
  const startBlock = frags[0];
  const endBlock = frags[frags.length - 1];
  const startOff = plainTextOfMarkdown(startBlock.prefixMd).length;
  let endOff = 0;

  for (const f of frags) {
    if (f.skip) continue;
    const toks = inlineTokens(f.fragMd);
    applyTokens(toks);
    const formatted = tokensToMarkdown(toks);
    f.block.text = `${f.prefixMd}${formatted}${f.suffixMd}`;
    if (f === endBlock) endOff = plainTextOfMarkdown(`${f.prefixMd}${formatted}`).length;
  }
  blocksCommit();
  rerenderMain();
  requestAnimationFrame(() => {
    selectPlainOffsets(startBlock.block.__uid, startOff, endBlock.block.__uid, endOff);
  });
}

// ---- Block drag & drop reordering (mouse on the drag handle) ----
let blockDrag = null; // { uid, startX, startY, dragging, dropIndex, indicator }

function removeDropIndicator() {
  document.querySelector(".drop-indicator")?.remove();
}

/** Compute where the dragged block would land from the pointer's Y position.
 *  Returns the index in the full `blocks` array the block should be inserted at
 *  (after removing the dragged block), or null when unchanged. */
/** Uids participating in a drag: the whole block selection when the dragged
 *  block is part of a marquee selection, otherwise just that block. */
function dragGroupUids(uid) {
  const key = String(uid);
  if (state.selectedBlocks.has(key) && state.selectedBlocks.size > 1) return new Set(state.selectedBlocks);
  return new Set([key]);
}

function dropTargetIndex(clientY, groupUids) {
  const rows = [...document.querySelectorAll(".block-editor .block-row")];
  // Slot = number of non-dragged rows whose vertical midpoint is above the pointer.
  let slot = 0;
  let indicatorY = null;
  for (const row of rows) {
    if (groupUids.has(String(row.dataset.blockUid))) continue;
    const r = row.getBoundingClientRect();
    if (clientY > r.top + r.height / 2) { slot++; indicatorY = r.bottom; }
    else if (indicatorY === null) { indicatorY = r.top; }
  }
  if (indicatorY === null) {
    const ed = document.querySelector(".block-editor");
    indicatorY = ed ? ed.getBoundingClientRect().top : 0;
  }
  blockDrag.indicatorY = indicatorY;
  blockDrag.dropIndex = slot;
  return slot;
}

function renderDropIndicator(y, x, width) {
  let ind = document.querySelector(".drop-indicator");
  if (!ind) {
    ind = el("div", { class: "drop-indicator" });
    document.body.append(ind);
  }
  ind.style.top = `${Math.round(y - 1)}px`;
  ind.style.left = `${Math.round(x)}px`;
  ind.style.width = `${Math.round(width)}px`;
  ind.style.display = "block";
}

/** Compact a column row after blocks left it: renumber columns; collapse to
 *  plain blocks when fewer than 2 columns remain. */
function compactColumnRow(rowBlocks) {
  const cols = [...new Set(rowBlocks.map((b) => b.column || 0))].sort((a, b) => a - b);
  if (cols.length >= 2) {
    for (const b of rowBlocks) {
      b.column = cols.indexOf(b.column || 0);
      b.columns = cols.length;
    }
  } else {
    for (const b of rowBlocks) {
      b.columns = 0;
      b.column = 0;
      delete b.column_group;
    }
  }
}

/** Take a block out of its column row (compacting what remains). */
function detachFromColumns(block, blocks) {
  if ((block.columns || 0) < 2) return;
  const row = columnRowOf(block, blocks);
  if (row) compactColumnRow(row.rowBlocks.filter((b) => b !== block));
  block.columns = 0;
  block.column = 0;
  delete block.column_group;
}

/** Drop `draggedUid` as a new column to the left/right of `targetUid`. */
function dropIntoColumn(draggedUid, targetUid, side) {
  const blocks = editorBlocks();
  const dragged = blocks.find((b) => String(b.__uid) === String(draggedUid));
  const target = blocks.find((b) => String(b.__uid) === String(targetUid));
  if (!dragged || !target || dragged === target) return false;
  // Plain blocks only: moving a whole column row's block is not supported here.
  const targetInRow = (target.columns || 0) >= 2;
  if (targetInRow && target.columns >= 4) return false;

  // Remove dragged from its current place first (and from its old column row).
  const fromIdx = blocks.indexOf(dragged);
  detachFromColumns(dragged, blocks);
  blocks.splice(fromIdx, 1);
  const tIdx = blocks.indexOf(target);

  if (targetInRow) {
    const row = columnRowOf(target, blocks);
    if (!row) return false;
    const newN = row.n + 1;
    if (newN > 4) return false;
    const insertCol = side === "left" ? (target.column || 0) : (target.column || 0) + 1;
    if (!row.group) {
      const gid = newColumnGroupId();
      for (const rb of row.rowBlocks) rb.column_group = gid;
      row.group = gid;
    }
    for (const rb of row.rowBlocks) {
      rb.columns = newN;
      if ((rb.column || 0) >= insertCol) rb.column = (rb.column || 0) + 1;
    }
    dragged.columns = newN;
    dragged.column = insertCol;
    dragged.column_group = row.group;
    // Insert inside the contiguous row run.
    const rowStart = blocks.indexOf(row.rowBlocks[0]);
    blocks.splice(rowStart + row.rowBlocks.length, 0, dragged);
    return true;
  }

  // Target is a plain block: create a 2-column row [dragged, target] or [target, dragged].
  const groupId = newColumnGroupId();
  dragged.columns = 2;
  target.columns = 2;
  dragged.column_group = groupId;
  target.column_group = groupId;
  if (side === "left") { dragged.column = 0; target.column = 1; }
  else { dragged.column = 1; target.column = 0; }
  if (side === "left") blocks.splice(tIdx, 0, dragged);
  else blocks.splice(tIdx + 1, 0, dragged);
  return true;
}

/** Vertical drop indicator at the left/right edge of a block: dropping there
 *  puts the dragged block beside it as a column. */
function renderColumnDropIndicator(rowRect, side) {
  let ind = document.querySelector(".col-drop-indicator");
  if (!ind) {
    ind = el("div", { class: "col-drop-indicator" });
    document.body.append(ind);
  }
  const x = side === "left" ? rowRect.left - 6 : rowRect.right + 6;
  ind.style.left = `${Math.round(x)}px`;
  ind.style.top = `${Math.round(rowRect.top)}px`;
  ind.style.height = `${Math.round(Math.max(28, rowRect.height))}px`;
  ind.style.display = "block";
  // Hide the horizontal indicator while in column mode.
  const h = document.querySelector(".drop-indicator");
  if (h) h.style.display = "none";
  // Highlight the target row edge.
  document.querySelectorAll(".column-drop-target").forEach((r) => r.classList.remove("column-drop-target", "left", "right"));
  const targetRow = document.querySelector(`[data-block-uid="${blockDrag?.columnDrop?.targetUid}"]`);
  targetRow?.classList.add("column-drop-target", side);
}

/** Drop a block above/below a block that's inside a column: the dragged block
 *  joins that same column, stacked before/after the target. */
function dropIntoColumnStack(draggedUid, targetUid, side) {
  const blocks = editorBlocks();
  const dragged = blocks.find((b) => String(b.__uid) === String(draggedUid));
  const target = blocks.find((b) => String(b.__uid) === String(targetUid));
  if (!dragged || !target || dragged === target) return false;
  if ((target.columns || 0) < 2) return false;
  const fromIdx = blocks.indexOf(dragged);
  detachFromColumns(dragged, blocks);
  blocks.splice(fromIdx, 1);
  const tIdx = blocks.indexOf(target);
  dragged.columns = target.columns;
  dragged.column = target.column || 0;
  dragged.column_group = target.column_group;
  blocks.splice(side === "before" ? tIdx : tIdx + 1, 0, dragged);
  return true;
}

function startBlockDrag(e, block, blocks) {
  const handle = e.currentTarget;
  const startX = e.clientX;
  const startY = e.clientY;
  const groupUids = dragGroupUids(block.__uid);
  blockDrag = { uid: block.__uid, groupUids, startX, startY, dragging: false, dropIndex: null, indicatorY: null };
  closeBlockMenu();

  const onMove = (ev) => {
    if (!blockDrag) return;
    const dx = ev.clientX - startX;
    const dy = ev.clientY - startY;
    if (!blockDrag.dragging && Math.hypot(dx, dy) < 5) return;
    if (!blockDrag.dragging) {
      blockDrag.dragging = true;
      document.body.classList.add("dragging-block");
      for (const uid of blockDrag.groupUids) {
        document.querySelector(`[data-block-uid="${uid}"]`)?.classList.add("block-dragging");
      }
    }
    // Column drop: hovering near the left/right edge of another block offers to
    // put the dragged block beside it as a new column (single block only).
    let colDrop = null;
    if (blockDrag.groupUids.size === 1) {
      const under = document.elementFromPoint(ev.clientX, ev.clientY);
      const row = under?.closest?.(".block-row");
      if (row && !blockDrag.groupUids.has(String(row.dataset.blockUid))) {
        const rb = row.getBoundingClientRect();
        const zone = Math.min(60, rb.width * 0.25);
        let side = null;
        if (ev.clientX < rb.left + zone) side = "left";
        else if (ev.clientX > rb.right - zone) side = "right";
        if (side) {
          const tb = editorBlocks().find((b) => String(b.__uid) === String(row.dataset.blockUid));
          if (tb && !(tb.columns >= 4)) {
            colDrop = { targetUid: String(tb.__uid), side, rect: rb };
          }
        }
      }
    }
    blockDrag.columnDrop = colDrop;
    if (colDrop) {
      blockDrag.columnInsert = null;
      renderColumnDropIndicator(colDrop.rect, colDrop.side);
      return;
    }
    // Inside a column: dropping above/below a column block stacks the dragged
    // block into that same column (before/after the target block).
    let colInsert = null;
    if (blockDrag.groupUids.size === 1) {
      const under = document.elementFromPoint(ev.clientX, ev.clientY);
      const row = under?.closest?.(".block-row");
      if (row && !blockDrag.groupUids.has(String(row.dataset.blockUid))) {
        const tb = editorBlocks().find((b) => String(b.__uid) === String(row.dataset.blockUid));
        if (tb && tb.columns >= 2) {
          const rb = row.getBoundingClientRect();
          const side = ev.clientY < rb.top + rb.height / 2 ? "before" : "after";
          colInsert = { targetUid: String(tb.__uid), side, rect: rb };
        }
      }
    }
    blockDrag.columnInsert = colInsert;
    if (colInsert) {
      document.querySelector(".col-drop-indicator")?.remove();
      const y = colInsert.side === "before" ? colInsert.rect.top : colInsert.rect.bottom;
      renderDropIndicator(y, colInsert.rect.left, colInsert.rect.width);
      return;
    }
    const ed = document.querySelector(".block-editor");
    const edRect = ed.getBoundingClientRect();
    dropTargetIndex(ev.clientY, blockDrag.groupUids);
    if (blockDrag.indicatorY != null) {
      renderDropIndicator(blockDrag.indicatorY, edRect.left + 30, edRect.width - 30);
    }
  };

  const onUp = () => {
    document.removeEventListener("mousemove", onMove);
    document.removeEventListener("mouseup", onUp);
    const d = blockDrag;
    blockDrag = null;
    document.body.classList.remove("dragging-block");
    document.querySelectorAll(".block-dragging").forEach((r) => r.classList.remove("block-dragging"));
    document.querySelector(".col-drop-indicator")?.remove();
    document.querySelectorAll(".column-drop-target").forEach((r) => r.classList.remove("column-drop-target", "left", "right"));
    removeDropIndicator();
    if (!d) return;
    if (d.dragging && d.columnDrop) {
      if (dropIntoColumn(d.uid, d.columnDrop.targetUid, d.columnDrop.side)) {
        blocksCommit();
        rerenderMain();
      }
      return;
    }
    if (d.dragging && d.columnInsert) {
      if (dropIntoColumnStack(d.uid, d.columnInsert.targetUid, d.columnInsert.side)) {
        blocksCommit();
        rerenderMain();
      }
      return;
    }
    if (d.dragging) {
      const all = editorBlocks();
      const moved = all.filter((b) => d.groupUids.has(String(b.__uid)));
      if (moved.length === 0 || d.dropIndex == null) return;
      const remaining = all.filter((b) => !d.groupUids.has(String(b.__uid)));
      const to = Math.max(0, Math.min(remaining.length, d.dropIndex));
      remaining.splice(to, 0, ...moved);
      all.splice(0, all.length, ...remaining);
      blocksCommit();
      rerenderMain();
      return;
    }
    // A plain click (no movement) opens the context menu, as before.
    const r = handle.getBoundingClientRect();
    if (blockMenu && blockMenu.uid === block.uid) { closeBlockMenu(); return; }
    blockMenu = { uid: block.__uid, x: r.right + 6, y: r.top, submenu: null };
    renderBlockMenu();
  };

  document.addEventListener("mousemove", onMove);
  document.addEventListener("mouseup", onUp);
}

// ---- Marquee (rectangle) selection of blocks -------------------------------
// Dragging on empty space around the blocks (gutter, gaps, below the editor)
// draws a selection rectangle; every block it touches becomes "selected".
let marquee = null; // { startX, startY, dragging, rect, uids }

function clearBlockSelection() {
  if (state.selectedBlocks.size === 0) return;
  state.selectedBlocks.clear();
  document.querySelectorAll(".block-row.block-selected").forEach((r) => r.classList.remove("block-selected"));
}

function selectedBlockUidsInOrder() {
  return editorBlocks().filter((b) => state.selectedBlocks.has(String(b.__uid))).map((b) => String(b.__uid));
}

/** Delete all marquee-selected blocks (keeps one empty paragraph if all go). */
function deleteSelectedBlocks() {
  const uids = new Set(selectedBlockUidsInOrder());
  if (uids.size === 0) return;
  const all = editorBlocks();
  const remaining = all.filter((b) => !uids.has(String(b.__uid)));
  if (remaining.length === 0) {
    const nb = newBlock("paragraph", "");
    nb.__uid = blockEditorData().__uid.next++;
    all.splice(0, all.length, nb);
  } else {
    all.splice(0, all.length, ...remaining);
  }
  state.selectedBlocks.clear();
  blocksCommit();
  rerenderMain();
}

// ---- Clipboard for block selections: copy / cut / paste -------------------
let appClipboard = null; // { blocks: [{type,text,checked,depth}], text: "markdown" }

/** Markdown-ish text for a block (for the system clipboard). */
function blockMarkdownForClipboard(b) {
  const t = b.text || "";
  switch (b.type) {
    case "h1": return `# ${t}`;
    case "h2": return `## ${t}`;
    case "h3": return `### ${t}`;
    case "h4": return `#### ${t}`;
    case "bullet": return `${"  ".repeat(b.depth || 0)}- ${t}`;
    case "numbered": return `${"  ".repeat(b.depth || 0)}1. ${t}`;
    case "todo": return `${"  ".repeat(b.depth || 0)}- [${b.checked ? "x" : " "}] ${t}`;
    case "quote": return `> ${t}`;
    case "code": return "```" + (b.lang || "") + "\n" + t + "\n```";
    case "divider": return "---";
    case "raw": return t;
    case "table": return "```table\n" + t + "\n```";
    default: return t;
  }
}

/** Plain text of a multi-block TEXT selection (across the editable blocks). */
function multiBlockSelectionText() {
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount) return "";
  const range = sel.getRangeAt(0);
  const edits = [...document.querySelectorAll(".block-editor .block-editable")];
  const startIdx = edits.findIndex((e) => e.contains(range.startContainer));
  const endIdx = edits.findIndex((e) => e.contains(range.endContainer));
  if (startIdx < 0 || endIdx < 0) return "";
  const parts = [];
  for (let i = startIdx; i <= endIdx; i++) {
    const ed = edits[i];
    const r = document.createRange();
    r.selectNodeContents(ed);
    if (i === startIdx) r.setStart(range.startContainer, range.startOffset);
    if (i === endIdx) r.setEnd(range.endContainer, range.endOffset);
    parts.push(r.toString());
  }
  return parts.join("\n");
}

/** Snapshot plain block objects for the app clipboard (keeps code lang/linenos). */
function snapshotBlocks(blocks) {
  return blocks.map((b) => {
    const c = { type: b.type, text: b.text || "", checked: !!b.checked, depth: b.depth || 0 };
    if (b.type === "code") {
      if (b.lang) c.lang = b.lang;
      if (b.line_numbers) c.line_numbers = true;
    }
    return c;
  });
}

function copyBlocks(blocks) {
  if (!blocks.length) return false;
  const copies = snapshotBlocks(blocks);
  const text = copies.map(blockMarkdownForClipboard).join("\n\n");
  appClipboard = { blocks: copies, text };
  try { navigator.clipboard.writeText(text).catch(() => {}); } catch { /* clipboard unavailable */ }
  showToast(`Copied ${copies.length} block(s)`);
  return true;
}

/** Remove the given blocks from the model (keeps one empty paragraph if all go). */
function deleteBlocksByUids(uids) {
  const set = new Set(uids.map(String));
  if (set.size === 0) return;
  const all = editorBlocks();
  const remaining = all.filter((b) => !set.has(String(b.__uid)));
  if (remaining.length === 0) {
    const nb = newBlock("paragraph", "");
    nb.__uid = blockEditorData().__uid.next++;
    all.splice(0, all.length, nb);
  } else {
    all.splice(0, all.length, ...remaining);
  }
  state.selectedBlocks.clear();
  blocksCommit();
  rerenderMain();
}

function copySelectedBlocks() {
  const blocks = editorBlocks().filter((b) => state.selectedBlocks.has(String(b.__uid)));
  return copyBlocks(blocks);
}

function cutSelectedBlocks() {
  if (!copySelectedBlocks()) return false;
  deleteSelectedBlocks();
  showToast(`Cut ${appClipboard?.blocks?.length ?? 0} block(s)`);
  return true;
}

/** Insert the app clipboard blocks after the block with uid `afterUid` (or at the end). */
function pasteCopiedBlocks(afterUid) {
  if (!appClipboard || !appClipboard.blocks?.length) return false;
  const data = blockEditorData();
  if (!data) return false;
  const all = data.blocks;
  const fresh = appClipboard.blocks.map((b) => {
    const nb = b.type === "todo" ? { type: b.type, text: b.text, checked: !!b.checked } : { type: b.type, text: b.text };
    if (b.depth) nb.depth = b.depth;
    if (b.type === "code") {
      if (b.lang) nb.lang = b.lang;
      if (b.line_numbers) nb.line_numbers = true;
    }
    nb.__uid = data.__uid.next++;
    return nb;
  });
  let idx = -1;
  if (afterUid != null) idx = all.findIndex((b) => String(b.__uid) === String(afterUid));
  if (idx < 0) {
    // No specific anchor: after the last selected block or at the end.
    const selUids = selectedBlockUidsInOrder();
    const lastSel = selUids.length ? all.findIndex((b) => String(b.__uid) === selUids[selUids.length - 1]) : -1;
    idx = lastSel >= 0 ? lastSel : all.length - 1;
  }
  all.splice(idx + 1, 0, ...fresh);
  state.selectedBlocks.clear();
  blocksCommit();
  rerenderMain();
  focusBlock(fresh[0].__uid, "end");
  return true;
}

/** Clipboard keyboard handling for block selections and multi-block text selections. */
function handleClipboardKeydown(e) {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
  const key = e.key.toLowerCase();
  if (key !== "c" && key !== "x" && key !== "v") return;
  // Don't hijack copy/paste inside inputs (title, rename, etc.).
  if (document.activeElement?.matches?.("input, textarea")) return;

  // 1) Marquee block selection (copy/cut blocks, paste after selection).
  if (state.selectedBlocks.size > 0 && key !== "v") {
    e.preventDefault();
    if (key === "c") copySelectedBlocks();
    else if (key === "x") cutSelectedBlocks();
    return;
  }
  if (key === "v" && appClipboard && state.selectedBlocks.size > 0) {
    e.preventDefault();
    pasteCopiedBlocks();
    return;
  }
  // 2) Multi-block TEXT selection.
  if (isMultiBlockSelection() && key !== "v") {
    e.preventDefault();
    const text = multiBlockSelectionText();
    try { navigator.clipboard.writeText(text).catch(() => {}); } catch { /* ignore */ }
    if (key === "x") deleteMultiBlockSelection("");
    return;
  }
  // 3) Paste app-copied blocks at the caret block (when the app clipboard is set).
  if (key === "v" && appClipboard) {
    const ae = document.activeElement;
    const row = ae?.closest?.(".block-row");
    const sel = window.getSelection();
    if (row && document.querySelector(".block-editor")) {
      // If the OS clipboard carries an image, do NOT swallow the paste: the
      // paste event handler inserts an image block instead.
      const proceed = () => {
        e.preventDefault();
        const uid = row.dataset.blockUid;
        // If the caret block is an empty paragraph, replace it with the pasted blocks.
        const blocks = editorBlocks();
        const b = blocks.find((x) => String(x.__uid) === String(uid));
        if (b && b.type === "paragraph" && !(b.text || "").trim() && sel?.isCollapsed) {
          const at = blocks.indexOf(b);
          const copies = appClipboard.blocks.map((src) => {
            const nb = src.type === "todo" ? { type: src.type, text: src.text, checked: !!src.checked } : { type: src.type, text: src.text };
            if (src.depth) nb.depth = src.depth;
            nb.__uid = blockEditorData().__uid.next++;
            return nb;
          });
          blocks.splice(at, 1, ...copies);
          blocksCommit();
          rerenderMain();
          focusBlock(copies[copies.length - 1].__uid, "end");
        } else {
          pasteCopiedBlocks(uid);
        }
      };
      if (navigator.clipboard?.read) {
        e.preventDefault();
        navigator.clipboard.read().then((items) => {
          const hasImage = items.some((it) => it.types.some((t) => t.startsWith("image/")));
          if (!hasImage) proceed();
          // If it has an image, do nothing: let the paste event fire? It was prevented;
          // so read the first image and insert it directly.
          else {
            const it = items.find((x) => x.types.some((t) => t.startsWith("image/")));
            const t = it.types.find((x) => x.startsWith("image/"));
            it.getType(t).then((blob) => insertImageFromFile(new File([blob], "pasted-image.png", { type: t }), uid));
          }
        }).catch(() => proceed());
        return;
      }
      proceed();
      return;
    }
  }
}

document.addEventListener("keydown", handleClipboardKeydown, true);

// Image paste when focus is NOT inside a block editable (title, sidebar, or
// nothing focused): append an image block at the end of the open page.
document.addEventListener("paste", (e) => {
  if (state.selection.kind !== "page") return;
  const ae = document.activeElement;
  if (ae?.closest?.(".block-editable, .code-input")) return; // block paste handles it
  if (ae?.matches?.("input, textarea")) return; // don't hijack pasting text into title
  const files = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith("image/"));
  if (!files.length) return;
  e.preventDefault();
  for (const f of files) insertImageFromFile(f, null);
});

// Dropping files outside the block editor must not navigate the window to the file.
window.addEventListener("dragover", (e) => { if ([...(e.dataTransfer?.types || [])].includes("Files")) e.preventDefault(); });
window.addEventListener("drop", (e) => { if ([...(e.dataTransfer?.types || [])].includes("Files")) e.preventDefault(); });

function updateMarquee(x, y) {
  const m = marquee;
  const r = m.rect;
  const left = Math.min(m.startX, x);
  const top = Math.min(m.startY, y);
  const width = Math.abs(x - m.startX);
  const height = Math.abs(y - m.startY);
  r.style.left = `${left}px`;
  r.style.top = `${top}px`;
  r.style.width = `${width}px`;
  r.style.height = `${height}px`;
  const sel = new Set();
  for (const row of document.querySelectorAll(".block-editor .block-row")) {
    const b = row.getBoundingClientRect();
    const intersects = b.left < left + width && b.right > left && b.top < top + height && b.bottom > top;
    row.classList.toggle("block-selected", intersects);
    if (intersects) sel.add(String(row.dataset.blockUid));
  }
  m.uids = sel;
}

function startMarquee(e) {
  const rect = el("div", { class: "marquee-rect" });
  marquee = { startX: e.clientX, startY: e.clientY, dragging: false, rect, uids: new Set() };
  const onMove = (ev) => {
    if (!marquee) return;
    if (!marquee.dragging) {
      if (Math.hypot(ev.clientX - marquee.startX, ev.clientY - marquee.startY) < 4) return;
      marquee.dragging = true;
      document.body.classList.add("marquee-active");
      document.body.append(marquee.rect);
    }
    ev.preventDefault();
    updateMarquee(ev.clientX, ev.clientY);
  };
  const onUp = () => {
    document.removeEventListener("mousemove", onMove, true);
    document.removeEventListener("mouseup", onUp, true);
    const m = marquee;
    marquee = null;
    document.body.classList.remove("marquee-active");
    m?.rect.remove();
    if (!m) return;
    if (m.dragging) {
      // Commit: keep the class on the intersected rows and store the selection.
      state.selectedBlocks = new Set(m.uids);
      for (const row of document.querySelectorAll(".block-editor .block-row")) {
        row.classList.toggle("block-selected", state.selectedBlocks.has(String(row.dataset.blockUid)));
      }
    } else {
      // A plain click on empty space clears the block selection.
      clearBlockSelection();
    }
  };
  document.addEventListener("mousemove", onMove, true);
  document.addEventListener("mouseup", onUp, true);
}

// A mousedown on empty space around the blocks starts a marquee selection.
// Anything interactive (editables, buttons, inputs, controls, menus) is excluded
// so normal clicks/typing are unaffected.
document.addEventListener("mousedown", (e) => {
  if (e.button !== 0) return;
  if (state.selection.kind !== "page") return;
  const t = e.target;
  if (!(t instanceof Element)) return;
  if (!t.closest("main.main")) return;
  if (t.closest('[contenteditable="true"], button, input, textarea, select, a, .props-panel, .icon-btn, .block-menu, .page-menu, .fmt-bar, .icon-picker, .slash-menu, .linkpage-picker, .sidebar, .topstrip')) return;
  startMarquee(e);
}, true);

// Dragging on a database row cell background draws a row-selection rectangle.
// Interactive controls (inputs, buttons, checkboxes, row handles) are excluded
// so editing and drag-reordering keep working normally.
document.addEventListener("mousedown", (e) => {
  if (e.button !== 0 || rowMarquee) return;
  if (state.selection.kind !== "database" || !state.selection.data || state.revision) return;
  const t = e.target;
  if (!(t instanceof Element)) return;
  const tr = t.closest(".db-table-editor table.db-grid tbody tr[data-row-id]");
  if (!tr) return;
  const table = tr.closest("table[data-table-id]");
  if (!table) return;
  if (t.closest('input, textarea, select, button, a, [contenteditable="true"], .cell-row-handle, .cell-row-check, .cell-title-inner, .cell-pills-btn, .place-btn, .prop-check')) return;
  startRowMarquee(e, table.dataset.tableId);
}, true);

// ---- Block controls: hover "+", drag handle menu, active highlight ----
let blockMenu = null; // { uid, x, y, submenu: null|"turn" }

function closeBlockMenu() {
  if (!blockMenu) return;
  blockMenu = null;
  document.querySelector(".block-menu")?.remove();
}

/** The blocks a block-menu action applies to: the whole marquee selection if
 *  the right-clicked block is part of it, otherwise just that block. */
function blockMenuGroup(block, blocks) {
  if (state.selectedBlocks.has(String(block.__uid)) && state.selectedBlocks.size > 1) {
    return blocks.filter((b) => state.selectedBlocks.has(String(b.__uid)));
  }
  return [block];
}

function renderBlockMenu() {
  document.querySelector(".block-menu")?.remove();
  if (!blockMenu) return;
  const blocks = editorBlocks();
  const block = blocks.find((b) => b.__uid === blockMenu.uid);
  if (!block) { closeBlockMenu(); return; }
  const group = blockMenuGroup(block, blocks);
  const multi = group.length > 1;
  const menu = el("div", { class: "block-menu", style: `left:${blockMenu.x}px; top:${blockMenu.y}px` });
  if (multi) {
    menu.append(el("div", { class: "block-menu-head" }, `${group.length} blocks selected`));
  }

  const item = (label, onClick, extra) =>
    el("button", { class: `block-menu-item${extra ? " " + extra : ""}`, onmousedown: (e) => { e.preventDefault(); onClick(); } }, label);

  if (!multi && block.type === "code") {
    menu.append(
      item(`${block.line_numbers ? "✓ " : ""}Line numbers`, () => {
        block.line_numbers = !block.line_numbers;
        closeBlockMenu();
        blocksCommit();
        rerenderMain();
      }),
    );
  }
  if (!multi && block.type === "link") {
    const info = parseLinkLine(block.text || "");
    if (info) {
      const setStyle = (style) => { applyLinkBlock(block, style, info.url, info.meta); closeBlockMenu(); };
      menu.append(
        ...(youtubeId(info.url) ? [item(`${info.style === "embed" ? "✓ " : ""}Link style: Player`, () => setStyle("embed"))] : []),
        item(`${info.style === "card" ? "✓ " : ""}Link style: Card`, () => setStyle("card")),
        item(`${info.style === "url" ? "✓ " : ""}Link style: URL`, () => setStyle("url")),
        item(`${info.style === "title" ? "✓ " : ""}Link style: Title`, () => setStyle("title")),
        el("div", { class: "menu-sep" }),
        item("Open link", () => { closeBlockMenu(); api.openExternal(info.url); }),
        item("Copy link", () => { closeBlockMenu(); navigator.clipboard?.writeText(info.url).catch(() => {}); }),
      );
    }
  }
  if (!multi && block.type === "image") {
    const info = parseImageLine(block.text || "");
    if (block.__prevAnnotatePath) {
      menu.append(item("Undo annotate", () => {
        if (!info) return;
        block.text = formatImageLine({ alt: info.alt, path: block.__prevAnnotatePath, width: info.width, crop: info.crop });
        delete block.__prevAnnotatePath;
        closeBlockMenu();
        blocksCommit();
        rerenderMain();
      }));
    }
    menu.append(
      item("Edit (crop / draw)…", () => { closeBlockMenu(); openImageAnnotator(block, block.__uid); }),
      item("Reset crop", () => {
        if (!info) return;
        block.text = formatImageLine({ alt: info.alt, path: info.path, width: info.width, crop: null });
        closeBlockMenu();
        blocksCommit();
        rerenderMain();
      }, info && info.crop ? "" : "disabled"),
    );
  }
  if (!multi && LIST_TYPES.has(block.type)) {
    menu.append(
      item("Indent", () => {
        if (indentBlock(block, blocks)) {
          closeBlockMenu();
          blocksCommit();
          rerenderMain();
          focusBlock(block.__uid, "end");
        }
      }, (block.depth || 0) >= 8 ? "disabled" : ""),
      item("Outdent", () => {
        if (outdentBlock(block)) {
          closeBlockMenu();
          blocksCommit();
          rerenderMain();
          focusBlock(block.__uid, "end");
        }
      }, (block.depth || 0) === 0 ? "disabled" : ""),
    );
  }

  if (!multi && block.type === "inlinedb") {
    const cfg = parseInlineConfig(block.text);
    if (cfg) {
      menu.append(
        item(`${cfg.full_width ? "✓ " : ""}Full width`, () => {
          closeBlockMenu();
          toggleBlockFullWidth(block, blocks);
          blocksCommit();
          rerenderMain();
        }),
        el("div", { class: "menu-sep" }),
      );
    }
  }
  if (!multi && block.type === "table") {
    const m = parseTable(block.text);
    const addRowAtEnd = () => { tableCommit(block, insertRow(m, m.rows.length)); tableRerender(block); };
    const addColAtEnd = () => { tableCommit(block, insertCol(m, m.columns.length)); tableRerender(block); };
    menu.append(
      item(`${m.full_width ? "✓ " : ""}Full width`, () => {
        closeBlockMenu();
        toggleBlockFullWidth(block, blocks);
        blocksCommit();
        rerenderMain();
      }),
      el("div", { class: "menu-sep" }),
      item(`${m.headerRow ? "✓ " : ""}Header row`, () => { closeBlockMenu(); tableCommit(block, toggleHeaderRow(m)); tableRerender(block); }),
      item(`${m.headerCol ? "✓ " : ""}Header column`, () => { closeBlockMenu(); tableCommit(block, toggleHeaderCol(m)); tableRerender(block); }),
      el("div", { class: "menu-sep" }),
      item("Add row", () => { closeBlockMenu(); addRowAtEnd(); }),
      item("Add column", () => { closeBlockMenu(); addColAtEnd(); }),
      el("div", { class: "menu-sep" }),
    );
  }

  // Copy / Cut / Paste: the whole group when several blocks are selected,
  // otherwise just this block.
  menu.append(
    item("Copy", () => { copyBlocks(group); closeBlockMenu(); }),
    item("Cut", () => {
      copyBlocks(group);
      if (multi) {
        deleteSelectedBlocks();
      } else {
        deleteBlocksByUids([String(block.__uid)]);
      }
      closeBlockMenu();
      showToast(`Cut ${group.length} block(s)`);
    }),
    appClipboard ? item("Paste", () => { pasteCopiedBlocks(); closeBlockMenu(); }) : "",
  );

  menu.append(
    item("Duplicate", () => {
      const lastIdx = blocks.indexOf(group[group.length - 1]);
      const copies = group.map((b) => {
        const copy = { ...b };
        copy.__uid = blockEditorData().__uid.next++;
        return copy;
      });
      blocks.splice(lastIdx + 1, 0, ...copies);
      closeBlockMenu();
      blocksCommit();
      rerenderMain();
    }),
    item("Delete", () => {
      if (multi) {
        deleteSelectedBlocks();
        closeBlockMenu();
        return;
      }
      // Always keep at least one block so there is something to type into.
      const idx = blocks.indexOf(block);
      if (blocks.length === 1) {
        block.type = "paragraph";
        block.text = "";
        block.checked = false;
      } else {
        blocks.splice(idx, 1);
      }
      closeBlockMenu();
      blocksCommit();
      rerenderMain();
    }),
    item("Turn into ▸", () => {
      blockMenu.submenu = blockMenu.submenu === "turn" ? null : "turn";
      renderBlockMenu();
    }),
    !multi ? item("Columns ▸", () => {
      blockMenu.submenu = blockMenu.submenu === "columns" ? null : "columns";
      renderBlockMenu();
    }) : "",
  );

  if (blockMenu.submenu === "columns" && !multi) {
    const inRow = (block.columns || 0) >= 2;
    const row = inRow ? columnRowOf(block, blocks) : null;
    const col = block.column || 0;
    const sub = el("div", { class: "block-menu block-submenu", style: `left:${blockMenu.x + 200}px; top:${blockMenu.y}px` });
    const colItem = (label, op, disabled) =>
      el("button", {
        class: `block-menu-item${disabled ? " disabled" : ""}`,
        onmousedown: (e) => {
          e.preventDefault();
          if (disabled) return;
          const focusUid = columnsOp(block, blocks, op);
          if (focusUid == null) return;
          closeBlockMenu();
          blocksCommit();
          rerenderMain();
          if (op !== "add-left" && op !== "add-right" && op !== "move-left" && op !== "move-right") focusBlock(block.__uid, "end");
        },
      }, label);
    sub.append(
      colItem("Move left", "move-left", inRow && col === 0),
      colItem("Move right", "move-right", inRow && col >= row.n - 1),
      el("div", { class: "menu-sep" }),
      colItem("Add column left", "add-left", inRow && row.n >= 4),
      colItem("Add column right", "add-right", inRow && row.n >= 4),
      el("div", { class: "menu-sep" }),
      colItem("Remove from columns", "remove", !inRow),
    );
    menu.append(sub);
  }

  if (blockMenu.submenu === "turn") {
    const sub = el("div", { class: "block-menu block-submenu", style: `left:${blockMenu.x + 200}px; top:${blockMenu.y}px` });
    const turnTypes = ["paragraph", "h1", "h2", "h3", "h4", "bullet", "numbered", "todo", "quote", "code", "divider", "table"];
    for (const t of turnTypes) {
      const c = BLOCK_COMMANDS.find((x) => x.type === t);
      if (!c) continue;
      const current = !multi && block.type === t;
      sub.append(
        el("button", {
          class: `block-menu-item${current ? " current" : ""}`,
          onmousedown: (e) => {
            e.preventDefault();
            turnBlockInto(group, t);
          },
        }, c.label),
      );
    }
    menu.append(sub);
  }

  document.body.append(menu);
}

/** Convert one block (or every block in a group) to another block type. */
function turnBlockInto(blocksOrOne, type) {
  const blocks = Array.isArray(blocksOrOne) ? blocksOrOne : [blocksOrOne];
  for (const block of blocks) {
    const wasTable = block.type === "table";
    block.type = type;
    if (type === "divider") block.text = "";
    if (type === "table") block.text = serializeTable(createTable(3, 3));
    if (type === "todo") block.checked = !!block.checked;
    if (type !== "paragraph" && type !== "divider" && block.depth) block.depth = block.depth;
    if (wasTable && type !== "table") block.text = "";
  }
  closeBlockMenu();
  blocksCommit();
  rerenderMain();
  if (type !== "divider" && type !== "table") focusBlock(blocks[0].__uid, "end");
}

/** Indent a list block (Tab). Clamped: can only go one level deeper than the previous block. */
function indentBlock(block, blocks) {
  if (!LIST_TYPES.has(block.type)) return false;
  const idx = blocks.indexOf(block);
  const depth = block.depth || 0;
  const prev = idx > 0 ? blocks[idx - 1] : null;
  const maxDepth = prev && LIST_TYPES.has(prev.type) ? (prev.depth || 0) + 1 : 1;
  const next = Math.min(depth + 1, maxDepth, 8);
  if (next === depth) return false;
  block.depth = next;
  return true;
}

/** Outdent a list block (Shift+Tab), down to depth 0. */
function outdentBlock(block) {
  if (!LIST_TYPES.has(block.type)) return false;
  const depth = block.depth || 0;
  if (depth === 0) return false;
  block.depth = depth - 1;
  if (block.depth === 0) delete block.depth;
  return true;
}

function setActiveBlock(uid) {
  if (state.activeBlockUid === uid) return;
  state.activeBlockUid = uid;
  for (const row of document.querySelectorAll(".block-row")) {
    row.classList.toggle("block-active", row.dataset.blockUid === String(uid));
  }
}

function insertBlockBelow(block, blocks) {
  const idx = blocks.indexOf(block);
  const nb = newBlock("paragraph", "");
  nb.__uid = blockEditorData().__uid.next++;
  blocks.splice(idx + 1, 0, nb);
  blocksCommit();
  rerenderMain();
  focusBlock(nb.__uid, "end");
}

// ---- Code blocks: language picker, highlight, line numbers, copy ----------
const CODE_LANGUAGES = [
  ["", "Plain text"], ["javascript", "JavaScript"], ["typescript", "TypeScript"], ["python", "Python"],
  ["rust", "Rust"], ["json", "JSON"], ["bash", "Bash"], ["shell", "Shell"], ["css", "CSS"],
  ["xml", "HTML / XML"], ["sql", "SQL"], ["yaml", "YAML"], ["markdown", "Markdown"], ["go", "Go"],
  ["c", "C"], ["cpp", "C++"], ["java", "Java"], ["kotlin", "Kotlin"], ["php", "PHP"], ["ruby", "Ruby"],
  ["swift", "Swift"], ["csharp", "C#"], ["dockerfile", "Dockerfile"], ["ini", "TOML / INI"],
  ["powershell", "PowerShell"], ["lua", "Lua"], ["r", "R"], ["scala", "Scala"], ["dart", "Dart"],
  ["graphql", "GraphQL"],
];

/** Highlight code with hljs (falls back to escaped plain text). */
function highlightCode(text, lang) {
  const safeLang = lang && hljs.getLanguage(lang) ? lang : null;
  try {
    if (safeLang) return hljs.highlight(text, { language: safeLang, ignoreIllegals: true }).value;
  } catch { /* fall through */ }
  return escapeHtml(text || "");
}

/** Update just the highlighted <pre> behind a code textarea (no full re-render). */
function updateCodeHighlight(codeBlockEl, text, lang) {
  const pre = codeBlockEl.querySelector(".code-hl code");
  if (pre) pre.innerHTML = highlightCode(text, lang);
  const gutter = codeBlockEl.querySelector(".code-gutter");
  if (gutter) {
    const n = text.split("\n").length;
    gutter.textContent = Array.from({ length: n }, (_, i) => String(i + 1)).join("\n");
  }
}

/** Render the code block component: language picker (top-left), copy (top-right),
 *  optional line-number gutter, highlighted <pre> behind a transparent textarea. */
function renderCodeBlock(block, uid, blocks) {
  const text = block.text || "";
  const lang = block.lang || "";
  const codeBlockEl = el("div", { class: "code-block" });

  // Top-left: language selector.
  const select = el("select", { class: "code-lang", title: "Language" },
    ...CODE_LANGUAGES.map(([val, label]) => el("option", { value: val, selected: val === lang ? "selected" : null }, label)),
  );
  select.addEventListener("change", () => {
    block.lang = select.value || undefined;
    if (!block.lang) delete block.lang;
    updateCodeHighlight(codeBlockEl, block.text || "", block.lang);
    blocksCommit();
    codeInput.focus();
  });

  // Top-right: copy to clipboard.
  const copyBtn = el("button", {
    class: "code-copy", title: "Copy code",
    onmousedown: (e) => {
      e.preventDefault();
      try { navigator.clipboard.writeText(block.text || "").catch(() => {}); } catch { /* ignore */ }
      showToast("Copied code");
    },
  }, "⧉ Copy");

  const toolbar = el("div", { class: "code-toolbar" }, select, el("span", { class: "code-spacer" }), copyBtn);

  // Gutter (line numbers) — shown when block.line_numbers is set.
  const lineCount = text.split("\n").length;
  const gutter = el("pre", {
    class: "code-gutter",
    "aria-hidden": "true",
    "data-linenos": block.line_numbers ? "1" : null,
  }, Array.from({ length: lineCount }, (_, i) => String(i + 1)).join("\n"));
  if (!block.line_numbers) gutter.style.display = "none";

  // Highlighted display layer + transparent textarea input layer.
  const pre = el("pre", { class: "code-hl" }, el("code", { class: "hljs" }));
  pre.firstChild.innerHTML = highlightCode(text, lang);

  const codeInput = el("textarea", { class: "code-input", spellcheck: "false", wrap: "off", "data-uid": String(uid) });
  codeInput.value = text;

  const autoSize = () => {
    codeInput.style.height = "auto";
    codeInput.style.height = `${Math.max(codeInput.scrollHeight, 22)}px`;
  };
  codeInput.addEventListener("input", () => {
    const newText = codeInput.value;
    block.text = newText;
    updateCodeHighlight(codeBlockEl, newText, block.lang);
    autoSize();
    blocksCommit();
  });
  codeInput.addEventListener("scroll", () => {
    // Sync horizontal scroll with the highlight layer behind the textarea.
    pre.style.transform = `translateX(${-codeInput.scrollLeft}px)`;
  });
  codeInput.addEventListener("focus", () => setActiveBlock(uid));
  codeInput.addEventListener("keydown", (e) => onCodeKeydown(e, block, uid, blocks, codeInput));
  codeInput.addEventListener("blur", () => {
    block.text = codeInput.value;
    blocksCommit();
  });

  const body = el("div", { class: "code-body" }, gutter, el("div", { class: "code-layers" }, pre, codeInput));
  codeBlockEl.append(toolbar, body);
  requestAnimationFrame(autoSize);
  return codeBlockEl;
}

/** Keyboard handling for the code textarea: Tab/Shift+Tab indentation, Enter
 *  auto-indent, caret navigation out of the block at the edges. */
function onCodeKeydown(e, block, uid, blocks, input) {
  const start = input.selectionStart;
  const end = input.selectionEnd;
  const value = input.value;
  const setRange = (pos) => { input.selectionStart = input.selectionEnd = pos; };
  const sync = () => {
    block.text = input.value;
    const cb = input.closest(".code-block");
    if (cb) updateCodeHighlight(cb, input.value, block.lang);
    input.style.height = "auto";
    input.style.height = `${Math.max(input.scrollHeight, 22)}px`;
    blocksCommit();
  };
  const INDENT = "  ";

  if (e.key === "Tab") {
    e.preventDefault();
    const lineStart = value.lastIndexOf("\n", start - 1) + 1;
    if (e.shiftKey) {
      // Outdent: remove up to one indent level from lines touched by the selection.
      const lineEnd = end === start || end === 0 ? value.indexOf("\n", end) : end;
      const stop = lineEnd === -1 ? value.length : lineEnd;
      const seg = value.slice(lineStart, stop);
      const dedented = seg.replace(/^( {1,2}|\t)/gm, "");
      input.value = value.slice(0, lineStart) + dedented + value.slice(stop);
      const removed = seg.length - dedented.length;
      input.selectionStart = Math.max(lineStart, start - Math.min(INDENT.length, start - lineStart));
      input.selectionEnd = Math.max(input.selectionStart, end - removed);
      sync();
      return;
    }
    if (end > start && value.slice(lineStart, end).includes("\n")) {
      // Indent every selected line.
      const lineEnd = value.indexOf("\n", end);
      const stop = lineEnd === -1 ? value.length : lineEnd;
      const seg = value.slice(lineStart, stop).replace(/^/gm, INDENT);
      input.value = value.slice(0, lineStart) + seg + value.slice(stop);
      input.selectionStart = start + INDENT.length;
      input.selectionEnd = end + (seg.length - (stop - lineStart));
    } else {
      input.value = value.slice(0, start) + INDENT + value.slice(end);
      setRange(start + INDENT.length);
    }
    sync();
    return;
  }

  if (e.key === "Enter" && !e.shiftKey) {
    // Auto-indent: newline + leading whitespace of the current line.
    e.preventDefault();
    const lineStart = value.lastIndexOf("\n", start - 1) + 1;
    const before = value.slice(lineStart, start);
    const indent = (/^\s*/.exec(before) || [""])[0];
    const insertion = "\n" + indent;
    input.value = value.slice(0, start) + insertion + value.slice(end);
    setRange(start + insertion.length);
    sync();
    return;
  }

  if (e.key === "ArrowUp" && start === 0 && input.selectionEnd === 0) {
    const j = prevNonDividerIndex(blocks, blocks.indexOf(block));
    if (j >= 0) { e.preventDefault(); focusBlock(blocks[j].__uid, "end"); }
    return;
  }
  if (e.key === "ArrowDown" && start === value.length && end === value.length) {
    const j = nextNonDividerIndex(blocks, blocks.indexOf(block));
    if (j >= 0) { e.preventDefault(); focusBlock(blocks[j].__uid, "start"); }
    return;
  }
  if (e.key === "ArrowLeft" && start === 0 && end === 0) {
    const j = prevNonDividerIndex(blocks, blocks.indexOf(block));
    if (j >= 0) { e.preventDefault(); focusBlock(blocks[j].__uid, "end"); }
    return;
  }
  if (e.key === "ArrowRight" && start === value.length && end === value.length) {
    const j = nextNonDividerIndex(blocks, blocks.indexOf(block));
    if (j >= 0) { e.preventDefault(); focusBlock(blocks[j].__uid, "start"); }
    return;
  }
  if (e.key === "Backspace" && start === 0 && end === 0) {
    // At the very start of the code block: merge the code into the previous block.
    const idx = blocks.indexOf(block);
    if (idx > 0 && blocks[idx - 1].type !== "divider") {
      e.preventDefault();
      const prev = blocks[idx - 1];
      prev.text = (prev.text || "") + (block.text || "");
      delete block.text;
      blocks.splice(idx, 1);
      blocksCommit();
      rerenderMain();
      focusBlock(prev.__uid, "end");
    }
  }
}

function prevNonDividerIndex(blocks, idx) {
  let j = idx - 1;
  while (j >= 0 && blocks[j].type === "divider") j--;
  return j;
}
function nextNonDividerIndex(blocks, idx) {
  let j = idx + 1;
  while (j < blocks.length && blocks[j].type === "divider") j++;
  return j >= blocks.length ? -1 : j;
}

// ---- Column layouts (up to 4 equal-width columns per row) -------------------
let columnGroupSeq = 0;
function newColumnGroupId() {
  columnGroupSeq += 1;
  return `cg-${Date.now().toString(36)}-${columnGroupSeq}`;
}

/** The contiguous run of blocks that share a column group with `block`. */
function columnRowOf(block, blocks) {
  if ((block.columns || 0) < 2) return null;
  const idx = blocks.indexOf(block);
  if (idx < 0) return null;
  const group = block.column_group;
  let start = idx;
  while (start > 0 && blocks[start - 1].columns === block.columns && (!group || blocks[start - 1].column_group === group)) start--;
  let end = idx + 1;
  while (end < blocks.length && blocks[end].columns === block.columns && (!group || blocks[end].column_group === group)) end++;
  return { start, end, n: block.columns, group, rowBlocks: blocks.slice(start, end) };
}

function newEmptyBlock() {
  const nb = newBlock("paragraph", "");
  nb.__uid = blockEditorData().__uid.next++;
  return nb;
}

/** Render block rows, wrapping column groups into a CSS grid row with equal columns. */
function renderBlocksForEditor() {
  const blocks = editorBlocks();
  const out = [];
  let i = 0;
  while (i < blocks.length) {
    const b = blocks[i];
    if ((b.columns || 0) >= 2) {
      const row = columnRowOf(b, blocks);
      const n = row.n;
      const cells = [];
      for (let c = 0; c < n; c++) {
        const colBlocks = row.rowBlocks.filter((x) => (x.column || 0) === c);
        cells.push(el("div", { class: "column-cell", "data-column": String(c) },
          ...colBlocks.map((cb) => renderBlockRow(cb, blocks.indexOf(cb), blocks)),
        ));
      }
      out.push(el("div", { class: "column-row", "data-columns": String(n), style: `grid-template-columns:repeat(${n},minmax(0,1fr))` }, ...cells));
      i = row.end;
    } else {
      out.push(renderBlockRow(b, i, blocks));
      i++;
    }
  }
  return out;
}

/** Column menu operations. Returns true when the page changed. */
function columnsOp(block, blocks, op) {
  const inRow = (block.columns || 0) >= 2;
  if (op === "add-right" || op === "add-left") {
    if (!inRow) {
      const groupId = newColumnGroupId();
      const nb = newEmptyBlock();
      block.columns = 2;
      block.column_group = groupId;
      block.column = op === "add-left" ? 1 : 0;
      nb.columns = 2;
      nb.column_group = groupId;
      nb.column = op === "add-left" ? 0 : 1;
      blocks.splice(blocks.indexOf(block) + 1, 0, nb);
      return nb.__uid;
    }
    const row = columnRowOf(block, blocks);
    if (row.n >= 4) return null;
    const n = row.n + 1;
    for (const rb of row.rowBlocks) rb.columns = n;
    const nb = newEmptyBlock();
    nb.columns = n;
    nb.column_group = row.group || (row.rowBlocks[0].column_group = newColumnGroupId());
    if (op === "add-right") {
      nb.column = n - 1;
      blocks.splice(row.end, 0, nb);
    } else {
      for (const rb of row.rowBlocks) rb.column = (rb.column || 0) + 1;
      nb.column = 0;
      blocks.splice(row.start, 0, nb);
    }
    return nb.__uid;
  }
  if (op === "move-left" || op === "move-right") {
    if (!inRow) {
      // Moving a full-width block left/right of "nothing": create a 2-column row
      // with an empty block on the other side.
      const groupId = newColumnGroupId();
      const nb = newEmptyBlock();
      block.columns = 2;
      block.column_group = groupId;
      block.column = op === "move-left" ? 0 : 1;
      nb.columns = 2;
      nb.column_group = groupId;
      nb.column = op === "move-left" ? 1 : 0;
      blocks.splice(blocks.indexOf(block) + 1, 0, nb);
      return nb.__uid;
    }
    const row = columnRowOf(block, blocks);
    const c = block.column || 0;
    const target = op === "move-left" ? c - 1 : c + 1;
    if (target < 0 || target >= row.n) return null;
    for (const rb of row.rowBlocks) {
      if ((rb.column || 0) === c) rb.column = target;
      else if ((rb.column || 0) === target) rb.column = c;
    }
    return block.__uid;
  }
  if (op === "remove") {
    if (!inRow) return null;
    const row = columnRowOf(block, blocks);
    const c = block.column || 0;
    const idx = blocks.indexOf(block);
    blocks.splice(idx, 1);
    // Remove the whole column: any other blocks in the same column leave the row too.
    const sameCol = row.rowBlocks.filter((rb) => rb !== block && (rb.column || 0) === c);
    for (const rb of sameCol) { blocks.splice(blocks.indexOf(rb), 1); }
    const remaining = row.rowBlocks.filter((rb) => rb !== block && !sameCol.includes(rb));
    const n = remaining.length ? Math.max(...remaining.map((rb) => (rb.column || 0) + 1)) : 0;
    // Re-index remaining columns (0..n-1 compacted) and set the new count.
    const usedCols = [...new Set(remaining.map((rb) => rb.column || 0))].sort((a, b) => a - b);
    if (usedCols.length >= 2) {
      for (const rb of remaining) {
        rb.column = usedCols.indexOf(rb.column || 0);
        rb.columns = usedCols.length;
      }
    } else {
      for (const rb of remaining) { rb.columns = 0; rb.column = 0; delete rb.column_group; }
    }
    // Put the removed block (and its column companions) after the row as plain blocks.
    const insertAt = Math.min(blocks.length, row.end - row.rowBlocks.length + remaining.length);
    const detached = [block, ...sameCol];
    for (const d of detached) { d.columns = 0; d.column = 0; delete d.column_group; }
    blocks.splice(insertAt, 0, ...detached);
    return block.__uid;
  }
  return null;
}

// ---- Image blocks: render, resize, insert (drag/drop, paste, /image) -------
function assetFileUrl(rel) {
  return attachmentUrl(rel);
}

/** Render an image block with width + non-destructive crop applied. */
function renderImageBlock(block, uid, blocks) {
  const info = parseImageLine(block.text || "");
  const wrap = el("div", { class: "image-wrap" });
  if (!info) { wrap.append(el("span", { class: "image-missing" }, "Invalid image")); return wrap; }
  const img = el("img", { src: assetFileUrl(info.path), alt: info.alt || "", draggable: "false" });
  wrap.append(img);
  // Crop is a viewport over the full image: viewport shows the (l..1-r, t..1-b)
  // region of the scaled image, via transform on the inner img.
  const view = el("div", { class: "image-view" }, img);
  wrap.append(view);
  // Crop = viewport showing the (l..1-r, t..1-b) region. Inner img is scaled
  // so the full source fills viewport width / cw; viewport aspect must match
  // the source's own aspect * crop ratios (not cw/ch), so we need natural size.
  const apply = (width, crop) => {
    const fill = info.fill === "container";
    wrap.classList.toggle("fill", fill);
    if (fill) {
      // Fill mode: width tracks the containing block/column at 100%.
      wrap.style.width = "";
      wrap.style.display = "block";
    } else if (width) {
      wrap.style.width = `${width}px`;
    } else {
      wrap.style.width = "";
    }
    wrap.classList.toggle("sized", !!width && !fill);
    wrap.classList.toggle("cropped", !!crop);
    const lay = () => {
      if (!crop) {
        view.style.aspectRatio = ""; img.style.width = ""; img.style.transform = "";
        return;
      }
      const [l, t, r, b] = crop;
      const cw = 1 - l - r, ch = 1 - t - b;
      if (cw <= 0.01 || ch <= 0.01) return;
      const g = cropGeometry(crop, img.naturalWidth || 0, img.naturalHeight || 0);
      view.style.aspectRatio = g.aspectRatio;
      img.style.width = `${g.imgWidthPct}%`;
      img.style.transform = `translate(${g.translateXPct}%, ${g.translateYPct}%)`;
    };
    if (crop && !(img.naturalWidth && img.naturalHeight) && !img.__onloadHooked) {
      img.__onloadHooked = true;
      img.addEventListener("load", () => apply(info.width, info.crop), { once: true });
    }
    lay();
    return img;
  };
  apply(info.width, info.crop);
  // Keep an explicit width within its container when the window/panel resizes.
  const clampToContainer = () => {
    if (info.fill === "container") return; // CSS keeps it at 100% of the container
    if (info.width) {
      const max = containerWidth();
      if (info.width > max) { info.width = max; wrap.style.width = `${max}px`; }
    }
  };
  const hostEl = () => wrap.closest(".block-row") || wrap.closest(".block-editor");
  const ro = new ResizeObserver(() => {
    if (!wrap.isConnected) { ro.disconnect(); return; }
    clampToContainer();
  });
  if (hostEl()) ro.observe(hostEl());
  const natural = () => img.naturalWidth || 600;
  // Cap = width of the block row the image lives in — which is the column cell
  // inside a column layout, or the editor column otherwise. Measured live so
  // column resizes / panel toggles / window resizes are honoured.
  const containerWidth = () => {
    const host = wrap.closest(".block-row") || wrap.closest(".block-editor");
    const r = host?.getBoundingClientRect();
    if (!r || !r.width) return 720;
    // The wrap has 3px padding on each side.
    return Math.max(40, Math.floor(r.width - 6));
  };
  const clampWidth = (w) => Math.round(Math.max(40, Math.min(w, containerWidth())));
  // Snap zone around the image's natural width (px on each side) while dragging.
  const SNAP_PX = 14;
  const snapToNatural = (w, nw) => (Math.abs(w - nw) <= SNAP_PX ? nw : w);
  const commit = (width, crop) => {
    block.text = formatImageLine({ alt: info.alt, path: info.path, width: info.width || null, crop: crop ?? info.crop, fill: info.fill || null });
    // keep current effective width as persisted value when resized
    if (width) block.text = formatImageLine({ alt: info.alt, path: info.path, width, crop: crop ?? info.crop, fill: info.fill || null });
    blocksCommit();
  };
  const handle = (side) => el("div", {
    class: `image-resize-handle ${side}`,
    title: "Drag to resize (snaps to original size)",
    onmousedown: (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      // Resizing explicitly leaves fill mode.
      if (info.fill === "container") { info.fill = null; wrap.classList.remove("fill"); wrap.style.display = ""; }
      const startW = wrap.getBoundingClientRect().width || natural();
      const startX = ev.clientX;
      const onMove = (mv) => {
        let w = clampWidth(startW + (side === "w" ? -(mv.clientX - startX) : mv.clientX - startX));
        // Magnetic snap to the image's natural width (crop width when cropped).
        const nw = natural();
        const nwVisible = info.crop ? Math.max(40, Math.round(nw * (1 - info.crop[0] - info.crop[2]))) : nw;
        w = snapToNatural(w, nwVisible);
        wrap.style.width = `${w}px`;
        wrap.classList.toggle("snap-natural", w === nwVisible);
        info.width = w;
      };
      const onUp = () => {
        document.removeEventListener("mousemove", onMove);
        document.removeEventListener("mouseup", onUp);
        wrap.classList.remove("snap-natural");
        commit(info.width, info.crop);
      };
      document.addEventListener("mousemove", onMove);
      document.addEventListener("mouseup", onUp);
    },
  });
  wrap.append(handle("e"), handle("w"));
  // Toolbar overlay on the selected image: icon buttons — fill-container
  // toggle (stretch icon) and Edit (crop / draw).
  const iconBtn = (title, svg) => {
    const b = el("button", { class: "image-tool-btn image-icon-btn", title });
    b.innerHTML = svg;
    return b;
  };
  const STRETCH_SVG = '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.8 8h12.4"/><path d="M4.4 5.4 1.8 8l2.6 2.6"/><path d="M11.6 5.4 14.2 8l-2.6 2.6"/></svg>';
  const EDIT_SVG = '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.6 3.2 12.8 6.4"/><path d="M3 13l.9-3 6.6-6.6a1.1 1.1 0 0 1 1.6 0l1.5 1.5a1.1 1.1 0 0 1 0 1.6L7 13.1z"/></svg>';
  const fillBtn = iconBtn("Always fill the container width", STRETCH_SVG);
  fillBtn.classList.toggle("active", info.fill === "container");
  fillBtn.onmousedown = (ev) => {
    ev.preventDefault(); ev.stopPropagation();
    info.fill = info.fill === "container" ? null : "container";
    fillBtn.classList.toggle("active", info.fill === "container");
    if (info.fill === "container") { info.width = null; }
    apply(info.width, info.crop);
    commit(info.width, info.crop);
  };
  const editBtn = iconBtn("Edit image (crop and draw)", EDIT_SVG);
  editBtn.onmousedown = (ev) => { ev.preventDefault(); ev.stopPropagation(); openImageAnnotator(block, uid); };
  const tools = el("div", { class: "image-tools" }, fillBtn, editBtn);
  wrap.append(tools);
  wrap.onmousedown = (ev) => {
    if (ev.target.closest(".image-resize-handle, .image-tools")) return;
    ev.preventDefault();
    ev.stopPropagation();
    document.querySelectorAll(".image-wrap.selected").forEach((w) => w.classList.remove("selected"));
    wrap.classList.add("selected");
    // Selecting the image also selects its block row so Delete/Backspace removes it.
    selectBlockForKeyboard(uid);
  };
  return wrap;
}

// ---- Image annotation editor (Markup-style layers → flattened on Apply) ----
const ANNOTATE_COLORS = ["#ff4d4f", "#ffd166", "#4ade80", "#60a5fa", "#ffffff", "#111111"];
const ANNOTATE_STROKES = [2, 4, 8];
const ANNOTATE_TEXT_SIZES = [0.04, 0.06, 0.09, 0.14]; // fraction of image height
let annotator = null; // { overlay, layers, redo, tool, color, stroke, selectedId, ... }

/** Parse "#rrggbb" / "rgb(r,g,b)" to a normalized "#rrggbb" (or null). */
function normalizeColor(input) {
  const s = String(input || "").trim();
  let m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s);
  if (m) {
    const h = m[1].length === 3 ? m[1].split("").map((c) => c + c).join("") : m[1];
    return "#" + h.toLowerCase();
  }
  m = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/i.exec(s);
  if (m) {
    const v = [m[1], m[2], m[3]].map((n) => Math.min(255, Number(n)));
    return "#" + v.map((n) => n.toString(16).padStart(2, "0")).join("");
  }
  return null;
}

function svgEl(tag, attrs = {}) {
  const n = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined) n.setAttribute(k, String(v));
  return n;
}

/** Build an SVG element for one layer inside a w×h box (mirrors drawLayers). */
function svgLayerEl(layer, w, h) {
  const color = layer.color || ANNOTATE_COLORS[0];
  const lw = strokePx(layer.stroke || 1, w, h);
  switch (layer.kind) {
    case "rect": {
      const x = Math.min(layer.x, layer.x + layer.w) * w, y = Math.min(layer.y, layer.y + layer.h) * h;
      const cx = (layer.x + layer.w / 2) * w, cy = (layer.y + layer.h / 2) * h;
      const rot = layer.rot ? ` rotate(${layer.rot} ${cx} ${cy})` : "";
      return svgEl("rect", { x, y, width: Math.abs(layer.w) * w, height: Math.abs(layer.h) * h, fill: "none", stroke: color, "stroke-width": lw, "stroke-linejoin": "round", transform: rot || null });
    }
    case "ellipse": {
      const cx = (layer.x + layer.w / 2) * w, cy = (layer.y + layer.h / 2) * h;
      const rot = layer.rot ? ` rotate(${layer.rot} ${cx} ${cy})` : "";
      return svgEl("ellipse", { cx, cy, rx: Math.abs(layer.w / 2) * w, ry: Math.abs(layer.h / 2) * h, fill: "none", stroke: color, "stroke-width": lw, transform: rot || null });
    }
    case "line": {
      const pts = linePoints(layer, 24).map(([x, y]) => `${x * w},${y * h}`).join(" ");
      return svgEl("polyline", { points: pts, fill: "none", stroke: color, "stroke-width": lw, "stroke-linejoin": "round", "stroke-linecap": "round" });
    }
    case "arrow": {
      const g = svgEl("g");
      const pts = linePoints(layer, 24);
      const xy = pts.map(([x, y]) => `${x * w},${y * h}`).join(" ");
      const chord = Math.hypot(layer.x1 - layer.x0, layer.y1 - layer.y0);
      const headSize = Math.min(Math.max(10, lw * 4), (chord * Math.max(w, h)) * 0.5 || 10);
      g.append(svgEl("polyline", { points: xy, fill: "none", stroke: color, "stroke-width": lw, "stroke-linejoin": "round", "stroke-linecap": "round" }));
      const tip = pts[pts.length - 1];
      const tangent = lineEndTangent(layer);
      const ang = tangent[2];
      const spread = Math.PI / 7;
      const a = [tip[0] + Math.cos(ang + Math.PI - spread) * headSize / w, tip[1] + Math.sin(ang + Math.PI - spread) * headSize / h];
      const b = [tip[0] + Math.cos(ang + Math.PI + spread) * headSize / w, tip[1] + Math.sin(ang + Math.PI + spread) * headSize / h];
      g.append(svgEl("polyline", { points: `${a[0] * w},${a[1] * h} ${tip[0] * w},${tip[1] * h} ${b[0] * w},${b[1] * h}`, fill: "none", stroke: color, "stroke-width": lw, "stroke-linejoin": "round", "stroke-linecap": "round" }));
      return g;
    }
    case "pen": {
      const pts = layer.points || [];
      const ptsStr = pts.map(([x, y]) => `${x * w},${y * h}`).join(" ");
      return svgEl("polyline", { points: ptsStr, fill: "none", stroke: color, "stroke-width": lw, "stroke-linejoin": "round", "stroke-linecap": "round" });
    }
    case "text": {
      const sizePx = Math.max(8, (layer.size || 0.06) * h);
      // Measure + wrap with a scratch canvas so the preview matches the flatten.
      const scratch = svgLayerEl.__scratch || (svgLayerEl.__scratch = document.createElement("canvas").getContext("2d"));
      scratch.font = textFont(layer, sizePx);
      const lines = layer.w ? wrapText(scratch, layer.text || "", layer.w * w) : String(layer.text || "").split("\n");
      const t = svgEl("text", {
        x: layer.x * w, y: layer.y * h, transform: layer.rot ? `rotate(${layer.rot} ${(layer.x + (layer.w || 0) / 2) * w} ${(layer.y + (layer.h || 0) / 2) * h})` : null,
        fill: color, "font-size": sizePx, "font-weight": layer.bold ? 700 : 400,
        "font-style": layer.italic ? "italic" : "normal",
        "font-family": layer.mono ? "ui-monospace, SFMono-Regular, Menlo, monospace" : "system-ui, -apple-system, sans-serif",
        "dominant-baseline": "text-before-edge",
      });
      lines.forEach((line, i) => {
        const ts = svgEl("tspan", { x: layer.x * w, dy: i === 0 ? 0 : sizePx * 1.25 });
        ts.textContent = line;
        t.append(ts);
      });
      return t;
    }
    default:
      return svgEl("g");
  }
}

/** Render the layer list into the editor's SVG preview. */
function renderAnnotateLayers() {
  if (!annotator) return;
  const { svg, layers, selectedId, box } = annotator;
  const w = box.width, h = box.height;
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  svg.setAttribute("width", w);
  svg.setAttribute("height", h);
  const nodes = [];
  if (annotator && annotator.tool === "crop") { svg.replaceChildren(); annotator.onChange?.(); return; }
  for (const layer of layers) {
    // Each layer lives in its own <g> so the selection outline is a sibling
    // (never a child of a <rect>/<ellipse>).
    const g = svgEl("g");
    g.append(svgLayerEl(layer, w, h));
    if (selectedId && layer.id === selectedId) {
      const rot = layer.rot ? ` rotate(${layer.rot} ${(layer.x + (layer.w || 0) / 2) * w} ${(layer.y + (layer.h || 0) / 2) * h})` : null;
      const b = layerBounds(layer);
      const pad = 4 / Math.max(w, h);
      g.append(svgEl("rect", { x: (b.x0 - pad) * w, y: (b.y0 - pad) * h, width: (b.x1 - b.x0 + pad * 2) * w, height: (b.y1 - b.y0 + pad * 2) * h, fill: "none", stroke: "#8fb8ff", "stroke-width": 1.5, "stroke-dasharray": "4 3", "pointer-events": "none", transform: rot }));
      if (layer.kind === "line" || layer.kind === "arrow") {
        const P = (x, y) => [x * w, y * h];
        const [p0, p1] = [P(layer.x0, layer.y0), P(layer.x1, layer.y1)];
        const [mx, my] = P(...lineMidpoint(layer));
        for (const [x, y, cls] of [[p0[0], p0[1], "end"], [p1[0], p1[1], "end"], [mx, my, "bend"]]) {
          const c = svgEl("circle", { cx: x, cy: y, r: 5, class: `annotate-handle annotate-handle-${cls}`, "data-handle": cls });
          g.append(c);
        }
      } else if (layer.kind === "rect" || layer.kind === "ellipse" || layer.kind === "text") {
        // 8 resize handles around the (rotated) bbox + a rotate handle above.
        const hx = [b.x0, (b.x0 + b.x1) / 2, b.x1], hy = [b.y0, (b.y0 + b.y1) / 2, b.y1];
        const names = [["nw", "n", "ne"], ["w", null, "e"], ["sw", "s", "se"]];
        for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
          const name = names[r][c];
          if (!name) continue;
          const [rx, ry] = rotatePoint(hx[c] * w, hy[r] * h, (layer.x + (layer.w || 0) / 2) * w, (layer.y + (layer.h || 0) / 2) * h, (layer.rot || 0) * Math.PI / 180);
          g.append(svgEl("rect", { x: rx - 4, y: ry - 4, width: 8, height: 8, rx: 1.5, class: `annotate-handle annotate-handle-${name}`, "data-handle": name }));
        }
        const cx = (layer.x + (layer.w || 0) / 2) * w, cy = (layer.y + (layer.h || 0) / 2) * h;
        const [rhx, rhy] = rotatePoint(cx, b.y0 * h - 24, cx, cy, (layer.rot || 0) * Math.PI / 180);
        g.append(svgEl("line", { x1: cx, y1: cy, x2: rhx, y2: rhy, stroke: "#8fb8ff", "stroke-width": 1, "pointer-events": "none", transform: rot }));
        g.append(svgEl("circle", { cx: rhx, cy: rhy, r: 5, class: "annotate-handle annotate-handle-rotate", "data-handle": "rotate" }));
      }
    }
    nodes.push(g);
  }
  svg.replaceChildren(...nodes);
  annotator?.onChange?.();
}

function openImageAnnotator(block, uid) {
  closeAnnotator();
  const info = parseImageLine(block.text || "");
  if (!info) return;
  const row = document.querySelector(`[data-block-uid="${uid}"]`);
  if (!row) return;

  // Editor shows the currently visible region (crop applied) fit to the window.
  const crop = info.crop || [0, 0, 0, 0];
  const [cl, ct, cr, cb] = crop;
  const cw = Math.max(0.01, 1 - cl - cr), ch = Math.max(0.01, 1 - ct - cb);
  const imageEl = el("img", { class: "annotate-img", src: assetFileUrl(info.path), alt: "", draggable: "false" });
  const overlay = el("div", { class: "annotate-overlay" });
  const panel = el("div", { class: "annotate-panel" });
  const svg = svgEl("svg", { class: "annotate-svg" });
  const stage = el("div", { class: "annotate-stage" }, imageEl, svg);
  const sizeHint = el("span", { class: "annotate-size" });

  const state = {
    overlay, stage, svg, imageEl, block, uid, info,
    layers: [], redo: [],
    tool: "rect", color: ANNOTATE_COLORS[0], stroke: ANNOTATE_STROKES[1],
    textSize: 0.06, textBold: false, textItalic: false, textMono: false,
    selectedId: null, box: { width: 400, height: 300 }, idSeq: 1,
  };
  annotator = state;
  state.cropDraft = info.crop ? [...info.crop] : null; // pending crop in source fractions

  // ---- Crop overlay (shown when the Crop tool is active over the full source) ----
  let cropLayer = null;
  let cropDrag = null;
  const renderCropOverlay = () => {
    cropLayer?.remove();
    cropLayer = null;
    if (state.tool !== "crop") return;
    const w = state.box.width, h = state.box.height;
    const layer = svgEl("g", { class: "annotate-crop-layer" });
    // Dim everything, punch a hole via 4 shade rects around the selection.
    const [l, t, r, b] = state.cropSel || [0, 0, 0, 0];
    const x0 = l * w, y0 = t * h, x1 = (1 - r) * w, y1 = (1 - b) * h;
    const shade = (x, y, ww, hh) => svgEl("rect", { x, y, width: Math.max(0, ww), height: Math.max(0, hh), fill: "rgba(10,12,16,0.6)", "pointer-events": "none" });
    layer.append(
      shade(0, 0, w, y0), shade(0, y1, w, h - y1), shade(0, y0, x0, y1 - y0), shade(x1, y0, w - x1, y1 - y0),
      svgEl("rect", { x: x0, y: y0, width: Math.max(0, x1 - x0), height: Math.max(0, y1 - y0), fill: "none", stroke: "#8fb8ff", "stroke-width": 1.5, "stroke-dasharray": "4 3", "pointer-events": "none" }),
    );
    for (const [hx, hy, name] of [[x0, y0, "nw"], [x1, y0, "ne"], [x0, y1, "sw"], [x1, y1, "se"], [(x0 + x1) / 2, y0, "n"], [(x0 + x1) / 2, y1, "s"], [x0, (y0 + y1) / 2, "w"], [x1, (y0 + y1) / 2, "e"]]) {
      layer.append(svgEl("rect", { x: hx - 4, y: hy - 4, width: 8, height: 8, rx: 1.5, class: `annotate-handle annotate-crop-handle annotate-handle-${name}`, "data-crop-handle": name }));
    }
    svg.append(layer);
    cropLayer = layer;
  };

  const fit = (fullSource = false) => {
    const nw = imageEl.naturalWidth || 600, nh = imageEl.naturalHeight || 400;
    // In crop mode the whole source is shown; otherwise the visible (cropped) region.
    const srcW = fullSource ? Math.max(1, Math.round(nw)) : Math.max(1, Math.round(nw * cw));
    const srcH = fullSource ? Math.max(1, Math.round(nh)) : Math.max(1, Math.round(nh * ch));
    const maxW = Math.max(200, window.innerWidth - 80), maxH = Math.max(160, window.innerHeight - 150);
    const k = Math.min(maxW / srcW, maxH / srcH, 1);
    // Preserve the source aspect: clamp the long side, derive the short side.
    let w = Math.round(srcW * k), h = Math.round(srcH * k);
    if (w < 80 || h < 60) {
      if (srcW >= srcH) { w = Math.max(80, w); h = Math.max(1, Math.round((w * srcH) / srcW)); }
      else { h = Math.max(60, h); w = Math.max(1, Math.round((h * srcW) / srcH)); }
    }
    state.box = { width: w, height: h };
    state.cropView = fullSource;
    stage.classList.toggle("crop-mode", fullSource);
    stage.style.width = `${w}px`;
    stage.style.height = `${h}px`;
    if (fullSource) {
      imageEl.style.width = `${w}px`;
      imageEl.style.height = `${h}px`;
      imageEl.style.left = "0px";
      imageEl.style.top = "0px";
      sizeHint.textContent = `${srcW} × ${srcH}`;
    } else {
      imageEl.style.width = `${w / cw}px`;
      imageEl.style.height = `${h / ch}px`;
      imageEl.style.left = `${(-cl / cw) * w}px`;
      imageEl.style.top = `${(-ct / ch) * h}px`;
      sizeHint.textContent = `${srcW} × ${srcH}`;
    }
    renderAnnotateLayers();
    if (fullSource) renderCropOverlay();
  };
  if (imageEl.complete && imageEl.naturalWidth) fit();
  else imageEl.addEventListener("load", () => fit(state.tool === "crop"), { once: true });

  // History: every layer mutation goes through pushLayer / remove / clear so
  // Undo and Redo work symmetrically.
  const record = (fn) => { state.redo = []; fn(); };
  const clearHistory = () => { state.redo = []; };
  const undo = () => {
    if (!state.layers.length) return;
    const last = state.layers.pop();
    state.redo.push(last);
    if (state.selectedId === last.id) state.selectedId = null;
    syncSelectionUI();
    renderAnnotateLayers();
  };
  const redo = () => {
    if (!state.redo.length) return;
    const layer = state.redo.pop();
    state.layers.push(layer);
    state.idSeq = Math.max(state.idSeq, (layer.id || 0) + 1);
    syncSelectionUI();
    renderAnnotateLayers();
  };
  const pushLayer = (layer) => record(() => { state.layers.push(layer); });
  const dropLayer = (layer) => record(() => { state.layers = state.layers.filter((l) => l !== layer); });

  // ---- Toolbar ----
  // Simple inline SVG glyphs (crisper than unicode: the old "▷" read as a play
  // symbol and "╱" read as a divider).
  const GLYPH = {
    select:
      '<svg viewBox="0 0 16 16" width="15" height="15" fill="currentColor" aria-hidden="true"><path d="M3 1.5v11.2l2.9-2.7 1.9 4.2 1.7-.8-1.9-4.1h3.9L3 1.5z"/></svg>',
    rect:
      '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><rect x="2.2" y="3.6" width="11.6" height="8.8" rx="1.2"/></svg>',
    ellipse:
      '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><ellipse cx="8" cy="8" rx="6" ry="4.6"/></svg>',
    line:
      '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><line x1="2.6" y1="13.4" x2="13.4" y2="2.6"/></svg>',
    arrow:
      '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="2.6" y1="13.4" x2="12.6" y2="3.4"/><polyline points="6.4,3.4 12.6,3.4 12.6,9.6"/></svg>',
    pen:
      '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.8 10.4c1.4-2.6 2.8-2.6 4.2-0.6s2.8 2 4.2-0.6 2.8-2 4.2 0.2"/><path d="M12.4 2.6l1 1-6.6 6.6-1.6.6.6-1.6z" fill="currentColor" stroke="none" opacity="0.85"/></svg>',
    text:
      '<svg viewBox="0 0 16 16" width="15" height="15" fill="currentColor" aria-hidden="true"><path d="M2.4 2.2h11.2v2.4h-1.4V3.6H8.8v8.8h2v1.4H5.2v-1.4h2.2V3.6H4V4.6H2.4z"/></svg>',
    undo:
      '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.2 3.2 2.4 6l2.8 2.8"/><path d="M2.8 6h6.4a3.6 3.6 0 0 1 0 7.2H6.6"/></svg>',
    redo:
      '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.8 3.2 13.6 6l-2.8 2.8"/><path d="M13.2 6H6.8a3.6 3.6 0 0 0 0 7.2h2.6"/></svg>',
    clear:
      '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M3.4 3.4l9.2 9.2M12.6 3.4l-9.2 9.2"/></svg>',
    crop:
      '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.6 1.8v9.6h9.6"/><path d="M1.8 4.6h9.6v9.6"/></svg>',
  };
  const glyphEl = (name) => { const s = el("span", { class: "annotate-glyph" }); s.innerHTML = GLYPH[name]; return s; };

  const toolDefs = [
    ["select", "Select — click a layer to move it, Delete removes it", "V"],
    ["rect", "Rectangle", "R"],
    ["ellipse", "Ellipse", "O"],
    ["line", "Line", "L"],
    ["arrow", "Arrow", "A"],
    ["pen", "Freehand", "P"],
    ["text", "Text — click to type at a point, or drag to draw a text box", "T"],
    ["crop", "Crop — drag to choose the visible area, then Apply", "C"],
  ];
  const toolBtns = new Map();
  const setTool = (t) => {
    const prev = state.tool;
    state.tool = t;
    for (const [k, b] of toolBtns) b.classList.toggle("active", k === t);
    // The text-box sub-controls only show while the Text tool is active.
    textOpts.style.display = t === "text" ? "flex" : "none";
    svg.style.cursor = t === "select" ? "default" : t === "text" ? "text" : "crosshair";
    if (t !== "select") { state.selectedId = null; renderAnnotateLayers(); }
    // Crop mode shows the full source image; leaving crop restores the view.
    if (t === "crop") { state.cropPreview = state.cropDraft || info.crop || null; state.cropSel = state.cropDraft || info.crop || null; fit(true); renderCropOverlay(); }
    else if (prev === "crop") { state.cropSel = null; renderCropOverlay(); fit(false); }
    renderAnnotateLayers();
  };
  const toolRow = el("div", { class: "annotate-row" });
  for (const [key, title, skey] of toolDefs) {
    const b = el("button", { class: "annotate-tool", title: `${title} (${skey})`, onmousedown: (ev) => { ev.preventDefault(); setTool(key); } }, glyphEl(key));
    toolBtns.set(key, b);
    toolRow.append(b);
  }

  // Colors: quick swatches + custom picker + hex/rgb field.
  const colorRow = el("div", { class: "annotate-row" });
  const syncColorUI = () => {
    const preset = ANNOTATE_COLORS.includes(state.color);
    colorRow.querySelectorAll(".annotate-swatch[data-color]").forEach((s) => {
      if (!s.dataset.color) return; // custom storage circle handled below
      s.classList.toggle("active", normalizeColor(s.dataset.color) === state.color);
    });
    colorRow.querySelector(".annotate-rainbow")?.classList.toggle("active", !preset);
    const custom = state.customColor;
    if (custom) {
      customSwatch.style.display = "inline-block";
      customSwatch.dataset.color = custom;
      customSwatch.style.background = custom;
      customSwatch.title = `Custom color ${custom}`;
      customSwatch.classList.toggle("active", state.color === custom);
    } else {
      customSwatch.style.display = "none";
    }
    state.colorPicker.value = state.color;
  };
  const selectedLayer = () => (state.selectedId ? state.layers.find((l) => l.id === state.selectedId) : null);
  const setColor = (c) => {
    const n = normalizeColor(c);
    if (!n) return false;
    state.color = n;
    const sel = selectedLayer();
    if (sel) {
      record(() => { sel.color = n; });
      renderAnnotateLayers();
    }
    syncColorUI();
    return true;
  };
  for (const c of ANNOTATE_COLORS) {
    const b = el("button", { class: "annotate-swatch", title: c, "data-color": c, style: `background:${c}`, onmousedown: (ev) => { ev.preventDefault(); setColor(c); } });
    colorRow.append(b);
  }
  // Custom color: a rainbow-gradient circle the same size as the swatches; the
  // real <input type=color> sits invisibly on top so clicking opens the picker.
  const CUSTOM_COLOR_KEY = "baseless.annotateCustomColor";
  state.colorPicker = el("input", {
    class: "annotate-color-input", type: "color", title: "Custom color",
    oninput: (ev) => {
      const n = normalizeColor(ev.target.value);
      if (n && !ANNOTATE_COLORS.includes(n)) {
        state.customColor = n;
        try { localStorage.setItem(CUSTOM_COLOR_KEY, n); } catch { /* ignore */ }
      }
      setColor(ev.target.value);
    },
  });
  const rainbow = el("label", { class: "annotate-swatch annotate-rainbow", title: "Custom color" }, state.colorPicker);
  // Single "last picked" storage circle for a custom color so it can be reused.
  state.customColor = (() => {
    try { return localStorage.getItem(CUSTOM_COLOR_KEY) || null; } catch { return null; }
  })();
  const customSwatch = el("button", {
    class: "annotate-swatch annotate-custom-swatch", title: "Last custom color", "data-color": "",
    onmousedown: (ev) => { ev.preventDefault(); if (state.customColor) setColor(state.customColor); },
  });
  colorRow.append(rainbow, customSwatch);

  // Stroke width: presets + numeric custom field.
  const strokeRow = el("div", { class: "annotate-row annotate-stroke-row" });
  const strokeBtns = new Map();
  const syncStrokeUI = () => {
    for (const [k, btn] of strokeBtns) btn.classList.toggle("active", Number(k) === Number(state.stroke));
    state.strokeNum.value = String(state.stroke);
  };
  const setStroke = (n) => {
    const v = Math.max(1, Math.min(200, Math.round(Number(n) || 0)));
    if (!Number.isFinite(v) || v < 1) return;
    state.stroke = v;
    const sel = selectedLayer();
    if (sel && sel.kind !== "text") {
      record(() => { sel.stroke = v; });
      renderAnnotateLayers();
    }
    syncStrokeUI();
  };
  for (const st of ANNOTATE_STROKES) {
    const b = el("button", { class: "annotate-stroke-btn", title: `Stroke ${st}px`, onmousedown: (ev) => { ev.preventDefault(); setStroke(st); } },
      el("span", { style: `height:${Math.max(2, Math.min(12, st))}px` }));
    strokeBtns.set(st, b);
    strokeRow.append(b);
  }
  state.strokeNum = el("input", { class: "annotate-stroke-num", type: "number", min: "1", max: "200", step: "1", title: "Custom stroke width (px)", value: String(state.stroke) });
  state.strokeNum.addEventListener("keydown", (ev) => {
    ev.stopPropagation();
    if (ev.key === "Enter") { ev.preventDefault(); setStroke(state.strokeNum.value); state.strokeNum.blur(); }
    else if (ev.key === "Escape") { ev.preventDefault(); state.strokeNum.value = String(state.stroke); state.strokeNum.blur(); }
  });
  state.strokeNum.addEventListener("change", () => setStroke(state.strokeNum.value));
  strokeRow.append(state.strokeNum, el("span", { class: "annotate-size" }, "px"));

  // Text options (size presets + B/I/M), shown when the Text tool is active.
  const textOpts = el("div", { class: "annotate-row annotate-text-opts" });
  const textSizeBtns = new Map();
  const syncTextUI = () => {
    for (const [k, btn] of textSizeBtns) btn.classList.toggle("active", Math.abs(Number(k) - state.textSize) < 1e-9);
    const selText = selectedLayer()?.kind === "text" ? selectedLayer() : null;
    state.textBoldBtn.classList.toggle("active", selText ? !!selText.bold : state.textBold);
    state.textItalicBtn.classList.toggle("active", selText ? !!selText.italic : state.textItalic);
    state.textMonoBtn.classList.toggle("active", selText ? !!selText.mono : state.textMono);
    if (selText) {
      state.textSizeNum.value = String(Math.round((selText.size || 0.06) * 100));
      for (const [k, btn] of textSizeBtns) btn.classList.toggle("active", Math.abs(Number(k) - (selText.size || 0.06)) < 1e-9);
    } else {
      state.textSizeNum.value = String(Math.round(state.textSize * 100));
    }
  };
  for (const size of ANNOTATE_TEXT_SIZES) {
    const b = el("button", { class: "annotate-tool annotate-text-style", title: `Text size ${Math.round(size * 100)}% of image height`, onmousedown: (ev) => {
      ev.preventDefault();
      state.textSize = size;
      const selT = selectedLayer()?.kind === "text" ? selectedLayer() : null;
      if (selT) { record(() => { selT.size = size; selT.h = Math.max(selT.h || 0, size * 1.3); }); renderAnnotateLayers(); }
      syncTextUI();
    } }, `${Math.round(size * 100)}`);
    b.style.fontSize = `${9 + Math.round(size * 60)}px`;
    textSizeBtns.set(size, b);
    textOpts.append(b);
  }
  state.textSizeNum = el("input", { class: "annotate-stroke-num", type: "number", min: "2", max: "40", step: "1", title: "Text size (% of image height)", value: String(Math.round(state.textSize * 100)) });
  const onTextSize = () => {
    const v = Number(state.textSizeNum.value);
    if (!Number.isFinite(v) || v < 1) { syncTextUI(); return; }
    const size = Math.max(0.01, Math.min(0.5, v / 100));
    state.textSize = size;
    const selT = selectedLayer()?.kind === "text" ? selectedLayer() : null;
    if (selT) { record(() => { selT.size = size; selT.h = Math.max(selT.h || 0, size * 1.3); }); renderAnnotateLayers(); }
    syncTextUI();
  };
  state.textSizeNum.addEventListener("keydown", (ev) => { ev.stopPropagation(); if (ev.key === "Enter") { ev.preventDefault(); onTextSize(); state.textSizeNum.blur(); } else if (ev.key === "Escape") { ev.preventDefault(); state.textSizeNum.value = String(Math.round(state.textSize * 100)); state.textSizeNum.blur(); } });
  state.textSizeNum.addEventListener("change", onTextSize);
  textOpts.append(state.textSizeNum, el("span", { class: "annotate-size" }, "%"));
  state.textBoldBtn = el("button", { class: "annotate-tool annotate-text-style", title: "Bold", onmousedown: (ev) => { ev.preventDefault(); const selT = selectedLayer()?.kind === "text" ? selectedLayer() : null; if (selT) { record(() => { selT.bold = !selT.bold; }); renderAnnotateLayers(); } else state.textBold = !state.textBold; syncTextUI(); } }, el("b", {}, "B"));
  state.textItalicBtn = el("button", { class: "annotate-tool annotate-text-style", title: "Italic", onmousedown: (ev) => { ev.preventDefault(); const selT = selectedLayer()?.kind === "text" ? selectedLayer() : null; if (selT) { record(() => { selT.italic = !selT.italic; }); renderAnnotateLayers(); } else state.textItalic = !state.textItalic; syncTextUI(); } }, el("i", {}, "I"));
  state.textMonoBtn = el("button", { class: "annotate-tool annotate-text-style", title: "Monospace", onmousedown: (ev) => { ev.preventDefault(); const selT = selectedLayer()?.kind === "text" ? selectedLayer() : null; if (selT) { record(() => { selT.mono = !selT.mono; }); renderAnnotateLayers(); } else state.textMono = !state.textMono; syncTextUI(); } }, "M");
  textOpts.append(state.textBoldBtn, state.textItalicBtn, state.textMonoBtn);

  const undoBtn = el("button", { class: "annotate-tool", title: `Undo (${formatShortcut("Z", APP_PLATFORM)})`, onmousedown: (ev) => { ev.preventDefault(); if (!undoBtn.disabled) undo(); } }, glyphEl("undo"));
  const redoBtn = el("button", { class: "annotate-tool", title: `Redo (${formatShortcut("Shift+Z", APP_PLATFORM)})`, onmousedown: (ev) => { ev.preventDefault(); if (!redoBtn.disabled) redo(); } }, glyphEl("redo"));
  const clearBtn = el("button", { class: "annotate-tool", title: "Reset / clear all annotations", onmousedown: (ev) => { ev.preventDefault(); if (clearBtn.disabled) return; record(() => { state.layers = []; state.redo = []; state.selectedId = null; }); renderAnnotateLayers(); } }, glyphEl("clear"));
  const cancelBtn = el("button", { class: "annotate-btn", onmousedown: (ev) => { ev.preventDefault(); state.requestClose?.(); } }, "Cancel");
  const applyBtn = el("button", { class: "annotate-btn primary", onmousedown: (ev) => { ev.preventDefault(); applyAnnotator(); } }, "Apply");

  const group = (label, ...nodes) =>
    el("div", { class: "annotate-group" },
      el("span", { class: "annotate-group-label" }, label),
      el("div", { class: "annotate-group-body" }, ...nodes),
    );
  const bar = el("div", { class: "annotate-bar" },
    group("Tools", toolRow, textOpts),
    group("Color", colorRow),
    group("Stroke", strokeRow),
    group("History", undoBtn, redoBtn, clearBtn),
    el("div", { class: "annotate-spacer" }),
    el("div", { class: "annotate-row" }, sizeHint, cancelBtn, applyBtn),
  );

  // Disable history buttons when there is nothing to do.
  const syncHistoryUI = () => {
    undoBtn.disabled = state.layers.length === 0;
    redoBtn.disabled = state.redo.length === 0;
    clearBtn.disabled = state.layers.length === 0;
  };
  const _renderAnnotateLayers = renderAnnotateLayers;
  // (renderAnnotateLayers is a module function using global annotator; wrap via annotator hook)
  state.onChange = syncHistoryUI;
  panel.append(bar, stage);
  overlay.append(panel);
  overlay.addEventListener("mousedown", (ev) => { if (ev.target === overlay) state.requestClose?.(); });
  document.body.append(overlay);
  setTool("rect");
  syncColorUI();
  syncStrokeUI();
  syncTextUI();
  syncHistoryUI();
  renderAnnotateLayers();

  // Reflect the selected layer's style in the toolbar (changing the toolbar
  // then edits that selection).
  const syncSelectionUI = () => {
    const sel = selectedLayer();
    if (sel) {
      state.color = normalizeColor(sel.color) || state.color;
      if (sel.kind !== "text") state.stroke = Number(sel.stroke) || state.stroke;
      if (sel.kind === "text") {
        state.textSize = sel.size || state.textSize;
        state.textBold = !!sel.bold; state.textItalic = !!sel.italic; state.textMono = !!sel.mono;
      }
    }
    syncColorUI();
    syncStrokeUI();
    syncTextUI();
  };

  // ---- Interaction ----
  const pt = (ev) => clampPoint(ev.clientX, ev.clientY, svg.getBoundingClientRect());
  let draw = null; // { layer, sx, sy }
  let move = null; // { layer, snapshot, px, py }
  let handleDrag = null; // { handle, layer, snapshot, px, py, cx, cy, startAngle, startRot }

  // Start dragging a selection handle: resize (8 compass handles), rotate, or a
  // line/arrow endpoint ("end") / bend midpoint ("bend").
  function startHandleDrag(handle, layer, p) {
    if (handle === "bend" && (layer.kind === "line" || layer.kind === "arrow")) {
      const [mx, my] = lineMidpoint(layer);
      handleDrag = { handle, layer, snapshot: JSON.parse(JSON.stringify(layer)), ox: mx, oy: my, px: p.x, py: p.y };
      return;
    }
    if (handle === "end" && (layer.kind === "line" || layer.kind === "arrow")) {
      // Which endpoint is closer to the pointer?
      const d0 = Math.hypot(p.x - layer.x0, p.y - layer.y0);
      const d1 = Math.hypot(p.x - layer.x1, p.y - layer.y1);
      handleDrag = { handle, which: d0 <= d1 ? 0 : 1, layer, snapshot: JSON.parse(JSON.stringify(layer)) };
      return;
    }
    if (handle === "rotate") {
      const cx = layer.x + (layer.w || 0) / 2, cy = layer.y + (layer.h || 0) / 2;
      handleDrag = { handle, layer, snapshot: JSON.parse(JSON.stringify(layer)), cx, cy, startAngle: Math.atan2(p.y - cy, p.x - cx), startRot: layer.rot || 0 };
      return;
    }
    if (["n", "s", "e", "w", "ne", "nw", "se", "sw"].includes(handle)) {
      handleDrag = { handle, layer, snapshot: JSON.parse(JSON.stringify(layer)), px: p.x, py: p.y };
    }
  }

  // Inline text editing. `box` (optional) is the layer's text box (normalized);
  // without it, text is a single free-flowing line at the clicked point.
  const editText = (layerOrNull, at, { isNewBox = false } = {}) => {
    // `isNewBox`: layerOrNull is a not-yet-pushed text layer carrying the
    // drawn box (x,y,w,h); committing pushes it to the layer list.
    const layer = layerOrNull;
    const layerId = layer ? layer.id : state.idSeq++;
    const text = layer ? layer.text : "";
    const color = layer ? layer.color : state.color;
    const size = layer ? layer.size : state.textSize;
    const fontStyle = layer
      ? { bold: !!layer.bold, italic: !!layer.italic, mono: !!layer.mono }
      : { bold: state.textBold, italic: state.textItalic, mono: state.textMono };
    const sizePx = Math.max(10, size * state.box.height);
    // Multiline contenteditable-style textarea: Shift+Enter adds a line, Enter commits.
    const t = el("textarea", { class: "annotate-text-input", rows: "1", placeholder: "Type text…", spellcheck: "false" });
    t.value = text;
    const bx = layer ? layer.x : at.x, by = layer ? layer.y : at.y;
    const bw = layer && layer.w ? layer.w : null, bh = layer && layer.h ? layer.h : null;
    t.style.left = `${bx * state.box.width}px`;
    t.style.top = `${by * state.box.height}px`;
    t.style.fontSize = `${sizePx}px`;
    t.style.color = color;
    t.style.fontFamily = fontStyle.mono ? "ui-monospace, SFMono-Regular, Menlo, monospace" : "system-ui, -apple-system, sans-serif";
    t.style.fontWeight = fontStyle.bold ? "700" : "400";
    t.style.fontStyle = fontStyle.italic ? "italic" : "normal";
    if (bw) {
      t.style.width = `${Math.max(24, bw * state.box.width)}px`;
      t.style.minHeight = `${Math.max(sizePx * 1.3, (bh || 0) * state.box.height)}px`;
      t.addEventListener("input", () => { t.style.height = "auto"; t.style.height = `${t.scrollHeight}px`; });
    }
    stage.append(t);
    t.focus();
    if (layer) t.select();
    let done = false;
    const commit = () => {
      if (done) return;
      done = true;
      const v = t.value.trim();
      const hPx = t.scrollHeight || sizePx * 1.3;
      t.remove();
      if (layer && !isNewBox) {
        if (v) {
          // Editing an existing layer: update in place; the edit is itself a
          // history step, so the redo branch clears.
          layer.text = v;
          if (bw) layer.w = bw;
          layer.h = Math.max(layer.h || 0, hPx / state.box.height);
          clearHistory();
        } else {
          dropLayer(layer);
        }
      } else if (v) {
        const existing = state.layers.find((l) => l.id === layerId);
        const newLayer = { id: layerId, kind: "text", x: clamp01(bx), y: clamp01(by), text: v, size, color, ...fontStyle };
        if (layer && isNewBox) newLayer.id = layer.id;
        if (bw) {
          newLayer.w = clamp01(bw);
          newLayer.h = Math.min(1 - clamp01(by), hPx / state.box.height);
        } else {
          // Free-flowing text: no box width → one line, width from the text.
          const scratch = svgLayerEl.__scratch || (svgLayerEl.__scratch = document.createElement("canvas").getContext("2d"));
          scratch.font = textFont(newLayer, sizePx);
          newLayer.w = Math.max(0.01, Math.min(1 - clamp01(bx), scratch.measureText(v).width / state.box.width));
          newLayer.h = Math.min(1 - clamp01(by), sizePx * 1.3 / state.box.height);
        }
        if (existing) Object.assign(existing, newLayer);
        else pushLayer(newLayer);
      }
      renderAnnotateLayers();
    };
    t.addEventListener("keydown", (ev) => {
      ev.stopPropagation();
      if (ev.key === "Enter" && !ev.shiftKey) { ev.preventDefault(); commit(); }
      else if (ev.key === "Escape") { ev.preventDefault(); done = true; t.remove(); renderAnnotateLayers(); }
    });
    t.addEventListener("blur", commit);
  };

  const topLayerAt = (p, kinds = null) => {
    for (let i = state.layers.length - 1; i >= 0; i--) {
      const L = state.layers[i];
      if (kinds && !kinds.includes(L.kind)) continue;
      if (hitTestLayer(L, p.x, p.y, 0.03)) return L;
    }
    return null;
  };

  const onDown = (ev) => {
    if (ev.button !== 0 || ev.target.closest(".annotate-text-input")) return;
    ev.preventDefault();
    const p = pt(ev);
    if (state.tool === "crop") {
      const handle = ev.target.closest?.(".annotate-crop-handle");
      const cur = state.cropSel || [0, 0, 0, 0];
      if (handle) {
        const name = handle.dataset.cropHandle;
        const x0 = cur[0], y0 = cur[1], x1 = 1 - cur[2], y1 = 1 - cur[3];
        cropDrag = {
          handle: name, start: { x0, y0, x1, y1 },
          anchor: { x: name.includes("w") ? x1 : name.includes("e") ? x0 : (x0 + x1) / 2, y: name.includes("n") ? y1 : name.includes("s") ? y0 : (y0 + y1) / 2 },
        };
      } else {
        cropDrag = { newSel: true, start: { x: p.x, y: p.y } };
        state.cropSel = [p.x, p.y, 1 - p.x, 1 - p.y];
      }
      renderCropOverlay();
      return;
    }
    if (state.tool === "select") {
      // Handles take priority over layer hit-testing.
      const handle = ev.target.closest?.(".annotate-handle");
      const sel = selectedLayer();
      if (handle && sel) {
        startHandleDrag(handle.dataset.handle, sel, p);
        return;
      }
      const hit = topLayerAt(p);
      state.selectedId = hit ? hit.id : null;
      syncSelectionUI();
      renderAnnotateLayers();
      if (hit) move = { layer: hit, snapshot: JSON.parse(JSON.stringify(hit)), px: p.x, py: p.y };
      return;
    }
    if (state.tool === "text") {
      // Text with no drag = "type from this point". Waiting for mouseup tells
      // us whether the user is drawing a box instead.
      draw = { textStart: p, sx: p.x, sy: p.y };
      return;
    }
    const base = { id: state.idSeq++, color: state.color, stroke: state.stroke };
    let layer;
    if (state.tool === "pen") layer = { ...base, kind: "pen", points: [[p.x, p.y]] };
    else if (state.tool === "rect" || state.tool === "ellipse") layer = { ...base, kind: state.tool, x: p.x, y: p.y, w: 0, h: 0 };
    else layer = { ...base, kind: state.tool, x0: p.x, y0: p.y, x1: p.x, y1: p.y };
    state.layers.push(layer);
    draw = { layer, sx: p.x, sy: p.y };
    renderAnnotateLayers();
  };

  const onMove = (ev) => {
    if (!draw && !move && !handleDrag && !cropDrag) return;
    const p = pt(ev);
    if (cropDrag) {
      if (cropDrag.newSel) {
        const sx = cropDrag.start.x, sy = cropDrag.start.y;
        const x0 = Math.min(sx, p.x), x1 = Math.max(sx, p.x), y0 = Math.min(sy, p.y), y1 = Math.max(sy, p.y);
        state.cropSel = [x0, y0, 1 - x1, 1 - y1];
      } else {
        const s0 = cropDrag.start, a = cropDrag.anchor, h = cropDrag.handle;
        let x0 = s0.x0, y0 = s0.y0, x1 = s0.x1, y1 = s0.y1;
        if (h.includes("n")) { y0 = Math.min(p.y, a.y - 0.02); y1 = a.y; }
        if (h.includes("s")) { y1 = Math.max(p.y, a.y + 0.02); y0 = a.y; }
        if (h.includes("w")) { x0 = Math.min(p.x, a.x - 0.02); x1 = a.x; }
        if (h.includes("e")) { x1 = Math.max(p.x, a.x + 0.02); x0 = a.x; }
        if (h === "n" || h === "s") { x0 = s0.x0; x1 = s0.x1; }
        if (h === "w" || h === "e") { y0 = s0.y0; y1 = s0.y1; }
        const cl = Math.max(0, Math.round(x0 * 1000) / 1000), ct = Math.max(0, Math.round(y0 * 1000) / 1000);
        const cr = Math.max(0, Math.round((1 - x1) * 1000) / 1000), cb = Math.max(0, Math.round((1 - y1) * 1000) / 1000);
        state.cropSel = [cl, ct, cr, cb];
      }
      renderCropOverlay();
      return;
    }
    if (handleDrag) {
      const h = handleDrag, L = h.layer, s = h.snapshot;
      if (h.handle === "rotate") {
        const ang = Math.atan2(p.y - h.cy, p.x - h.cx) - h.startAngle;
        let deg = h.startRot + (ang * 180) / Math.PI;
        if (ev.shiftKey) deg = Math.round(deg / 15) * 15;
        L.rot = Math.round(deg * 10) / 10;
        syncSelectionUI(); // (no-op for rotate)
      } else if (h.handle === "bend") {
        // Compute the perpendicular offset that puts the curve midpoint under
        // the pointer: bend = (p - chordMidpoint) projected / normalised.
        const chordDx = s.x1 - s.x0, chordDy = s.y1 - s.y0;
        const len = Math.hypot(chordDx, chordDy) || 1;
        const nx = -chordDy / len, ny = chordDx / len; // unit normal
        const dx = p.x - (s.x0 + s.x1) / 2, dy = p.y - (s.y0 + s.y1) / 2;
        const off = dx * nx + dy * ny; // normalized perpendicular distance
        L.bend = Math.round(off * len * 1000);
      } else if (h.handle === "end") {
        const dx = p.x - (h.which === 0 ? s.x0 : s.x1), dy = p.y - (h.which === 0 ? s.y0 : s.y1);
        if (h.which === 0) {
          L.x0 = Math.max(0, Math.min(1, s.x0 + dx)); L.y0 = Math.max(0, Math.min(1, s.y0 + dy));
        } else {
          L.x1 = Math.max(0, Math.min(1, s.x1 + dx)); L.y1 = Math.max(0, Math.min(1, s.y1 + dy));
        }
      } else {
        const dx = p.x - h.px, dy = p.y - h.py;
        if (L.rot) resizeRotatedLayer(L, s, h.handle, dx, dy);
        else resizeLayerFromHandle(L, s, h.handle, dx, dy);
      }
      renderAnnotateLayers();
      return;
    }
    if (move) {
      const L = move.layer, s = move.snapshot;
      // Clamp the delta as a whole using the layer's bounding box so the
      // shape never squeezes/deforms at the edges.
      const b = layerBounds(s);
      let dx = p.x - move.px, dy = p.y - move.py;
      dx = Math.max(-b.x0, Math.min(1 - b.x1, dx));
      dy = Math.max(-b.y0, Math.min(1 - b.y1, dy));
      const shift = (x, y) => [Math.max(0, Math.min(1, x + dx)), Math.max(0, Math.min(1, y + dy))];
      if (L.kind === "rect" || L.kind === "ellipse" || L.kind === "text") {
        L.x = s.x + dx; L.y = s.y + dy;
      } else if (L.kind === "pen") {
        L.points = s.points.map(([x, y]) => shift(x, y));
      } else {
        [L.x0, L.y0] = shift(s.x0, s.y0);
        [L.x1, L.y1] = shift(s.x1, s.y1);
      }
      renderAnnotateLayers();
      return;
    }
    if (draw.textStart) {
      // Text-box drag preview (a faint dashed rectangle while dragging).
      if (!draw.preview) {
        draw.preview = svgEl("rect", { class: "annotate-textbox-preview", fill: "rgba(111,140,255,0.08)", stroke: "#8fb8ff", "stroke-width": 1.2, "stroke-dasharray": "4 3", "pointer-events": "none" });
        svg.append(draw.preview);
        draw.box = { x: draw.textStart.x, y: draw.textStart.y, w: 0, h: 0 };
      }
      const w = p.x - draw.sx, h = p.y - draw.sy;
      const box = { x: Math.min(draw.sx, p.x), y: Math.min(draw.sy, p.y), w: Math.abs(w), h: Math.abs(h) };
      draw.box = box;
      draw.preview.setAttribute("x", box.x * state.box.width);
      draw.preview.setAttribute("y", box.y * state.box.height);
      draw.preview.setAttribute("width", box.w * state.box.width);
      draw.preview.setAttribute("height", box.h * state.box.height);
      return;
    }
    const L = draw.layer;
    if (L.kind === "pen") {
      const last = L.points[L.points.length - 1];
      if (Math.hypot(p.x - last[0], p.y - last[1]) > 0.002) L.points.push([p.x, p.y]);
    } else if (L.kind === "rect" || L.kind === "ellipse") {
      L.x = Math.min(draw.sx, p.x); L.y = Math.min(draw.sy, p.y);
      L.w = Math.abs(p.x - draw.sx); L.h = Math.abs(p.y - draw.sy);
    } else {
      L.x1 = p.x; L.y1 = p.y;
    }
    renderAnnotateLayers();
  };

  const onUp = () => {
    if (cropDrag) {
      const [l, t, r, b] = state.cropSel || [0, 0, 0, 0];
      // Normalize: a zero-area selection means the full image.
      state.cropSel = [l, t, r, b].map((n) => Math.max(0, Math.min(1, Math.round(n * 1000) / 1000)));
      const cw2 = 1 - state.cropSel[0] - state.cropSel[2], ch2 = 1 - state.cropSel[1] - state.cropSel[3];
      state.cropDraft = cw2 > 0.01 && ch2 > 0.01 ? state.cropSel : null;
      cropDrag = null;
      return;
    }
    if (handleDrag) {
      clearHistory();
      handleDrag = null;
      return;
    }
    if (draw?.textStart) {
      const start = draw.textStart, box = draw.box;
      draw.preview?.remove();
      if (box && box.w > 0.02 && box.h > 0.02) {
        // Drawn rectangle → constrained text box.
        editText({ id: state.idSeq++, kind: "text", x: box.x, y: box.y, w: box.w, h: box.h, text: "", size: state.textSize, color: state.color,
          bold: state.textBold, italic: state.textItalic, mono: state.textMono }, { x: box.x, y: box.y }, { isNewBox: true });
      } else {
        // Plain click → free-flowing text from that point.
        editText(null, start);
      }
      draw = null;
      move = null;
      return;
    }
    if (draw) {
      const L = draw.layer;
      const b = layerBounds(L);
      const tiny = L.kind === "pen"
        ? (L.points || []).length < 2
        : b.x1 - b.x0 < 0.01 && b.y1 - b.y0 < 0.01;
      if (tiny) {
        state.layers = state.layers.filter((x) => x !== L);
        renderAnnotateLayers();
      } else {
        // A new layer is a history step: clear the redo branch.
        clearHistory();
      }
    }
    if (move) clearHistory();
    draw = null;
    move = null;
  };

  const onDblClick = (ev) => {
    if (state.tool !== "select") return;
    const p = pt(ev);
    const hit = topLayerAt(p, ["text"]);
    if (!hit) return;
    ev.preventDefault();
    editText(hit, { x: hit.x, y: hit.y });
  };

  const hasChanges = () => state.layers.length > 0
    || JSON.stringify(state.cropDraft || null) !== JSON.stringify(info.crop || null);
  state.requestClose = async () => {
    if (!hasChanges()) { closeAnnotator(); return; }
    const ok = await confirmDialog({
      title: "Discard changes?",
      message: "You have unsaved changes to this image. Close the editor and discard them?",
      confirmLabel: "Discard",
    });
    if (ok) closeAnnotator();
  };
  const onKey = (ev) => {
    if (ev.key === "Escape") {
      ev.preventDefault();
      if (document.activeElement?.matches?.(".annotate-text-input")) return; // text box handles its own Esc
      state.requestClose();
      return;
    }
    if (document.activeElement?.matches?.("input, textarea")) return;
    const k = ev.key.toLowerCase();
    if ((ev.ctrlKey || ev.metaKey) && k === "s") { ev.preventDefault(); applyAnnotator(); return; }
    if ((ev.ctrlKey || ev.metaKey) && k === "z") {
      ev.preventDefault();
      if (ev.shiftKey) redo(); else undo();
      return;
    }
    if ((ev.ctrlKey || ev.metaKey) && k === "y") {
      ev.preventDefault();
      redo();
      return;
    }
    if (!ev.ctrlKey && !ev.metaKey && !ev.altKey) {
      const hit = toolDefs.find(([, , skey]) => skey.toLowerCase() === k);
      if (hit) { ev.preventDefault(); setTool(hit[0]); return; }
    }
    if ((ev.key === "Delete" || ev.key === "Backspace") && state.tool === "select" && state.selectedId) {
      ev.preventDefault();
      const id = state.selectedId;
      record(() => { state.layers = state.layers.filter((x) => x.id !== id); state.selectedId = null; });
      renderAnnotateLayers();
    }
  };

  // A toolbar button mousedown prevents default focus handling; if the user
  // releases over the toolbar, the window-level mouseup/pointerup still ends
  // the drag. `blur` covers the window losing focus mid-drag.
  const endDrag = () => { draw?.preview?.remove(); draw = null; move = null; handleDrag = null; cropDrag = null; };
  svg.addEventListener("mousedown", onDown);
  svg.addEventListener("dblclick", onDblClick);
  document.addEventListener("mousemove", onMove);
  window.addEventListener("mouseup", onUp, true);
  window.addEventListener("pointerup", onUp, true);
  window.addEventListener("blur", endDrag);
  document.addEventListener("keydown", onKey);
  state.cleanup = () => {
    document.removeEventListener("mousemove", onMove);
    window.removeEventListener("mouseup", onUp, true);
    window.removeEventListener("pointerup", onUp, true);
    window.removeEventListener("blur", endDrag);
    document.removeEventListener("keydown", onKey);
  };
}

function closeAnnotator() {
  if (!annotator) return;
  annotator.cleanup?.();
  annotator.overlay.remove();
  annotator = null;
}

/** Flatten layers into a new PNG asset and rewrite the block to point at it. */
async function applyAnnotator() {
  const state = annotator;
  if (!state || state.applying) return;
  // Commit any open inline text box before flattening.
  if (document.activeElement?.matches?.(".annotate-text-input")) document.activeElement.blur();
  const info = state.info;
  const nextCrop = state.cropDraft && state.cropDraft.some((n) => n > 0.0005) ? state.cropDraft : null;
  const cropChanged = JSON.stringify(nextCrop || null) !== JSON.stringify(info.crop || null);
  if (!state.layers.length && !cropChanged) { closeAnnotator(); return; }
  state.applying = true;
  const { block } = state;
  // Crop-only change: keep the existing asset and just store the new crop region
  // (non-destructive, like the old crop tool).
  if (!state.layers.length) {
    block.text = formatImageLine({ alt: info.alt, path: info.path, width: info.width, crop: nextCrop });
    closeAnnotator();
    blocksCommit();
    rerenderMain();
    return;
  }
  const img = state.imageEl;
  if (!img.complete || !img.naturalWidth) { showToast("Image not loaded yet"); state.applying = false; return; }
  const nw = img.naturalWidth, nh = img.naturalHeight;
  const [l, t, r, b] = nextCrop || [0, 0, 0, 0];
  const cw = Math.max(0.01, 1 - l - r), ch = Math.max(0.01, 1 - t - b);
  const srcX = Math.round(nw * l), srcY = Math.round(nh * t);
  const outW = Math.max(1, Math.round(nw * cw)), outH = Math.max(1, Math.round(nh * ch));
  const canvas = document.createElement("canvas");
  canvas.width = outW; canvas.height = outH;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, srcX, srcY, outW, outH, 0, 0, outW, outH);
  drawLayers(ctx, state.layers, outW, outH);
  const dataUrl = canvas.toDataURL("image/png");
  const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  const processed = await compressImageForStorage("annotated.png", base64, "image/png");
  const res = await api.request("store_asset", { filename: processed.name || "annotated.webp", data_base64: processed.base64 });
  if (!res.ok) { showToast(`Couldn't save annotated image: ${res.error}`); state.applying = false; return; }
  block.__prevAnnotatePath = info.path;
  block.text = formatImageLine({ alt: info.alt, path: res.result.path, width: info.width, crop: null });
  closeAnnotator();
  blocksCommit();
  rerenderMain();
}

// Clicking anywhere outside an image (or pressing Escape) deselects it and
// hides its resize handles / tools.
document.addEventListener("mousedown", (e) => {
  if (e.target.closest?.(".image-wrap")) return;
  document.querySelectorAll(".image-wrap.selected").forEach((w) => w.classList.remove("selected"));
}, true);
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  document.querySelectorAll(".image-wrap.selected").forEach((w) => w.classList.remove("selected"));
  const cropping = document.querySelector(".image-wrap.cropping");
  if (cropping) cropping.__cancelCrop?.();
});

/**
 * Crop mode. All overlay elements live INSIDE `.image-view`, positioned in
 * view-relative px, so the selection always lines up with what's visible.
 * The crop stored is absolute source fractions taking any existing crop into
 * account (re-cropping narrows the current crop, never shifts it).
 */
function enterImageCrop(block, uid) {
  const row = document.querySelector(`[data-block-uid="${uid}"]`);
  const wrap = row?.querySelector(".image-wrap");
  const view = wrap?.querySelector(".image-view");
  if (!wrap || !view || wrap.classList.contains("cropping")) return;
  wrap.classList.add("cropping");
  const info = parseImageLine(block.text || "");
  const oldCrop = info?.crop || [0, 0, 0, 0];

  const stage = el("div", { class: "image-crop-stage" });
  const shade = el("div", { class: "image-crop-shade" });
  const sel = el("div", { class: "image-crop-sel" });
  const bar = el(
    "div",
    { class: "image-crop-bar" },
    el("span", { class: "image-crop-hint" }, "Drag to select the crop area"),
    el("button", { class: "image-tool-btn", onmousedown: (ev) => { ev.preventDefault(); ev.stopPropagation(); cancel(); } }, "Cancel"),
    el("button", { class: "image-tool-btn primary", onmousedown: (ev) => { ev.preventDefault(); ev.stopPropagation(); apply(); } }, "Apply"),
  );
  stage.append(shade, sel, bar);
  view.append(stage);

  let drag = null;
  const clearSel = () => { sel.style.display = "none"; sel.style.left = ""; sel.style.top = ""; sel.style.width = ""; sel.style.height = ""; };
  const teardown = () => {
    wrap.classList.remove("cropping");
    stage.remove();
    document.removeEventListener("mousemove", onMove);
    document.removeEventListener("mouseup", onUp);
    wrap.__cancelCrop = undefined;
  };
  const cancel = () => { drag = null; teardown(); };
  wrap.__cancelCrop = cancel;

  const onDown = (ev) => {
    if (ev.target.closest(".image-crop-bar")) return;
    ev.preventDefault();
    ev.stopPropagation();
    const v = view.getBoundingClientRect();
    const x0 = Math.max(v.left, Math.min(v.right, ev.clientX));
    const y0 = Math.max(v.top, Math.min(v.bottom, ev.clientY));
    drag = { x0, y0, v };
    sel.style.display = "block";
    sel.style.left = `${x0 - v.left}px`;
    sel.style.top = `${y0 - v.top}px`;
    sel.style.width = "0px";
    sel.style.height = "0px";
  };
  const onMove = (ev) => {
    if (!drag) return;
    const v = drag.v;
    const x1 = Math.max(v.left, Math.min(v.right, ev.clientX));
    const y1 = Math.max(v.top, Math.min(v.bottom, ev.clientY));
    const l = Math.min(drag.x0, x1), t = Math.min(drag.y0, y1);
    sel.style.left = `${l - v.left}px`;
    sel.style.top = `${t - v.top}px`;
    sel.style.width = `${Math.abs(x1 - drag.x0)}px`;
    sel.style.height = `${Math.abs(y1 - drag.y0)}px`;
  };
  const onUp = () => { drag = null; };

  const apply = () => {
    const v = view.getBoundingClientRect();
    const sr = sel.getBoundingClientRect();
    let nextCrop = info?.crop ?? null;
    if (info && sr.width > 4 && sr.height > 4) {
      // Selection as fractions of the currently visible viewport.
      const vl = Math.max(0, (sr.left - v.left) / v.width);
      const vt = Math.max(0, (sr.top - v.top) / v.height);
      const vr = Math.max(0, (v.right - sr.right) / v.width);
      const vb = Math.max(0, (v.bottom - sr.bottom) / v.height);
      // Map through the existing crop to absolute source fractions.
      const cw = 1 - oldCrop[0] - oldCrop[2], ch = 1 - oldCrop[1] - oldCrop[3];
      const l = oldCrop[0] + vl * cw, t = oldCrop[1] + vt * ch;
      const r = oldCrop[2] + vr * cw, b = oldCrop[3] + vb * ch;
      nextCrop = [l, t, r, b].map((n) => Math.round(Math.max(0, Math.min(1, n)) * 1000) / 1000);
    }
    teardown();
    if (info) {
      block.text = formatImageLine({ alt: info.alt, path: info.path, width: info.width, crop: nextCrop });
      blocksCommit();
      rerenderMain();
    }
  };

  view.addEventListener("mousedown", onDown, true);
  document.addEventListener("mousemove", onMove);
  document.addEventListener("mouseup", onUp);
}

/** Read a File as base64 (no data: prefix) and resolve its natural size. */
function fileToBase64NoPrefix(file) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => {
      const s = String(fr.result || "");
      const i = s.indexOf(",");
      resolve(i >= 0 ? s.slice(i + 1) : s);
    };
    fr.onerror = () => reject(fr.error);
    fr.readAsDataURL(file);
  });
}

function imageSizeFromBase64(base64) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve(null);
    img.src = `data:image/*;base64,${base64}`;
  });
}

/** Compress/resize an image for workspace storage using the current setting. */
async function compressImageForStorage(name, base64, mime = "") {
  return compressImageBase64({
    name: name || "image.png",
    base64,
    mime: mime || "",
    quality: normalizeImageQuality(state.uiPrefs?.imageQuality ?? DEFAULT_IMAGE_QUALITY),
  });
}

/**
 * Insert an image block, storing the asset. `placement` is either:
 *   - a uid (number|string): insert after that block
 *   - { beforeIndex: n }: insert at index n (before the current block at n)
 *   - null/undefined: append at the end
 * Captures the page identity before awaiting so a selection change while a
 * picker or asset store is in flight cannot land the image in another page.
 */
async function insertImageFromBase64({ name, base64, mime = "" }, placement = null) {
  const pageId = state.selection.kind === "page" ? state.selection.id : null;
  if (!pageId) return;
  const processed = await compressImageForStorage(name || "image.png", base64, mime);
  const size = processed.width && processed.height ? { width: processed.width, height: processed.height } : await imageSizeFromBase64(processed.base64);
  if (!size) { showToast("Couldn't read that image"); return; }
  const r = await api.request("store_asset", { filename: processed.name || "image.png", data_base64: processed.base64 });
  if (!r.ok) { showToast(`Couldn't store image: ${r.error}`); return; }
  if (state.selection.kind !== "page" || state.selection.id !== pageId) return; // page changed mid-insert
  const blocks = editorBlocks();
  const nb = newBlock("image", formatImageLine({ alt: name || "image", path: r.result.path }));
  nb.__uid = blockEditorData().__uid.next++;
  if (placement && typeof placement === "object" && "beforeIndex" in placement) {
    const at = Math.max(0, Math.min(blocks.length, placement.beforeIndex));
    blocks.splice(at, 0, nb);
  } else if (placement != null) {
    const idx = blocks.findIndex((b) => String(b.__uid) === String(placement));
    if (idx >= 0) blocks.splice(idx + 1, 0, nb);
    else blocks.push(nb);
  } else {
    blocks.push(nb);
  }
  blocksCommit();
  rerenderMain();
}

async function insertImageFromFile(file, placement = null) {
  if (!file || !String(file.type || "").startsWith("image/")) {
    showToast("Only images can be inserted here yet");
    return;
  }
  try {
    const base64 = await fileToBase64NoPrefix(file);
    await insertImageFromBase64({ name: file.name || "image.png", base64, mime: file.type || "" }, placement);
  } catch (err) {
    showToast(`Couldn't insert image: ${err?.message || err}`);
  }
}

async function pickImageForBlock(afterUid) {
  if (typeof api.pickImage !== "function") { showToast("Image picker is unavailable"); return; }
  const pageId = state.selection.kind === "page" ? state.selection.id : null;
  const pick = await api.pickImage();
  if (!pick) return;
  if (pick.error) { showToast(`Couldn't open image: ${pick.error}`); return; }
  if (state.selection.kind !== "page" || state.selection.id !== pageId) return;
  await insertImageFromBase64(pick, afterUid);
}

// OS file drop on the block editor: insert at the nearest block gap.
let editorFileDropLine = null;
function blockDropIndexAtY(y) {
  const rows = [...document.querySelectorAll(".block-editor .block-row")];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i].getBoundingClientRect();
    if (y < r.top + r.height / 2) return i;
  }
  return rows.length;
}
function editorHasFiles(ev) {
  return [...(ev.dataTransfer?.types || [])].includes("Files");
}

// ---- Link blocks: paste chooser + style conversion -------------------------
let linkChooser = null;

function closeLinkChooser() {
  linkChooser?.pop?.remove();
  linkChooser = null;
}

/** Resolve link metadata from the main process (or a failed/empty meta). */
async function fetchLinkMeta(url) {
  const empty = { title: "", description: "", site: "", image: "" };
  if (typeof api.linkPreview !== "function") return { ok: false, url, meta: empty };
  try {
    const r = await api.linkPreview(url);
    if (!r || !r.ok) return { ok: false, url, meta: empty };
    let image = "";
    if (r.imageBase64) {
      const processed = await compressImageForStorage(r.imageName || "link-preview.png", r.imageBase64, "");
      const st = await api.request("store_asset", { filename: processed.name || "link-preview.webp", data_base64: processed.base64 });
      if (st.ok) image = st.result.path;
    }
    const vid = youtubeId(r.url || url) || "";
    return { ok: true, url: r.url || url, isImage: !!r.isImage, meta: { title: r.title || "", description: r.description || "", site: r.site || "", image, videoId: vid } };
  } catch {
    return { ok: false, url, meta: empty, isImage: false };
  }
}

/** Download an image URL and replace `block` with an image block pointing at the local asset. */
async function insertImageFromUrlBlock(block, url) {
  if (typeof api.downloadImage !== "function") { showToast("Image download unavailable"); return; }
  showToast("Downloading image…");
  const r = await api.downloadImage(url);
  if (!r || !r.ok) { showToast(`Couldn't download image: ${r?.error || "unknown error"}`); return; }
  const processed = await compressImageForStorage(r.name || "image.png", r.base64, r.contentType || "");
  const st = await api.request("store_asset", { filename: processed.name || "image.webp", data_base64: processed.base64 });
  if (!st.ok) { showToast(`Couldn't store image: ${st.error}`); return; }
  const blocks = editorBlocks();
  const at = blocks.indexOf(block);
  if (at < 0) return;
  const nb = newBlock("image", formatImageLine({ alt: r.name || "image", path: st.result.path }));
  nb.__uid = blockEditorData().__uid.next++;
  blocks.splice(at, 1, nb);
  const after = newBlock("paragraph", "");
  after.__uid = blockEditorData().__uid.next++;
  if (!(blocks[at + 1] && blocks[at + 1].type === "paragraph" && !(blocks[at + 1].text || "").trim())) blocks.splice(at + 1, 0, after);
  blocksCommit();
  rerenderMain();
  focusBlock(after.__uid, "end");
}

/** Replace `block` with a link block in the given style. */
function applyLinkBlock(block, style, url, meta) {
  if (style === "embed" && !(meta && meta.videoId)) {
    const vid = youtubeId(url);
    if (vid) meta = { ...meta, videoId: vid };
  }
  block.type = "link";
  block.text = formatLinkLine({ style, url, meta });
  const blocks = editorBlocks();
  const at = blocks.indexOf(block);
  if (at >= 0 && !(blocks[at + 1] && blocks[at + 1].type === "paragraph" && !(blocks[at + 1].text || "").trim())) {
    const after = newBlock("paragraph", "");
    after.__uid = blockEditorData().__uid.next++;
    blocks.splice(at + 1, 0, after);
    blocksCommit(); rerenderMain();
    focusBlock(after.__uid, "end");
  } else {
    blocksCommit(); rerenderMain();
  }
}

/**
 * Popover asking how to embed a link (Card / URL / Title). Used when pasting
 * a URL and when converting an existing link block to another style.
 */
function openLinkChooser(anchorEl, { url, meta, previewPromise, onPick, onCancel }) {
  closeLinkChooser();
  const r = anchorEl?.getBoundingClientRect?.() || { left: 120, bottom: 120, right: 160, top: 100 };
  const pop = el("div", { class: "link-chooser" });
  const status = el("div", { class: "link-chooser-status" }, previewPromise ? "Fetching link preview…" : "");
  const opts = el("div", { class: "link-chooser-opts" });
  const choice = (style, label, desc) => {
    const b = el("button", { class: "link-chooser-opt", "data-style": style, onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); closeLinkChooser(); onPick(style); } },
      el("span", { class: "link-chooser-label" }, label),
      el("span", { class: "link-chooser-desc" }, desc));
    return b;
  };
  opts.append(
    choice("card", "Card", "Preview card with title, description and image"),
    choice("url", "URL", "The raw URL as a clickable link"),
    choice("title", "Title", "The page title as a clickable link"),
  );
  // Image option: appears when the URL points at an image (extension hint, or
  // the preview fetch reports an image content-type).
  const looksImage = /\.(png|jpe?g|gif|webp|svg|avif|bmp)(\?|#|$)/i.test(url);
  let imageBtn = null;
  const addImageOption = () => {
    if (imageBtn) return;
    imageBtn = choice("image", "Image", "Download the image and embed it in the note");
    opts.append(imageBtn);
    const pr2 = pop.getBoundingClientRect();
    if (parseFloat(pop.style.top) + pr2.height > window.innerHeight - 8) {
      pop.style.top = `${Math.max(8, window.innerHeight - pr2.height - 8)}px`;
    }
  };
  if (looksImage) addImageOption();
  const ytId = youtubeId(url);
  if (ytId) {
    const playerBtn = choice("embed", "Player", "Embed a YouTube video player");
    opts.prepend(playerBtn);
  }
  pop.append(el("div", { class: "link-chooser-head" }, "Embed link"), el("div", { class: "link-chooser-url" }, url), status, opts);
  document.body.append(pop);
  // Position under the anchor, clamped to the viewport.
  const pr = pop.getBoundingClientRect();
  let left = r.left, top = r.bottom + 6;
  if (left + pr.width > window.innerWidth - 8) left = Math.max(8, window.innerWidth - pr.width - 8);
  if (top + pr.height > window.innerHeight - 8) top = Math.max(8, r.top - pr.height - 6);
  pop.style.left = `${Math.round(left)}px`; pop.style.top = `${Math.round(top)}px`;
  // Disable card while metadata isn't ready.
  const cardBtn = opts.querySelector('[data-style="card"]');
  if (previewPromise) {
    cardBtn.disabled = true;
    previewPromise.then((res) => {
      if (!linkChooser || linkChooser.pop !== pop) return;
      if (res.isImage) addImageOption();
      status.textContent = res.ok
        ? (res.isImage ? "This link is an image" : (res.meta.title || res.meta.site || "Preview ready"))
        : "Couldn't fetch preview — card will use the URL";
      cardBtn.disabled = false;
    });
  }
  const onDown = (e) => {
    if (!pop.isConnected) { document.removeEventListener("mousedown", onDown, true); return; }
    if (e.target.closest?.(".link-chooser")) return;
    closeLinkChooser();
    onCancel?.();
  };
  setTimeout(() => document.addEventListener("mousedown", onDown, true), 0);
  linkChooser = { pop, url, meta, onCancel };
}

function openLinkStyleChooser(block, anchorEl) {
  const info = parseLinkLine(block.text || "");
  if (!info) return;
  openLinkChooser(anchorEl, {
    url: info.url, meta: info.meta,
    onPick: (style) => {
      if (style === "image") insertImageFromUrlBlock(block, info.url);
      else applyLinkBlock(block, style, info.url, info.meta);
    },
  });
}

/** Render the block for a link line (card / url / title). */
function renderLinkBlock(block) {
  const info = parseLinkLine(block.text || "");
  if (!info) { const wrap = el("div", { class: "link-block" }); wrap.append(el("span", { class: "image-missing" }, "Invalid link")); return wrap; }
  const open = (ev) => { ev.preventDefault(); ev.stopPropagation(); api.openExternal(info.url); };
  const { style, url, meta } = info;
  const label = meta.title || url;
  let content;
  if (style === "embed") {
    const vid = meta.videoId || youtubeId(url);
    if (vid) {
      const origin = state.embedOrigin || "";
      const src = origin ? `${origin}/youtube/${encodeURIComponent(vid)}` : `https://www.youtube-nocookie.com/embed/${encodeURIComponent(vid)}?rel=0`;
      const fill = meta.fill === "container";
      const fillBtn = el("button", {
        class: `image-tool-btn image-icon-btn image-tools-inline${fill ? " active" : ""}`,
        title: "Always fill the container width",
        onmousedown: (ev) => {
          ev.preventDefault(); ev.stopPropagation();
          const next = { ...meta, fill: fill ? "" : "container" };
          const idx = editorBlocks().indexOf(block);
          block.text = formatLinkLine({ style: "embed", url, meta: next });
          blocksCommit();
          rerenderMain();
        },
      });
      fillBtn.innerHTML = '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.8 8h12.4"/><path d="M4.4 5.4 1.8 8l2.6 2.6"/><path d="M11.6 5.4 14.2 8l-2.6 2.6"/></svg>';
      content = el("div", { class: `link-block link-embed${fill ? " fill" : ""}` },
        el("iframe", {
          class: "link-embed-frame",
          src,
          allow: "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share",
          allowfullscreen: "true", frameborder: "0", loading: "lazy",
          title: meta.title || "YouTube video",
        }),
        el("div", { class: "link-embed-tools" }, fillBtn),
      );
    } else {
      content = el("div", { class: "link-block link-url" }, el("a", { href: url, onmousedown: open, title: url }, url));
    }
  } else if (style === "url") {
    content = el("div", { class: "link-block link-url" }, el("a", { href: url, onmousedown: open, title: url }, url));
  } else if (style === "title") {
    content = el("div", { class: "link-block link-title" }, el("a", { href: url, onmousedown: open, title: url }, label));
  } else {
    const img = meta.image ? el("img", { class: "link-card-img", src: attachmentUrl(meta.image), alt: "" }) : null;
    content = el("div", { class: "link-block link-card", onmousedown: open, title: url },
      el("div", { class: "link-card-body" },
        el("div", { class: "link-card-title" }, meta.title || url),
        meta.description ? el("div", { class: "link-card-desc" }, meta.description) : null,
        el("div", { class: "link-card-site" }, meta.site || (() => { try { return new URL(url).hostname; } catch { return ""; } })()),
      ),
      img,
    );
  }
  const styleBtn = el("button", { class: "link-style-btn", title: "Change link style", onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); openLinkStyleChooser(block, e.currentTarget); } }, "⇄");
  content.append(styleBtn);
  return content;
}


// ---- Table block: interactive grid editor ---------------------------------
// Model helpers live in table-block.js; the block text is JSON (see
// docs/superpowers/specs/2026-12-19-table-block-design.md). Selection state is
// per table block (grid coords) kept module-level so re-renders keep it.
let tableSel = null; // { uid, r0, c0, r1, c1 }
let tableDrag = null; // { uid, r, c, moved }
let tableResize = null; // { kind: "col"|"row", uid, index, start, size }
let tableCtxMenuEl = null;

function closeTableCtxMenu() {
  tableCtxMenuEl?.remove();
  tableCtxMenuEl = null;
}

// Hover highlight (row/column) + the column/row "line" menu (searchable, like
// a block menu: Header toggle, Insert left/right or above/below, Duplicate,
// Clear contents, Delete).
let tableHover = null; // { uid, r, c }
let tableHoverTimer = null;
let tableHoverOnHandle = false;

/** Hide the row/column hover after a short delay so the pointer can travel
 *  from the cell to its handle (which sits outside the cell). */
function queueTableHoverClear(uid) {
  clearTimeout(tableHoverTimer);
  tableHoverTimer = setTimeout(() => {
    if (tableHoverOnHandle) return;
    if (tableHover && tableHover.uid === uid) applyTableHover(uid, null, null);
  }, 180);
}

function cancelTableHoverClear() {
  clearTimeout(tableHoverTimer);
  tableHoverTimer = null;
}

function applyTableHover(uid, r, c) {
  cancelTableHoverClear();
  tableHover = r == null || c == null ? null : { uid, r, c };
  for (const cell of document.querySelectorAll(`.table-cell[data-block-uid="${uid}"]`)) {
    const td = cell.closest(".table-td");
    if (!td) continue;
    const rr = Number(cell.dataset.r), cc = Number(cell.dataset.c);
    td.classList.toggle("row-hover", !!tableHover && rr === r);
    td.classList.toggle("col-hover", !!tableHover && cc === c);
    const colHandle = td.querySelector(":scope > .table-col-handle");
    if (colHandle) colHandle.classList.toggle("visible", !!tableHover && cc === c);
    const rowHandle = td.querySelector(":scope > .table-row-handle");
    if (rowHandle) rowHandle.classList.toggle("visible", !!tableHover && rr === r);
  }
}

const TBL_ICON = {
  header: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><rect x="2" y="2.5" width="12" height="11" rx="2"/><path d="M2 6h12M6.5 6v7.5"/></svg>',
  left: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.5 8h-9M7 4.5 3.5 8 7 11.5"/></svg>',
  right: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8h9M9 4.5 12.5 8 9 11.5"/></svg>',
  up: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 13V4M4.5 7.5 8 4l3.5 3.5"/></svg>',
  down: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3v9M4.5 8.5 8 12l3.5-3.5"/></svg>',
  duplicate: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 5.5V4a1.5 1.5 0 0 0-1.5-1.5H4A1.5 1.5 0 0 0 2.5 4v5A1.5 1.5 0 0 0 4 10.5h1.5"/></svg>',
  clear: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="5.5"/><path d="m5.8 5.8 4.4 4.4M10.2 5.8l-4.4 4.4"/></svg>',
  sort: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 3v10M2.5 5.5 5 3l2.5 2.5M11 13V3M8.5 10.5 11 13l2.5-2.5"/></svg>',
  trash: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5M6.8 7v4M9.2 7v4"/></svg>',
};

const TBL_COLUMN_TYPE_LABELS = { text: "Text", select: "Select", multi_select: "Multi-select", date: "Date", number: "Number", url: "URL" };

function openTableColumnTypeConfig({ title, label, placeholder, value, inputType = "text", min, max, onSave }) {
  const overlay = el("div", { class: "confirm-overlay" });
  const close = () => overlay.remove();
  const input = el("input", { class: "form-input", type: inputType, placeholder: placeholder || "", value: value ?? "", min: min ?? null, max: max ?? null });
  const submit = () => { const v = input.value; close(); onSave(v); };
  const dialog = el("div", { class: "confirm-dialog" },
    el("h3", { class: "confirm-title" }, title),
    el("label", { class: "form-label" }, label, input),
    el("div", { class: "form-actions" },
      el("button", { class: "small-btn", type: "button", onclick: close }, "Cancel"),
      el("button", { class: "small-btn primary-btn", type: "button", onclick: submit }, "Save"),
    ),
  );
  overlay.append(dialog);
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(); });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { e.preventDefault(); close(); }
    if (e.key === "Enter") { e.preventDefault(); submit(); }
  });
  document.body.append(overlay);
  input.focus();
  try { input.select(); } catch { /* ignore */ }
}

function openTableTypeMenu(anchorEl, block, uid, colIndex, model) {
  closeTableCtxMenu();
  const current = parseTable(block.text).columns[colIndex] || model.columns[colIndex] || { key: "" };
  const currentType = current.type || "text";
  const menu = el("div", { class: "page-menu table-line-menu table-type-menu" });
  const title = el("div", { class: "columns-menu-head" }, "Column type");
  const list = el("div", { class: "table-line-list" });
  for (const type of TABLE_COLUMN_TYPES) {
    const label = TBL_COLUMN_TYPE_LABELS[type] || type;
    const row = el("button", {
      class: "table-line-item", type: "button",
      onmousedown: (e) => {
        e.preventDefault(); e.stopPropagation();
        if (type === "select" || type === "multi_select") {
          closeTableCtxMenu();
          openTableColumnTypeConfig({
            title: `${label} options`,
            label: "Options (semicolon-separated)",
            placeholder: "Open; Done",
            value: (current.options || []).join("; "),
            onSave: (v) => {
              const m = parseTable(block.text);
              tableCommit(block, setColumnType(m, colIndex, type, { options: parseColumnOptions(v) }));
              tableRerender(block);
            },
          });
          return;
        }
        if (type === "number") {
          closeTableCtxMenu();
          openTableColumnTypeConfig({
            title: "Number decimals",
            label: "Decimals allowed",
            inputType: "number",
            min: "0", max: "10",
            value: String(current.decimals ?? 2),
            onSave: (v) => {
              const d = Number(v);
              const m = parseTable(block.text);
              tableCommit(block, setColumnType(m, colIndex, "number", { decimals: Number.isFinite(d) ? d : 2 }));
              tableRerender(block);
            },
          });
          return;
        }
        closeTableCtxMenu();
        const m = parseTable(block.text);
        tableCommit(block, setColumnType(m, colIndex, type));
        tableRerender(block);
      },
    },
      el("span", { class: "table-line-label" }, label),
      type === currentType ? el("span", { class: "table-line-switch on" }, el("span", { class: "table-line-knob" })) : null,
    );
    list.append(row);
  }
  menu.append(title, list);
  document.body.append(menu);
  tableCtxMenuEl = menu;
  const r = anchorEl.getBoundingClientRect();
  menu.style.left = `${Math.round(Math.min(window.innerWidth - menu.offsetWidth - 8, Math.max(8, r.left)))}px`;
  menu.style.top = `${Math.round(Math.min(window.innerHeight - menu.offsetHeight - 8, r.bottom + 4))}px`;
}

/**
 * Column / row line menu (the handle at the top-left of a column or left of a
 * row). Searchable action list like the block menu: header toggle, insert
 * left/right (column) or above/below (row), duplicate, clear contents, delete.
 */
function openTableLineMenu(kind, index, anchorEl, block, uid) {
  closeTableCtxMenu();
  const model = parseTable(block.text);
  const isCol = kind === "col";
  const count = isCol ? model.columns.length : model.rows.length;
  if (index < 0 || index >= count) return;
  const menu = el("div", { class: "page-menu table-line-menu" });
  const search = el("input", { class: "table-line-search", type: "text", placeholder: "Search actions…" });
  const list = el("div", { class: "table-line-list" });
  const headerOn = isCol ? model.headerCol : model.headerRow;
  const colModel = isCol ? model.columns[index] : null;
  const actions = [
    { id: "header", label: isCol ? "Header column" : "Header row", icon: TBL_ICON.header, toggle: headerOn,
      run: () => tableCommit(block, isCol ? toggleHeaderCol(model) : toggleHeaderRow(model)) },
    ...(isCol ? [
      { id: "type", label: `Column type: ${TBL_COLUMN_TYPE_LABELS[colModel?.type || "text"] || "Text"}`, icon: TBL_ICON.header,
        run: () => openTableTypeMenu(anchorEl, block, uid, index, parseTable(block.text)), noRerender: true },
      { id: "sort-custom", label: "Sort: Custom order", icon: TBL_ICON.sort, toggle: !colModel?.sort,
        run: () => tableCommit(block, setColumnSort(parseTable(block.text), index, null)) },
      { id: "sort-asc", label: "Sort: Ascending", icon: TBL_ICON.sort, toggle: colModel?.sort === "asc",
        run: () => tableCommit(block, setColumnSort(parseTable(block.text), index, "asc")) },
      { id: "sort-desc", label: "Sort: Descending", icon: TBL_ICON.sort, toggle: colModel?.sort === "desc",
        run: () => tableCommit(block, setColumnSort(parseTable(block.text), index, "desc")) },
    ] : []),
    { id: "insert-before", label: isCol ? "Insert left" : "Insert above", icon: isCol ? TBL_ICON.left : TBL_ICON.up,
      run: () => tableCommit(block, isCol ? insertCol(model, index) : insertRow(model, index)) },
    { id: "insert-after", label: isCol ? "Insert right" : "Insert below", icon: isCol ? TBL_ICON.right : TBL_ICON.down,
      run: () => tableCommit(block, isCol ? insertCol(model, index + 1) : insertRow(model, index + 1)) },
    { id: "duplicate", label: "Duplicate", icon: TBL_ICON.duplicate,
      run: () => tableCommit(block, isCol ? duplicateCol(model, index) : duplicateRow(model, index)) },
    { id: "clear", label: "Clear contents", icon: TBL_ICON.clear,
      run: () => tableCommit(block, isCol ? clearCol(model, index) : clearRow(model, index)) },
    { id: "delete", label: "Delete", icon: TBL_ICON.trash, danger: true,
      run: () => { tableSel = null; tableCommit(block, isCol ? deleteCol(model, index) : deleteRow(model, index)); } },
  ];
  const renderList = () => {
    const q = search.value.trim().toLowerCase();
    list.replaceChildren();
    for (const a of actions) {
      if (q && !a.label.toLowerCase().includes(q)) continue;
      const row = el("button", { class: `table-line-item${a.danger ? " danger" : ""}`, onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); closeTableCtxMenu(); a.run(); if (!a.noRerender) tableRerender(block); } },
        el("span", { class: "table-line-icon", html: a.icon }),
        el("span", { class: "table-line-label" }, a.label),
      );
      row.querySelector(".table-line-icon").innerHTML = a.icon;
      if (a.toggle !== undefined) {
        row.append(el("span", { class: `table-line-switch${a.toggle ? " on" : ""}` }, el("span", { class: "table-line-knob" })));
      }
      list.append(row);
    }
  };
  search.addEventListener("input", renderList);
  search.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { e.preventDefault(); closeTableCtxMenu(); }
    if (e.key === "Enter") { e.preventDefault(); const first = list.querySelector(".table-line-item"); if (first) first.dispatchEvent(new MouseEvent("mousedown", { bubbles: true })); }
  });
  renderList();
  menu.append(search, list);
  document.body.append(menu);
  tableCtxMenuEl = menu;
  const r = anchorEl.getBoundingClientRect();
  const mr = menu.getBoundingClientRect();
  let left = isCol ? r.left : r.left - mr.width - 6;
  let top = isCol ? r.bottom + 4 : r.top;
  if (left + mr.width > window.innerWidth - 8) left = Math.max(8, window.innerWidth - mr.width - 8);
  if (left < 8) left = 8;
  if (top + mr.height > window.innerHeight - 8) top = Math.max(8, window.innerHeight - mr.height - 8);
  menu.style.left = `${Math.round(left)}px`;
  menu.style.top = `${Math.round(top)}px`;
  search.focus();
}

function tableSelFor(uid) {
  return tableSel && tableSel.uid === uid ? tableSel : null;
}

function tableSelNorm(sel) {
  return { r0: Math.min(sel.r0, sel.r1), r1: Math.max(sel.r0, sel.r1), c0: Math.min(sel.c0, sel.c1), c1: Math.max(sel.c0, sel.c1) };
}

function tableCommit(block, model) {
  block.text = serializeTable(model);
  blocksCommit();
}

function tableRerender(block) {
  blocksCommit();
  rerenderMain();
}

/** Find the cell element under a viewport point. */
function tableCellAtPoint(x, y) {
  const elAt = document.elementFromPoint(x, y);
  return elAt?.closest?.(".table-cell[data-r]") || null;
}

/** Focus a table cell editable and put the caret at its start/end. */
function focusTableCell(cellEl, where = "end") {
  if (!cellEl) return;
  const editable = cellEl.matches?.(".table-cell-editable") ? cellEl : cellEl.querySelector(".table-cell-editable, .table-cell-control, input, select, textarea, button");
  if (!editable) return;
  setActiveBlock(cellEl.dataset.blockUid);
  try {
    editable.focus();
    const range = document.createRange();
    if (where === "start") range.setStart(editable, 0);
    else range.selectNodeContents(editable);
    range.collapse(!(where === "end"));
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  } catch { /* ignore */ }
}

/** Move to the next/previous cell in row-major order (skipping covered cells). */
function tableMoveCell(uid, r, c, dr, dc) {
  const cells = [...document.querySelectorAll(`.table-cell[data-block-uid="${uid}"]`)];
  const at = cells.findIndex((x) => Number(x.dataset.r) === r && Number(x.dataset.c) === c);
  if (at < 0) return false;
  const prev = cells[at - 1], next = cells[at + 1];
  const target = (dr > 0 || dc > 0) ? next : prev;
  if (!target) return false;
  focusTableCell(target, (dr > 0 || dc > 0) ? "start" : "end");
  return true;
}

function openTableChooser(slashUid) {
  // Notion/Word-style size picker: hover the grid to choose rows x columns.
  const overlay = el("div", { class: "confirm-overlay" });
  const close = () => overlay.remove();
  const VISIBLE = 8;
  const sizeLabel = el("div", { class: "table-chooser-size" }, "3 × 3");
  let hoverR = 3, hoverC = 3;
  const grid = el("div", { class: "table-chooser-grid" });
  const cells = [];
  const paint = () => {
    for (const cellEl of cells) {
      const r = Number(cellEl.dataset.r), c = Number(cellEl.dataset.c);
      cellEl.classList.toggle("on", r <= hoverR && c <= hoverC);
    }
    sizeLabel.textContent = `${hoverR} × ${hoverC}`;
  };
  const insert = (rows, cols) => {
    const { rows: r, cols: c } = clampTableSize(rows, cols);
    close();
    const blocks = editorBlocks();
    const cur = blocks.find((x) => x.__uid === slashUid) || null;
    const tb = newBlock("table", serializeTable(createTable(r, c)));
    let targetUid;
    if (cur) {
      const stripped = String(cur.text || "").replace(/\s*\/[^\s]*$/, "").trim();
      if (stripped === "") {
        cur.type = "table"; cur.text = tb.text; targetUid = cur.__uid;
      } else {
        cur.text = stripped;
        tb.__uid = blockEditorData().__uid.next++;
        blocks.splice(blocks.indexOf(cur) + 1, 0, tb);
        targetUid = tb.__uid;
      }
    } else {
      tb.__uid = blockEditorData().__uid.next++;
      blocks.push(tb);
      targetUid = tb.__uid;
    }
    blocksCommit();
    rerenderMain();
    requestAnimationFrame(() => {
      const first = document.querySelector(`.table-cell[data-block-uid="${targetUid}"][data-r="0"][data-c="0"]`);
      if (first) focusTableCell(first, "end");
    });
  };
  for (let r = 1; r <= VISIBLE; r++) {
    for (let c = 1; c <= VISIBLE; c++) {
      const cellEl = el("button", {
        class: "table-chooser-cell",
        "data-r": String(r), "data-c": String(c),
        title: `${r} × ${c}`,
        onmouseenter: () => { hoverR = r; hoverC = c; paint(); },
        onmousedown: (e) => { e.preventDefault(); insert(r, c); },
      });
      cells.push(cellEl);
      grid.append(cellEl);
    }
  }
  const dialog = el("div", { class: "confirm-dialog table-chooser" },
    el("h3", {}, "Insert table"),
    grid,
    sizeLabel,
  );
  grid.addEventListener("mouseleave", () => { hoverR = 3; hoverC = 3; paint(); });
  paint();
  overlay.append(dialog);
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(); });
  document.body.append(overlay);
}

/** Context menu for a table cell / selected cell range. */
function openTableCtxMenu(anchorEl, block, uid, model) {
  closeTableCtxMenu();
  const sel = tableSelFor(uid);
  const rect = anchorEl.getBoundingClientRect();
  const menu = el("div", { class: "page-menu table-ctx" });
  const item = (label, fn) => el("button", { class: "page-menu-item", onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); closeTableCtxMenu(); fn(); } }, label);
  const n = sel ? tableSelNorm(sel) : null;
  const r = Number(anchorEl.dataset.r), c = Number(anchorEl.dataset.c);
  const multiple = n && (n.r1 > n.r0 || n.c1 > n.c0);
  const atRow = n ? n.r0 : r, atCol = n ? n.c0 : c;
  const items = [
    item("Insert row above", () => { const next = insertRow(model, atRow); tableCommit(block, next); tableRerender(block); }),
    item("Insert row below", () => { const next = insertRow(model, (n ? n.r1 : r) + 1); tableCommit(block, next); tableRerender(block); }),
    item("Insert column left", () => { const next = insertCol(model, atCol); tableCommit(block, next); tableRerender(block); }),
    item("Insert column right", () => { const next = insertCol(model, (n ? n.c1 : c) + 1); tableCommit(block, next); tableRerender(block); }),
    el("div", { class: "menu-sep" }),
    item("Delete row", () => { const next = deleteRow(model, r); tableSel = null; tableCommit(block, next); tableRerender(block); }),
    item("Delete column", () => { const next = deleteCol(model, c); tableSel = null; tableCommit(block, next); tableRerender(block); }),
  ];
  if (multiple && n) {
    items.push(el("div", { class: "menu-sep" }));
    items.push(item("Merge cells", () => { const next = mergeCells(model, n.r0, n.c0, n.r1, n.c1); tableSel = null; tableCommit(block, next); tableRerender(block); }));
  }
  if (isMerged(model, r, c) && !multiple) {
    // Find the top-left of the merge covering (r,c) and offer split.
    const cov = cellCoverage(model);
    let top = null;
    for (const m of model.merges) if (r >= m.row && r < m.row + m.rowspan && c >= m.col && c < m.col + m.colspan) top = m;
    if (top) items.push(el("div", { class: "menu-sep" }), item("Split cell", () => { const next = splitCell(model, top.row, top.col); tableCommit(block, next); tableRerender(block); }));
    void cov;
  }
  items.push(el("div", { class: "menu-sep" }),
    item(`${model.headerRow ? "✓ " : ""}Header row`, () => { tableCommit(block, toggleHeaderRow(model)); tableRerender(block); }),
    item(`${model.headerCol ? "✓ " : ""}Header column`, () => { tableCommit(block, toggleHeaderCol(model)); tableRerender(block); }),
  );
  menu.append(...items);
  document.body.append(menu);
  tableCtxMenuEl = menu;
  const mr = menu.getBoundingClientRect();
  let left = rect.left, top = rect.bottom + 4;
  if (left + mr.width > window.innerWidth - 8) left = Math.max(8, window.innerWidth - mr.width - 8);
  if (top + mr.height > window.innerHeight - 8) top = Math.max(8, rect.top - mr.height - 4);
  menu.style.left = `${Math.round(left)}px`;
  menu.style.top = `${Math.round(top)}px`;
}

/**
 * Render the table block: a real <table> with contenteditable cells (inline
 * markdown formatting + page refs), header styles, merges, resizable columns
 * and rows, hover add handles, cell range selection and a context menu.
 */
function renderTableBlock(block, uid, blocks) {
  const model = parseTable(block.text);
  const ro = currentReadonly();
  const cov = cellCoverage(model);
  const sel = tableSelFor(uid);
  const norm = sel ? tableSelNorm(sel) : null;
  const table = el("table", { class: "table-grid", "data-block-uid": uid });
  const colgroup = el("colgroup", {});
  model.columns.forEach((c, i) => {
    colgroup.append(el("col", { "data-col": String(i), style: c.width ? `width:${c.width}px` : "" }));
  });
  table.append(colgroup);
  const tbody = el("tbody", {});

  const rowHeader = model.rows[0], colHeader = model.columns[0];
  model.rows.forEach((row, r) => {
    const tr = el("tr", { "data-row": String(r), style: row.height ? `height:${row.height}px` : "" });
    model.columns.forEach((col, c) => {
      const pos = `${r}|${c}`;
      if (cov.covered.has(pos)) return; // covered by a merge
      const td = el("td", { class: "table-td" });
      const top = cov.byTop.get(pos);
      if (top) { td.rowSpan = top.rowspan; td.colSpan = top.colspan; td.classList.add("table-merged"); }
      const header = (r === 0 && model.headerRow) || (c === 0 && model.headerCol);
      if (header) td.classList.add("table-header");
      if (sel && r >= norm.r0 && r <= norm.r1 && c >= norm.c0 && c <= norm.c1) td.classList.add("cell-selected");
      const colSpan = top ? top.colspan : 1, rowSpan = top ? top.rowspan : 1;
      if (c + colSpan - 1 === model.columns.length - 1) td.classList.add("td-last-col");
      if (r + rowSpan - 1 === model.rows.length - 1) td.classList.add("td-last-row");

      const text = cellText(model, row.id, col.key);
      const colType = header ? "text" : (col.type || "text");
      const commitCell = (value) => {
        const next = setCellText(model, row.id, col.key, value);
        block.text = serializeTable(next);
        Object.assign(model, next);
        blocksCommit();
      };
      const typedCell = (control, extraClass = "") => el("div", {
        class: `table-cell table-cell-typed${extraClass ? " " + extraClass : ""}`,
        "data-block-uid": String(uid), "data-r": String(r), "data-c": String(c),
        onfocusin: () => setActiveBlock(uid),
      }, control);
      let editable;
      if (colType === "text") {
        editable = el("div", {
          class: "table-cell table-cell-editable",
          contenteditable: ro ? "false" : "true",
          "data-block-uid": String(uid),
          "data-r": String(r), "data-c": String(c),
          oninput: (e) => {
            const md = domToMarkdown(e.target);
            const next = setCellText(model, row.id, col.key, md);
            block.text = serializeTable(next);
            // Keep the model reference used by later edits in this closure current.
            Object.assign(model, next);
            // Inline formatting refresh: same as text blocks, when the rendered
            // HTML differs (e.g. closing **), re-render the cell, caret at end.
            if (e.target.isConnected) {
              const html = renderInlineHtml(md);
              if (html !== e.target.innerHTML) {
                e.target.innerHTML = html;
                const rng = document.createRange();
                rng.selectNodeContents(e.target);
                rng.collapse(false);
                const s2 = window.getSelection();
                s2.removeAllRanges();
                s2.addRange(rng);
              }
            }
            blocksCommit();
          },
          onkeydown: (e) => {
            // The cell owns its keys: don't let Enter/Tab/arrows bubble to the
            // block-level keydown handler (which would split the block).
            e.stopPropagation();
            if (e.key === "Tab") {
              e.preventDefault();
              if (e.shiftKey) { if (!tableMoveCell(uid, r, c, 0, -1)) focusTitleEnd(); }
              else if (!tableMoveCell(uid, r, c, 0, 1)) {
                // At the last cell: add a row and move into it.
                const next = insertRow(parseTable(block.text), model.rows.length);
                tableCommit(block, next);
                tableRerender(block);
                requestAnimationFrame(() => {
                  const firstNew = document.querySelector(`.table-cell[data-block-uid="${uid}"][data-r="${model.rows.length}"][data-c="0"]`);
                  if (firstNew) focusTableCell(firstNew, "start");
                });
              }
              return;
            }
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              const next = tableMoveCell(uid, r, c, 1, 0);
              if (!next) {
                const m2 = insertRow(parseTable(block.text), model.rows.length);
                tableCommit(block, m2);
                tableRerender(block);
                requestAnimationFrame(() => {
                  const firstNew = document.querySelector(`.table-cell[data-block-uid="${uid}"][data-r="${model.rows.length}"][data-c="${c}"]`);
                  if (firstNew) focusTableCell(firstNew, "start");
                });
              }
              return;
            }
            if (e.key === "Escape") { e.preventDefault(); e.target.blur(); return; }
            // Arrow keys: follow the direction through the grid — Down/Up move
            // to the cell below/above in the same column (and to the next/prev
            // page block at the table's vertical edges); Left/Right stay in the
            // row. Within multi-line cell text arrows move the caret normally.
            if ((e.key === "ArrowUp" || e.key === "ArrowDown" || e.key === "ArrowLeft" || e.key === "ArrowRight") && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
              const s2 = window.getSelection();
              if (!s2 || !s2.rangeCount || !s2.isCollapsed) return;
              const range = s2.getRangeAt(0);
              const pre = document.createRange(); pre.selectNodeContents(e.target); pre.setEnd(range.startContainer, range.startOffset);
              const post = document.createRange(); post.selectNodeContents(e.target); post.setStart(range.endContainer, range.endOffset);
              const atTextStart = pre.toString() === "", atTextEnd = post.toString() === "";
              const dir = e.key === "ArrowUp" ? "up" : e.key === "ArrowDown" ? "down" : e.key === "ArrowLeft" ? "left" : "right";
              let atBoundary = false;
              if (dir === "left") atBoundary = atTextStart;
              else if (dir === "right") atBoundary = atTextEnd;
              else {
                // First / last visual line of the cell's text.
                const caret = caretClientRect(e.target, range);
                const box = e.target.getBoundingClientRect();
                const lh = parseFloat(getComputedStyle(e.target).lineHeight) || 20;
                const caretTop = caret && (caret.top || caret.bottom) ? caret.top : box.top;
                const caretBottom = caret && (caret.top || caret.bottom) ? caret.bottom : caretTop + lh;
                const onFirstLine = caretTop - box.top < lh / 2;
                const onLastLine = box.bottom - caretBottom < lh / 2;
                atBoundary = dir === "up" ? onFirstLine : onLastLine;
              }
              if (!atBoundary) return;
              e.preventDefault();
              const target = moveCell(parseTable(block.text), r, c, dir);
              if (target && typeof target === "object") {
                const cellEl = document.querySelector(`.table-cell[data-block-uid="${uid}"][data-r="${target.r}"][data-c="${target.c}"]`);
                if (cellEl) focusTableCell(cellEl, dir === "down" || dir === "right" ? "start" : "end");
                return;
              }
              if (target === "next-block" || target === "prev-block") {
                const all = editorBlocks();
                const idx = all.indexOf(block);
                if (idx < 0) return;
                const res = moveBlock(all, idx, target === "next-block" ? "down" : "up");
                applyBlockNav(all, res);
                return;
              }
              // Horizontal edge: put the caret at the text edge in THIS cell
              // (the native default would be prevented otherwise).
              if (dir === "left") focusTableCell(editable, "start");
              else focusTableCell(editable, "end");
            }
          },
          onmousedown: (e) => {
            const ref = e.target.closest?.("[data-page-ref]");
            if (ref) {
              const targetId = ref.getAttribute("data-page-ref");
              if (state.elements.some((x) => x.id === targetId)) { e.preventDefault(); e.stopPropagation(); openElement("page", targetId); }
              return;
            }
            if (state.selectedBlocks.size) clearBlockSelection();
          },
          onclick: (e) => {
            const ref = e.target.closest?.("[data-page-ref]");
            if (ref) return;
          },
        });
        editable.innerHTML = renderInlineHtml(text);
      } else if (colType === "select") {
        const opts = Array.isArray(col.options) ? col.options : [];
        const sel = el("select", { class: "table-cell-control table-cell-select", "aria-label": "Cell value", disabled: ro ? "disabled" : null, onchange: (e) => commitCell(e.target.value) });
        sel.append(el("option", { value: "" }, "—"));
        for (const o of opts) sel.append(el("option", { value: o }, o));
        if (text && !opts.includes(text)) sel.append(el("option", { value: text }, text));
        sel.value = text || "";
        editable = typedCell(sel);
      } else if (colType === "multi_select") {
        const opts = Array.isArray(col.options) ? col.options : [];
        const selected = new Set(String(text || "").split(",").map((s) => s.trim()).filter(Boolean));
        const wrap = el("div", { class: "table-cell-multi" });
        if (!opts.length) wrap.append(el("span", { class: "table-cell-empty" }, "No options"));
        for (const o of opts) {
          const cb = el("input", { type: "checkbox" });
          cb.checked = selected.has(o);
          cb.disabled = !!ro;
          cb.addEventListener("change", () => {
            if (cb.checked) selected.add(o); else selected.delete(o);
            commitCell(opts.filter((x) => selected.has(x)).join(", "));
          });
          wrap.append(el("label", { class: "table-cell-check" }, cb, el("span", {}, o)));
        }
        editable = typedCell(wrap, "table-cell-multi-cell");
      } else if (colType === "date") {
        const val = /^\d{4}-\d{2}-\d{2}/.test(text) ? text.slice(0, 10) : "";
        const inp = el("input", { class: "table-cell-control table-cell-date", type: "date", value: val, disabled: ro ? "disabled" : null, onchange: (e) => commitCell(e.target.value) });
        editable = typedCell(inp);
      } else if (colType === "number") {
        const decimals = Number.isFinite(Number(col.decimals)) ? Math.max(0, Math.min(10, Math.round(Number(col.decimals)))) : 2;
        const step = decimals > 0 ? (1 / (10 ** decimals)).toFixed(decimals) : "1";
        const inp = el("input", {
          class: "table-cell-control table-cell-number", type: "number", step, value: text, disabled: ro ? "disabled" : null,
          oninput: (e) => commitCell(e.target.value),
          onblur: (e) => {
            const raw = e.target.value.trim();
            if (raw === "") { if (text) commitCell(""); return; }
            const n = Number(raw);
            if (Number.isFinite(n)) {
              const fixed = n.toFixed(decimals);
              if (fixed !== e.target.value) { e.target.value = fixed; commitCell(fixed); }
            }
          },
        });
        editable = typedCell(inp);
      } else if (colType === "url") {
        const invalid = (v) => !!v.trim() && !/^https?:\/\//i.test(v.trim());
        const inp = el("input", {
          class: "table-cell-control table-cell-url", type: "url", placeholder: "https://…", spellcheck: "false",
          value: text, disabled: ro ? "disabled" : null,
          oninput: (e) => { e.target.classList.toggle("invalid", invalid(e.target.value)); commitCell(e.target.value); },
        });
        if (invalid(text)) inp.classList.add("invalid");
        editable = typedCell(inp);
      }
      td.append(editable);

      // Selection drag across cells: mousedown starts a potential drag.
      td.addEventListener("mousedown", (e) => {
        if (ro || e.button !== 0 || e.detail > 1) return;
        if (e.target.closest?.(".table-cell-control, .table-cell-multi, input, select, textarea, button")) return;
        tableDrag = { uid, r, c, moved: false };
        const onMove = (ev) => {
          if (!tableDrag || tableDrag.uid !== uid) return;
          const cell = tableCellAtPoint(ev.clientX, ev.clientY);
          if (!cell || cell.dataset.blockUid !== String(uid)) return;
          const rr = Number(cell.dataset.r), cc = Number(cell.dataset.c);
          if (!tableDrag.moved && rr === tableDrag.r && cc === tableDrag.c) return;
          tableDrag.moved = true;
          ev.preventDefault();
          window.getSelection()?.removeAllRanges?.();
          document.activeElement?.blur?.();
          tableSel = { uid, r0: tableDrag.r, c0: tableDrag.c, r1: rr, c1: cc };
          paintTableSelection(uid);
        };
        const onUp = () => {
          window.removeEventListener("mousemove", onMove, true);
          window.removeEventListener("mouseup", onUp, true);
          const moved = tableDrag?.moved;
          tableDrag = null;
          if (moved) {
            // Keep the selection; prevent a click from collapsing it.
            const swallow = (ce) => { ce.stopPropagation(); ce.preventDefault(); };
            window.addEventListener("click", swallow, { capture: true, once: true });
            setTimeout(() => window.removeEventListener("click", swallow, true), 0);
          } else {
            // Plain click: clear multi-cell selection.
            if (tableSel && tableSel.uid === uid) { tableSel = null; paintTableSelection(uid); }
          }
        };
        window.addEventListener("mousemove", onMove, true);
        window.addEventListener("mouseup", onUp, true);
      });
      td.addEventListener("contextmenu", (e) => {
        if (ro) return;
        if (e.target.closest?.(".table-cell-control, .table-cell-multi, input, select, textarea")) return;
        e.preventDefault();
        e.stopPropagation();
        if (!tableSel || tableSel.uid !== uid || !inTableSel(tableSel, r, c)) {
          tableSel = { uid, r0: r, c0: c, r1: r, c1: c };
          paintTableSelection(uid);
        }
        openTableCtxMenu(editable, block, uid, model);
      });

      // Row/column hover highlight + line handles + resizers.
      td.addEventListener("mouseenter", () => applyTableHover(uid, r, c));
      td.addEventListener("mouseleave", () => { if (tableHover && tableHover.uid === uid) queueTableHoverClear(uid); });
      if (!ro) {
        // Hovering a handle keeps the row/column highlight alive and lets the
        // pointer arrive from the cell (the handle sits outside the cell).
        const handleHover = (kind) => ({
          onmouseenter: () => { tableHoverOnHandle = true; cancelTableHoverClear(); applyTableHover(uid, r, c); },
          onmouseleave: () => { tableHoverOnHandle = false; queueTableHoverClear(uid); },
        });
        // Column handle: shown at the top-left of the first-row cell of the column.
        if (r === 0) {
          const ch = el("button", {
            class: "table-col-handle",
            title: "Column actions",
            ...handleHover("col"),
            onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); openTableLineMenu("col", c, e.currentTarget, block, uid); },
          }, el("span", { class: "grip-pill" }, el("span", { class: "grip-dots" })));
          td.append(ch);
        }
        // Row handle: shown at the left edge of the first-column cell of the row.
        if (c === 0) {
          const rh = el("button", {
            class: "table-row-handle",
            title: "Row actions",
            ...handleHover("row"),
            onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); openTableLineMenu("row", r, e.currentTarget, block, uid); },
          }, el("span", { class: "grip-pill" }, el("span", { class: "grip-dots" })));
          td.append(rh);
        }
      }
      // Column resize handle (header row cells, at the right edge) — shown on hover.
      if (r === 0 && !ro) {
        const handle = el("div", {
          class: "col-resize-handle",
          title: "Drag to resize column",
          onmousedown: (e) => {
            e.preventDefault(); e.stopPropagation();
            startColResize(e, uid, c, block);
          },
        });
        td.append(handle);
      }
      // Row resize handle (left edge of the first cell of the row) — shown on hover.
      if (c === 0 && !ro) {
        const handle = el("div", {
          class: "row-resize-handle",
          title: "Drag to resize row",
          onmousedown: (e) => {
            e.preventDefault(); e.stopPropagation();
            startRowResize(e, r, block);
          },
        });
        td.append(handle);
      }
      tr.append(td);
    });
    tbody.append(tr);
  });
  table.append(tbody);

  const inner = el("div", { class: "table-inner" }, table);
  const wrap = el("div", {
    class: "table-block", tabindex: "-1",
    onmousedown: (e) => {
      if (e.target.closest?.(".table-td, .table-cell-control, button, input, select, textarea, [contenteditable='true']")) return;
      e.preventDefault();
      selectBlockForKeyboard(uid);
    },
    onkeydown: (e) => {
      if (e.key === "Escape" && e.target.closest?.(".table-td")) {
        e.preventDefault();
        e.stopPropagation();
        selectBlockForKeyboard(uid);
      }
    },
  }, inner);
  if (!ro) {
    const addCol = el("button", {
      class: "table-add-col",
      title: "Add column",
      onmousedown: (e) => {
        e.preventDefault(); e.stopPropagation();
        const next = insertCol(parseTable(block.text), model.columns.length);
        tableCommit(block, next); tableRerender(block);
      },
    }, "+");
    inner.append(addCol);
    const addRow = el("button", {
      class: "table-add-row",
      title: "Add row",
      onmousedown: (e) => {
        e.preventDefault(); e.stopPropagation();
        const next = insertRow(parseTable(block.text), model.rows.length);
        tableCommit(block, next); tableRerender(block);
      },
    }, "+");
    wrap.append(addRow);
    // Show a "+" button only when the pointer is near THAT button; never both.
    const updateAddNear = (e) => {
      const near = nearAddButton({ x: e.clientX, y: e.clientY }, addRow.getBoundingClientRect(), addCol.getBoundingClientRect(), 26);
      addRow.classList.toggle("near", near === "row");
      addCol.classList.toggle("near", near === "col");
    };
    wrap.addEventListener("mousemove", updateAddNear);
    wrap.addEventListener("mouseleave", () => { addRow.classList.remove("near"); addCol.classList.remove("near"); });
  }
  return wrap;
}

function inTableSel(sel, r, c) {
  const n = tableSelNorm(sel);
  return r >= n.r0 && r <= n.r1 && c >= n.c0 && c <= n.c1;
}

/** Paint the selected cell range classes (no re-render). */
function paintTableSelection(uid) {
  const sel = tableSelFor(uid);
  const n = sel ? tableSelNorm(sel) : null;
  for (const cell of document.querySelectorAll(`.table-cell[data-block-uid="${uid}"]`)) {
    const td = cell.closest(".table-td");
    if (!td) continue;
    const r = Number(cell.dataset.r), c = Number(cell.dataset.c);
    td.classList.toggle("cell-selected", !!(n && r >= n.r0 && r <= n.r1 && c >= n.c0 && c <= n.c1));
  }
}

function startColResize(e, uid, colIndex, block) {
  const table = e.currentTarget.closest("table");
  if (!table) return;
  const colEl = table.querySelector(`col[data-col="${colIndex}"]`);
  const td = e.currentTarget.closest("td");
  const startX = e.clientX;
  const startW = colEl?.getBoundingClientRect().width || td?.getBoundingClientRect().width || 160;
  const move = (ev) => {
    const w = Math.max(40, Math.round(startW + (ev.clientX - startX)));
    if (colEl) colEl.style.width = `${w}px`;
    block.__resizeCol = { index: colIndex, width: w };
  };
  const up = () => {
    window.removeEventListener("mousemove", move);
    window.removeEventListener("mouseup", up);
    const res = block.__resizeCol;
    delete block.__resizeCol;
    if (res) {
      const next = setColWidth(parseTable(block.text), res.index, res.width);
      tableCommit(block, next);
    }
  };
  window.addEventListener("mousemove", move);
  window.addEventListener("mouseup", up);
}

function startRowResize(e, rowIndex, block) {
  const tr = e.currentTarget.closest("tr");
  if (!tr) return;
  const startY = e.clientY;
  const startH = tr.getBoundingClientRect().height || 36;
  const move = (ev) => {
    const h = Math.max(24, Math.round(startH + (ev.clientY - startY)));
    tr.style.height = `${h}px`;
    block.__resizeRow = { index: rowIndex, height: h };
  };
  const up = () => {
    window.removeEventListener("mousemove", move);
    window.removeEventListener("mouseup", up);
    const res = block.__resizeRow;
    delete block.__resizeRow;
    if (res) {
      const next = setRowHeight(parseTable(block.text), res.index, res.height);
      tableCommit(block, next);
    }
  };
  window.addEventListener("mousemove", move);
  window.addEventListener("mouseup", up);
}

function renderInlineDatabaseBlock(block, uid, blocks) {
  const sel = state.selection;
  const config = parseInlineConfig(block.text);
  if (sel.kind !== "page" || !sel.data) return el("div", { class: "inline-db-block" }, "Inline database");
  if (!config) return el("div", { class: "inline-db-block inline-db-error" }, "Invalid inline database block");
  const key = inlineKeyFor(sel.id, config.id);
  const nextText = serializeInlineConfig(config);
  let scope = state.inlineTables[key];
  if (!scope) {
    scope = ensureInlineScope(key, sel.id, config);
  } else if ((scope.config ? serializeInlineConfig(scope.config) : "") !== nextText) {
    scope.config = config;
    scope.tableId = config.table_id;
    scope.data = null;
    scope.error = "";
    scope.loading = false;
  }
  const load = () => {
    if (!scope.data && !scope.loading && !scope.error) {
      loadInlineTable(key).then(() => {
        if (state.selection.kind === "page" && state.selection.id === sel.id) rerenderMain();
      });
    }
  };
  load();
  const dbEl = state.elements.find((e) => e.kind === "database" && e.id === config.table_id);
  const wrap = el("div", {
    class: "inline-db-block", "data-inline-db-id": config.id, "data-table-id": config.table_id,
    tabindex: "-1",
    onmousedown: (e) => {
      if (e.target.closest?.("button, a, input, select, textarea, [contenteditable='true'], .db-table-editor, .tablewrap")) return;
      e.preventDefault();
      selectBlockForKeyboard(uid);
    },
    onkeydown: (e) => {
      const t = e.target;
      if (t !== e.currentTarget && t.closest?.("input, textarea, select, button, a, [contenteditable='true'], .db-table-editor")) return;
      if (e.key === "Backspace" || e.key === "Delete") { e.preventDefault(); state.selectedBlocks = new Set([String(uid)]); deleteSelectedBlocks(); }
    },
  });
  const head = el("div", { class: "inline-db-head" },
    el("span", { class: "inline-db-head-title" },
      renderIconEl(dbEl?.icon, dbEl?.icon_image, { className: "inline-db-icon", color: dbEl?.icon_color }) || defaultTypeIcon("database", "inline-db-icon"),
      dbEl?.title || config.table_id,
    ),
    el("button", {
      class: "small-btn inline-db-open", type: "button", title: "Open this database in its full view",
      onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); openInlineDatabase(sel.id, config.id); },
    }, el("span", { class: "mi" }, "open_in_new"), "Open"),
  );
  wrap.append(head);
  if (scope.error) {
    wrap.append(el("div", { class: "placeholder inline-db-error" },
      scope.error,
      el("button", { class: "small-btn", type: "button", onmousedown: (e) => { e.preventDefault(); scope.error = ""; loadInlineTable(key).then(() => rerenderMain()); } }, "Retry"),
    ));
  } else if (!scope.data) {
    wrap.append(el("div", { class: "placeholder inline-db-loading" }, "Loading inline database…"));
  } else {
    const data = scope.data;
    const viewTabs = renderDbViewTabs(key, data);
    const topTabs = viewTabs && viewTabs.classList.contains("top");
    const content = topTabs
      ? el("div", { class: "view-content db-with-views top" },
          el("div", { class: "db-top-tabs" }, viewTabs),
          el("div", { class: "db-main-col" }, renderEditableTable(key, data)),
        )
      : el("div", { class: `view-content db-with-views${viewTabs ? " has-left-tabs" : ""}` },
          viewTabs,
          el("div", { class: "db-main-col" }, renderEditableTable(key, data)),
        );
    wrap.append(content);
  }
  return wrap;
}

function renderBlockRow(block, index, blocks) {
  const uid = block.__uid;
  const type = block.type;
  const rowClass = `block-row block-${type}`;

  const controls = () =>
    (currentReadonly() ? null :
    el(
      "div",
      { class: "block-controls" },
      el("button", {
        class: "block-ctl block-plus",
        title: "Add a block below",
        contenteditable: "false",
        onmousedown: (e) => {
          e.preventDefault();
          insertBlockBelow(block, blocks);
        },
      }, "+"),
      el("button", {
        class: "block-ctl block-handle",
        title: "Drag to move · click for actions",
        contenteditable: "false",
        onmousedown: (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (blockMenu && blockMenu.uid === uid) { closeBlockMenu(); return; }
          closeSlash();
          startBlockDrag(e, block, blocks);
        },
      }, el("span", { class: "block-handle-dots", "aria-hidden": "true" })),
    ));

  const depth = block.depth || 0;
  const isList = LIST_TYPES.has(type);

  const marker = () => {
    if (type === "bullet") return el("span", { class: "block-marker" }, "•");
    if (type === "numbered") {
      // Count consecutive numbered blocks at the same depth for the displayed number.
      let n = 1;
      for (let i = index - 1; i >= 0 && blocks[i].type === "numbered"; i--) {
        const d = blocks[i].depth || 0;
        if (d < depth) break;
        if (d === depth) n++;
      }
      return el("span", { class: "block-marker" }, `${n}.`);
    }
    if (type === "todo") {
      return el("span", {
        class: `block-marker block-check${block.checked ? " checked" : ""}`,
        onmousedown: (e) => {
          e.preventDefault();
          block.checked = !block.checked;
          blocksCommit();
          rerenderMain();
        },
      }, block.checked ? "✓" : "");
    }
    // No gutter for text blocks: their text aligns with the title/properties
    // above (the page container's content edge). Lists show a marker there.
    return null;
  };

  const rowAttrs = () => ({
    class: `${rowClass}${isList ? " block-list" : ""}${blockIsFullWidth(block) ? " block-full-width" : ""}${state.activeBlockUid === uid ? " block-active" : ""}${state.selectedBlocks.has(String(uid)) ? " block-selected" : ""}`,
    "data-block-uid": uid,
    "data-depth": String(depth),
    style: isList && depth > 0 ? `--depth-indent:${depth * 24}px` : "",
    oncontextmenu: (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      closeBlockMenu();
      closeSlash();
      blockMenu = { uid, x: Math.round(ev.clientX), y: Math.round(ev.clientY), submenu: null };
      renderBlockMenu();
    },
  });

  // Non-text blocks can be keyboard-selected (ArrowUp/Down) and focused.
  const selectableAttrs = () => ({
    ...rowAttrs(),
    tabindex: "-1",
    onkeydown: (e) => {
      const t = e.target;
      if (t instanceof Element && t !== e.currentTarget && t.closest?.("input, textarea, select, button, a, [contenteditable='true'], .db-table-editor, .table-block")) return;
      onBlockKeydown(e, block, index, blocks);
    },
    onfocus: () => setActiveBlock(uid),
  });
  if (type === "divider") {
    return el("div", rowAttrs(), controls(), marker(), el("hr", { class: "block-divider" }));
  }
  if (type === "image") {
    // Image blocks have no text editable, so the marker/placeholder is skipped.
    return el("div", selectableAttrs(), controls(), renderImageBlock(block, uid, blocks));
  }
  if (type === "link") {
    return el("div", selectableAttrs(), controls(), renderLinkBlock(block));
  }
  if (type === "table") {
    return el("div", selectableAttrs(), controls(), renderTableBlock(block, uid, blocks));
  }
  if (type === "inlinedb") {
    return el("div", selectableAttrs(), controls(), renderInlineDatabaseBlock(block, uid, blocks));
  }
  if (type === "pagelink") {
    // Page link block: a non-editable reference card (click opens the page).
    const m = /^\[\[([^\]]+)\]\]$/.exec((block.text || "").trim());
    const pageId = m ? m[1] : "";
    const target = state.elements.find((e) => e.id === pageId);
    const iconEl = target ? renderIconEl(target.icon, target.icon_image, { className: "pagelink-block-icon", color: target.icon_color }) : null;
    const card = el("div", {
      class: "pagelink-block",
      title: "Open page",
      onmousedown: (ev) => { ev.preventDefault(); ev.stopPropagation(); if (pageId && target) openElement(target.kind, target.id); },
    },
      iconEl || defaultTypeIcon(target?.kind || "page", "pagelink-block-icon"),
      el("span", { class: "pagelink-block-title" }, target?.title || pageId || "Missing page"),
    );
    return el("div", selectableAttrs(), controls(), card);
  }

  if (type === "code") {
    return el("div", rowAttrs(), controls(), marker(), renderCodeBlock(block, uid, blocks));
  }

  const isCode = type === "raw";
  const editable = el("div", {
    class: "block-editable",
    contenteditable: currentReadonly() ? "false" : "true",
    "data-placeholder": isCode ? "Code…" : "Press / to insert blocks",
    "data-always-placeholder": index === 0 && type === "paragraph" ? "1" : null,
    oninput: (e) => {
      const text = isCode ? e.target.innerText.replace(/\n$/, "") : domToMarkdown(e.target);
      e.target.__raw = text;
      onBlockInput(block, text, e.target, blocks);
      // Instant inline formatting: when the markdown toggles formatting state
      // (e.g. the closing ** of **bold** was just typed), re-render the block
      // HTML and keep the caret at the end.
      if (!isCode && block.type !== "divider" && e.target.isConnected) {
        const html = renderInlineHtml(block.text);
        if (html !== e.target.innerHTML) {
          e.target.innerHTML = html;
          const range = document.createRange();
          range.selectNodeContents(e.target);
          range.collapse(false);
          const sel = window.getSelection();
          sel.removeAllRanges();
          sel.addRange(range);
        }
      }
    },
    onkeydown: (e) => onBlockKeydown(e, block, index, blocks),
    onfocus: () => setActiveBlock(uid),
    onmousedown: (e) => {
      const ref = e.target.closest?.("[data-page-ref]");
      if (ref) {
        e.preventDefault();
        const targetId = ref.getAttribute("data-page-ref");
        if (state.elements.some((el) => el.id === targetId)) openElement("page", targetId);
        return;
      }
      setActiveBlock(uid);
      if (e.button === 0 && state.selectedBlocks.size) clearBlockSelection();
      if (e.button === 0) {
        // Own the caret placement so a drag can extend the selection across
        // other blocks (native drag would stop at this contenteditable).
        // preventDefault also stops the browser focusing the editable, so do it.
        e.preventDefault();
        e.currentTarget?.focus?.();
        // Double-click selects the word under the pointer; triple-click the block's text.
        // (Native word selection is suppressed by our preventDefault above.)
        if (e.detail >= 3) {
          selectEditableContents(e.currentTarget);
          return;
        }
        if (e.detail === 2) {
          if (!selectWordAtPoint(e.clientX, e.clientY)) {
            // Clicked on whitespace/punctuation: collapse to the caret position.
            beginCaretDrag(e);
          }
          return;
        }
        beginCaretDrag(e);
      }
    },
    onblur: (e) => {
      // If the block was converted/re-rendered meanwhile (e.g. the slash menu
      // turned this block into a table/image/heading) or the editable was
      // detached, its stale text must not overwrite the new block content.
      if (!e.target.isConnected || block.type !== type) {
        if (slash && slash.blockUid === uid) closeSlash();
        return;
      }
      // Leaving the block: commit current text (avoid clobbering rendered inline markup)
      if (e.target.__raw !== undefined) block.text = e.target.__raw;
      else if (isCode) block.text = e.target.innerText.replace(/\n$/, "");
      if (slash && slash.blockUid === uid) closeSlash();
      blocksCommit();
    },
    onpaste: (e) => {
      // Image on the clipboard → insert an image block after this one.
      const files = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith("image/"));
      if (files.length) {
        e.preventDefault();
        for (const f of files) insertImageFromFile(f, uid);
        return;
      }
      // Plain-text paste keeps the block model clean.
      e.preventDefault();
      const rawText = (e.clipboardData || window.clipboardData).getData("text/plain");
      const sel = window.getSelection();
      if (!sel.rangeCount) return;
      // A copied app link (baseless://page/<id> or baseless://database/<id>)
      // becomes a page reference: whole-block paste turns the block into a
      // page-link card; inline paste inserts a `[[id]]` reference chip.
      if (!isCode) {
        const linkedId = isSingleBaselessLink(rawText);
        if (linkedId) {
          const whole = String(block.text || "").trim() === "" || window.getSelection()?.toString() === String(block.text || "");
          const blocks = editorBlocks();
          const at = blocks.indexOf(block);
          if (whole && at >= 0) {
            const linked = newBlock("pagelink", pageRefLine(linkedId));
            linked.__uid = block.__uid;
            blocks.splice(at, 1, linked);
            clearTimeout(bodySaveTimer);
            blocksCommit();
            rerenderMain();
            focusBlock(linked.__uid, "end");
            return;
          }
          // Inline: insert the `[[id]]` reference into the text at the caret.
          const range = sel.getRangeAt(0);
          range.deleteContents();
          range.insertNode(document.createTextNode(pageRefLine(linkedId)));
          range.collapse(false);
          const md = domToMarkdown(e.target);
          e.target.__raw = md;
          block.text = md;
          blocksCommit();
          return;
        }
      }
      const text = convertBaselessLinks(rawText);
      // Pasting a lone URL: ask how to embed it (card / URL / title).
      const pastedUrl = !isCode ? isSingleUrl(text) : null;
      if (pastedUrl) {
        const whole = String(block.text || "").trim() === "" || window.getSelection()?.toString() === String(block.text || "");
        if (whole) {
          const target = block;
          const previewPromise = fetchLinkMeta(pastedUrl);
          openLinkChooser(document.querySelector(`[data-block-uid="${uid}"]`), {
            url: pastedUrl,
            meta: { title: "", description: "", site: "", image: "" },
            previewPromise,
            onPick: async (style) => {
              const res = await previewPromise;
              if (style === "image") {
                await insertImageFromUrlBlock(target, res.url || pastedUrl);
                return;
              }
              applyLinkBlock(target, style, res.url || pastedUrl, res.meta);
            },
            onCancel: () => {
              // Fall back to a plain text paste into the block.
              block.text = pastedUrl;
              blocksCommit();
              rerenderMain();
            },
          });
          return;
        }
      }
      // Markdown pasted as text (multi-line or block syntax): split into blocks.
      // The text before the caret stays in the current block, the pasted blocks
      // are inserted after it, and any text after the caret becomes a paragraph.
      if (!isCode && looksLikeMarkdown(text)) {
        const range = sel.getRangeAt(0);
        // Text before and after the caret within the editable (markdown form).
        const beforeRange = document.createRange();
        beforeRange.selectNodeContents(e.target);
        beforeRange.setEnd(range.startContainer, range.startOffset);
        const afterRange = document.createRange();
        afterRange.selectNodeContents(e.target);
        afterRange.setStart(range.endContainer, range.endOffset);
        const before = domToMarkdown(beforeRange.cloneContents());
        const after = domToMarkdown(afterRange.cloneContents());
        const parsed = parseMarkdownBlocks(text);
        const all = blocks;
        const at = all.indexOf(block);
        if (at < 0 || parsed.length === 0) return;
        const insert = [];
        // Carry the depth of a list block if pasting into one? No: pasted blocks keep their own types.
        for (const p of parsed) {
          const nb = newBlock(p.type, p.text, !!p.checked, p.depth || 0);
          if (p.lang) nb.lang = p.lang;
          nb.__uid = blockEditorData().__uid.next++;
          insert.push(nb);
        }
        if (after) {
          const trailing = newBlock("paragraph", after);
          trailing.__uid = blockEditorData().__uid.next++;
          insert.push(trailing);
        }
        // Text before the caret stays as a paragraph before the pasted blocks;
        // with the caret at the start the current block is replaced outright.
        if (before) {
          const lead = newBlock("paragraph", before);
          lead.__uid = blockEditorData().__uid.next++;
          all.splice(at, 1, lead, ...insert);
        } else {
          all.splice(at, 1, ...insert);
        }
        blocksCommit();
        rerenderMain();
        focusBlock(insert[insert.length - 1].__uid, "end");
        return;
      }
      const range = sel.getRangeAt(0);
      range.deleteContents();
      range.insertNode(document.createTextNode(text));
      range.collapse(false);
      const md = isCode ? e.target.innerText.replace(/\n$/, "") : domToMarkdown(e.target);
      e.target.__raw = md;
      block.text = md;
      blocksCommit();
    },
  });
  if (isCode) editable.textContent = block.text || "";
  else editable.innerHTML = renderInlineHtml(block.text || "");

  return el("div", rowAttrs(), controls(), marker(), editable);
}

function slashQueryAtEnd(text) {
  // A slash trigger starts at the beginning of the block or after whitespace,
  // and runs to the end of the text (no spaces inside the query).
  const m = /(^|\s)(\/[^\s]*)$/.exec(text);
  return m ? m[2].slice(1) : null;
}

function onBlockInput(block, text, editable, blocks) {
  // A typed/pasted `baseless://page|database/<id>` link converts into a page
  // reference (`[[id]]`; whole-block link becomes a page-link block).
  if (block.type !== "code" && block.type !== "raw" && block.type !== "divider" && text.includes("baseless://")) {
    const converted = convertBaselessLinks(text);
    if (converted !== text) {
      if (/^\[\[[A-Za-z0-9_-]+\]\]$/.test(converted.trim())) {
        block.type = "pagelink";
        block.text = converted.trim();
      } else {
        block.text = converted;
      }
      const editableEl = document.querySelector(`[data-block-uid="${block.__uid}"]`);
      if (editableEl) editableEl.replaceWith(renderBlockRow(block, blocks.indexOf(block), blocks));
      focusBlock(block.__uid, "end");
      blocksCommit();
      return;
    }
  }
  block.text = text;
  // Slash menu: opens when the text ends with "/" or "/query", and continues
  // while it stays a command query. Closes if the slash trigger is gone.
  const q = slashQueryAtEnd(text);
  if (q !== null) {
    if (!slash || slash.blockUid !== block.__uid) openSlash(block.__uid, q);
    else { slash.query = q; slash.index = 0; renderSlashMenu(); }
  } else if (slash && slash.blockUid === block.__uid) {
    closeSlash();
  }

  // Markdown input rule: "# " / "- " / "1. " / "> " / "---" / "- [ ] " / "```"
  // instantly converts the block (only for text blocks, not code/raw).
  if (block.type !== "code" && block.type !== "raw" && block.type !== "divider") {
    const rule = markdownInputRule(text);
    if (rule) {
      block.type = rule.type;
      block.text = rule.text;
      if (rule.type === "todo") block.checked = !!rule.checked;
      // Render the block with its new type and keep the caret at the end.
      const editableEl = document.querySelector(`[data-block-uid="${block.__uid}"]`);
      if (editableEl) editableEl.replaceWith(renderBlockRow(block, blocks.indexOf(block), blocks));
      focusBlock(block.__uid, "end");
      blocksCommit();
      return;
    }
  }
  blocksCommit();
}

let ctrlAllState = null; // { uid, time } — first Ctrl+A selects the block's text; second selects all blocks.

function selectAllBlocks() {
  const uids = editorBlocks().map((b) => String(b.__uid));
  state.selectedBlocks = new Set(uids);
  for (const row of document.querySelectorAll(".block-editor .block-row")) {
    row.classList.toggle("block-selected", state.selectedBlocks.has(String(row.dataset.blockUid)));
  }
}

function onBlockKeydown(e, block, index, blocks) {
  const editable = e.target;
  // A non-text block (page-link, image, link) selected by keyboard: arrow keys
  // keep moving through blocks; text blocks get the caret again.
  const keyboardSelected = state.selectedBlocks.has(String(block.__uid)) && !(editable?.closest?.('[contenteditable="true"], .code-input'));
  if (keyboardSelected && (e.key === "ArrowUp" || e.key === "ArrowDown") && !e.shiftKey) {
    e.preventDefault();
    applyBlockNav(blocks, moveBlock(blocks, index, e.key === "ArrowUp" ? "up" : "down"));
    return;
  }
  if (keyboardSelected && e.key === "Escape") {
    e.preventDefault();
    clearBlockSelection();
    return;
  }
  if (keyboardSelected && (e.key === "Backspace" || e.key === "Delete")) {
    e.preventDefault();
    deleteSelectedBlocks();
    return;
  }
  if (NON_EDITABLE_BLOCKS.has(block.type)) {
    // A non-text block focused directly (e.g. after clicking it) is still
    // deletable from the keyboard.
    if (e.key === "Backspace" || e.key === "Delete") {
      const uid = String(block.__uid);
      const row = document.querySelector(`[data-block-uid="${uid}"]`);
      if (state.selectedBlocks.size === 0 || state.selectedBlocks.has(uid) || document.activeElement === row || row?.contains(document.activeElement)) {
        e.preventDefault();
        state.selectedBlocks = new Set([uid]);
        deleteSelectedBlocks();
      }
    }
    return;
  }
  // Ctrl/Cmd+A: first press selects the current block's text, a second press
  // (right after) selects all blocks.
  if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "a") {
    e.preventDefault();
    e.stopPropagation();
    const hasText = !!(editable && editable.textContent && editable.textContent.length > 0);
    const { step, state: next } = nextCtrlAStep(ctrlAllState, block.__uid, Date.now(), hasText);
    if (step === "selectText") {
      // First press: select all text in the active editable.
      setActiveBlock(block.__uid);
      selectEditableContents(editable);
      ctrlAllState = next;
      return;
    }
    // Second press (or empty block): select every block.
    ctrlAllState = null;
    window.getSelection()?.removeAllRanges?.();
    selectAllBlocks();
    return;
  }
  ctrlAllState = null;
  // Marquee-selected blocks: Delete/Backspace removes them all; Escape clears.
  if (state.selectedBlocks.size > 0 && (e.key === "Backspace" || e.key === "Delete")) {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) {
      e.preventDefault();
      deleteSelectedBlocks();
      return;
    }
  }
  // A selection spanning several blocks: Backspace/Delete removes it, a typed
  // character replaces it. (Native editing only understands one editable.)
  if (isMultiBlockSelection() && !e.ctrlKey && !e.metaKey && !e.altKey) {
    if (e.key === "Backspace" || e.key === "Delete") {
      e.preventDefault();
      deleteMultiBlockSelection("");
      return;
    }
    if (e.key.length === 1) {
      e.preventDefault();
      deleteMultiBlockSelection(e.key);
      return;
    }
    if (e.key === "Escape") {
      window.getSelection()?.removeAllRanges();
      return;
    }
  }
  const caretAtStart = () => {
    const sel = window.getSelection();
    if (!sel.rangeCount) return false;
    const range = sel.getRangeAt(0);
    if (!range.collapsed) return false;
    // At start if the caret's range starts at offset 0 of the editable's first text node.
    if (range.startOffset !== 0) return false;
    const pre = window.getSelection().anchorNode;
    if (pre === editable) return true;
    return pre && pre.textContent === "" || pre === editable.firstChild;
  };
  const caretAtEnd = () => {
    const sel = window.getSelection();
    if (!sel.rangeCount) return false;
    const range = sel.getRangeAt(0);
    if (!range.collapsed) return false;
    const text = editable.innerText.replace(/\n$/, "");
    return range.startOffset === (range.startContainer.textContent || "").length && (range.startContainer === editable ? range.startOffset === text.length : true);
  };

  // Slash menu navigation.
  if (slash && slash.blockUid === block.__uid) {
    const items = filteredCommands();
    if (e.key === "ArrowDown") { e.preventDefault(); slash.index = (slash.index + 1) % Math.max(items.length, 1); renderSlashMenu(); return; }
    if (e.key === "ArrowUp") { e.preventDefault(); slash.index = (slash.index - 1 + Math.max(items.length, 1)) % Math.max(items.length, 1); renderSlashMenu(); return; }
    if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); if (items[slash.index]) applyCommand(items[slash.index].type); return; }
    if (e.key === "Escape") { e.preventDefault(); closeSlash(); return; }
  }

  // Tab / Shift+Tab indent and outdent list items.
  if (e.key === "Tab" && LIST_TYPES.has(block.type)) {
    e.preventDefault();
    const changed = e.shiftKey ? outdentBlock(block) : indentBlock(block, blocks);
    if (changed) {
      blocksCommit();
      rerenderMain();
      focusBlock(block.__uid, "end");
    }
    return;
  }

  // Left/Right arrows at the very start/end of a block move the caret into the
  // previous/next block (skipping divider blocks which have no text).
  if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && !e.shiftKey) {
    const sel = window.getSelection();
    if (sel.rangeCount && sel.isCollapsed) {
      const r = sel.getRangeAt(0);
      const pre = document.createRange();
      pre.selectNodeContents(editable);
      pre.setEnd(r.startContainer, r.startOffset);
      const post = document.createRange();
      post.selectNodeContents(editable);
      post.setStart(r.endContainer, r.endOffset);
      const atStart = pre.toString() === "";
      const atEnd = post.toString() === "";
      if (e.key === "ArrowLeft" && atStart) {
        let j = index - 1;
        while (j >= 0 && blocks[j].type === "divider") j--;
        if (j >= 0) {
          e.preventDefault();
          focusBlock(blocks[j].__uid, "end");
          return;
        }
      }
      if (e.key === "ArrowRight" && atEnd) {
        let j = index + 1;
        while (j < blocks.length && blocks[j].type === "divider") j++;
        if (j < blocks.length) {
          e.preventDefault();
          focusBlock(blocks[j].__uid, "start");
          return;
        }
      }
    }
  }

  // Shift+ArrowUp/Down: extend a text selection across blocks.
  if ((e.key === "ArrowUp" || e.key === "ArrowDown") && e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
    if (extendSelectionAcrossBlocks(e, blocks, index, editable)) {
      e.preventDefault();
      return;
    }
  }

  // Arrow keys: when the caret sits on the first/last visual line of the block,
  // move to the previous/next block (Notion-like).
  if ((e.key === "ArrowUp" || e.key === "ArrowDown") && !e.shiftKey) {
    const sel = window.getSelection();
    if (sel.rangeCount) {
      const range = sel.getRangeAt(0);
      const caret = caretClientRect(editable, range);
      const box = editable.getBoundingClientRect();
      const lineHeight = parseFloat(getComputedStyle(editable).lineHeight) || 24;
      const caretTop = caret && (caret.top || caret.bottom) ? caret.top : box.top;
      const caretBottom = caret && (caret.top || caret.bottom) ? caret.bottom : caretTop + lineHeight;
      const onFirstLine = caretTop - box.top < lineHeight / 2;
      const onLastLine = box.bottom - caretBottom < lineHeight / 2;
      if (e.key === "ArrowUp" && onFirstLine) {
        const r = moveBlock(blocks, index, "up");
        if (r) { e.preventDefault(); applyBlockNav(blocks, r); return; }
      }
      if (e.key === "ArrowDown" && onLastLine) {
        const r = moveBlock(blocks, index, "down");
        if (r) { e.preventDefault(); applyBlockNav(blocks, r); return; }
      }
    }
  }

  if (e.key === "Enter" && !e.shiftKey) {
    if (block.type === "code") return; // allow newlines inside code
    e.preventDefault();
    const text = (block.text || "").replace(/\n/g, " ");
    // Enter on an empty list item: an indented item outdents first; a root item
    // turns back into a paragraph (Notion behaviour).
    if (LIST_TYPES.has(block.type) && text.trim() === "") {
      if ((block.depth || 0) > 0) {
        outdentBlock(block);
      } else {
        block.type = "paragraph";
      }
      rerenderMain();
      focusBlock(block.__uid, "end");
      blocksCommit();
      return;
    }
    // Split at caret: keep left side in this block, put the right side in a new block.
    const sel = window.getSelection();
    let left = text, right = "";
    if (sel.rangeCount) {
      const range = sel.getRangeAt(0);
      const before = document.createRange();
      before.selectNodeContents(editable);
      before.setEnd(range.startContainer, range.startOffset);
      left = before.toString();
      const after = document.createRange();
      after.selectNodeContents(editable);
      after.setStart(range.endContainer, range.endOffset);
      right = after.toString();
    }
    block.text = left;
    const nextType = ["h1", "h2", "h3", "h4", "quote"].includes(block.type) ? "paragraph" : block.type;
    const next = newBlock(nextType === "todo" ? "todo" : nextType, right, false, LIST_TYPES.has(nextType) ? (block.depth || 0) : 0);
    const data = blockEditorData();
    next.__uid = data.__uid.next++;
    blocks.splice(index + 1, 0, next);
    blocksCommit();
    rerenderMain();
    focusBlock(next.__uid, "start");
    return;
  }

  // Backspace/Delete: empty blocks (including list items and the first
  // block) delete directly; non-text blocks delete as a whole; at text edges
  // merge with the adjacent text block.
  if (e.key === "Backspace" || e.key === "Delete") {
    const atStart = e.key === "Backspace" ? caretAtStart() : false;
    const atEnd = e.key === "Delete" ? caretAtEnd() : false;
    const intent = e.key === "Backspace"
      ? backspaceIntent(block, index, blocks, atStart)
      : deleteIntent(block, index, blocks, atEnd);
    if (intent === "delete") {
      e.preventDefault();
      removeBlockWithKeyboard(block, blocks);
      return;
    }
    if (intent === "outdent") {
      e.preventDefault();
      outdentBlock(block);
      blocksCommit();
      rerenderMain();
      focusBlock(block.__uid, "start");
      return;
    }
    if (intent === "merge-prev") {
      e.preventDefault();
      const prev = blocks[index - 1];
      prev.text = (prev.text || "") + (block.text || "");
      blocks.splice(index, 1);
      blocksCommit();
      rerenderMain();
      focusBlock(prev.__uid, "end");
      return;
    }
    if (intent === "merge-next") {
      e.preventDefault();
      const next = blocks[index + 1];
      block.text = (block.text || "") + (next.text || "");
      blocks.splice(index + 1, 1);
      blocksCommit();
      rerenderMain();
      focusBlock(block.__uid, "end");
      return;
    }
  }
}

async function toggleFullWidth(id) {
  const sel = state.selection;
  if (sel.kind !== "page" || !sel.data) return;
  const full = !(sel.data.properties && sel.data.properties.full_width);
  const r = await api.request("save_page", {
    id,
    title: sel.data.title || "",
    blocks: sel.data.blocks || [],
    properties: { full_width: full },
  });
  if (r.ok && sel.data) sel.data.properties = r.result.properties;
  if (state.propsPanelOpen) render();
  else rerenderMain();
}

// ---- Shared view chrome (top bar, cover, icon, properties) ----------------
// ---- Typed properties (Notion-style): rows, editors, menu, add picker ------
// Model helpers live in properties-model.js; types are stored in frontmatter
// `types: {name: type}` and visibility/shape in `prop_meta: {name: {...}}`.

/**
 * Persist property overrides on the current page (null deletes a key).
 * ADR-0010: a row page's properties are the database columns — writes go
 * through `set_row_property` (i.e. the row's cells), single key at a time.
 */
async function savePageProperties(pageId, overrides) {
  const sel = state.selection;
  if (sel.kind !== "page" || sel.id !== pageId || !sel.data) return false;
  if (sel.data.row) {
    const keys = Object.keys(overrides || {});
    if (keys.length === 0) return false;
    for (const name of keys) {
      const value = overrides[name];
      const r = await api.request("set_row_property", { pageId, name, value: value === undefined ? null : value });
      if (!r.ok) { showToast(r.error); return false; }
    }
    const pg = await api.request("page", { id: pageId });
    if (pg.ok && sel.data && state.selection.id === pageId) sel.data.row_properties = pg.result.row_properties || [];
    await refresh();
    rerenderMain();
    return true;
  }
  const r = await api.request("save_page", {
    id: pageId, title: sel.data.title || "", blocks: sel.data.blocks || [],
    properties: overrides,
  });
  if (!r.ok) { showToast(r.error); return false; }
  if (sel.data) sel.data.properties = r.result.properties;
  await refresh();
  rerenderMain();
  return true;
}

/** All property rows for a page (including hidden ones, marked). */
function pagePropertyEntries(props) {
  const p = props || {};
  return propertyEntries(p, p.types, p.prop_meta, LOCKED_PROPERTIES);
}

/** Apply a meta patch for one property: merge with existing, remove empty. */
function withPropMeta(props, name, patch) {
  const meta = normalizeMeta((props || {}).prop_meta);
  const cur = { ...(meta[name] || {}), ...patch };
  for (const k of Object.keys(cur)) if (cur[k] == null || cur[k] === "") delete cur[k];
  const next = { ...meta };
  if (Object.keys(cur).length) next[name] = cur; else delete next[name];
  return Object.keys(next).length ? next : null;
}

function withTypes(props, name, type /* null removes */) {
  const types = normalizeTypes((props || {}).types);
  const next = { ...types };
  if (type) next[name] = type; else delete next[name];
  return Object.keys(next).length ? next : null;
}

/** A colored pill for a select option value. */
function propertyPill(label, color) {
  if (typeof color === "string" && OPTION_COLORS.includes(color)) {
    return el("span", { class: `prop-pill pill-color-${color}` }, String(label));
  }
  const c = statusColor(label);
  return el("span", { class: `prop-pill prop-pill-${c}` }, String(label));
}

/** Date property editor shared by the row page property panel and table cells.
 *  `format`: "date" | "datetime" | "range". Calls `onCommit(value|null)`. */
function dateEditorControl(value, dcfgOrFormat, ro, onCommit) {
  const dcfg = typeof dcfgOrFormat === "string" ? normalizeDateConfig({ format: dcfgOrFormat }) : normalizeDateConfig(dcfgOrFormat);
  const format = dcfg.format;
  const cur = value == null ? "" : String(value);
  const shown = formatDateValue(cur, dcfg);
  if (ro) return el("span", { class: "prop-readonly date-readonly" }, shown || "—");
  if (format === "range") {
    const [s0, e0] = cur.split("/");
    return el("button", { class: "prop-select date-range-btn", title: "Edit date range", onmousedown: (e) => {
      e.preventDefault(); e.stopPropagation();
      openDateRangePopover(e.currentTarget, s0 || "", e0 || "", dcfg, (v) => { if (v !== cur) onCommit(v === "" ? null : v); });
    } }, shown ? el("span", { class: "date-range-text" }, shown) : el("span", { class: "prop-placeholder" }, "Empty"));
  }
  // Date / Date & time: show the value in the configured display style; click
  // opens a small popover with the native date / datetime-local input — or,
  // when a custom pattern is set, a text input in that same pattern order.
  return el("button", { class: "prop-select date-btn", title: "Edit date", onmousedown: (e) => {
    e.preventDefault(); e.stopPropagation();
    openDateSinglePopover(e.currentTarget, cur, dcfg, (v) => { if (v !== cur) onCommit(v === "" ? null : v); });
  } }, shown ? el("span", { class: "date-text" }, shown) : el("span", { class: "prop-placeholder" }, "Empty"));
}

/** Text input for a date value typed in the column's custom pattern order
 * (e.g. "19-12-2026" for pattern "DD-MM-YYYY"). Returns the input + an inline
 * validation message element; `read()` gives "" or the stored value, and the
 * message shows when the text is not a valid date. */
function patternDateInput(cur, dcfg) {
  const pat = dateInputPattern(dcfg);
  const fmt = dcfg.format === "datetime" ? "datetime" : "date";
  const inp = el("input", {
    class: "form-input pattern-date-input", type: "text", spellcheck: "false", autocomplete: "off",
    placeholder: pat, value: cur ? formatDateValue(cur, { format: fmt, display: "pattern", pattern: pat }) : "",
  });
  const msg = el("div", { class: "date-pattern-error" }, "");
  const check = () => {
    const raw = inp.value.trim();
    if (!raw) { msg.textContent = ""; return; }
    const v = parseDateWithPattern(raw, dcfg);
    msg.textContent = v ? "" : `Enter a date as ${pat}`;
  };
  inp.addEventListener("input", check);
  return { inp, msg, pat, read: () => { const raw = inp.value.trim(); return raw ? parseDateWithPattern(raw, dcfg) : ""; } };
}

/** Popover with a native date / datetime-local input for one date value. */
function openDateSinglePopover(anchor, cur, dcfgOrFormat, onCommit) {
  const dcfg = typeof dcfgOrFormat === "string" ? normalizeDateConfig({ format: dcfgOrFormat }) : normalizeDateConfig(dcfgOrFormat);
  const format = dcfg.format;
  const usePattern = dateInputFollowsPattern(dcfg) && format !== "range";
  let inp, extra = null, vmsg = null;
  const patIn = usePattern ? patternDateInput(cur, dcfg) : null;
  if (patIn) {
    inp = patIn.inp; vmsg = patIn.msg;
    const hint2 = el("div", { class: "form-hint" }, format === "datetime" ? "Type the date and time in this order: " : "Type the date in this order: ", el("code", {}, patIn.pat));
    extra = hint2;
  } else {
    inp = el("input", {
      class: "form-input", type: format === "datetime" ? "datetime-local" : "date",
      value: dateValueForInput(cur, format),
    });
  }
  const apply = () => {
    if (patIn) {
      const raw = patIn.inp.value.trim();
      if (!raw) { closePropPopover(); onCommit(""); return; }
      const v = parseDateWithPattern(raw, dcfg);
      if (!v) { patIn.msg.textContent = `Enter a date as ${patIn.pat}`; patIn.inp.focus(); return; }
      closePropPopover();
      onCommit(v);
      return;
    }
    const raw = inp.value || "";
    const v = format === "datetime" ? (raw ? raw.slice(0, 16) : "") : raw;
    closePropPopover();
    onCommit(v);
  };
  const pop = showPropPopover(anchor, [
    el("label", { class: "form-label" }, format === "datetime" ? "Date & time" : "Date", inp),
    ...(extra ? [extra] : []),
    ...(vmsg ? [vmsg] : []),
    el("div", { class: "form-actions" },
      el("button", { class: "small-btn", onmousedown: (e) => { e.preventDefault(); closePropPopover(); onCommit(""); } }, "Clear"),
      el("button", { class: "small-btn primary", onclick: apply }, "Done"),
    ),
  ], { cls: "date-range-pop" });
  pop?.addEventListener("mousedown", (e) => e.stopPropagation());
  inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); apply(); } });
  inp.focus();
  inp.select?.();
}

/** Popover to edit a date range: start + end date inputs. */
function openDateRangePopover(anchor, start, end, dcfgOrFormat, onCommit) {
  const dcfg = typeof dcfgOrFormat === "string" ? normalizeDateConfig({ format: "range" }) : normalizeDateConfig({ ...dcfgOrFormat, format: "range" });
  const usePattern = dateInputFollowsPattern(dcfg);
  const dcfgDate = { ...dcfg, format: "date" };
  const sPat = usePattern ? patternDateInput(start || "", dcfgDate) : null;
  const ePat = usePattern ? patternDateInput(end || "", dcfgDate) : null;
  const sIn = sPat ? sPat.inp : el("input", { class: "form-input", type: "date", value: dateValueForInput(start || "", "date") });
  const eIn = ePat ? ePat.inp : el("input", { class: "form-input", type: "date", value: dateValueForInput(end || "", "date") });
  const readOne = (pat, inp) => {
    if (pat) return pat.read();
    return inp.value || "";
  };
  const apply = () => {
    const a = readOne(sPat, sIn), b = readOne(ePat, eIn);
    const errEl = sPat?.msg || ePat?.msg;
    const rawA = sIn.value.trim(), rawB = eIn.value.trim();
    if ((rawA && !a) || (rawB && !b)) {
      if (sPat) sPat.msg.textContent = rawA && !a ? `Enter a date as ${sPat.pat}` : "";
      if (ePat) ePat.msg.textContent = rawB && !b ? `Enter a date as ${ePat.pat}` : "";
      return;
    }
    if (errEl) errEl.textContent = "";
    closePropPopover();
    onCommit(a || b ? `${a}/${b}` : "");
  };
  const hint = usePattern && sPat ? el("div", { class: "form-hint" }, "Type dates in this order: ", el("code", {}, sPat.pat)) : null;
  const pop = showPropPopover(anchor, [
    el("label", { class: "form-label" }, "Start", sIn),
    ...(sPat ? [sPat.msg] : []),
    el("label", { class: "form-label" }, "End", eIn),
    ...(ePat ? [ePat.msg] : []),
    ...(hint ? [hint] : []),
    el("div", { class: "form-actions" },
      el("button", { class: "small-btn", onmousedown: (e) => { e.preventDefault(); closePropPopover(); onCommit(""); } }, "Clear"),
      el("button", { class: "small-btn primary", onclick: apply }, "Done"),
    ),
  ], { cls: "date-range-pop" });
  pop?.addEventListener("mousedown", (e) => e.stopPropagation());
  for (const input of [sIn, eIn]) input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); apply(); } });
  sIn.focus();
  sIn.select?.();
}

/** "Date options…" — display format and default value (static or dynamic). */
/** "Number format…": decimals (auto / 0–6), thousands separator, percent
 *  style, custom prefix and suffix, with a live preview using the workspace
 *  regional settings. Saved on the column as `config.number`. */
function openNumberFormatDialog(def, tableId) {
  const overlay = el("div", { class: "confirm-overlay" });
  const close = () => overlay.remove();
  const cur = normalizeNumberFormat(def.config && def.config.number);
  const region = normalizeRegional(state.meta.regional);
  const preview = el("div", { class: "number-format-preview" });
  const decimalsSel = el("select", { class: "form-input" },
    el("option", { value: "" }, "Auto"),
    ...[0, 1, 2, 3, 4, 5, 6].map((n) => el("option", { value: String(n) }, String(n))),
  );
  decimalsSel.value = cur.decimals == null ? "" : String(cur.decimals);
  const styleSel = el("select", { class: "form-input" }, ...NUMBER_STYLES.map((s) => el("option", { value: s.id }, s.label)));
  styleSel.value = cur.style;
  const thousandsChk = el("input", { type: "checkbox", checked: cur.thousands });
  const prefixInput = el("input", { class: "form-input", type: "text", placeholder: "e.g. $", value: cur.prefix });
  const suffixInput = el("input", { class: "form-input", type: "text", placeholder: "e.g. DKK", value: cur.suffix });
  const maxInput = el("input", { class: "form-input", type: "number", min: "0", step: "any", placeholder: "e.g. 10", value: cur.max != null ? String(cur.max) : "" });
  const maxRow = el("label", { class: "form-label number-max-row" }, el("span", {}, "Max (full bar / donut)"), maxInput,
    el("span", { class: "form-hint" }, "The value that fills the bar/donut (e.g. max 10 → 5 is half). Default 1."));
  // Conditional formatting rules.
  let rules = cur.rules.map((r) => ({ ...r }));
  const rulesHost = el("div", { class: "number-rules" });
  const drawRules = () => {
    rulesHost.replaceChildren(
      ...rules.map((r, i) => {
        const opSel = el("select", { class: "form-input rule-op" }, ...NUMBER_RULE_OPS.map((o) => el("option", { value: o.id }, o.label)));
        opSel.value = r.op;
        opSel.addEventListener("change", () => { r.op = opSel.value; updatePreview(); });
        const valInp = el("input", { class: "form-input rule-value", type: "number", step: "any", value: String(r.value) });
        valInp.addEventListener("input", () => { const n = Number(valInp.value); if (Number.isFinite(n) && valInp.value.trim() !== "") r.value = n; updatePreview(); });
        const colSel = el("select", { class: "form-input rule-color" },
          ...NUMBER_RULE_COLORS.map((c) => el("option", { value: c }, c.charAt(0).toUpperCase() + c.slice(1))),
          ...(NUMBER_RULE_COLORS.includes(r.color) ? [] : [el("option", { value: r.color }, r.color)]),
        );
        colSel.value = r.color;
        colSel.addEventListener("change", () => { r.color = colSel.value; updatePreview(); });
        const swatch = el("span", { class: `rule-swatch rule-color-${r.color}`, title: "Color" });
        return el("div", { class: "number-rule-row" }, opSel, valInp, colSel, swatch,
          el("button", { class: "list-layout-remove mi", type: "button", title: "Remove rule", onclick: () => { rules.splice(i, 1); drawRules(); updatePreview(); } }, "close"));
      }),
      el("button", { class: "small-btn", type: "button", onclick: () => { rules.push({ op: ">=", value: 0, color: "red" }); drawRules(); updatePreview(); } }, "+ Add rule"),
    );
  };
  const rulesRow = el("div", { class: "form-label" }, el("span", {}, "Conditional formatting — color the number when…"), rulesHost);
  const readForm = () => {
    const maxText = maxInput.value.trim();
    const mx = maxText === "" ? null : Number(maxText);
    return {
      decimals: decimalsSel.value === "" ? null : Number(decimalsSel.value),
      thousands: thousandsChk.checked,
      style: ["plain", "percent", "bar", "donut"].includes(styleSel.value) ? styleSel.value : "plain",
      prefix: prefixInput.value,
      suffix: suffixInput.value,
      max: Number.isFinite(mx) && mx > 0 ? mx : null,
      rules: rules.map((r) => ({ op: r.op, value: r.value, color: r.color })),
    };
  };
  const previewHost = el("div", { class: "number-format-preview-live" });
  const updatePreview = () => {
    const f = readForm();
    const isVisual = f.style === "bar" || f.style === "donut";
    const sample = isVisual ? (f.max != null ? Math.min(f.max, f.max * 0.5) : 0.5) : (f.style === "percent" ? 0.4267 : 1234.567);
    previewHost.replaceChildren(
      el("span", { class: "number-format-preview-label" }, "Preview: "),
      numberDisplayNode(sample, f),
      el("span", { class: "number-format-preview-alt" }, "  ·  " + formatNumber(sample, f, { ...region, decimal: region.decimal === "." ? "," : ".", thousands: region.decimal === "." ? "." : "," })),
    );
    maxRow.style.display = isVisual ? "" : "none";
  };
  for (const inp of [decimalsSel, styleSel, thousandsChk, prefixInput, suffixInput, maxInput]) inp.addEventListener("input", updatePreview);
  const save = async (reset = false) => {
    const cfg = { ...(def.config || {}) };
    if (reset) delete cfg.number;
    else cfg.number = readForm();
    close();
    const res = await dbRequest("update_column", { columnId: def.id, config: cfg });
    if (res) await reloadTable(tableId);
  };
  drawRules();
  overlay.append(el("div", { class: "confirm-dialog number-format-dialog" },
    el("h3", {}, `Number format — ${def.label || def.key}`),
    el("label", { class: "form-label" }, el("span", {}, "Decimals"), decimalsSel),
    el("label", { class: "form-label" }, el("span", {}, "Display style"), styleSel),
    maxRow,
    el("label", { class: "settings-check" }, thousandsChk, el("span", {}, "Thousands separator")),
    el("label", { class: "form-label" }, el("span", {}, "Prefix"), prefixInput),
    el("label", { class: "form-label" }, el("span", {}, "Suffix"), suffixInput),
    rulesRow,
    previewHost,
    el("div", { class: "form-hint" }, "Formatting only affects how numbers are displayed (table cells when not editing, list rows, row pages); the stored values are unchanged. Separators follow the regional settings in Settings."),
    el("div", { class: "form-actions" },
      el("button", { class: "small-btn", onclick: () => save(true) }, "Reset"),
      el("button", { class: "small-btn", onclick: close }, "Cancel"),
      el("button", { class: "small-btn primary-btn", onclick: () => save(false) }, "Save"),
    ),
  ));
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(); });
  overlay.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); close(); } });
  document.body.append(overlay);
  updatePreview();
  decimalsSel.focus();
}

function openDateOptionsDialog(def, tableId) {
  const cur = dateConfigForColumn(def);
  const overlay = el("div", { class: "confirm-overlay" });
  const close = () => overlay.remove();
  const formatSel = el("select", { class: "form-input" }, ...DATE_FORMATS.map((f) => el("option", { value: f.id, selected: cur.format === f.id }, f.label)));
  const defaultSel = el("select", { class: "form-input" }, ...[["none", "None"], ["static", "Static date"], ["dynamic", "Dynamic (relative to today)"]].map(([v, l]) => el("option", { value: v, selected: cur.default === v }, l)));
  // parse the stored static value for the format's inputs
  const st = (() => {
    const v = cur.value || "";
    if (cur.format === "range") { const [a, b] = v.split("/"); return { a: a || "", b: b || "" }; }
    if (cur.format === "datetime") return { a: dateValueForInput(v, "datetime") };
    return { a: dateValueForInput(v, "date") };
  })();
  const staticHost = el("div", { class: "date-static-host" });
  const dynSel = el("select", { class: "form-input" }, ...DATE_DYNAMICS.map((d) => el("option", { value: d.id, selected: cur.dynamic === d.id }, d.label)));
  // Display style: human readable / ISO / custom pattern (+ live preview).
  const displaySel = el("select", { class: "form-input" }, ...DATE_DISPLAYS.map((d) => el("option", { value: d.id, selected: cur.display === d.id }, d.label)));
  const patternInput = el("input", { class: "form-input", type: "text", spellcheck: "false", placeholder: DEFAULT_DATE_PATTERN, value: cur.pattern || DEFAULT_DATE_PATTERN });
  // Static default inputs follow the custom pattern too, so the default is
  // typed in the same order as the values are displayed.
  const staticInputs = [];
  let staticPat = "";
  const drawStatic = () => {
    staticHost.replaceChildren();
    staticInputs.length = 0;
    const fmt = formatSel.value;
    const patCfg = { format: fmt === "range" ? "date" : fmt, display: displaySel.value, pattern: patternInput.value.trim() };
    const usePattern = dateInputFollowsPattern(patCfg);
    staticPat = usePattern ? dateInputPattern(patCfg) : "";
    const makeInput = (key) => {
      if (usePattern) {
        const p = patternDateInput(st[key] || "", patCfg);
        // Keep the raw (possibly partial) text when the pattern changes, so
        // re-rendering the inputs does not wipe what the user is typing;
        // it is only parsed when saving.
        p.inp.value = st[key] || "";
        p.inp.addEventListener("input", () => { st[key] = p.inp.value; });
        staticInputs.push({ key, pat: p });
        return p.inp;
      }
      const inp = el("input", { class: "form-input", type: fmt === "datetime" ? "datetime-local" : "date", value: st[key] || "" });
      staticInputs.push({ key, inp });
      return inp;
    };
    const label = (key, text) => el("label", { class: "form-label" }, text, makeInput(key));
    if (fmt === "range") {
      staticHost.append(label("a", "Start"), label("b", "End"));
    } else {
      staticHost.append(label("a", fmt === "datetime" ? "Date & time" : "Date"));
    }
    if (usePattern) {
      const hint = el("div", { class: "form-hint" }, "Type the default in this order: ", el("code", {}, staticPat));
      staticHost.append(hint);
    }
    for (const item of staticInputs) if (item.pat) staticHost.append(item.pat.msg);
  };
  const dynHost = el("label", { class: "form-label" }, "Relative to today", dynSel);
  const displayHost = el("label", { class: "form-label" }, "Date display", displaySel);
  const patternHost = el("label", { class: "form-label date-pattern-host" }, "Pattern", patternInput,
    el("div", { class: "form-hint" }, "Tokens: YYYY YY MMMM MMM MM M DD D HH mm ss — e.g. YYYY-MM-DD HH:mm:ss or DD/MM/YYYY"));
  const previewEl = el("div", { class: "date-display-preview" });
  const sample = (fmt) => fmt === "range" ? "2026-12-19/2026-12-23" : fmt === "datetime" ? "2026-12-19T14:30" : "2026-12-19";
  const drawPreview = () => {
    const fmt = formatSel.value;
    previewEl.textContent = `Preview: ${formatValuePreview(sample(fmt), { format: fmt, display: displaySel.value, pattern: patternInput.value })}`;
  };
  const formatValuePreview = (v, c) => formatDateValue(v, c);
  const drawDisplay = () => {
    patternHost.style.display = displaySel.value === "pattern" ? "" : "none";
    drawPreview();
  };
  const drawDefault = () => {
    const d = defaultSel.value;
    drawStatic();
    staticHost.style.display = d === "static" ? "" : "none";
    dynHost.style.display = d === "dynamic" ? "" : "none";
    drawDisplay();
  };
  formatSel.addEventListener("change", () => { st.a = ""; st.b = ""; drawDefault(); });
  defaultSel.addEventListener("change", drawDefault);
  displaySel.addEventListener("change", () => { drawDisplay(); drawStatic(); });
  patternInput.addEventListener("input", () => { drawPreview(); drawStatic(); });
  // Re-read the static inputs into st before saving (parsing pattern text).
  // Returns false when typed pattern text is not a valid date.
  const readStatic = () => {
    const fmt = formatSel.value;
    const out = {};
    let ok = true;
    for (const item of staticInputs) {
      if (item.pat) {
        const raw = item.pat.inp.value.trim();
        const parsed = raw ? parseDateWithPattern(raw, { format: fmt === "range" ? "date" : fmt, display: "pattern", pattern: patternInput.value.trim() }) : "";
        if (raw && !parsed) { item.pat.msg.textContent = `Enter a date as ${item.pat.pat}`; ok = false; }
        out[item.key] = parsed;
      } else out[item.key] = item.inp.value || "";
    }
    if (fmt === "range") { st.a = out.a || ""; st.b = out.b || ""; } else { st.a = out.a || ""; st.b = ""; }
    return ok;
  };
  drawDefault();
  const submit = async () => {
    for (const item of staticInputs) if (item.pat) item.pat.msg.textContent = "";
    if (defaultSel.value === "static" && !readStatic()) return;
    readStatic();
    const fmt = formatSel.value, d = defaultSel.value;
    const dateCfg = { format: fmt, default: d, display: displaySel.value };
    if (displaySel.value === "pattern") {
      const pat = patternInput.value.trim();
      if (!pat) { showToast("Enter a date pattern"); return; }
      dateCfg.pattern = pat;
    }
    if (d === "static") {
      dateCfg.value = fmt === "range" ? `${st.a}/${st.b}` : st.a;
      if (!(fmt === "range" ? (st.a && st.b) : st.a)) {
        showToast(displaySel.value === "pattern" ? "Enter a valid static date in the pattern order" : "Pick a static date first");
        return;
      }
    } else if (d === "dynamic") dateCfg.dynamic = dynSel.value;
    const cfg = { ...(def.config || {}), date: dateCfg };
    const res = await dbRequest("update_column", { columnId: def.id, config: cfg });
    if (!res) return;
    close();
    await reloadTable(tableId);
  };
  overlay.append(el("div", { class: "confirm-dialog date-options-dialog" },
    el("h3", {}, `Date options — ${def.label || def.key}`),
    el("label", { class: "form-label" }, "Format", formatSel),
    displayHost, patternHost, previewEl,
    el("label", { class: "form-label" }, "Default value", defaultSel),
    staticHost, dynHost,
    el("div", { class: "form-actions" },
      el("button", { class: "small-btn", onclick: close }, "Cancel"),
      el("button", { class: "small-btn primary", onclick: submit }, "Save"),
    ),
  ));
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(); });
  document.body.append(overlay);
}

/** Compact display of a stored place value: pin + label (or coordinates). */
function placeChip(value) {
  const p = parsePlace(value);
  const text = p ? (p.label || formatCoords(p)) : "";
  return el("span", { class: "place-chip" },
    el("span", { class: "mi place-pin", "aria-hidden": "true" }, "location_on"),
    el("span", { class: "place-text" }, text),
  );
}

/**
 * Keyless map picker overlay (OpenStreetMap raster tiles + Nominatim search,
 * no API key): pan/zoom a slippy map, click to drop a pin, search an address
 * or POI, or type coordinates (decimal / directional / DMS). Calls
 * `onPick(storedString | null)`.
 */
function openPlacePicker(initialValue, onPick) {
  document.querySelector(".place-overlay")?.remove();
  const start = parsePlace(initialValue);
  const overlay = el("div", { class: "confirm-overlay place-overlay" });
  const close = () => { window.removeEventListener("resize", onResize); overlay.remove(); };
  let center = start ? { lat: start.lat, lng: start.lng } : { lat: 55.6761, lng: 12.5683 };
  let zoom = start ? 15 : 12;
  let marker = start ? { ...start } : null;
  let searchSeq = 0;

  const map = el("div", { class: "place-map" });
  const tilesEl = el("div", { class: "place-tiles" });
  const markerEl = el("div", { class: "place-marker mi", title: "Selected place" }, "location_on");
  map.append(tilesEl, markerEl);

  const searchInput = el("input", { class: "form-input place-search-input", type: "text", placeholder: "Search an address or place…", spellcheck: "false" });
  const resultsEl = el("div", { class: "place-results" });
  const coordsInput = el("input", { class: "form-input place-coords-input", type: "text", placeholder: "Coordinates, e.g. 55.6761, 12.5683", spellcheck: "false" });
  const labelInput = el("input", { class: "form-input place-label-input", type: "text", placeholder: "Label (optional)", value: start?.label || "" });
  const warn = el("div", { class: "form-warning", role: "alert" });

  const mapSize = () => ({ w: map.clientWidth || 720, h: map.clientHeight || 380 });

  const draw = () => {
    const { w, h } = mapSize();
    const view = tileView(center.lat, center.lng, zoom, w, h);
    tilesEl.replaceChildren(...view.tiles.map((t) => el("img", {
      class: "place-tile", src: tileUrl(t.x, t.y, t.z), alt: "", draggable: "false",
      style: `left:${Math.round(t.left)}px; top:${Math.round(t.top)}px`,
      onerror: () => { t.__el?.classList.add("broken"); },
    })));
    if (marker) {
      const mp = worldPixel(marker.lat, marker.lng, zoom);
      const cp = worldPixel(center.lat, center.lng, zoom);
      const x = w / 2 + (mp.x - cp.x), y = h / 2 + (mp.y - cp.y);
      markerEl.style.display = "";
      markerEl.style.left = `${Math.round(x)}px`;
      markerEl.style.top = `${Math.round(y)}px`;
    } else {
      markerEl.style.display = "none";
    }
    if (marker) coordsInput.value = formatCoords(marker);
    syncWarn();
  };
  const syncWarn = () => {
    if (!marker) { warn.textContent = "Click the map, search, or enter coordinates to pick a place."; return; }
    warn.textContent = "";
  };

  // --- Pan / zoom / click-to-pick on the map ---
  let drag = null;
  map.addEventListener("mousedown", (e) => {
    if (e.button !== 0) return;
    drag = { x: e.clientX, y: e.clientY, cx: worldPixel(center.lat, center.lng, zoom).x, cy: worldPixel(center.lat, center.lng, zoom).y, moved: false };
    e.preventDefault();
  });
  const onMove = (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag.moved = true;
    map.classList.add("dragging");
    const p = latLngFromWorldPixel(drag.cx - dx, drag.cy - dy, zoom);
    center = { lat: clampLat(p.lat), lng: clampLng(p.lng) };
    draw();
  };
  const onUp = (e) => {
    window.removeEventListener("mousemove", onMove);
    window.removeEventListener("mouseup", onUp);
    if (!drag) return;
    const wasDrag = drag.moved;
    drag = null;
    map.classList.remove("dragging");
    if (wasDrag) return;
    // Click: drop the pin at the clicked point.
    const r = map.getBoundingClientRect();
    const { w, h } = mapSize();
    const cp = worldPixel(center.lat, center.lng, zoom);
    const p = latLngFromWorldPixel(cp.x + (e.clientX - r.left - w / 2), cp.y + (e.clientY - r.top - h / 2), zoom);
    setMarker({ lat: clampLat(p.lat), lng: clampLng(p.lng), label: "" }, true);
  };
  map.addEventListener("mousedown", () => {
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  });
  map.addEventListener("wheel", (e) => {
    e.preventDefault();
    const nz = Math.max(2, Math.min(19, zoom + (e.deltaY < 0 ? 1 : -1)));
    if (nz === zoom) return;
    zoom = nz;
    draw();
  }, { passive: false });

  const setMarker = (p, reverse = false) => {
    marker = p;
    if (p) { center = { lat: p.lat, lng: p.lng }; labelInput.value = p.label || ""; }
    draw();
    if (reverse && p && !p.label && typeof api.placeReverse === "function") {
      const seq = ++searchSeq;
      api.placeReverse(p.lat, p.lng).then((r) => {
        if (seq !== searchSeq || !marker) return;
        if (r && r.ok && r.name) { marker = { ...marker, label: r.name }; labelInput.value = r.name; draw(); }
        else if (r && r.ok && r.display) { marker = { ...marker, label: String(r.display).split(",")[0].trim() }; labelInput.value = marker.label; draw(); }
      }).catch(() => {});
    }
  };

  // Zoom buttons
  const zoomBtn = (glyph, delta, title) => el("button", { class: "place-zoom-btn mi", title, onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); zoom = Math.max(2, Math.min(19, zoom + delta)); draw(); } }, glyph);
  map.append(el("div", { class: "place-zoom" }, zoomBtn("add", 1, "Zoom in"), zoomBtn("remove", -1, "Zoom out")));
  map.append(el("div", { class: "place-attrib" }, "© OpenStreetMap contributors"));

  // --- Search (Nominatim via main process) ---
  const doSearch = async () => {
    const q = searchInput.value.trim();
    if (!q) { resultsEl.replaceChildren(); return; }
    if (typeof api.placeSearch !== "function") { showToast("Place search unavailable"); return; }
    resultsEl.replaceChildren(el("div", { class: "place-result muted" }, "Searching…"));
    const r = await api.placeSearch(q);
    resultsEl.replaceChildren();
    if (!r || !r.ok) { resultsEl.append(el("div", { class: "place-result muted" }, `Search failed: ${r?.error || "network error"}`)); return; }
    if (!r.results.length) { resultsEl.append(el("div", { class: "place-result muted" }, "No results")); return; }
    for (const it of r.results) {
      resultsEl.append(el("button", {
        class: "place-result",
        onmousedown: (e) => {
          e.preventDefault(); e.stopPropagation();
          resultsEl.replaceChildren();
          zoom = Math.max(zoom, 15);
          setMarker({ lat: it.lat, lng: it.lng, label: it.short || it.name });
        },
      }, el("span", { class: "mi" }, "location_on"), el("span", {}, it.name)));
    }
  };
  searchInput.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); doSearch(); } if (e.key === "Escape") { e.preventDefault(); close(); } });
  searchInput.addEventListener("input", () => {
    clearTimeout(searchInput.__t);
    searchInput.__t = setTimeout(doSearch, 450);
  });

  // --- Coordinates input ---
  coordsInput.addEventListener("change", () => {
    const p = parseCoords(coordsInput.value);
    if (!p) { coordsInput.classList.add("invalid"); warn.textContent = "Enter coordinates as lat, lng (e.g. 55.6761, 12.5683)."; return; }
    coordsInput.classList.remove("invalid");
    setMarker({ lat: p.lat, lng: p.lng, label: labelInput.value.trim() });
  });
  coordsInput.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); coordsInput.dispatchEvent(new Event("change")); } });

  const apply = () => {
    if (!marker) { warn.textContent = "Click the map, search, or enter coordinates first."; return; }
    const p = parsePlace(coordsInput.value) || marker;
    const val = formatPlace({ lat: marker.lat, lng: marker.lng, label: labelInput.value.trim() || marker.label || "" });
    close();
    onPick(val || "");
  };
  const dialog = el("div", { class: "confirm-dialog place-dialog" },
    el("h3", {}, "Place"),
    el("div", { class: "place-search-row" }, searchInput, el("button", { class: "small-btn", onmousedown: (e) => { e.preventDefault(); doSearch(); } }, "Search")),
    resultsEl,
    map,
    el("div", { class: "place-fields" },
      el("label", { class: "place-field" }, el("span", { class: "form-label" }, "Coordinates"), coordsInput),
      el("label", { class: "place-field" }, el("span", { class: "form-label" }, "Label"), labelInput),
    ),
    warn,
    el("div", { class: "form-actions" },
      el("button", { class: "small-btn", onmousedown: (e) => { e.preventDefault(); close(); onPick(""); } }, "Clear"),
      el("button", { class: "small-btn", onmousedown: (e) => { e.preventDefault(); close(); } }, "Cancel"),
      el("button", { class: "small-btn primary", onmousedown: (e) => { e.preventDefault(); apply(); } }, "Use this place"),
    ),
  );
  const onResize = () => draw();
  window.addEventListener("resize", onResize);
  overlay.append(dialog);
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(); });
  document.body.append(overlay);
  requestAnimationFrame(() => { draw(); searchInput.focus(); });
}

function propertyValueElement(entry, pageId, props, ro, ctx = {}) {
  const { name, type, value } = entry;
  const commit = async (next) => {
    if (ro) return;
    await savePageProperties(pageId, { [name]: next });
  };
  const openSelect = (anchor, isStatus, multi) => openSelectPopover(anchor, pageId, entry, props, isStatus, multi, ctx);
  const commitName = name;
  if (type === "checkbox") {
    const box = el("button", {
      class: `prop-check${value === true ? " checked" : ""}`, title: value ? "Checked" : "Unchecked",
      disabled: ro ? "" : null,
      onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); if (!ro) commit(value !== true); },
    }, value === true ? "✓" : "");
    return box;
  }
  if (type === "select") {
    const shown = value == null || value === "" ? null : String(value);
    return el("button", {
      class: "prop-select", disabled: ro ? "" : null,
      onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); if (ro) return; openSelect(e.currentTarget, false, false); },
    }, shown ? propertyPill(shown) : el("span", { class: "prop-placeholder" }, "Empty"));
  }
  if (type === "multi_select") {
    const vals = Array.isArray(value) ? value : (value ? [String(value)] : []);
    return el("div", { class: "prop-multi", onmousedown: (e) => { if (ro) return; if (e.target.closest?.(".prop-pill-x")) return; e.preventDefault(); e.stopPropagation(); openSelect(e.currentTarget, false, true); } },
      ...vals.map((v) => propertyPill(v)),
      vals.length ? null : el("span", { class: "prop-placeholder" }, "Empty"),
    );
  }
  if (type === "formula") {
    return el("span", { class: "formula-text", title: (entry.config && entry.config.formula && entry.config.formula.expr) || "" }, formulaValueNode(value, { config: entry.config || {} }));
  }
  if (type === "rollup") {
    // Computed read-only value (list inline or one line per value).
    const rcfg = rollupConfig({ field_type: "rollup", config: entry.config || {} }) || { display: "inline", aggregate: "list" };
    const f = formatRollupValue(value, rcfg);
    if (f.lines.length === 0) return el("span", { class: "prop-placeholder prop-rollup" }, "Empty");
    if (rcfg.display === "lines" && rcfg.aggregate === "list") {
      return el("div", { class: "rollup-lines prop-rollup" }, ...f.lines.map((line) => el("div", { class: "rollup-line" }, line)));
    }
    return el("span", { class: "rollup-text prop-rollup" }, f.text);
  }
  if (type === "relation") {
    // Relation property on a row page: chips show resolved titles (titles
    // from the core, raw id fallback); the picker is limited to the relation's
    // target database; edits write the id array through set_row_property.
    const ids = Array.isArray(value) ? value.map(String) : (value == null || value === "" ? [] : [String(value)]);
    const titles = Array.isArray(entry.titles) ? entry.titles.map(String) : ids.slice();
    const rel = relationConfig({ field_type: "edge_ref", config: entry.config || {} }) || { target_table: null, cardinality: "many", paired_column: null };
    const knownTables = state.elements.filter((e) => e.kind === "database").map((e) => e.id);
    const targetTable = rel.target_table && knownTables.includes(rel.target_table) ? rel.target_table : null;
    const cardinality = targetTable ? rel.cardinality : "many";
    const shownCount = cardinality === "one" ? 1 : ids.length;
    const setIds = async (next) => {
      const v = relationSetValue(ids, next, cardinality);
      await savePageProperties(pageId, { [name]: v.length ? v : null });
    };
    const openPicker = () => {
      // Row-mode values come from the row's cell (entry.value / entry.titles),
      // not the page frontmatter; re-read the live ids after each add/remove.
      const rowIdOf = () => (state.selection.data && state.selection.data.row ? state.selection.data.row.row_id : null);
      const liveIds = async () => {
        const rid = rowIdOf();
        if (!rid) return ids.slice();
        return (await liveSetMembers(rid, name)).map(String);
      };
      openRefPicker(chipsHost, {
        tableId: targetTable,
        cardinality,
        displayProperties: rel.display_properties || [],
        filter: rel.filter || null,
        selected: ids.map((id, i) => ({ id, title: titles[i] ?? id })),
        onAdd: async (targetId) => {
          const now = await liveIds();
          const next = cardinality === "one" ? [targetId] : [...new Set([...now, targetId])];
          await setIds(next);
        },
        onRemove: async (targetId) => {
          const now = await liveIds();
          await setIds(now.filter((id) => id !== targetId));
        },
      });
    };
    const chipsHost = el("div", { class: "prop-multi prop-relation" });
    const extrasHost = el("div", { class: "prop-relation-extras" });
    const drawChips = () => {
      const nodes = ids.slice(0, shownCount).map((id, i) => el("span", {
        class: `chip chip-link${/^ROW-|^DOC-/.test(id) && titles[i] === id ? " missing" : ""}`,
        title: "Open reference",
        onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); openRefTarget(id); },
      }, titles[i] ?? id));
      nodes.push(...(ids.length ? [] : [el("span", { class: "prop-placeholder prop-relation-empty", title: "Edit references", onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); if (!ro) openPicker(); } }, "Empty")]));
      chipsHost.replaceChildren(...nodes);
    };
    drawChips();
    // The relation's "Show in picker" properties also show here, under the
    // chips: one muted line per linked row with its extra values.
    const displayProps = rel.display_properties || [];
    if (displayProps.length && targetTable && ids.length) {
      const shownIds = ids.slice(0, shownCount);
      loadRelationTarget(targetTable).then((target) => {
        if (!target || !extrasHost.isConnected) return;
        const map = relationExtras(target.defs, target.rows, displayProps, shownIds);
        extrasHost.replaceChildren(...shownIds.flatMap((id, i) => {
          const ex = map[id] || [];
          if (!ex.length) return [];
          return [el("div", { class: "prop-relation-extra" },
            shownCount > 1 ? el("span", { class: "prop-relation-extra-title" }, titles[i] ?? id) : null,
            ...ex.flatMap((x, j) => [shownCount > 1 ? " · " : (j ? " · " : ""), el("b", {}, x.label), ": ", x.text]),
          )];
        }));
      }).catch(() => {});
    }
    // Chips are links to the referenced page/row page; the pencil button edits
    // the relation (picker with the current selection on top + remove).
    const head = el("div", { class: "prop-relation-head" }, chipsHost,
      ro ? null : el("button", { class: "prop-relation-edit mi", type: "button", title: "Edit references", "aria-label": "Edit references", onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); openPicker(); } }, "edit"));
    return el("div", { class: "prop-relation-wrap" }, head, extrasHost);
  }
  if (type === "date") {
    const dcfg = normalizeDateConfig(entry.config && entry.config.date);
    return dateEditorControl(value, dcfg, ro, (v) => { if (!ro) commit(v); });
  }
  if (type === "number") {
    // Display formatted value (prefix/suffix, %, bar, donut, conditional color);
    // click to edit the raw number.
    const host = el("span", { class: "prop-number-host" });
    const fmt = entry.config && entry.config.number;
    const showView = () => {
      host.replaceChildren(el("button", {
        class: "prop-number-view", type: "button", disabled: ro ? "" : null, title: ro ? "" : "Edit number",
        onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); if (!ro) showEditor(); },
      }, value == null ? el("span", { class: "prop-placeholder" }, "Empty") : numberDisplayNode(value, fmt)));
    };
    const showEditor = () => {
      const inp = el("input", { class: "prop-input prop-number", type: "text", inputmode: "decimal", placeholder: "Empty", value: value == null ? "" : String(value) });
      const submit = async () => {
        const res = parsePropertyValue("number", inp.value);
        if (!res.ok) { inp.classList.add("invalid"); inp.title = res.error || ""; return; }
        inp.classList.remove("invalid");
        const cur = props[name];
        if ((cur ?? null) === res.value) { showView(); return; }
        await commit(res.value);
      };
      inp.addEventListener("blur", submit);
      inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); inp.blur(); } if (e.key === "Escape") { e.preventDefault(); inp.value = value == null ? "" : String(value); showView(); } });
      host.replaceChildren(inp);
      inp.focus(); inp.select?.();
    };
    showView();
    return host;
  }
  if (type === "long_text") {
    const shape = ctx.rowMode && entry.longShape ? entry.longShape : longShapeOf(props.prop_meta, name);
    const text = value == null ? "" : String(value);
    const preview = shape === "oneline" ? text.split("\n")[0] : text;
    return el("button", {
      class: `prop-long prop-long-${shape}`, disabled: ro ? "" : null,
      title: `Long text — displayed as ${shape === "oneline" ? "one-liner" : shape}. Click to edit.`,
      onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); if (ro) return; openLongTextPopover(e.currentTarget, pageId, entry, props, ctx); },
    }, shape === "bullets" ? (text.split(/\r?\n/).filter(Boolean).map((l) => el("div", { class: "prop-long-bullet" }, "• ", l))) : (preview || el("span", { class: "prop-placeholder" }, "Empty")));
  }
  if (type === "place") {
    const shown = value == null ? "" : String(value);
    if (ro) return shown ? placeChip(shown) : el("span", { class: "prop-placeholder" }, "Empty");
    return el("button", { class: "place-btn", title: "Pick a place on the map", onmousedown: (e) => {
      e.preventDefault(); e.stopPropagation();
      openPlacePicker(shown, (v) => { if (v !== shown) commit(v === "" ? null : v); });
    } }, shown ? placeChip(shown) : el("span", { class: "prop-placeholder" }, "Empty"));
  }
  if (type === "url" || type === "email" || type === "phone") {
    const shown = value == null ? "" : String(value);
    const label = type === "url" ? el("a", { class: "prop-link", href: shown, onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); if (type === "url" && shown && typeof api.openExternal === "function") api.openExternal(shown); }, oncontextmenu: (e) => { e.preventDefault(); e.stopPropagation(); openPropertyMenu(e.clientX, e.clientY, pageId, entry, props); } }, shown.replace(/^https?:\/\//i, "")) : el("span", { class: "prop-link" }, shown);
    // Editable via a small popover (keeps the link clickable in the row).
    return el("div", { class: "prop-link-wrap" },
      shown ? label : el("span", { class: "prop-placeholder" }, "Empty"),
      ro ? null : el("button", { class: "prop-edit-btn", title: "Edit", onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); openTextPopover(e.currentTarget, pageId, entry, props); } }, "✎"),
    );
  }
  // files/person/created_*/last_edited_*/button/place/id/text/anything else: inline text
  if (type === "created_time" || type === "created_by" || type === "last_edited_time" || type === "last_edited_by") {
    return el("span", { class: "prop-readonly" }, value ? String(value) : "—");
  }
  const shown = value == null ? "" : Array.isArray(value) ? value.join(", ") : String(value);
  const inp = el("input", { class: "prop-input", type: "text", placeholder: "Empty", value: shown, disabled: ro ? "" : null });
  const submit = async () => {
    const res = parsePropertyValue(type, inp.value);
    if (!res.ok) { inp.classList.add("invalid"); inp.title = res.error || ""; return; }
    inp.classList.remove("invalid");
    if (JSON.stringify(res.value) === JSON.stringify(props[name] ?? "")) return;
    await commit(res.value);
  };
  inp.addEventListener("blur", submit);
  inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); inp.blur(); } if (e.key === "Escape") { inp.value = shown; inp.blur(); } });
  return inp;
}

// ---- Property popovers -----------------------------------------------------
let propPopoverEl = null;
function closePropPopover() { propPopoverEl?.remove(); propPopoverEl = null; document.removeEventListener("mousedown", onPropPopoverDown, true); }
function onPropPopoverDown(e) {
  if (!propPopoverEl || !propPopoverEl.isConnected) { closePropPopover(); return; }
  if (e.target.closest?.(".prop-popover")) return;
  closePropPopover();
}
function showPropPopover(anchor, content, opts = {}) {
  closePropPopover();
  const r = anchor.getBoundingClientRect();
  const pop = el("div", { class: `prop-popover${opts.cls ? " " + opts.cls : ""}`, style: `left:${Math.round(r.left)}px; top:${Math.round(r.bottom + 4)}px` }, content);
  document.body.append(pop);
  propPopoverEl = pop;
  requestAnimationFrame(() => {
    const pr = pop.getBoundingClientRect();
    if (pr.right > window.innerWidth - 8) pop.style.left = `${Math.max(8, window.innerWidth - pr.width - 8)}px`;
    if (pr.bottom > window.innerHeight - 8) pop.style.top = `${Math.max(8, r.top - pr.height - 4)}px`;
  });
  setTimeout(() => document.addEventListener("mousedown", onPropPopoverDown, true), 0);
  pop.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); closePropPopover(); } });
  return pop;
}

function openSelectPopover(anchor, pageId, entry, props, isStatus, multi = false, ctx = null) {
  const sel = state.selection;
  if (sel.kind !== "page" || !sel.data) return;
  const current = multi ? (Array.isArray(entry.value) ? entry.value : []) : (entry.value == null ? "" : String(entry.value));
  const cfgOptions = entry.config && Array.isArray(entry.config.options) ? entry.config.options : null;
  const colorMap = optionColorMap(cfgOptions || []);
  let options;
  if (ctx && ctx.rowMode) {
    const set = new Set(cfgOptions ? optionNames(cfgOptions) : []);
    // Values present in the row (not yet in the column's option list) stay selectable.
    for (const v of (multi ? current : (current ? [current] : []))) set.add(String(v));
    options = [...set];
  } else {
    options = cfgOptions ? [...new Set([...optionNames(cfgOptions), ...optionsFor(props, props.types, entry.name, entry.type, multi)])] : optionsFor(props, props.types, entry.name, entry.type, multi);
  }
  const list = el("div", { class: "prop-pop-list" });
  const input = el("input", { class: "prop-pop-input", type: "text", placeholder: "Search or create an option…" });
  const close = () => closePropPopover();
  // Creating a new option on a row page also records it on the column's
  // persisted option list (fails silently when it is already there).
  const ensureOption = async (name) => {
    if (ctx && ctx.rowMode && entry.columnId && !(cfgOptions && optionNames(cfgOptions).includes(name))) {
      await api.request("add_column_option", { columnId: entry.columnId, name });
    }
  };
  const commitValue = async (value) => { close(); await savePageProperties(pageId, { [entry.name]: value }); };
  const draw = () => {
    const q = input.value.trim().toLowerCase();
    const opts = options.filter((o) => !q || o.toLowerCase().includes(q));
    const exact = options.some((o) => o.toLowerCase() === q);
    const kids = [
      ...opts.map((o) => {
        const on = multi ? current.includes(o) : current === o;
        return el("button", { class: `prop-pop-item${on ? " on" : ""}`, onmousedown: async (e) => {
          e.preventDefault(); e.stopPropagation();
          if (multi) await commitValue(on ? current.filter((x) => x !== o) : [...current, o]);
          else await commitValue(o);
        } }, multi ? el("span", { class: `prop-check${on ? " checked" : ""}` }, on ? "✓" : "") : propertyPill(o, colorMap[o]), el("span", { class: "prop-pop-label" }, o));
      }),
      q && !exact ? el("button", { class: "prop-pop-item prop-pop-create", onmousedown: async (e) => { e.preventDefault(); e.stopPropagation(); const v = input.value.trim(); await ensureOption(v); if (multi) await commitValue([...current, v]); else await commitValue(v); } }, `＋ Create “${input.value.trim()}”`) : null,
      !opts.length && !q ? el("div", { class: "prop-pop-empty" }, "No options yet — type to create one") : null,
      !multi && current ? el("button", { class: "prop-pop-item prop-pop-clear", onmousedown: async (e) => { e.preventDefault(); e.stopPropagation(); await commitValue(""); } }, "Clear") : null,
    ].filter((x) => x != null);
    list.replaceChildren(...kids);
  };
  input.addEventListener("input", draw);
  input.addEventListener("keydown", async (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const v = input.value.trim();
    if (!v) return;
    await ensureOption(v);
    if (multi) await commitValue([...current, v]); else await commitValue(v);
  });
  draw();
  const pop = showPropPopover(anchor, [input, list], { cls: "prop-pop-select" });
  pop?.addEventListener("mousedown", (e) => e.stopPropagation());
  input.focus();
  void isStatus;
}

function openLongTextPopover(anchor, pageId, entry, props, ctx = {}) {
  const rowMode = !!(ctx.rowMode && entry.columnId);
  const shape = rowMode ? (entry.longShape || longShapeFromConfig(entry.config)) : longShapeOf(props.prop_meta, entry.name);
  const text = entry.value == null ? "" : String(entry.value);
  const shapes = [
    ["paragraph", "Paragraph", "Show the full text with line breaks"],
    ["bullets", "Bullets", "Show each non-empty line as a bullet"],
    ["oneline", "One-liner", "Show only the first line, truncated when long"],
  ];
  const ta = el("textarea", { class: "prop-pop-ta", rows: "6", placeholder: "Empty" }, text);
  const applyShape = async (k) => {
    const nextText = ta.value;
    closePropPopover();
    if (rowMode) {
      const cfg = { ...(entry.config || {}) };
      if (k === "paragraph") delete cfg.long_shape; else cfg.long_shape = k;
      const r = await api.request("update_column", { columnId: entry.columnId, config: cfg });
      if (!r.ok) { showToast(`Could not update display shape: ${r.error}`); return; }
      if (nextText !== text) await savePageProperties(pageId, { [entry.name]: nextText });
      else await reloadRowPage(pageId);
      return;
    }
    const overrides = { prop_meta: withPropMeta(props, entry.name, { long: k === "paragraph" ? null : k }) };
    if (nextText !== text) overrides[entry.name] = nextText;
    await savePageProperties(pageId, overrides);
  };
  const buttons = shapes.map(([k, label, title]) => el("button", { class: `prop-pop-shape${shape === k ? " on" : ""}`, title, onmousedown: async (e) => {
    e.preventDefault(); e.stopPropagation();
    await applyShape(k);
  } }, label));
  const apply = async () => { const v = ta.value; closePropPopover(); if (v !== text) await savePageProperties(pageId, { [entry.name]: v }); };
  const applyBtn = el("button", { class: "small-btn primary", onclick: apply }, "Save");
  ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); apply(); } });
  const pop = showPropPopover(anchor, [
    el("div", { class: "prop-pop-shapes" },
      el("span", { class: "prop-pop-shapes-label" }, "Display as"),
      ...buttons,
    ),
    ta,
    el("div", { class: "form-actions" }, applyBtn),
  ], { cls: "prop-pop-long" });
  pop?.addEventListener("mousedown", (e) => e.stopPropagation());
  ta.focus();
}

function openTextPopover(anchor, pageId, entry, props) {
  const shown = entry.value == null ? "" : String(entry.value);
  const inp = el("input", { class: "form-input prop-pop-text", type: entry.type === "url" ? "url" : entry.type === "email" ? "email" : "text", placeholder: entry.type === "url" ? "https://…" : "Empty", value: shown });
  const warning = el("div", { class: "form-warning", role: "alert" });
  const apply = async () => {
    const res = parsePropertyValue(entry.type, inp.value);
    if (!res.ok) { warning.textContent = res.error || ""; inp.classList.add("invalid"); return; }
    closePropPopover();
    await savePageProperties(pageId, { [entry.name]: res.value });
  };
  inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); apply(); } });
  const pop = showPropPopover(anchor, [inp, warning, el("div", { class: "form-actions" }, el("button", { class: "small-btn primary", onclick: apply }, "Save"))], { cls: "prop-pop-textwrap" });
  pop?.addEventListener("mousedown", (e) => e.stopPropagation());
  inp.focus(); inp.select();
  void props;
}

/** Notion-style type list (used by Add property and Edit property). */
function propertyTypeList(onPick, currentType) {
  const search = el("input", { class: "prop-type-search", type: "text", placeholder: "Search types…" });
  const list = el("div", { class: "prop-type-list" });
  let selected = 0;
  const available = PROPERTY_TYPES;
  const draw = () => {
    const q = search.value.trim().toLowerCase();
    const items = available.filter((t) => !q || t.label.toLowerCase().includes(q) || t.id.includes(q));
    if (selected >= items.length) selected = Math.max(0, items.length - 1);
    list.replaceChildren(...items.map((t, i) => el("button", {
      class: `prop-type-item${i === selected ? " sel" : ""}${t.disabled ? " disabled" : ""}${currentType === t.id ? " cur" : ""}`,
      disabled: t.disabled ? "" : null,
      onmousedown: (e) => { e.preventDefault(); if (!t.disabled) onPick(t.id); },
    }, el("span", { class: "prop-type-icon mi" }, t.icon), el("span", { class: "prop-type-label" }, t.label), t.disabled ? el("span", { class: "prop-type-soon" }, "soon") : null)));
    void items;
  };
  search.addEventListener("input", draw);
  search.addEventListener("keydown", (e) => {
    const items = available.filter((t) => !t.disabled && (!search.value.trim() || t.label.toLowerCase().includes(search.value.trim().toLowerCase()) || t.id.includes(search.value.trim().toLowerCase())));
    if (e.key === "ArrowDown") { e.preventDefault(); selected = Math.min(items.length - 1, selected + 1); draw(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); selected = Math.max(0, selected - 1); draw(); }
    else if (e.key === "Enter") { e.preventDefault(); const t = items[selected]; if (t) onPick(t.id); }
  });
  draw();
  return { search, list };
}

/** "+ Add property": property name + type picker (Notion-style). */
function openAddPropertyDialog(pageId, anchorEl) {
  const sel = state.selection;
  if (sel.kind !== "page" || sel.id !== pageId || !sel.data) return;
  const close = () => closePropPopover();
  const props = sel.data.properties || {};
  const nameInput = el("input", { class: "prop-add-name", type: "text", placeholder: "Property name" });
  const warning = el("div", { class: "form-warning", role: "alert" });
  const validate = () => {
    const key = nameInput.value.trim();
    let err = "";
    if (!key) err = "Enter a property name.";
    else if (!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(key)) err = "Use letters, digits, _ or - (no spaces).";
    else if (LOCKED_PROPERTIES.includes(key)) err = `“${key}” is a reserved property.`;
    warning.textContent = err;
    nameInput.classList.toggle("invalid", !!err);
    return !err;
  };
  const pick = async (type) => {
    if (!validate()) return;
    const key = nameInput.value.trim();
    const cur = props[key];
    let value;
    if (cur === undefined) value = TYPE_DEFAULTS[type];
    else value = coerceValue(inferType(cur), type, cur);
    close();
    const ok = await savePageProperties(pageId, {
      [key]: value,
      types: withTypes(props, key, type === "text" ? null : type),
    });
    if (ok) {
      // Open the value editor for the new property if it needs one.
      requestAnimationFrame(() => {
        const row = document.querySelector(`.prop-row[data-prop="${CSS.escape(key)}"]`);
        const ed = row?.querySelector(".prop-input, .prop-select, .prop-multi, .prop-long");
        ed?.focus?.();
      });
    }
  };
  nameInput.addEventListener("input", validate);
  nameInput.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
  const { search, list } = propertyTypeList(pick, null);
  const body = el("div", { class: "prop-add-body" },
    el("div", { class: "prop-add-head" },
      el("span", { class: "prop-add-icon mi" }, "text_fields"),
      el("div", { class: "prop-add-namewrap" }, nameInput, warning),
    ),
    el("div", { class: "prop-add-typesearch" }, el("span", { class: "mi" }, "search"), search),
    list,
  );
  const pop = showPropPopover(anchorEl, body, { cls: "prop-pop-add" });
  pop?.addEventListener("mousedown", (e) => e.stopPropagation());
  nameInput.focus();
  void close;
}

/** Reload the open row page after a column-level change (rename/type/visibility/duplicate/delete). */
async function reloadRowPage(pageId) {
  if (state.selection.kind === "page" && state.selection.id === pageId) {
    await loadPage(pageId);
    await refresh();
    rerenderMain();
  }
}

/**
 * Property context menu on a row page: the page's properties are database
 * columns, so the actions edit the column (label, type, visibility, duplicate,
 * delete) and the menu is opened by clicking the property name/icon.
 */
function openRowPropertyMenu(x, y, pageId, entry, tableId) {
  closePropPopover();
  const close = () => { pop.remove(); closeSub(); };
  const item = (label, fn, opts = {}) => el("button", {
    class: `prop-menu-item${opts.checked ? " checked" : ""}${opts.sub ? " sub-arrow" : ""}`,
    onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); if (opts.sub) { opts.sub(e); return; } close(); fn(); },
  }, opts.icon ? el("span", { class: "prop-menu-icon mi" }, opts.icon) : null, el("span", { class: "prop-menu-label" }, label), opts.checked ? el("span", { class: "prop-menu-check" }, "✓") : null, opts.sub ? el("span", { class: "prop-menu-arrow" }, "›") : null);
  const pop = el("div", { class: "prop-menu", style: `left:${Math.round(x)}px; top:${Math.round(y)}px` });
  let sub = null;
  const closeSub = () => { sub?.remove(); sub = null; };
  const openSub = (items, anchorEl = null) => {
    closeSub();
    const r = pop.getBoundingClientRect();
    // Align the submenu with the item that opened it (not the menu's top).
    const ar = anchorEl && anchorEl.getBoundingClientRect ? anchorEl.getBoundingClientRect() : null;
    const top = ar ? Math.min(ar.top, r.bottom - 8) : r.top;
    sub = el("div", { class: "prop-menu prop-submenu", style: `left:${Math.round(Math.min(window.innerWidth - 210, r.right + 2))}px; top:${Math.round(Math.max(8, top))}px` }, ...items);
    document.body.append(sub);
    requestAnimationFrame(() => {
      const sr = sub.getBoundingClientRect();
      if (sr.bottom > window.innerHeight - 8) sub.style.top = `${Math.max(8, window.innerHeight - sr.height - 8)}px`;
    });
  };
  pop.addEventListener("mousedown", (e) => { if (!e.target.closest?.(".sub-arrow")) closeSub(); });
  document.body.append(pop);
  requestAnimationFrame(() => {
    const r = pop.getBoundingClientRect();
    if (r.right > window.innerWidth - 8) pop.style.left = `${Math.max(8, window.innerWidth - r.width - 8)}px`;
    if (r.bottom > window.innerHeight - 8) pop.style.top = `${Math.max(8, window.innerHeight - r.height - 8)}px`;
  });
  const onDown = (e) => { if (!pop.isConnected) { document.removeEventListener("mousedown", onDown, true); return; } if (e.target.closest?.(".prop-menu")) return; close(); closeSub(); document.removeEventListener("mousedown", onDown, true); };
  setTimeout(() => document.addEventListener("mousedown", onDown, true), 0);
  pop.addEventListener("keydown", (e) => { if (e.key === "Escape") { close(); closeSub(); } });

  const colId = entry.columnId;
  const updateCol = async (args) => {
    const res = await dbRequest("update_column", { columnId: colId, ...args });
    if (!res) return;
    await reloadRowPage(pageId);
  };
  const setType = async (type) => {
    if (type === "rollup") {
      await openRollupSetupDialog({ tableId, columnDef: { id: colId, key: entry.name, label: entry.label || entry.name, config: entry.config || {} }, onDone: async () => { await dbRequest("ingest", {}); await reloadRowPage(pageId); } });
      return;
    }
    const spec = columnSpecFor(type);
    const cfg = { ...(entry.config || {}), ...(spec.config || {}) };
    delete cfg.rollup;
    await updateCol({ field_type: spec.field_type, config: cfg });
  };
  const setShow = async (show) => {
    const cfg = { ...(entry.config || {}), show: show === "always" ? undefined : show };
    if (cfg.show === undefined) delete cfg.show;
    await updateCol({ config: cfg });
  };
  const duplicate = async () => {
    await duplicatePropertyFlow({ id: colId, key: entry.name, label: entry.label || entry.name }, () => reloadRowPage(pageId));
  };
  const remove = async () => {
    const ok = await confirmDeleteProperty(entry.label || entry.name);
    if (!ok) return;
    const res = await dbRequest("delete_column", { columnId: colId });
    if (!res) return;
    await reloadRowPage(pageId);
  };
  const typeLabel = (PROPERTY_TYPES.find((t) => t.id === entry.type) || {}).label || entry.type || "";
  // Header: clickable icon (change icon), inline-editable property name, type.
  const iconBtn = el("button", {
    class: "prop-menu-head-icon prop-type-icon mi", type: "button", title: "Change icon",
    onmousedown: (e) => {
      e.preventDefault(); e.stopPropagation();
      if (!colId) return;
      close();
      openColumnIconPicker(iconBtn, { id: colId, config: entry.config || {} }, tableId, entry.label || entry.name, () => reloadRowPage(pageId));
    },
  }, entry.icon);
  const nameInput = el("input", { class: "prop-menu-head-name", type: "text", value: entry.label || entry.name, title: "Rename property", placeholder: "Property name" });
  let renamed = false;
  const commitRename = async () => {
    if (renamed) return; renamed = true;
    const v = nameInput.value.trim();
    if (!v || v === (entry.label || entry.name)) { nameInput.value = entry.label || entry.name; renamed = false; return; }
    close();
    await updateCol({ label: v });
  };
  nameInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); nameInput.blur(); }
    if (e.key === "Escape") { e.preventDefault(); nameInput.value = entry.label || entry.name; renamed = true; nameInput.blur(); setTimeout(() => { renamed = false; }, 0); }
  });
  nameInput.addEventListener("blur", () => { commitRename(); });
  nameInput.addEventListener("mousedown", (e) => e.stopPropagation());
  pop.append(
    el("div", { class: "prop-menu-head" }, iconBtn, nameInput, el("span", { class: "prop-menu-type" }, typeLabel)),
  );
  // "Edit property ▸": type-specific settings (same dialogs as the column menu).
  const defForDialog = { id: colId, key: entry.name, label: entry.label || entry.name, config: entry.config || {}, field_type: entry.fieldType || "scalar" };
  const editItems = [];
  if (["select", "multi_select"].includes(entry.type)) editItems.push(item("Edit options…", () => { close(); openEditOptionsDialog(defForDialog, tableId); }, { icon: "checklist" }));
  if (entry.type === "date") editItems.push(item("Date options…", () => { close(); openDateOptionsDialog(defForDialog, tableId); }, { icon: "event" }));
  if (entry.type === "number") editItems.push(item("Number format…", () => { close(); openNumberFormatDialog(defForDialog, tableId); }, { icon: "tag" }));
  if (entry.type === "relation") editItems.push(item("Relation options…", () => { close(); openRelationOptionsDialog(defForDialog, tableId); }, { icon: "hub" }));
  if (entry.type === "rollup") editItems.push(item("Configure rollup…", () => { close(); openRollupDialog(defForDialog, tableId); }, { icon: "functions" }));
  if (entry.type === "formula") editItems.push(item("Edit formula…", () => { close(); openFormulaDialog({ tableId, def: defForDialog, label: entry.label || entry.name, onDone: async () => { await reloadRowPage(pageId); } }); }, { icon: "functions" }));
  if (editItems.length) {
    pop.append(item("Edit property", () => {}, { icon: "tune", sub: (e) => { openSub(editItems, e.currentTarget); } }));
  }
  pop.append(
    item("Change type", () => {}, { icon: "swap_horiz", sub: (e) => {
      const { search, list } = propertyTypeList((type) => { close(); closeSub(); setType(type); }, entry.type);
      openSub([el("div", { class: "prop-add-typesearch" }, el("span", { class: "mi" }, "search"), search), list], e.currentTarget);
      search.focus();
    } }),
    item("Property visibility", () => {}, { icon: "visibility", sub: (e) => {
      const cur = entry.show || "always";
      openSub([
        item("Always show", () => { close(); closeSub(); setShow("always"); }, { checked: cur === "always" }),
        item("Hide when empty", () => { close(); closeSub(); setShow("empty"); }, { checked: cur === "empty" }),
        item("Always hide", () => { close(); closeSub(); setShow("hidden"); }, { checked: cur === "hidden" }),
      ], e.currentTarget);
    } }),
    el("div", { class: "prop-menu-sep" }),
    item("Duplicate property", duplicate, { icon: "content_copy" }),
    item("Delete property", remove, { icon: "delete" }),
  );
  const firstInput = pop.querySelector(".prop-menu-head-name");
  if (firstInput) setTimeout(() => { /* leave focus on menu */ }, 0);
  void tableId;
}

/** Property context menu: Rename / Edit property / Visibility / Duplicate / Delete. */
function openPropertyMenu(x, y, pageId, entry, props) {
  closePropPopover();
  const close = () => pop.remove();
  const item = (label, fn, opts = {}) => el("button", {
    class: `prop-menu-item${opts.checked ? " checked" : ""}${opts.sub ? " sub-arrow" : ""}`,
    onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); if (opts.sub) { opts.sub(e); return; } close(); fn(); },
  }, opts.icon ? el("span", { class: "prop-menu-icon mi" }, opts.icon) : null, el("span", { class: "prop-menu-label" }, label), opts.checked ? el("span", { class: "prop-menu-check" }, "✓") : null, opts.sub ? el("span", { class: "prop-menu-arrow" }, "›") : null);
  const pop = el("div", { class: "prop-menu", style: `left:${Math.round(x)}px; top:${Math.round(y)}px` });

  // Submenus (Edit property, Property visibility) render beside the menu.
  let sub = null;
  const closeSub = () => { sub?.remove(); sub = null; };
  const openSub = (items, anchorEl = null) => {
    closeSub();
    const r = pop.getBoundingClientRect();
    // Align the submenu with the item that opened it (not the menu's top).
    const ar = anchorEl && anchorEl.getBoundingClientRect ? anchorEl.getBoundingClientRect() : null;
    const top = ar ? Math.min(ar.top, r.bottom - 8) : r.top;
    sub = el("div", { class: "prop-menu prop-submenu", style: `left:${Math.round(Math.min(window.innerWidth - 210, r.right + 2))}px; top:${Math.round(Math.max(8, top))}px` }, ...items);
    document.body.append(sub);
    requestAnimationFrame(() => {
      const sr = sub.getBoundingClientRect();
      if (sr.bottom > window.innerHeight - 8) sub.style.top = `${Math.max(8, window.innerHeight - sr.height - 8)}px`;
    });
  };
  pop.addEventListener("mousedown", (e) => { if (!e.target.closest?.(".sub-arrow")) closeSub(); });
  document.body.append(pop);
  requestAnimationFrame(() => {
    const r = pop.getBoundingClientRect();
    if (r.right > window.innerWidth - 8) pop.style.left = `${Math.max(8, window.innerWidth - r.width - 8)}px`;
    if (r.bottom > window.innerHeight - 8) pop.style.top = `${Math.max(8, window.innerHeight - r.height - 8)}px`;
  });
  const onDown = (e) => { if (!pop.isConnected) { document.removeEventListener("mousedown", onDown, true); return; } if (e.target.closest?.(".prop-menu")) return; close(); closeSub(); document.removeEventListener("mousedown", onDown, true); };
  setTimeout(() => document.addEventListener("mousedown", onDown, true), 0);
  pop.addEventListener("keydown", (e) => { if (e.key === "Escape") { close(); closeSub(); } });

  const rename = async () => {
    const name = await promptText("Rename property", "Name", entry.name);
    if (name === null) return;
    const key = name.trim();
    if (!key || key === entry.name) return;
    if (!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(key) || LOCKED_PROPERTIES.includes(key)) { showToast("Invalid or reserved property name"); return; }
    if (key in props) { showToast("A property with that name already exists"); return; }
    const types = normalizeTypes(props.types);
    const meta = normalizeMeta(props.prop_meta);
    const overrides = { [entry.name]: null, [key]: props[entry.name] ?? entry.value };
    if (types[entry.name]) { const t2 = { ...types, [key]: types[entry.name] }; delete t2[entry.name]; overrides.types = t2; }
    if (meta[entry.name]) { const m2 = { ...meta, [key]: meta[entry.name] }; delete m2[entry.name]; overrides.prop_meta = m2; }
    await savePageProperties(pageId, overrides);
  };
  const setType = async (type) => {
    const value = coerceValue(entry.type, type, props[entry.name] ?? entry.value);
    await savePageProperties(pageId, { [entry.name]: value, types: withTypes(props, entry.name, type === "text" ? null : type) });
  };
  const setShow = async (show) => {
    await savePageProperties(pageId, { prop_meta: withPropMeta(props, entry.name, { show: show === "always" ? null : show }) });
  };
  const duplicate = async () => {
    const choice = await duplicatePropertyDialog(entry.label || entry.name);
    if (!choice) return;
    let key = `${entry.name}_copy`;
    let i = 2;
    while (key in props || LOCKED_PROPERTIES.includes(key)) key = `${entry.name}_copy_${i++}`;
    const types = normalizeTypes(props.types);
    const meta = normalizeMeta(props.prop_meta);
    const overrides = { [key]: choice === "with_data" ? (props[entry.name] ?? entry.value) : "" };
    if (types[entry.name]) overrides.types = { ...types, [key]: types[entry.name] };
    if (meta[entry.name]) overrides.prop_meta = { ...meta, [key]: meta[entry.name] };
    await savePageProperties(pageId, overrides);
  };
  const remove = async () => {
    const ok = await confirmDeleteProperty(entry.label || entry.name, "Its value on this page will be permanently removed. This cannot be undone.");
    if (!ok) return;
    const types = normalizeTypes(props.types);
    const meta = normalizeMeta(props.prop_meta);
    const overrides = { [entry.name]: null };
    if (types[entry.name]) { const t2 = { ...types }; delete t2[entry.name]; overrides.types = t2; }
    if (meta[entry.name]) { const m2 = { ...meta }; delete m2[entry.name]; overrides.prop_meta = m2; }
    await savePageProperties(pageId, overrides);
  };
  pop.append(
    el("div", { class: "prop-menu-head" }, el("span", { class: "prop-type-icon mi" }, entry.icon), el("span", {}, entry.name)),
    item("Rename", rename, { icon: "edit" }),
    item("Change type", () => {}, { icon: "swap_horiz", sub: () => {
      const { search, list } = propertyTypeList((type) => { close(); closeSub(); setType(type); }, entry.type);
      openSub([el("div", { class: "prop-add-typesearch" }, el("span", { class: "mi" }, "search"), search), list]);
      search.focus();
    } }),
    item("Property visibility", () => {}, { icon: "visibility", sub: () => {
      const cur = entry.show || "always";
      openSub([
        item("Always show", () => { close(); closeSub(); setShow("always"); }, { checked: cur === "always" }),
        item("Hide when empty", () => { close(); closeSub(); setShow("empty"); }, { checked: cur === "empty" }),
        item("Always hide", () => { close(); closeSub(); setShow("hidden"); }, { checked: cur === "hidden" }),
      ]);
    } }),
    el("div", { class: "prop-menu-sep" }),
    item("Duplicate property", duplicate, { icon: "content_copy" }),
    item("Delete property", remove, { icon: "delete" }),
  );
}

/** Inline typed property list for a page (Notion-style rows + "+ Add property"). */
function renderProperties(props, pageId, ro = false, opts = {}) {
  const rowMode = !!opts.rowMode;
  const entries = rowMode ? (opts.entries || []) : pagePropertyEntries(props);
  if (entries.length === 0) return null;
  const visible = rowMode ? rowPropertyVisibility(entries).visible : visibleEntries(entries);
  const rowFor = (entry) => {
    // Row pages: the type icon is the table column's field type; no property
    // menu (columns are managed from the database table), labels from the
    // column label.
    const openMenu = (e) => {
      if (rowMode && !entry.columnId) return;
      e.preventDefault(); e.stopPropagation();
      const r = e.currentTarget.closest(".prop-row")?.getBoundingClientRect() || e.currentTarget.getBoundingClientRect();
      if (rowMode) openRowPropertyMenu(r.left, r.bottom + 2, pageId, entry, opts.tableId || null);
      else openPropertyMenu(r.left, r.bottom + 2, pageId, entry, props);
    };
    const typeLabel = (PROPERTY_TYPES.find((t) => t.id === entry.type) || {}).label || entry.type || "";
    const nameSpan = el("span", { class: "prop-name", title: rowMode && entry.label && entry.label !== entry.name ? `${entry.label} (${entry.name})` : (entry.label || entry.name) }, entry.label || entry.name);
    // Clicking the icon + name opens the property context menu (type label
    // shown there, with Change type / Rename / visibility / duplicate / delete).
    const row = el("div", { class: "prop-row", "data-prop": entry.name, oncontextmenu: (e) => {
      if (!rowMode || !entry.columnId) return;
      e.preventDefault(); e.stopPropagation();
      openRowPropertyMenu(e.clientX, e.clientY, pageId, entry, opts.tableId || null);
    } },
      rowMode ? null : el("span", { class: "prop-row-grip", title: "Property options", onmousedown: (e) => {
        if (ro) return;
        openMenu(e);
      } }, "⋮⋮"),
      el("button", {
        class: "prop-name-btn", title: rowMode ? `Property options${typeLabel ? ` · ${typeLabel}` : ""}` : "Property options",
        onmousedown: openMenu,
      },
        el("span", { class: "prop-type-icon mi", title: entry.label || entry.name }, entry.icon),
        // Show the property as defined (column label) — the storage key may be
        // lowercased / sanitised (e.g. `title` vs the label `Title`).
        nameSpan,
      ),
      el("div", { class: "prop-value" }, propertyValueElement(entry, pageId, props, ro, { rowMode })),
    );
    return row;
  };
  const rows = el("div", { class: "prop-rows" }, ...visible.map(rowFor));
  // Row pages: a Notion-style "+ Add property" action adding a database column
  // (visible by the column's own visibility setting).
  const addBtn = rowMode && !ro && opts.tableId
    ? el("button", { class: "view-props-add", onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); openAddColumnDialog(opts.tableId, null, pageId); } }, "＋ Add property")
    : null;
  const hidden = rowMode ? rowPropertyVisibility(entries).hidden : hiddenRowEntries(entries);
  const hiddenCount = hidden.length;
  // Hidden columns (by property visibility) remain reachable through the
  // "Show N hidden properties" toggle; system properties never appear here.
  let hiddenRows = null;
  let toggle = null;
  if (hiddenCount > 0) {
    toggle = el("button", { class: "prop-show-hidden", onmousedown: (e) => {
      e.preventDefault(); e.stopPropagation();
      if (hiddenRows) { hiddenRows.remove(); hiddenRows = null; toggle.textContent = `Show ${hiddenCount} hidden ${hiddenCount === 1 ? "property" : "properties"}`; return; }
      hiddenRows = el("div", { class: "prop-rows prop-hidden-rows" }, ...hidden.map(rowFor));
      toggle.textContent = "Hide hidden properties";
      toggle.after(hiddenRows);
    } }, `Show ${hiddenCount} hidden ${hiddenCount === 1 ? "property" : "properties"}`);
  }
  if (rowMode) {
    const wrap = el("div", { class: "prop-rows-wrap" }, rows);
    if (toggle) wrap.append(toggle);
    if (addBtn) wrap.append(addBtn);
    return wrap;
  }
  return [rows, toggle, addBtn];
}

const COVER_GRADIENTS = [
  ["sunset", "linear-gradient(135deg, #ff5f6d 0%, #ffc371 100%)"],
  ["ocean", "linear-gradient(135deg, #2193b0 0%, #6dd5ed 100%)"],
  ["forest", "linear-gradient(135deg, #134e5e 0%, #71b280 100%)"],
  ["dusk", "linear-gradient(135deg, #2b5876 0%, #4e4376 100%)"],
  ["peach", "linear-gradient(135deg, #ffecd2 0%, #fcb69f 100%)"],
  ["lavender", "linear-gradient(135deg, #a18cd1 0%, #fbc2eb 100%)"],
  ["ember", "linear-gradient(135deg, #f12711 0%, #f5af19 100%)"],
  ["mint", "linear-gradient(135deg, #43e97b 0%, #38f9d7 100%)"],
  ["midnight", "linear-gradient(135deg, #141e30 0%, #243b55 100%)"],
  ["candy", "linear-gradient(135deg, #ff9a9e 0%, #fad0c4 100%)"],
];
const COVER_GRADIENT_PREFIX = "gradient:";

/** Resolve a cover value: "gradient:<name>" → CSS gradient; else an asset URL. */
function coverKind(cover) {
  return typeof cover === "string" && cover.startsWith(COVER_GRADIENT_PREFIX) ? "gradient" : "image";
}
function coverGradient(cover) {
  const name = cover.slice(COVER_GRADIENT_PREFIX.length);
  return (COVER_GRADIENTS.find(([n]) => n === name) || COVER_GRADIENTS[0])[1];
}

/** Persist a cover image for a page/database (null clears). */
async function setViewCover(kind, id, cover, coverPos = undefined) {
  const args = { kind, id, cover };
  if (coverPos !== undefined) args.pos = coverPos;
  const r = await api.request("set_cover", args);
  if (!r.ok) { showToast(`Couldn't save cover: ${r.error}`); return; }
  if (state.selection.kind === kind && state.selection.id === id && state.selection.data) {
    if (kind === "page") {
      const props = { ...(state.selection.data.properties || {}) };
      if (cover) props.cover = cover; else { delete props.cover; delete props.cover_pos; }
      if (coverPos !== undefined) { if (coverPos) props.cover_pos = coverPos; else delete props.cover_pos; }
      state.selection.data.properties = props;
    } else {
      state.selection.data.cover = cover;
      if (coverPos !== undefined) state.selection.data.cover_pos = coverPos || null;
    }
  }
  await refresh();
  closePageMenu();
  rerenderMain();
}

/** Current cover vertical offset (0..100 %, 50 = centred) for an element. */
function coverPosOf(kind, data) {
  const v = kind === "page" ? data?.properties?.cover_pos : data?.cover_pos;
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : 50;
}

/** Let the user drag the cover image vertically to reposition it (object-position). */
function startCoverReposition(ev, kind, id, data, img) {
  if (!img || !img.tagName) return;
  ev.preventDefault();
  ev.stopPropagation();
  const startY = ev.clientY;
  const startPos = coverPosOf(kind, data);
  const box = img.parentElement?.getBoundingClientRect();
  const h = box?.height || 180;
  let pos = startPos;
  const apply = () => {
    img.style.objectPosition = `50% ${pos}%`;
  };
  document.body.classList.add("repositioning-cover");
  const onMove = (mv) => {
    const dy = mv.clientY - startY;
    // Moving the image up (negative dy) reveals more of its bottom → higher %.
    pos = Math.max(0, Math.min(100, Math.round(startPos - (dy / h) * 100)));
    apply();
  };
  const onUp = async () => {
    document.removeEventListener("mousemove", onMove);
    document.removeEventListener("mouseup", onUp);
    document.body.classList.remove("repositioning-cover");
    if (pos !== startPos) await setViewCover(kind, id, kind === "page" ? data.properties?.cover : data.cover, pos);
    else rerenderMain();
  };
  document.addEventListener("mousemove", onMove);
  document.addEventListener("mouseup", onUp);
  // Starting a drag from inside the banner shouldn't open the reposition mode
  // when the user clicked the action buttons.
  if (ev.target.closest?.(".view-cover-actions")) return;
}

/**
 * Parse a pasted/dropped/typed value into an image source.
 * Returns { kind: "url", url } | { kind: "data", base64, name } | { kind: "gradient", value } | null.
 */
function parseCoverInput(text) {
  const t = String(text || "").trim();
  if (!t) return null;
  if (t.startsWith(COVER_GRADIENT_PREFIX)) return { kind: "gradient", value: t };
  const m = /^data:image\/([a-z0-9.+-]+);base64,(.+)$/i.exec(t);
  if (m) return { kind: "data", name: `cover.${m[1] === "jpeg" ? "jpg" : m[1]}`, base64: m[2], mime: `image/${m[1].toLowerCase()}` };
  if (/^https?:\/\//i.test(t)) return { kind: "url", url: t };
  return null;
}

/** Store a base64 image as an asset and set it as the cover. */
async function setCoverFromBase64(kind, id, name, base64, mime = "") {
  const processed = await compressImageForStorage(name || "cover.png", base64, mime);
  const res = await api.request("store_asset", { filename: processed.name || "cover.webp", data_base64: processed.base64 });
  if (!res.ok) { showToast(`Couldn't store cover: ${res.error}`); return false; }
  await setViewCover(kind, id, res.result.path);
  return true;
}

/** Download a remote image URL, store it, and set it as the cover. */
async function setCoverFromUrl(kind, id, url) {
  if (typeof api.downloadImage !== "function") { showToast("Image download unavailable"); return false; }
  showToast("Downloading image…");
  const r = await api.downloadImage(url);
  if (!r || !r.ok) { showToast(`Couldn't download image: ${r?.error || "unknown error"}`); return false; }
  return setCoverFromBase64(kind, id, r.name || "cover.png", r.base64, r.contentType || "");
}

/** Handle a dropped or pasted File/image for the cover popover. */
async function handleCoverFile(kind, id, file) {
  if (!file || !String(file.type || "").startsWith("image/")) { showToast("Only image files are supported"); return; }
  try {
    const b64 = await fileToBase64NoPrefix(file);
    await setCoverFromBase64(kind, id, file.name || "cover.png", b64, file.type || "");
  } catch (err) {
    showToast(`Couldn't read image: ${err?.message || err}`);
  }
}

/**
 * Cover popover: tabs for Upload (file picker / drag-drop / paste), Link (URL),
 * and Gradient swatches. Opened from "+ Add cover" / "Change cover".
 */
function openCoverPopover(anchor, kind, id, current, initialTab = "upload") {
  document.querySelector(".cover-picker")?.remove();
  const r = anchor.getBoundingClientRect();
  const pop = el("div", { class: "gradient-picker cover-picker", style: `left:${Math.round(r.left)}px; top:${Math.round(r.bottom + 6)}px` });
  let tab = initialTab;

  // --- Upload tab: drop zone + choose file button (click / drag / paste) ---
  const dropZone = el("div", { class: "cover-dropzone", tabindex: "0" },
    el("div", { class: "cover-dropzone-icon mi" }, "image"),
    el("div", { class: "cover-dropzone-title" }, "Click to upload, drop an image here, or paste"),
    el("div", { class: "cover-dropzone-hint" }, `PNG, JPG, GIF, WebP, SVG · ${formatShortcut("V", APP_PLATFORM)} pastes from the clipboard`),
  );
  const chooseFile = async () => {
    if (typeof api.pickImage !== "function") { showToast("Image picker is unavailable"); return; }
    const pick = await api.pickImage();
    if (!pick || pick.error) { if (pick?.error) showToast(`Couldn't open image: ${pick.error}`); return; }
    if (!pick.base64) return;
    close();
    await setCoverFromBase64(kind, id, pick.name || "cover.png", pick.base64);
  };
  dropZone.addEventListener("click", chooseFile);
  dropZone.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); chooseFile(); } });
  dropZone.addEventListener("dragover", (e) => { e.preventDefault(); e.stopPropagation(); dropZone.classList.add("drag-over"); });
  dropZone.addEventListener("dragleave", () => dropZone.classList.remove("drag-over"));
  dropZone.addEventListener("drop", async (e) => {
    e.preventDefault(); e.stopPropagation();
    dropZone.classList.remove("drag-over");
    const files = [...(e.dataTransfer?.files || [])].filter((f) => String(f.type || "").startsWith("image/"));
    const text = e.dataTransfer?.getData?.("text/uri-list") || e.dataTransfer?.getData?.("text/plain") || "";
    if (files[0]) { close(); await handleCoverFile(kind, id, files[0]); return; }
    const parsed = parseCoverInput(text);
    if (parsed?.kind === "data") { close(); await setCoverFromBase64(kind, id, parsed.name, parsed.base64, parsed.mime || ""); return; }
    if (parsed?.kind === "url") { close(); await setCoverFromUrl(kind, id, parsed.url); return; }
  });

  // --- Link tab: URL input ---
  const urlInput = el("input", { class: "form-input cover-url-input", type: "url", placeholder: "https://example.com/image.jpg", spellcheck: "false", autocomplete: "off" });
  const urlWarning = el("div", { class: "form-warning", role: "alert" });
  const urlApply = el("button", { class: "small-btn primary", onclick: async () => {
    const parsed = parseCoverInput(urlInput.value);
    if (!parsed) return;
    if (parsed.kind === "data") { close(); await setCoverFromBase64(kind, id, parsed.name, parsed.base64, parsed.mime || ""); return; }
    if (parsed.kind === "gradient") { close(); await setViewCover(kind, id, parsed.value, 50); return; }
    close();
    await setCoverFromUrl(kind, id, parsed.url);
  } }, "Use image");
  const validateUrl = () => {
    const v = urlInput.value.trim();
    const ok = v === "" || !!parseCoverInput(v);
    urlWarning.textContent = ok ? "" : "Enter an http(s) image URL (or paste an image / data URL).";
    urlInput.classList.toggle("invalid", !ok);
    urlApply.toggleAttribute("disabled", !ok || v === "");
  };
  urlInput.addEventListener("input", validateUrl);
  urlInput.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); if (!urlApply.disabled) urlApply.click(); } });
  urlInput.addEventListener("paste", async (e) => {
    const files = [...(e.clipboardData?.files || [])].filter((f) => String(f.type || "").startsWith("image/"));
    if (!files.length) return;
    e.preventDefault();
    close();
    await handleCoverFile(kind, id, files[0]);
  });

  // --- Gradient tab ---
  const grid = el("div", { class: "gradient-grid" });
  for (const [name, bg] of COVER_GRADIENTS) {
    const value = COVER_GRADIENT_PREFIX + name;
    grid.append(el("button", {
      class: `gradient-swatch${current === value ? " active" : ""}`,
      title: name,
      style: `background: ${bg}`,
      onmousedown: async (e) => { e.preventDefault(); e.stopPropagation(); close(); await setViewCover(kind, id, value, 50); },
    }));
  }

  const tabs = [
    { key: "upload", label: "Upload" },
    { key: "link", label: "Link" },
    { key: "gradient", label: "Gradient" },
  ];
  const tabBar = el("div", { class: "cover-tabs" });
  const body = el("div", { class: "cover-tab-body" });
  const draw = () => {
    tabBar.replaceChildren(...tabs.map((t) => el("button", {
      class: `cover-tab${tab === t.key ? " active" : ""}`,
      onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); if (tab === t.key) return; tab = t.key; draw(); },
    }, t.label)));
    if (tab === "upload") body.replaceChildren(dropZone);
    else if (tab === "link") body.replaceChildren(urlInput, urlWarning, el("div", { class: "form-actions" }, urlApply));
    else body.replaceChildren(grid, el("div", { class: "gradient-picker-hint" }, "Click a gradient to set the cover"));
    validateUrl();
  };

  // Paste anywhere in the popover (unless typing a URL with text content).
  const onPaste = async (e) => {
    const files = [...(e.clipboardData?.files || [])].filter((f) => String(f.type || "").startsWith("image/"));
    if (files.length) { e.preventDefault(); e.stopPropagation(); close(); await handleCoverFile(kind, id, files[0]); return; }
    if (tab === "upload" && e.target !== urlInput) {
      const txt = e.clipboardData?.getData?.("text/plain") || "";
      const parsed = parseCoverInput(txt);
      if (parsed) {
        e.preventDefault(); e.stopPropagation(); close();
        if (parsed.kind === "data") await setCoverFromBase64(kind, id, parsed.name, parsed.base64, parsed.mime || "");
        else if (parsed.kind === "url") await setCoverFromUrl(kind, id, parsed.url);
        else await setViewCover(kind, id, parsed.value, 50);
      }
    }
  };
  pop.addEventListener("paste", onPaste);
  pop.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); close(); } });

  pop.append(el("div", { class: "gradient-picker-head" }, "Cover"), tabBar, body);
  draw();
  document.body.append(pop);
  requestAnimationFrame(() => {
    const pr = pop.getBoundingClientRect();
    if (pr.right > window.innerWidth - 8) pop.style.left = `${Math.max(8, window.innerWidth - pr.width - 8)}px`;
    if (pr.bottom > window.innerHeight - 8) pop.style.top = `${Math.max(8, r.top - pr.height - 6)}px`;
    (tab === "link" ? urlInput : dropZone).focus?.();
  });
  // Close on outside click (deferred so the opening mousedown doesn't close it).
  const onDown = (e) => {
    if (!pop.isConnected) { document.removeEventListener("mousedown", onDown, true); return; }
    if (e.target.closest?.(".cover-picker")) return;
    close();
    document.removeEventListener("mousedown", onDown, true);
  };
  setTimeout(() => document.addEventListener("mousedown", onDown, true), 0);
  function close() {
    pop.remove();
    document.removeEventListener("mousedown", onDown, true);
  }
}


/** Page/database "…" menu anchored at a button. */
function openElementMenu(ev, kind, id) {
  ev.preventDefault();
  ev.stopPropagation();
  const r = ev.currentTarget?.getBoundingClientRect?.() || { right: ev.clientX, bottom: ev.clientY };
  if (state.pageMenu) {
    const same = state.pageMenu.kind === kind && state.pageMenu.id === id;
    closePageMenu();
    if (same) return;
  }
  state.pageMenu = { kind, id, x: Math.round(r.right - 200), y: Math.round(r.bottom + 4) };
  renderPageMenu();
}

/** Breadcrumbs for the current element: grandparent › parent › current, each with icon. */
function renderBreadcrumbs(sel, currentTitle) {
  // Prefer the server-provided ancestor chain (`page` / `table` responses
  // include `ancestors`, root-first): it walks through databases, row pages
  // (hidden from the sidebar) and pages nested under them. Fall back to the
  // sidebar element list for anything else.
  const current = sel.kind === "page" ? { kind: "page", id: sel.id, title: sel.data?.title || currentTitle || "" } : { kind: sel.kind, id: sel.id, title: sel.data?.name || currentTitle || "" };
  const ancestors = Array.isArray(sel.data?.ancestors)
    ? sel.data.ancestors.map((a) => ({ kind: a.kind || "page", id: a.id, title: a.title || "", icon: a.icon, icon_image: a.icon_image, icon_color: a.icon_color }))
    : null;
  let chain = ancestors
    ? [...ancestors.filter((a) => a.id !== sel.id), current]
    : breadcrumbChain(state.elements, sel.kind, sel.id);
  if (!ancestors && sel.kind === "page" && sel.data) {
    const parentId = sel.data.row?.table_id || sel.data.properties?.parent;
    if (parentId && !chain.some((c) => c.id === parentId)) {
      const parentEl = state.elements.find((e) => e.id === parentId);
      chain = [{ kind: parentEl?.kind || "database", id: parentId, title: parentEl?.title || "" }, ...chain];
    }
  }
  const crumbs = [];
  chain.forEach((c, i) => {
    const last = i === chain.length - 1;
    if (i > 0) crumbs.push(el("span", { class: "crumb-sep" }, "›"));
    const elInfo = state.elements.find((e) => e.id === c.id);
    const iconEl = renderIconEl(elInfo?.icon ?? c.icon, elInfo?.icon_image ?? c.icon_image, { className: "crumb-icon", color: elInfo?.icon_color ?? c.icon_color });
    const label = last ? (currentTitle || c.title || "Untitled") : (c.title || "Untitled");
    if (last) {
      crumbs.push(el("span", { class: "crumb crumb-current", title: label },
        iconEl ? el("span", { class: "crumb-ic" }, iconEl) : null,
        el("span", { class: "crumb-text" }, label)));
    } else {
      crumbs.push(el("button", { class: "crumb", title: c.title || c.id, onclick: () => openElement(c.kind, c.id) },
        iconEl ? el("span", { class: "crumb-ic" }, iconEl) : null,
        el("span", { class: "crumb-text" }, label)));
    }
  });
  return el("nav", { class: "breadcrumbs", "aria-label": "Breadcrumbs" }, ...crumbs);
}

/**
 * Top bar for page/database views. Lives in the app frame (outside `.main`),
 * full width, its own background, so it reads as chrome describing the page.
 */
function renderViewTopbar(sel, opts) {
  const { kind, id, data } = opts;
  const isPage = kind === "page";
  const favorite = isPage ? !!data?.properties?.favorite : !!data?.favorite;
  const moreBtn = el("button", {
    class: "small-btn page-more-btn",
    title: `${isPage ? "Page" : "Database"} options`,
    onmousedown: (e) => openElementMenu(e, kind, id),
  }, "⋯");
  return el("div", { class: "view-topbar" },
    el("div", { class: "view-topbar-left" }, renderBreadcrumbs(sel, opts.title)),
    el("div", { class: "view-topbar-right" },
      favoriteStarButton(kind, id, favorite),
      moreBtn,
    ),
  );
}

/**
 * Shared chrome for page and database views:
 *   top bar (breadcrumbs | favorite + ⋯)
 *   optional cover image
 *   optional icon (overlaps cover bottom when cover exists)
 *   collapsible properties section (hidden when no user-defined props)
 *   content
 */
function renderViewChrome(sel, opts) {
  const { kind, data } = opts;
  const isPage = kind === "page";
  const cover = isPage ? data.properties?.cover : data.cover;
  const icon = isPage ? data.properties?.icon : data.icon;
  const iconImage = isPage ? data.properties?.icon_image : data.icon_image;
  const iconColor = isPage ? data.properties?.icon_color : data.icon_color;
  const iconEl = renderIconEl(icon, iconImage, { className: "page-icon", color: iconColor });

  const ro = currentReadonly();

  // Icon row always in normal flow; overlaps the cover's bottom edge when a
  // cover is present (negative margin; both scroll with the page content).
  const iconBtn = el("button", {
    class: `icon-btn${iconEl ? " has-icon" : ""}`,
    title: iconEl ? "Change icon" : "Add icon",
    onmousedown: (e) => { e.preventDefault(); openIconPicker(kind, opts.id, e.currentTarget); },
  }, iconEl || "＋ Add icon");
  // Without a cover banner, offer "+ Add cover" (+ "+ Add icon") inline above
  // the title, the same way Notion does.
  let addCoverBtn = null;
  if (!opts.hasCover && !ro) {
    addCoverBtn = el("button", {
      class: "view-cover-add view-cover-add-inline",
      title: "Add cover image",
      onmousedown: (e) => { e.preventDefault(); openCoverPopover(e.currentTarget, kind, opts.id, null); },
    }, "＋ Add cover");
  }
  const iconRow = el("div", { class: `view-icon-row${opts.hasCover ? " over-cover" : ""}${addCoverBtn && !iconEl ? " no-cover-empty" : ""}` },
    iconBtn,
    addCoverBtn,
  );

  // Title belongs to the content (not the breadcrumbs).
  const titleEl = opts.titleNode || null;

  // Typed properties belong to database row pages (ADR-0010): a row page's
  // properties are the database's columns with the row's cell values. Plain
  // pages have no user-editable property list.
  let propsEl = null;
  const rowEntries = isPage && data.row ? rowPropertyEntries(data.row_properties) : null;
  if (rowEntries && rowEntries.length > 0) {
    propsEl = el("div", { class: "view-props open view-props-rowpage" },
      el("div", { class: "view-props-body" }, renderProperties(data.properties, opts.id, ro, { entries: rowEntries, rowMode: true, tableId: data.row.table_id })),
    );
  }

  return el("div", { class: `view-chrome${opts.fullWidth ? " full" : ""}` },
    iconRow, titleEl, propsEl, opts.content,
  );
}

function renderPageEditor(d, sel) {
  const fullWidth = !!(d.properties && d.properties.full_width);
  const editor = el(
    "div",
    {
      class: "block-editor",
      ondragover: (ev) => {
        if (!editorHasFiles(ev)) return;
        if (blockDrag?.dragging) return;
        ev.preventDefault();
        ev.dataTransfer.dropEffect = "copy";
        const y = ev.clientY;
        if (!editorFileDropLine) {
          editorFileDropLine = el("div", { class: "block-drop-line" });
          document.body.append(editorFileDropLine);
        }
        const idx = blockDropIndexAtY(y);
        const rows = [...document.querySelectorAll(".block-editor .block-row")];
        const next = rows[idx];
        const prev = rows[idx - 1];
        const lineY = next ? next.getBoundingClientRect().top : (prev ? prev.getBoundingClientRect().bottom : ev.currentTarget.getBoundingClientRect().top);
        const edRect = ev.currentTarget.getBoundingClientRect();
        editorFileDropLine.style.top = `${Math.round(lineY - 1)}px`;
        editorFileDropLine.style.left = `${Math.round(edRect.left)}px`;
        editorFileDropLine.style.width = `${Math.round(edRect.width)}px`;
        editorFileDropLine.dataset.index = String(idx);
      },
      ondragleave: (ev) => {
        if (ev.relatedTarget && ev.currentTarget.contains(ev.relatedTarget)) return;
        editorFileDropLine?.remove();
        editorFileDropLine = null;
      },
      ondrop: async (ev) => {
        if (!editorHasFiles(ev)) return;
        if (blockDrag?.dragging) return;
        ev.preventDefault();
        const idx = Number(editorFileDropLine?.dataset.index ?? blockDropIndexAtY(ev.clientY));
        editorFileDropLine?.remove();
        editorFileDropLine = null;
        const files = [...(ev.dataTransfer?.files || [])];
        if (!files.length) return;
        const blocks = editorBlocks();
        const prev = blocks[idx - 1];
        let placement = idx === 0 ? { beforeIndex: 0 } : (prev ? prev.__uid : null);
        for (const f of files) {
          await insertImageFromFile(f, placement);
          const list = editorBlocks();
          const insertedUid = typeof placement === "object"
            ? (list[placement.beforeIndex]?.__uid ?? null)
            : (() => { const at = placement != null ? list.findIndex((b) => String(b.__uid) === String(placement)) : -1; return at >= 0 ? list[at + 1]?.__uid ?? null : list[list.length - 1]?.__uid ?? null; })();
          if (insertedUid != null) placement = insertedUid;
        }
      },
    },
    ...renderBlocksForEditor(),
    el("div", {
      class: "block-add",
      onclick: () => {
        const data = blockEditorData();
        const nb = newBlock("paragraph", "");
        nb.__uid = data.__uid.next++;
        data.blocks.push(nb);
        blocksCommit();
        rerenderMain();
        focusBlock(nb.__uid, "end");
      },
    }, "+ New block"),
  );
  const ro = currentReadonly();
  const titleNode = el("div", { class: "view-title-row" },
    el("input", {
      class: "page-title view-title",
      type: "text",
      value: d.title || "",
      placeholder: "Untitled",
      readOnly: ro,
      onblur: (e) => {
        if (ro) return;
        const t = e.target.value;
        if (d.row && t.trim() === "") {
          // Row pages need a title: restore the previous one.
          showToast("The title cannot be empty");
          e.target.value = d.title || "";
          return;
        }
        saveTitle(sel.id, t);
      },
      onkeydown: (e) => {
        if (e.key === "Enter") { e.target.blur(); return; }
        if (e.key === "ArrowDown" && !ro) {
          // ArrowDown from the title moves into the first block: caret at the
          // start of a text block, or selects a non-text block (page-link).
          e.preventDefault();
          e.target.blur();
          const blocks = editorBlocks();
          applyBlockNav(blocks, moveBlock(blocks, -1, "down"));
        }
      },
    }),
    ro ? el("span", { class: "lock-badge", title: "Read-only" }, "🔒 Locked") : null,
  );
  const chrome = renderViewChrome(sel, {
    kind: "page", id: sel.id, data: d,
    fullWidth,
    hasCover: !!d.properties?.cover,
    titleNode,
    content: editor,
  });
  const view = viewOptionsOf(d, "page");
  // Dynamic width: a manual max-width (Layout → Max width…) or the default
  // narrow (920px) / full width toggle.
  const pageMaxW = containerMaxWidth("page", view, fullWidth);
  const pageMaxStyle = pageMaxW != null ? `max-width:${pageMaxW}px` : "max-width:none";
  // The TOC rail sits below the cover (so it starts under it) and sticks to
  // the top of the scroll viewport once the page scrolls past the cover.
  return el("main", { class: `main ${viewClasses(view).join(" ")}`.trim() },
    el("div", { class: "view-cover-slot" }, renderViewCoverSlot()),
    view.toc ? renderPageToc(editorBlocks()) : null,
    el("div", { class: "page-container", style: pageMaxStyle }, chrome),
  );
}

let tocState = null; // { cleanup }

/** Tear down the previous TOC scroll listener. */
function teardownPageToc() {
  if (!tocState) return;
  tocState.cleanup?.();
  tocState = null;
}

/**
 * Page table-of-contents rail: small lines when idle (one per heading, the
 * section in view highlighted), expanding to a card of heading titles on hover.
 * Returns null when the page has fewer than two headings.
 */
function renderPageToc(blocks) {
  teardownPageToc();
  const headings = extractHeadings(blocks);
  if (headings.length < 2) return null;
  // Each heading is ONE button that shows its title inside the collapsed card;
  // in idle state the card is collapsed into a tiny line (see CSS), so moving
  // the mouse in/out morphs the same elements between lines and the full TOC.
  const items = headings.map((h, i) =>
    el("button", {
      class: `toc-item toc-item-l${Math.min(4, Math.max(1, h.level))}`,
      "data-uid": String(h.uid),
      "data-index": String(i),
      title: h.text,
      onmousedown: (e) => {
        e.preventDefault(); e.stopPropagation();
        items.forEach((it, j) => it.classList.toggle("active", j === i));
        jumpToHeading(h.uid);
      },
    },
      el("span", { class: "toc-item-line" }),
      el("span", { class: "toc-item-text" }, h.text),
    ),
  );
  const card = el("div", { class: "toc-card" }, el("div", { class: "toc-card-inner" }, ...items));
  const wrap = el("div", { class: "page-toc" }, card);
  const lines = items;
  // Scrollspy: highlight the heading currently in view (throttled with rAF).
  const update = () => {
    const main = state.cardModal ? document.querySelector(".card-modal-body > main.main") : document.querySelector("main.main");
    if (!main || !wrap.isConnected) return;
    const rows = headings.map((h) => document.querySelector(`[data-block-uid="${h.uid}"]`));
    const mainTop = main.getBoundingClientRect().top;
    const threshold = main.clientHeight * 0.25;
    const tops = rows.map((r) => (r ? r.getBoundingClientRect().top - mainTop : Infinity));
    const idx = activeHeadingIndex(tops, threshold);
    lines.forEach((ln, i) => ln.classList.toggle("active", i === idx));
    items.forEach((it, i) => it.classList.toggle("active", i === idx));
  };
  let raf = 0;
  const onScroll = () => {
    if (raf) return;
    raf = requestAnimationFrame(() => { raf = 0; update(); });
  };
  // The TOC is appended into the new main after this function returns; attach
  // the listener on the next frame so the DOM is in place.
  requestAnimationFrame(() => {
    const m = state.cardModal ? document.querySelector(".card-modal-body > main.main") : document.querySelector("main.main");
    if (m) {
      m.addEventListener("scroll", onScroll, { passive: true });
      update();
      tocState = { cleanup: () => m.removeEventListener("scroll", onScroll) };
    }
  });
  return wrap;
}

function jumpToHeading(uid) {
  const row = document.querySelector(`[data-block-uid="${uid}"]`);
  const main = document.querySelector("main.main");
  if (!row || !main) return;
  // Scroll the block to a fixed offset from the top of the scroll viewport
  // (a bit below the top, like a scrollspy landing point).
  const OFFSET = 80;
  const mainRect = main.getBoundingClientRect();
  const rowRect = row.getBoundingClientRect();
  const top = main.scrollTop + (rowRect.top - mainRect.top) - OFFSET;
  main.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  // Ensure the block is active for keyboard flow.
  setActiveBlock(uid);
}

/** SVG chevron for the back/forward nav buttons. */
function chevronIcon(dir) {
  const span = el("span", { class: "nav-chevron" });
  span.innerHTML = dir === "left"
    ? '<svg viewBox="0 0 16 16" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="10,3 5,8 10,13"/></svg>'
    : '<svg viewBox="0 0 16 16" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6,3 11,8 6,13"/></svg>';
  return span;
}

// Hover popover for tab titles (shows the full title when the tab is clipped).
let tabTitlePop = null;
let tabTitlePopTimer = null;
function hideTabTitlePop() {
  clearTimeout(tabTitlePopTimer);
  tabTitlePop?.remove();
  tabTitlePop = null;
}
function showTabTitlePop(tabEl, text) {
  hideTabTitlePop();
  const titleEl = tabEl.querySelector(".tab-title");
  // Only show when the title is actually truncated (or the tab is icon-only).
  const truncated = !titleEl || titleEl.scrollWidth > titleEl.clientWidth + 1 || titleEl.clientWidth < 8;
  if (!truncated) return;
  tabTitlePopTimer = setTimeout(() => {
    const r = tabEl.getBoundingClientRect();
    const pop = el("div", { class: "tab-title-pop" }, text);
    document.body.append(pop);
    const pr = pop.getBoundingClientRect();
    let left = Math.min(r.left, window.innerWidth - pr.width - 8);
    left = Math.max(8, left);
    pop.style.left = `${left}px`;
    pop.style.top = `${r.bottom + 6}px`;
    tabTitlePop = pop;
  }, 350);
}

// ---- Tab drag reordering --------------------------------------------------
// Pointer-driven: press on a tab, move past a small threshold to start
// dragging, drop over a tab's left/right half to insert before/after.
let tabDrag = null; // { from, startX, active, lastTo }

function tabRects() {
  return [...document.querySelectorAll(".topstrip .tabbar .tab")].map((n) => {
    const r = n.getBoundingClientRect();
    return { left: r.left, right: r.right };
  });
}

function clearTabDropMarks() {
  for (const n of document.querySelectorAll(".topstrip .tabbar .tab")) n.classList.remove("tab-drop-before", "tab-drop-after");
}

function markTabDrop(to, from) {
  clearTabDropMarks();
  const tabs = [...document.querySelectorAll(".topstrip .tabbar .tab")];
  if (tabs.length === 0 || to < 0) return;
  // `to` is an index in the list WITHOUT the dragged tab; highlight the gap.
  // Show a line before the tab at `to` (or after the last tab if to == n-1).
  const without = tabs.filter((_, i) => i !== from);
  const before = without[to];
  if (before) before.classList.add("tab-drop-before");
  else if (tabs[tabs.length - 1]) tabs[tabs.length - 1].classList.add("tab-drop-after");
}

function startTabDrag(ev, i) {
  if (ev.button !== 0) return;
  tabDrag = { from: i, startX: ev.clientX, active: false, lastTo: i };
  const move = (e) => {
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
  const up = async (e) => {
    window.removeEventListener("mousemove", move);
    window.removeEventListener("mouseup", up);
    document.body.classList.remove("dragging-tab");
    clearTabDropMarks();
    const d = tabDrag;
    tabDrag = null;
    if (!d || !d.active) return; // plain click — let onclick handle it
    // Swallow the click that follows a drag (the tab is replaced by render(),
    // but a click can still land on the new element at the same position).
    const swallow = (ce) => { ce.stopPropagation(); ce.preventDefault(); };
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

function renderTopStrip() {
  const canBack = state.historyIndex > 0;
  const canForward = state.historyIndex < state.history.length - 1;
  const sidebarGlyph = { expanded: "◧", compact: "▥", hidden: "☰" }[state.sidebarMode] || "◧";
  const sidebarShortcut = formatShortcut("Shift+B", APP_PLATFORM);
  const sidebarTitle = {
    expanded: `Sidebar: expanded — switch to compact (${sidebarShortcut})`,
    compact: `Sidebar: compact — hide (${sidebarShortcut})`,
    hidden: `Sidebar: hidden — expand (${sidebarShortcut})`,
  }[state.sidebarMode] || `Toggle sidebar (${sidebarShortcut})`;
  return el(
    "div",
    { class: "topstrip" },
    el("div", { class: "strip-nav" },
      el("button", {
        class: "nav-btn sidebar-toggle",
        title: sidebarTitle,
        "aria-label": sidebarTitle,
        onclick: toggleSidebar,
      }, sidebarGlyph),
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
    ),
    el(
      "div",
      { class: "tabbar" },
      ...state.tabs.map((t, i) => {
        const elInfo = state.elements.find((e) => e.kind === t.kind && e.id === t.id);
        const iconEl = t.kind === "library"
          ? el("span", { class: "el-icon mi tab-icon sidebar-default-icon" }, "library_books")
          : elInfo ? renderIconEl(elInfo.icon, elInfo.icon_image, { className: "tab-icon", color: elInfo.icon_color }) : null;
        return el(
          "div",
          {
            class: `tab${i === state.activeTab ? " active" : ""}`, title: t.title || t.id, onclick: () => switchTab(i),
            onmouseenter: (e) => showTabTitlePop(e.currentTarget, t.title || t.id),
            onmouseleave: hideTabTitlePop,
            onmousedown: (e) => {
              if (e.button === 1) { e.preventDefault(); closeTab(i); return; }
              startTabDrag(e, i);
            },
          },
          iconEl || defaultTypeIcon(t.kind, "tab-icon-default"),
          el("span", { class: "tab-title" }, t.title || t.id),
          el("button", {
            class: "tab-close",
            title: "Close tab",
            onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); closeTab(i); },
          }, "×"),
        );
      }),
      el("button", {
        class: "tab-new-btn",
        title: "Open a page or database in a new tab",
        onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); openFuzzyFinder({ openInNewTab: true }); },
      }, "+"),
    ),
    renderAiToggleButton(),
  );
}

function renderMain(opts = {}) {
  return renderMainContent(opts);
}

function pageRepoPath(sel) {
  const rel = String(sel?.data?.path || "").replace(/\\/g, "/").replace(/^\/+/, "");
  if (!rel) return null;
  return rel.startsWith("docs/") ? rel : `docs/${rel}`;
}

function exitRevisionMode() {
  state.revision = null;
  render();
}

/** Enter Revision mode for the current page or database (Git workspaces only). */
async function openRevisionMode(kind, id) {
  if (!state.gitStatus || !state.gitStatus.repo) {
    showToast("Revision history is available in Git-hosted workspaces");
    return;
  }
  const sel = state.selection;
  if (!sel || sel.kind !== kind || sel.id !== id || !sel.data) return;
  const row = kind === "page" && sel.data?.row ? sel.data.row : null;
  const rev = {
    kind, id,
    path: kind === "page" ? pageRepoPath(sel) : null,
    tableId: row ? row.table_id : null,
    rowId: row ? row.row_id : null,
    loading: true, error: "", commits: [], selected: "", diff: "", diffLoading: false, diffError: "",
    content: "", contentError: "", previous: null, rowFields: null, rowPreviousFields: null, rowDeleted: false, rowDiff: "",
    viewTab: "diff", restoring: false, diffSeq: 0,
  };
  state.revision = rev;
  render();
  await loadRevisionCommits(rev);
}

async function loadRevisionCommits(rev) {
  try {
    let r = null;
    if (rev.kind === "page") {
      if (!rev.path) r = { ok: false, error: "This page has no saved file yet" };
      else if (rev.tableId && rev.rowId) r = await api.gitRowHistory?.(rev.path, rev.tableId, rev.rowId);
      else r = await api.gitFileHistory?.(rev.path);
    } else {
      r = await api.gitDatabaseHistory?.(rev.id);
    }
    if (state.revision !== rev) return;
    if (!r || !r.ok) {
      rev.loading = false;
      rev.error = (r && r.error) || "Could not load revision history";
      render();
      return;
    }
    rev.commits = Array.isArray(r.commits) ? r.commits : [];
    rev.loading = false;
    if (rev.commits.length) {
      rev.selected = rev.commits[0].hash;
      render();
      await loadRevisionDiff(rev, rev.selected);
    } else {
      render();
    }
  } catch (e) {
    if (state.revision !== rev) return;
    rev.loading = false;
    rev.error = String((e && e.message) || e);
    render();
  }
}

async function loadRevisionDiff(rev, hash) {
  if (state.revision !== rev) return;
  const seq = ++rev.diffSeq;
  rev.selected = hash;
  rev.diff = "";
  rev.diffError = "";
  rev.content = "";
  rev.contentError = "";
  rev.rowFields = null;
  rev.rowPreviousFields = null;
  rev.rowDeleted = false;
  rev.rowDiff = "";
  rev.diffLoading = true;
  render();
  try {
    const isRowPage = rev.kind === "page" && !!(rev.tableId && rev.rowId);
    const diffReq = rev.kind === "page"
      ? api.gitFileDiff?.(rev.path, hash)
      : api.gitDatabaseDiff?.(rev.id, hash);
    const contentReq = rev.kind === "page"
      ? api.gitFileAtCommit?.(rev.path, hash)
      : Promise.resolve(null);
    const rowReq = isRowPage ? api.gitRowAtCommit?.(rev.tableId, rev.rowId, hash) : Promise.resolve(null);
    const rowDiffReq = isRowPage ? api.gitRowDiff?.(rev.tableId, rev.rowId, hash) : Promise.resolve(null);
    const [r, c, row, rowDiff] = await Promise.all([diffReq, contentReq, rowReq, rowDiffReq]);
    if (state.revision !== rev || rev.diffSeq !== seq || rev.selected !== hash) return;
    rev.diffError = r && !r.ok ? ((r && r.error) || "Could not load changes for this commit") : "";
    rev.diff = r && r.ok ? String(r.diff || "") : "";
    rev.contentError = c && !c.ok ? ((c && c.error) || "Could not load this revision") : "";
    rev.content = c && c.ok ? String(c.content || "") : "";
    rev.previous = c && c.ok && c.previous != null ? String(c.previous) : null;
    rev.rowFields = row && row.ok ? (row.fields || {}) : null;
    rev.rowPreviousFields = row && row.ok && row.previous ? (row.previous.fields || {}) : null;
    rev.rowDeleted = !!(row && row.ok && row.deleted);
    rev.rowDiff = rowDiff && rowDiff.ok ? String(rowDiff.diff || "") : "";
    rev.diffLoading = false;
    render();
  } catch (e) {
    if (state.revision !== rev || rev.diffSeq !== seq) return;
    rev.diffLoading = false;
    rev.diffError = String((e && e.message) || e);
    render();
  }
}

function formatRevisionDate(iso) {
  const d = new Date(String(iso || ""));
  if (!Number.isFinite(d.getTime())) return String(iso || "");
  return d.toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

function renderRevisionDiff(text) {
  const lines = String(text || "").replace(/\n$/, "").split("\n");
  return el("pre", { class: "revision-diff", tabindex: "0" }, ...lines.map((line) => {
    let cls = "ctx";
    if (line.startsWith("diff --git ") || line.startsWith("index ") || line.startsWith("--- ") || line.startsWith("+++ ")) cls = "meta";
    else if (line.startsWith("@@")) cls = "hunk";
    else if (line.startsWith("+")) cls = "add";
    else if (line.startsWith("-")) cls = "del";
    return el("span", { class: `revision-diff-line ${cls}` }, line || " ");
  }));
}

async function restoreRevision(rev, commit) {
  if (rev.restoring) return;
  if (rev.kind !== "page" || !rev.path) return;
  if (currentReadonly()) { showToast("This page is read-only"); return; }
  const isRowPage = !!(rev.tableId && rev.rowId);
  const ok = await confirmDialog({
    title: "Restore this version?",
    message: `Replace the current page with the version from ${formatRevisionDate(commit.date)} by ${commit.author || commit.email || "Unknown author"}? Uncommitted changes to this page will be replaced.${isRowPage ? " This restores the page note and header only; database property values are not changed." : ""} You can Sync afterwards to save the restored version in Git.`,
  });
  if (!ok) return;
  rev.restoring = true;
  render();
  const r = await withGitBusy("restore", "Restoring page version", () => api.gitRestoreFile?.(rev.path, commit.hash));
  if (r === null) { rev.restoring = false; render(); return; }
  rev.restoring = false;
  if (!r || !r.ok) {
    showToast(`Could not restore version: ${(r && r.error) || "unknown error"}`);
    render();
    return;
  }
  state.revision = null;
  showToast("Version restored — review the page, then Sync to save it in Git");
  await reload();
}

function revisionInline(tag, attrs, text) {
  const node = el(tag, attrs || {});
  node.innerHTML = renderInlineHtml(text || "");
  return node;
}

function formatRevisionPropertyValue(entry, value) {
  if (value == null || value === "") return "—";
  if (typeof value === "boolean") return value ? "✓" : "—";
  if (Array.isArray(value)) return value.length ? value.join(", ") : "—";
  if (typeof value === "object") return JSON.stringify(value);
  if (entry && ["date", "created_time", "last_edited_time"].includes(entry.type)) {
    return formatDateRegional(String(value), state.meta.regional);
  }
  return String(value);
}

function sameRevisionValue(a, b) {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

function revisionRowPropertyChanges(sel, rev) {
  const defs = rowPropertyEntries(sel.data?.row_properties || []);
  const before = rev.rowPreviousFields || {};
  const after = rev.rowFields || {};
  const changes = [];
  for (const entry of defs) {
    if (entry.show === "hidden") continue;
    const prev = Object.prototype.hasOwnProperty.call(before, entry.name) ? before[entry.name] : null;
    const curr = Object.prototype.hasOwnProperty.call(after, entry.name) ? after[entry.name] : null;
    if (!sameRevisionValue(prev, curr)) {
      changes.push({
        label: entry.label || entry.name,
        before: formatRevisionPropertyValue(entry, prev),
        after: formatRevisionPropertyValue(entry, curr),
      });
    }
  }
  return changes;
}

function renderRevisionRowProperties(sel, rev) {
  if (!sel.data?.row || rev.rowFields == null) return null;
  const defs = rowPropertyEntries(sel.data.row_properties || []).filter((entry) => entry.show !== "hidden");
  if (!defs.length) return null;
  const before = rev.rowPreviousFields;
  const props = el("div", { class: "revision-doc-properties" });
  for (const entry of defs) {
    const hasValue = Object.prototype.hasOwnProperty.call(rev.rowFields, entry.name);
    const value = hasValue ? rev.rowFields[entry.name] : null;
    const prev = before && Object.prototype.hasOwnProperty.call(before, entry.name) ? before[entry.name] : null;
    const changed = before != null && !sameRevisionValue(prev, value);
    props.append(el("div", { class: `revision-doc-prop${changed ? " revision-block-changed" : ""}` },
      el("span", { class: "revision-doc-prop-label" }, entry.label || entry.name),
      el("span", { class: "revision-doc-prop-value" }, formatRevisionPropertyValue(entry, value)),
    ));
  }
  return props;
}

/** Read-only rendered page, as it looks in the app, for a selected revision.
 *  Blocks added/changed in this commit are softly highlighted. */
function renderRevisionDocument(sel, rev) {
  const model = revisionDocumentModel(rev.content || "", rev.previous ?? null);
  const pageTitle = model.meta.title || (sel.data && sel.data.title) || "Untitled";
  const page = el("article", { class: "revision-doc-page" });
  page.append(el("h1", { class: `revision-doc-title${model.titleChanged ? " revision-block-changed" : ""}` }, pageTitle));
  const rowProps = renderRevisionRowProperties(sel, rev);
  if (rowProps) page.append(rowProps);
  if (rev.rowDeleted) page.append(el("p", { class: "revision-doc-empty" }, "This row was deleted in this revision."));
  const blocks = model.blocks || [];
  if (!blocks.length) {
    page.append(el("p", { class: "revision-doc-empty" }, "This page was empty in this revision."));
    return el("div", { class: "revision-document", tabindex: "0" }, page);
  }
  blocks.forEach((b, i) => {
    const cls = `revision-bk revision-bk-${b.type}${b.changed ? " revision-block-changed" : ""}`;
    const depth = b.depth || 0;
    if (/^h[1-4]$/.test(b.type)) {
      page.append(revisionInline(b.type, { class: cls }, b.text));
    } else if (b.type === "paragraph") {
      page.append(revisionInline("p", { class: cls }, b.text));
    } else if (b.type === "quote") {
      page.append(el("blockquote", { class: cls }, revisionInline("p", {}, b.text)));
    } else if (b.type === "divider") {
      page.append(el("hr", { class: cls }));
    } else if (b.type === "bullet" || b.type === "numbered" || b.type === "todo") {
      let marker = "•";
      if (b.type === "todo") marker = b.checked ? "☑" : "☐";
      else if (b.type === "numbered") {
        let n = 1;
        for (let j = i - 1; j >= 0 && blocks[j].type === "numbered"; j--) {
          const d = blocks[j].depth || 0;
          if (d < depth) break;
          if (d === depth) n++;
        }
        marker = `${n}.`;
      }
      page.append(el("div", { class: cls, style: depth ? `--revision-indent:${depth * 22}px` : "" },
        el("span", { class: "revision-list-marker" }, marker),
        revisionInline("span", { class: "revision-list-text" }, b.text),
      ));
    } else if (b.type === "code") {
      const pre = el("pre", { class: `${cls} revision-doc-code` });
      const code = el("code");
      try { code.innerHTML = highlightCode(b.text || "", b.lang || ""); } catch { code.textContent = b.text || ""; }
      pre.append(code);
      page.append(pre);
    } else if (b.type === "image") {
      const info = parseImageLine(b.text || "");
      if (info) page.append(el("figure", { class: `${cls} revision-doc-image` }, el("img", { src: assetFileUrl(info.path), alt: info.alt || "" })));
    } else if (b.type === "pagelink") {
      const m = /^\[\[([^\]]+)\]\]$/.exec((b.text || "").trim());
      const target = m ? state.elements.find((e) => e.id === m[1]) : null;
      page.append(el("div", { class: `${cls} revision-doc-pagelink` },
        target ? (renderIconEl(target.icon, target.icon_image, { className: "pagelink-block-icon", color: target.icon_color }) || defaultTypeIcon(target.kind || "page", "pagelink-block-icon")) : null,
        el("span", {}, target?.title || m?.[1] || "Missing page"),
      ));
    } else if (b.type === "link") {
      const info = parseLinkLine(b.text || "");
      if (info) page.append(el("div", { class: `${cls} revision-doc-link` },
        el("a", { href: info.url, onclick: (e) => { e.preventDefault(); api.openExternal?.(info.url); } }, info.meta?.title || info.url)));
    } else if (b.type === "table") {
      page.append(el("pre", { class: `${cls} revision-doc-table` }, b.text || ""));
    } else {
      page.append(revisionInline("p", { class: cls }, b.text || ""));
    }
  });
  return el("div", { class: "revision-document", tabindex: "0" }, page);
}

function renderRevisionView(sel) {
  const rev = state.revision;
  const isPage = rev.kind === "page";
  const title = isPage ? (sel.data?.title || "Untitled") : (sel.data?.name || "Untitled database");
  const header = el("div", { class: "revision-head" },
    el("div", {},
      el("h1", { class: "revision-title" }, isPage ? "Revision history" : "Database history"),
      el("p", { class: "revision-sub" }, `${title} · commits from this workspace's Git history`),
    ),
    el("button", { class: "small-btn", type: "button", onclick: exitRevisionMode }, `Back to ${isPage ? "page" : "database"}`),
  );
  let body;
  if (rev.loading) {
    body = el("div", { class: "revision-state" }, el("span", { class: "git-spinner", "aria-hidden": "true" }), "Loading history…");
  } else if (rev.error) {
    body = el("div", { class: "revision-state error" },
      el("span", {}, rev.error),
      el("button", { class: "small-btn", type: "button", onclick: () => { rev.loading = true; rev.error = ""; render(); loadRevisionCommits(rev); } }, "Try again"),
    );
  } else if (!rev.commits.length) {
    body = el("div", { class: "revision-state" }, isPage
      ? "No commits have changed this page yet. Save and Sync it first, then come back to see its history."
      : "No commits have changed this database yet.");
  } else {
    const selected = rev.commits.find((c) => c.hash === rev.selected) || null;
    const listEl = el("div", { class: "revision-list", role: "listbox", "aria-label": "Revision history" },
      ...rev.commits.map((c) => {
        const active = c.hash === rev.selected;
        return el("button", {
          class: `revision-item${active ? " active" : ""}`, type: "button", role: "option", "aria-selected": active ? "true" : "false",
          onclick: () => { if (!active) loadRevisionDiff(rev, c.hash); },
        },
          el("div", { class: "revision-item-top" },
            el("span", { class: "revision-subject" }, c.subject || "(no message)"),
            el("span", { class: "revision-hash" }, String(c.hash || "").slice(0, 7)),
          ),
          el("div", { class: "revision-meta" }, `${c.author || c.email || "Unknown author"} · ${formatRevisionDate(c.date)}`),
        );
      }),
    );
    const detail = el("div", { class: "revision-detail" });
    if (selected) {
      const isRowPage = isPage && !!(rev.tableId && rev.rowId);
      const canRestore = isPage && (!isRowPage || selected.pageChanged !== false);
      const restoreBtn = canRestore ? el("button", {
        class: "welcome-btn primary revision-restore-btn", type: "button",
        disabled: rev.restoring || currentReadonly() ? "" : null,
        title: currentReadonly() ? "This page is read-only"
          : isRowPage ? "Restore this page note/header version (database property values are not changed)"
          : "Replace the current page with this version",
        onclick: () => restoreRevision(rev, selected),
      }, rev.restoring ? "Restoring…" : "Restore this version") : null;
      const tabs = isPage ? el("div", { class: "revision-tabs", role: "tablist", "aria-label": "Revision view" },
        ...["document", "diff"].map((tab) => el("button", {
          class: `revision-tab${rev.viewTab === tab ? " active" : ""}`, type: "button", role: "tab",
          "aria-selected": rev.viewTab === tab ? "true" : "false",
          onclick: () => { if (rev.viewTab !== tab) { rev.viewTab = tab; render(); } },
        }, tab === "document" ? "Document" : "Changes")),
      ) : null;
      let viewBody;
      if (rev.diffLoading) {
        viewBody = el("div", { class: "revision-state" }, el("span", { class: "git-spinner", "aria-hidden": "true" }),
          isPage && rev.viewTab === "document" ? "Loading document…" : "Loading changes…");
      } else if (isPage && rev.viewTab === "document") {
        viewBody = rev.contentError
          ? el("div", { class: "revision-state error" }, rev.contentError)
          : renderRevisionDocument(sel, rev);
      } else if (isRowPage) {
        const wrap = el("div", { class: "revision-diff-view" });
        if (rev.diffError) wrap.append(el("div", { class: "revision-state error" }, rev.diffError));
        const rowChanges = rev.rowFields != null ? revisionRowPropertyChanges(sel, rev) : [];
        if (rowChanges.length) {
          wrap.append(el("div", { class: "revision-row-changes" },
            el("div", { class: "revision-row-changes-title" }, "Row properties"),
            ...rowChanges.map((ch) => el("div", { class: "revision-row-change" },
              el("span", { class: "revision-row-change-label" }, ch.label),
              el("span", { class: "revision-row-change-before" }, ch.before),
              el("span", { class: "revision-row-change-arrow" }, "→"),
              el("span", { class: "revision-row-change-after" }, ch.after),
            )),
          ));
        }
        if (rev.diff.trim()) {
          wrap.append(el("div", { class: "revision-row-changes-title" }, "Page changes"), renderRevisionDiff(rev.diff));
        }
        if (rev.rowDiff.trim()) {
          wrap.append(el("details", { class: "revision-raw-details" },
            el("summary", {}, "Database change details"),
            renderRevisionDiff(rev.rowDiff),
          ));
        }
        if (!wrap.childNodes.length) wrap.append(el("div", { class: "revision-state" }, "No changes to show for this commit."));
        viewBody = wrap;
      } else {
        viewBody = rev.diffError
          ? el("div", { class: "revision-state error" }, rev.diffError)
          : rev.diff.trim() ? renderRevisionDiff(rev.diff)
          : el("div", { class: "revision-state" }, "No textual changes to show for this commit.");
      }
      detail.append(
        el("div", { class: "revision-detail-head" },
          el("div", {},
            el("div", { class: "revision-detail-subject" }, selected.subject || "(no message)"),
            el("div", { class: "revision-detail-meta" }, `${selected.author || selected.email || "Unknown author"} · ${formatRevisionDate(selected.date)} · ${String(selected.hash || "").slice(0, 10)}`),
          ),
          restoreBtn,
        ),
        !isPage ? el("div", { class: "form-hint revision-readonly-note" }, "Database history is read-only: Baseless keeps database changes as a continuing history rather than saved snapshots, so a whole database cannot be restored from an old commit. Open a row's page to restore its notes.") : null,
        tabs,
        viewBody,
      );
    } else {
      detail.append(el("div", { class: "revision-state" }, "Select a commit to see its changes."));
    }
    body = el("div", { class: "revision-layout" }, listEl, detail);
  }
  return el("main", { class: "main revision-main" }, el("div", { class: "revision-wrap" }, header, body));
}

function renderMainContent(opts = {}) {
  const sel = state.selection;

  if ((sel.kind === "page" || sel.kind === "database") && sel.data && !sel.error
    && state.revision && state.revision.kind === sel.kind && state.revision.id === sel.id) {
    return renderRevisionView(sel);
  }

  if (sel.kind === "page") {
    if (sel.error) return el("main", { class: "main" }, el("div", { class: "error" }, sel.error));
    const d = sel.data;
    if (!d) return el("main", { class: "main" }, el("div", { class: "placeholder" }, "Loading…"));
    blockEditorData();
    return renderPageEditor(d, sel);
  }

  if (sel.kind === "database") {
    if (sel.error) return el("main", { class: "main" }, el("div", { class: "error" }, sel.error));
    const d = sel.data;
    if (!d) return el("main", { class: "main" }, el("div", { class: "placeholder" }, "Loading…"));
    const sidEl = state.elements.find((e) => e.kind === "database" && e.id === sel.id);
    const dbData = { ...d, favorite: !!sidEl?.favorite, cover: d.cover ?? sidEl?.cover ?? null, cover_pos: d.cover_pos ?? sidEl?.cover_pos ?? null };
    const viewKey = sel.inlineKey || sel.id;
    const dbMain = renderEditableTable(viewKey, d);
    const viewTabs = renderDbViewTabs(viewKey, d);
    const topTabs = viewTabs && viewTabs.classList.contains("top");
    const content = topTabs
      ? el("div", { class: "view-content db-with-views top" },
          el("div", { class: "db-top-tabs" }, viewTabs),
          el("div", { class: "db-main-col" }, dbMain),
        )
      : el("div", { class: `view-content db-with-views${viewTabs ? " has-left-tabs" : ""}` },
          viewTabs,
          el("div", { class: "db-main-col" }, dbMain),
        );
    const dbRo = currentReadonly();
    const titleNode = el("div", { class: "view-title-row" },
      dbRo
        ? el("h1", { class: "view-title" }, d.name || "Untitled database")
        : el("input", {
            class: "page-title view-title db-title-input",
            type: "text",
            value: d.name || "",
            placeholder: "Untitled database",
            "aria-label": "Database name",
            onblur: async (e) => {
              const name = e.target.value.trim();
              if (!name) {
                // Database names are required: restore the previous one.
                e.target.value = d.name || "";
                return;
              }
              if (name === (d.name || "")) return;
              await renameDatabase(sel.id, name);
            },
            onkeydown: (e) => {
              if (e.key === "Enter") { e.preventDefault(); e.target.blur(); }
              if (e.key === "Escape") { e.preventDefault(); e.target.value = d.name || ""; e.target.blur(); }
            },
          }),
      dbRo ? el("span", { class: "lock-badge", title: "Read-only" }, "🔒 Locked") : null,
    );
    const chrome = renderViewChrome(sel, {
      kind: "database", id: sel.id, data: dbData,
      fullWidth: false,
      hasCover: !!dbData.cover,
      titleNode,
      content,
    });
    const dbView = viewOptionsOf(d, "database");
    return el("main", { class: `main ${viewClasses(dbView).join(" ")}`.trim() },
      el("div", { class: "view-cover-slot" }, renderViewCoverSlot()),
      el("div", { class: "page-container", style: "max-width:none" }, chrome),
    );
  }

  if (sel.kind === "query") {
    return el(
      "main",
      { class: "main" },
      el("div", { class: "topbar" }, el("h1", {}, "SQL console"), el("span", { class: "sub" }, "Read-only queries over the materialized index")),
      el(
        "div",
        { class: "toolbar" },
        el("input", {
          type: "text",
          value: state.queryText,
          placeholder: "SELECT id, title FROM doc_ref WHERE active = 1",
          oninput: (e) => (state.queryText = e.target.value),
          onkeydown: (e) => {
            if (e.key === "Enter") runQuery();
          },
        }),
        el("button", { onclick: runQuery }, "Run"),
      ),
      state.queryError ? el("div", { class: "error" }, state.queryError) : null,
      state.queryResult ? renderTable(state.queryResult.columns, state.queryResult.rows) : el("div", { class: "placeholder" }, "Results appear here."),
    );
  }

  if (sel.kind === "library") {
    return renderLibraryView();
  }

  if (sel.kind === "workspace") {
    return renderWorkspaceView();
  }

  if (sel.kind === "settings") {
    return renderSettingsView();
  }

  if (sel.kind === "credits") {
    return renderCreditsView();
  }

  return renderWelcomeView();
}

/** Choose a workspace folder, then reload the app with it. */
async function chooseWorkspaceFolder() {
  const res = await api.chooseWorkspace?.();
  if (!res || !res.root) return;
  await applyWorkspaceInfo(res);
}


// ---- Git workspace hosting / sync ---------------------------------------
async function gitOpError(r, fallback = "Git operation failed") {
  if (!r) { showToast(fallback); return false; }
  if (r.conflicted) {
    showToast(r.error || "Merge stopped with conflicts — resolve them to continue");
    await openGitConflictResolver();
    return false;
  }
  if (r.ok === false) { showToast(r.error || fallback); return false; }
  return true;
}

async function finishGitChange(r, { reloadWorkspace = true, fallback = "Git operation failed" } = {}) {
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
function openGitSetupDialog({ title = "Git hosting", mode = "enable", status = null } = {}) {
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
    };
    if (!opts.remoteUrl) { error.textContent = "Remote URL is required."; remoteInput.focus(); return; }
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
    mode === "enable" ? el("p", { class: "form-hint" }, "Creates a Git repository in this workspace on branch main, adds .gitignore/.gitattributes, commits the current files and pushes to the remote.") : null,
    destRow,
    el("label", { class: "form-label" }, "Remote URL", remoteInput),
    el("label", { class: "form-label" }, "Branch", branchInput),
    el("label", { class: "form-label" }, "Authentication", authSel),
    el("div", { class: "form-hint" }, "Private repositories need credentials: over HTTPS configure a Git credential helper (for GitHub CLI run `gh auth setup-git`); over SSH register your key with the hosting account or choose a key file below."),
    keyRow,
    mode === "clone" ? null : autoCheckRow,
    error,
    el("div", { class: "form-actions" },
      el("button", { class: "small-btn", type: "button", onclick: close }, "Cancel"),
      submitBtn,
    ),
  );
  overlay.append(dialog);
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(); });
  document.body.append(overlay);
  remoteInput.focus();
}

function chooseGitBranchDialog({ title, branches, current = "", allowRemote = true }) {
  return new Promise((resolve) => {
    const overlay = el("div", { class: "confirm-overlay" });
    const close = (v) => { overlay.remove(); resolve(v); };
    const options = [];
    for (const b of branches.local || []) if (b !== current) options.push({ value: b, label: b });
    if (allowRemote) for (const b of branches.remote || []) if (b !== current) options.push({ value: b, label: `${b} (remote)` });
    const sel = el("select", { class: "form-input settings-select" },
      ...options.map((o) => el("option", { value: o.value }, o.label)));
    const dialog = el("div", { class: "confirm-dialog" },
      el("h3", {}, title),
      options.length ? el("label", { class: "form-label" }, "Branch", sel) : el("p", { class: "form-hint" }, "No other branches found."),
      el("div", { class: "form-actions" },
        el("button", { class: "small-btn", onclick: () => close(null) }, "Cancel"),
        options.length ? el("button", { class: "small-btn primary", onclick: () => close(sel.value) }, "Continue") : null,
      ),
    );
    overlay.append(dialog);
    overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(null); });
    document.body.append(overlay);
  });
}

function openGitManualConflictDialog(conflict, onResolved) {
  const overlay = el("div", { class: "confirm-overlay git-manual-overlay" });
  const close = () => overlay.remove();
  const area = el("textarea", { class: "form-input git-conflict-editor", rows: "16", spellcheck: "false" }, conflict.local ?? conflict.remote ?? "");
  const error = el("div", { class: "form-warning", role: "alert" });
  const save = async () => {
    error.textContent = "";
    let r = null;
    try { r = await api.gitResolveConflict?.({ path: conflict.path, resolution: "manual", content: area.value }); }
    catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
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
function renderConflictSectionPreview(c) {
  if (c.binary) {
    return el("div", { class: "form-hint" }, "Binary file — choose local or remote, or keep both as a conflict copy.");
  }
  const sections = conflictChunks(threeWayMerge({ base: c.base ?? "", local: c.local ?? "", remote: c.remote ?? "" }));
  if (!sections.length) {
    return el("div", { class: "form-hint" }, "No overlapping line changes — the merge editor can auto-merge this file.");
  }
  const side = (name, text) => el("div", { class: `git-conflict-section-side ${name.toLowerCase()}` },
    el("div", { class: "git-conflict-side" }, name),
    el("pre", {}, text === "" ? "(empty)" : text),
  );
  return el("div", { class: "git-conflict-sections" },
    el("div", { class: "git-conflict-sections-title" }, `${sections.length} conflicting section${sections.length === 1 ? "" : "s"} — only the overlapping lines are shown`),
    ...sections.map((sec, idx) => el("div", { class: "git-conflict-section" },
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
function openGitMergeEditorDialog(conflict, onResolved) {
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
      const unresolved = sections.filter((c) => !choices.has(c.id)).length;
      statusEl.textContent = unresolved
        ? `${unresolved} conflict section${unresolved === 1 ? "" : "s"} still need a choice — select a side below, or edit the markers out of the result.`
        : "The result still contains conflict markers — edit them before saving.";
    } else {
      statusEl.textContent = "Ready to save — choose another side below to rebuild the result, or edit it directly.";
    }
    saveBtn.disabled = markers;
  };
  const drawSections = () => {
    hunkList.replaceChildren(...sections.map((c, idx) => {
      const chosen = choices.get(c.id);
      const side = (name, text) => el("div", {},
        el("div", { class: "git-conflict-side" }, name),
        el("pre", {}, text === "" ? "(empty)" : text),
      );
      const btn = (choice, label) => el("button", {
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
    catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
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
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(); });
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
  const draw = (items) => {
    conflicts = items;
    const afterResolved = async (r) => {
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
    list.replaceChildren(...items.map((c) => {
      const preview = renderConflictSectionPreview(c);
      const resolve = async (resolution, content) => {
        let r = null;
        try { r = await api.gitResolveConflict?.({ path: c.path, resolution, content }); }
        catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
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
    try { r = await api.gitAbortMerge?.(); } catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
    if (!r || !r.ok) { showToast((r && r.error) || "Could not abort merge"); return; }
    closeAll();
    showToast("Merge aborted");
    await reload();
    render();
  };
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) closeAll(); });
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

const GIT_BUSY_LABELS = {
  sync: "Syncing with Git", pull: "Pulling from Git", push: "Pushing from Git",
  test: "Testing Git connection", merge: "Merging branch", checkout: "Switching branch",
  create: "Creating branch", abort: "Aborting merge", init: "Enabling Git hosting",
  clone: "Cloning repository", configure: "Saving Git settings",
};

/** Keep the compact bottom progress bar's visibility and label in sync. */
function syncGitProgressDock(dock) {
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
  const reloadBtn = document.querySelector(".workspace-reload-btn");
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
  for (const btn of document.querySelectorAll(".git-action-btn")) btn.disabled = busy;
}

function setGitBusy(kind, label = "") {
  state.gitBusy = kind || "";
  state.gitBusyLabel = kind ? (label || GIT_BUSY_LABELS[kind] || "Git operation") : "";
  updateGitBusyDom();
}

/** Run one slow Git operation at a time, keeping the spinner state until it settles. */
async function withGitBusy(kind, label, fn) {
  if (state.gitBusy) {
    showToast(`${state.gitBusyLabel} is already running…`);
    return null;
  }
  setGitBusy(kind, label);
  try {
    return await fn();
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  } finally {
    setGitBusy("");
  }
}

async function triggerGitSync(kind) {
  if (!state.gitStatus || !state.gitStatus.repo) {
    showToast("This workspace is not connected to Git");
    return;
  }
  if (state.gitBusy) {
    showToast(`${state.gitBusyLabel} is already running…`);
    return;
  }
  const label = GIT_BUSY_LABELS[kind] || "Git operation";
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
  if (ok) showToast(kind === "pull" ? "Pulled from Git" : kind === "push" ? "Pushed to Git" : "Synced with Git");
}

/** Render the Git hosting card in the Workspace view, refreshing from disk. */
async function drawGitHostingCard(host) {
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
      el("p", { class: "welcome-p" }, "This workspace is stored only in this folder. Enable Git hosting to sync it with a remote repository over HTTPS or SSH."),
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
  const syncBits = [
    st.dirty ? `${st.changedCount || 0} uncommitted change${(st.changedCount || 0) === 1 ? "" : "s"}` : "Clean working tree",
    st.ahead ? `${st.ahead} ahead` : null,
    st.behind ? `${st.behind} behind` : null,
    conflictCount ? `${conflictCount} conflict${conflictCount === 1 ? "" : "s"}` : null,
  ].filter(Boolean);
  const run = async (fn) => { try { await fn(); } catch (e) { showToast(String((e && e.message) || e)); } };
  card.append(
    el("h2", { class: "welcome-h2" }, "Git hosting"),
    el("div", { class: `git-activity${state.gitBusy ? "" : " idle"}`, role: "status", "aria-live": "polite" },
      el("span", { class: "git-spinner", "aria-hidden": "true" }),
      el("span", { class: "git-activity-label" }, state.gitBusy ? `${state.gitBusyLabel}…` : ""),
    ),
    el("div", { class: "git-status-grid" },
      el("div", {}, el("span", { class: "git-status-label" }, "Repository"), el("span", { class: "git-status-value" }, st.remoteUrl || "(no remote configured)")),
      el("div", {}, el("span", { class: "git-status-label" }, "Branch"), el("span", { class: "git-status-value" }, st.branch || "—")),
      el("div", {}, el("span", { class: "git-status-label" }, "Auth"), el("span", { class: "git-status-value" }, st.auth === "ssh" ? `SSH${st.sshKeyPath ? ` · ${st.sshKeyPath}` : ""}` : st.auth === "https" ? "HTTPS (system Git credentials)" : "Auto")),
      el("div", {}, el("span", { class: "git-status-label" }, "Sync"), el("span", { class: `git-status-value${conflictCount ? " danger" : ""}` }, syncBits.join(" · "))),
      el("div", {}, el("span", { class: "git-status-label" }, "Online check"), el("span", { class: "git-status-value" }, st.autoCheckMinutes === 0 ? "Manual only" : `Every ${st.autoCheckMinutes || 5} min`)),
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
      el("button", { class: "welcome-btn primary git-action-btn", type: "button", disabled: state.gitBusy ? "" : null, title: `Sync with Git (${gitShortcutLabel("sync", APP_PLATFORM)})`, onclick: () => run(() => triggerGitSync("sync")) }, "Sync"),
      el("button", { class: "welcome-btn git-action-btn", type: "button", disabled: state.gitBusy ? "" : null, title: `Pull from Git (${gitShortcutLabel("pull", APP_PLATFORM)})`, onclick: () => run(() => triggerGitSync("pull")) }, "Pull"),
      el("button", { class: "welcome-btn git-action-btn", type: "button", disabled: state.gitBusy ? "" : null, title: `Push to Git (${gitShortcutLabel("push", APP_PLATFORM)})`, onclick: () => run(() => triggerGitSync("push")) }, "Push"),
      el("button", { class: "welcome-btn git-action-btn", type: "button", disabled: state.gitBusy ? "" : null, onclick: () => run(() => triggerGitSync("test")) }, "Test connection"),
    ),
    el("div", { class: "form-hint git-shortcuts-hint" },
      `Shortcuts: Sync ${gitShortcutLabel("sync", APP_PLATFORM)} · Pull ${gitShortcutLabel("pull", APP_PLATFORM)} · Push ${gitShortcutLabel("push", APP_PLATFORM)}`),
    el("div", { class: "welcome-actions" },
      el("button", { class: "welcome-btn git-action-btn", type: "button", disabled: state.gitBusy ? "" : null, onclick: async () => {
        const br = await api.gitBranches?.();
        if (!br || !br.ok) { showToast((br && br.error) || "Could not list branches"); return; }
        const picked = await chooseGitBranchDialog({ title: "Switch branch", branches: br.branches, current: br.branches.current });
        if (!picked) return;
        const r = await withGitBusy("checkout", `${GIT_BUSY_LABELS.checkout} to ${picked}`, () => api.gitCheckoutBranch?.(picked));
        if (r && await finishGitChange(r, { reloadWorkspace: true, fallback: "Switch branch failed" })) showToast(`Switched to ${picked}`);
      } }, "Switch branch…"),
      el("button", { class: "welcome-btn git-action-btn", type: "button", disabled: state.gitBusy ? "" : null, onclick: async () => {
        const name = await promptText("New branch", "Branch name (from current branch)", "");
        if (name === null || !name.trim()) return;
        const r = await withGitBusy("create", `${GIT_BUSY_LABELS.create} ${name.trim()}`, () => api.gitCreateBranch?.(name.trim()));
        if (r && await finishGitChange(r, { reloadWorkspace: false, fallback: "Create branch failed" })) showToast(`On branch ${name.trim()}`);
      } }, "New branch…"),
      el("button", { class: "welcome-btn git-action-btn", type: "button", disabled: state.gitBusy ? "" : null, onclick: async () => {
        const br = await api.gitBranches?.();
        if (!br || !br.ok) { showToast((br && br.error) || "Could not list branches"); return; }
        const picked = await chooseGitBranchDialog({ title: "Merge branch into current", branches: br.branches, current: br.branches.current });
        if (!picked) return;
        const r = await withGitBusy("merge", `${GIT_BUSY_LABELS.merge} ${picked}`, () => api.gitMergeBranch?.(picked));
        if (r && await finishGitChange(r, { reloadWorkspace: true, fallback: "Merge failed" })) showToast(`Merged ${picked}`);
      } }, "Merge branch…"),
      el("button", { class: "welcome-btn git-action-btn", type: "button", disabled: state.gitBusy ? "" : null, onclick: () => openGitSetupDialog({ mode: "settings", status: st }) }, "Remote & auth…"),
    ),
    el("div", { class: "form-hint git-privacy-hint" }, "Reminder: this Git repository might not be private and large files bloat history. Check repository visibility and avoid syncing large binaries."),
  );
  host.replaceChildren(card);
}

/** Workspace view (workspace menu → Workspace): current workspace (name, icon,
 *  read-only, folder, switch/new) and the other previously opened workspaces. */
function renderWorkspaceView() {
  const docs = isBundledDocs();
  const ro = workspaceReadonly();
  const meta = state.meta;
  // ---- Current workspace ---------------------------------------------------
  const nameInput = docs ? null : el("input", {
    class: "form-input settings-name-input", type: "text",
    value: displayWorkspaceName(meta, state.root), placeholder: "Workspace name",
  });
  const wsIconBtn = docs || ro ? null : el("button", {
    class: "workspace-icon-btn settings-icon-btn workspace-view-icon icon-picker-anchor",
    title: meta.icon || meta.iconImage ? "Change workspace icon" : "Add workspace icon",
    onmousedown: (e) => { e.preventDefault(); openIconPicker("workspace", null, e.currentTarget); },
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
    onchange: async (e) => {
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
  const currentCard = el("section", { class: "welcome-card" },
    el("h2", { class: "welcome-h2" }, docs ? "Documentation" : "Current workspace"),
    docs ? el("p", { class: "welcome-p" }, "This is the bundled documentation. It is read-only and follows the app version; it cannot be renamed or edited.") : null,
    editRow,
    roToggle ? el("label", { class: "settings-check" }, roToggle, el("span", {}, "Read-only (blocks all edits in this workspace)")) : null,
    el("p", { class: "welcome-p" }, "Your pages and databases are saved in this folder, so copying the folder copies everything."),
    el("div", { class: "welcome-path" }, state.root || "—"),
    el("div", { class: "welcome-actions" },
      el("button", { class: "welcome-btn primary", onclick: chooseWorkspaceFolder }, "Choose folder…"),
      docs ? null : el("button", { class: "welcome-btn", onclick: createNew }, "New workspace…"),
      el("button", { class: "welcome-btn", onclick: immediateOpenDocs }, "Documentation"),
    ),
  );

  // ---- Other workspaces (previously opened) ---------------------------------
  const recentsHost = el("div", { class: "switch-list workspace-recents" }, el("div", { class: "switch-empty" }, "Loading…"));
  const drawRecents = async () => {
    const recents = (await api.recentWorkspaces?.()) || [];
    const current = recents.find((r) => r.root === state.root);
    const others = recents.filter((r) => r.root !== state.root);
    const rowFor = (r) => {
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
          onclick: async (e) => {
            e.stopPropagation();
            const res = await api.revealWorkspace?.(r.root);
            if (res && res.ok === false) showToast(`Could not open location: ${res.error || "unavailable"}`);
          },
        }, "folder_open"),
        isCurrent ? null : el("button", { class: "switch-remove", title: "Remove from recents", onclick: async (e) => {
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
  const otherCard = el("section", { class: "welcome-card workspace-others-card" },
    el("h2", { class: "welcome-h2" }, "Workspaces"),
    el("p", { class: "welcome-p" }, "Previously opened workspaces on this computer — click one to open it."),
    recentsHost,
    el("div", { class: "welcome-actions" },
      el("button", { class: "welcome-btn", onclick: chooseWorkspaceFolder }, "Choose folder…"),
      el("button", { class: "welcome-btn", onclick: createNew }, "New workspace…"),
    ),
  );

  return el("main", { class: "main" },
    el("div", { class: "page-container narrow" },
      el("div", { class: "welcome workspace-view" },
        el("div", { class: "welcome-head" },
          el("div", { class: "welcome-logo" }, brandSvg()),
          el("div", {},
            el("h1", { class: "welcome-title" }, "Workspace"),
            el("p", { class: "welcome-sub" }, docs ? "Bundled read-only documentation workspace." : "This workspace and the other workspaces you have opened."),
          ),
        ),
        currentCard,
        docs ? null : hostingHost,
        otherCard,
      ),
    ),
  );
}

/** Open the bundled documentation workspace (from the workspace view). */
async function immediateOpenDocs() {
  const info = await api.openDocumentation?.();
  if (info && info.root) await applyWorkspaceInfo(info);
}

/** Settings view (reached from the welcome page). */
function renderSettingsView() {
  const docs = isBundledDocs();
  const ro = workspaceReadonly();
  const meta = state.meta;
  const tabs = settingsTabs(docs);
  if (!tabs.some(([id]) => id === state.settingsTab)) state.settingsTab = tabs[0][0];
  const active = state.settingsTab;

  // ---- Maintenance: stats + optimize + search index --------------------------
  const statsHost = el("div", { class: "settings-stats" }, el("div", { class: "switch-empty" }, "Loading stats…"));
  api.workspaceStats?.().then((s) => {
    if (!s) return;
    const fmtBytes = (n) => {
      n = Number(n) || 0;
      if (n < 1024) return `${n} B`;
      if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
      return `${(n / (1024 * 1024)).toFixed(1)} MB`;
    };
    const rows = [
      ["Pages", String(s.pages)], ["Databases", String(s.databases)], ["Columns", String(s.columns)], ["Rows", String(s.rows)],
      ["Assets", `${s.assets} (${fmtBytes(s.asset_bytes)})`], ["Attachments", `${s.attachments} (${fmtBytes(s.attachment_bytes)})`],
      ["Log segments", `${s.log_segments} (${fmtBytes(s.log_bytes)})`], ["Node id", String(s.node_id || "—")], ["Last ingest", String(s.last_ingest || "never")],
    ];
    statsHost.replaceChildren(...rows.map(([k, v]) => el("div", { class: "settings-stat-row" },
      el("span", { class: "settings-stat-k" }, k), el("span", { class: "settings-stat-v" }, v))));
  }).catch(() => { statsHost.replaceChildren(el("div", { class: "switch-empty" }, "Stats unavailable")); });

  const fmtBytes = (n) => {
    n = Number(n) || 0;
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  };
  // Maintenance result panel: shows what ran and how much it helped.
  const maintenanceStatus = el("div", { class: "settings-maint-status" });
  const fmtDelta = (saved, before) => {
    if (!(before > 0) || !(saved > 0)) return "no change";
    const pct = Math.round((saved / before) * 1000) / 10;
    return `−${fmtBytes(saved)} (${pct}% smaller)`;
  };
  const statTile = (label, value, sub = null, tone = "") => el("div", { class: `maint-tile${tone ? " " + tone : ""}` },
    el("span", { class: "maint-tile-label" }, label),
    el("span", { class: "maint-tile-value" }, value),
    sub ? el("span", { class: "maint-tile-sub" }, sub) : null,
  );
  const showResult = (kind, res) => {
    let title, subtitle, tiles;
    if (kind === "optimize") {
      const saved = Number(res.saved_bytes) || 0;
      const before = Number(res.before_bytes) || 0;
      const pct = before > 0 ? Math.round((saved / before) * 1000) / 10 : 0;
      title = saved > 0 ? "Database optimized — index compacted" : "Database optimized — index already compact";
      subtitle = `Tidied the local search cache in ${res.elapsed_ms ?? 0} ms.`;
      tiles = [
        statTile("Size before", fmtBytes(before), null),
        statTile("Size after", fmtBytes(res.after_bytes), null),
        statTile("Saved", saved > 0 ? `−${fmtBytes(saved)}` : "0 B", saved > 0 ? `${pct}% smaller` : "nothing to reclaim", saved > 0 ? "good" : ""),
        statTile("Pages", `${res.pages_before ?? "—"} → ${res.pages_after ?? "—"}`, `${res.page_size ?? "—"} B/page`),
        statTile("Analyzed tables", String(res.analyzed_tables ?? 0), "query planner stats"),
        statTile("Time", `${res.elapsed_ms ?? 0} ms`, null),
      ];
    } else {
      title = "Search index rebuilt";
      subtitle = "Re-read every page and database into the search cache (search_docs).";
      tiles = [
        statTile("Entries indexed", String(res.indexed ?? 0), null, "good"),
        statTile("Pages", String(res.pages ?? 0), "incl. row pages"),
        statTile("Databases", String(res.databases ?? 0), null),
        statTile("Text indexed", res.text_chars != null ? `${Number(res.text_chars).toLocaleString()} chars` : "—", null),
        statTile("Time", `${res.elapsed_ms ?? 0} ms`, null),
      ];
    }
    maintenanceStatus.replaceChildren(el("div", { class: "maint-result" },
      el("div", { class: "maint-result-head" },
        el("span", { class: "maint-result-icon mi" }, kind === "optimize" ? "bolt" : "manage_search"),
        el("div", {},
          el("div", { class: "maint-result-title" }, title),
          el("div", { class: "maint-result-sub" }, subtitle),
        ),
      ),
      el("div", { class: "maint-tiles" }, ...tiles),
    ));
  };
  const showError = (msg) => maintenanceStatus.replaceChildren(el("div", { class: "maint-result maint-result-error" },
    el("span", { class: "mi" }, "error"), el("span", {}, msg)));
  const setBusy = (busy, label) => {
    optimizeBtn.disabled = busy;
    rebuildBtn.disabled = busy;
    if (busy) maintenanceStatus.replaceChildren(el("div", { class: "maint-progress" },
      el("span", { class: "maint-spinner" }), el("span", {}, label)));
  };
  const optimizeBtn = el("button", { class: "small-btn primary-btn settings-optimize-btn", onclick: async () => {
    if (optimizeBtn.disabled) return;
    setBusy(true, "Optimizing database (ANALYZE + VACUUM)…");
    const r = await api.request("optimize_database", {});
    setBusy(false);
    if (!r.ok) { showError(`Optimize failed: ${r.error}`); showToast(`Optimize failed: ${r.error}`); return; }
    const res = r.result || {};
    showResult("optimize", res);
    refreshHealth();
    const saved = Number(res.saved_bytes) || 0;
    showToast(saved > 0 ? `Database optimized — saved ${fmtBytes(saved)} in ${res.elapsed_ms ?? 0} ms` : `Database optimized in ${res.elapsed_ms ?? 0} ms`);
  } }, "Optimize database");
  const rebuildBtn = el("button", { class: "small-btn settings-rebuild-search-btn", onclick: async () => {
    if (rebuildBtn.disabled) return;
    setBusy(true, "Rebuilding search index…");
    const r = await api.request("rebuild_search_index", {});
    setBusy(false);
    if (!r.ok) { showError(`Rebuild failed: ${r.error}`); showToast(`Rebuild failed: ${r.error}`); return; }
    const res = r.result || {};
    showResult("search", res);
    showToast(`Search index rebuilt — ${res.indexed ?? 0} entries in ${res.elapsed_ms ?? 0} ms`);
  } }, "Rebuild search index");
  // ---- Database health indicator (score gauge + last optimized date) --------
  const healthHost = el("div", { class: "settings-health" }, el("div", { class: "switch-empty" }, "Checking database health…"));
  const refreshHealth = async () => {
    const r = await api.request("database_health", {});
    if (!r.ok) { healthHost.replaceChildren(el("div", { class: "switch-empty" }, `Health unavailable: ${r.error}`)); return; }
    const h = r.result || {};
    const score = Math.max(0, Math.min(100, Math.round(Number(h.score) || 0)));
    const level = ["good", "ok", "messy"].includes(h.level) ? h.level : "ok";
    const label = level === "good" ? "Optimized" : level === "ok" ? "Needs a tune-up" : "Messy";
    const levelText = level === "good" ? "The index is compact and fresh." : level === "ok" ? "The index works fine but could be optimized." : "The index is fragmented or stale — optimize it.";
    const region = normalizeRegional(state.meta.regional);
    const last = h.last_optimized_at
      ? formatDateRegional(h.last_optimized_at, region)
      : "Never optimized";
    const rel = h.days_since_optimize != null
      ? (h.days_since_optimize < 1 / 24 ? "just now"
        : h.days_since_optimize < 1 ? `${Math.round(h.days_since_optimize * 24)} h ago`
        : `${Math.round(h.days_since_optimize * 10) / 10} day${h.days_since_optimize >= 1.05 ? "s" : ""} ago`)
      : null;
    // Circular gauge: SVG ring, stroke-dasharray according to score.
    const r0 = 26, c = 2 * Math.PI * r0;
    const ring = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    ring.setAttribute("viewBox", "0 0 64 64");
    ring.setAttribute("class", `health-gauge-svg ${level}`);
    const mk = (tag, attrs) => { const n = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };
    ring.append(
      mk("circle", { cx: 32, cy: 32, r: r0, class: "health-ring-track" }),
      mk("circle", { cx: 32, cy: 32, r: r0, class: "health-ring-fill", "stroke-dasharray": `${(score / 100) * c} ${c}`, transform: "rotate(-90 32 32)" }),
    );
    const issues = Array.isArray(h.issues) ? h.issues : [];
    healthHost.replaceChildren(
      el("div", { class: "health-head" },
        el("div", { class: "health-gauge" },
          ring,
          el("div", { class: "health-gauge-score" }, String(score)),
        ),
        el("div", { class: "health-text" },
          el("div", { class: "health-label" },
            el("span", { class: `health-level-badge ${level}` }, label),
            el("span", { class: "health-score-note" }, `score ${score}/100`),
          ),
          el("div", { class: "health-level-desc" }, levelText),
          el("div", { class: "health-last" },
            el("span", { class: "mi" }, "schedule"),
            "Last optimized: ", el("strong", {}, last), rel ? ` · ${rel}` : "",
          ),
        ),
      ),
      ...(issues.length ? [el("ul", { class: "health-issues" }, ...issues.map((t) => el("li", {}, String(t))))] : []),
      el("div", { class: "health-meta" },
        el("span", {}, `Index size: ${fmtBytes(h.size_bytes)}`),
        el("span", {}, `Free pages: ${h.free_pages ?? 0} (${Math.round((Number(h.free_ratio) || 0) * 100)}%)`),
        el("span", {}, `WAL: ${fmtBytes(h.wal_bytes)}`),
      ),
    );
  };
  refreshHealth();
  const maintenancePanel = docs ? [] : [
    el("section", { class: "welcome-card settings-health-card" },
      el("h2", { class: "welcome-h2" }, "Database health"),
      healthHost,
    ),
    el("section", { class: "welcome-card" },
      el("h2", { class: "welcome-h2" }, "Maintenance"),
      el("p", { class: "welcome-p" }, "Speed up queries and search. Maintenance only touches the local derived index — your workspace files are unchanged."),
      el("div", { class: "settings-maint-actions" },
        optimizeBtn,
        rebuildBtn,
      ),
      el("div", { class: "form-hint" }, "Optimize database tidies the local search cache so searching stays fast. Rebuild search index rereads your pages and databases if search ever seems out of date; it also happens automatically when you reload the workspace."),
      maintenanceStatus,
    ),
    el("section", { class: "welcome-card" },
      el("h2", { class: "welcome-h2" }, "Stats"),
      statsHost,
    ),
  ];

  // ---- About -----------------------------------------------------------------
  const aboutPanel = [
    el("section", { class: "welcome-card" },
      el("h2", { class: "welcome-h2" }, "About"),
      el("p", { class: "welcome-p" }, `Baseless ${meta.appVersion || ""} — a private, local-first home for your notes and databases. Everything is saved in a folder you choose.`),
      renderUpdateBlock(),
      el("div", { class: "welcome-actions" },
        el("button", { class: "small-btn credits-entry-btn", onclick: () => { state.selection = creditsSelection(); render(); } }, CREDITS_ENTRY.label)),
    ),
  ];

  const panel =
    active === "regional" ? [renderRegionalSettingsCard()]
    : active === "themes" ? renderThemeSettingsPanel()
    : active === "application" ? renderApplicationSettingsCard()
    : active === "ai" ? [renderAiSettingsCard()]
    : active === "maintenance" ? maintenancePanel
    : aboutPanel;

  return el("main", { class: "main" },
    el("div", { class: "page-container narrow" },
      el("div", { class: "welcome" },
        el("div", { class: "welcome-head" },
          el("div", { class: "welcome-logo" }, brandSvg()),
          el("div", {},
            el("h1", { class: "welcome-title" }, "Settings"),
            el("p", { class: "welcome-sub" }, docs ? "Bundled read-only documentation workspace." : "Workspace and application preferences."),
          ),
        ),
        active !== "about" ? renderSettingsUpdateBanner() : null,
        el("div", { class: "settings-tabs", role: "tablist", "aria-label": "Settings sections" },
          ...tabs.map(([id, label]) => el("button", {
            class: `settings-tab${active === id ? " active" : ""}`, type: "button", role: "tab",
            "aria-selected": active === id ? "true" : "false",
            onclick: () => { state.settingsTab = id; render(); },
          }, label)),
        ),
        el("div", { class: "settings-panel", role: "tabpanel" }, ...panel),
      ),
    ),
  );
}

/** Settings → Regional formatting: separators, default date format, week
 *  start and 12/24-hour time (stored in workspace.json `regional`). */
function renderRegionalSettingsCard() {
  const region = normalizeRegional(state.meta.regional);
  const apply = async (patch) => {
    const r = await api.request("workspace_set_regional", patch);
    if (!r.ok) { showToast(`Regional settings failed: ${r.error}`); return; }
    state.meta.regional = normalizeRegional(r.result.regional);
    render();
  };
  const sel = (options, value, onChange) => {
    const s = el("select", { class: "form-input settings-select" }, ...options.map(([v, l]) => el("option", { value: v }, l)));
    s.value = value;
    s.addEventListener("change", () => onChange(s.value));
    return s;
  };
  const row = (label, control, hint) => el("label", { class: "settings-regional-row" },
    el("span", { class: "settings-regional-label" }, label, hint ? el("span", { class: "settings-regional-hint" }, hint) : null),
    control,
  );
  const thousandsOptions = [[",", "1,234,567 (comma)"], [".", "1.234.567 (dot)"], [" ", "1 234 567 (space)"], ["", "1234567 (none)"]];
  const preview = formatNumber(1234567.891, { decimals: 2 }, region) + "   ·   " + formatDateRegional("2026-12-19T14:05:00", region);
  return el("section", { class: "welcome-card settings-regional-card" },
    el("h2", { class: "welcome-h2" }, "Regional formatting"),
    el("p", { class: "welcome-p" }, "How numbers, dates and times are displayed across the workspace."),
    row("Decimal separator", sel([[".", ". (dot)"], [",", ", (comma)"]], region.decimal, (v) => {
      // If thousands currently equals the new decimal, swap it to the other separator.
      const thousands = v === region.thousands ? (v === "." ? "," : ".") : region.thousands;
      apply({ decimal: v, thousands });
    })),
    row("Thousands separator", sel(thousandsOptions, region.thousands, (v) => apply({ thousands: v }))),
    row("Default date format", sel(REGIONAL_DATE_FORMATS.map((f) => [f.id, f.label]), region.date_format, (v) => apply({ date_format: v }))),
    row("First day of week", sel([["1", "Monday"], ["0", "Sunday"]], String(region.week_start), (v) => apply({ week_start: Number(v) }))),
    row("Time format", sel([["1", "24-hour (14:05)"], ["0", "12-hour (2:05 PM)"]], region.time24 ? "1" : "0", (v) => apply({ time24: v === "1" }))),
    el("div", { class: "settings-regional-preview" }, "Preview: ", preview),
  );
}

/** Settings → Themes: general + code color schemes, default highlight color,
 *  monospace/serif/sans font family & size, named saved themes and reset. */
function renderThemeSettingsPanel() {
  const theme = state.theme;
  const sel = (options, value, onChange) => {
    const s = el("select", { class: "form-input settings-select" }, ...options.map(([v, l]) => el("option", { value: v }, l)));
    s.value = value;
    s.addEventListener("change", () => onChange(s.value));
    return s;
  };
  const colorDots = (scheme) => el("span", { class: "theme-scheme-swatches", title: scheme.name },
    ...[scheme.bg, scheme.panel, scheme.line, scheme.accent, scheme.text, scheme.chip].map((c) =>
      el("span", { class: "theme-scheme-swatch", style: `background:${c}` })));
  const generalRow = el("label", { class: "settings-regional-row" },
    el("span", { class: "settings-regional-label" }, "General color scheme",
      el("span", { class: "settings-regional-hint" }, "App background, panels, borders, text and accent")),
    el("span", { class: "settings-select-wrap" },
      colorDots(generalScheme(theme.general)),
      sel(GENERAL_SCHEMES.map((s) => [s.id, s.name]), theme.general, (v) => {
        updateTheme({ ...state.theme, general: v });
        render();
      }),
    ),
  );
  const codeRow = el("label", { class: "settings-regional-row" },
    el("span", { class: "settings-regional-label" }, "Code color scheme",
      el("span", { class: "settings-regional-hint" }, "Syntax tokens and code block surface")),
    sel(CODE_SCHEMES.map((s) => [s.id, s.name]), theme.code, (v) => {
      updateTheme({ ...state.theme, code: v });
      render();
    }),
  );
  const contrastValue = el("span", { class: "theme-contrast-value" }, `${theme.contrast}%`);
  const contrastInput = el("input", {
    class: "theme-contrast-slider",
    type: "range", min: String(CONTRAST_MIN), max: String(CONTRAST_MAX), step: "1",
    value: String(theme.contrast),
    "aria-label": "Theme contrast",
    title: "Adjust text, border and syntax contrast for the active schemes (100% = theme default)",
  });
  contrastInput.addEventListener("input", () => {
    updateTheme({ ...state.theme, contrast: Number(contrastInput.value) });
    contrastValue.textContent = `${state.theme.contrast}%`;
  });
  contrastInput.addEventListener("change", () => render());
  const contrastRow = el("div", { class: "settings-regional-row theme-contrast-row" },
    el("span", { class: "settings-regional-label" }, "Contrast",
      el("span", { class: "settings-regional-hint" }, "Push text, borders and syntax colors away from (or toward) the background — 100% is the theme's own balance")),
    el("span", { class: "theme-contrast-control" },
      el("span", { class: "theme-contrast-end" }, "Low"),
      contrastInput,
      el("span", { class: "theme-contrast-end" }, "High"),
      contrastValue,
    ),
  );
  const codePreview = el("pre", { class: "theme-code-preview" },
    el("code", {},
      el("span", { class: "hljs-keyword" }, "export function"), " ",
      el("span", { class: "hljs-title function_" }, "greet"), "(",
      el("span", { class: "hljs-params" }, "name"), ") {\n  ",
      el("span", { class: "hljs-keyword" }, "return"), " ",
      el("span", { class: "hljs-string" }, "`Hello ${name}`"), ";\n}\n",
      el("span", { class: "hljs-comment" }, "// 42 tokens, theme preview"),
    ),
  );
  const highlightPalette = HIGHLIGHT_PALETTES[theme.highlightPalette] || THEME_HIGHLIGHT_COLORS;
  const highlightSwatches = el("div", { class: "theme-highlight-swatches" },
    ...highlightPalette.map((c) => el("button", {
      class: `theme-highlight-swatch${theme.highlightColor === c.id ? " sel" : ""}`,
      type: "button",
      title: `${c.label} (default)`,
      "aria-label": `${c.label} default highlight color`,
      style: `background:${c.hex}`,
      onclick: () => { updateTheme({ ...state.theme, highlightColor: c.id }); render(); },
    })),
  );
  const highlightPaletteRow = el("div", { class: "settings-regional-row" },
    el("span", { class: "settings-regional-label" }, "Highlight palette",
      el("span", { class: "settings-regional-hint" }, "Color-blind friendly keeps the same ten color names but swaps the hues for an Okabe–Ito inspired set")),
    sel([["default", "Default"], ["colorblind", "Color-blind friendly"]], theme.highlightPalette, (v) => {
      updateTheme({ ...state.theme, highlightPalette: v });
      render();
    }),
  );
  const fontOptions = state.fontOptions || FONT_OPTIONS;
  const fontRow = (label, hint, kind, fontKey, sizeKey) => {
    const opts = fontOptions[kind].map((f) => [f.id, f.label]);
    const sizeInput = el("input", {
      class: "form-input theme-size-input",
      type: "number", min: "8", max: "32", step: "1",
      value: String(theme[sizeKey]),
      "aria-label": `${label} size in pixels`,
    });
    sizeInput.addEventListener("change", () => {
      updateTheme({ ...state.theme, [sizeKey]: sizeInput.value });
      render();
    });
    return el("div", { class: "theme-font-row" },
      el("span", { class: "theme-font-label" }, label, el("span", { class: "theme-font-hint" }, hint)),
      el("span", { class: "theme-font-controls" },
        sel(opts, theme[fontKey], (v) => { updateTheme({ ...state.theme, [fontKey]: v }); render(); }),
        sizeInput,
        el("span", { class: "theme-size-unit" }, "px"),
      ),
      el("div", { class: `theme-font-preview ${kind}` }, "The quick brown fox jumps over 13 lazy dogs. 0123456789"),
    );
  };
  const savedList = el("div", { class: "theme-saved-list" },
    state.themePresets.length
      ? state.themePresets.map((p) => el("div", { class: "theme-saved-row" },
          el("span", { class: "theme-saved-name", title: p.name }, p.name),
          el("button", { class: "small-btn", type: "button", onclick: () => {
            updateTheme({ ...p.settings });
            render();
            showToast(`Loaded theme “${p.name}”`);
          } }, "Load"),
          el("button", { class: "small-btn", type: "button", title: `Delete saved theme ${p.name}`, onclick: () => {
            state.themePresets = removeThemePreset(state.themePresets, p.name);
            persistThemePresets();
            render();
            showToast(`Deleted theme “${p.name}”`);
          } }, "Delete"),
        ))
      : el("div", { class: "theme-saved-empty" }, "No saved themes yet — configure the options above and save them under a name."),
  );
  const nameInput = el("input", { class: "form-input", type: "text", placeholder: "Theme name (e.g. My Work Theme)" });
  const savePreset = () => {
    const name = nameInput.value.trim();
    if (!name) { showToast("Theme name is required"); nameInput.focus(); return; }
    state.themePresets = saveThemePreset(state.themePresets, name, state.theme);
    persistThemePresets();
    render();
    showToast(`Saved theme “${name}”`);
  };
  nameInput.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); savePreset(); } });

  return [
    el("section", { class: "welcome-card themes-card" },
      el("h2", { class: "welcome-h2" }, "Themes"),
      el("p", { class: "welcome-p" }, "Appearance is stored on this computer and applies to every workspace. Changes take effect immediately."),
      el("div", { class: "themes-subhead" }, "Color schemes"),
      generalRow,
      codeRow,
      contrastRow,
      codePreview,
      el("div", { class: "themes-subhead" }, "Default highlight color"),
      el("p", { class: "form-hint" }, "Used by the highlight button and for plain marks without an explicit color. Other colors remain available from the ▾ palette."),
      highlightSwatches,
      highlightPaletteRow,
      el("div", { class: "themes-subhead" }, "Typography"),
      el("p", { class: "form-hint" }, state.fontSource
        ? `Font choices are the ${fontOptions.mono.length + fontOptions.serif.length + fontOptions.sans.length - 3} font families installed on this system (plus the System defaults).`
        : "Could not enumerate system fonts — showing curated font stacks instead."),
      fontRow("Monospace", "Code blocks, inline code and formulas", "mono", "monoFont", "monoSize"),
      fontRow("Serif", "Pages using the Serif view font", "serif", "serifFont", "serifSize"),
      fontRow("Sans serif", "App UI and pages using the Sans Serif view font", "sans", "sansFont", "sansSize"),
    ),
    el("section", { class: "welcome-card themes-card" },
      el("h2", { class: "welcome-h2" }, "Saved themes"),
      el("p", { class: "welcome-p" }, "Save the current configuration under a name to switch back to it later. Saving an existing name overwrites it."),
      el("div", { class: "theme-save-row" },
        nameInput,
        el("button", { class: "small-btn primary", type: "button", onclick: savePreset }, "Save current theme"),
      ),
      savedList,
      el("div", { class: "welcome-actions" },
        el("button", { class: "small-btn", type: "button", onclick: () => {
          updateTheme({ ...DEFAULT_THEME_SETTINGS });
          render();
          showToast("Theme reset to default");
        } }, "Return to default"),
      ),
    ),
  ];
}

/** Settings → Application: install-wide display preferences, currently the
 *  option to hide the native application menu bar on Linux/Windows. */
function renderApplicationSettingsCard() {
  const prefs = state.uiPrefs || {};
  const canHide = prefs.canHideAppMenu !== false;
  const hideBox = el("input", { type: "checkbox", checked: prefs.hideAppMenu === true, disabled: !canHide });
  hideBox.addEventListener("change", async () => {
    const wanted = !!hideBox.checked;
    hideBox.disabled = true;
    let r = null;
    try { r = await api.setUiPrefs?.({ hideAppMenu: wanted }); } catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
    if (!r || !r.ok) {
      hideBox.checked = !wanted;
      hideBox.disabled = !canHide;
      showToast(`Menu setting failed: ${(r && r.error) || "unavailable"}`);
      return;
    }
    state.uiPrefs = { hideAppMenu: r.prefs?.hideAppMenu === true, author: r.prefs?.author || "", defaultAuthor: r.prefs?.defaultAuthor || state.uiPrefs.defaultAuthor || "", imageQuality: normalizeImageQuality(r.prefs?.imageQuality ?? state.uiPrefs.imageQuality), canHideAppMenu: r.prefs?.canHideAppMenu !== false };
    render();
  });
  const menuCard = el("section", { class: "welcome-card settings-application-card" },
    el("h2", { class: "welcome-h2" }, "Application menu"),
    el("p", { class: "welcome-p" }, "The native menu bar at the top of the window holds New page, Go to page, Close tab, Quit and View commands."),
    el("label", { class: "settings-check" }, hideBox, el("span", {}, "Hide the application menu bar")),
    el("div", { class: "form-hint" }, canHide
      ? `Hides the menu bar on Linux and Windows. Press ${formatShortcut("Shift+M", APP_PLATFORM)} to show or hide it; keyboard shortcuts (${formatShortcut("N", APP_PLATFORM)}, ${formatShortcut("P", APP_PLATFORM)}, ${formatShortcut("W", APP_PLATFORM)}) and the in-app controls still work.`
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
    try { r = await api.setUiPrefs?.({ author }); } catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
    if (!r || !r.ok) { showToast(`Author setting failed: ${(r && r.error) || "unavailable"}`); return; }
    state.uiPrefs = {
      ...state.uiPrefs,
      author: r.prefs?.author || "",
      defaultAuthor: r.prefs?.defaultAuthor || state.uiPrefs.defaultAuthor || "",
      hideAppMenu: r.prefs?.hideAppMenu === true,
      imageQuality: normalizeImageQuality(r.prefs?.imageQuality ?? state.uiPrefs.imageQuality),
      canHideAppMenu: r.prefs?.canHideAppMenu !== false,
    };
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
  authorInput.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); saveAuthor(); } });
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
    try { r = await api.setUiPrefs?.({ imageQuality: q }); } catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
    if (!r || !r.ok) { showToast(`Image quality setting failed: ${(r && r.error) || "unavailable"}`); return; }
    state.uiPrefs = {
      ...state.uiPrefs,
      hideAppMenu: r.prefs?.hideAppMenu === true,
      author: r.prefs?.author || "",
      defaultAuthor: r.prefs?.defaultAuthor || state.uiPrefs.defaultAuthor || "",
      imageQuality: normalizeImageQuality(r.prefs?.imageQuality ?? q),
      canHideAppMenu: r.prefs?.canHideAppMenu !== false,
    };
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
  return [menuCard, imageCard, authorCard];
}

/** Build the progress bar used in the update banner and About block. */
function updateProgressBar(progress) {
  const raw = progress && progress.percent != null ? Number(progress.percent) : null;
  const pct = raw != null && Number.isFinite(raw) ? Math.max(0, Math.min(100, Math.round(raw))) : null;
  return el("div", {
    class: "update-progress", role: "progressbar", "aria-label": "Update download progress",
    "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": pct == null ? null : String(pct),
  }, el("div", { class: `update-progress-fill${pct == null ? " indeterminate" : ""}`, style: pct == null ? "" : `width:${pct}%` }));
}

/** Live IPC progress updates: keep state fresh and update visible DOM
 *  without re-rendering the whole settings view on every chunk. */
function applyUpdateProgress(progress) {
  if (!state.update) return;
  state.update = { ...state.update, progress: progress || null };
  const label = formatUpdateProgress(progress);
  const raw = progress && progress.percent != null ? Number(progress.percent) : null;
  const pct = raw != null && Number.isFinite(raw) ? Math.max(0, Math.min(100, Math.round(raw))) : null;
  for (const fill of document.querySelectorAll(".update-progress-fill")) {
    fill.classList.toggle("indeterminate", pct == null);
    if (pct == null) fill.style.removeProperty("width");
    else fill.style.width = `${pct}%`;
  }
  for (const node of document.querySelectorAll(".update-progress-text")) node.textContent = label;
  for (const btn of document.querySelectorAll(".update-download-btn")) {
    if (btn.disabled) btn.textContent = pct == null ? "Downloading…" : `Downloading ${pct}%…`;
  }
}

/** Download the available update, verify it and reflect the result in state. */
async function downloadUpdateNow() {
  if (state.update.status === "downloading") return;
  const base = state.update;
  state.update = { ...base, status: "downloading", error: "", path: "", sha256: "", progress: { loaded: 0, total: 0, percent: null } };
  render();
  let r = null;
  try { r = await api.downloadUpdate?.(); } catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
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
async function applyUpdateNow() {
  if (!api.applyUpdate) return;
  let r = null;
  try { r = await api.applyUpdate(); } catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
  if (!r || !r.ok) showToast(`Could not restart into the update: ${(r && r.error) || "unknown error"}`);
}

/** Compact update card shown inside Settings (other tabs) when an update is
 *  available, downloading or ready to restart. */
function renderSettingsUpdateBanner() {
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
function renderUpdateBlock() {
  const u = state.update;
  const info = u.info;
  const check = async () => {
    if (state.update.status === "checking" || !api.checkForUpdates) return;
    state.update = { status: "checking", info: null, error: "", path: "", sha256: "", progress: null };
    render();
    let r = null;
    try { r = await api.checkForUpdates(); } catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
    if (!r || !r.ok) {
      state.update = { status: "error", info: null, error: (r && r.error) || "offline", path: "", sha256: "", progress: null };
      render();
      return;
    }
    state.update = {
      status: r.newer ? "available" : "current",
      info: r, error: "", path: "", sha256: "", progress: null,
    };
    render();
  };
  const row = (text, ...children) => el("div", { class: "update-row" }, text ? el("span", { class: "update-text" }, text) : null, ...children);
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

/** Credits view (reached quietly from Settings → About → Credits).
 *  Lists the third-party libraries and external services Baseless borrows,
 *  with licence, version and a link that opens in the system browser. */
function renderCreditsView() {
  const item = (c) => el("li", { class: "credits-item" },
    el("div", { class: "credits-item-head" },
      el("span", { class: "credits-item-name" }, c.name),
      c.version ? el("span", { class: "credits-item-version" }, c.version) : null,
      el("span", { class: "credits-item-license" }, c.license),
      el("button", {
        class: "credits-item-link",
        title: c.url,
        onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); if (typeof api.openExternal === "function") api.openExternal(c.url); },
      }, "↗"),
    ),
    c.copyright ? el("div", { class: "credits-item-copy" }, c.copyright) : null,
    c.note ? el("div", { class: "credits-item-note" }, c.note) : null,
  );
  return el("main", { class: "main" },
    el("div", { class: "page-container narrow" },
      el("div", { class: "welcome" },
        el("div", { class: "welcome-head" },
          el("div", { class: "welcome-logo" }, brandSvg()),
          el("div", {},
            el("h1", { class: "welcome-title" }, CREDITS_ENTRY.label),
            el("p", { class: "welcome-sub" }, "Baseless is built on the work of others. Thank you to everyone who makes these projects available."),
          ),
        ),
        ...CREDITS_SECTIONS.map((sec) =>
          el("section", { class: "welcome-card" },
            el("h2", { class: "welcome-h2" }, sec.title),
            el("ul", { class: "credits-list" }, ...sec.items.map(item)),
          ),
        ),
        el("div", { class: "welcome-actions" },
          el("button", { class: "welcome-btn", onclick: () => { state.selection = creditsBackSelection(); render(); } }, "← Back to Settings"),
        ),
      ),
    ),
  );
}

/** Refresh only workspace meta from main (after rename / read-only toggle). */
async function refreshWorkspaceMeta() {
  const info = await api.workspaceInfo?.();
  if (info && info.root) adoptMeta(info);
}

// ---------------------------------------------------------------------------
// Super tool menu (Ctrl/Cmd+Shift+P): a context-aware palette of app actions.
// ---------------------------------------------------------------------------

let superMenu = null;

function closeSuperMenu() {
  superMenu?.overlay?.remove();
  superMenu = null;
}

function currentSuperMenuItems() {
  if (superMenu?.mode === "theme") return themeMenuItems(GENERAL_SCHEMES, state.theme.general);
  return superMenuItems({
    selection: state.selection,
    gitStatus: state.gitStatus,
    aiEnabled: state.ai.prefs.enabled,
    aiConfigured: aiConfigured(),
    platform: APP_PLATFORM,
  });
}

function renderSuperMenu() {
  if (!superMenu) return;
  const { input, listEl, panel } = superMenu;
  input.placeholder = superMenu.mode === "theme" ? "Search color themes…" : "Search tools and actions…";
  panel.classList.toggle("theme-mode", superMenu.mode === "theme");
  const all = currentSuperMenuItems();
  const filtered = filterSuperMenuItems(all, input.value);
  superMenu.filtered = filtered;
  if (!filtered.length) superMenu.index = -1;
  else if (superMenu.index < 0 || superMenu.index >= filtered.length) superMenu.index = 0;
  listEl.replaceChildren();
  if (!filtered.length) {
    listEl.append(el("div", { class: "super-empty" }, "No matching actions"));
    return;
  }
  let lastGroup = "";
  filtered.forEach((it, idx) => {
    if (it.group !== lastGroup) {
      listEl.append(el("div", { class: "super-group" }, it.group));
      lastGroup = it.group;
    }
    const active = idx === superMenu.index;
    const row = el("button", {
      class: `super-item${active ? " active" : ""}${it.active ? " current" : ""}`,
      type: "button", role: "option", "aria-selected": active ? "true" : "false",
      onmousedown: (e) => { e.preventDefault(); superMenu.index = idx; runSuperItem(it); },
      onmouseenter: () => { if (superMenu && superMenu.index !== idx) { superMenu.index = idx; renderSuperMenu(); } },
    },
      el("span", { class: "super-item-text" },
        el("span", { class: "super-item-label" }, it.label),
        it.hint ? el("span", { class: "super-item-hint" }, it.hint) : null,
      ),
      it.shortcut ? el("span", { class: "super-item-shortcut" }, it.shortcut) : null,
    );
    listEl.append(row);
  });
  listEl.querySelector(".super-item.active")?.scrollIntoView?.({ block: "nearest" });
}

function openSuperMenu(mode = "main") {
  closeSuperMenu();
  if (fuzzy) closeFuzzyFinder();
  const overlay = el("div", { class: "super-overlay" });
  const panel = el("div", { class: "super-panel", role: "dialog", "aria-label": "Super tool menu" });
  const input = el("input", { class: "super-input", type: "text", placeholder: "Search tools and actions…", spellcheck: "false", autocomplete: "off" });
  const listEl = el("div", { class: "super-list", role: "listbox", "aria-label": "Actions" });
  const foot = el("div", { class: "super-foot" },
    el("span", {}, el("kbd", { class: "fuzzy-kbd" }, "↑↓"), " navigate"),
    el("span", {}, el("kbd", { class: "fuzzy-kbd" }, "Enter"), " run"),
    el("span", {}, el("kbd", { class: "fuzzy-kbd" }, "Esc"), " close"),
  );
  panel.append(input, listEl, foot);
  overlay.append(panel);
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) closeSuperMenu(); });
  input.addEventListener("input", () => { if (superMenu) { superMenu.index = 0; renderSuperMenu(); } });
  input.addEventListener("keydown", (e) => {
    if (!superMenu) return;
    if (e.key === "Escape") {
      e.preventDefault(); e.stopPropagation();
      if (superMenu.mode === "theme") openSuperMenu("main");
      else closeSuperMenu();
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault(); e.stopPropagation();
      if (superMenu.filtered.length) {
        superMenu.index = moveSuperSelection(superMenu.index, e.key === "ArrowDown" ? 1 : -1, superMenu.filtered.length);
        renderSuperMenu();
      }
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault(); e.stopPropagation();
      const item = superMenu.filtered[superMenu.index];
      if (item) runSuperItem(item);
      return;
    }
    e.stopPropagation();
  });
  document.body.append(overlay);
  superMenu = { overlay, panel, input, listEl, mode, filtered: [], index: 0 };
  renderSuperMenu();
  requestAnimationFrame(() => { input.focus(); input.select(); });
}

function runSuperItem(it) {
  if (!superMenu) return;
  closeSuperMenu();
  Promise.resolve(executeSuperAction(it)).catch((e) => showToast(String((e && e.message) || e)));
}

function chooseSuperDatabase(tables) {
  return new Promise((resolve) => {
    const overlay = el("div", { class: "confirm-overlay" });
    const close = (value) => {
      overlay.remove();
      document.removeEventListener("keydown", onKey, true);
      resolve(value);
    };
    const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(null); } };
    const list = el("div", { class: "super-db-list" },
      ...tables.map((t) => el("button", {
        class: "super-db-option", type: "button",
        onmousedown: (e) => { e.preventDefault(); close(t); },
      }, el("span", { class: "mi" }, "table"), el("span", {}, t.name || "Untitled database"))),
    );
    overlay.append(el("div", { class: "confirm-dialog super-db-dialog" },
      el("h3", {}, "Add to database"),
      el("p", { class: "form-hint" }, "Choose a database. A new row is created with this page's title and note."),
      list,
      el("div", { class: "form-actions" },
        el("button", { class: "small-btn", type: "button", onmousedown: (e) => { e.preventDefault(); close(null); } }, "Cancel"),
      ),
    ));
    overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(null); });
    document.addEventListener("keydown", onKey, true);
    document.body.append(overlay);
  });
}

async function addCurrentPageToDatabase() {
  const sel = state.selection;
  if (sel.kind !== "page" || !sel.data) return;
  const res = await api.request("tables", {});
  if (!res || !res.ok) { showToast((res && res.error) || "Could not load databases"); return; }
  const tables = (res.result && res.result.tables) || [];
  if (!tables.length) { showToast("Create a database first"); return; }
  const picked = await chooseSuperDatabase(tables);
  if (!picked) return;
  const title = sel.data.title || "Untitled";
  const row = await dbRequest("add_row", { tableId: picked.id, fields: { title } });
  if (!row) return;
  if (row.page && sel.data.body) {
    await api.request("save_page", { id: row.page, title, body: sel.data.body });
  }
  await reload();
  if (row.page) await openElement("page", row.page, { newTab: true });
  showToast(`Added to ${picked.name || "database"}`);
}

async function executeSuperAction(it) {
  const id = it && it.id ? it.id : "";
  if (id.startsWith("theme:")) {
    const themeId = id.slice("theme:".length);
    updateTheme({ ...state.theme, general: themeId });
    render();
    showToast(`Theme: ${generalScheme(themeId).name}`);
    return;
  }
  switch (id) {
    case "db-add-row": {
      const sel = state.selection;
      if (sel.kind !== "database" || !sel.id) return;
      const key = sel.inlineKey || sel.id;
      const data = currentTableData(key) || sel.data;
      const row = await dbRequest("add_row", { tableId: key, fields: rowDefaultsFields(key, data, {}) });
      if (row) await reloadTable(key);
      return;
    }
    case "page-add-to-db": await addCurrentPageToDatabase(); return;
    case "page-open-new-tab": {
      const sel = state.selection;
      if (sel.kind === "page" && sel.id) await openElement("page", sel.id, { newTab: true });
      return;
    }
    case "ai-open": openAiChat(); return;
    case "ai-new-chat": startNewAiChat(); return;
    case "ai-summarize": {
      if (!aiConfigured()) {
        state.selection = { kind: "settings" };
        state.settingsTab = "ai";
        render();
        showToast("Configure AI in Settings → AI first");
        return;
      }
      const sel = state.selection;
      const what = sel.kind === "database"
        ? `database “${(sel.data && sel.data.name) || sel.id}”`
        : `page “${(sel.data && sel.data.title) || sel.id}”`;
      state.ai.open = true;
      await sendAiMessage(`Summarise the current ${what} in a few clear bullet points using the current context.`);
      return;
    }
    case "ai-enable":
      state.selection = { kind: "settings" };
      state.settingsTab = "ai";
      render();
      return;
    case "theme-change": openSuperMenu("theme"); return;
    case "zoom-in": await api.zoom?.("in"); return;
    case "zoom-out": await api.zoom?.("out"); return;
    case "zoom-reset": await api.zoom?.("reset"); return;
    case "reload": await reload(); return;
    case "switch-workspace": openSwitchWorkspaceDialog(); return;
    case "settings": state.selection = { kind: "settings" }; render(); return;
    case "documentation": await immediateOpenDocs(); return;
    case "git-sync": await triggerGitSync("sync"); return;
    case "git-pull": await triggerGitSync("pull"); return;
    case "git-push": await triggerGitSync("push"); return;
    case "git-hosting": state.selection = { kind: "workspace" }; render(); return;
    default: return;
  }
}

// ---------------------------------------------------------------------------
// Optional AI assistant: chat panel, settings, Library workspace files and
// renderer-side tool execution (with confirmation for destructive actions).
// ---------------------------------------------------------------------------

const AI_PROVIDER_FALLBACK = [
  { id: "anthropic", label: "Anthropic", defaultModel: "claude-sonnet-4-5", needsKey: true, needsBaseUrl: false, cli: false },
  { id: "openai", label: "OpenAI", defaultModel: "gpt-4.1-mini", needsKey: true, needsBaseUrl: false, cli: false },
  { id: "deepseek", label: "DeepSeek", defaultModel: "deepseek-chat", needsKey: true, needsBaseUrl: false, cli: false },
  { id: "openai-compatible", label: "OpenAI-compatible", defaultModel: "", needsKey: false, needsBaseUrl: true, cli: false },
  { id: "claude-cli", label: "Claude CLI", defaultModel: "", needsKey: false, needsBaseUrl: false, cli: true },
];

function aiConfigured() {
  const p = state.ai.prefs;
  if (!p.enabled) return false;
  if (p.needsKey && !p.hasApiKey) return false;
  if (p.needsBaseUrl && !p.baseUrl) return false;
  if (p.isCli && !p.claudeCliAvailable) return false;
  return true;
}

let aiCapturedText = "";

function selectionTextFromElement(el) {
  if (!el || !el.matches?.("input, textarea")) return "";
  try {
    const start = el.selectionStart, end = el.selectionEnd;
    if (typeof start === "number" && typeof end === "number" && end > start) {
      return String(el.value || "").slice(start, end);
    }
  } catch { /* some input types do not expose selection offsets */ }
  return "";
}

function selectedTextOutsideAi() {
  const active = document.activeElement;
  if (active instanceof Element && !active.closest?.(".ai-panel")) {
    const text = selectionTextFromElement(active);
    if (text) return text;
  }
  const s = window.getSelection?.();
  if (s && s.rangeCount && !s.isCollapsed) {
    const n = s.anchorNode;
    const elem = n && (n.nodeType === Node.ELEMENT_NODE ? n : n.parentElement);
    if (!elem?.closest?.(".ai-panel")) return s.toString();
  }
  return "";
}

function trackAiTextSelection() {
  if (!state.ai.prefs.enabled) return;
  const s = window.getSelection?.();
  if (!s || !s.rangeCount || s.isCollapsed) return;
  const n = s.anchorNode;
  const elem = n && (n.nodeType === Node.ELEMENT_NODE ? n : n.parentElement);
  if (elem?.closest?.(".ai-panel")) return;
  const text = s.toString().trim();
  if (text) aiCapturedText = text;
}
document.addEventListener("selectionchange", trackAiTextSelection);
document.addEventListener("select", (e) => {
  if (!state.ai.prefs.enabled) return;
  const t = e.target;
  if (!(t instanceof Element) || !t.matches?.("input, textarea") || t.closest?.(".ai-panel")) return;
  const text = selectionTextFromElement(t).trim();
  if (text) aiCapturedText = text;
}, true);
document.addEventListener("mousedown", (e) => {
  const t = e.target;
  if (!(t instanceof Element)) return;
  if (t.closest?.(".ai-panel, .ai-toggle-btn, .super-panel")) return;
  aiCapturedText = "";
}, true);

function captureAiSelection() {
  const sel = state.selection;
  const out = { text: "", blocks: [], rows: [] };
  const live = selectedTextOutsideAi().trim();
  out.text = live || aiCapturedText || "";
  if (sel && sel.kind === "page" && sel.data && state.selectedBlocks.size) {
    const blocks = Array.isArray(sel.data.blocks) ? sel.data.blocks : [];
    blocks.forEach((b, index) => {
      if (!state.selectedBlocks.has(String(b.__uid))) return;
      out.blocks.push({
        index, type: b.type || "paragraph", text: b.text || "",
        ...(b.checked ? { checked: true } : {}), ...(b.depth ? { depth: b.depth } : {}),
      });
    });
  }
  if (sel && sel.kind === "database" && sel.data) {
    const ids = state.rowSelection[sel.id];
    if (ids && ids.size) {
      const rows = Array.isArray(sel.data.rows) ? sel.data.rows : [];
      for (const row of rows) if (row && ids.has(row.id)) out.rows.push(row);
    }
  }
  return out;
}

function aiContextSnapshot() {
  return buildAiContext({
    workspaceName: displayWorkspaceName(state.meta, state.root),
    platform: APP_PLATFORM,
    meta: state.meta,
    elements: state.elements,
    tabs: state.tabs,
    activeTab: state.activeTab,
    selection: state.selection,
    gitStatus: state.gitStatus,
    settingsTab: state.settingsTab,
    library: state.library,
    revision: state.revision,
    userSelection: captureAiSelection(),
  });
}

function activeAiChat() {
  const id = state.ai.activeChatId;
  return id ? (state.ai.chats.find((c) => c.id === id) || null) : null;
}

function newAiChatId() {
  return `chat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function ensureActiveAiChat() {
  let chat = activeAiChat();
  if (!chat) {
    const now = new Date().toISOString();
    chat = { id: newAiChatId(), title: "New chat", createdAt: now, updatedAt: now, messages: [] };
    state.ai.chats.unshift(chat);
    state.ai.activeChatId = chat.id;
  }
  return chat;
}

function persistAiChats() {
  try {
    const res = api.aiChatsSave?.(state.ai.chats);
    if (res && typeof res.catch === "function") res.catch(() => {});
  } catch { /* storage failure is non-fatal for the UI */ }
}

function focusAiComposer() {
  requestAnimationFrame(() => document.querySelector(".ai-input")?.focus({ preventScroll: true }));
}

function openAiChat() {
  if (!state.ai.prefs.enabled) {
    state.selection = { kind: "settings" };
    state.settingsTab = "ai";
    render();
    return;
  }
  state.ai.open = true;
  render();
  focusAiComposer();
}

function toggleAiChat() {
  if (state.ai.prefs.enabled && state.ai.open) {
    toggleAiPanel(false);
    return;
  }
  openAiChat();
}

function startNewAiChat() {
  if (!state.ai.prefs.enabled) {
    state.selection = { kind: "settings" };
    state.settingsTab = "ai";
    render();
    return;
  }
  state.ai.activeChatId = null;
  state.ai.error = "";
  state.ai.open = true;
  render();
  focusAiComposer();
}

function toggleAiPanel(next = !state.ai.open) {
  if (next && !state.ai.prefs.enabled) {
    state.selection = { kind: "settings" };
    state.settingsTab = "ai";
    render();
    return;
  }
  if (!next && state.ai.pendingConfirm) {
    const pending = state.ai.pendingConfirm;
    state.ai.pendingConfirm = null;
    pending.resolve(false);
  }
  state.ai.open = !!next;
  render();
}

function renderAiToggleButton() {
  if (!state.ai.prefs.enabled) return null;
  return el("button", {
    class: `ai-toggle-btn${state.ai.open ? " active" : ""}`,
    type: "button",
    title: `${state.ai.open ? "Close assistant" : "Open assistant"} (${formatShortcut("Shift+A", APP_PLATFORM)})`,
    "aria-label": "Assistant",
    "aria-pressed": state.ai.open ? "true" : "false",
    onclick: () => toggleAiPanel(),
  }, el("span", { class: "mi" }, "auto_awesome"));
}

function renderAiMessage(msg) {
  if (!msg || typeof msg !== "object") return null;
  if (msg.role === "user") {
    return el("div", { class: "ai-msg user" },
      el("div", { class: "ai-msg-label" }, "You"),
      el("div", { class: "ai-msg-body" }, String(msg.content || "")),
    );
  }
  if (msg.role === "assistant") {
    const content = String(msg.content || "").trim();
    if (!content) return null;
    return el("div", { class: "ai-msg assistant" },
      el("div", { class: "ai-msg-label" }, el("span", { class: "mi" }, "auto_awesome"), "Assistant"),
      el("div", { class: "ai-msg-body" }, content),
    );
  }
  if (msg.role === "tool") {
    const denied = msg.denied === true;
    const failed = msg.ok === false && !denied;
    const icon = denied ? "block" : failed ? "error" : "check_circle";
    const status = denied ? "Denied" : failed ? "Failed" : "Done";
    return el("div", {
      class: `ai-tool-row ${failed ? "error" : denied ? "denied" : "ok"}`,
      title: clipAiText(String(msg.content || ""), 800),
    },
      el("span", { class: "mi" }, icon),
      el("span", { class: "ai-tool-name" }, describeToolCall(msg.name, msg.arguments || {})),
      el("span", { class: "ai-tool-status" }, status),
    );
  }
  return null;
}

function renderAiConfirmCard() {
  const pending = state.ai.pendingConfirm;
  if (!pending) return null;
  const tc = pending.toolCall || {};
  return el("div", { class: "ai-confirm-card", role: "alertdialog", "aria-label": "Confirm destructive AI action" },
    el("div", { class: "ai-confirm-title" }, "Confirm action"),
    el("div", { class: "ai-confirm-desc" }, describeToolCall(tc.name, tc.arguments || {})),
    el("pre", { class: "ai-confirm-args" }, clipAiText(JSON.stringify(tc.arguments || {}, null, 2), 1000)),
    el("div", { class: "ai-confirm-note" }, "This action can remove or overwrite workspace data. The assistant will only run it if you allow it."),
    el("div", { class: "ai-confirm-actions" },
      el("button", { class: "small-btn", type: "button", onclick: () => resolveAiConfirmation(false) }, "Deny"),
      el("button", { class: "small-btn confirm-danger", type: "button", onclick: () => resolveAiConfirmation(true) }, "Allow once"),
    ),
  );
}

function resolveAiConfirmation(allow) {
  const pending = state.ai.pendingConfirm;
  if (!pending) return;
  state.ai.pendingConfirm = null;
  pending.resolve(!!allow);
  render();
}

function requestAiConfirmation(toolCall) {
  return new Promise((resolve) => {
    state.ai.pendingConfirm = { toolCall, resolve };
    render();
  });
}

const AI_PANEL_TRANSITION_MS = 260;
let aiPanelEl = null;
let aiPanelCloseTimer = null;

/** Keep the AI panel element across renders so open/close can slide it in and
 *  out from the right edge instead of snapping. */
function syncAiPanel(contentBody, oldPanel, oldWasOpen) {
  if (aiPanelCloseTimer) { clearTimeout(aiPanelCloseTimer); aiPanelCloseTimer = null; }
  const open = !!(state.ai.prefs.enabled && state.ai.open);
  if (open) {
    const next = renderAiPanel();
    if (!next) { aiPanelEl = null; return; }
    aiPanelEl = next;
    contentBody.append(next);
    if (oldWasOpen) {
      next.classList.add("open");
    } else {
      void next.offsetWidth;
      next.classList.add("open");
    }
    return;
  }
  if (oldPanel && oldWasOpen) {
    aiPanelEl = oldPanel;
    oldPanel.classList.remove("closing");
    oldPanel.classList.add("open");
    contentBody.append(oldPanel);
    void oldPanel.offsetWidth;
    oldPanel.classList.remove("open");
    oldPanel.classList.add("closing");
    const closing = oldPanel;
    aiPanelCloseTimer = setTimeout(() => {
      closing.remove();
      if (aiPanelEl === closing) aiPanelEl = null;
      aiPanelCloseTimer = null;
    }, AI_PANEL_TRANSITION_MS);
    return;
  }
  aiPanelEl = null;
}

function aiPanelPlacement() {
  const setting = state.ai.prefs.panelPosition || "auto";
  return resolveAiPanelPlacement(setting, window.innerWidth);
}

function refreshAiPlacement() {
  const appEl = document.querySelector("#app");
  if (appEl) appEl.dataset.aiPlacement = aiPanelPlacement();
}

function startAiSheetDrag(panel, handle, down) {
  if (!panel || !handle || aiPanelPlacement() !== "bottom") return;
  if (down.pointerType === "mouse" && down.button !== 0) return;
  down.preventDefault();
  const startY = down.clientY;
  const startHeight = panel.getBoundingClientRect().height;
  panel.classList.add("dragging");
  try { handle.setPointerCapture(down.pointerId); } catch { /* pointer capture optional */ }
  const move = (ev) => {
    if (ev.pointerId !== down.pointerId) return;
    const next = clampAiSheetHeight(startHeight + (startY - ev.clientY), window.innerHeight);
    panel.style.setProperty("--ai-sheet-height", `${next}px`);
  };
  const finish = (ev) => {
    if (ev.pointerId !== down.pointerId) return;
    handle.removeEventListener("pointermove", move);
    handle.removeEventListener("pointerup", finish);
    handle.removeEventListener("pointercancel", finish);
    try { handle.releasePointerCapture(down.pointerId); } catch { /* already released */ }
    panel.classList.remove("dragging");
    const height = panel.getBoundingClientRect().height;
    state.ai.sheetHeight = aiSheetHeightToFraction(height, window.innerHeight);
    panel.style.setProperty("--ai-sheet-height", `${(state.ai.sheetHeight * 100).toFixed(2)}vh`);
  };
  handle.addEventListener("pointermove", move);
  handle.addEventListener("pointerup", finish);
  handle.addEventListener("pointercancel", finish);
}

function renderAiPanel() {
  if (!state.ai.prefs.enabled || !state.ai.open) return null;
  const p = state.ai.prefs;
  const chat = activeAiChat();
  const messages = chat && Array.isArray(chat.messages) ? chat.messages : [];
  const missing = [];
  if (p.needsKey && !p.hasApiKey) missing.push("an API key");
  if (p.needsBaseUrl && !p.baseUrl) missing.push("a base URL");
  if (p.isCli && !p.claudeCliAvailable) missing.push("Claude CLI on PATH");

  const header = el("div", { class: "ai-panel-head" },
    el("div", { class: "ai-panel-title" }, el("span", { class: "mi" }, "auto_awesome"), "Assistant"),
    el("div", { class: "ai-panel-actions" },
      el("button", { class: "ai-icon-btn", type: "button", title: `New chat (${formatShortcut("Shift+N", APP_PLATFORM)})`, "aria-label": "New chat", onclick: () => startNewAiChat() }, "+"),
      el("button", { class: "ai-icon-btn", type: "button", title: `Close assistant (${formatShortcut("Shift+A", APP_PLATFORM)})`, "aria-label": "Close assistant", onclick: () => toggleAiPanel(false) }, "×"),
    ),
  );
  const chatSelect = el("select", { class: "form-input ai-chat-select", "aria-label": "Chat history", title: "Chat history — stored on this computer only" },
    el("option", { value: "" }, "New chat"),
    ...state.ai.chats.slice().sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""))).map((c) => el("option", { value: c.id }, c.title || "New chat")),
  );
  chatSelect.value = state.ai.activeChatId || "";
  chatSelect.addEventListener("change", () => { state.ai.activeChatId = chatSelect.value || null; state.ai.error = ""; render(); });
  const deleteChatBtn = chat ? el("button", {
    class: "small-btn ai-delete-chat", type: "button", title: "Delete this chat from this computer",
    onclick: async () => {
      const ok = await confirmDialog({ title: "Delete this chat?", message: "Chats are stored only on this computer and are never synced to Git. This deletes the conversation.", confirmLabel: "Delete chat" });
      if (!ok) return;
      state.ai.chats = state.ai.chats.filter((c) => c.id !== chat.id);
      if (state.ai.activeChatId === chat.id) state.ai.activeChatId = null;
      persistAiChats();
      render();
    },
  }, "Delete") : null;

  const msgHost = el("div", { class: "ai-messages", role: "log", "aria-live": "polite" });
  if (!messages.length && !state.ai.busy) {
    msgHost.append(el("div", { class: "ai-empty" },
      el("div", { class: "ai-empty-icon mi" }, "auto_awesome"),
      el("p", {}, "Ask me to find, create or update anything in this workspace. I always see what you're looking at, and I'll ask before anything destructive."),
      el("p", { class: "form-hint" }, "Chats stay on this computer and are never synced to Git."),
    ));
  }
  for (const msg of messages) {
    const node = renderAiMessage(msg);
    if (node) msgHost.append(node);
  }
  if (state.ai.pendingConfirm) msgHost.append(renderAiConfirmCard());
  if (state.ai.busy) {
    msgHost.append(el("div", { class: "ai-thinking" },
      el("span", { class: "git-spinner", "aria-hidden": "true" }),
      el("span", {}, state.ai.pendingConfirm ? "Waiting for your confirmation…" : "Thinking…"),
    ));
  }
  if (state.ai.error) msgHost.append(el("div", { class: "ai-error", role: "alert" }, state.ai.error));

  const input = el("textarea", {
    class: "ai-input", rows: "2",
    placeholder: missing.length ? `Configure AI in Settings → AI (${missing.join(", ")})` : "Ask the assistant… (Enter to send, Shift+Enter for a new line)",
    disabled: state.ai.busy ? "" : null,
  });
  input.value = state.ai.draft || "";
  input.addEventListener("input", () => { state.ai.draft = input.value; });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendAiMessage(input.value); }
  });
  const sendBtn = el("button", { class: "ai-send-btn primary", type: "button", disabled: state.ai.busy ? "" : null, onclick: () => sendAiMessage(input.value) }, "Send");
  const composer = el("div", { class: "ai-composer" },
    missing.length ? el("div", { class: "ai-config-warning" },
      `AI needs ${missing.join(" and ")}.`,
      el("button", { class: "small-btn", type: "button", onclick: () => { state.selection = { kind: "settings" }; state.settingsTab = "ai"; state.ai.open = false; render(); } }, "Open AI settings"),
    ) : null,
    input,
    el("div", { class: "ai-composer-actions" },
      el("span", { class: "form-hint" }, "Enter sends · Shift+Enter new line"),
      sendBtn,
    ),
  );
  const sheetHeight = Number.isFinite(state.ai.sheetHeight) ? state.ai.sheetHeight : AI_SHEET_DEFAULT_FRACTION;
  const dragHandle = el("div", {
    class: "ai-sheet-handle",
    role: "separator",
    "aria-orientation": "horizontal",
    "aria-label": "Drag to resize assistant",
    tabindex: "0",
    title: "Drag to resize",
  }, el("span", { class: "ai-sheet-grip", "aria-hidden": "true" }));
  const panel = el("aside", {
    class: "ai-panel",
    "aria-label": "Assistant",
    style: `--ai-sheet-height: ${(sheetHeight * 100).toFixed(2)}vh`,
  },
    dragHandle,
    header,
    el("div", { class: "ai-chat-bar" }, chatSelect, deleteChatBtn),
    el("div", { class: "ai-context-bar" }, el("span", { class: "mi" }, "my_location"), `Context: ${aiContextLabel(aiContextSnapshot())}`),
    msgHost,
    composer,
  );
  dragHandle.addEventListener("pointerdown", (e) => startAiSheetDrag(panel, dragHandle, e));
  dragHandle.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    if (aiPanelPlacement() !== "bottom") return;
    e.preventDefault();
    const delta = e.key === "ArrowUp" ? 40 : -40;
    const next = clampAiSheetHeight(panel.getBoundingClientRect().height + delta, window.innerHeight);
    state.ai.sheetHeight = aiSheetHeightToFraction(next, window.innerHeight);
    panel.style.setProperty("--ai-sheet-height", `${(state.ai.sheetHeight * 100).toFixed(2)}vh`);
  });
  return panel;
}

function aiProviderMessages(chat) {
  return (chat.messages || []).map((m) => {
    if (m.role === "assistant") {
      return {
        role: "assistant",
        content: m.content || "",
        toolCalls: (m.toolCalls || []).map((tc) => ({ id: tc.id, name: tc.name, arguments: tc.arguments || {} })),
      };
    }
    if (m.role === "tool") {
      return { role: "tool", toolCallId: m.toolCallId || "", name: m.name || "", content: m.content || "", isError: m.ok === false || m.denied === true };
    }
    return { role: "user", content: m.content || "" };
  });
}

async function sendAiMessage(raw) {
  const text = String(raw ?? state.ai.draft ?? "").trim();
  if (!text || state.ai.busy) return;
  if (!state.ai.prefs.enabled) {
    state.selection = { kind: "settings" };
    state.settingsTab = "ai";
    render();
    return;
  }
  const chat = ensureActiveAiChat();
  const now = new Date().toISOString();
  if (!chat.title || chat.title === "New chat") {
    chat.title = text.length > 60 ? `${text.slice(0, 59)}…` : text;
  }
  chat.messages.push({ role: "user", content: text });
  chat.updatedAt = now;
  state.ai.draft = "";
  state.ai.error = "";
  state.ai.busy = true;
  persistAiChats();
  render();
  try {
    await runAiAgent(chat);
  } catch (e) {
    state.ai.error = String((e && e.message) || e);
  } finally {
    if (state.ai.pendingConfirm) {
      const pending = state.ai.pendingConfirm;
      state.ai.pendingConfirm = null;
      pending.resolve(false);
    }
    state.ai.busy = false;
    chat.updatedAt = new Date().toISOString();
    persistAiChats();
    render();
  }
}

async function runAiAgent(chat) {
  const maxSteps = 12;
  for (let step = 0; step < maxSteps; step++) {
    let r = null;
    try {
      r = await api.aiChat?.({ messages: aiProviderMessages(chat), context: aiContextSnapshot() });
    } catch (e) {
      r = { ok: false, error: String((e && e.message) || e) };
    }
    if (!r || !r.ok) {
      state.ai.error = (r && r.error) || "AI request failed";
      return;
    }
    const content = typeof r.content === "string" ? r.content.trim() : "";
    const toolCalls = (Array.isArray(r.toolCalls) ? r.toolCalls : [])
      .map((tc, i) => ({
        id: String(tc && tc.id ? tc.id : `call_${step}_${i}`),
        name: String(tc && tc.name ? tc.name : ""),
        arguments: tc && tc.arguments && typeof tc.arguments === "object" && !Array.isArray(tc.arguments) ? tc.arguments : {},
      }))
      .filter((tc) => tc.name);
    if (content || toolCalls.length) {
      chat.messages.push({ role: "assistant", content, ...(toolCalls.length ? { toolCalls } : {}) });
      chat.updatedAt = new Date().toISOString();
      persistAiChats();
      render();
    }
    if (!toolCalls.length) return;
    for (const tc of toolCalls) {
      let allowed = true;
      if (toolRequiresConfirmation(tc.name, tc.arguments)) allowed = await requestAiConfirmation(tc);
      if (!allowed) {
        chat.messages.push({
          role: "tool", toolCallId: tc.id, name: tc.name, arguments: tc.arguments,
          content: JSON.stringify({ ok: false, denied: true, error: "The user denied this action." }),
          ok: false, denied: true,
        });
        chat.updatedAt = new Date().toISOString();
        persistAiChats();
        render();
        continue;
      }
      let result;
      try {
        result = await executeAiTool(tc.name, tc.arguments);
      } catch (e) {
        result = { ok: false, error: String((e && e.message) || e) };
      }
      chat.messages.push({
        role: "tool", toolCallId: tc.id, name: tc.name, arguments: tc.arguments,
        content: clipAiText(JSON.stringify(result ?? { ok: true }), 60000),
        ok: !(result && result.ok === false), denied: false,
      });
      chat.updatedAt = new Date().toISOString();
      persistAiChats();
      render();
    }
  }
  state.ai.error = "Stopped after 12 assistant steps to avoid an endless loop.";
}

async function aiCoreMutate(cmd, args = {}) {
  const r = await api.request(cmd, args || {});
  if (!r || !r.ok) return { ok: false, error: (r && r.error) || `${cmd} failed` };
  await reload();
  return { ok: true, result: r.result };
}

async function executeAiTool(name, args = {}) {
  const a = args && typeof args === "object" ? args : {};
  switch (name) {
    case "list_workspace": {
      const [w, s, l, t] = await Promise.all([
        api.request("workspace_info", {}),
        api.request("sidebar", {}),
        api.request("library", {}),
        api.request("tables", {}),
      ]);
      return {
        ok: true,
        workspace: w.ok ? w.result : null,
        sidebar: s.ok ? s.result.elements : [],
        library: l.ok ? l.result.elements : [],
        tables: t.ok ? t.result.tables : [],
      };
    }
    case "read_page": {
      const r = await api.request("page", { id: a.id });
      return r.ok ? { ok: true, page: r.result } : { ok: false, error: r.error };
    }
    case "read_database": {
      const limit = Math.min(200, Math.max(1, Number(a.limit) || 100));
      const params = a.viewId
        ? { tableId: a.tableId, viewId: a.viewId, limit }
        : { tableId: a.tableId, raw: true, limit };
      const r = await api.request("table", params);
      return r.ok ? { ok: true, database: r.result } : { ok: false, error: r.error };
    }
    case "search_workspace": {
      const r = await api.request("search", { query: String(a.query || ""), limit: Math.min(100, Math.max(1, Number(a.limit) || 20)) });
      return r.ok ? { ok: true, results: r.result.results || [] } : { ok: false, error: r.error };
    }
    case "query_sql": {
      const sql = String(a.sql || "").trim();
      if (!/^(select|with|explain)\b/i.test(sql)) return { ok: false, error: "Only read-only SELECT, WITH or EXPLAIN queries are allowed." };
      const r = await api.request("query", { sql });
      return r.ok ? { ok: true, ...r.result } : { ok: false, error: r.error };
    }
    case "open_item": {
      if (a.kind === "page" || a.kind === "database") {
        if (!a.id) return { ok: false, error: "id is required for page/database" };
        await openElement(a.kind, a.id, { newTab: false });
        return { ok: true, opened: { kind: a.kind, id: a.id } };
      }
      if (a.kind === "library") { await openLibrary(); return { ok: true, opened: { kind: "library" } }; }
      if (a.kind === "settings") {
        state.selection = { kind: "settings" };
        if (a.tab) state.settingsTab = String(a.tab);
        state.revision = null;
        render();
        return { ok: true, opened: { kind: "settings", tab: state.settingsTab } };
      }
      if (a.kind === "workspace") {
        state.selection = { kind: "workspace" };
        state.revision = null;
        render();
        return { ok: true, opened: { kind: "workspace" } };
      }
      return { ok: false, error: "Unknown view kind." };
    }
    case "create_page": {
      const cr = await api.request("create", { kind: "page", title: String(a.title || "Untitled"), parent_id: a.parentId || null });
      if (!cr.ok) return { ok: false, error: cr.error };
      const id = cr.result.id;
      if (typeof a.markdown === "string" || (a.properties && typeof a.properties === "object")) {
        const save = await api.request("save_page", {
          id, title: String(a.title || "Untitled"), body: typeof a.markdown === "string" ? a.markdown : "",
          ...(a.properties && typeof a.properties === "object" ? { properties: a.properties } : {}),
        });
        if (!save.ok) return { ok: false, error: save.error, id };
      }
      if (a.section) await api.request("set_element_section", { kind: "page", id, section: String(a.section) });
      await reload();
      return { ok: true, id, title: a.title, path: cr.result.path };
    }
    case "update_page": {
      const pr = await api.request("page", { id: a.id });
      if (!pr.ok) return { ok: false, error: pr.error };
      const cur = pr.result;
      const mode = a.mode === "replace" ? "replace" : "append";
      let body = String(cur.body || "");
      if (typeof a.markdown === "string") {
        if (mode === "replace") body = a.markdown;
        else if (a.markdown.trim()) body = body.trim() ? `${body.replace(/\s+$/, "")}\n\n${a.markdown.replace(/^\s+/, "")}` : a.markdown;
      }
      const title = a.title != null ? String(a.title) : String(cur.title || "");
      const sp = await api.request("save_page", {
        id: a.id, title, body,
        ...(a.properties && typeof a.properties === "object" ? { properties: a.properties } : {}),
      });
      if (!sp.ok) return { ok: false, error: sp.error };
      await reload();
      return { ok: true, id: a.id, title, mode };
    }
    case "create_database": {
      const cr = await api.request("create", { kind: "database", title: String(a.title || "Untitled database"), parent_id: a.parentId || null });
      if (!cr.ok) return { ok: false, error: cr.error };
      await reload();
      return { ok: true, id: cr.result.id, title: a.title, path: cr.result.path };
    }
    case "update_workspace": {
      if (typeof a.name === "string" && a.name.trim()) {
        const r = await api.request("workspace_set_name", { name: a.name.trim() });
        if (!r.ok) return { ok: false, error: r.error };
      }
      if (a.regional && typeof a.regional === "object") {
        const r = await api.request("workspace_set_regional", a.regional);
        if (!r.ok) return { ok: false, error: r.error };
      }
      await refreshWorkspaceMeta();
      await reload();
      return { ok: true };
    }
    case "update_workspace_memory":
    case "update_client_memory": {
      await refreshAiWorkspace();
      const kind = name === "update_client_memory" ? "clientMemory" : "memory";
      const content = String(a.content ?? "");
      if (!content.trim()) return { ok: false, error: "content is required" };
      const current = kind === "clientMemory" ? state.ai.workspace.clientMemory : state.ai.workspace.memory;
      const next = a.mode === "replace" ? content : (current && current.trim() ? `${current.replace(/\s+$/, "")}\n\n${content}` : content);
      let r = null;
      try { r = await api.aiWorkspaceSave?.(kind, { content: next }); } catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
      if (!r || !r.ok) return { ok: false, error: (r && r.error) || "Could not save memory" };
      if (r.workspace) state.ai.workspace = { ...state.ai.workspace, ...r.workspace };
      render();
      return { ok: true, kind };
    }
    case "save_skill": {
      let r = null;
      try {
        r = await api.aiWorkspaceSave?.("skill", { name: String(a.name || ""), content: String(a.content || ""), previousSlug: String(a.previousSlug || "") });
      } catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
      if (!r || !r.ok) return { ok: false, error: (r && r.error) || "Could not save skill" };
      if (r.workspace) state.ai.workspace = { ...state.ai.workspace, ...r.workspace };
      render();
      return { ok: true, name: a.name };
    }
    case "delete_skill": {
      let r = null;
      try { r = await api.aiWorkspaceDeleteSkill?.(String(a.slug || "")); } catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
      if (!r || !r.ok) return { ok: false, error: (r && r.error) || "Could not delete skill" };
      if (r.workspace) state.ai.workspace = { ...state.ai.workspace, ...r.workspace };
      render();
      return { ok: true };
    }
    case "add_column":
    case "update_column":
    case "add_column_option":
    case "rename_column_option":
    case "delete_column_option":
    case "set_column_option_color":
    case "add_row":
    case "set_cell":
    case "delete_row":
    case "delete_column":
    case "upsert_view":
    case "set_view":
    case "delete_view":
    case "set_view_options":
    case "rename_element":
    case "move_element":
    case "duplicate_element":
    case "set_favorite":
    case "set_locked":
    case "delete_element":
    case "add_section":
    case "rename_section":
    case "delete_section":
    case "set_element_section":
    case "clean_orphaned_assets":
      return aiCoreMutate(name, a);
    default:
      return { ok: false, error: `Unknown tool: ${name}` };
  }
}

function renderAiSettingsCard() {
  const prefs = state.ai.prefs;
  const providers = Array.isArray(prefs.providers) && prefs.providers.length ? prefs.providers : AI_PROVIDER_FALLBACK;
  const enableBox = el("input", { type: "checkbox", checked: prefs.enabled === true });
  const providerSel = el("select", { class: "form-input settings-select" },
    ...providers.map((p) => el("option", { value: p.id }, p.label + (p.cli ? (prefs.claudeCliAvailable ? " (detected)" : " (not found)") : ""))),
  );
  providerSel.value = prefs.provider;
  const panelSel = el("select", { class: "form-input settings-select" },
    el("option", { value: "auto" }, "Adapt to window width"),
    el("option", { value: "right" }, "Always on the right"),
    el("option", { value: "bottom" }, "Always bottom sheet"),
  );
  panelSel.value = prefs.panelPosition || "auto";
  const modelInput = el("input", { class: "form-input", type: "text", value: prefs.model || "", placeholder: "Default model" });
  const baseUrlInput = el("input", { class: "form-input", type: "text", value: prefs.baseUrl || "", placeholder: "https://api.example.com/v1" });
  const keyInput = el("input", {
    class: "form-input", type: "password", value: "", autocomplete: "off",
    placeholder: prefs.hasApiKey ? "Saved on this computer — leave blank to keep" : "Paste your API key",
  });
  const clearKey = prefs.hasApiKey ? el("input", { type: "checkbox" }) : null;
  const keyRow = el("label", { class: "form-label ai-key-row" },
    "API key",
    el("div", { class: "git-field-row" },
      keyInput,
      clearKey ? el("label", { class: "settings-check ai-clear-key" }, clearKey, el("span", {}, "Remove saved key")) : null,
    ),
    el("span", { class: "form-hint" }, "Stored only on this computer, never in workspace files or Git."),
  );
  const baseRow = el("label", { class: "form-label ai-baseurl-row" },
    "Base URL", baseUrlInput,
    el("span", { class: "form-hint" }, "The OpenAI-compatible endpoint, for example a local Ollama server."),
  );
  const cliHint = el("div", { class: "form-hint ai-cli-hint" },
    prefs.claudeCliAvailable
      ? "Claude CLI was found on this computer. Baseless uses its existing login and disables its built-in tools, so every workspace action still goes through Baseless confirmations."
      : "Claude CLI was not found on PATH. Install Claude Code and sign in, or choose a provider with an API key.",
  );
  const syncFields = () => {
    const cur = providers.find((p) => p.id === providerSel.value) || providers[0] || {};
    modelInput.placeholder = cur.defaultModel ? `Default: ${cur.defaultModel}` : "Model (if required by the server)";
    baseRow.style.display = cur.needsBaseUrl ? "" : "none";
    keyRow.style.display = cur.cli ? "none" : "";
    if (clearKey && clearKey.parentElement) clearKey.parentElement.style.display = cur.cli ? "none" : "";
    cliHint.style.display = cur.cli ? "" : "none";
  };
  providerSel.addEventListener("change", syncFields);
  syncFields();
  const statusEl = el("div", { class: "form-hint ai-test-status" });
  const formPatch = () => {
    const patch = { enabled: enableBox.checked, provider: providerSel.value, model: modelInput.value.trim(), baseUrl: baseUrlInput.value.trim(), panelPosition: panelSel.value };
    const key = keyInput.value.trim();
    if (key) patch.apiKey = key;
    if (clearKey && clearKey.checked) patch.clearApiKey = true;
    return patch;
  };
  const saveBtn = el("button", { class: "small-btn primary", type: "button", onclick: async () => {
    saveBtn.disabled = true;
    statusEl.textContent = "Saving…";
    let r = null;
    try { r = await api.setAiPrefs?.(formPatch()); } catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
    saveBtn.disabled = false;
    if (!r || !r.ok) {
      statusEl.textContent = (r && r.error) || "Could not save AI settings";
      showToast((r && r.error) || "Could not save AI settings");
      return;
    }
    state.ai.prefs = { ...state.ai.prefs, ...(r.prefs || {}) };
    if (!state.ai.prefs.enabled) state.ai.open = false;
    showToast(state.ai.prefs.enabled ? "AI assistant enabled" : "AI assistant disabled");
    render();
  } }, "Save AI settings");
  const testBtn = el("button", { class: "small-btn", type: "button", onclick: async () => {
    testBtn.disabled = true;
    statusEl.textContent = "Testing connection…";
    let r = null;
    try { r = await api.aiTest?.(formPatch()); } catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
    testBtn.disabled = false;
    statusEl.textContent = r && r.ok ? `Connection OK — ${r.reply || "ready"}` : `Connection failed: ${(r && r.error) || "unknown error"}`;
  } }, "Test connection");
  return [
    el("section", { class: "welcome-card settings-ai-card" },
      el("h2", { class: "welcome-h2" }, "AI assistant"),
      el("p", { class: "welcome-p" }, "Optional and off by default. When enabled, the assistant knows what you are looking at and can read and act across the entire workspace. Destructive actions always stop for your confirmation first. Chats stay on this computer and are never synced to Git."),
      el("label", { class: "settings-check" }, enableBox, el("span", {}, "Enable AI assistant")),
      el("label", { class: "form-label" }, "Provider",
        el("div", { class: "git-field-row" },
          providerSel,
          el("button", {
            class: "small-btn", type: "button",
            onclick: () => { state.selection = { kind: "library" }; state.ai.open = false; render(); },
          }, "Open Library AI workspace"),
        ),
        el("span", { class: "form-hint" }, "Use Claude CLI if Claude Code is installed and signed in, or choose an API provider."),
      ),
      el("label", { class: "form-label" }, "Assistant panel", panelSel, el("span", { class: "form-hint" }, "Choose where the assistant lives: adaptive, always on the right, or always a bottom sheet.")),
      el("label", { class: "form-label" }, "Model", modelInput, el("span", { class: "form-hint" }, "Leave blank to use the provider's default model.")),
      baseRow,
      keyRow,
      cliHint,
      el("div", { class: "welcome-actions" }, saveBtn, testBtn),
      statusEl,
      el("div", { class: "form-hint" }, "Workspace instructions, workspace memory and skills live in Library → AI workspace and can be synced with Git. Personal memory about you is stored only on this computer."),
    ),
  ];
}

function renderLibraryAiWorkspace() {
  const ws = state.ai.workspace || {};
  const ro = workspaceReadonly() || !!ws.readonly;
  const skills = Array.isArray(ws.skills) ? ws.skills : [];
  const saveKind = async (kind, content, label) => {
    let r = null;
    try { r = await api.aiWorkspaceSave?.(kind, { content }); } catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
    if (!r || !r.ok) { showToast(`Could not save ${label}: ${(r && r.error) || "unknown error"}`); return; }
    if (r.workspace) state.ai.workspace = { ...state.ai.workspace, ...r.workspace };
    showToast(`${label} saved`);
    render();
  };
  const makeArea = (placeholder, value, rows = 5, disabled = false) => {
    const ta = el("textarea", { class: "form-input ai-workspace-text", rows: String(rows), placeholder, disabled: disabled ? "" : null });
    ta.value = value || "";
    return ta;
  };
  const block = (title, tag, tagClass, placeholder, value, kind, label, rows = 5, disabled = false) => {
    const ta = makeArea(placeholder, value, rows, disabled);
    return el("div", { class: "ai-workspace-block" },
      el("div", { class: "ai-workspace-block-head" },
        el("strong", {}, title),
        el("span", { class: `ai-sync-tag ${tagClass}` }, tag),
      ),
      ta,
      el("div", { class: "ai-workspace-block-actions" },
        disabled ? el("span", { class: "form-hint" }, "Workspace is read-only") : el("button", { class: "small-btn primary", type: "button", onclick: () => saveKind(kind, ta.value, label) }, `Save ${label}`),
      ),
    );
  };

  const skillCards = skills.map((skill) => {
    const isDraft = !skill.slug;
    const nameInput = el("input", { class: "form-input ai-skill-name", type: "text", placeholder: "Skill name", value: skill.name || "", disabled: ro ? "" : null });
    const contentInput = makeArea("When to use this skill and how to do it…", skill.content || "", 4, ro);
    const saveSkill = async () => {
      let r = null;
      try {
        r = await api.aiWorkspaceSave?.("skill", { name: nameInput.value, content: contentInput.value, previousSlug: isDraft ? "" : skill.slug });
      } catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
      if (!r || !r.ok) { showToast(`Could not save skill: ${(r && r.error) || "unknown error"}`); return; }
      if (r.workspace) state.ai.workspace = { ...state.ai.workspace, ...r.workspace };
      showToast("Skill saved");
      render();
    };
    const removeSkill = async () => {
      if (isDraft) {
        state.ai.workspace.skills = skills.filter((s) => s !== skill);
        render();
        return;
      }
      const ok = await confirmDialog({
        title: `Delete skill “${skill.name || skill.slug}”?`,
        message: "This removes the skill file from the workspace ai/skills folder. Sync with Git to share the removal.",
        confirmLabel: "Delete skill",
      });
      if (!ok) return;
      let r = null;
      try { r = await api.aiWorkspaceDeleteSkill?.(skill.slug); } catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
      if (!r || !r.ok) { showToast(`Could not delete skill: ${(r && r.error) || "unknown error"}`); return; }
      if (r.workspace) state.ai.workspace = { ...state.ai.workspace, ...r.workspace };
      showToast("Skill deleted");
      render();
    };
    return el("div", { class: `ai-skill-card${isDraft ? " draft" : ""}` },
      el("div", { class: "ai-skill-head" },
        nameInput,
        ro ? null : el("button", { class: "small-btn", type: "button", onclick: removeSkill }, isDraft ? "Remove" : "Delete"),
      ),
      contentInput,
      ro ? null : el("div", { class: "ai-skill-actions" },
        el("button", { class: "small-btn primary", type: "button", onclick: saveSkill }, "Save skill"),
      ),
    );
  });

  return el("section", { class: "ai-workspace-card library-ai-card" },
    el("div", { class: "ai-workspace-head" },
      el("div", {},
        el("h2", { class: "library-ai-heading" }, "AI workspace"),
        el("p", { class: "form-hint" }, "Workspace instructions, memory and skills live in the workspace's ai/ folder and sync with Git. Chats stay on this computer and are never synced."),
      ),
      el("span", { class: `ai-status-pill${state.ai.prefs.enabled ? " on" : ""}` }, state.ai.prefs.enabled ? "AI enabled" : "AI off in Settings"),
    ),
    el("div", { class: "ai-workspace-grid" },
      block("Workspace instructions", "Syncs with Git", "sync", "Tell the assistant how to work in this workspace…", ws.instructions || "", "instructions", "instructions", 5, ro),
      block("Workspace memory", "Syncs with Git", "sync", "Facts and context the assistant should remember in this workspace…", ws.memory || "", "memory", "memory", 5, ro),
      block("Personal memory", "Only on this computer", "local", "Preferences and context about you; never synced to Git…", ws.clientMemory || "", "clientMemory", "personal memory", 4, false),
    ),
    el("div", { class: "ai-workspace-skills" },
      el("div", { class: "ai-workspace-block-head" },
        el("strong", {}, "Skills"),
        el("span", { class: "ai-sync-tag sync" }, "Syncs with Git"),
        ro ? null : el("button", { class: "small-btn", type: "button", onclick: () => {
          state.ai.workspace.skills = [...(Array.isArray(state.ai.workspace.skills) ? state.ai.workspace.skills : []), { slug: "", name: "", content: "", isNew: true }];
          render();
        } }, "+ New skill"),
      ),
      skillCards.length ? el("div", { class: "ai-skills-list" }, ...skillCards) : el("div", { class: "form-hint" }, "No skills yet. Add reusable instructions for specific workflows."),
    ),
  );
}

/** Flat Library: every page and database with Source (parent) and orphan filters. */
function renderLibraryView() {
  const lib = state.library;
  const chips = el("div", { class: "library-filters" },
    ...libraryFilters().map((f) => el("button", {
      class: `library-chip${lib.filter === f.id ? " active" : ""}`,
      onclick: () => { lib.filter = f.id; render(); },
    }, f.label)),
  );
  const queryInput = el("input", {
    class: "form-input library-search", type: "search", placeholder: "Search the Library", value: lib.query || "",
    oninput: (e) => { lib.query = e.target.value; renderLibraryList(); },
  });
  const rowFor = (e) => {
    const source = e.parent_id && e.parent_title
      ? el("button", { class: "library-source", onclick: (ev) => { ev.stopPropagation(); openElement(e.parent_kind || "page", e.parent_id); } },
          e.parent_title)
      : el("span", { class: "library-source-empty" }, "—");
    return el("tr", { class: "library-row", onclick: () => openElement(e.kind, e.id) },
      el("td", { class: "library-name-cell" },
        renderIconEl(e.icon, e.icon_image, { className: "library-icon", color: e.icon_color }) || defaultTypeIcon(e.kind, "library-icon"),
        el("span", { class: "library-row-title" }, e.title || "Untitled"),
        e.unreferenced ? el("span", { class: "library-tag library-tag-unreferenced", title: "Not referenced from any page, database or sidebar root" }, "Unreferenced") : null,
        e.parentless ? el("span", { class: "library-tag", title: "No parent — a root Library element" }, "Parentless") : null,
      ),
      el("td", {}, source),
      el("td", { class: "library-date" }, formatLibraryDate(e.created_at)),
      el("td", { class: "library-date" }, formatLibraryDate(e.updated_at)),
    );
  };
  const listHost = el("div", { class: "library-list" });
  const renderLibraryList = () => {
    const rows = sortLibraryElements(filterLibraryElements(state.library.elements, { filter: state.library.filter, query: state.library.query }));
    if (rows.length === 0) {
      listHost.replaceChildren(el("div", { class: "placeholder library-empty" }, state.library.elements.length === 0 ? "The Library is empty — every page and database in the workspace will appear here." : "No elements match this filter."));
      return;
    }
    listHost.replaceChildren(el("table", { class: "library-table" },
      el("thead", {}, el("tr", {},
        el("th", {}, "Name"), el("th", {}, "Source"), el("th", {}, "Created"), el("th", {}, "Last edited"))),
      el("tbody", {}, ...rows.map(rowFor)),
    ));
  };
  renderLibraryList();
  return el("main", { class: "main" },
    el("div", { class: "page-container library-page", style: "max-width:none" },
      el("h1", { class: "library-heading" }, "Library"),
      renderLibraryAiWorkspace(),
      el("div", { class: "library-toolbar" }, chips, queryInput),
      listHost,
    ),
  );
}

/** Default view when nothing is selected: workspace picker, getting started, shortcuts. */
function renderWelcomeView() {
  if (!state.welcomeThemes) state.welcomeThemes = pickWelcomeThemes();
  const themeCard = (scheme) => {
    const active = state.theme.general === scheme.id;
    return el("button", {
      class: `welcome-theme-card${active ? " active" : ""}`,
      type: "button",
      title: `Use ${scheme.name} (${scheme.dark ? "dark" : "light"}) theme`,
      "aria-pressed": active ? "true" : "false",
      onclick: () => {
        updateTheme({ ...state.theme, general: scheme.id });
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
    [formatShortcutSpaced("N", APP_PLATFORM), "New page (or database)"],
    [formatShortcutSpaced("P", APP_PLATFORM), "Search pages & databases"],
    [formatShortcutSpaced("W", APP_PLATFORM), "Close tab"],
    [formatShortcutSpaced("Shift + B", APP_PLATFORM), "Cycle sidebar: expanded → compact → hidden"],
    ["/", "Insert a block (text, heading, image, link…)"],
    [formatShortcutSpaced("B", APP_PLATFORM), "Bold selected text"],
    [formatShortcutSpaced("Shift + P", APP_PLATFORM), "Super tool menu (themes, AI, zoom, Git, workspace actions)"],
    [formatShortcutSpaced("Shift + U / L / S", APP_PLATFORM), "Git push / pull / sync (Git workspaces)"],
    [formatShortcutSpaced(",", APP_PLATFORM), "Open Settings"],
  ];
  if (state.ai.prefs.enabled) {
    shortcuts.push([formatShortcutSpaced("Shift + A", APP_PLATFORM), "Open or close assistant"]);
    shortcuts.push([formatShortcutSpaced("Shift + N", APP_PLATFORM), "New assistant chat"]);
  }
  const steps = [
    { n: 1, title: "Pick a workspace folder", text: "Choose where your pages and databases live on disk. You can change it later in Settings.", action: el("button", { class: "welcome-btn primary", onclick: chooseWorkspaceFolder }, "Choose folder…") },
    { n: 2, title: "Create a page", text: "Write notes with blocks, images, links and annotations.", action: el("button", { class: "welcome-btn", onclick: () => createElement("page") }, "+ New page") },
    { n: 3, title: "Create a database", text: "Databases are tables of rows you can edit inline and query with SQL.", action: el("button", { class: "welcome-btn", onclick: () => createElement("database") }, "+ New database") },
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
              onclick: () => { state.selection = { kind: "settings" }; state.settingsTab = "themes"; render(); },
            }, "Theme settings…"),
          ),
          el("div", { class: "welcome-theme-grid" }, ...state.welcomeThemes.map(themeCard)),
        ),
        el("section", {},
          el("h2", { class: "welcome-h2" }, "Getting started"),
          el("div", { class: "welcome-steps" },
            ...steps.map((st) =>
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
            el("h2", { class: "welcome-h2" }, "Keyboard shortcuts"),
            el("div", { class: "welcome-keys" },
              ...shortcuts.map(([k, v]) => el("div", { class: "welcome-key-row" },
                el("kbd", { class: "welcome-kbd" }, k),
                el("span", { class: "welcome-key-desc" }, v),
              )),
            ),
          ),
          el("section", { class: "welcome-card" },
            el("h2", { class: "welcome-h2" }, "More"),
            el("p", { class: "welcome-p" }, "Pick an item in the sidebar, or use ",
              el("kbd", { class: "welcome-kbd" }, formatShortcutSpaced("P", APP_PLATFORM)), " to jump to any page or database."),
            el("div", { class: "welcome-actions" },
              el("button", { class: "welcome-btn", onclick: () => { state.selection = { kind: "workspace" }; render(); } }, "Workspace"),
              el("button", { class: "welcome-btn", onclick: () => { state.selection = { kind: "settings" }; render(); } }, "Settings"),
            ),
          ),
        ),
      ),
    ),
  );
}

async function openBoardCard(pageId) {
  if (!pageId) return;
  if (!boardCardUsesModal(window.innerWidth)) { await openElement("page", pageId); return; }
  const prevSelection = state.cardModal ? state.cardModal.previous.selection : state.selection;
  const prevScroll = state.cardModal ? state.cardModal.previous.scroll : (document.querySelector("main.main")?.scrollTop || 0);
  let r = null;
  try { r = await api.request("page", { id: pageId }); } catch { r = null; }
  if (!r || !r.ok || !r.result) { showToast((r && r.error) || "Could not open card page"); return; }
  state.cardModal = { pageId, fullscreen: !!state.cardModal?.fullscreen, previous: { selection: prevSelection, scroll: prevScroll } };
  state.selection = { kind: "page", id: pageId, data: r.result, error: "" };
  state.revision = null;
  renderCardModal();
}

async function closeCardModal(reload = true) {
  const modal = state.cardModal;
  if (!modal) return;
  if (bodySaveTimer) {
    clearTimeout(bodySaveTimer);
    bodySaveTimer = null;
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

function renderCardModal() {
  const modal = state.cardModal;
  if (!modal) return;
  let overlay = document.querySelector(".card-modal-overlay");
  if (!overlay) {
    overlay = el("div", { class: "card-modal-overlay" });
    overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) closeCardModal(); });
    document.body.append(overlay);
  }
  overlay.classList.toggle("fullscreen", !!modal.fullscreen);
  const title = state.selection.kind === "page" && state.selection.data ? (state.selection.data.title || "Untitled") : "Card";
  const fsBtn = el("button", {
    class: "card-modal-btn card-modal-fullscreen mi", type: "button",
    title: modal.fullscreen ? "Exit fullscreen" : "Fullscreen",
    "aria-label": modal.fullscreen ? "Exit fullscreen" : "Fullscreen",
    onclick: () => { modal.fullscreen = !modal.fullscreen; renderCardModal(); },
  }, modal.fullscreen ? "fullscreen_exit" : "fullscreen");
  const closeBtn = el("button", {
    class: "card-modal-btn card-modal-close mi", type: "button", title: "Close", "aria-label": "Close card",
    onclick: () => closeCardModal(),
  }, "close");
  const toolbar = el("div", { class: "card-modal-toolbar" },
    el("span", { class: "card-modal-title" }, title),
    fsBtn,
    closeBtn,
  );
  const body = el("div", { class: "card-modal-body" }, renderMainContent());
  overlay.replaceChildren(el("div", { class: "card-modal-panel" }, toolbar, body));
}

function render() {
  closeDbRowMenu();
  const modal = state.cardModal;
  const modalSelection = modal ? state.selection : null;
  if (modal) state.selection = modal.previous.selection;
  const app = document.querySelector("#app");
  app.style.setProperty("--sidebar-width", `${state.sidebarWidth}px`);
  app.dataset.aiPlacement = aiPanelPlacement();
  const sidebar = state.sidebarMode === "hidden" ? null : renderSidebar();
  if (sidebar && state.sidebarMode === "expanded") sidebar.append(renderSidebarResizer(sidebar));
  const panel = state.propsPanelOpen ? renderPropsPanel(state.selection) : null;
  const oldPanel = aiPanelEl;
  const oldOpen = !!(oldPanel && oldPanel.classList.contains("open") && !oldPanel.classList.contains("closing"));
  const contentBody = el("div", { class: "content-body" },
    el("div", { class: "content-main" },
      renderViewTopbarRow(),
      panel,
      el("div", { class: "main-row" }, renderMain()),
    ),
  );
  app.replaceChildren(
    ...(sidebar ? [sidebar] : []),
    el(
      "div",
      { class: "content" },
      renderTopStrip(),
      contentBody,
      renderGitProgressDock(),
    ),
  );
  syncAiPanel(contentBody, oldPanel, oldOpen);
  if (modal) {
    state.selection = modalSelection;
    renderCardModal();
  }
  // Keep the active sidebar item visible (expanded ancestors + scrolled into view).
  requestAnimationFrame(() => {
    const active = document.querySelector(".sidebar-row.active");
    if (active) active.scrollIntoView({ block: "nearest" });
    const aiMessages = document.querySelector(".ai-messages");
    if (aiMessages) aiMessages.scrollTop = aiMessages.scrollHeight;
  });
}

/** Full-bleed cover banner, rendered in the app frame directly under the view
 *  top bar (100% width, fixed height, spans the whole content column). */
function renderCoverBanner(kind, id, data) {
  const isPage = kind === "page";
  const cover = isPage ? data?.properties?.cover : data?.cover;
  if (!cover) return null; // no cover: "+ Add cover" lives inline in the view chrome
  const coverPos = coverPosOf(kind, data);
  const isGradient = coverKind(cover) === "gradient";
  const img = isGradient
    ? el("div", { class: "view-cover-img view-cover-gradient", style: `background: ${coverGradient(cover)}` })
    : el("img", {
        class: "view-cover-img", src: attachmentUrl(cover), alt: "", draggable: "false",
        style: `object-position: 50% ${coverPos}%`,
      });
  if (!isGradient) img.onmousedown = (e) => startCoverReposition(e, kind, id, data, img);
  return el("div", { class: "view-cover" },
    img,
    el("div", { class: "view-cover-actions" },
      el("button", { class: "view-cover-btn", title: "Change cover", onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); openCoverPopover(e.currentTarget, kind, id, cover, "upload"); } }, "Change image"),
      el("button", { class: "view-cover-btn", title: "Choose a color gradient", onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); openCoverPopover(e.currentTarget, kind, id, cover, "gradient"); } }, "Gradient"),
      el("button", { class: "view-cover-btn", title: "Remove cover", onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); setViewCover(kind, id, null); } }, "Remove"),
    ),
  );
}

/** View top bar (breadcrumbs + favorite + ⋯) + cover banner, in the app frame. */
function renderViewTopbarRow() {
  const sel = state.selection;
  let bar = null, fullWidth = false;
  if (sel.kind === "page" && sel.data) {
    bar = renderViewTopbar(sel, { kind: "page", id: sel.id, data: sel.data, title: sel.data.title || "" });
    fullWidth = !!(sel.data.properties && sel.data.properties.full_width);
  } else if (sel.kind === "database" && sel.data) {
    const sidEl = state.elements.find((e) => e.kind === "database" && e.id === sel.id);
    const data = { favorite: !!sidEl?.favorite, cover: sel.data.cover ?? sidEl?.cover ?? null, cover_pos: sel.data.cover_pos ?? sidEl?.cover_pos ?? null };
    bar = renderViewTopbar(sel, { kind: "database", id: sel.id, data, title: sel.data.name || "Untitled database" });
  }
  if (!bar) return null;
  return el("div", { class: `view-frame${fullWidth ? " full" : ""}` }, bar);
}

/** Cover banner for the current selection (inside the scrolling page content). */
function renderViewCoverSlot() {
  const sel = state.selection;
  if (sel.kind === "page" && sel.data) return renderCoverBanner("page", sel.id, sel.data);
  if (sel.kind === "database" && sel.data) {
    const sidEl = state.elements.find((e) => e.kind === "database" && e.id === sel.id);
    const data = { cover: sel.data.cover ?? sidEl?.cover ?? null, cover_pos: sel.data.cover_pos ?? sidEl?.cover_pos ?? null };
    return renderCoverBanner("database", sel.id, data);
  }
  return null;
}

/** Drag handle on the sidebar's right edge — resizes it (persisted). */
function renderSidebarResizer(sidebarEl) {
  const rz = el("div", { class: "sidebar-resizer", title: "Drag to resize · double-click to reset" });
  rz.addEventListener("mousedown", (startEv) => {
    startEv.preventDefault();
    const startX = startEv.clientX;
    const startW = state.sidebarWidth;
    rz.classList.add("dragging");
    document.body.classList.add("resizing-sidebar");
    const onMove = (ev) => {
      const w = Math.max(180, Math.min(640, Math.round(startW + (ev.clientX - startX))));
      state.sidebarWidth = w;
      document.querySelector("#app").style.setProperty("--sidebar-width", `${w}px`);
    };
    const onUp = () => {
      rz.classList.remove("dragging");
      document.body.classList.remove("resizing-sidebar");
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
      localStorage.setItem("baseless.sidebarWidth", String(state.sidebarWidth));
    };
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  });
  rz.addEventListener("dblclick", () => {
    state.sidebarWidth = 250;
    document.querySelector("#app").style.setProperty("--sidebar-width", "250px");
    localStorage.setItem("baseless.sidebarWidth", "250");
  });
  return rz;
}

// Close the block context menu on outside click / Escape.
document.addEventListener("scroll", () => { if (slash) renderSlashMenu(); }, true);
window.addEventListener("resize", () => {
  if (slash) renderSlashMenu();
  if (state.sidebarMode === "compact" && compactRecentLimit(window.innerHeight) !== lastCompactRecentLimit) render();
  refreshAiPlacement();
});
document.addEventListener("mousedown", (e) => {
  if (state.sidebarOverlayOpen && !e.target.closest?.(".sidebar-hover-panel") && !e.target.closest?.(".compact-overlay-btn")) closeSidebarOverlay();
  if (blockMenu && !e.target.closest?.(".block-menu") && !e.target.closest?.(".block-handle")) closeBlockMenu();
  if (slash && !e.target.closest?.(".slash-menu") && !e.target.closest?.(".block-editable")) closeSlash();
  if (iconPicker && !e.target.closest?.(".icon-picker") && !e.target.closest?.(".icon-btn") && !e.target.closest?.(".icon-picker-anchor")) closeIconPicker();
  if (sidebarMenu && !e.target.closest?.(".sidebar-menu") && !e.target.closest?.(".sidebar-dots")) closeSidebarMenu();
  if (state.pageMenu && !e.target.closest?.(".page-menu") && !e.target.closest?.(".page-more-btn")) closePageMenu();
  if (workspaceMenuEl && !workspaceMenuEl.contains(e.target) && !e.target.closest?.(".workspace-btn")) closeWorkspaceMenu();
  if (tableCtxMenuEl && !tableCtxMenuEl.contains(e.target)) closeTableCtxMenu();
  if (linkPagePicker && !e.target.closest?.(".linkpage-picker") && !e.target.closest?.(".slash-menu")) closeLinkPagePicker();
  if (sidebarRename && !e.target.closest?.(".sidebar-rename")) closeSidebarRename();
});
document.addEventListener("keydown", (e) => {
  if (superMenu) {
    if (e.key === "Escape") { e.preventDefault(); closeSuperMenu(); }
    return;
  }
  if (isSuperMenuShortcut(e)) {
    e.preventDefault();
    openSuperMenu("main");
    return;
  }
  if (fuzzy) {
    if (e.key === "Escape") { e.preventDefault(); closeFuzzyFinder(); }
    return;
  }
  if (newPageMenu) { newPageMenu.onKey(e); if (!newPageMenu) return; return; }
  // Compact sidebar: Ctrl/Cmd+Shift+1..5 jumps to the visible recent page/database.
  const recentIdx = compactRecentShortcutIndex(e);
  if (recentIdx && state.sidebarMode === "compact") {
    const ae = document.activeElement;
    if (!(ae?.matches?.("input, textarea") || ae?.isContentEditable)) {
      const entry = compactRecentEntries()[recentIdx];
      if (entry) {
        e.preventDefault();
        openElement(entry.kind, entry.id);
        return;
      }
    }
  }
  // Assistant shortcuts: Ctrl/Cmd+Shift+A opens chat; Ctrl/Cmd+Shift+N starts a new chat.
  if (isAiChatShortcut(e)) {
    e.preventDefault();
    toggleAiChat();
    return;
  }
  if (isNewAiChatShortcut(e)) {
    e.preventDefault();
    startNewAiChat();
    return;
  }
  // Ctrl/Cmd+, opens Settings.
  if (isSettingsShortcut(e)) {
    e.preventDefault();
    state.selection = { kind: "settings" };
    render();
    return;
  }
  // Git shortcuts: Ctrl/Cmd+Shift+U push, +L pull, +S sync.
  const gitAction = gitShortcutAction(e);
  if (gitAction) {
    const ae = document.activeElement;
    if (ae?.matches?.("input, textarea") || ae?.isContentEditable) return;
    e.preventDefault();
    triggerGitSync(gitAction);
    return;
  }
  // Ctrl/Cmd+Shift+B (any layout; Ctrl/Cmd+\ alias): cycle sidebar modes.
  if (isSidebarToggleShortcut(e)) {
    e.preventDefault();
    toggleSidebar();
    return;
  }
  // Ctrl/Cmd+W: close the active tab.
  if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "w") {
    if (document.activeElement?.matches?.("input, textarea")) return;
    if (state.activeTab >= 0 && state.tabs[state.activeTab]) {
      e.preventDefault();
      closeTab(state.activeTab);
    }
    return;
  }
  // Ctrl/Cmd+P: fuzzy finder over pages and databases.
  if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "p") {
    if (document.activeElement?.matches?.("input, textarea")) return;
    e.preventDefault();
    openFuzzyFinder();
    return;
  }
  // New page shortcut: Ctrl/Cmd+N opens the page-or-database menu (then P / D).
  if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "n") {
    if (document.activeElement?.matches?.("input, textarea")) return;
    e.preventDefault();
    openNewPageMenu();
    return;
  }
  // Ctrl/Cmd+Z: undo a page edit; Ctrl/Cmd+Shift+Z or Ctrl+Y: redo.
  if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key.toLowerCase() === "z" || e.key.toLowerCase() === "y")) {
    const ae = document.activeElement;
    if (ae?.matches?.("input, textarea")) return; // let native input undo work
    const sel = state.selection;
    if (sel.kind === "page" && sel.data && !currentReadonly()) {
      e.preventDefault();
      if (e.key.toLowerCase() === "y" || e.shiftKey) redoPage(sel.id);
      else undoPage(sel.id);
      return;
    }
  }
  if (e.key === "Escape") { closeNewPageMenu(); closeBlockMenu(); closeSlash(); closeIconPicker(); closeSidebarMenu(); closeSidebarRename(); hideFormatBar(); closePageMenu(); closeLinkPagePicker(); closeWorkspaceMenu(); closeTableCtxMenu(); closeSidebarOverlay(); clearBlockSelection(); }
  // Marquee-selected blocks with focus outside an editable: Delete removes them.
  if ((e.key === "Backspace" || e.key === "Delete") && state.selectedBlocks.size > 0) {
    const ae = document.activeElement;
    const inEditable = ae?.closest?.('[contenteditable="true"]') || ae?.matches?.("input, textarea");
    const sel = window.getSelection();
    if (!inEditable && (!sel || sel.isCollapsed)) {
      e.preventDefault();
      deleteSelectedBlocks();
    }
  }
});

// ---------------------------------------------------------------------------
// Selection formatting toolbar (B, I, U, S, code, link, highlight, clear)
// ---------------------------------------------------------------------------
let fmtBar = null; // { editable, blockUid }
let fmtLinkInput = false;
let fmtSavedRange = null; // the selection range while the link URL input is focused

function editableFromSelection() {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
  // A selection spanning several blocks isn't a single editable: the inline
  // format toolbar doesn't apply there (it works per textual range).
  if (isMultiBlockSelection()) return null;
  const n = sel.anchorNode;
  const el = n && (n.nodeType === Node.ELEMENT_NODE ? n : n.parentElement);
  const editable = el?.closest?.('[contenteditable="true"]');
  if (!editable) return null;
  // Not in code/raw blocks (they are plain text) — formatting doesn't apply there.
  const row = editable.closest(".block-row");
  if (!row || row.classList.contains("block-code") || row.classList.contains("block-raw") || row.classList.contains("block-divider")) return null;
  return editable;
}

function hideFormatBar() {
  fmtBar = null;
  fmtLinkInput = false;
  fmtSavedRange = null;
  document.querySelector(".fmt-bar")?.remove();
}

function showFormatBar(editable) {
  const row = editable.closest(".block-row");
  const uid = row?.dataset.blockUid;
  const sel = window.getSelection();
  const rect = sel.rangeCount ? sel.getRangeAt(0).getBoundingClientRect() : null;
  if (!rect || (rect.width === 0 && rect.height === 0)) { hideFormatBar(); return; }
  fmtBar = { editable, blockUid: uid };
  renderFormatBar(rect);
}

function renderFormatBar(rect) {
  document.querySelector(".fmt-bar")?.remove();
  if (!fmtBar) return;
  const bar = el("div", { class: "fmt-bar" });
  const B = (label, title, onClick, extra) =>
    el("button", {
      class: `fmt-btn${extra ? " " + extra : ""}`,
      title,
      onmousedown: (e) => { e.preventDefault(); onClick(); },
    }, label);

  bar.append(
    B("B", "Bold", () => applyInlineFormat("bold"), "fmt-bold"),
    B("I", "Italic", () => applyInlineFormat("italic"), "fmt-italic"),
    B("U", "Underline", () => applyInlineFormat("underline"), "fmt-underline"),
    B("S", "Strikethrough", () => applyInlineFormat("strike"), "fmt-strike"),
    B("</>", "Code", () => applyInlineFormat("code"), "fmt-code"),
    B("🔗", "Link", () => {
      const s = window.getSelection();
      fmtSavedRange = s.rangeCount ? s.getRangeAt(0).cloneRange() : null;
      fmtLinkInput = true;
      renderFormatBar(rect);
    }),
    B("🖍", `Highlight (${state.theme.highlightColor})`, () => applyInlineFormat("highlight", state.theme.highlightColor), "fmt-hl"),
    B("▾", "Choose highlight color", () => toggleHighlightPalette(bar, "highlight"), "fmt-hl-more"),
    B("A", "Text color", () => toggleHighlightPalette(bar, "color"), "fmt-color"),
    B("✕", "Clear formatting", () => applyInlineFormat("clear"), "fmt-clear"),
  );
  if (fmtLinkInput) {
    const input = el("input", { class: "fmt-link-input", type: "text", placeholder: "https://…" });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); const url = input.value.trim(); if (url) applyInlineFormat("link", url); }
      if (e.key === "Escape") { fmtLinkInput = false; hideFormatBar(); }
    });
    bar.append(input);
    requestAnimationFrame(() => input.focus());
  }
  document.body.append(bar);
  requestAnimationFrame(() => {
    const r = bar.getBoundingClientRect();
    let left = rect.left + rect.width / 2 - r.width / 2;
    left = Math.max(8, Math.min(window.innerWidth - r.width - 8, left));
    let top = rect.top - r.height - 8;
    if (top < 8) top = rect.bottom + 8;
    bar.style.left = `${Math.round(left)}px`;
    bar.style.top = `${Math.round(top)}px`;
  });
}

let activePalette = null; // { mode: "highlight"|"color", bar }

function toggleHighlightPalette(bar, mode = "highlight") {
  if (activePalette && activePalette.mode === mode) {
    bar.querySelector(".hl-palette")?.remove();
    activePalette = null;
    return;
  }
  bar.querySelector(".hl-palette")?.remove();
  activePalette = { mode, bar };
  const pal = el("div", { class: `hl-palette pale-${mode}` });
  for (const color of HIGHLIGHT_COLORS) {
    pal.append(
      el("button", {
        class: `hl-swatch ${mode === "color" ? `fg-swatch fg-${color}` : `hl-${color}`}${mode === "highlight" && color === state.theme.highlightColor ? " default-hl" : ""}`,
        title: color === state.theme.highlightColor && mode === "highlight" ? `${color} (default)` : color,
        "data-color": color,
        onmousedown: (e) => {
          e.preventDefault();
          applyInlineFormat(mode, color);
          pal.remove();
          activePalette = null;
        },
      }, mode === "color" ? "A" : ""),
    );
  }
  bar.append(pal);
}

/** Re-derive the block's markdown from the (mutated) editable and schedule a save. */
function commitEditable(editable) {
  const row = editable.closest(".block-row");
  const uid = row?.dataset.blockUid;
  const block = editorBlocks().find((b) => String(b.__uid) === String(uid));
  if (!block) return;
  const md = domToMarkdown(editable);
  editable.__raw = md;
  block.text = md;
  blocksCommit();
  setActiveBlock(block.__uid);
}

function selectionInside(editable) {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
  const range = sel.getRangeAt(0);
  if (!editable.contains(range.commonAncestorContainer)) return null;
  return range;
}

function restoreSelection(range) {
  const sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(range);
}

function applyInlineFormat(kind, value) {
  // While the link URL input was focused, the document selection was lost:
  // restore the range captured when the Link button was pressed.
  if (kind === "link" && fmtSavedRange) {
    const sel0 = window.getSelection();
    sel0.removeAllRanges();
    sel0.addRange(fmtSavedRange);
  }
  // A selection spanning several blocks is formatted fragment-by-block.
  if (isMultiBlockSelection()) {
    applyFormatToMultiBlockSelection(kind, value);
    return;
  }
  const editable = fmtBar?.editable;
  if (!editable || !editable.isConnected) { hideFormatBar(); return; }
  const range = selectionInside(editable);
  if (!range) { hideFormatBar(); return; }
  const sel = window.getSelection();
  if (kind === "clear") {
    // Unwrap every formatting ancestor of the selection up to the editable
    // (innermost first), replacing each with its plain text.
    const FORMAT_TAGS = "strong,em,u,s,strike,del,code,mark,a,b,i,span[data-color]";
    let anchor = range.commonAncestorContainer;
    let el = anchor.nodeType === Node.ELEMENT_NODE ? anchor : anchor.parentElement;
    let textNode = null;
    for (let guard = 0; guard < 12; guard++) {
      const f = el?.closest?.(FORMAT_TAGS);
      if (!f || !editable.contains(f)) break;
      const text = document.createTextNode(f.textContent || "");
      f.replaceWith(text);
      textNode = text;
      el = text.parentElement || editable;
    }
    if (textNode) {
      const r = document.createRange();
      r.selectNodeContents(textNode);
      sel.removeAllRanges();
      sel.addRange(r);
    }
    commitEditable(editable);
    hideFormatBar();
    return;
  }
  if (kind === "bold" || kind === "italic" || kind === "underline" || kind === "strike") {
    document.execCommand("styleWithCSS", false, false);
    const cmd = { bold: "bold", italic: "italic", underline: "underline", strike: "strikeThrough" }[kind];
    document.execCommand(cmd, false, null);
    commitEditable(editable);
    rerenderFormatBar();
    return;
  }
  if (kind === "code" || kind === "highlight" || kind === "link" || kind === "color") {
    // If the selection is already inside a mark / color span, just recolor it.
    if (kind === "highlight" || kind === "color") {
      const n = range.commonAncestorContainer;
      const pe = n.nodeType === Node.ELEMENT_NODE ? n : n.parentElement;
      const existing = pe?.closest?.(kind === "highlight" ? "mark" : 'span[data-color]');
      if (existing && editable.contains(existing)) {
        existing.setAttribute("data-color", value);
        existing.className = `${kind === "highlight" ? "hl" : "fg"}-${value}`;
        commitEditable(editable);
        rerenderFormatBar();
        return;
      }
    }
    const tag = kind === "code" ? "CODE" : kind === "highlight" ? "MARK" : kind === "color" ? "SPAN" : "A";
    const wrapper = document.createElement(tag);
    if (kind === "highlight") { wrapper.setAttribute("data-color", value); wrapper.className = `hl-${value}`; }
    if (kind === "color") { wrapper.setAttribute("data-color", value); wrapper.className = `fg-${value}`; }
    if (kind === "link") { wrapper.setAttribute("href", value); wrapper.setAttribute("target", "_blank"); }
    const frag = range.extractContents();
    wrapper.appendChild(frag);
    range.insertNode(wrapper);
    const r = document.createRange();
    r.selectNodeContents(wrapper);
    sel.removeAllRanges();
    sel.addRange(r);
    // If the link input had focus, give focus back to the block so selection
    // changes are observed normally again (and don't re-mount the input).
    if (kind === "link") fmtLinkInput = false;
    if (document.activeElement?.closest?.(".fmt-bar")) document.activeElement.blur();
    commitEditable(editable);
    rerenderFormatBar();
    return;
  }
}

function rerenderFormatBar() {
  if (!fmtBar) return;
  const sel = window.getSelection();
  const rect = sel.rangeCount ? sel.getRangeAt(0).getBoundingClientRect() : null;
  if (!rect) { hideFormatBar(); return; }
  renderFormatBar(rect);
}

document.addEventListener("selectionchange", () => {
  // Clicking inside our own toolbar must not dismiss it.
  if (document.activeElement?.closest?.(".fmt-bar")) return;
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
    if (fmtBar) hideFormatBar();
    return;
  }
  // Multi-block selection: the same toolbar works, applied per block.
  if (isMultiBlockSelection()) {
    if (fmtBar && fmtBar.multi) return;
    const rect = window.getSelection().getRangeAt(0).getBoundingClientRect();
    if (!rect || (rect.width === 0 && rect.height === 0)) { hideFormatBar(); return; }
    fmtBar = { multi: true };
    renderFormatBar(rect);
    return;
  }
  const editable = editableFromSelection();
  if (!editable) { hideFormatBar(); return; }
  if (fmtBar && fmtBar.editable === editable) return; // already shown for this block
  showFormatBar(editable);
});

/** Replace only the <main> panel (editor interactions keep the sidebar intact). */
function rerenderMain() {
  teardownPageToc();
  closeDbRowMenu();
  if (state.cardModal) {
    const oldModalMain = document.querySelector(".card-modal-body > main.main");
    if (!oldModalMain) { render(); return; }
    const scrollModal = oldModalMain.scrollTop;
    const freshModal = renderMain();
    oldModalMain.replaceWith(freshModal);
    freshModal.scrollTop = scrollModal;
    const titleEl = document.querySelector(".card-modal-title");
    if (titleEl && state.selection.kind === "page" && state.selection.data) titleEl.textContent = state.selection.data.title || "Untitled";
    return;
  }
  const old = document.querySelector("main.main");
  if (!old) { render(); return; }
  const scroll = old.scrollTop;
  // Keep the database tables' horizontal scroll positions across the rebuild.
  const hscroll = [...old.querySelectorAll(".db-table-editor .tablewrap")].map((w) => w.scrollLeft);
  const fresh = renderMain();
  old.replaceWith(fresh);
  fresh.scrollTop = scroll;
  const restoreH = () => {
    const wraps = [...fresh.querySelectorAll(".db-table-editor .tablewrap")];
    wraps.forEach((w, i) => { if (hscroll[i] && w.scrollLeft !== hscroll[i]) w.scrollLeft = hscroll[i]; });
    refreshDbScrollAffordances(fresh);
  };
  restoreH();
  requestAnimationFrame(restoreH);
  // The view top bar + cover banner live in the left column; refresh them too.
  const host = document.querySelector(".content-main");
  const frame = host?.querySelector(":scope > .view-frame");
  const nextFrame = renderViewTopbarRow();
  if (frame && nextFrame) frame.replaceWith(nextFrame);
  else if (frame && !nextFrame) frame.remove();
  else if (!frame && nextFrame && host) host.prepend(nextFrame);
}

// ---- Fuzzy finder (Ctrl/Cmd+P): search + preview ---------------------------
let fuzzy = null; // { overlay, input, listEl, previewEl, results, selected, seq, previewSeq, ... }

function closeFuzzyFinder() {
  if (!fuzzy) return;
  clearTimeout(fuzzy.searchTimer);
  clearTimeout(fuzzy.previewTimer);
  fuzzy.overlay.remove();
  fuzzy = null;
}

function fuzzyElementHit(e) {
  return { kind: e.kind, id: e.id, title: e.title || "", icon: e.icon || null, icon_image: e.icon_image || null, icon_color: e.icon_color || null, path: e.path || null, snippet: "", score: 0 };
}

/** Title with matched character positions wrapped in <mark>. */
function fuzzyHighlightedTitle(title, positions) {
  const text = String(title || "");
  const set = new Set(positions || []);
  if (!set.size) return [text];
  const out = [];
  let buf = "";
  let inMark = false;
  for (let i = 0; i < text.length; i++) {
    const m = set.has(i);
    if (m !== inMark) {
      if (buf) out.push(inMark ? el("mark", { class: "fuzzy-mark" }, buf) : buf);
      buf = "";
      inMark = m;
    }
    buf += text[i];
  }
  if (buf) out.push(inMark ? el("mark", { class: "fuzzy-mark" }, buf) : buf);
  return out;
}

function fuzzySubtitle(hit) {
  // Row pages: show the database they belong to, then the matched property/content.
  const head = hit.parent_title ? `${hit.parent_title} › ` : "";
  if (hit.snippet) return `${head}${hit.snippet}`;
  if (hit.parent_title) return `${hit.parent_title} › Row`;
  const chain = breadcrumbChain(state.elements, hit.kind, hit.id);
  if (chain.length > 1) return chain.slice(0, -1).map((c) => c.title || "Untitled").join(" › ");
  return hit.kind === "database" ? "Database" : "Page";
}

function renderFuzzyList() {
  if (!fuzzy) return;
  const { listEl, results, selected } = fuzzy;
  if (!results.length) {
    listEl.replaceChildren(el("div", { class: "fuzzy-empty" }, fuzzy.query ? "No results" : "No pages yet"));
    return;
  }
  const rows = results.map((hit, i) => {
    const iconEl = renderIconEl(hit.icon, hit.icon_image, { className: "fuzzy-icon", color: hit.icon_color });
    const row = el("div", {
      class: `fuzzy-item${i === selected ? " active" : ""}`,
      "data-index": String(i),
      onmousedown: (e) => {
        if (e.button === 1) { e.preventDefault(); fuzzyOpen(hit, true); return; }
        if (e.button !== 0) return;
        e.preventDefault();
        fuzzyOpen(hit, fuzzy.openInNewTab || e.ctrlKey || e.metaKey || e.shiftKey);
      },
    },
      el("span", { class: "fuzzy-item-icon" }, iconEl || defaultTypeIcon(hit.kind, "fuzzy-icon-default")),
      el("span", { class: "fuzzy-item-main" },
        el("span", { class: "fuzzy-item-title" }, ...fuzzyHighlightedTitle(hit.title || hit.id, hit.matchPositions)),
        el("span", { class: "fuzzy-item-sub" }, fuzzySubtitle(hit)),
      ),
    );
    return row;
  });
  listEl.replaceChildren(...rows);
  const active = listEl.querySelector(".fuzzy-item.active");
  active?.scrollIntoView({ block: "nearest" });
}

function fuzzySelect(index) {
  if (!fuzzy || !fuzzy.results.length) return;
  const n = fuzzy.results.length;
  fuzzy.selected = ((index % n) + n) % n;
  renderFuzzyList();
  scheduleFuzzyPreview();
}

function fuzzyOpen(hit, newTab) {
  if (!hit) return;
  closeFuzzyFinder();
  openElement(hit.kind, hit.id, { newTab: !!newTab });
}

// ---- Preview pane ----
function renderPreviewBlocks(blocks) {
  const wrap = el("div", { class: "fuzzy-pv-blocks" });
  const out = [];
  for (const b of (blocks || []).slice(0, 20)) {
    const type = b.type;
    if (type === "divider") { out.push(el("hr", { class: "fuzzy-pv-hr" })); continue; }
    if (type === "link") {
    return el("div", rowAttrs(), controls(), renderLinkBlock(block));
  }
  if (type === "pagelink") {
      const mm = /^\[\[([^\]]+)\]\]$/.exec((b.text || "").trim());
      const target = mm ? state.elements.find((e) => e.id === mm[1]) : null;
      const iconEl = target ? renderIconEl(target.icon, target.icon_image, { className: "pagelink-block-icon", color: target.icon_color }) : null;
      out.push(el("div", { class: "pagelink-block" }, iconEl || defaultTypeIcon("page", "pagelink-block-icon"), el("span", { class: "pagelink-block-title" }, target?.title || (mm ? mm[1] : "Missing page"))));
      continue;
    }
    if (type === "image") {
      const info = parseImageLine(b.text || "");
      if (info) out.push(el("img", { class: "fuzzy-pv-img", src: attachmentUrl(info.path), alt: info.alt || "" }));
      continue;
    }
    const html = (text) => { const d = el("div"); d.innerHTML = renderInlineHtml(text || ""); return d; };
    if (type === "code") {
      out.push(el("pre", { class: "fuzzy-pv-code" }, b.text || ""));
      continue;
    }
    const tag = { h1: "h1", h2: "h2", h3: "h3", h4: "h4", quote: "blockquote" }[type] || "p";
    const node = el(tag, { class: `fuzzy-pv-${tag}` });
    if (type === "bullet" || type === "numbered" || type === "todo") {
      const pre = type === "bullet" ? "• " : type === "todo" ? (b.checked ? "☑ " : "☐ ") : "";
      if (pre) node.append(pre);
    }
    node.append(html(b.text));
    out.push(node);
  }
  wrap.append(...out);
  return wrap;
}

function renderFuzzyPreviewLoading(hit) {
  if (!fuzzy) return;
  fuzzy.previewEl.replaceChildren(el("div", { class: "fuzzy-pv-placeholder" }, "Loading preview…"));
}

async function loadFuzzyPreview() {
  if (!fuzzy) return;
  const hit = fuzzy.results[fuzzy.selected];
  if (!hit) { fuzzy.previewEl.replaceChildren(el("div", { class: "fuzzy-pv-placeholder" }, "Nothing to preview")); return; }
  const seq = ++fuzzy.previewSeq;
  renderFuzzyPreviewLoading(hit);
  const req = hit.kind === "page" ? api.request("page", { id: hit.id }) : api.request("table", { tableId: hit.id });
  const r = await req;
  if (!fuzzy || seq !== fuzzy.previewSeq) return; // stale or closed
  if (!fuzzy.results[fuzzy.selected] || fuzzy.results[fuzzy.selected].id !== hit.id) return;
  if (!r.ok) { fuzzy.previewEl.replaceChildren(el("div", { class: "fuzzy-pv-placeholder" }, "Couldn't load preview")); return; }
  const d = r.result;
  if (hit.kind === "page") {
    const iconEl = renderIconEl(d.properties?.icon ?? hit.icon, d.properties?.icon_image ?? hit.icon_image, { className: "fuzzy-pv-icon", color: d.properties?.icon_color ?? hit.icon_color });
    const blocks = d.blocks || [];
    const isRowPage = !!d.row;
    const parts = [
      el("div", { class: "fuzzy-pv-head" }, iconEl || defaultTypeIcon("page", "fuzzy-pv-icon"), el("span", { class: "fuzzy-pv-title" }, d.title || hit.title || "Untitled")),
    ];
    if (isRowPage) {
      // A row page's properties are the database columns: show label + value.
      const dbName = hit.parent_title || state.elements.find((e) => e.id === d.row.table_id)?.title || "";
      if (dbName) parts.push(el("div", { class: "fuzzy-pv-meta" }, `Row in ${dbName}`));
      const props = (d.row_properties || []).filter((p) => !isTitleColumnDef({ key: p.name }));
      if (props.length) {
        const meta = {};
        for (const p of props) if (p.config && p.config.options) meta[p.name] = optionColorMap(p.config.options);
        parts.push(el("div", { class: "fuzzy-pv-props" }, ...props.map((p) => {
          const v = p.value;
          let valEl;
          if (Array.isArray(v)) {
            const pills = v.map((x) => (p.type === "multi_select" || p.type === "select" ? propertyPill(String(x), meta[p.name]?.[String(x)]) : el("span", { class: "chip" }, String(x))));
            valEl = el("span", { class: "fuzzy-pv-prop-v" }, pills.length ? pills : "—");
          } else if (typeof v === "boolean") {
            valEl = el("span", { class: "fuzzy-pv-prop-v" }, v ? "✓" : "—");
          } else if (v != null && v !== "") {
            valEl = el("span", { class: "fuzzy-pv-prop-v" }, String(v));
          } else {
            valEl = el("span", { class: "fuzzy-pv-prop-v muted" }, "—");
          }
          const typeDef = PROPERTY_TYPES.find((t) => t.id === p.type);
          const icon = (p.config && p.config.icon) || typeDef?.icon || "segment";
          return el("div", { class: "fuzzy-pv-prop" },
            el("span", { class: "fuzzy-pv-prop-k" }, el("span", { class: "prop-type-icon mi" }, icon), " ", p.label || p.name),
            valEl,
          );
        })));
      }
    }
    if (blocks.length) parts.push(renderPreviewBlocks(blocks));
    else if (!isRowPage) parts.push(el("div", { class: "fuzzy-pv-placeholder" }, "Empty page"));
    else parts.push(el("div", { class: "fuzzy-pv-placeholder" }, "No content"));
    fuzzy.previewEl.replaceChildren(...parts);
  } else {
    const sidEl = state.elements.find((e) => e.kind === "database" && e.id === hit.id);
    const iconEl = renderIconEl(d.icon ?? hit.icon, d.icon_image ?? hit.icon_image, { className: "fuzzy-pv-icon", color: sidEl?.icon_color ?? hit.icon_color });
    const cols = d.columns || [], rows = (d.rows || []).slice(0, 8);
    const tableHead = el("thead", {}, el("tr", {}, ...cols.map((c) => el("th", {}, String(c)))));
    const tableBody = el("tbody", {}, ...rows.map((row) =>
      el("tr", {}, ...cols.map((c) => {
        const v = row[c];
        return el("td", {}, v == null ? "" : Array.isArray(v) ? v.join(", ") : typeof v === "object" ? JSON.stringify(v) : String(v));
      })),
    ));
    const table = rows.length
      ? el("div", { class: "fuzzy-pv-tablewrap" },
          el("table", { class: "fuzzy-pv-table" }, tableHead, tableBody))
      : el("div", { class: "fuzzy-pv-placeholder" }, "No rows");
    fuzzy.previewEl.replaceChildren(
      el("div", { class: "fuzzy-pv-head" }, iconEl || defaultTypeIcon("database", "fuzzy-pv-icon"), el("span", { class: "fuzzy-pv-title" }, d.name || hit.title || "Untitled database")),
      el("div", { class: "fuzzy-pv-meta" }, `${(d.rows || []).length} row(s)${(d.rows || []).length > 8 ? " · showing first 8" : ""}`),
      table,
    );
  }
}

function scheduleFuzzyPreview() {
  if (!fuzzy) return;
  clearTimeout(fuzzy.previewTimer);
  fuzzy.previewTimer = setTimeout(loadFuzzyPreview, 120);
}

async function runFuzzySearch(query) {
  if (!fuzzy) return;
  fuzzy.query = query;
  const seq = ++fuzzy.seq;
  const trimmed = query.trim();
  let hits;
  if (!trimmed) {
    hits = state.elements.map(fuzzyElementHit);
  } else {
    let r;
    try {
      r = await api.request("search", { query: trimmed, limit: 50 });
    } catch (err) {
      if (!fuzzy || seq !== fuzzy.seq) return;
      r = { ok: false, error: String(err?.message || err) };
    }
    if (!fuzzy || seq !== fuzzy.seq) return;
    hits = r.ok ? (r.result?.results || []) : [];
  }
  if (!fuzzy || seq !== fuzzy.seq) return;
  fuzzy.results = rankResults(trimmed, hits);
  fuzzy.selected = fuzzy.results.length ? 0 : -1;
  renderFuzzyList();
  scheduleFuzzyPreview();
}

function openFuzzyFinder(opts = {}) {
  closeFuzzyFinder();
  const overlay = el("div", { class: "fuzzy-overlay" });
  const input = el("input", {
    class: "fuzzy-input", type: "text", spellcheck: "false", autocomplete: "off",
    placeholder: "Search pages and databases…",
    value: opts.query || "",
  });
  const listEl = el("div", { class: "fuzzy-list" });
  const previewEl = el("div", { class: "fuzzy-preview" },
    el("div", { class: "fuzzy-pv-placeholder" }, "Nothing to preview"));
  const panel = el("div", { class: "fuzzy-panel" },
    el("div", { class: "fuzzy-input-row" }, input, el("span", { class: "fuzzy-esc-hint" }, "Esc")),
    el("div", { class: "fuzzy-body" }, listEl, previewEl),
    el("div", { class: "fuzzy-foot" },
      el("span", {}, el("kbd", { class: "fuzzy-kbd" }, "↑↓"), " move"),
      el("span", {}, el("kbd", { class: "fuzzy-kbd" }, "Enter"), opts.openInNewTab ? " open in new tab" : " open"),
      el("span", {}, el("kbd", { class: "fuzzy-kbd" }, formatShortcut("Enter", APP_PLATFORM)), " open in new tab"),
      el("span", {}, el("kbd", { class: "fuzzy-kbd" }, "Shift+Enter"), " new tab"),
    ),
  );
  overlay.append(panel);
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) closeFuzzyFinder(); });
  document.body.append(overlay);
  fuzzy = { overlay, input, listEl, previewEl, results: [], selected: -1, seq: 0, previewSeq: 0, query: opts.query || "", searchTimer: null, previewTimer: null, openInNewTab: !!opts.openInNewTab };

  input.addEventListener("input", () => {
    if (!fuzzy) return;
    clearTimeout(fuzzy.searchTimer);
    const q = input.value;
    fuzzy.searchTimer = setTimeout(() => runFuzzySearch(q), 100);
  });
  input.addEventListener("keydown", (e) => {
    if (!fuzzy) return;
    if (e.key === "ArrowDown") { e.preventDefault(); fuzzySelect(fuzzy.selected + 1); return; }
    if (e.key === "ArrowUp") { e.preventDefault(); fuzzySelect(fuzzy.selected - 1); return; }
    if (e.key === "Enter") {
      e.preventDefault();
      const hit = fuzzy.results[fuzzy.selected];
      if (hit) fuzzyOpen(hit, fuzzy.openInNewTab || e.ctrlKey || e.metaKey || e.shiftKey);
      return;
    }
    if (e.key === "Escape") { e.preventDefault(); closeFuzzyFinder(); return; }
    e.stopPropagation();
  });
  runFuzzySearch(opts.query || "");
  requestAnimationFrame(() => input.focus());
}

(async () => {
  try {
    const installed = await api.systemFonts?.();
    if (installed && installed.groups) {
      state.fontOptions = normalizeFontOptions(installed.groups);
      state.fontSource = installed.source || "system";
    }
  } catch { /* fall back to curated font stacks */ }
  state.theme = normalizeThemeSettings(state.theme, state.fontOptions);
  applyTheme();
  api.onMenuNewPage?.(() => {
    if (document.activeElement?.matches?.("input, textarea") || workspaceReadonly()) return;
    openNewPageMenu();
  });
  api.onMenuFuzzyFinder?.(() => {
    if (document.activeElement?.matches?.("input, textarea")) return;
    openFuzzyFinder();
  });
  api.onMenuCloseTab?.(() => {
    if (state.activeTab >= 0 && state.tabs[state.activeTab]) closeTab(state.activeTab);
  });
  api.onUpdateAvailable?.((info) => {
    // Startup check result: show the tiny sidebar indicator and Settings CTA.
    if (!info || !info.newer) return;
    if (state.update.status === "idle") state.update = { status: "available", info, error: "", path: "", sha256: "", progress: null };
    else if (state.update.status === "available" && state.update.info?.latest !== info.latest) {
      state.update = { ...state.update, info };
    }
    if (state.root) render();
  });
  api.onUpdateProgress?.((progress) => applyUpdateProgress(progress));
  api.onUiPrefsChanged?.((prefs) => {
    if (!prefs) return;
    state.uiPrefs = {
      hideAppMenu: prefs.hideAppMenu === true,
      author: prefs.author || "",
      defaultAuthor: prefs.defaultAuthor || "",
      imageQuality: normalizeImageQuality(prefs.imageQuality),
      canHideAppMenu: prefs.canHideAppMenu !== false,
    };
    if (state.selection?.kind === "settings") render();
  });
  state.embedOrigin = (await api.embedOrigin?.()) || "";
  const uiPrefs = await api.uiPrefs?.();
  if (uiPrefs) state.uiPrefs = {
    hideAppMenu: uiPrefs.hideAppMenu === true,
    author: uiPrefs.author || "",
    defaultAuthor: uiPrefs.defaultAuthor || "",
    imageQuality: normalizeImageQuality(uiPrefs.imageQuality),
    canHideAppMenu: uiPrefs.canHideAppMenu !== false,
  };
  const info = await api.workspaceInfo();
  adoptMeta(info);
  if (!(await ensureWorkspaceMigrations(info))) return;
  // Pick up a startup update check that finished before this window loaded.
  try {
    const st = await api.updateStatus?.();
    if (st && st.ok && st.newer && state.update.status === "idle") {
      state.update = { status: "available", info: st, error: "", path: "", sha256: "", progress: null };
    }
  } catch { /* offline or unavailable */ }
  await api.request("ingest");
  await refresh();
  await refreshGitStatus();
  await Promise.all([refreshAiPrefs(), refreshAiWorkspace(), refreshAiChats()]);
  // Deep link (new window): #open=<kind>:<id>
  const m = /^#open=([^:]+):(.+)$/.exec(location.hash || "");
  let initial = null;
  if (m) {
    const kind = decodeURIComponent(m[1]);
    const id = decodeURIComponent(m[2]);
    if (state.elements.some((e) => e.kind === kind && e.id === id)) initial = { kind, id };
  }
  if (!initial) {
    const first = firstWorkspaceElement(state.elements, state.meta.sections);
    if (first) initial = { kind: first.kind, id: first.id };
  }
  if (initial) {
    state.tabs.push({ kind: initial.kind, id: initial.id, title: "" });
    state.activeTab = 0;
    pushHistory(initial.kind, initial.id);
    await loadElement(initial.kind, initial.id);
  }
  render();
})();

/** Default column widths (px) for the database table's fixed layout. */
const DEFAULT_COL_WIDTH = 180;
const DEFAULT_COL_TITLE_WIDTH = 280;

/** Persist a column width (`config.width`) or clear it (null → default). */
async function setColumnWidth(def, tableId, width) {
  const cfg = { ...(def.config || {}) };
  if (width == null) delete cfg.width; else cfg.width = width;
  const res = await dbRequest("update_column", { columnId: def.id, config: cfg });
  if (res) await reloadTable(tableId);
}
async function resetColumnWidth(def, tableId) {
  if (def.config && def.config.width != null) await setColumnWidth(def, tableId, null);
}

/** Drag the right edge of a column header to resize the column (live preview
 *  on the <col>; persisted on release). */
function startColumnResize(e, th, def, tableId, colLabel) {
  const table = th.closest("table");
  const col = table ? table.querySelector(`col[data-key="${CSS.escape(colLabel)}"]`) : null;
  const startX = e.clientX;
  const startW = Math.round(th.getBoundingClientRect().width);
  const startTableW = table ? table.getBoundingClientRect().width : 0;
  let width = startW;
  let moved = false;
  const onMove = (ev) => {
    const dx = ev.clientX - startX;
    if (!moved && Math.abs(dx) < 2) return;
    moved = true;
    const w = clampColumnWidth(startW + dx);
    if (w == null) return;
    width = w;
    if (col) { col.style.width = `${w}px`; col.style.minWidth = `${w}px`; }
    th.style.width = `${w}px`;
    if (table) table.style.width = `${Math.max(0, startTableW + (w - startW))}px`;
  };
  const onUp = async () => {
    document.removeEventListener("mousemove", onMove);
    document.removeEventListener("mouseup", onUp);
    document.body.classList.remove("resizing-column");
    if (!moved || width === startW) return;
    await setColumnWidth(def, tableId, width);
  };
  document.body.classList.add("resizing-column");
  document.addEventListener("mousemove", onMove);
  document.addEventListener("mouseup", onUp);
}

/**
 * Drag a column header to reorder columns (`reorder_columns`); a click without
 * dragging opens the column menu. A vertical drop line shows the target slot.
 */
function startColumnDrag(e, th, def, tableId, colLabel) {
  const startX = e.clientX;
  const startY = e.clientY;
  let dragging = false;
  let dropIndex = null;
  let indicator = null;
  const headers = () => [...document.querySelectorAll(`.db-table-editor table[data-table-id="${CSS.escape(tableId)}"] thead th[data-col-id]`)].filter((h) => h.dataset.colId);
  const cleanup = () => {
    document.removeEventListener("mousemove", onMove);
    document.removeEventListener("mouseup", onUp);
    indicator?.remove();
    indicator = null;
    document.querySelectorAll("th.col-dragging").forEach((h) => h.classList.remove("col-dragging"));
    document.body.classList.remove("dragging-column");
  };
  const onMove = (ev) => {
    if (!dragging && Math.hypot(ev.clientX - startX, ev.clientY - startY) < 5) return;
    if (!dragging) {
      dragging = true;
      closePropPopover();
      document.querySelectorAll(".column-menu").forEach((n) => n.remove());
      document.body.classList.add("dragging-column");
      th.classList.add("col-dragging");
    }
    ev.preventDefault();
    // Slot = number of columns whose horizontal midpoint is left of the pointer.
    const list = headers();
    let slot = 0;
    for (const h of list) {
      const r = h.getBoundingClientRect();
      if (ev.clientX >= r.left + r.width / 2) slot++;
    }
    const cur = list.indexOf(th);
    dropIndex = cur >= 0 && slot > cur ? slot - 1 : slot;
    if (!indicator) { indicator = el("div", { class: "col-reorder-line" }); document.body.append(indicator); }
    const first = list[0]?.getBoundingClientRect();
    const last = list[list.length - 1]?.getBoundingClientRect();
    if (!first || !last) return;
    const x = slot <= 0 ? first.left : (slot >= list.length ? last.right : list[slot].getBoundingClientRect().left);
    const top = Math.min(...list.map((h) => h.getBoundingClientRect().top));
    const bottom = Math.max(...list.map((h) => h.getBoundingClientRect().bottom));
    indicator.style.left = `${Math.round(x - 1)}px`;
    indicator.style.top = `${Math.round(top)}px`;
    indicator.style.height = `${Math.round(bottom - top)}px`;
    indicator.style.display = "block";
  };
  const onUp = async () => {
    cleanup();
    if (!dragging) { openColumnMenu(th, def, tableId, colLabel); return; }
    const index = dropIndex;
    dropIndex = null;
    if (index == null) return;
    const list = headers();
    const cur = list.indexOf(th);
    if (cur < 0) return;
    const ids = list.map((h) => h.dataset.colId);
    ids.splice(cur, 1);
    ids.splice(Math.max(0, Math.min(ids.length, index)), 0, th.dataset.colId);
    const res = await dbRequest("reorder_columns", { tableId, ids });
    if (res) await reloadTable(tableId);
  };
  document.addEventListener("mousemove", onMove);
  document.addEventListener("mouseup", onUp);
}

/**
 * Drag the row handle to reorder rows (custom row order, `move_row`); a click
 * without dragging opens the row menu popover. Shows a horizontal drop line
 * between rows (same indicator as block drag).
 */
function startRowDrag(e, rowId, tableId, ctl) {
  const startX = e.clientX;
  const startY = e.clientY;
  let dragging = false;
  let dropIndex = null; // index after removing the dragged row (move_row semantics)
  let indicator = null;
  const rows = () => [...document.querySelectorAll(`.db-table-editor table[data-table-id="${CSS.escape(tableId)}"] tbody tr[data-row-id]`)];
  const cleanup = () => {
    document.removeEventListener("mousemove", onMove);
    document.removeEventListener("mouseup", onUp);
    indicator?.remove();
    indicator = null;
    document.querySelectorAll("tr.row-dragging").forEach((r) => r.classList.remove("row-dragging"));
    document.body.classList.remove("dragging-row");
  };
  const computeSlot = (y) => {
    const list = rows();
    let slot = 0;
    for (const tr of list) {
      const r = tr.getBoundingClientRect();
      if (y >= r.top + r.height / 2) slot++;
    }
    return { slot, list };
  };
  const drawLine = (list, slot) => {
    if (!indicator) { indicator = el("div", { class: "drop-indicator" }); document.body.append(indicator); }
    const first = list[0];
    const last = list[list.length - 1];
    if (!first || !last) return;
    const fr = first.getBoundingClientRect();
    const lr = last.getBoundingClientRect();
    const y = slot <= 0 ? fr.top : (slot >= list.length ? lr.bottom : list[slot - 1].getBoundingClientRect().bottom);
    indicator.style.left = `${Math.round(fr.left)}px`;
    indicator.style.width = `${Math.round(fr.width)}px`;
    indicator.style.top = `${Math.round(y - 1)}px`;
    indicator.style.display = "block";
  };
  let sortWarned = false;
  const onMove = (ev) => {
    if (!dragging && Math.hypot(ev.clientX - startX, ev.clientY - startY) < 5) return;
    if (!dragging) {
      if (state.tableSort[tableId] || tableViewState(tableId).tempSort) {
        // Reordering is relative to the custom order: clear the sort first.
        if (!sortWarned) { sortWarned = true; showToast("Sorted view — clear the sort (↺ Custom order) to reorder rows"); }
        return;
      }
      {
        const sel = state.selection;
        if (sel.kind === "database" && sel.data) {
          const filtered = !filterIsEmpty(effectiveFilter(tableViewState(tableId), sel.data.views || []));
          const grouped = !!effectiveGroupBy(tableId, sel.data);
          if (filtered || grouped) {
            if (!sortWarned) { sortWarned = true; showToast("Filtered, grouped or sorted view — clear it to reorder rows"); }
            return;
          }
        }
      }
      dragging = true;
      closeDbRowMenu();
      document.body.classList.add("dragging-row");
      rows().find((r) => r.dataset.rowId === rowId)?.classList.add("row-dragging");
    }
    ev.preventDefault();
    const { slot, list } = computeSlot(ev.clientY);
    const cur = list.findIndex((r) => r.dataset.rowId === rowId);
    drawLine(list, slot);
    // move_row removes the row first, then inserts at `index`.
    dropIndex = cur >= 0 && slot > cur ? slot - 1 : slot;
  };
  const onUp = async () => {
    cleanup();
    if (!dragging) { if (!sortWarned) openRowMenu(ctl, rowId, tableId); return; }
    const index = dropIndex;
    dropIndex = null;
    if (index == null) return;
    const res = await dbRequest("move_row", { rowId, index });
    if (res) await reloadTable(tableId);
  };
  document.addEventListener("mousemove", onMove);
  document.addEventListener("mouseup", onUp);
}

