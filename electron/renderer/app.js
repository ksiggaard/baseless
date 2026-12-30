import { EMOJI_KEYWORDS } from "./emoji-data.js";
import { TABLER_ICONS, tablerIconName } from "./tabler-icons.js";
import hljs from "./hljs.bundle.js";
import { computeSidebarDrop } from "./sidebar-drag.js";
import { breadcrumbChain } from "./view-chrome.js";
import { workspaceMenuItems, displayWorkspaceName, isElementLocked, isElementPrivate, isReadonlyMeta, favoritesSectionVisible, settingsTabs, migrationWarning, updateIndicator, reloadMenuItems, gitShortcutAction, gitShortcutLabel, gitSyncIndicator, isSettingsShortcut, isAiChatShortcut, isNewAiChatShortcut, isAiModeCycleShortcut, shortcutModifier, formatShortcut, formatShortcutSpaced, adaptShortcutText } from "./workspace-ui.js";
import { viewSelectionMode, tableLoadParams } from "./view-session.js";
import { CREDITS_ENTRY, creditsSelection, creditsBackSelection } from "./credits-data.js";
import { rowValue } from "./row-value.js";
import { renderCreditsView } from "./features/credits-view.js";
import { renderHomeView } from "./features/home-view.js";
import { renderLibraryView } from "./features/library-view.js";
import { renderOverallCalendarView } from "./features/overall-calendar-view.js";
import { createMediaFeature } from "./features/media-view.js";
import { createFuzzyFeature } from "./features/fuzzy-view.js";
import { createWorkspaceFeature } from "./features/workspace-view.js";
import { createSettingsFeature } from "./features/settings-view.js";
import { createTimelineFeature } from "./features/timeline-view.js";
import { createChartFeature } from "./features/chart-view.js";
import { createDashboardFeature } from "./features/dashboard-view.js";
import { createDiagramBlockFeature } from "./features/diagram-blocks.js";
import { createCodeBlockFeature } from "./features/code-blocks.js";
import { createAudioVideoBlockFeature } from "./features/audio-video-blocks.js";
import { createImageBlockFeature } from "./features/image-block-view.js";
import { createImageAnnotatorFeature } from "./features/image-annotator.js";
import { createGitViewFeature } from "./features/git-view.js";
import { createStorageCardFeature } from "./features/storage-card.js";
import { createWorkspaceSwitchFeature } from "./features/workspace-switch.js";
import { createSidebarViewFeature } from "./features/sidebar-view.js";
import { createPageMenuFeature } from "./features/page-menu.js";
import { createSlidesAccordionFeature } from "./features/slides-accordion.js";
import { createRevisionViewFeature } from "./features/revision-view.js";
import { createTopbarViewFeature } from "./features/topbar-view.js";
import { createButtonRuntimeFeature } from "./features/button-runtime.js";
import { createSlidesPagesFeature } from "./features/slides-pages.js";
import { createTableBlockViewFeature } from "./features/table-block-view.js";
import { createPropertyPopoversFeature } from "./features/property-popovers.js";
import { createDrawingBlockViewFeature } from "./features/drawing-block-view.js";
import { createPropertyEditorsFeature } from "./features/property-editors.js";
import { createViewCoverChromeFeature } from "./features/view-cover-chrome.js";
import { createSuperMenuFeature } from "./features/super-menu-view.js";
import { shortChecksum, formatUpdateProgress } from "../update-check.js";
import { compressImageBase64, normalizeImageQuality, MIN_IMAGE_QUALITY, MAX_IMAGE_QUALITY, DEFAULT_IMAGE_QUALITY, MAX_IMAGE_EDGE } from "../image-compress.js";
import { revisionDocumentModel } from "./revision-doc.js";
import { threeWayMerge, resolveMergeChunks, conflictChunks, hasConflictMarkers, canUseMergeEditor } from "./merge-model.js";
import { mergePageModels, resolvePageMerge } from "./page-merge-model.js";
import { extractHeadings, activeHeadingIndex } from "./toc.js";
import { nextCtrlAStep, nextMarqueeSelection } from "./selection.js";
import { bulkEditableColumns, bulkParseValue } from "./bulk-edit-model.js";
import { filterRowsBySearch } from "./database-search.js";
import { moveTab, tabDropIndex } from "./tab-drag.js";
import { normalizeViewOptions, viewClasses, DENSITIES, FONTS, containerMaxWidth, MAX_WIDTH_MIN, validateMaxWidth } from "./view-options.js";
import { scrollAffordanceState } from "./scroll-affordance.js";
import { horizontalDragScrollVelocity } from "./drag-autoscroll.js";
import { viewTabItems, shouldCollapseViewTabs } from "./view-tabs-model.js";
import { appendPageRef, pageRefLine, isSingleBaselessLink, convertBaselessLinks } from "./page-refs.js";
import { moveBlock, moveBlockSideways, moveBlockForSelection, navKind, deleteBlockAt, deleteBlocksAt, backspaceIntent, deleteIntent, arrowDownCreatesBlock, selectionEscapeFocusUid } from "./block-nav.js";
import { planBlockMoveToPage, planBlockCopyToPage } from "./block-move-model.js";
import { pickScrollAnchor, scrollTopForAnchor } from "./main-scroll.js";
import { normalizeSections, partitionSidebar, moveSection, normalizeSidebarMode, nextSidebarMode, isSidebarToggleShortcut, pushRecentElement, compactRecentLimit, compactRecentShortcutIndex, firstWorkspaceElement, sidebarRowScrollDelta } from "./sidebar-model.js";
import { MEDIA_KIND_FILTERS, MEDIA_VIEW_MODES, normalizeMediaViewMode, mediaContextLabel, mediaKindLabel, mediaDisplayName, filterMediaItems, summarizeMedia } from "./media-model.js";
import { FILE_FORMATS, FILE_FORMAT_LABELS, normalizeContentSettings, canStoreFile } from "./content-settings.js";
import { MERMAID_TEMPLATE, isMermaidLang, mermaidThemeVariables, mermaidErrorText, mermaidSvgIntrinsicSize, mermaidFitView, mermaidZoomView, mermaidPanView, mermaidExportFileName, mermaidSvgForExport, mermaidBackgroundColor } from "./mermaid-block.js";
import { spoilerRedactionLines } from "./spoiler-block.js";
import { highlightFormula, FORMULA_DOC_SECTIONS } from "./formula-highlight.js";
import { autocompleteFormula, indentFormula, autoIndentEnter } from "./formula-editor-model.js";
import { formulaRowRef, formulaHasRowRef, formulaValueItems, formulaDisplayText } from "./formula-value-model.js";
import { PAGE_PROPERTY_SIZES, PAGE_PROPERTY_MODES, PAGE_STYLE_COLORS, PAGE_STYLE_OPS, normalizePageLayout, updatePageLayoutTab, removePageLayoutTab, addPageLayoutTab, addPageLayoutSection, updatePageLayoutSection, removePageLayoutSection, movePageLayoutProperty, insertPageLayoutProperty, reorderPageLayoutProperty, reorderPageLayoutSection, movePageLayoutSection, movePageLayoutTab, reorderPageLayoutTab, updatePageLayoutProperty, normalizePagePropertyStyle, pagePropertyStyleColor, mergePageLayoutFrom, pageLayoutPropertyOptions, pagePropertyMeterPercent } from "./property-layout-model.js";
import { sortTableRows, nextSort } from "./table-sort.js";
import { LIST_ITEM_KINDS, titleKeyOf, defaultListItems, normalizeListItems, listDisplayItems, editorListItems, addListItem, moveListItem } from "./list-model.js";
import { boardPropertyOrder, boardPropertiesValue, boardInsertIndex, boardCardTone } from "./board-model.js";
import { resolveOpenMode } from "./row-open-mode.js";
import { tableTemplates, defaultTemplate, newRowArgs, templateSummary, templatePresetPatch } from "./template-model.js";
import { DEFAULT_REGIONAL, normalizeRegional, normalizeNumberFormat, formatNumber, numberParts, formatDateRegional, DECIMAL_SEPARATORS, THOUSANDS_SEPARATORS, REGIONAL_DATE_FORMATS, NUMBER_STYLES, NUMBER_RULE_OPS, NUMBER_RULE_COLORS, numberFraction, numberRuleColor } from "./number-format.js";
import { emptyGroup, emptyRule, normalizeFilter, filterIsEmpty, countRules, describeFilter, opsForColumn, applyFilter, effectiveFilter, normalizeGroupBy, describeGroupBy, groupRows, sortRows, DATE_BUCKETS, normalizeGroupDisplay, groupKeyString, applyGroupDisplay, reorderGroups, filterFields, isTitleColumnDef, visibleColumnKeys, hiddenColumnKeys, toggleVisibleColumn, columnLayout, layoutDisplayKeys, layoutHiddenKeys, moveColumnInLayout, setLayoutDivider, layoutToView, normalizeViewLayout, cleanFilterDraft } from "./filter-model.js";
import { normalizeSummaries, summaryOptionsForColumn, computeColumnSummary } from "./table-summary-model.js";
import { SLIDES_PAGE_TYPE, isSlidesPageData, defaultSlidesBlocks, splitSlides, slideIndexForBlock, groupSlideBlocks, slideLayoutFor, newSlideAppendPlan, splitSlideSteps, slideSettingsFor, slideNotesFor, slideOutlineTitle, mergeSlideSettings, serializeSlideSettings, isSlideSettingsBlock, slideBlockRange, resolveSlideTransition, normalizeSlideTransition, DEFAULT_SLIDE_TRANSITION, SLIDE_LAYOUT_INFO, SLIDE_TRANSITIONS, reorderSlides, moveSlide } from "./slides-model.js";
import { presenterCommandFromKey, applyNotesFormat } from "./presenter-model.js";
import { chooseSlideSettingsPlacement } from "./slide-popover-model.js";
import { parsePlace, formatPlace, parseCoords, formatCoords, clampLat, clampLng, worldPixel, latLngFromWorldPixel, tileView, tileUrl } from "./place.js";
import { TABLE_RENDER_CHUNK, TABLE_AUTOFIT_ROW_CAP, cellEditNeedsReload, tableChunkEnd } from "./database-perf-model.js";
import { sampleGraph, graphNiceTicks } from "./graph-model.js";
import { relationConfig, relationTargets, relationSetValue, relationDisplayValue, relationExtras } from "./relation-model.js";
import { rollupConfig, rollupSources, rollupFieldOptions, formatRollupValue, rollupNumberFormat } from "./rollup-model.js";
import { PROPERTY_TYPES, TYPE_DEFAULTS, normalizeTypes, normalizeMeta, propertyEntries, visibleEntries, coerceValue, parsePropertyValue, optionsFor, statusColor, longShapeOf, longShapeFromConfig, inferType, rowPropertyEntries, columnSpecFor, propTypeForColumn, columnKeyFor, OPTION_COLORS, optionColorMap, optionNames, nextOptionColor, unlistedOptionValues, columnIcon, columnWidth, clampColumnWidth, columnOverflow, COLUMN_OVERFLOWS, DATE_FORMATS, DATE_DYNAMICS, DATE_DISPLAYS, DEFAULT_DATE_PATTERN, RECURRENCE_UNITS, normalizeRecurrence, recurrenceSummary, normalizeDateConfig, dateConfigForColumn, formatDateDisplay, formatDateValue, dateValueForInput, dateInputFollowsPattern, dateInputPattern, parseDateWithPattern, hiddenRowEntries, hasTitleColumn, rowPropertyVisibility, databasePropertyEntries, editableDatabasePropsPatch, propertyLinkHref, normalizeIdConfig, idPreview } from "./properties-model.js";
import { SPREADSHEET_IMPORT_TYPES, buildImportConfig, buildImportPlan, buildExportMatrix, cellString } from "./spreadsheet-import.js";
import { createHistory } from "./page-history.js";
import { emptyDrawing, parseDrawingBlock, serializeDrawingBlock, addShape, addText, addFreehand, addArrow, addLine, addLink, setConnectorEndpoint, setConnectorText, connectorPoints, connectorArchHandle, setConnectorArchFromPoint, resetConnectorArch, connectorTextMidpoint, ensureConnectorWaypoints, setConnectorWaypoint, insertConnectorWaypoint, clearConnectorWaypoints, getElement, elementBounds, moveElement, resizeElement, resizeElementFromHandle, setRotation, arrangeElements, isShapeType, fitShapeText, setShapeText, shapeTextLayout, normalizeOpacity, normalizeTextAlign, DRAWING_STROKE_WIDTHS, DRAWING_TEXT_SIZES, DRAWING_GRID_SIZE, deleteElement as deleteDrawingElement, hitTest, elementsInRect, setDrawingCrop, normalizeDrawingRef, setDrawingRef, drawingRefKey, normalizeDrawingColorMode, setDrawingColorMode, setDrawingGrid, setDrawingSnap, setDrawingFullWidth, snapToGrid, snapPointToGrid } from "./drawing-model.js";
import { renderDrawingSvg } from "./drawing-svg.js";
import { resolveDrawingStroke, resolveDrawingFill } from "./drawing-colors.js";
import { DRAWING_DEFAULT_VIEW, drawingZoomPercent, zoomDrawingView, fitDrawingView, selectionBounds, resetDrawingView } from "./drawing-view.js";
import { createTable, parseTable, serializeTable, cellText, setCellText, insertRow, deleteRow, insertCol, deleteCol, setColWidth, setRowHeight, toggleHeaderRow, toggleHeaderCol, mergeCells, splitCell, cellCoverage, isMerged, clampTableSize, duplicateCol, duplicateRow, clearCol, clearRow, moveCell, nearAddButton, setColumnType, setColumnSort, parseColumnOptions, TABLE_COLUMN_TYPES } from "./table-block.js";
import { parseMarkdownBlocks, looksLikeMarkdown, todoInputRule, EMPTY_PARAGRAPH_MARKER } from "./md-blocks.js";
import { parseInlineConfig, serializeInlineConfig, newInlineConfig, upsertInlineView, deleteInlineView, setInlineActiveView, reorderInlineViews, updateInlineViewOptions, inlineViewOptions, buildInlineTableData } from "./inline-database.js";
import { inferNewRowFields } from "./row-defaults.js";
import { isSingleUrl, parseLinkLine, formatLinkLine, youtubeId } from "./link-block.js";
import { parseImageLine, formatImageLine, cropGeometry } from "./image-block.js";
import { normalizeHomeConfig, homePinKey, isPinnedToHome, toggleHomePin, buildHomeModel, homePageSubtype, HOME_DATE_PAST_DAYS, HOME_DATE_FUTURE_DAYS } from "./home-model.js";
import { isCaptionableBlock, normalizeCaption, captionMarkdownForBlock as captionMarkdown } from "./caption-block.js";
import { parseAudioLine, formatAudioLine, formatAudioTime, chooseAudioRecordingFormat, audioRecordingFilename, audioWaveformBars, audioSpectrumBars, audioSpectrumSmooth, AUDIO_RECORDING_BITS_PER_SECOND } from "./audio-block.js";
import { parseVideoLine, formatVideoLine, chooseVideoRecordingFormat, videoRecordingFilename, base64PayloadFromDataUrl, VIDEO_RECORDING_BITS_PER_SECOND, VIDEO_RECORDING_AUDIO_BITS_PER_SECOND } from "./video-block.js";
import { calendarDateFields, effectiveCalendarDates, calendarCardProperties, calendarShowPropertyNames, buildCalendarEvents, eventsForDay, monthGrid, calendarMonthLabel, calendarWeekdayLabels, shiftCalendarMonth, adjacentEventMonth, normalizeCalendarMonthInput, calendarDateValueForDay, todayIso } from "./calendar-model.js";
import { overallCalendarSources } from "./overall-calendar-model.js";
import { CHART_TYPES, CHART_AGGREGATIONS, CHART_LEGEND_POSITIONS, CHART_PALETTES, isChartLang, defaultChartConfig, normalizeChartConfig, parseChartConfig, serializeChartConfig, chartPaletteColors, buildChartData } from "./chart-model.js";
import { renderChartSvg } from "./chart-svg.js";
import { SUMMARY_AGGREGATIONS, isSummaryLang, defaultSummaryConfig, normalizeSummaryConfig, parseSummaryConfig, serializeSummaryConfig, buildSummaryData } from "./summary-block-model.js";
import { BUTTON_SIZES, BUTTON_COLORS, BUTTON_ACTION_TYPES, BUTTON_DIALOG_FIELD_TYPES, BUTTON_OPEN_TARGETS, BUTTON_OPEN_MODES, BUTTON_FILTER_OPS, BUTTON_BLOCK_TYPES, defaultButtonConfig, normalizeButtonConfig, parseButtonConfig, serializeButtonConfig, createButtonAction, updateButtonAction, removeButtonAction, insertButtonAction, moveButtonAction } from "./button-model.js";
import { DASHBOARD_WIDGET_KINDS, normalizeDashboardConfig, createChartWidget, createMetricWidget, updateDashboardWidget, removeDashboardWidget, moveDashboardWidget, duplicateDashboardWidget, resolveDashboardWidgets, suggestDashboardWidgets, resolveWidgetSpan, formatMetricValue } from "./dashboard-model.js";
import { ROW_FORMAT_COLORS, normalizeRowFormattingConfig, createRowFormatRule, rowFormattingColorMap, rowFormattingBackground } from "./row-formatting-model.js";
import { clampPoint, clamp01, strokePx, layerBounds, hitTestLayer, arrowHeadPoints, drawLayers, textFont, wrapText, linePoints, lineMidpoint, lineEndTangent, resizeLayerFromHandle, resizeRotatedLayer, rotatePoint } from "./annotate.js";
import { DEFAULT_THEME_SETTINGS, GENERAL_SCHEMES, CODE_SCHEMES, FONT_OPTIONS, CONTRAST_MIN, CONTRAST_MAX, SYSTEM_THEME_ID, setSystemThemeSchemes, normalizeThemeSettings, normalizeFontOptions, themeCssVars, normalizeSavedThemes, saveThemePreset, removeThemePreset, generalScheme, pickWelcomeThemes, highlightPaletteFor, resolveRandomTheme, themeForSlot, resolveSlideshowTheme } from "./themes.js";
import { AI_TOOLS, aiTool, toolRequiresConfirmation, describeToolCall } from "../ai-tools.js";
import { parseButtonAssistResponse, parseFormulaAssistResponse } from "../ai-assist.js";
import { AI_MODES, normalizeAiMode, nextAiMode, aiModeInfo, aiModeAllowsTool } from "../ai-modes.js";
import { AI_SHEET_DEFAULT_FRACTION, resolveAiPanelPlacement, clampAiSheetHeight, aiSheetHeightToFraction, AI_PANEL_DEFAULT_WIDTH, clampAiPanelWidth } from "./ai-sheet.js";
import { buildAiContext, aiContextLabel, clipText as clipAiText } from "./ai-context.js";
import { superMenuItems, themeMenuItems, filterSuperMenuItems, moveSuperSelection, isSuperMenuShortcut, rememberSuperAction, recordSuperFrequency, superMenuNavIndex, highlightSuperLabel, superMenuFallbackItems, selectionPageDraft } from "./super-menu.js";
import { keyboardShortcutGroups, filterKeyboardShortcuts } from "./keyboard-shortcuts.js";
import { inlineFormatAction } from "./inline-format-shortcuts.js";
import { renderAiMarkdown } from "./ai-markdown.js";
import { extractRemoteImageLines, replaceRemoteImageLines } from "./ai-page-images.js";
import { convertMarkdownTables } from "./ai-page-tables.js";
import { normalizeArticleUrl, articleNeedsClarification, articleTitle, articleMarkdown } from "../article-clip.js";
import { normalizeDatabasePlan, normalizeAddColumnArgs } from "../ai-database.js";
import { buildAiDrawing } from "../ai-drawing.js";
import { AI_FEATURE_GUIDE_TOPICS, featureGuideFor } from "../ai-feature-guide.js";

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
  // Block fields are flat primitives; shallow-copying each block is enough to
  // isolate the snapshot from future edits without a JSON deep-clone pass on
  // every autosave. (createHistory also serializes it once for comparisons.)
  return {
    title: title || "",
    blocks: (blocks || []).map(stripBlockRuntime),
  };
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

/** Normalized workspace content policy (icons/images/covers/file formats). */
function contentSettings() {
  return normalizeContentSettings(state.meta?.content);
}

/** True when new image files may be added to page content. */
function canAddImages() {
  const c = contentSettings();
  return c.allow_images && canStoreFile(c, "images");
}

function canAddAudio() {
  return !currentReadonly() && canStoreFile(contentSettings(), "audio");
}

function canAddVideo() {
  return !currentReadonly() && canStoreFile(contentSettings(), "video");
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

/** Merge an install-wide uiPrefs payload from main into state.uiPrefs. */
function adoptUiPrefs(prefs) {
  const p = prefs && typeof prefs === "object" ? prefs : {};
  const prev = state.uiPrefs || {};
  state.uiPrefs = {
    ...prev,
    hideAppMenu: p.hideAppMenu === true,
    customTopBar: p.customTopBar === true,
    customTopBarActive: p.customTopBarActive === true,
    customTopBarRestartRequired: p.customTopBarRestartRequired === true,
    author: p.author || "",
    defaultAuthor: p.defaultAuthor || prev.defaultAuthor || "",
    imageQuality: normalizeImageQuality(p.imageQuality ?? prev.imageQuality),
    mcpEnabled: p.mcpEnabled === true,
    mcpWritesEnabled: p.mcpWritesEnabled === true,
    canHideAppMenu: p.canHideAppMenu !== false,
  };
  return state.uiPrefs;
}

/** Fill state.meta from a workspaceInfo response. */
function adoptMeta(info) {
  const rootChanged = state.root !== info.root;
  state.root = info.root;
  state.meta = {
    name: info.name || "",
    readonly: !!info.readonly,
    version: info.version || null,
    allowMcp: info.allowMcp !== false,
    allowMcpWrites: info.allowMcpWrites === true,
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
    content: normalizeContentSettings(info.content),
    media: { exclude_from_git: !!(info.media && info.media.exclude_from_git === true) },
    home: normalizeHomeConfig(info.home),
  };
  if (rootChanged) {
    state.homeActivity = loadHomeActivity(info.root);
    state.home = { loading: false, error: "", library: [], tables: [], stats: null, subtypes: {}, loadedAt: 0 };
  }
}

// ---- Workspace Home: config, local activity and data loading ---------------
function homeConfig() {
  return normalizeHomeConfig(state.meta && state.meta.home);
}

function homeActivityKey(root = state.root) {
  return `baseless.homeActivity:${encodeURIComponent(root || "")}`;
}

function loadHomeActivity(root = state.root) {
  try {
    const raw = localStorage.getItem(homeActivityKey(root));
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr)
      ? arr.filter((x) => x && (x.kind === "page" || x.kind === "database") && typeof x.id === "string" && x.id && Number.isFinite(Number(x.ts)))
        .map((x) => ({ kind: x.kind, id: x.id, ts: Number(x.ts), action: x.action === "edited" ? "edited" : "opened" }))
        .slice(0, 40)
      : [];
  } catch { return []; }
}

function recordHomeActivity(kind, id, action = "opened") {
  if (kind !== "page" && kind !== "database") return;
  if (!id) return;
  const next = [{ kind, id, ts: Date.now(), action: action === "edited" ? "edited" : "opened" }, ...(state.homeActivity || []).filter((x) => !(x.kind === kind && x.id === id))].slice(0, 40);
  state.homeActivity = next;
  try { localStorage.setItem(homeActivityKey(), JSON.stringify(next)); } catch { /* storage unavailable */ }
}

async function updateHomeConfig(patch) {
  const r = await api.request("workspace_set_home", patch || {});
  if (!r || !r.ok) { showToast(`Home setting failed: ${(r && r.error) || "unknown error"}`); return null; }
  state.meta.home = normalizeHomeConfig(r.result && r.result.home);
  if (!homeConfig().enabled && state.selection.kind === "home") {
    const first = firstWorkspaceElement(state.elements, state.meta.sections);
    if (first) { await openElement(first.kind, first.id); return state.meta.home; }
    state.selection = { kind: "welcome" };
  }
  if (state.selection.kind === "home") await loadHome({ silent: true });
  render();
  return state.meta.home;
}

async function toggleHomePinEntry(entry) {
  const key = homePinKey(entry);
  if (!key) return;
  const cur = homeConfig();
  const next = toggleHomePin(cur, entry);
  const adding = isPinnedToHome(next, entry);
  const patch = { pinned: next.pinned };
  if (adding && !cur.enabled) patch.enabled = true;
  const updated = await updateHomeConfig(patch);
  if (!updated) return;
  showToast(adding ? "Pinned to Home" : "Removed from Home");
}



async function loadHome({ silent = false } = {}) {
  if (!silent) {
    state.selection = { kind: "home", id: "home" };
    state.home.loading = true;
    state.home.error = "";
    render();
  }
  const rootNow = state.root;
  try {
    const libPromise = api.request("library").catch(() => null);
    const statsPromise = api.workspaceStats
      ? Promise.resolve(api.workspaceStats()).catch(() => null)
      : api.request("workspace_stats", {}).then((r) => (r && r.ok ? r.result : null)).catch(() => null);
    const tablesPromise = Promise.all((state.elements || []).filter((e) => e.kind === "database").map(async (e) => {
      try {
        const r = await api.request("table", { tableId: e.id, raw: true });
        if (!r || !r.ok || !r.result) return null;
        const res = r.result;
        return { id: e.id, name: res.name || e.title || e.id, defs: res.column_defs || [], rows: res.rows || [] };
      } catch { return null; }
    }));
    const [libRes, stats, tableRows] = await Promise.all([libPromise, statsPromise, tablesPromise]);
    if (rootNow !== state.root) return;
    const library = libRes && libRes.ok ? (libRes.result.elements || []) : [];
    const tables = tableRows.filter(Boolean);
    const cfg = homeConfig();
    const preview = buildHomeModel({ elements: library, stats: stats || null, tables, activity: state.homeActivity, pinned: cfg.pinned, subtypes: {}, today: todayIso(), datePastDays: HOME_DATE_PAST_DAYS, dateFutureDays: HOME_DATE_FUTURE_DAYS });
    const pageIds = new Set([
      ...preview.recent.filter((x) => x.kind === "page").map((x) => x.id),
      ...preview.pinned.filter((x) => x.kind === "page").map((x) => x.id),
    ]);
    const subtypes = {};
    await Promise.all([...pageIds].map(async (id) => {
      try {
        const pr = await api.request("page", { id });
        if (pr && pr.ok && pr.result) {
          const sub = homePageSubtype(pr.result);
          if (sub !== "page") subtypes[id] = sub;
        }
      } catch { /* optional classifier */ }
    }));
    if (rootNow !== state.root) return;
    state.home = { loading: false, error: "", library, tables, stats: stats || {}, subtypes, loadedAt: Date.now() };
  } catch (err) {
    if (rootNow !== state.root) return;
    state.home = { ...state.home, loading: false, error: String((err && err.message) || err || "Could not load Home") };
  }
  if (state.selection.kind === "home") render();
}

async function openHome({ newTab = false } = {}) {
  if (!homeConfig().enabled) {
    showToast("Enable Home in Workspace settings first");
    state.workspaceTab = "current";
    openWorkspaceView();
    return;
  }
  if (newTab || state.activeTab < 0 || !state.tabs[state.activeTab]) {
    state.tabs.push({ kind: "home", id: "home", title: "Home" });
    state.activeTab = state.tabs.length - 1;
  } else {
    state.tabs[state.activeTab] = { kind: "home", id: "home", title: "Home" };
  }
  pushHistory("home", "home");
  state.selection = { kind: "home", id: "home" };
  state.revision = null;
  state.drawingFocus = null;
  await loadHome();
}

/** While rendering a read-only slide snapshot (e.g. an inline database on a
 *  slide), force every table/cell renderer into its non-interactive mode. */
let forceReadonlyRender = 0;

/** True when the current selection is read-only: workspace readonly or the
 *  element is locked (page/database). */
function currentReadonly() {
  if (forceReadonlyRender > 0) return true;
  if (workspaceReadonly()) return true;
  const sel = state.selection;
  if (sel && sel.data && isElementLocked(sel.data)) return true;
  return false;
}

/** Row pages and database template pages derive their attributes from database
 *  columns, so the built-in locked page-properties panel never applies. */
function isRowOrTemplatePageData(data) {
  if (!data || typeof data !== "object") return false;
  if (data.row) return true;
  return !!(data.properties && typeof data.properties.template_for === "string" && data.properties.template_for);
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
  meta: { name: "", readonly: false, version: null, allowMcp: true, allowMcpWrites: false, appVersion: "", lastClient: null, schemaVersion: 0, migrations: null, guideRoot: "", media: { exclude_from_git: false }, home: normalizeHomeConfig(null) }, // workspace.json meta (via workspaceInfo)
  elements: [], // root-level sidebar elements: {kind: "page"|"database", id, title, path}
  library: { elements: [], filter: "all", query: "", tab: "pages" }, // flat Library view: all pages + databases, Pages / AI tabs
  media: { items: [], summary: null, query: "", kind: "all", filter: "all", loading: false, error: "", gitIgnored: false, selectedPath: "", view: (() => { try { return normalizeMediaViewMode(localStorage.getItem("baseless.mediaView")); } catch { return "cards"; } })() }, // central media library view
  selection: { kind: "welcome" },
  pageHashes: new Map(), // page id -> last known on-disk content_hash (optimistic concurrency)
  pageBases: new Map(),  // page id -> {title, blocks} baseline at load/last save (for diff/merge)
  pageConflicts: new Map(), // page id -> {local, remote, base, ...} while unresolved
  otherWindowPages: new Set(), // page ids open in other windows (presence warnings)
  tabs: [],       // [{kind, id, title}] — tabs open in the main area
  activeTab: -1,
  expanded: new Set(), // sidebar tree: ids of expanded pages
  sidebarSections: { favorites: true, pages: true }, // collapsible sidebar sections
  sidebarMode: normalizeSidebarMode(localStorage.getItem("baseless.sidebarMode")), // expanded | compact | hidden
  sidebarOverlayOpen: false, // compact rail overlay (transient; closed on outside click/choice)
  recentElements: [], // most-recently-opened pages/databases: [{kind,id,title}] (newest first)
  homeActivity: [], // per-workspace locally stored opened page/database activity: [{kind,id,ts}]
  home: { loading: false, error: "", library: [], tables: [], stats: null, subtypes: {}, loadedAt: 0 }, // dynamic Workspace Home data
  drawingLinks: {}, // cache of link targets resolved from the drawing link picker: id -> element
  drawingRefs: {}, // cache of linked drawing blocks: `${pageId}:${blockIndex}` -> { loading, error, scene, title }
  drawingFocus: null, // full app-framed drawing view: { pageId, blockUid, blockIndex }
  embedOrigin: "",
  selectedBlocks: new Set(), // uids of blocks selected by marquee (block selection)
  revealedSpoilers: new Set(), // uids of spoiler blocks currently shown (session-only)
  propsPanelOpen: false, // right-side properties panel (locked page props / editable database props; hidden by default)
  propsExpandedOpen: true, // collapsible inline properties section under the icon
  tableSort: {},         // tableId -> { key: column label, dir: "asc"|"desc" } (session sort; cleared = custom row order)
  pageLayoutTab: {},     // database tableId -> active page-properties tab id (session state)
  pageSectionCollapsed: {}, // database tableId -> { sectionId: collapsed } session overrides
  tablePage: {},         // tableId -> { limit } (loaded page size when the database has a row limit)
  calendarMonth: {},     // `${tableId}:${viewId|all}` -> { year, month } (session month per calendar view)
  tableView: {},         // tableId -> { activeViewId, draft, dirty, tempFilter } (views/filter state; persisted via set_view)  
  dashboardEdit: {},     // `${tableId}:${viewId|all}` -> bool (dashboard edit-mode session state)
  timelineZoom: {},      // `${tableId}:${viewId|all}` -> zoom id (session-only override for locked/read-only views)
  overallCalendar: { loading: false, error: "", sources: [], fieldHidden: new Map(), sourcesOpen: false }, // top-level calendar across all databases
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
  uiPrefs: { hideAppMenu: false, customTopBar: false, customTopBarActive: false, customTopBarRestartRequired: false, author: "", defaultAuthor: "", imageQuality: 80, mcpEnabled: false, mcpWritesEnabled: false, canHideAppMenu: true }, // per-install UI preferences (from main process)
  windowMaximized: false, // custom top bar maximize/restore button state
  theme: resolveRandomTheme(normalizeThemeSettings(readStoredJson("baseless.theme", null))), // install-wide theme settings
  omarchy: { available: false, name: "" }, // detected Omarchy desktop palette (only shown when present)
  welcomeThemes: null, // random theme previews on the welcome page (stable while shown)
  fontOptions: FONT_OPTIONS, // static fallback until system fonts are enumerated
  fontSource: null, // "fc-list" when installed fonts were loaded
  themePresets: normalizeSavedThemes(readStoredJson("baseless.themePresets", [])), // named saved themes
  settingsTab: "regional", // active tab in the Settings view: regional | themes | application | ai | maintenance | about
  workspaceTab: "workspaces", // active tab in the Workspace view: workspaces | current | remote
  ai: {
    prefs: { enabled: false, provider: "anthropic", model: "", effectiveModel: "", baseUrl: "", hasApiKey: false, needsKey: true, needsBaseUrl: false, isCli: false, claudeCliAvailable: false, providers: [], panelPosition: "auto" },
    workspace: { instructions: "", memory: "", skills: [], clientMemory: "", readonly: false },
    chats: [], activeChatId: null, open: false, busy: false, draft: "", error: "", pendingConfirm: null, modeMenuOpen: false, chatsMenuOpen: false,
    mode: normalizeAiMode(localStorage.getItem("baseless.aiMode")),
    sheetHeight: AI_SHEET_DEFAULT_FRACTION,
    panelWidth: (() => {
      try {
        const saved = Number(localStorage.getItem("baseless.aiPanelWidth"));
        return Number.isFinite(saved) && saved > 0 ? saved : AI_PANEL_DEFAULT_WIDTH;
      } catch { return AI_PANEL_DEFAULT_WIDTH; }
    })(),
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
function refreshLockedSlideThemes() {
  for (const node of document.querySelectorAll("[data-slide-theme-lock]")) {
    const lock = node.getAttribute("data-slide-theme-lock") || "";
    const resolved = resolveSlideshowTheme(lock, state.theme, state.fontOptions);
    for (const [k, v] of Object.entries(resolved.vars)) node.style.setProperty(k, v);
  }
}
function applyTheme() {
  const root = document.documentElement;
  for (const [k, v] of Object.entries(themeCssVars(state.theme, state.fontOptions))) root.style.setProperty(k, v);
  root.style.colorScheme = generalScheme(state.theme.general).dark ? "dark" : "light";
  root.dataset.themeGeneral = state.theme.general;
  refreshLockedSlideThemes();
  notifySlidesPlayer();
  // Mermaid SVGs bake in their palette; redraw visible previews after a theme change.
  requestAnimationFrame(() => {
    for (const host of document.querySelectorAll(".mermaid-preview")) {
      if (!host.hidden && host.__mermaidText != null) scheduleMermaidRender(host, host.__mermaidText);
    }
  });
}
function normalizeThemeForApp(raw) {
  const n = normalizeThemeSettings(raw, state.fontOptions);
  if (n.general === SYSTEM_THEME_ID && !state.omarchy.available) {
    return normalizeThemeSettings({ ...n, general: DEFAULT_THEME_SETTINGS.general, generalRandom: "" }, state.fontOptions);
  }
  return n;
}
function updateTheme(next) {
  state.theme = normalizeThemeForApp(next);
  try { localStorage.setItem("baseless.theme", JSON.stringify(state.theme)); } catch { /* ignore */ }
  applyTheme();
}
/** Adopt the current Omarchy palette from main (or hide the option when absent). */
function adoptOmarchyTheme(info, { initial = false } = {}) {
  const available = !!(info && info.available && info.general && info.code);
  state.omarchy = { available, name: available && info.name ? String(info.name) : "" };
  setSystemThemeSchemes(available ? { general: info.general, code: info.code } : null);
  let fallback = false;
  if (state.theme.general === SYSTEM_THEME_ID && !available) {
    state.theme = normalizeThemeSettings({ ...state.theme, general: DEFAULT_THEME_SETTINGS.general, generalRandom: "" }, state.fontOptions);
    try { localStorage.setItem("baseless.theme", JSON.stringify(state.theme)); } catch { /* ignore */ }
    fallback = true;
  }
  if (!initial) {
    applyTheme();
    if (fallback || state.selection?.kind === "settings") render();
  }
  return fallback;
}
/** Theme list for pickers; System (Omarchy) is only included when detected. */
function themeSchemeList(includeSystem = false) {
  const list = GENERAL_SCHEMES.slice();
  if (includeSystem && state.omarchy.available) list.unshift(generalScheme(SYSTEM_THEME_ID));
  return list;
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
  aiCapturedText = "";
  if (state.drawingFocus && (kind !== "page" || id !== state.drawingFocus.pageId)) state.drawingFocus = null;
  if (kind === "library") { await loadLibrary(); return; }
  if (kind === "media") { await loadMediaLibrary(); return; }
  if (kind === "calendar") { await loadOverallCalendar(); return; }
  if (kind === "settings") { state.selection = { kind: "settings" }; return; }
  if (kind === "workspace") { state.selection = { kind: "workspace" }; return; }
  if (kind === "home") { state.selection = { kind: "home", id: "home" }; await loadHome(); return; }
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
  recordHomeActivity(kind, id);
}

/** Re-fetch the flat Library list (all pages + databases). */
async function loadLibrary() {
  state.drawingFocus = null;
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

/** Re-fetch the central Media library (inventory + references + orphans). */
async function loadMediaLibrary({ silent = false } = {}) {
  state.drawingFocus = null;
  if (!silent) {
    state.media.loading = state.media.items.length === 0;
    state.media.error = "";
    state.selection = { kind: "media" };
    render();
  }
  let r = null;
  try { r = await api.request("media_library"); } catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
  if (r && r.ok && r.result) {
    state.media.items = Array.isArray(r.result.items) ? r.result.items : [];
    state.media.summary = r.result.summary || summarizeMedia(state.media.items);
    state.media.gitIgnored = r.result.git_ignored === true;
    state.media.error = "";
    if (state.media.selectedPath && !state.media.items.some((it) => it.path === state.media.selectedPath)) state.media.selectedPath = "";
  } else {
    state.media.error = (r && r.error) || "Could not load media library";
  }
  state.media.loading = false;
  state.selection = { kind: "media" };
  const activeTab = state.tabs[state.activeTab];
  if (activeTab && activeTab.kind === "media") activeTab.title = "Media";
  render();
}

/** Open the central Media library in the current tab (or a new tab). */
async function openMediaLibrary({ newTab = false } = {}) {
  if (newTab || state.activeTab < 0 || !state.tabs[state.activeTab]) {
    state.tabs.push({ kind: "media", id: "media", title: "Media" });
    state.activeTab = state.tabs.length - 1;
  } else {
    state.tabs[state.activeTab] = { kind: "media", id: "media", title: "Media" };
  }
  pushHistory("media", "media");
  await loadMediaLibrary();
}

/** Re-fetch every database's rows/columns for the top-level Overall calendar. */
async function loadOverallCalendar() {
  state.drawingFocus = null;
  state.overallCalendar.loading = true;
  state.overallCalendar.error = "";
  state.selection = { kind: "calendar" };
  render();
  const databases = state.elements.filter((e) => e.kind === "database");
  const tables = await Promise.all(databases.map(async (db) => {
    try {
      const r = await api.request("table", { tableId: db.id, raw: true });
      if (!r || !r.ok || !r.result) return null;
      const res = r.result;
      return { id: db.id, name: res.name || db.title || db.id, defs: res.column_defs || [], rows: res.rows || [] };
    } catch { return null; }
  }));
  const sources = overallCalendarSources(tables.filter(Boolean));
  const prevHidden = state.overallCalendar?.fieldHidden instanceof Map ? state.overallCalendar.fieldHidden : new Map();
  const fieldHidden = new Map();
  for (const src of sources) {
    const valid = new Set((src.dateFields || []).map((d) => d.key));
    const prev = prevHidden.get(src.id);
    if (!(prev instanceof Set)) continue;
    const next = new Set([...prev].filter((key) => valid.has(key)));
    if (next.size) fieldHidden.set(src.id, next);
  }
  state.overallCalendar = { loading: false, error: "", sources, fieldHidden, sourcesOpen: false };
  render();
}

/** Open the top-level calendar across all databases in the current or new tab. */
async function openOverallCalendar({ newTab = false } = {}) {
  await openElement("calendar", "calendar", { newTab });
}

/** Open Settings as its own tab (reusing an existing Settings tab). */
function openSettings({ tab = null } = {}) {
  if (tab) state.settingsTab = String(tab);
  let idx = state.tabs.findIndex((t) => t.kind === "settings" && t.id === "settings");
  if (idx < 0) {
    state.tabs.push({ kind: "settings", id: "settings", title: "Settings" });
    idx = state.tabs.length - 1;
  }
  state.activeTab = idx;
  state.selection = { kind: "settings" };
  state.revision = null;
  state.drawingFocus = null;
  pushHistory("settings", "settings");
  render();
}

/** Open the Workspace view as its own tab (reusing an existing Workspace tab). */
function openWorkspaceView() {
  let idx = state.tabs.findIndex((t) => t.kind === "workspace" && t.id === "workspace");
  if (idx < 0) {
    state.tabs.push({ kind: "workspace", id: "workspace", title: "Workspace" });
    idx = state.tabs.length - 1;
  }
  state.activeTab = idx;
  state.selection = { kind: "workspace" };
  state.revision = null;
  state.drawingFocus = null;
  pushHistory("workspace", "workspace");
  render();
}

function syncActiveTabTitle() {
  const t = state.tabs[state.activeTab];
  if (!t) return;
  if (t.kind === "media") { t.title = "Media"; return; }
  if (t.kind === "library" || t.kind === "calendar" || t.kind === "home" || t.kind === "settings" || t.kind === "workspace") return;
  if (state.selection.kind !== t.kind || state.selection.id !== t.id) return;
  const d = state.selection.data;
  if (!d) return;
  t.title = d.title || d.name || t.id;
  t.private = isElementPrivate(d);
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

/** Render a legacy Material icon name (or Tabler name) as a Tabler icon. */
function decorateTablerIcon(node, iconName) {
  const name = String(iconName ?? "").trim();
  if (!node || !name) return node;
  const tabler = tablerIconName(name);
  for (const cls of [...node.classList]) if (cls.startsWith("ti-")) node.classList.remove(cls);
  node.classList.add("ti", `ti-${tabler}`);
  if (!node.dataset.materialIcon) node.dataset.materialIcon = name;
  node.dataset.tablerIcon = tabler;
  node.textContent = "";
  return node;
}

/** Update an existing .mi icon element to another icon (Material or Tabler name). */
function setTablerIcon(node, iconName) {
  if (!node) return null;
  const name = String(iconName ?? "").trim();
  if (!name) return node;
  const tabler = tablerIconName(name);
  for (const cls of [...node.classList]) if (cls.startsWith("ti-")) node.classList.remove(cls);
  node.classList.add("mi", "ti", `ti-${tabler}`);
  node.dataset.materialIcon = name;
  node.dataset.tablerIcon = tabler;
  node.textContent = "";
  return node;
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
  if (node.classList.contains("mi")) {
    const hasElementChild = [...node.childNodes].some((n) => n.nodeType === Node.ELEMENT_NODE);
    const raw = hasElementChild ? "" : node.textContent.trim();
    if (raw) decorateTablerIcon(node, raw);
  }
  return node;
};

const chartFeature = createChartFeature({ el, state, api });
const { fetchChartTable, renderChartPreview, scheduleChartRender, openChartConfigDialog, hideChartTooltip, clearChartTableCache, getCachedChartTable } = chartFeature;

const dashboardFeature = createDashboardFeature({
  el, state, showToast, rerenderMain, currentReadonly, tableViewState, dbRequest, reloadTable,
  setTableViewOptions, realTableId, paintChartHost: chartFeature.paintChartHost,
  installChartInteractivity: chartFeature.installChartInteractivity, hideChartTooltip: chartFeature.hideChartTooltip,
});
const { dashboardEditScope, saveDashboardConfig, renderDashboard, openDashboardWidgetDialog } = dashboardFeature;

const timelineFeature = createTimelineFeature({
  el, state, showToast, rerenderMain, currentReadonly, tableViewState, dbRequest, reloadTable,
  setTableViewOptions, openDatabaseRow, numberDisplayNode, rollupNumericDisplayNode,
  formulaValueNode, buttonConfigFromDef: (...args) => buttonRuntimeFeature.buttonConfigFromDef(...args),
  propertyPill: (...args) => propertyEditorsFeature.propertyPill(...args), moveAcrossDivider, dividerRowEl,
});
const { renderTimeline, openTimelineOptionsDialog, timelineValueNode } = timelineFeature;

const workspaceSwitchFeature = createWorkspaceSwitchFeature({
  el, state, api, render, renderIconEl, showToast, workspaceReadonly, adoptMeta,
  closePageConflictDialogs, closePageMergeDialogs, homeConfig, loadElement, loadHome, pushHistory,
  refresh, refreshAiChats, refreshAiPrefs, refreshAiWorkspace, refreshGitStatus,
  clearChartTableCache, clearButtonColumnDefsCache: () => buttonRuntimeFeature.clearButtonColumnDefsCache(),
});
const {
  ensureWorkspaceMigrations, resetWorkspaceCaches, applyWorkspaceInfo, closeSwitchDialog,
  openSwitchWorkspaceDialog, promptText, getWindowPresenceKey, setWindowPresenceKey,
} = workspaceSwitchFeature;

const sidebarViewFeature = createSidebarViewFeature({
  el, state, api, platform: APP_PLATFORM, brandSvg, defaultTypeIcon, renderIconEl, showToast,
  workspaceReadonly, homeConfig, setSidebarMode, toggleSidebar, closeSidebarOverlay,
  toggleSidebarOverlay, openElement, openHome, openLibrary, openMediaLibrary, openOverallCalendar,
  openSettings, openNewPageMenu, openSwitchWorkspaceDialog, openWorkspaceView, applyWorkspaceInfo,
  promptText, refresh, refreshSidebarItems, refreshWorkspaceMeta, render, reload,
  renderSidebarItems, openFuzzyFinder: (...args) => fuzzyFeature.openFuzzyFinder(...args),
  confirmDialog, triggerGitSync: (...args) => gitViewFeature.triggerGitSync(...args),
  openGitConflictResolver: (...args) => gitViewFeature.openGitConflictResolver(...args),
  openGitSetupDialog: (...args) => gitViewFeature.openGitSetupDialog(...args),
});
const {
  renderCompactSidebar, renderWorkspaceReloadButton, renderSidebarSearchButton,
  renderSidebarPinnedTools, renderSidebarContent, renderSidebar, closeReloadMenu, openReloadMenu,
  closeWorkspaceMenu, toggleWorkspaceMenu, runWorkspaceMenu, openCustomizeSidebarDialog,
  renderSidebarUpdateDot, renderSidebarFoot, gitLogoSvg, PAGE_ICONS, compactRecentEntries,
  closeWorkspaceMenuIfOutside, compactSidebarNeedsRender,
} = sidebarViewFeature;

const revisionViewFeature = createRevisionViewFeature({
  el, state, api, render, renderIconEl, showToast, confirmDialog, currentReadonly,
  defaultTypeIcon, reload, renderInlineHtml,
  withGitBusy: (...args) => gitViewFeature.withGitBusy(...args),
  scheduleMermaidRender: (...args) => diagramBlockFeature.scheduleMermaidRender(...args),
  highlightCode: (...args) => codeBlockFeature.highlightCode(...args),
  assetFileUrl: (...args) => imageBlockFeature.assetFileUrl(...args),
});
const {
  exitRevisionMode, openRevisionMode, loadRevisionCommits, loadRevisionDiff, restoreRevision,
  renderRevisionView, renderRevisionDocument, renderRevisionDiff, renderRevisionRowProperties,
} = revisionViewFeature;

const pageMenuFeature = createPageMenuFeature({
  el, state, api, platform: APP_PLATFORM, showToast, workspaceReadonly, applyViewOption,
  confirmAndDeleteElement, confirmAndDeleteRowPage, confirmDiscardExtension, contentSettings,
  exitRevisionMode, exportDatabaseSpreadsheet, exportPagePdf, fetchTableForSpreadsheet,
  isRowOrTemplatePageData, openCoverPopover: (...args) => viewCoverChromeFeature.openCoverPopover(...args), openCreateExtensionDialog, openIconPicker,
  openMergeExtensionDialog, openPullOutOfDatabaseDialog, openRevisionMode, openSpreadsheetImport,
  openTemplatesForTable, pageHistories, redoPage, reloadTable, reloadTableData, setPageType,
  setTableViewOptions, setViewCover: (...args) => viewCoverChromeFeature.setViewCover(...args),
  toggleFullWidth, toggleLocked, togglePrivate, togglePropsPanel,
  undoPage, viewOptionsOf, PAGE_ICONS,
});
const { renderPageMenu, closePageMenu } = pageMenuFeature;

const slidesAccordionFeature = createSlidesAccordionFeature({
  el, state, blockEditorData, blocksCommit, columnRowOf, currentReadonly, editorBlocks,
  newColumnGroupId, newEmptyBlock,
  openSlideSettingsPopover: (...args) => slidesPagesFeature.openSlideSettingsPopover(...args),
  renderBlockRow, rerenderMain,
  setSlideSpeakerNotes: (...args) => slidesPagesFeature.setSlideSpeakerNotes(...args),
  updateSlidesPreview: (...args) => slidesPagesFeature.updateSlidesPreview(...args),
});
const { renderBlockRowsForList, renderSlidesAccordion, renderBlocksForEditor, columnsOp, slidesCollapsedSet } = slidesAccordionFeature;

const topbarViewFeature = createTopbarViewFeature({
  el, state, api, platform: APP_PLATFORM, brandSvg, chevronIcon, closeTab, defaultTypeIcon, goHistory,
  hideTabTitlePop, render, renderAiToggleButton, renderIconEl, renderMainContent, setTablerIcon,
  showTabTitlePop, switchTab, toggleSidebar, renderSidebarSearchButton, renderWorkspaceReloadButton,
  openFuzzyFinder: (...args) => fuzzyFeature.openFuzzyFinder(...args),
});
const {
  startTabDrag, updateCustomTopBarMaxButton, renderCustomTopBar, renderStripNav, renderHistoryNav,
  renderTabBar, renderTopStrip, refreshTopChrome, renderMain,
} = topbarViewFeature;

const buttonRuntimeFeature = createButtonRuntimeFeature({
  el, state, api, blocksCommit, buildButtonAiContext, confirmDialog, createAiAssistBox,
  currentReadonly, dbRequest, editorBlocks, loadPage, loadTable, openBoardCard, openElement,
  pagePropertyEntries: (...args) => propertyEditorsFeature.pagePropertyEntries(...args), realTableId, refresh, refreshSidebarItems, refreshTopChrome, reloadRowPage: (...args) => propertyPopoversFeature.reloadRowPage(...args),
  reloadTable, renderCardModal, rerenderMain, savePage, savePageRequest, showToast,
  clearChartTableCache, getBodySaveTimer: () => bodySaveTimer,
  clearBodySaveTimer: () => { clearTimeout(bodySaveTimer); bodySaveTimer = null; },
});
const {
  isButtonBlockLang, buttonConfigFromDef, buttonTableDefs, fetchButtonTable, buttonTableName,
  buttonRowValue, evalButtonExpr, currentButtonContext, refreshButtonUi, runButtonFlow,
  runButtonActions, runButtonAction, renderButtonControl, renderButtonBlock,
  configureButtonColumn, openButtonEditor, previewButtonExpression, buttonMappingSources,
  clearButtonColumnDefsCache, getButtonColumnDefs,
} = buttonRuntimeFeature;

const gitViewFeature = createGitViewFeature({
  el, state, api, platform: APP_PLATFORM, applyWorkspaceInfo, confirmDialog, promptText,
  refreshGitStatus, reload, render, showToast,
});
const {
  openGitSetupDialog, openGitConflictResolver, renderGitProgressDock, updateGitBusyDom,
  setGitBusy, withGitBusy, triggerGitSync, gitSwitchBranchPrompt, gitNewBranchPrompt,
  gitMergeBranchPrompt, gitCloseBranchPrompt, drawGitHostingCard, gitOpError, finishGitChange,
  pickGitFolder, chooseGitBranchDialog, openGitManualConflictDialog, renderConflictSectionPreview,
  openGitMergeEditorDialog,
} = gitViewFeature;

const storageCardFeature = createStorageCardFeature({ el, api, confirmDialog, showToast });
const { drawStorageCard } = storageCardFeature;

const settingsFeature = createSettingsFeature({
  el, state, api, showToast, render, renderIconEl, brandSvg, isBundledDocs, workspaceReadonly,
  settingsTabs, adoptUiPrefs, updateTheme, persistThemePresets, renderAiSettingsCard, creditsSelection,
  formatShortcut, platform: APP_PLATFORM,
});
const { renderSettingsView, checkForUpdatesNow, applyUpdateProgress } = settingsFeature;

const workspaceFeature = createWorkspaceFeature({
  el, state, api, showToast, render, renderIconEl, brandSvg, isBundledDocs, workspaceReadonly,
  openIconPicker, adoptMeta, applyWorkspaceInfo, promptText, refreshWorkspaceMeta, homeConfig,
  updateHomeConfig, toggleHomePinEntry, contentSettings, chooseWorkspaceFolder,
  drawGitHostingCard, drawStorageCard,
});
const { renderWorkspaceView, immediateOpenDocs } = workspaceFeature;

const fuzzyFeature = createFuzzyFeature({
  el, renderIconEl, defaultTypeIcon, state, api, showToast, openElement, reload,
  platform: APP_PLATFORM, renderInlineHtml,
  drawingHighlightPalette: (...args) => drawingBlockViewFeature.drawingHighlightPalette(...args),
  drawingLinkResolver: (...args) => drawingBlockViewFeature.drawingLinkResolver(...args),
  loadDrawingRef: (...args) => drawingBlockViewFeature.loadDrawingRef(...args),
  propertyPill: (...args) => propertyEditorsFeature.propertyPill(...args), attachmentUrl,
});
const { openFuzzyFinder, closeFuzzyFinder, isFuzzyOpen } = fuzzyFeature;

let mediaFeature;
let imageAnnotatorFeature;

const imageBlockFeature = createImageBlockFeature({
  el, state, api, attachmentUrl, blockEditorData, blocksCommit, canAddImages, editorBlocks,
  newBlock, openMediaLibraryPicker: (...args) => mediaFeature.openMediaLibraryPicker(...args),
  render, rerenderMain, showToast, selectBlockForKeyboard,
  openImageAnnotator: (...args) => imageAnnotatorFeature.openImageAnnotator(...args),
});
const {
  renderImageBlock, assetFileUrl, fileToBase64NoPrefix, imageSizeFromBase64, compressImageForStorage,
  insertImageBlockFromPath, openImageChooserForBlock, insertImageFromBase64, insertImageFromFile,
  pickImageForBlock, blockDropIndexAtY, editorHasFiles,
} = imageBlockFeature;

imageAnnotatorFeature = createImageAnnotatorFeature({
  el, api, assetFileUrl: imageBlockFeature.assetFileUrl, blockEditorData, blocksCommit, canAddImages,
  confirmDialog, createElement, editorBlocks, rerenderMain, showToast, platform: APP_PLATFORM,
  compressImageForStorage: imageBlockFeature.compressImageForStorage,
});
const { openImageAnnotator, closeAnnotator, applyAnnotator, enterImageCrop } = imageAnnotatorFeature;

mediaFeature = createMediaFeature({
  el, state, api, showToast, render, currentReadonly, openWorkspaceView, openElement,
  loadMediaLibrary, adoptMeta, attachmentUrl, compressImageForStorage: imageBlockFeature.compressImageForStorage,
});
const {
  renderMediaView, openMediaLibraryPicker, closeMediaLibraryPicker,
  pickMediaUpload, deleteMediaItem, deleteOrphanMedia, toggleMediaGitExcluded,
  setMediaView, mediaStorageAction,
} = mediaFeature;

const audioVideoFeature = createAudioVideoBlockFeature({
  el, state, api, attachmentUrl, blockEditorData, blocksCommit, canAddAudio, canAddVideo,
  editorBlocks, fileToBase64NoPrefix, focusBlock, newBlock, openElement, render, renderIconEl,
  rerenderMain, savePageRequest, setTablerIcon, showToast, openMediaLibraryPicker,
});
const {
  renderAudioBlock, renderAudioBar, renderAudioRecordingBlock, startAudioRecording, stopAudioRecording,
  renderVideoBlock, renderVideoBar, renderVideoRecordingBlock, openVideoChooser, pickVideoFileForBlock,
  startVideoRecording, stopVideoRecording, audioPlayer, isRecordingPage: onRecordingPage,
  openAudioChooser, syncAudioUi, getAudioRecording, getVideoRecording,
} = audioVideoFeature;

const diagramBlockFeature = createDiagramBlockFeature({
  el, state, api, showToast, escapeHtml, setTablerIcon, setActiveBlock, blocksCommit,
});
const {
  scheduleMermaidRender, renderMermaidPreview, mermaidDiagramTitle, closeMermaidBgMenu,
  exportMermaidSvg, openMermaidFullscreen, openMermaidBgMenu, scheduleMathRender, renderMathPreview,
  renderMathBlock, renderGraphPreview, renderGraphBlock,
} = diagramBlockFeature;

const codeBlockFeature = createCodeBlockFeature({
  escapeHtml,
  scheduleMermaidRender: diagramBlockFeature.scheduleMermaidRender,
  scheduleChartRender: chartFeature.scheduleChartRender,
});
const {
  CODE_LANGUAGES, highlightCode, updateCodeHighlight, scheduleCodeAutoSize,
  scheduleCodeHighlight, autosizeBlockSource,
} = codeBlockFeature;
const slidesPagesFeature = createSlidesPagesFeature({
  el, state, api, assetFileUrl, attachmentUrl, blockEditorData, blocksCommit, currentReadonly,
  drawingHighlightPalette: (...args) => drawingBlockViewFeature.drawingHighlightPalette(...args),
  drawingLinkResolver: (...args) => drawingBlockViewFeature.drawingLinkResolver(...args),
  editorBlocks, ensureInlineScope,
  highlightCode: (...args) => codeBlockFeature.highlightCode(...args),
  inlineKeyFor, loadDrawingRef: (...args) => drawingBlockViewFeature.loadDrawingRef(...args), loadInlineTable, newBlock, openMediaLibraryPicker, refresh,
  renderEditableTable, renderGraphPreview: (...args) => diagramBlockFeature.renderGraphPreview(...args),
  renderIconEl, renderInlineHtml, rerenderMain, savePageProperties: (...args) => propertyEditorsFeature.savePageProperties(...args),
  scheduleMathRender: (...args) => diagramBlockFeature.scheduleMathRender(...args),
  showToast, tableViewState, bumpForceReadonly: (delta) => { forceReadonlyRender += delta; },
});
const {
  refreshSlideDrawingViews, refreshSlideInlineViews, slideInlineNode, renderSlideListGroup,
  renderSlideImageBlock, renderSlideTableBlock, renderSlideInlineDatabase, renderSlideGroup,
  slideThemeOptsForPage, renderSlideCanvas, activeSlideIndexForPage, closeSlideSettingsPopover,
  patchSlideSettings, setSlideSpeakerNotes, pickSlideBackgroundImage, slideLayoutMini,
  positionSlidesSettingsPopover, openSlideSettingsPopover, renderSlidesPreviewPanel,
  scheduleSlidesPreviewUpdate, updateSlidesPreview, closeSlidesPlayer, detachSlideTransitionCanvas,
  handleSlidesPresenterCommand, openSlidesSecondScreen, openSlidesPlayer,
  notifySlidesPlayer, handleSlidesPresenterClosed,
} = slidesPagesFeature;
const tableBlockViewFeature = createTableBlockViewFeature({
  el, state, applyBlockNav, blockEditorData, blocksCommit, caretClientRect, clearBlockSelection,
  currentReadonly, domToMarkdown, editorBlocks, focusTitleEnd, newBlock, openElement, render,
  rerenderMain, selectBlockForKeyboard, setActiveBlock, setEditableInlineHtml,
  syncEditableInlineRendering,
});
const {
  closeTableCtxMenu, closeTableCtxMenuIfOutside, applyTableHover, openTableChooser, openTableCtxMenu, tableCommit,
  tableRerender, focusTableCell, tableMoveCell, renderTableBlock, paintTableSelection,
} = tableBlockViewFeature;
const propertyPopoversFeature = createPropertyPopoversFeature({
  el, state, api, platform: APP_PLATFORM, showToast, render, rerenderMain, currentReadonly, dbRequest,
  promptText, propertyValueElement: (...args) => propertyEditorsFeature.propertyValueElement(...args),
  linkedRecordsNode: (...args) => propertyEditorsFeature.linkedRecordsNode(...args),
  pagePropertyEntries: (...args) => propertyEditorsFeature.pagePropertyEntries(...args),
  withPropMeta: (...args) => propertyEditorsFeature.withPropMeta(...args),
  withTypes: (...args) => propertyEditorsFeature.withTypes(...args),
  openColumnIconPicker,
  openDateOptionsDialog: (...args) => propertyEditorsFeature.openDateOptionsDialog(...args),
  openEditOptionsDialog, openFormulaDialog, openIconPicker,
  openIdSetupDialog: (...args) => propertyEditorsFeature.openIdSetupDialog(...args),
  openNumberFormatDialog: (...args) => propertyEditorsFeature.openNumberFormatDialog(...args),
  openRelationOptionsDialog, openRollupDialog,
  openRollupSetupDialog, openMediaLibraryPicker, confirmDeleteProperty, duplicatePropertyDialog,
  duplicatePropertyFlow, buttonConfigFromDef, activeSlideIndexForPage, renderSlidesPreviewPanel,
  renderBlocksForEditor, renderDrawingBlock: (...args) => drawingBlockViewFeature.renderDrawingBlock(...args), renderViewCoverSlot, renderPageStatusSlot,
  compressImageForStorage, fileToBase64NoPrefix, blockDropIndexAtY, editorHasFiles,
  insertImageFromFile, setTableViewOptions, contentSettings, viewOptionsOf,
  savePageProperties: (...args) => propertyEditorsFeature.savePageProperties(...args),
  propertyPill: (...args) => propertyEditorsFeature.propertyPill(...args),
  getLockedProperties: () => LOCKED_PROPERTIES, loadPage, refresh, currentTableData, configureButtonColumn,
  openAddColumnDialog,
});
const {
  closePropPopover, showPropPopover, openSelectPopover, openLongTextPopover, openTextPopover,
  propertyTypeList, openAddPropertyDialog, reloadRowPage, openRowPropertyMenu, openPropertyMenu,
  savePageLayout, openPropertyStyleDialog, openPageLayoutDialog, renderProperties,
} = propertyPopoversFeature;
const drawingBlockViewFeature = createDrawingBlockViewFeature({
  el, state, api, platform: APP_PLATFORM, blockEditorData, blocksCommit, currentReadonly, editorBlocks,
  newBlock, openElement, render, rerenderMain, savePage, showToast,
  clearPendingBodySaveTimeout: () => clearTimeout(bodySaveTimer),
});
const {
  drawingHighlightPalette, drawingCanvasTheme, drawingLinkResolver, openDrawingLinkPicker,
  loadDrawingRef, collectExistingDrawings, openExistingDrawingChooser, insertEmbeddedDrawingBlock,
  openDrawingSourceFocus, openDrawingFocus, closeDrawingFocus, renderDrawingBlock,
} = drawingBlockViewFeature;
const propertyEditorsFeature = createPropertyEditorsFeature({
  el, state, api, currentReadonly, rerenderMain, showToast, dbRequest, apiTableRequest,
  closePropPopover, showPropPopover, openSelectPopover, openLongTextPopover, openTextPopover,
  openPropertyMenu, refresh, reloadTable, savePageRequest, saveTemplateMeta, loadRelationTarget,
  openRefPicker, openRefTarget, numberDisplayNode, rollupNumericDisplayNode, formulaValueNode,
  currentButtonContext, renderButtonControl, getLockedProperties: () => LOCKED_PROPERTIES, liveSetMembers,
});
const {
  pagePropertyEntries, withPropMeta, withTypes, propertyPill, dateEditorControl, patternDateInput,
  openDateSinglePopover, openDateRangePopover, openNumberFormatDialog, openIdSetupDialog,
  openIdOptionsDialog, openDateOptionsDialog, placeChip, openPlacePicker, openRowRelationPicker,
  linkedRecordsNode, propertyValueElement,
} = propertyEditorsFeature;
const viewCoverChromeFeature = createViewCoverChromeFeature({
  el, state, api, platform: APP_PLATFORM, showToast, render, rerenderMain, currentReadonly,
  contentSettings, favoriteStarButton, compressImageForStorage, fileToBase64NoPrefix, openElement,
  openIconPicker, openMediaLibraryPicker, refresh, renderIconEl, renderPageMenu, renderProperties,
  closePageMenu,
});
const {
  coverKind, coverGradient, setViewCover, coverPosOf, startCoverReposition, parseCoverInput, setCoverFromBase64,
  setCoverFromUrl, handleCoverFile, openCoverPopover, openElementMenu, renderBreadcrumbs,
  renderPrivateBadge, renderViewTopbar, renderViewChrome,
} = viewCoverChromeFeature;
const superMenuFeature = createSuperMenuFeature({
  el, state, api, platform: APP_PLATFORM, showToast, render, themeSchemeList, closeFuzzyFinder,
  isFuzzyOpen, openFuzzyFinder, applyTheme, applyViewOption, applyWorkspaceInfo, checkForUpdatesNow,
  confirmAndDeleteElement, confirmAndDeleteRowPage, contentSettings, createElement, currentTableData,
  dbRequest, deleteMediaItem, deleteOrphanMedia, exitRevisionMode, exportDatabaseSpreadsheet,
  exportPagePdf, gitCloseBranchPrompt, gitMergeBranchPrompt, gitNewBranchPrompt,
  gitSwitchBranchPrompt, homeConfig, immediateOpenDocs, loadLibrary, loadMediaLibrary,
  mediaStorageAction, openAiChat, openCalendarGotoDialog, openCoverPopover, openCreateExtensionDialog,
  openElement, openGitConflictResolver, openGitSetupDialog, openHome, openIconPicker, openLibrary,
  openMediaLibrary, openMergeExtensionDialog, openOverallCalendar, openPullArticleDialog,
  openPullOutOfDatabaseDialog, openRevisionMode, openSettings, openSpreadsheetImport,
  openSwitchWorkspaceDialog, openTemplatesForTable, openWorkspaceView, pickMediaUpload, promptText,
  redoPage, refresh, reload, reloadTable, reloadTableData, rowDefaultsFields, savePageRequest,
  selectedTextOutsideAi, sendAiMessage, setMediaView, setPageType, setTableViewOptions, setViewCover,
  sidebarAction, startNewAiChat, toggleFullWidth, toggleLocked, toggleMediaGitExcluded, togglePrivate,
  togglePropsPanel, toggleSidebar, triggerGitSync, undoPage, updateTheme, viewOptionsOf,
  workspaceReadonly,
});
const {
  openSuperMenu, closeSuperMenu, executeSuperAction, superHighlightedLabel, openKeyboardShortcuts,
  closeKeyboardShortcuts, shiftOverallCalendarMonth, openElementMaxWidthDialog,
  aiConfigured, aiInlineAssistEnabled, AI_PROVIDER_FALLBACK, isSuperMenuOpen, isShortcutsOverlayOpen,
} = superMenuFeature;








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
let gitAutoCheckInFlight = false;
let gitAutoSyncTimer = null;
let gitAutoSyncInFlight = false;
let gitChangeSyncTimer = null;

function refreshWorkspaceReloadButton() {
  const old = document.querySelector(".workspace-reload-btn");
  if (old) old.replaceWith(renderWorkspaceReloadButton());
}

async function runGitAutoCheck() {
  if (!api.gitAutoCheck || state.gitBusy || gitAutoCheckInFlight || gitAutoSyncInFlight) return;
  if (!(state.gitStatus && state.gitStatus.repo)) return;
  gitAutoCheckInFlight = true;
  let r = null;
  try { r = await api.gitAutoCheck?.(); } catch { r = null; } finally { gitAutoCheckInFlight = false; }
  if (r && r.ok && r.status) {
    state.gitStatus = r.status;
    refreshWorkspaceReloadButton();
  }
}

async function runGitAutoSync({ quiet = false } = {}) {
  if (!api.gitAutoSync || state.gitBusy || gitAutoSyncInFlight || gitAutoCheckInFlight) return;
  if (!(state.gitStatus && state.gitStatus.repo)) return;
  gitAutoSyncInFlight = true;
  let r = null;
  try { r = await api.gitAutoSync?.(); } catch { r = null; } finally { gitAutoSyncInFlight = false; }
  if (!r) return;
  if (r.status) {
    state.gitStatus = r.status;
    refreshWorkspaceReloadButton();
  }
  if (r.ok && !r.skipped) {
    if (r.pulled) { await reload(); render(); }
    if (!quiet) {
      if (r.localOnly) {
        showToast(r.committed ? "Saved local version" : "Auto-versioned");
        return;
      }
      const parts = [];
      if (r.pulled) parts.push("pulled");
      if (r.pushed) parts.push("pushed");
      if (r.committed && !r.pushed && !r.pulled) parts.push("committed");
      showToast(parts.length ? `Auto-sync: ${parts.join(" · ")}` : "Auto-synced with Git");
    }
  }
}

/** Debounced sync after local workspace file changes (Git setting
 *  `syncOnChange`). Works independently of the interval auto-sync. */
function scheduleGitSyncOnChange() {
  if (!(state.gitStatus && state.gitStatus.repo && state.gitStatus.syncOnChange)) return;
  if (gitChangeSyncTimer) clearTimeout(gitChangeSyncTimer);
  const attempt = async () => {
    gitChangeSyncTimer = null;
    const st = state.gitStatus;
    if (!(st && st.repo && st.syncOnChange)) return;
    if (state.gitBusy || gitAutoSyncInFlight || gitAutoCheckInFlight) {
      gitChangeSyncTimer = setTimeout(attempt, 500);
      return;
    }
    await runGitAutoSync({ quiet: true });
  };
  gitChangeSyncTimer = setTimeout(attempt, 700);
}

function scheduleGitAutoSync() {
  if (gitAutoSyncTimer) { clearTimeout(gitAutoSyncTimer); gitAutoSyncTimer = null; }
  const st = state.gitStatus;
  const mins = st && st.repo ? Number(st.autoSyncMinutes ?? 0) : 0;
  if (!Number.isFinite(mins) || mins <= 0) return;
  const minutes = Math.max(1, Math.min(60, Math.round(mins)));
  gitAutoSyncTimer = setTimeout(async () => {
    gitAutoSyncTimer = null;
    await runGitAutoSync();
    scheduleGitAutoSync();
  }, minutes * 60_000);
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
  scheduleGitAutoSync();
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
  state.drawingRefs = {};
  state.drawingLinks = {};
  state.inlineTables = {};
  clearChartTableCache();
  clearButtonColumnDefsCache();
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
  if (sel.kind === "media") { await loadMediaLibrary({ silent: true }); return; }
  if (sel.kind === "calendar") { await loadOverallCalendar(); return; }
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
    state.pageHashes.set(id, r.result.content_hash || "");
    rememberPageBase(id, r.result.title, r.result.blocks || []);
    // Recover an unresolved local draft from a previous conflict, if one exists.
    const draft = readPageDraft(id);
    if (draft && Array.isArray(draft.blocks)) {
      const loadedSnap = pageSnapshotFrom(r.result.title, r.result.blocks || []);
      const draftSnap = pageSnapshotFrom(draft.title, draft.blocks);
      if (JSON.stringify(loadedSnap) !== JSON.stringify(draftSnap)) {
        state.pageConflicts.set(id, {
          id,
          local: draftSnap,
          remote: r.result,
          base: draft.base || null,
          expectedHash: "",
          currentHash: r.result.content_hash || "",
        });
        queueMicrotask(() => { if (state.pageConflicts.has(id)) openPageConflictDialog(id); });
      } else {
        clearPageDraft(id);
      }
    }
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
  let r = await api.request("table", params);
  // Dashboards aggregate the full filtered result set, so bypass the database
  // row_limit when the loaded view is a dashboard layout (explicit page size
  // from Load more is still cleared for the dashboard's own request).
  if (r.ok && r.result && r.result.layout === "dashboard" && r.result.has_more) {
    const fullParams = { ...params, ignore_row_limit: true };
    delete fullParams.limit;
    const full = await api.request("table", fullParams);
    if (full.ok && full.result) r = full;
  }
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
      tempSearch: st && st.tempSearch ? st.tempSearch : "",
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
  if (!state.tableView[tableId]) state.tableView[tableId] = { activeViewId: null, draft: null, dirty: false, tempFilter: null, tempSearch: "", tempSort: null, tempGroupBy: null, tempGroupDisplay: null, sessionView: false };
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
  const query = String(st.tempSearch || "").trim();
  const layout = normalizeViewLayout(data.layout);
  if (query && (layout === "table" || layout === "list")) {
    rows = filterRowsBySearch(rows, defs, visibleSearchColumns(tableId, data), query);
  }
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

/** Column keys searched by the temporary table/list search box: the title
 *  plus all currently visible columns of the layout. */
function visibleSearchColumns(tableId, data) {
  const defs = data.column_defs || [];
  const layout = normalizeViewLayout(data.layout);
  const keys = [];
  if (layout === "list") {
    const titleDef = defs.find((d) => d && isTitleColumnDef(d)) || defs[0] || null;
    if (titleDef) keys.push(titleDef.key);
    for (const it of listDisplayItems(data.list_items, defs)) {
      if (it.kind === "column" && it.key && !keys.includes(it.key)) keys.push(it.key);
    }
    return keys;
  }
  for (const label of displayTableColumns(tableId, data)) {
    const def = defs.find((d) => d && ((d.label || d.key) === label || d.key === label));
    const key = def ? def.key : label;
    if (key && !keys.includes(key)) keys.push(key);
  }
  return keys;
}

/** Current data of the open database (when that database is selected). */
function currentTableData(tableId) {
  if (isInlineKey(tableId)) return state.inlineTables[tableId]?.data || null;
  const sel = state.selection;
  return sel.kind === "database" && !sel.inlineKey && sel.id === tableId ? sel.data : null;
}

/** Save a column layout on the active view (persisted via upsert_view) or as
 *  session state when the "All pages" tab is active. */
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
  st.tempSearch = "";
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

/** Toggle Private (hidden from AI and MCP) on a page or database, then refresh. */
async function togglePrivate(kind, id, isPrivate) {
  const r = await api.request("set_private", { kind, id, private: !!isPrivate });
  if (!r.ok) { showToast(`Privacy setting failed: ${r.error}`); return; }
  await reload();
  await reopenSelection();
  render();
  showToast(isPrivate ? "Private — hidden from AI and MCP" : "Available to AI and MCP");
}

// ---- Concurrent page saves: hashes, drafts and conflict state -------------
function pageDraftKey(id) {
  return `baseless.pageDraft:${encodeURIComponent(state.root || "")}:${id}`;
}

function readPageDraft(id) {
  try {
    const raw = localStorage.getItem(pageDraftKey(id));
    if (!raw) return null;
    const d = JSON.parse(raw);
    return d && typeof d === "object" ? d : null;
  } catch { return null; }
}

function storePageDraft(id, draft) {
  try {
    const snap = pageSnapshotFrom(draft && draft.title, draft && draft.blocks);
    localStorage.setItem(pageDraftKey(id), JSON.stringify({
      title: snap.title,
      blocks: snap.blocks,
      base: (draft && draft.base) || state.pageBases.get(id) || null,
      savedAt: Date.now(),
    }));
  } catch { /* storage unavailable */ }
}

function clearPageDraft(id) {
  try { localStorage.removeItem(pageDraftKey(id)); } catch { /* ignore */ }
}

function rememberPageBase(id, title, blocks) {
  state.pageBases.set(id, pageSnapshotFrom(title || "", blocks || []));
}

function currentPageSnapshot(id) {
  const sel = state.selection;
  if (!(sel.kind === "page" && sel.id === id && sel.data)) return null;
  return pageSnapshotFrom(sel.data.title || "", sel.data.blocks || []);
}

function isPageDirty(id) {
  const base = state.pageBases.get(id);
  if (!base) return false;
  const cur = currentPageSnapshot(id);
  return !!cur && JSON.stringify(base) !== JSON.stringify(cur);
}

function applyRemotePageData(id, remote, { rerender = true } = {}) {
  state.pageHashes.set(id, remote.content_hash || "");
  rememberPageBase(id, remote.title || "", remote.blocks || []);
  state.pageConflicts.delete(id);
  clearPageDraft(id);
  closePageConflictDialogs(id);
  const sel = state.selection;
  if (!(sel.kind === "page" && sel.id === id)) return false;
  sel.data = { ...remote };
  sel.error = "";
  if (rerender) {
    rerenderMain();
    syncActiveTabTitle();
    refreshTopChrome();
  }
  return true;
}

function handlePageConflict(id, local, remote, meta = {}) {
  if (!remote) return;
  const localSnap = pageSnapshotFrom(local && local.title, local && local.blocks);
  const conflict = {
    id,
    local: { title: localSnap.title, blocks: localSnap.blocks, ...(local && local.properties ? { properties: local.properties } : {}) },
    remote,
    base: state.pageBases.get(id) || null,
    expectedHash: meta.expected_hash || state.pageHashes.get(id) || "",
    currentHash: meta.current_hash || remote.content_hash || "",
  };
  state.pageConflicts.set(id, conflict);
  storePageDraft(id, { title: localSnap.title, blocks: localSnap.blocks, base: conflict.base });
  if (bodySaveTimer) { clearTimeout(bodySaveTimer); bodySaveTimer = null; }
  updatePagePresenceBanners();
  openPageConflictDialog(id);
}

function applySavedPageState(id, result, fallbackBlocks = null) {
  if (!result) return;
  recordHomeActivity("page", id, "edited");
  if (result.content_hash) state.pageHashes.set(id, result.content_hash);
  const sel = state.selection;
  const savedBlocks = sel.kind === "page" && sel.id === id && sel.data
    ? sel.data.blocks
    : (fallbackBlocks || result.blocks || []);
  rememberPageBase(id, result.title, savedBlocks);
  state.pageConflicts.delete(id);
  clearPageDraft(id);
}

/** Shared save_page request for every page write: injects the last known hash
 *  and routes stale saves into the conflict dialog. Returns ok:false on conflict. */
async function savePageRequest(args) {
  const payload = { ...(args || {}) };
  const id = payload.id;
  const base = payload.base_hash !== undefined ? payload.base_hash : state.pageHashes.get(id);
  if (base && payload.base_hash === undefined) payload.base_hash = base;
  const r = await api.request("save_page", payload);
  if (r && r.ok && r.result && r.result.conflict) {
    const localBlocks = Array.isArray(payload.blocks) ? payload.blocks : (typeof payload.body === "string" ? parseMarkdownBlocks(payload.body) : []);
    handlePageConflict(id, { title: payload.title || "", blocks: localBlocks, ...(payload.properties ? { properties: payload.properties } : {}) }, r.result.current, r.result);
    return { ok: false, error: "Page changed elsewhere — resolve the conflict", conflict: true, result: r.result };
  }
  if (r && r.ok && r.result) {
    applySavedPageState(id, r.result, Array.isArray(payload.blocks) ? payload.blocks : null);
  }
  return r;
}

async function savePage(id, title, blocks, properties, historyOpts = {}) {
  const baseHash = historyOpts.baseHash !== undefined ? historyOpts.baseHash : state.pageHashes.get(id);
  const payload = { id, title, blocks, ...(properties ? { properties } : {}), ...(baseHash ? { base_hash: baseHash } : {}) };
  const r = await savePageRequest( payload);
  if (r.ok && r.result && r.result.conflict) {
    handlePageConflict(id, { title, blocks, ...(properties ? { properties } : {}) }, r.result.current, r.result);
    return r;
  }
  if (r.ok) {
    for (const key of Object.keys(state.drawingRefs || {})) {
      if (key.startsWith(`${id}:`)) delete state.drawingRefs[key];
    }
    const sel = state.selection;
    if (sel.kind === "page" && sel.id === id && sel.data) {
      // Keep the client-side block objects (they carry __uid and are what the
      // editor/DOM reference); only adopt server-side properties. Replacing
      // `data` wholesale would orphan the blocks the DOM is currently editing.
      sel.data.title = r.result.title;
      sel.data.properties = r.result.properties;
      sel.data.body = r.result.body;
      sel.data.content_hash = r.result.content_hash || sel.data.content_hash || "";
    }
    if (r.result.content_hash) state.pageHashes.set(id, r.result.content_hash);
    const savedBlocks = (sel.kind === "page" && sel.id === id && sel.data ? sel.data.blocks : blocks);
    rememberPageBase(id, r.result.title, savedBlocks);
    state.pageConflicts.delete(id);
    clearPageDraft(id);
    // Record the saved content for page undo/redo (typing coalesces).
    recordPageHistory(id, r.result.title, savedBlocks, historyOpts.coalesce || 0);
    if (!historyOpts.skipRefresh) await refresh();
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
    if (state.pageConflicts.has(sel.id)) {
      storePageDraft(sel.id, { title: sel.data.title || "", blocks: sel.data.blocks || [], base: state.pageBases.get(sel.id) || null });
      return;
    }
    // Body typing never changes sidebar title/order, so skip the extra sidebar
    // IPC refresh + DOM rebuild after an autosave.
    await savePage(sel.id, sel.data.title || "", sel.data.blocks || [], undefined, { coalesce: 1200, skipRefresh: true });
  }, 500);
}

function closePageConflictDialogs(id = null) {
  document.querySelectorAll(".page-conflict-overlay").forEach((node) => {
    if (!id || node.dataset.pageId === id) node.remove();
  });
}

let activePageMerge = null;
function closePageMergeDialogs() {
  document.querySelectorAll(".page-merge-overlay").forEach((node) => node.remove());
  activePageMerge = null;
}

function openPageConflictDialog(id) {
  const c = state.pageConflicts.get(id);
  if (!c) return;
  closePageConflictDialogs(id);
  closePageMergeDialogs();
  const title = (c.local && c.local.title) || (c.remote && c.remote.title) || "this page";
  const overlay = el("div", { class: "confirm-overlay page-conflict-overlay", "data-page-id": id });
  const dialog = el("div", { class: "confirm-dialog page-conflict-dialog", role: "dialog", "aria-modal": "true", "aria-label": "Page changed in another window" },
    el("h3", {}, "Page changed in another window"),
    el("p", { class: "form-hint" }, `“${title}” changed on disk since you opened it. Your edits are kept as a local draft and autosave is paused so neither version is lost.`),
    el("div", { class: "page-conflict-actions" },
      el("button", { class: "small-btn", type: "button", onclick: () => { void reloadPageConflict(id); } }, "Reload from disk"),
      el("button", { class: "small-btn", type: "button", onclick: () => { void saveConflictCopy(id); } }, "Save as conflict copy"),
      el("button", { class: "small-btn", type: "button", onclick: () => { void overwritePageConflict(id); } }, "Overwrite with my version"),
      el("button", { class: "small-btn primary", type: "button", onclick: () => { openPageMergeDialog(id); } }, "Merge…"),
    ),
  );
  overlay.append(dialog);
  document.body.append(overlay);
}

async function reloadPageConflict(id) {
  const c = state.pageConflicts.get(id);
  if (!c) return;
  applyRemotePageData(id, c.remote, { rerender: true });
  closePageConflictDialogs(id);
  showToast("Reloaded page from disk");
}

async function overwritePageConflict(id) {
  const c = state.pageConflicts.get(id);
  if (!c) return;
  const baseHash = c.currentHash || (c.remote && c.remote.content_hash) || "";
  const payload = {
    id,
    title: c.local.title || "",
    blocks: c.local.blocks || [],
    ...(c.local.properties ? { properties: c.local.properties } : {}),
    ...(baseHash ? { base_hash: baseHash } : {}),
  };
  const r = await savePageRequest( payload);
  if (!r.ok || (r.result && r.result.conflict)) {
    if (r.result && r.result.current) {
      c.remote = r.result.current;
      c.currentHash = r.result.current.content_hash || "";
    }
    showToast(`Could not overwrite: ${(r && r.error) || "the page changed again"}`);
    openPageConflictDialog(id);
    return;
  }
  for (const key of Object.keys(state.drawingRefs || {})) {
    if (key.startsWith(`${id}:`)) delete state.drawingRefs[key];
  }
  const sel = state.selection;
  const localBlocks = (sel.kind === "page" && sel.id === id && sel.data ? sel.data.blocks : c.local.blocks);
  if (r.result.content_hash) state.pageHashes.set(id, r.result.content_hash);
  rememberPageBase(id, r.result.title, localBlocks);
  if (sel.kind === "page" && sel.id === id && sel.data) {
    sel.data.title = r.result.title;
    sel.data.properties = r.result.properties;
    sel.data.body = r.result.body;
    sel.data.content_hash = r.result.content_hash || "";
  }
  state.pageConflicts.delete(id);
  clearPageDraft(id);
  closePageConflictDialogs(id);
  closePageMergeDialogs();
  if (sel.kind === "page" && sel.id === id) {
    await refresh();
    rerenderMain();
    syncActiveTabTitle();
    refreshTopChrome();
  }
  showToast("Overwrote page with your version");
}

async function saveConflictCopy(id) {
  const c = state.pageConflicts.get(id);
  if (!c) return;
  const baseTitle = String((c.local && c.local.title) || (c.remote && c.remote.title) || "Untitled").trim() || "Untitled";
  const copyTitle = `${baseTitle} (conflict copy)`;
  closePageConflictDialogs(id);
  let created = null;
  try { created = await api.request("create", { kind: "page", title: copyTitle }); } catch { created = null; }
  if (!created || !created.ok || !created.result || !created.result.id) {
    showToast(`Could not create conflict copy: ${(created && created.error) || "unknown error"}`);
    openPageConflictDialog(id);
    return;
  }
  const saveArgs = { id: created.result.id, title: copyTitle, blocks: c.local.blocks || [] };
  if (c.local.properties) saveArgs.properties = c.local.properties;
  let saved = null;
  try { saved = await savePageRequest( saveArgs); } catch { saved = null; }
  if (!saved || !saved.ok || (saved.result && saved.result.conflict)) {
    showToast(`Could not save conflict copy: ${(saved && saved.error) || "unknown error"}`);
    openPageConflictDialog(id);
    return;
  }
  // Current page converges to the version on disk; local edits live in the copy.
  applyRemotePageData(id, c.remote, { rerender: false });
  closePageConflictDialogs(id);
  await reload();
  await openElement("page", created.result.id, { newTab: true });
  showToast(`Saved local edits as “${copyTitle}”`);
}

function mergeBlocksPreview(blocks) {
  const list = Array.isArray(blocks) ? blocks : [];
  if (!list.length) return el("div", { class: "page-merge-empty" }, "(empty)");
  return el("div", { class: "page-merge-blocks" }, ...list.map((b) => el("div", { class: `page-merge-block page-merge-block-${b.type || "paragraph"}` },
    el("span", { class: "page-merge-block-type" }, b.type || "paragraph"),
    el("span", { class: "page-merge-block-text" }, b.text || ""),
  )));
}

function openPageMergeDialog(id) {
  const c = state.pageConflicts.get(id);
  if (!c) return;
  closePageConflictDialogs(id);
  closePageMergeDialogs();
  const remoteModel = { title: c.remote.title || "", blocks: c.remote.blocks || [] };
  const localModel = { title: c.local.title || "", blocks: c.local.blocks || [] };
  const baseModel = c.base ? { title: c.base.title || "", blocks: c.base.blocks || [] } : { title: remoteModel.title, blocks: remoteModel.blocks.map((b) => ({ ...b })) };
  const merged = mergePageModels({ base: baseModel, local: localModel, remote: remoteModel });
  const overlay = el("div", { class: "confirm-overlay page-merge-overlay" });
  const dialog = el("div", { class: "confirm-dialog page-merge-dialog wide", role: "dialog", "aria-modal": "true", "aria-label": "Merge page changes" });
  activePageMerge = { id, merged, choices: {}, titleChoice: null, overlay };
  const bodyHost = el("div", { class: "page-merge-body" });
  const applyBtn = el("button", { class: "small-btn primary page-merge-apply", type: "button", disabled: "disabled" }, "Apply merged result");
  const cancelBtn = el("button", { class: "small-btn", type: "button", onclick: () => { closePageMergeDialogs(); openPageConflictDialog(id); } }, "Back");
  const draw = () => {
    const st = activePageMerge;
    if (!st) return;
    bodyHost.replaceChildren();
    if (merged.titleConflict) {
      const tc = merged.titleConflict;
      bodyHost.append(el("section", { class: "page-merge-section page-merge-title-conflict" },
        el("h4", {}, "Title conflict"),
        el("div", { class: "page-merge-columns" },
          el("div", { class: "page-merge-col" }, el("div", { class: "page-merge-col-head" }, "Base"), el("div", { class: "page-merge-title-text" }, tc.base || "(empty)")),
          el("div", { class: "page-merge-col" }, el("div", { class: "page-merge-col-head" }, "Local"), el("div", { class: "page-merge-title-text" }, tc.local || "(empty)")),
          el("div", { class: "page-merge-col" }, el("div", { class: "page-merge-col-head" }, "Remote"), el("div", { class: "page-merge-title-text" }, tc.remote || "(empty)")),
        ),
        el("div", { class: "page-merge-choices" },
          el("button", { class: `small-btn page-merge-choice${st.titleChoice === "local" ? " active" : ""}`, type: "button", onclick: () => { st.titleChoice = "local"; draw(); } }, "Use local title"),
          el("button", { class: `small-btn page-merge-choice${st.titleChoice === "remote" ? " active" : ""}`, type: "button", onclick: () => { st.titleChoice = "remote"; draw(); } }, "Use remote title"),
        ),
      ));
    }
    for (const conflict of merged.conflicts) {
      const st2 = activePageMerge;
      bodyHost.append(el("section", { class: "page-merge-section page-merge-conflict", "data-conflict-id": String(conflict.id) },
        el("h4", {}, `Block conflict ${Number(conflict.id) + 1}`),
        el("div", { class: "page-merge-columns" },
          el("div", { class: "page-merge-col" }, el("div", { class: "page-merge-col-head" }, "Base"), mergeBlocksPreview(conflict.baseBlocks)),
          el("div", { class: "page-merge-col" }, el("div", { class: "page-merge-col-head" }, "Local"), mergeBlocksPreview(conflict.localBlocks)),
          el("div", { class: "page-merge-col" }, el("div", { class: "page-merge-col-head" }, "Remote"), mergeBlocksPreview(conflict.remoteBlocks)),
        ),
        el("div", { class: "page-merge-choices" },
          ...[["local", "Use local"], ["remote", "Use remote"], ["both", "Keep both"]].map(([choice, label]) =>
            el("button", {
              class: `small-btn page-merge-choice${st2 && st2.choices[conflict.id] === choice ? " active" : ""}`,
              type: "button",
              onclick: () => { if (!activePageMerge) return; activePageMerge.choices[conflict.id] = choice; draw(); },
            }, label)),
        ),
      ));
    }
    if (!merged.titleConflict && !merged.conflicts.length) {
      bodyHost.append(el("div", { class: "form-hint" }, "Non-overlapping edits were merged automatically. Review the result and apply it."));
      bodyHost.append(mergeBlocksPreview(resolvePageMerge(merged).blocks));
    }
    const resolved = resolvePageMerge(merged, { titleChoice: st.titleChoice, choices: st.choices });
    if (resolved) applyBtn.removeAttribute("disabled"); else applyBtn.setAttribute("disabled", "disabled");
  };
  applyBtn.addEventListener("click", async () => {
    const st = activePageMerge;
    if (!st) return;
    const resolved = resolvePageMerge(merged, { titleChoice: st.titleChoice, choices: st.choices });
    if (!resolved) return;
    const baseHash = c.currentHash || (c.remote && c.remote.content_hash) || "";
    const payload = {
      id,
      title: resolved.title,
      blocks: resolved.blocks,
      ...(c.local.properties ? { properties: c.local.properties } : {}),
      ...(baseHash ? { base_hash: baseHash } : {}),
    };
    applyBtn.setAttribute("disabled", "disabled");
    const r = await savePageRequest( payload);
    if (!r.ok || (r.result && r.result.conflict)) {
      if (r.result && r.result.current) { c.remote = r.result.current; c.currentHash = r.result.current.content_hash || ""; }
      showToast(`Could not merge: ${(r && r.error) || "the page changed again"}`);
      closePageMergeDialogs();
      openPageConflictDialog(id);
      return;
    }
    closePageMergeDialogs();
    closePageConflictDialogs(id);
    for (const key of Object.keys(state.drawingRefs || {})) {
      if (key.startsWith(`${id}:`)) delete state.drawingRefs[key];
    }
    const sel = state.selection;
    if (r.result.content_hash) state.pageHashes.set(id, r.result.content_hash);
    rememberPageBase(id, r.result.title, r.result.blocks || resolved.blocks);
    state.pageConflicts.delete(id);
    clearPageDraft(id);
    if (sel.kind === "page" && sel.id === id && sel.data) {
      sel.data.title = r.result.title;
      sel.data.properties = r.result.properties;
      sel.data.body = r.result.body;
      sel.data.blocks = r.result.blocks || resolved.blocks;
      sel.data.content_hash = r.result.content_hash || "";
      rerenderMain();
      syncActiveTabTitle();
      refreshTopChrome();
    }
    showToast("Merged page changes");
  });
  dialog.append(
    el("h3", {}, "Merge page changes"),
    el("p", { class: "form-hint" }, "Non-overlapping block edits merge automatically. Choose a side for each conflicting block."),
    bodyHost,
    el("div", { class: "form-actions" }, cancelBtn, applyBtn),
  );
  overlay.append(dialog);
  document.body.append(overlay);
  draw();
}

// ---- Per-window presence warnings and external file-change reload --------
let externalPageCheckTimer = null;
let externalPageCheckPath = "";

function pageStatusNodes(id) {
  const nodes = [];
  if (state.otherWindowPages && state.otherWindowPages.has(id)) {
    nodes.push(el("div", { class: "page-presence-banner", role: "status" },
      el("span", { class: "mi", "aria-hidden": "true" }, "info"),
      el("span", {}, " This page is also open in another window. Changes are protected against silent overwrite; resolve a conflict if prompted."),
    ));
  }
  if (state.pageConflicts && state.pageConflicts.has(id)) {
    nodes.push(el("div", { class: "page-conflict-banner", role: "alert" },
      el("span", {}, "This page changed in another window. Your edits are kept as a draft."),
      el("button", { class: "small-btn", type: "button", onclick: () => openPageConflictDialog(id) }, "Resolve conflict…"),
    ));
  }
  return nodes;
}

function renderPageStatusSlot(sel) {
  return el("div", { class: "page-status-slot", "data-page-id": sel.id }, ...pageStatusNodes(sel.id));
}

function updatePagePresenceBanners() {
  document.querySelectorAll(".page-status-slot").forEach((slot) => {
    const id = slot.dataset.pageId || "";
    slot.replaceChildren(...pageStatusNodes(id));
  });
}

function syncWindowPresence() {
  if (!api.setWindowPages) return;
  const ids = new Set();
  for (const t of state.tabs || []) {
    if (t && t.kind === "page" && t.id) ids.add(t.id);
  }
  if (state.selection && state.selection.kind === "page" && state.selection.id) ids.add(state.selection.id);
  if (state.cardModal && state.cardModal.pageId) ids.add(state.cardModal.pageId);
  const pages = [...ids].sort();
  const key = pages.join("\n");
  if (key === getWindowPresenceKey()) return;
  setWindowPresenceKey(key);
  Promise.resolve(api.setWindowPages(pages)).then((res) => {
    if (!res || !res.ok || !Array.isArray(res.pages)) return;
    state.otherWindowPages = new Set(res.pages);
    updatePagePresenceBanners();
  }).catch(() => {});
}

function handleWorkspaceFileChange(relPath) {
  const p = String(relPath || "").replace(/\\/g, "/");
  if (!p.startsWith("docs/") || !p.endsWith(".md")) return;
  externalPageCheckPath = p;
  if (externalPageCheckTimer) clearTimeout(externalPageCheckTimer);
  externalPageCheckTimer = setTimeout(() => {
    externalPageCheckTimer = null;
    void checkExternalPageChange(externalPageCheckPath);
  }, 150);
}

async function checkExternalPageChange(relPath) {
  const sel = state.selection;
  if (!(sel.kind === "page" && sel.id && sel.data)) return;
  const expected = `docs/${String(sel.data.path || "").replace(/^\/+/, "").replace(/\/+/g, "/")}`;
  if (expected !== relPath) return;
  const id = sel.id;
  let r = null;
  try { r = await api.request("page", { id }); } catch { r = null; }
  if (!r || !r.ok || !r.result) return;
  if (!(state.selection.kind === "page" && state.selection.id === id && state.selection.data)) return;
  const remote = r.result;
  const known = state.pageHashes.get(id) || "";
  if (remote.content_hash && remote.content_hash === known) return;
  if (state.pageConflicts.has(id)) {
    const c = state.pageConflicts.get(id);
    c.remote = remote;
    c.currentHash = remote.content_hash || "";
    return;
  }
  if (isPageDirty(id)) {
    const local = pageSnapshotFrom(sel.data.title || "", sel.data.blocks || []);
    handlePageConflict(id, local, remote, { expected_hash: known, current_hash: remote.content_hash || "" });
    return;
  }
  if (bodySaveTimer) { clearTimeout(bodySaveTimer); bodySaveTimer = null; }
  applyRemotePageData(id, remote, { rerender: true });
  showToast("Reloaded — page changed in another window");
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
    refreshSidebarItems();
    refreshTopChrome();
  });
}

// ---------------------------------------------------------------------------
// Block model + block editor
// ---------------------------------------------------------------------------
// A block: { type, text, checked? }. Types: paragraph, h1, h2, h3, bullet,
// numbered, todo, quote, code, divider, raw. The core serializes blocks to
// markdown on save and parses them back on load, so markdown is the on-disk format.

const BLOCK_COMMANDS = [
  { type: "__page", keywords: ["page", "child", "subpage", "sub-page"], label: "Page", hint: "Create a child page inside this page" },
  { type: "__linkpage", keywords: ["link", "link-to-page", "link to page", "reference", "mention", "page link"], label: "Link to page", hint: "Link to an existing page with its icon and title" },
  { type: "__database", keywords: ["database", "db", "table", "child"], label: "Database", hint: "Create a database inside this page" },
  { type: "__inlinedb", keywords: ["inline", "inline-database", "inline database", "embedded database", "embed database", "database"], label: "Inline database", hint: "Embed a database in this page (existing or new)" },
  { type: "drawing", keywords: ["drawing", "draw", "diagram", "inline-drawing", "inline drawing", "canvas", "sketch"], label: "Drawing", hint: "Insert a new drawing canvas with shapes, arrows and freehand" },
  { type: "__drawingembed", keywords: ["existing drawing", "inline existing drawing", "embed drawing", "reference drawing", "drawing from page"], label: "Existing drawing", hint: "Inline an existing drawing from this workspace" },
  { type: "paragraph", keywords: ["text", "paragraph", "p"], label: "Text", hint: "Just start typing" },
  { type: "h1", keywords: ["h1", "heading", "title"], label: "Heading 1", hint: "Big section title" },
  { type: "h2", keywords: ["h2", "heading"], label: "Heading 2", hint: "Medium section title" },
  { type: "h3", keywords: ["h3", "heading"], label: "Heading 3", hint: "Small section title" },
  { type: "h4", keywords: ["h4", "heading"], label: "Heading 4", hint: "Tiny section title" },
  { type: "bullet", keywords: ["bullet", "list", "ul", "unordered"], label: "Bulleted list", hint: "Simple list" },
  { type: "numbered", keywords: ["numbered", "ordered", "ol", "number"], label: "Numbered list", hint: "List with numbers" },
  { type: "todo", keywords: ["todo", "task", "checkbox", "check"], label: "To-do list", hint: "Track tasks with checkboxes" },
  { type: "quote", keywords: ["quote", "blockquote"], label: "Quote", hint: "Capture a quote" },
  { type: "spoiler", keywords: ["spoiler", "secret", "hidden", "hide", "reveal"], label: "Spoiler", hint: "Hidden text revealed with an eye button" },
  { type: "code", keywords: ["code", "codeblock", "pre"], label: "Code", hint: "Capture a code snippet" },
  { type: "__chart", keywords: ["chart", "graph", "plot", "bar", "line", "pie", "donut", "radar", "scatter", "bubble", "visualization"], label: "Chart", hint: "Create a chart from database rows" },
  { type: "__summary", keywords: ["summary", "metric", "kpi", "sparkline", "formula summary", "stat"], label: "Formula summary / sparkline", hint: "Show a metric or sparkline from a numeric or formula column" },
  { type: "__button", keywords: ["button", "action", "flow", "automation", "run", "script"], label: "Button", hint: "Add a button that runs actions (dialog, set variable, branch, database…)" },
  { type: "__mermaid", keywords: ["mermaid", "diagram", "flowchart", "chart", "graph", "sequence"], label: "Mermaid diagram", hint: "Render a flowchart, sequence or gantt chart from text" },
  { type: "__math", keywords: ["math", "latex", "equation", "formula", "katex", "symbol", "algebra"], label: "Math", hint: "Render advanced LaTeX math (fractions, roots, matrices, sums…)" },
  { type: "__graph", keywords: ["graph", "function", "plot", "calculator", "graphing calculator", "texas", "curve"], label: "Graphing calculator", hint: "Plot y = f(x) functions on axes like a graphing calculator" },
  { type: "divider", keywords: ["divider", "hr", "separator", "line"], label: "Divider", hint: "Visually divide blocks" },
  { type: "step", keywords: ["step", "step break", "+++", "reveal", "slides"], label: "Step break", hint: "Reveal the next part of a slide during a presentation (+++)" },
  { type: "__image", keywords: ["image", "img", "picture", "photo", "asset", "media"], label: "Image", hint: "Choose an image from the Media library or upload a new one" },
  { type: "__audio", keywords: ["audio", "sound", "voice", "record", "recording", "microphone", "mic", "music", "media"], label: "Audio", hint: "Choose audio, upload a file or record from the microphone" },
  { type: "__video", keywords: ["video", "movie", "clip", "record", "recording", "webcam", "camera", "film", "media"], label: "Video", hint: "Choose video from Media, upload a file or record with the webcam" },
  { type: "table", keywords: ["table", "grid", "spreadsheet", "sheet"], label: "Table", hint: "Insert a table with rows, columns and merges" },
];

const TEXT_TYPES = new Set(["paragraph", "h1", "h2", "h3", "h4", "bullet", "numbered", "todo", "quote", "spoiler"]);

function newBlock(type = "paragraph", text = "", checked = false, depth = 0) {
  const b = type === "todo" ? { type, text, checked } : { type, text };
  if (depth > 0) b.depth = depth;
  return b;
}

const LIST_TYPES = new Set(["bullet", "numbered", "todo"]);
const NON_EDITABLE_BLOCKS = new Set(["divider", "step", "image", "audio", "video", "link", "table", "inlinedb", "pagelink", "drawing", "math", "graph"]);

/** Table, inline database and drawing blocks can opt into near-full-width layout. */
function blockIsFullWidth(block) {
  if (!block) return false;
  if (block.type === "drawing") return parseDrawingBlock(block.text)?.full_width === true;
  if (block.type === "table") return parseTable(block.text).full_width === true;
  if (block.type === "inlinedb") return parseInlineConfig(block.text)?.full_width === true;
  return false;
}

/** Toggle the remembered full-width flag inside a table, inline DB or drawing block. */
function toggleBlockFullWidth(block, blocks) {
  if (!block) return false;
  if (block.type === "drawing") {
    const scene = parseDrawingBlock(block.text);
    if (!scene) return false;
    setDrawingFullWidth(scene, scene.full_width !== true);
    block.text = serializeDrawingBlock(scene);
    return true;
  }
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
  // An empty page always has one empty paragraph to type into.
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
  const commands = BLOCK_COMMANDS.filter((c) => (c.type !== "__image" || canAddImages()) && (c.type !== "__audio" || canAddAudio()) && (c.type !== "__video" || canAddVideo()));
  if (!q) return commands;
  return commands.filter((c) => c.keywords.some((k) => k.includes(q)) || c.label.toLowerCase().includes(q));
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
    el("div", { class: "form-hint" }, "Embed a database in this page. Its views stay exclusive to this page; the pages and columns come from the database."),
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
  if (type === "__drawingembed") {
    closeSlash();
    openExistingDrawingChooser(slashUid);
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
    if (!canAddImages()) { closeSlash(); showToast("Images are disabled in this workspace"); return; }
    const uid = slash.blockUid;
    const b = editorBlocks().find((x) => x.__uid === uid);
    if (b && typeof b.text === "string") {
      // Strip the "/image" trigger like every other slash command.
      b.text = b.text.replace(/\s*\/[^\s]*$/, "").trimEnd();
      blocksCommit();
      rerenderMain();
    }
    closeSlash();
    openImageChooserForBlock(uid);
    return;
  }
  if (type === "__audio") {
    if (!canAddAudio()) { closeSlash(); showToast("Audio files are disabled in this workspace"); return; }
    const uid = slash.blockUid;
    const b = editorBlocks().find((x) => x.__uid === uid);
    if (b && typeof b.text === "string") {
      b.text = b.text.replace(/\s*\/[^\s]*$/, "").trimEnd();
      blocksCommit();
      rerenderMain();
    }
    closeSlash();
    openAudioChooser(uid);
    return;
  }
  if (type === "__video") {
    if (!canAddVideo()) { closeSlash(); showToast("Video files are disabled in this workspace"); return; }
    const uid = slash.blockUid;
    const b = editorBlocks().find((x) => x.__uid === uid);
    if (b && typeof b.text === "string") {
      b.text = b.text.replace(/\s*\/[^\s]*$/, "").trimEnd();
      blocksCommit();
      rerenderMain();
    }
    closeSlash();
    openVideoChooser(uid);
    return;
  }
  if (type === "__chart") {
    const uid = slash.blockUid;
    const blocks = editorBlocks();
    const b = blocks.find((x) => x.__uid === uid);
    closeSlash();
    if (!b) return;
    b.type = "code";
    b.text = serializeChartConfig(defaultChartConfig());
    b.lang = "chart";
    delete b.line_numbers;
    delete b.preview_only;
    const at = blocks.indexOf(b);
    if (!(blocks[at + 1] && blocks[at + 1].type === "paragraph" && !(blocks[at + 1].text || "").trim())) {
      const after = newBlock("paragraph", "");
      after.__uid = blockEditorData().__uid.next++;
      blocks.splice(at + 1, 0, after);
    }
    blocksCommit();
    rerenderMain();
    openChartConfigDialog(b.text, (jsonText) => {
      const cur = editorBlocks().find((x) => String(x.__uid) === String(uid));
      if (cur) cur.text = jsonText;
      blocksCommit();
      rerenderMain();
    });
    return;
  }
  if (type === "__summary") {
    const uid = slash.blockUid;
    const blocks = editorBlocks();
    const b = blocks.find((x) => x.__uid === uid);
    closeSlash();
    if (!b) return;
    b.type = "code";
    b.text = serializeSummaryConfig(defaultSummaryConfig());
    b.lang = "summary";
    delete b.line_numbers;
    delete b.preview_only;
    const at = blocks.indexOf(b);
    if (!(blocks[at + 1] && blocks[at + 1].type === "paragraph" && !(blocks[at + 1].text || "").trim())) {
      const after = newBlock("paragraph", "");
      after.__uid = blockEditorData().__uid.next++;
      blocks.splice(at + 1, 0, after);
    }
    blocksCommit();
    rerenderMain();
    openSummaryConfigDialog(b.text, (jsonText) => {
      const cur = editorBlocks().find((x) => String(x.__uid) === String(uid));
      if (cur) cur.text = jsonText;
      blocksCommit();
      rerenderMain();
    });
    return;
  }
  if (type === "__button") {
    const uid = slash.blockUid;
    const blocks = editorBlocks();
    const b = blocks.find((x) => x.__uid === uid);
    closeSlash();
    if (!b) return;
    b.type = "code";
    b.text = serializeButtonConfig(defaultButtonConfig({ label: "Button" }));
    b.lang = "button";
    delete b.line_numbers;
    delete b.preview_only;
    const at = blocks.indexOf(b);
    if (!(blocks[at + 1] && blocks[at + 1].type === "paragraph" && !(blocks[at + 1].text || "").trim())) {
      const after = newBlock("paragraph", "");
      after.__uid = blockEditorData().__uid.next++;
      blocks.splice(at + 1, 0, after);
    }
    blocksCommit();
    rerenderMain();
    openButtonEditor({
      config: parseButtonConfig(b.text).ok ? parseButtonConfig(b.text).config : defaultButtonConfig(),
      title: "Configure button block",
      context: currentButtonContext({ source: "editor" }),
      onSave: async (cfg) => {
        const cur = editorBlocks().find((x) => String(x.__uid) === String(uid));
        if (cur) cur.text = serializeButtonConfig(cfg);
        blocksCommit();
        rerenderMain();
        return true;
      },
    });
    return;
  }
  if (type === "__math" || type === "__graph") {
    const uid = slash.blockUid;
    const blocks = editorBlocks();
    const b = blocks.find((x) => x.__uid === uid);
    closeSlash();
    if (!b) return;
    b.type = type === "__math" ? "math" : "graph";
    b.text = "";
    delete b.lang;
    delete b.line_numbers;
    delete b.preview_only;
    blocksCommit();
    rerenderMain();
    focusBlock(uid);
    return;
  }
  if (type === "__mermaid") {
    const uid = slash.blockUid;
    const blocks = editorBlocks();
    const b = blocks.find((x) => x.__uid === uid);
    closeSlash();
    if (!b) return;
    b.type = "code";
    b.text = MERMAID_TEMPLATE;
    b.lang = "mermaid";
    delete b.line_numbers;
    delete b.preview_only;
    const at = blocks.indexOf(b);
    if (!(blocks[at + 1] && blocks[at + 1].type === "paragraph" && !(blocks[at + 1].text || "").trim())) {
      const after = newBlock("paragraph", "");
      after.__uid = blockEditorData().__uid.next++;
      blocks.splice(at + 1, 0, after);
    }
    blocksCommit();
    rerenderMain();
    return;
  }
  const blocks = editorBlocks();
  const b = blocks.find((x) => x.__uid === slash.blockUid);
  const uid = slash.blockUid;
  closeSlash();
  if (!b) return;
  // Strip the "/query" trigger from the block's text (the slash command
  // converts the block, it isn't content).
  if (typeof b.text === "string") {
    b.text = b.text.replace(/\s*\/[^\s]*$/, "").trimEnd();
  }
  b.type = type;
  if (type === "spoiler") state.revealedSpoilers.add(String(uid));
  if (type === "divider" || type === "step") {
    b.text = "";
  } else if (type === "drawing") {
    b.text = serializeDrawingBlock(emptyDrawing());
  } else if (type === "todo") {
    b.checked = !!b.checked;
  }
  // Re-render edits and focus keeps the same block at the end of its text.
  blocksCommit();
  rerenderMain();
  focusBlock(uid, type === "divider" || type === "step" ? "none" : "end");
}

let pendingBlockFocusFrame = 0;
function focusBlock(uid, where = "end", offset = null) {
  const applyFocus = () => {
    const row = document.querySelector(`[data-block-uid="${uid}"]`);
    if (!row || !row.isConnected) return;
    // Code/math/graph blocks are textareas; everything else is contenteditable.
    const codeInput = row.querySelector(".code-input, .math-source, .graph-source");
    if (codeInput && codeInput.isConnected) {
      setActiveBlock(uid);
      codeInput.focus();
      const pos = typeof offset === "number"
        ? Math.max(0, Math.min(codeInput.value.length, offset))
        : (where === "start" ? 0 : codeInput.value.length);
      try { codeInput.setSelectionRange(pos, pos); } catch { /* ignore */ }
      return;
    }
    const editable = row.querySelector('[contenteditable="true"]');
    if (!editable || !editable.isConnected) return;
    setActiveBlock(uid);
    try {
      editable.focus();
      const range = document.createRange();
      if (typeof offset === "number") {
        const pt = pointAtTextOffset(editable, offset);
        range.setStart(pt.node, pt.offset);
        range.collapse(true);
      } else if (where === "start") {
        range.setStart(editable, 0);
        range.collapse(true);
      } else {
        range.selectNodeContents(editable);
        range.collapse(false);
      }
      if (!editable.contains(range.startContainer)) return;
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    } catch { /* the block may have been re-rendered between scheduling and now */ }
  };
  // Focus immediately when the rerendered DOM is already in place: waiting for
  // a frame loses keystrokes and lets stale focus requests steal the caret.
  if (pendingBlockFocusFrame) {
    cancelAnimationFrame(pendingBlockFocusFrame);
    pendingBlockFocusFrame = 0;
  }
  const row = document.querySelector(`[data-block-uid="${uid}"]`);
  if (row && row.isConnected) { applyFocus(); return; }
  pendingBlockFocusFrame = requestAnimationFrame(() => {
    pendingBlockFocusFrame = 0;
    applyFocus();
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

function editableTextLength(editable) {
  if (!editable) return 0;
  const range = document.createRange();
  range.selectNodeContents(editable);
  return range.toString().length;
}

function caretOffsetInEditable(editable) {
  if (!editable) return null;
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return null;
  const range = sel.getRangeAt(0);
  if (!range.collapsed) return null;
  if (!editable.contains(range.startContainer)) return null;
  return textOffsetIn(editable, range.startContainer, range.startOffset);
}

/** Plain-text start/end offsets of a non-collapsed selection inside an editable. */
function selectionOffsetsInEditable(editable) {
  if (!editable) return null;
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return null;
  const range = sel.getRangeAt(0);
  if (range.collapsed) return null;
  if (!editable.contains(range.startContainer) || !editable.contains(range.endContainer)) return null;
  const a = textOffsetIn(editable, range.startContainer, range.startOffset);
  const b = textOffsetIn(editable, range.endContainer, range.endOffset);
  if (a == null || b == null) return null;
  return { start: Math.min(a, b), end: Math.max(a, b) };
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

/** Restore a plain-text range selection inside an editable. */
function selectEditableOffsets(editable, start, end = start) {
  const a = pointAtTextOffset(editable, start);
  const b = pointAtTextOffset(editable, end);
  const range = document.createRange();
  range.setStart(a.node, a.offset);
  range.setEnd(b.node, b.offset);
  const sel = window.getSelection();
  if (!sel) return;
  sel.removeAllRanges();
  sel.addRange(range);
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
/** Structural blocks hidden from the Slides editor body (dividers become
 *  accordion headers; ```slide settings are edited via the visual popover). */
function isSlidesStructuralBlock(block) {
  return !!block && (block.type === "divider" || isSlideSettingsBlock(block));
}

function applyBlockNav(blocks, result) {
  if (!result) return;
  if (result.mode === "title") { focusTitleEnd(); return; }
  // Slides pages render dividers as accordion headers instead of block rows, so
  // arrow navigation skips over divider blocks to the next visible block.
  if (document.querySelector(".block-editor.slides-accordion") && isSlidesStructuralBlock(blocks[result.index])) {
    const activeIdx = blocks.findIndex((b) => String(b && b.__uid) === String(state.activeBlockUid));
    const dir = activeIdx >= 0 && result.index < activeIdx ? -1 : 1;
    let i = result.index;
    while (i >= 0 && i < blocks.length && isSlidesStructuralBlock(blocks[i])) i += dir;
    if (i < 0) { focusTitleEnd(); return; }
    if (i >= blocks.length) return;
    const textTarget = navKind(blocks[i].type) === "text";
    result = { index: i, mode: textTarget ? "focus" : "select", caret: dir > 0 ? "start" : "end" };
  }
  const b = blocks[result.index];
  if (!b) return;
  if (result.mode === "select") { selectBlockForKeyboard(b.__uid); return; }
  // A hidden spoiler has no editable text area: select the block so it can be
  // moved/deleted or revealed with Enter/Space.
  if (b.type === "spoiler" && !state.revealedSpoilers.has(String(b.__uid))) {
    clearBlockSelection();
    selectBlockForKeyboard(b.__uid);
    return;
  }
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
      // A textarea cannot be part of a DOM range selection; leave focus and
      // let native Shift+Arrow continue inside the current block.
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
      el("div", { class: "confirm-msg" }, "Copy just the property (same type and settings, empty cells), or the property with its content (copies the values of every page too)?"),
      el("div", { class: "confirm-actions duplicate-property-actions" },
        el("button", { class: "small-btn", onmousedown: (e) => { e.preventDefault(); close(null); } }, "Cancel"),
        el("button", { class: "small-btn", title: "Copy the property definition only — cells in the copy stay empty", onmousedown: (e) => { e.preventDefault(); close("structure"); } }, "Property only"),
        el("button", { class: "small-btn primary-btn", title: "Copy the property and all page values", onmousedown: (e) => { e.preventDefault(); close("with_data"); } }, "Property with content"),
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
    message: extra || "Its values in every page will be permanently removed. This cannot be undone.",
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

/** Delete a database row through the core protocol, handling the extension
 *  safety warning: deleting from an extension context or deleting a source row
 *  that carries extension data asks for confirmation first, then removes the
 *  single canonical source row. */
async function deleteRowWithConfirmation(rowId, tableId = null, confirm = false) {
  const args = { rowId };
  if (tableId) args.tableId = realTableId(tableId);
  if (confirm) args.confirm = true;
  const r = await api.request("delete_row", args);
  if (!r || !r.ok) { showToast((r && r.error) || "Could not delete page"); return null; }
  const result = r.result || {};
  if (result.needs_confirmation && !confirm) {
    const exts = Array.isArray(result.extensions) ? result.extensions : [];
    const names = exts.map((e) => e.title || e.name || e.id).filter(Boolean);
    const list = names.length ? ` It currently carries extension data in: ${names.join(", ")}.` : "";
    const ok = await confirmDialog({
      title: "Delete shared page?",
      message: `This page is shared with an extension. Deleting it removes the canonical row from the source database and from every extension sibling.${list} This can't be undone.`,
      confirmLabel: "Delete page",
    });
    if (!ok) return null;
    return deleteRowWithConfirmation(rowId, tableId, true);
  }
  return result;
}

/** Create a throw-away extension database bound to `sourceId`. */
function openCreateExtensionDialog(sourceId, sourceData = null) {
  document.querySelectorAll(".extension-dialog-overlay").forEach((n) => n.remove());
  const sourceName = sourceData?.name || state.elements.find((e) => e.kind === "database" && e.id === sourceId)?.title || "database";
  const overlay = el("div", { class: "confirm-overlay extension-dialog-overlay" });
  const close = () => overlay.remove();
  const input = el("input", { class: "form-input", type: "text", placeholder: "e.g. Performance Review 2025", value: `${sourceName} extension` });
  const warning = el("div", { class: "form-warning", role: "alert" });
  let busy = false;
  const submit = async () => {
    if (busy) return;
    const title = input.value.trim();
    if (!title) { warning.textContent = "Enter a name for the extension."; input.focus(); return; }
    busy = true;
    const r = await api.request("create_extension", { sourceTableId: sourceId, title });
    busy = false;
    if (!r || !r.ok) { warning.textContent = (r && r.error) || "Could not create extension"; return; }
    close();
    await api.request("ingest");
    state.expanded.add(sourceId);
    await refresh();
    if (r.result && r.result.id) await openElement("database", r.result.id);
  };
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); submit(); } if (e.key === "Escape") { e.preventDefault(); close(); } });
  input.addEventListener("input", () => { warning.textContent = ""; });
  overlay.append(el("div", { class: "confirm-dialog extension-dialog", role: "dialog", "aria-label": "Create extension" },
    el("h3", {}, `Extend “${sourceName}”`),
    el("div", { class: "form-hint" }, "An extension adds its own extra columns and values to this database's rows without changing the source schema. Source rows and edits appear here automatically; sibling extensions stay isolated. You can discard the extension later without touching the source."),
    input,
    warning,
    el("div", { class: "form-actions" },
      el("button", { class: "small-btn", type: "button", onclick: close }, "Cancel"),
      el("button", { class: "small-btn primary", type: "button", onclick: submit }, "Create extension"),
    ),
  ));
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(); });
  document.body.append(overlay);
  requestAnimationFrame(() => { input.focus(); input.select?.(); });
}

/** Discard an extension; only its own columns, values and views are removed. */
async function confirmDiscardExtension(extId, extData = null) {
  const name = extData?.name || state.elements.find((e) => e.kind === "database" && e.id === extId)?.title || "extension";
  const ok = await confirmDialog({
    title: `Discard “${name}”?`,
    message: "This removes only the extension's extra columns, values and views. The source database, its rows and sibling extensions are untouched. This can't be undone.",
    confirmLabel: "Discard extension",
  });
  if (!ok) return false;
  await deleteElement("database", extId, "cascade");
  return true;
}

/** Preview then apply merging an extension's columns and values into its source. */
async function openMergeExtensionDialog(extId, extData = null) {
  const r = await api.request("merge_extension", { extensionId: extId, dryRun: true });
  if (!r || !r.ok) { showToast((r && r.error) || "Could not preview merge"); return; }
  const preview = r.result || {};
  document.querySelectorAll(".merge-dialog-overlay").forEach((n) => n.remove());
  const overlay = el("div", { class: "confirm-overlay merge-dialog-overlay" });
  const close = () => overlay.remove();
  const sourceName = state.elements.find((e) => e.kind === "database" && e.id === preview.source_table_id)?.title || preview.source_table_id || "source";
  const extName = extData?.name || state.elements.find((e) => e.kind === "database" && e.id === extId)?.title || "extension";
  const conflicts = Array.isArray(preview.conflicts) ? preview.conflicts : [];
  const cols = Array.isArray(preview.columns) ? preview.columns : [];
  const canMerge = preview.can_merge !== false && conflicts.length === 0;
  const ro = currentReadonly() || !!(extData?.locked);
  const rows = Number(preview.rows_with_values || 0);
  const totalRows = Number(preview.row_count || 0);
  const colList = el("div", { class: "merge-column-list" },
    ...cols.map((c) => el("div", { class: "merge-column-row" },
      el("span", { class: "merge-column-key" }, c.key),
      el("span", { class: "merge-column-label" }, c.label || c.key),
      el("span", { class: "merge-column-type" }, c.field_type || "scalar"),
    )),
  );
  const conflictList = conflicts.length ? el("div", { class: "merge-conflicts" },
    ...conflicts.map((c) => el("div", { class: "merge-conflict-row" }, `“${c.label || c.key}” conflicts with ${c.conflicts_with === "source" ? "source" : "sibling extension"} column “${c.existing_key || c.existing_label || ""}”`)),
  ) : null;
  let busy = false;
  const apply = async () => {
    if (busy || !canMerge) return;
    busy = true;
    const res = await api.request("merge_extension", { extensionId: extId });
    busy = false;
    if (!res || !res.ok) { showToast((res && res.error) || "Could not merge extension"); return; }
    close();
    await refresh();
    showToast(`Merged extension into ${sourceName}`);
    const target = res.result?.source_table_id || preview.source_table_id;
    if (target) await openElement("database", target);
  };
  overlay.append(el("div", { class: "confirm-dialog merge-dialog", role: "dialog", "aria-label": "Merge extension" },
    el("h3", {}, `Merge “${extName}” into ${sourceName}`),
    el("div", { class: "form-hint" }, "This moves the extension's columns into the source database, copies its values into normal source cells and deletes the extension. It is the explicit escape hatch from a throw-away extension to permanent source columns."),
    el("div", { class: "merge-summary" }, `${cols.length} column${cols.length === 1 ? "" : "s"} · ${rows} of ${totalRows} page${totalRows === 1 ? "" : "s"} with values`),
    colList,
    conflictList,
    !canMerge ? el("div", { class: "form-warning", role: "alert" }, "Resolve the column collisions before merging.") : null,
    ro ? el("div", { class: "form-hint" }, "The extension or workspace is locked/read-only — unlock it to merge.") : null,
    el("div", { class: "form-actions" },
      el("button", { class: "small-btn", type: "button", onclick: close }, "Cancel"),
      el("button", { class: "small-btn primary", type: "button", disabled: (!canMerge || ro) ? "" : null, onclick: apply }, "Merge into source"),
    ),
  ));
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(); });
  document.body.append(overlay);
  requestAnimationFrame(() => overlay.querySelector(".small-btn.primary")?.focus?.());
}

async function confirmAndDeleteElement(kind, id, element = null) {
  const el = element || state.elements.find((e) => e.kind === kind && e.id === id)
    || (state.selection.kind === kind && state.selection.id === id
      ? { kind, id, title: kind === "page" ? state.selection.data?.title : state.selection.data?.name, source_table_id: state.selection.data?.source_table_id }
      : null);
  const name = el?.title || el?.name || id;
  const isExtension = kind === "database" && !!(el?.source_table_id || (state.selection.kind === "database" && state.selection.id === id && state.selection.data?.source_table_id));
  if (isExtension) {
    const ok = await confirmDialog({
      title: `Discard “${name}”?`,
      message: "This removes only the extension's extra columns, values and views. The source database, its rows and sibling extensions are untouched. This can't be undone.",
      confirmLabel: "Discard extension",
    });
    if (!ok) return;
    await deleteElement(kind, id, "cascade");
    return;
  }
  const descendants = descendantIds(id);
  if (descendants.length > 0) {
    const mode = await confirmDeleteDialog({
      title: `Delete “${name}”?`,
      message: `It has ${descendants.length} child element${descendants.length === 1 ? "" : "s"} (pages and databases inside it). Delete them too, or keep them in the Library as parentless pages/databases? This can't be undone.`,
    });
    if (!mode) return;
    await deleteElement(kind, id, mode);
    return;
  }
  const ok = await confirmDialog({
    title: `Delete “${name}”?`,
    message: kind === "database"
      ? "This database and all of its pages will be permanently removed. This can't be undone."
      : "This page and everything in it will be permanently removed. This can't be undone.",
    confirmLabel: kind === "database" ? "Delete database" : "Delete page",
  });
  if (!ok) return;
  await deleteElement(kind, id, "cascade");
}

/** Confirm deleting a database row page from the page menu. A row page is
 *  the page representation of a database row, so deleting it removes the row
 *  (and its calendar/board/table entry) as well as the page file. */
async function confirmAndDeleteRowPage(row, pageId, title = "") {
  if (!row || !row.row_id) return false;
  const name = title || "Untitled";
  const ok = await confirmDialog({
    title: `Delete “${name}”?`,
    message: "This page and its entry in the database will be permanently removed. This can't be undone.",
    confirmLabel: "Delete page",
  });
  if (!ok) return false;
  return deleteRowPage(row, pageId);
}

/** Delete a row page together with its database row and return to the view
 *  the page was opened from (for example the calendar). */
async function deleteRowPage(row, pageId = null) {
  const rowId = row && row.row_id ? String(row.row_id) : "";
  if (!rowId) return false;
  const deletedPageId = pageId || (state.selection && state.selection.kind === "page" ? state.selection.id : "");
  const gone = new Set([rowId, deletedPageId].filter(Boolean));
  // Drop any debounced save for the page that is about to be deleted.
  if (bodySaveTimer) { clearTimeout(bodySaveTimer); bodySaveTimer = null; }
  let delRes = await api.request("delete_row", { rowId });
  if (!delRes || !delRes.ok) { showToast((delRes && delRes.error) || "Could not delete page"); return false; }
  if (delRes.result && delRes.result.needs_confirmation) {
    const exts = Array.isArray(delRes.result.extensions) ? delRes.result.extensions : [];
    const names = exts.map((e) => e.title || e.name || e.id).filter(Boolean);
    const ok = await confirmDialog({
      title: "Delete shared page?",
      message: `This page is shared with an extension. Deleting it removes the canonical page from the source database and from every extension sibling.${names.length ? ` It carries extension data in: ${names.join(", ")}.` : ""} This can't be undone.`,
      confirmLabel: "Delete page",
    });
    if (!ok) return false;
    delRes = await api.request("delete_row", { rowId, confirm: true });
    if (!delRes || !delRes.ok) { showToast((delRes && delRes.error) || "Could not delete page"); return false; }
  }
  // Modal / side-panel row page: close it without saving and reload the view
  // underneath (the calendar, board, table or originating page).
  const modal = state.cardModal;
  if (modal && gone.has(modal.pageId)) {
    const prev = modal.previous || {};
    document.querySelector(".card-modal-overlay")?.remove();
    state.cardModal = null;
    state.selection = prev.selection || { kind: "welcome" };
    await refresh();
    const sel = state.selection;
    if (sel.kind === "database") {
      const target = sel.inlineKey || sel.id;
      await loadTable(target);
      syncActiveTabTitle();
    } else if (sel.kind === "page") {
      await loadPage(sel.id);
      syncActiveTabTitle();
    }
    render();
    return true;
  }
  // Full-page row page: drop its tab/history entry and go back to the view we
  // came from (history stores the calendar/database view before the page).
  const priorHistory = state.history.slice(0, Math.max(0, state.historyIndex)).filter((h) => !gone.has(h.id));
  state.history = priorHistory;
  state.historyIndex = priorHistory.length - 1;
  const prevEntry = priorHistory.length ? priorHistory[priorHistory.length - 1] : null;
  state.tabs = state.tabs.filter((t) => !gone.has(t.id));
  if (state.activeTab >= state.tabs.length) state.activeTab = state.tabs.length - 1;
  await refresh();
  if (prevEntry) {
    const tab = { kind: prevEntry.kind, id: prevEntry.id, title: "", ...(prevEntry.inlineKey ? { inlineKey: prevEntry.inlineKey } : {}) };
    if (state.activeTab < 0 || !state.tabs[state.activeTab]) {
      state.tabs.push(tab);
      state.activeTab = state.tabs.length - 1;
    } else {
      state.tabs[state.activeTab] = tab;
    }
    if (prevEntry.kind === "database" && prevEntry.inlineKey) await loadInlineDatabaseSelection(prevEntry.inlineKey);
    else await loadElement(prevEntry.kind, prevEntry.id);
    syncActiveTabTitle();
    render();
    return true;
  }
  if (state.activeTab >= 0 && state.tabs[state.activeTab]) {
    const t = state.tabs[state.activeTab];
    if (t.kind === "database" && t.inlineKey) await loadInlineDatabaseSelection(t.inlineKey);
    else await loadElement(t.kind, t.id);
    syncActiveTabTitle();
  } else {
    state.selection = { kind: "welcome" };
  }
  await refresh();
  render();
  return true;
}

/** Pull a database row page out of its database into the sidebar or under a page. */
function openPullOutOfDatabaseDialog(pageId, row, title = "") {
  if (!pageId || !row || !row.row_id) return;
  const tableId = row.table_id || "";
  const dbEl = state.elements.find((e) => e.kind === "database" && e.id === tableId);
  const dbName = dbEl?.title || dbEl?.name || "the database";
  const name = String(title || "").trim() || "Untitled";
  const blocked = new Set([pageId, ...descendantIds(pageId)]);
  const pages = state.elements.filter((e) => e.kind === "page" && !blocked.has(e.id));
  const overlay = el("div", { class: "confirm-overlay pull-out-overlay" });
  const errorEl = el("div", { class: "form-warning pull-out-error", role: "alert" });
  let dest = "sidebar";
  let selectedParentId = null;
  const sidebarRadio = el("input", { type: "radio", name: "pull-out-dest", value: "sidebar" });
  sidebarRadio.checked = true;
  const pageRadio = el("input", { type: "radio", name: "pull-out-dest", value: "page" });
  const search = el("input", { class: "form-input pull-out-search", type: "search", placeholder: "Search pages…", autocomplete: "off" });
  const list = el("div", { class: "pull-out-pages" });
  const drawPages = () => {
    const q = search.value.trim().toLowerCase();
    const shown = pages.filter((p) => !q || String(p.title || "").toLowerCase().includes(q));
    if (!shown.length) {
      list.replaceChildren(el("div", { class: "form-hint" }, pages.length ? "No pages match." : "No other pages available."));
      return;
    }
    list.replaceChildren(...shown.map((p) => {
      const selected = p.id === selectedParentId;
      const iconEl = renderIconEl(p.icon, p.icon_image, { className: "pull-out-page-icon", color: p.icon_color });
      return el("button", {
        class: `pull-out-page${selected ? " selected" : ""}`,
        type: "button",
        "aria-pressed": selected ? "true" : "false",
        onclick: () => { selectedParentId = p.id; errorEl.textContent = ""; drawPages(); },
      },
        iconEl || el("span", { class: "mi pull-out-page-icon", "aria-hidden": "true" }, "file"),
        el("span", { class: "pull-out-page-title" }, p.title || "Untitled"),
        selected ? el("span", { class: "mi pull-out-page-check", "aria-hidden": "true" }, "check") : null,
      );
    }));
  };
  const pagePicker = el("div", { class: "pull-out-page-picker" },
    search,
    list,
  );
  pagePicker.style.display = "none";
  const syncDest = () => {
    pagePicker.style.display = dest === "page" ? "" : "none";
    errorEl.textContent = "";
    if (dest === "page") search.focus();
  };
  sidebarRadio.addEventListener("change", () => { dest = "sidebar"; syncDest(); });
  pageRadio.addEventListener("change", () => { dest = "page"; syncDest(); });
  search.addEventListener("input", drawPages);
  search.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      const first = list.querySelector(".pull-out-page:not(.selected)") || list.querySelector(".pull-out-page");
      if (first) first.click();
    }
  });
  const confirmBtn = el("button", { class: "small-btn primary", type: "button" }, "Pull out");
  const close = () => {
    overlay.remove();
    document.removeEventListener("keydown", onKey, true);
  };
  const onKey = (e) => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
  };
  const submit = async () => {
    const parentId = dest === "page" ? selectedParentId : null;
    if (dest === "page" && !parentId) {
      errorEl.textContent = "Choose a destination page.";
      return;
    }
    confirmBtn.disabled = true;
    try {
      // Flush any pending page-body save so the last edits survive the move.
      if (bodySaveTimer) {
        clearTimeout(bodySaveTimer);
        bodySaveTimer = null;
        const sel = state.selection;
        if (sel.kind === "page" && sel.data) await savePage(sel.id, sel.data.title || "", sel.data.blocks || []);
      }
      const r = await api.request("detach_row_page", { pageId, parentId });
      if (!r || !r.ok) {
        errorEl.textContent = (r && r.error) || "Could not pull page out of database";
        confirmBtn.disabled = false;
        return;
      }
      close();
      showToast(`Pulled “${name}” out of ${dbName}`);
      await refresh();
      if (state.cardModal) {
        if (state.cardModal.pageId === pageId) await loadPage(pageId);
        render();
      } else if (state.selection.kind === "page" && state.selection.id === pageId) {
        await loadPage(pageId);
        syncActiveTabTitle();
        render();
      } else {
        if (state.selection.kind === "database") {
          const target = state.selection.inlineKey || state.selection.id;
          await reloadTable(target);
        }
        render();
      }
    } finally {
      if (confirmBtn.isConnected) confirmBtn.disabled = false;
    }
  };
  confirmBtn.addEventListener("click", () => { void submit(); });
  overlay.append(el("div", { class: "confirm-dialog pull-out-dialog", role: "dialog", "aria-label": "Pull page out of database" },
    el("h3", {}, "Pull out of database"),
    el("div", { class: "pull-out-warning", role: "note" },
      el("span", { class: "mi", "aria-hidden": "true" }, "warning"),
      el("span", {}, `This removes the page from ${dbName} and turns it into a normal page. Its database properties and values will be lost; the page content is kept.`),
    ),
    el("div", { class: "form-label" }, "Destination",
      el("div", { class: "pull-out-dest" },
        el("label", { class: "settings-check" }, sidebarRadio, el("span", {}, "Sidebar (top level)")),
        el("label", { class: "settings-check" }, pageRadio, el("span", {}, "Inside a page")),
      ),
    ),
    pagePicker,
    errorEl,
    el("div", { class: "form-actions" },
      el("button", { class: "small-btn", type: "button", onclick: close }, "Cancel"),
      confirmBtn,
    ),
  ));
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(); });
  document.addEventListener("keydown", onKey, true);
  document.body.append(overlay);
  drawPages();
  requestAnimationFrame(() => sidebarRadio.focus());
}

async function sidebarAction(action, kind, id, element) {
  closeSidebarMenu();
  if (action === "private") {
    await togglePrivate(kind, id, !(element && element.private_local));
    return;
  }
  if (action === "delete") {
    const isExtension = kind === "database" && !!(element?.source_table_id || (state.selection.kind === "database" && state.selection.id === id && state.selection.data?.source_table_id));
    if (isExtension) {
      const ok = await confirmDialog({
        title: `Discard “${element?.title || id}”?`,
        message: "This removes only the extension's extra columns, values and views. The source database, its rows and sibling extensions are untouched. This can't be undone.",
        confirmLabel: "Discard extension",
      });
      if (!ok) return;
      await deleteElement(kind, id, "cascade");
      return;
    }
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
  if (action === "pin-home") {
    await toggleHomePinEntry({ kind, id });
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
  const item = (label, action, icon, extra = "", disabled = false) =>
    el("button", {
      class: `sidebar-menu-item${extra ? " " + extra : ""}${disabled ? " disabled" : ""}`,
      onmousedown: (e) => {
        e.preventDefault();
        if (disabled) return;
        if (action === "rename") {
          const kind = sidebarMenu.kind, id = sidebarMenu.id;
          const title = element?.title || "";
          closeSidebarMenu();
          openSidebarRename(kind, id, e.currentTarget, title);
          return;
        }
        sidebarAction(action, kind, id, element);
      },
    },
      el("span", { class: "mi sidebar-menu-icon", "aria-hidden": "true" }, icon),
      el("span", { class: "sidebar-menu-label" }, label),
    );
  const inheritedPrivate = isElementPrivate(element) && !element?.private_local;
  const localPrivate = element?.private_local === true;
  const pinnedToHome = isPinnedToHome(homeConfig(), { kind, id });
  const favorite = !!element?.favorite;
  menu.append(
    item("Delete", "delete", "trash", "danger"),
    item("Rename", "rename", "pencil"),
    el("div", { class: "menu-sep" }),
    item(
      inheritedPrivate
        ? "Private (inherited from parent)"
        : localPrivate ? "Allow AI & MCP access" : "Keep private from AI & MCP",
      "private",
      localPrivate ? "eye" : "eye-off",
      "",
      inheritedPrivate,
    ),
    item("Copy link", "copy-link", "link"),
    item(pinnedToHome ? "Unpin from Home" : "Pin to Home", "pin-home", "pin"),
    item("Duplicate", "duplicate", "copy"),
    item(favorite ? "Remove from favorites" : "Add to favorite", "favorite", favorite ? "star-off" : "star"),
    el("div", { class: "menu-sep" }),
    item("Open in new window", "new-window", "window"),
    item("Open in new tab", "new-tab", "tab"),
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
  await savePageRequest( { id: parentId, title: p.result.title || "", body: nextBody });
}

function toggleExpanded(id) {
  if (state.expanded.has(id)) state.expanded.delete(id);
  else state.expanded.add(id);
  refreshSidebarItems();
}

function toggleSidebarSection(key) {
  state.sidebarSections[key] = !state.sidebarSections[key];
  refreshSidebarItems();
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

/** Default type icon (monochrome, mapped to Tabler): page vs database. */
function defaultTypeIcon(kind, extraClass = "") {
  const name = kind === "database" ? "table_chart" : kind === "library" ? "library_books" : kind === "media" ? "image" : "description";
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
            const def = view && view.layout === "list" ? "format_list_bulleted" : view && view.layout === "board" ? "view_kanban" : view && view.layout === "calendar" ? "calendar_month" : view && view.layout === "dashboard" ? "dashboard" : view && view.layout === "timeline" ? "timeline" : "table_chart";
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
          class: `sidebar-row${active ? " active" : ""}${hasChildren ? " has-children" : ""}${expanded ? " expanded" : ""}${e.kind === "database" && e.source_table_id ? " is-extension" : ""}`,
          style: depth > 0 ? `--tree-depth:${depth * 16}px` : "",
          "data-kind": e.kind,
          "data-id": e.id,
          "data-depth": String(depth),
          "data-parent": e.parent_id || "",
          "data-source-table-id": e.kind === "database" ? (e.source_table_id || "") : null,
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
          e.kind === "database" && e.source_table_id ? el("span", { class: "extension-mark mi", title: "Extension of another database" }, "extension") : null,
          isElementPrivate(e) ? el("span", { class: "private-mark mi", title: "Private — hidden from AI and MCP" }, "visibility_off") : null,
        ),
        el(
          "div",
          { class: "sidebar-actions" },
          el("button", {
            class: "sidebar-ctl sidebar-plus",
            title: e.kind === "database" ? "Add a page" : "Add a child page inside",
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
    { key: "d", label: "Database", hint: "A table of pages", hintKey: "D", fn: () => choose("database") },
    { key: "r", label: "Drawing", hint: "A drawing canvas", hintKey: "R", fn: () => choose("drawing") },
    { key: "s", label: "Slides", hint: "A presentation split by ---", hintKey: "S", fn: () => choose("slides") },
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
  const isDrawing = kind === "drawing";
  const isSlides = kind === "slides";
  const apiKind = isDrawing || isSlides ? "page" : kind;
  const title = isDrawing ? "Untitled drawing" : isSlides ? "Untitled slides" : kind === "page" ? "Untitled" : "Untitled database";
  const r = await api.request("create", { kind: apiKind, title });
  if (!r.ok) {
    state.queryError = r.error;
    render();
    return;
  }
  if (opts.section) {
    // Put the new element in the sidebar section it was created from.
    await api.request("set_element_section", { kind: apiKind, id: r.result.id, section: opts.section });
  }
  if (isDrawing) {
    const initial = serializeDrawingBlock(emptyDrawing());
    const save = await savePageRequest( { id: r.result.id, title, blocks: [{ type: "drawing", text: initial }] });
    if (!save.ok) { showToast(save.error || "Could not create drawing"); return; }
  }
  if (isSlides) {
    const save = await savePageRequest( { id: r.result.id, title, blocks: defaultSlidesBlocks(), properties: { page_type: SLIDES_PAGE_TYPE } });
    if (!save.ok) { showToast(save.error || "Could not create slides page"); return; }
  }
  await reload();
  await openElement(apiKind, r.result.id);
}

/** Change a page between the normal Document type and Slides. */
async function setPageType(pageId, pageType) {
  const sel = state.selection;
  if (sel.kind !== "page" || sel.id !== pageId || !sel.data) return;
  if (currentReadonly() || isElementLocked(sel.data)) { showToast("This page is read-only"); return; }
  const d = sel.data;
  const nextType = pageType === SLIDES_PAGE_TYPE ? SLIDES_PAGE_TYPE : null;
  const res = await savePageRequest( {
    id: pageId,
    title: d.title || "",
    blocks: d.blocks || [],
    properties: { page_type: nextType },
  });
  if (!res || !res.ok) { showToast(`Page type failed: ${(res && res.error) || "unknown error"}`); return; }
  if (!d.properties) d.properties = {};
  if (nextType) d.properties.page_type = nextType; else delete d.properties.page_type;
  await refresh();
  rerenderMain();
  showToast(nextType ? "Page type: Slides" : "Page type: Document");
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
  const input = el("input", { class: "ref-picker-input", type: "text", placeholder: tableId ? "Search…" : "Search pages…" });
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
    const r = await savePageRequest( { id: sel.id, title: sel.data.title || "", blocks: sel.data.blocks || [] });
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
    const r = await savePageRequest( { id: scope.pageId, title: pg.result.title || "", blocks });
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

/** "+ Add column": property picker (name + type list). */
function openAddColumnDialog(tableId, tableData, rowPageId = null, opts = {}) {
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
    if (propType === "id") {
      close();
      await openIdSetupDialog({
        tableId, label, existingKeys,
        onDone: async () => {
          if (rowPageId) await reloadRowPage(rowPageId);
          else await reloadTable(tableId);
        },
      });
      return;
    }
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
    if (propType === "button") {
      close();
      const key0 = columnKeyFor(label, existingKeys);
      const columnTableId = realTableId(tableId);
      await openButtonEditor({
        config: defaultButtonConfig({ label: label || "Button" }),
        title: `New button property — ${label || "Button"}`,
        context: currentButtonContext({ tableId: columnTableId, source: "editor" }),
        onSave: async (cfg) => {
          let key = key0;
          const payload = (k) => ({ tableId, key: k, label, field_type: "scalar", config: { prop_type: "button", button: normalizeButtonConfig(cfg) } });
          let r = await apiTableRequest("add_column", payload(key));
          if (!r.ok && /already exists/.test(String(r.error || ""))) {
            key = columnKeyFor(label, [...existingKeys, key, `${key}_2`]);
            r = await apiTableRequest("add_column", payload(key));
          }
          if (!r.ok) { showToast(r.error || "request failed"); return false; }
          const res = r.result;
          if (!res) return false;
          if (opts.targetSectionId && opts.pageLayout && rowPageId) {
            const keys = [...(Array.isArray(opts.entries) ? opts.entries.map((e) => e.name) : []), key];
            let next = normalizePageLayout(opts.pageLayout, keys);
            next = insertPageLayoutProperty(next, key, opts.targetSectionId);
            await savePageLayout(tableId, next);
          }
          if (rowPageId) await reloadRowPage(rowPageId);
          else await reloadTable(tableId);
          return true;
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
    if (opts.targetSectionId && opts.pageLayout && rowPageId) {
      const keys = [...(Array.isArray(opts.entries) ? opts.entries.map((e) => e.name) : []), key];
      let next = normalizePageLayout(opts.pageLayout, keys);
      next = insertPageLayoutProperty(next, key, opts.targetSectionId);
      await savePageLayout(tableId, next);
    }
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
      el("div", { class: "form-hint" }, "Properties of the related page shown next to its title in the picker. The title is always shown."),
      el("div", { class: "relation-display-list" }, ...targetDefs.map((d) => {
        const isTitle = isTitleColumnDef(d);
        const box = el("input", { type: "checkbox", checked: isTitle || displayKeys.has(d.key) });
        if (isTitle) box.disabled = true;
        box.addEventListener("change", () => { if (box.checked) displayKeys.add(d.key); else displayKeys.delete(d.key); });
        return el("label", { class: "form-check-row relation-display-row" }, box,
          el("span", { class: "prop-type-icon mi" }, columnIcon(d)), el("span", {}, d.label || d.key));
      })),
      el("div", { class: "relation-sec-title" }, "Filter"),
      el("div", { class: "form-hint" }, "Only pages of the related database that match this filter can be picked."),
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

/** "Change type": pick a property type for an existing column. */
function openChangeColumnTypeDialog(def, tableId) {
  const overlay = el("div", { class: "confirm-overlay" });
  const close = () => overlay.remove();
  const current = propTypeForColumn(def);
  const pick = async (propType) => {
    if (propType === "id") {
      close();
      await openIdSetupDialog({ tableId, columnDef: def, label: def.label || def.key, onDone: async () => { await dbRequest("ingest", {}); await reloadTable(tableId); } });
      return;
    }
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

/** Column (property) menu opened by clicking the column header: inline name
 *  input, Change type ▸, Sort ▸, Edit options…, Icon…, Duplicate, Configure
 *  rollup…, Delete property. */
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
    if (propType === "id") {
      await openIdSetupDialog({ tableId, columnDef: def, label: def.label || def.key, onDone: async () => { await dbRequest("ingest", {}); await reloadTable(tableId); } });
      return;
    }
    if (propType === "rollup") {
      await openRollupSetupDialog({ tableId, columnDef: def, onDone: async () => { await dbRequest("ingest", {}); await reloadTable(tableId); } });
      return;
    }
    if (propType === "formula") {
      await openFormulaDialog({ tableId, def, label: def.label || def.key, onDone: async () => { await reloadTable(tableId); } });
      return;
    }
    if (propType === "button") {
      const spec = columnSpecFor("button");
      const cfg = { ...(def.config || {}), ...(spec.config || {}), button: buttonConfigFromDef(def) };
      delete cfg.rollup;
      delete cfg.formula;
      const res = await dbRequest("update_column", { columnId: def.id, field_type: spec.field_type, config: cfg });
      if (res) await reloadTable(tableId);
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

  // Inline property name input, with the property icon.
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
    pt === "id" ? item("ID options…", () => openIdOptionsDialog(def, tableId), { icon: "label" }) : null,
    (pt === "number" || (pt === "rollup" && rollupConfig(def) && rollupConfig(def).aggregate !== "list")) ? item("Number format…", () => openNumberFormatDialog(def, tableId), { icon: "tag" }) : null,
    pt === "relation" ? item("Relation options…", () => openRelationOptionsDialog(def, tableId), { icon: "hub" }) : null,
    summaryOptionsForColumn(def).length ? item("Summary below table", () => {}, { icon: "calculate", sub: () => {
      const cur = normalizeSummaries(currentTableData(tableId)?.summaries)[def.key] || "";
      openSub([
        item("No summary", () => { closeMenu(); void saveColumnSummary(tableId, def.key, ""); }, { icon: "close", checked: !cur }),
        ...summaryOptionsForColumn(def).map((o) => item(o.label, () => { closeMenu(); void saveColumnSummary(tableId, def.key, o.id); }, { icon: "calculate", checked: cur === o.id })),
      ]);
    } }) : null,
    el("div", { class: "prop-menu-sep" }),
    isTitleColumnDef(def) ? null : item("Hide column", async () => {
      closeMenu();
      const td = currentTableData(tableId);
      if (td) await toggleColumnVisibility(tableId, td, def, true);
    }, { icon: "visibility_off" }),
    item("Duplicate property", () => { closeMenu(); duplicatePropertyFlow(def, () => reloadTable(tableId)); }, { icon: "content_copy" }),
    pt === "formula" ? item("Edit formula…", () => openFormulaDialog({ tableId, def, label: def.label || def.key, onDone: async () => { await reloadTable(tableId); } }), { icon: "functions" }) : null,
    pt === "button" ? item("Configure button…", () => configureButtonColumn(def, { tableId }), { icon: "buttons_alt" }) : null,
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

/** Searchable Tabler icon picker for a database property's icon (stored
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
    const list = (q ? TABLER_ICONS.filter((n) => n.includes(q)) : TABLER_ICONS).slice(0, 240);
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
        el("button", { class: "small-btn icon-btn danger-btn", title: "Delete option (removed from every page)", onclick: async () => {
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
      listEl.append(el("div", { class: "opt-unlisted-head" }, "Used in pages but not in the list"));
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
    el("p", { class: "form-hint" }, "Rename an option to rename it on every page. Click a color square to pick any color (colors can repeat); new options get the first unused color, or the least-used one when all are taken. Drag or use ↑/↓ to reorder. Deleting removes it from every page."),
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
 *  a code-style highlighted multi-line expression editor with line numbers,
 *  indentation keys and context-aware autocomplete, plus a live preview, a
 *  list of the database's properties to insert (`prop("Label")`) and, on
 *  wide screens, a documentation column. */
async function openFormulaDialog({ tableId, def = null, label = "Formula", existingKeys = [], rowPageId = null, onDone = null }) {
  const overlay = el("div", { class: "confirm-overlay" });
  const acList = el("div", { class: "formula-autocomplete", role: "listbox", hidden: "" });
  let acState = null;
  let exprInput = null;
  function closeFormulaAutocomplete() {
    acState = null;
    acList.hidden = true;
    acList.replaceChildren();
  }
  function onAcDocDown(e) {
    if (!acList.isConnected) return;
    if (e.target === exprInput || e.target.closest?.(".formula-autocomplete")) return;
    closeFormulaAutocomplete();
  }
  const close = () => {
    closeFormulaAutocomplete();
    acList.remove();
    overlay.remove();
    document.removeEventListener("mousedown", onAcDocDown, true);
  };
  const cur = def && def.config && def.config.formula && typeof def.config.formula === "object" ? def.config.formula : {};
  exprInput = el("textarea", {
    class: "formula-input", rows: "12", spellcheck: "false", wrap: "off",
    autocomplete: "off", autocapitalize: "off",
    placeholder: 'e.g. upper(Stage) + ": " + format(Amount * 2)',
  });
  exprInput.value = cur.expr || "";
  const exprGutter = el("pre", { class: "formula-gutter", "aria-hidden": "true" });
  const exprHighlight = el("pre", { class: "formula-hl", "aria-hidden": "true" });
  const formulaCode = el("div", { class: "formula-code" },
    exprGutter,
    el("div", { class: "formula-code-main" }, exprHighlight, exprInput),
  );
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
  // The table's properties (for insertion, highlighting and autocomplete):
  // prefer the open table data; fall back to loading the table.
  let defs = openTableData ? openTableData.column_defs || [] : [];
  if (sel.kind === "page" && sel.data && sel.data.row) defs = sel.data.row_properties || [];
  if (!defs.length && sampleTable) {
    const r = await api.request("table", { tableId: sampleTable, raw: true });
    if (r.ok) defs = r.result.column_defs || [];
  }
  function updateFormulaGutter() {
    const count = Math.max(1, exprInput.value.split("\n").length);
    const lines = [];
    for (let i = 1; i <= count; i++) lines.push(String(i));
    exprGutter.textContent = lines.join("\n");
    exprGutter.scrollTop = exprInput.scrollTop;
  }
  const refreshFormulaHighlight = () => {
    exprHighlight.innerHTML = highlightFormula(exprInput.value, defs);
    updateFormulaGutter();
    exprHighlight.scrollTop = exprInput.scrollTop;
    exprHighlight.scrollLeft = exprInput.scrollLeft;
  };
  const syncFormulaScroll = () => {
    exprHighlight.scrollTop = exprInput.scrollTop;
    exprHighlight.scrollLeft = exprInput.scrollLeft;
    exprGutter.scrollTop = exprInput.scrollTop;
    if (acState) positionFormulaAutocomplete();
  };
  exprInput.addEventListener("scroll", syncFormulaScroll);
  const insertAtCursor = (text) => {
    const start = exprInput.selectionStart ?? exprInput.value.length;
    const end = exprInput.selectionEnd ?? exprInput.value.length;
    exprInput.value = exprInput.value.slice(0, start) + text + exprInput.value.slice(end);
    const pos = start + text.length;
    exprInput.focus();
    exprInput.setSelectionRange(pos, pos);
    closeFormulaAutocomplete();
    refreshFormulaHighlight();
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

  function positionFormulaAutocomplete() {
    if (!exprInput || acList.hidden) return;
    const rect = exprInput.getBoundingClientRect();
    const cs = getComputedStyle(exprInput);
    const lineHeight = parseFloat(cs.lineHeight) || 20;
    const padLeft = parseFloat(cs.paddingLeft) || 12;
    const padTop = parseFloat(cs.paddingTop) || 10;
    let charW = (parseFloat(cs.fontSize) || 13) * 0.6;
    try {
      const canvas = positionFormulaAutocomplete._canvas || (positionFormulaAutocomplete._canvas = document.createElement("canvas"));
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        const measured = ctx.measureText("M").width;
        if (measured > 0) charW = measured;
      }
    } catch { /* use the approximation */ }
    const caret = exprInput.selectionStart ?? exprInput.value.length;
    const before = exprInput.value.slice(0, caret);
    const lines = before.split("\n");
    const row = lines.length - 1;
    const col = lines[lines.length - 1].length;
    const left = Math.max(8, Math.min(window.innerWidth - 8, rect.left + padLeft + col * charW - exprInput.scrollLeft));
    const top = rect.top + padTop + (row + 1) * lineHeight - exprInput.scrollTop;
    acList.style.left = `${Math.round(left)}px`;
    acList.style.top = `${Math.round(top)}px`;
    const self = acList;
    requestAnimationFrame(() => {
      if (self.hidden) return;
      const r = self.getBoundingClientRect();
      if (r.right > window.innerWidth - 8) self.style.left = `${Math.max(8, window.innerWidth - r.width - 8)}px`;
      if (r.bottom > window.innerHeight - 8) {
        const above = rect.top + padTop + row * lineHeight - exprInput.scrollTop - r.height - 4;
        self.style.top = `${Math.max(8, above)}px`;
      }
    });
  }
  function drawFormulaAutocomplete() {
    if (!acState || !acState.items.length) { closeFormulaAutocomplete(); return; }
    acList.replaceChildren(...acState.items.map((item, idx) => el("button", {
      class: `formula-ac-item${idx === acState.index ? " active" : ""}`,
      type: "button", role: "option",
      "aria-selected": idx === acState.index ? "true" : "false",
      onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); applyFormulaCompletion(item); },
    },
      el("span", { class: "formula-ac-kind" }, item.kind === "method" ? "method" : item.kind === "property" ? "prop" : item.kind === "function" ? "fn" : "kw"),
      el("span", { class: "formula-ac-label" }, item.label),
      el("span", { class: "formula-ac-detail" }, item.detail || ""),
    )));
    acList.hidden = false;
    positionFormulaAutocomplete();
    acList.querySelector(".formula-ac-item.active")?.scrollIntoView?.({ block: "nearest" });
  }
  function applyFormulaCompletion(item) {
    if (!item || !acState) return;
    const { from, to } = acState;
    const insert = item.insertText ?? item.label;
    const offset = Number.isFinite(item.cursorOffset) ? item.cursorOffset : insert.length;
    exprInput.value = exprInput.value.slice(0, from) + insert + exprInput.value.slice(to);
    const pos = from + offset;
    exprInput.focus();
    exprInput.setSelectionRange(pos, pos);
    closeFormulaAutocomplete();
    refreshFormulaHighlight();
    schedulePreview();
  }
  function updateFormulaAutocomplete(explicit = false) {
    const pos = exprInput.selectionStart ?? exprInput.value.length;
    const res = autocompleteFormula(exprInput.value, pos, defs, { explicit });
    if (!res || !res.items.length) { closeFormulaAutocomplete(); return; }
    acState = { items: res.items, index: 0, from: res.from, to: res.to, context: res.context };
    drawFormulaAutocomplete();
  }
  function moveFormulaAutocomplete(delta) {
    if (!acState || !acState.items.length) return;
    const n = acState.items.length;
    acState.index = ((acState.index + delta) % n + n) % n;
    drawFormulaAutocomplete();
  }

  exprInput.addEventListener("input", () => {
    refreshFormulaHighlight();
    updateFormulaAutocomplete(false);
    schedulePreview();
  });
  exprInput.addEventListener("keydown", (e) => {
    if (acState) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        moveFormulaAutocomplete(e.key === "ArrowDown" ? 1 : -1);
        return;
      }
      if (e.key === "Enter" || (e.key === "Tab" && !e.shiftKey)) {
        const item = acState.items[acState.index];
        if (item) {
          e.preventDefault();
          applyFormulaCompletion(item);
          return;
        }
      }
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        closeFormulaAutocomplete();
        return;
      }
    }
    if ((e.ctrlKey || e.metaKey) && e.code === "Space") {
      e.preventDefault();
      updateFormulaAutocomplete(true);
      return;
    }
    if (e.key === "Tab") {
      e.preventDefault();
      const next = indentFormula(exprInput.value, exprInput.selectionStart ?? 0, exprInput.selectionEnd ?? 0, e.shiftKey, "  ");
      exprInput.value = next.value;
      exprInput.setSelectionRange(next.start, next.end);
      refreshFormulaHighlight();
      schedulePreview();
      return;
    }
    if (e.key === "Enter" && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      const next = autoIndentEnter(exprInput.value, exprInput.selectionStart ?? 0, exprInput.selectionEnd ?? 0, "  ");
      exprInput.value = next.value;
      exprInput.setSelectionRange(next.start, next.end);
      refreshFormulaHighlight();
      schedulePreview();
      return;
    }
    if (e.key === "Escape") { e.preventDefault(); close(); }
  });
  const propTypeLabel = (d) => {
    const pt = propTypeForColumn(d);
    return (PROPERTY_TYPES.find((t) => t.id === pt)?.label) || pt;
  };
  const propBtns = defs.map((d) => {
    const name = d.label || d.key;
    const typeLabel = propTypeLabel(d);
    const title = `${name} · ${typeLabel} — insert prop("${name}")`;
    return el("button", {
      class: "formula-prop-btn", type: "button", title,
      "data-type": typeLabel, "aria-label": title,
      onmousedown: (e) => { e.preventDefault(); insertAtCursor(`prop("${name.replace(/"/g, '\\"')}")`); },
    }, name);
  });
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
  const formulaAiBox = createAiAssistBox({
    kind: "formula",
    hint: "Describe the calculation in plain language; AI writes the expression for you to review before saving.",
    placeholder: "e.g. Remaining budget as a percentage rounded to one decimal, or days until the due date",
    buttonLabel: "Write with AI",
    context: () => buildFormulaAiContext({ tableId, def, defs, sel, openTableData, sampleTable, sampleRow }),
    getCurrent: () => exprInput.value.trim(),
    onApply: (content) => {
      const parsed = parseFormulaAssistResponse(content);
      if (!parsed.ok) throw new Error(parsed.error || "Could not parse the AI formula.");
      exprInput.value = parsed.formula;
      refreshFormulaHighlight();
      updateFormulaAutocomplete(false);
      schedulePreview();
      exprInput.focus();
      const end = exprInput.value.length;
      exprInput.setSelectionRange(end, end);
    },
  });
  const formulaDocs = el("div", { class: "formula-docs" },
    el("div", { class: "formula-sec-title" }, "Documentation"),
    el("div", { class: "formula-doc-list" },
      ...FORMULA_DOC_SECTIONS.map((sec) => el("section", { class: "formula-doc-section" },
        el("div", { class: "formula-doc-title" }, sec.title),
        ...sec.items.map((item) => el("div", { class: "formula-doc-item" },
          el("code", { class: "formula-doc-syntax" }, item.syntax),
          el("div", { class: "formula-doc-text" }, item.text),
        )),
      )),
    ),
  );
  overlay.append(el("div", { class: "confirm-dialog formula-dialog" },
    el("h3", {}, `Formula — ${label}`),
    el("div", { class: "formula-layout" },
      el("div", { class: "formula-props" },
        el("div", { class: "formula-sec-title" }, "Properties"),
        propBtns.length ? el("div", { class: "formula-prop-list" }, ...propBtns) : el("div", { class: "form-hint" }, "No properties yet."),
      ),
      el("div", { class: "formula-main" },
        el("div", { class: "formula-sec-title" }, "Expression"),
        formulaAiBox,
        formulaCode,
        errorEl,
        previewEl,
      ),
      formulaDocs,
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
  document.body.append(acList);
  document.addEventListener("mousedown", onAcDocDown, true);
  refreshFormulaHighlight();
  exprInput.focus();
  requestAnimationFrame(syncFormulaScroll);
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

/** Right-click menu on a board card: open the card page, move it to another
 *  board column (side submenu), or delete the row (and its row page). Closes
 *  on outside click, Escape, scroll, resize. */
function openBoardCardMenu(ev, row, tableId, locked = false, move = null) {
  ev.preventDefault();
  ev.stopPropagation();
  closeDbRowMenu();
  let sub = null;
  const closeSub = () => { sub?.remove(); sub = null; };
  const item = (label, icon, fn, extra = "") => el("button", {
    class: `prop-menu-item${extra ? " " + extra : ""}`,
    onmousedown: async (e) => {
      e.preventDefault(); e.stopPropagation();
      closeDbRowMenu();
      fn();
    },
  }, el("span", { class: "prop-menu-icon mi" }, icon), el("span", { class: "prop-menu-label" }, label));
  const menu = el("div", { class: "page-menu prop-menu row-menu board-card-menu" });
  const cardPin = { kind: "row", id: row.id, table_id: realTableId(tableId) };
  if (row.page) {
    menu.append(
      item("Open page", "open_in_new", () => openDatabaseRow(row.page, currentTableData(tableId))),
      item("Open in new tab", "tab", () => openElement("page", row.page, { newTab: true })),
      item("Pull out of database…", "logout", () => openPullOutOfDatabaseDialog(row.page, { table_id: realTableId(tableId), row_id: row.id }, row.Name || row.title || "")),
      item(isPinnedToHome(homeConfig(), cardPin) ? "Unpin from Home" : "Pin to Home", "home", () => void toggleHomePinEntry(cardPin)),
    );
  }
  const moveColumns = move && Array.isArray(move.columns) ? move.columns : null;
  if (!locked && move && move.key && moveColumns && moveColumns.length) {
    const openSub = () => {
      if (sub || !menu.isConnected) return;
      sub = el("div", { class: "page-menu prop-menu row-menu board-card-menu board-card-submenu" });
      for (const col of moveColumns) {
        const label = col === "" ? "No value" : String(col);
        const isCurrent = String(move.current ?? "") === String(col);
        sub.append(el("button", {
          class: `prop-menu-item${isCurrent ? " current" : ""}`,
          onmousedown: async (e) => {
            e.preventDefault(); e.stopPropagation();
            closeDbRowMenu();
            if (isCurrent) return;
            const res = await dbRequest("set_cell", { rowId: row.id, key: move.key, tableId: realTableId(tableId), value: col === "" ? null : col });
            if (res) await reloadTable(tableId);
          },
        }, el("span", { class: "prop-menu-icon mi" }, isCurrent ? "check" : "view_column"), el("span", { class: "prop-menu-label" }, label)));
      }
      document.body.append(sub);
      const mr = menu.getBoundingClientRect();
      sub.style.left = `${Math.round(mr.right + 4)}px`;
      sub.style.top = `${Math.round(mr.top)}px`;
      requestAnimationFrame(() => {
        if (!sub) return;
        const sr = sub.getBoundingClientRect();
        if (sr.right > window.innerWidth - 8) sub.style.left = `${Math.max(8, mr.left - sr.width - 4)}px`;
        if (sr.bottom > window.innerHeight - 8) sub.style.top = `${Math.max(8, window.innerHeight - sr.height - 8)}px`;
      });
    };
    const moveItem = el("button", {
      class: "prop-menu-item has-submenu",
      onmouseenter: () => openSub(),
      onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); openSub(); },
    },
      el("span", { class: "prop-menu-icon mi" }, "swap_horiz"),
      el("span", { class: "prop-menu-label" }, "Move card to column"),
      el("span", { class: "prop-menu-arrow" }, "›"),
    );
    if (menu.children.length) menu.append(el("div", { class: "menu-sep" }));
    menu.append(moveItem);
  }
  if (!locked) {
    if (menu.children.length) menu.append(el("div", { class: "menu-sep" }));
    menu.append(item("Delete card", "delete", async () => {
      const ctxId = realTableId(tableId);
      let res = await dbRequest("delete_row", { rowId: row.id, tableId: ctxId });
      if (res && res.needs_confirmation) {
        const exts = Array.isArray(res.extensions) ? res.extensions : [];
        const names = exts.map((e) => e.title || e.name || e.id).filter(Boolean);
        const ok = await confirmDialog({
          title: "Delete shared page?",
          message: `This page is shared with an extension. Deleting it removes the canonical page from the source database and from every extension sibling.${names.length ? ` It carries extension data in: ${names.join(", ")}.` : ""} This can't be undone.`,
          confirmLabel: "Delete page",
        });
        if (!ok) return;
        res = await dbRequest("delete_row", { rowId: row.id, tableId: ctxId, confirm: true });
      }
      if (res) await reloadTable(tableId);
    }, "danger"));
  }
  menu.style.left = `${Math.round(ev.clientX)}px`;
  menu.style.top = `${Math.round(ev.clientY)}px`;
  document.body.append(menu);
  requestAnimationFrame(() => {
    const mr = menu.getBoundingClientRect();
    if (mr.right > window.innerWidth - 8) menu.style.left = `${Math.max(8, window.innerWidth - mr.width - 8)}px`;
    if (mr.bottom > window.innerHeight - 8) menu.style.top = `${Math.max(8, window.innerHeight - mr.height - 8)}px`;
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
  setTimeout(() => {
    document.addEventListener("mousedown", onDown, true);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
  }, 0);
  dbRowMenuCleanup = () => {
    closeSub();
    document.removeEventListener("mousedown", onDown, true);
    document.removeEventListener("keydown", onKey, true);
    window.removeEventListener("scroll", onScroll, true);
    window.removeEventListener("resize", onResize);
  };
}

/** Right-click a database table page or list item: open the page actions at the cursor. */
function openRowContextMenu(ev, rowId, tableId) {
  const target = ev.target;
  if (target instanceof Element && target.closest('input, textarea, select, [contenteditable="true"]')) return;
  ev.preventDefault();
  ev.stopPropagation();
  openRowMenu(null, rowId, tableId, { x: ev.clientX, y: ev.clientY });
}

/** Row menu (opened from the in-cell drag handle or right-clicking a table/list
 *  row): open page, open in new tab, pull out of database, insert above/below,
 *  select, copy link and delete. Closes on outside click, Escape, scroll,
 *  resize or after an action. */
function openRowMenu(anchor, rowId, tableId, point = null) {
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
  const pinEntry = { kind: "row", id: rowId, table_id: realTableId(tableId) };
  const menu = el("div", { class: "page-menu prop-menu row-menu" },
    row && row.page ? item("Open page", "open_in_new", () => openDatabaseRow(row.page, data)) : null,
    row && row.page ? item("Open in new tab", "tab", () => openElement("page", row.page, { newTab: true })) : null,
    row && row.page ? item("Pull out of database…", "logout", () => openPullOutOfDatabaseDialog(row.page, { table_id: realTableId(tableId), row_id: rowId }, row.Name || row.title || "")) : null,
    item(isPinnedToHome(homeConfig(), pinEntry) ? "Unpin from Home" : "Pin to Home", "home", () => void toggleHomePinEntry(pinEntry)),
    item("Insert page above", "arrow_upward", () => addRowNear(tableId, rowId, true)),
    item("Insert page below", "arrow_downward", () => addRowNear(tableId, rowId, false)),
    el("div", { class: "menu-sep" }),
    item(selected ? "Deselect page" : "Select page", "check_box", () => toggleRowSelection(tableId, rowId)),
    row && row.page ? item("Copy link", "link", async () => {
      const link = linkFor("page", row.page);
      try { await navigator.clipboard.writeText(link).catch(() => {}); } catch { /* clipboard unavailable */ }
      showToast(`Link copied: ${link}`);
    }) : null,
    item("Delete page", "delete", async () => {
      const res = await deleteRowWithConfirmation(rowId, tableId);
      if (res) await reloadTable(tableId);
    }, "danger"),
  );

  document.body.append(menu);
  const r = point
    ? { left: point.x, top: point.y, bottom: point.y }
    : anchor.getBoundingClientRect();
  menu.style.left = `${Math.round(r.left)}px`;
  menu.style.top = `${Math.round(point ? r.top : r.bottom + 4)}px`;
  requestAnimationFrame(() => {
    const mr = menu.getBoundingClientRect();
    if (mr.right > window.innerWidth - 8) menu.style.left = `${Math.max(8, window.innerWidth - mr.width - 8)}px`;
    if (mr.bottom > window.innerHeight - 8) {
      menu.style.top = `${Math.max(8, point ? r.top - mr.height : r.top - mr.height - 4)}px`;
    }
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
    const res = await deleteRowWithConfirmation(id, tableId);
    if (res) sel.delete(id);
    else break;
  }
  rerenderMain();
  await reloadTable(tableId);
}

/** Bulk-edit properties (and page icons) for the selected rows. */
function openBulkPropertiesDialog(tableId, data) {
  document.querySelectorAll(".db-bulk-overlay").forEach((n) => n.remove());
  const ro = currentReadonly();
  if (ro || data?.locked) { showToast("Locked — unlock to edit selected pages"); return; }
  const selectedIds = new Set(rowSelectionFor(tableId));
  const tableData = currentTableData(tableId) || data;
  const selectedRows = (tableData?.rows || []).filter((r) => selectedIds.has(r.id));
  if (!selectedRows.length) { showToast("Select pages first"); return; }
  const defs = bulkEditableColumns(tableData?.column_defs || []);
  const overlay = el("div", { class: "confirm-overlay db-bulk-overlay" });
  let iconChange = null;
  const iconPreview = el("span", { class: "db-bulk-icon-preview" }, "No change to page icons");
  const setIconChange = (payload) => {
    iconChange = payload;
    if (payload == null) {
      iconPreview.replaceChildren("No change to page icons");
      return;
    }
    if (payload.icon == null) {
      iconPreview.replaceChildren(el("span", { class: "db-bulk-icon-empty" }, "Clear icon"), el("span", { class: "form-hint" }, "Icons will be cleared on all selected pages"));
      return;
    }
    const iconNode = renderIconEl(payload.icon, null, { color: payload.icon_color || null });
    iconPreview.replaceChildren(
      iconNode || el("span", { class: "db-bulk-icon-empty" }, "Icon"),
      el("span", { class: "form-hint" }, "Icon will be set on all selected pages"),
    );
  };
  const chooseBtn = el("button", {
    class: "small-btn db-bulk-icon-btn icon-picker-anchor", type: "button",
    onclick: (e) => {
      e.preventDefault();
      openBulkIconPicker(chooseBtn, (payload) => {
        if (payload?.icon && typeof payload.icon === "string") rememberIcon(payload.icon);
        setIconChange(payload);
      });
    },
  }, "Choose icon…");
  const clearBtn = el("button", {
    class: "small-btn db-bulk-icon-clear", type: "button",
    onclick: (e) => { e.preventDefault(); closeIconPicker(); setIconChange({ icon: null }); },
  }, "Clear icon");

  const placeholderFor = (def, ptype) => {
    if (ptype === "date") {
      const fmt = (dateConfigForColumn(def) || {}).format || "date";
      return fmt === "range" ? "YYYY-MM-DD/YYYY-MM-DD" : fmt === "datetime" ? "YYYY-MM-DDTHH:MM" : "YYYY-MM-DD";
    }
    if (ptype === "multi_select") return "Comma-separated values";
    if (ptype === "number") return "Number";
    if (ptype === "select") return "Choose option";
    return "Value";
  };
  const selectValuesFor = (def) => {
    const names = [...optionNames(def.config && Array.isArray(def.config.options) ? def.config.options : [])];
    for (const row of tableData?.rows || []) {
      const v = rowValue(row, def);
      const vals = Array.isArray(v) ? v : (v == null || v === "" ? [] : [v]);
      for (const x of vals) { const s = String(x); if (s && !names.includes(s)) names.push(s); }
    }
    return names;
  };
  const propRows = defs.map((def) => {
    const ptype = propTypeForColumn(def);
    const cb = el("input", { type: "checkbox", class: "db-bulk-prop-check", "aria-label": `Set ${def.label || def.key}` });
    let control;
    if (ptype === "checkbox") {
      control = el("select", { class: "form-input db-bulk-property-value" },
        el("option", { value: "true" }, "Checked"), el("option", { value: "false" }, "Unchecked"));
      control.value = "true";
    } else if (ptype === "select") {
      control = el("select", { class: "form-input db-bulk-property-value" },
        el("option", { value: "" }, "Clear value…"),
        ...selectValuesFor(def).map((name) => el("option", { value: name }, name)));
      control.value = "";
    } else {
      control = el("input", {
        class: "form-input db-bulk-property-value", type: "text",
        placeholder: placeholderFor(def, ptype),
      });
    }
    const mark = () => { cb.checked = true; };
    control.addEventListener("input", mark);
    control.addEventListener("change", mark);
    const row = el("div", { class: "db-bulk-row" },
      el("label", { class: "db-bulk-row-head" },
        cb,
        el("span", { class: "prop-type-icon mi", "aria-hidden": "true" }, columnIcon(def)),
        el("span", { class: "db-bulk-prop-name" }, def.label || def.key),
      ),
      control,
    );
    row.__bulk = { def, cb, control, ptype };
    return row;
  });
  const error = el("div", { class: "form-warning db-bulk-error", role: "alert" });
  const applyBtn = el("button", { class: "small-btn primary-btn db-bulk-apply", type: "button" }, `Apply to ${selectedRows.length} page${selectedRows.length === 1 ? "" : "s"}`);
  const close = () => {
    closeIconPicker();
    overlay.remove();
    document.removeEventListener("keydown", onKey, true);
  };
  const onKey = (e) => {
    if (e.key !== "Escape") return;
    e.preventDefault(); e.stopPropagation();
    if (iconPicker) { closeIconPicker(); return; }
    close();
  };
  const apply = async () => {
    error.textContent = "";
    const changes = [];
    for (const row of propRows) {
      const { def, cb, control } = row.__bulk;
      if (!cb.checked) continue;
      const parsed = bulkParseValue(def, control.value);
      if (!parsed.ok) {
        error.textContent = `${def.label || def.key}: ${parsed.error}`;
        control.focus();
        return;
      }
      changes.push({ key: def.key, value: parsed.value });
    }
    if (!changes.length && !iconChange) {
      error.textContent = "Choose at least one property or page icon to change.";
      return;
    }
    applyBtn.disabled = true;
    applyBtn.textContent = "Applying…";
    const failures = [];
    let updated = 0;
    for (const row of selectedRows) {
      let changed = false;
      if (iconChange) {
        if (row.page) {
          const r = await api.request("set_icon", { kind: "page", id: row.page, ...iconChange });
          if (r && r.ok) changed = true;
          else failures.push(r?.error || `Could not set icon for ${row.id}`);
        } else {
          failures.push(`No page for ${row.id}`);
        }
      }
      for (const change of changes) {
        const r = await api.request("set_cell", { rowId: row.id, key: change.key, tableId: realTableId(tableId), value: change.value });
        if (r && r.ok) changed = true;
        else failures.push(r?.error || `Could not update ${row.id}`);
      }
      if (changed) updated += 1;
    }
    close();
    await reloadTable(tableId);
    if (failures.length) showToast(`Updated ${updated} pages; ${failures.length} change${failures.length === 1 ? "" : "s"} failed: ${failures[0]}`);
    else showToast(`Updated ${updated} page${updated === 1 ? "" : "s"}`);
  };
  applyBtn.addEventListener("click", () => void apply());
  overlay.append(el("div", { class: "confirm-dialog db-bulk-dialog", role: "dialog", "aria-label": "Set properties" },
    el("h3", {}, "Set properties"),
    el("div", { class: "form-hint" }, `Apply values to ${selectedRows.length} selected page${selectedRows.length === 1 ? "" : "s"}. Only ticked fields and a chosen page icon are changed; empty text clears a value.`),
    el("div", { class: "db-bulk-icon-row" },
      el("div", { class: "db-bulk-icon-label" },
        el("span", { class: "form-label-text" }, "Page icon"),
        el("span", { class: "form-hint" }, "Set or clear the icon for every selected page"),
      ),
      iconPreview,
      el("div", { class: "db-bulk-icon-actions" }, chooseBtn, clearBtn),
    ),
    el("div", { class: "db-bulk-props-head" }, "Properties"),
    defs.length
      ? el("div", { class: "db-bulk-props" }, ...propRows)
      : el("div", { class: "form-hint" }, "No bulk-editable properties in this database."),
    error,
    el("div", { class: "form-actions" },
      el("button", { class: "small-btn", type: "button", onclick: close }, "Cancel"),
      applyBtn,
    ),
  ));
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(); });
  document.addEventListener("keydown", onKey, true);
  overlay.querySelector(".confirm-dialog")?.addEventListener("mousedown", (e) => e.stopPropagation());
  document.body.append(overlay);
}

// ---- Database row marquee selection (drag across rows) ---------------------
let rowMarquee = null; // { tableId, startX, startY, dragging, rect, base, ids }

/** Table rows and list rows currently rendered for one database scope. */
function rowMarqueeNodes(tableId) {
  const tableRows = document.querySelectorAll(`.db-table-editor table.db-grid[data-table-id="${CSS.escape(tableId)}"] tbody tr[data-row-id]`);
  const listRows = document.querySelectorAll(`.db-table-editor .db-list[data-table-id="${CSS.escape(tableId)}"] .db-list-item[data-row-id]`);
  return [...tableRows, ...listRows];
}

/** Rows of one database currently intersecting a viewport rectangle. */
function rowMarqueeHits(tableId, left, top, width, height) {
  const hit = new Set();
  for (const row of rowMarqueeNodes(tableId)) {
    const b = row.getBoundingClientRect();
    const intersects = b.left < left + width && b.right > left && b.top < top + height && b.bottom > top;
    if (intersects) hit.add(row.dataset.rowId);
  }
  return hit;
}

function paintRowSelection(tableId, selected) {
  for (const row of rowMarqueeNodes(tableId)) {
    const on = selected.has(row.dataset.rowId);
    row.classList.toggle("row-selected", on);
    const chk = row.querySelector(".cell-row-check");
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
  const next = nextMarqueeSelection(m.base, hits, m.mode);
  m.ids = next;
  paintRowSelection(m.tableId, next);
}

function startRowMarquee(e, tableId, opts = {}) {
  const additive = !!(e.ctrlKey || e.metaKey);
  const invert = !!e.shiftKey;
  const mode = invert ? "invert" : additive ? "add" : "replace";
  const fromRowClick = opts.fromRowClick === true;
  const base = additive || invert ? new Set(rowSelectionFor(tableId)) : new Set();
  const rect = el("div", { class: "marquee-rect db-row-marquee" });
  rowMarquee = { tableId, startX: e.clientX, startY: e.clientY, dragging: false, rect, base, mode, ids: new Set(base) };
  let suppressClick = null;
  const removeSuppress = () => {
    if (!suppressClick) return;
    document.removeEventListener("click", suppressClick, true);
    suppressClick = null;
  };
  const onMove = (ev) => {
    if (!rowMarquee) return;
    if (!rowMarquee.dragging) {
      if (Math.hypot(ev.clientX - rowMarquee.startX, ev.clientY - rowMarquee.startY) < 4) return;
      rowMarquee.dragging = true;
      document.body.classList.add("marquee-active", "row-marquee-active");
      document.body.append(rowMarquee.rect);
      if (fromRowClick && !suppressClick) {
        suppressClick = (ce) => { ce.preventDefault(); ce.stopPropagation(); };
        document.addEventListener("click", suppressClick, true);
      }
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
    if (!m) { removeSuppress(); return; }
    if (m.dragging) {
      state.rowSelection[m.tableId] = new Set(m.ids);
      rerenderMain();
      setTimeout(removeSuppress, 0);
      return;
    }
    removeSuppress();
    if (!fromRowClick && !additive && !invert) {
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
      const value = rowValue(row, def);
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

/** Update every local copy of a row's display value (paged grouped responses
 *  may carry separate copies in `rows` and `groups[].rows`). Returns snapshots
 *  for rollback. */
function setLocalTableRowValue(data, rowId, label, value, rowObj = null) {
  const refs = [];
  const seen = new Set();
  const add = (r) => {
    if (!r || r.id !== rowId || seen.has(r)) return;
    seen.add(r);
    refs.push({ row: r, label, prev: r[label] });
    r[label] = value;
  };
  add(rowObj);
  for (const r of data.rows || []) add(r);
  for (const g of data.groups || []) for (const r of g.rows || []) add(r);
  return refs;
}

function restoreLocalTableRowValues(refs) {
  for (const ref of refs || []) ref.row[ref.label] = ref.prev;
}

/** True when an edit to `def` may change row filtering/sorting/grouping,
 *  computed columns, conditional formatting, or a non-table layout. */
function tableCellEditNeedsReload(tableId, data, def) {
  const layout = normalizeViewLayout(data.layout);
  const st = tableViewState(tableId);
  const views = data.views || [];
  const f = effectiveFilter(st, views);
  const sorts = effectiveSorts(tableId, data);
  const session = state.tableSort[tableId] || null;
  const gb = effectiveGroupBy(tableId, data);
  const defs = data.column_defs || [];
  return cellEditNeedsReload({
    layout,
    defKeys: [def.key, def.label].filter(Boolean),
    filterFields: filterIsEmpty(f) ? [] : [...filterFields(f)],
    sortFields: (sorts || []).map((s) => s && s.field).filter(Boolean),
    sessionSortKey: session ? session.key : null,
    groupField: gb ? gb.field : null,
    searchQuery: st.tempSearch || "",
    hasComputedColumn: defs.some((d) => propTypeForColumn(d) === "formula" || !!rollupConfig(d)),
    hasRowFormatting: !!(data.row_formatting && Array.isArray(data.row_formatting.rules) && data.row_formatting.rules.length),
  });
}

/** Re-render just one cell after a local row value update. */
function patchTableCellDom(tableId, rowId, def, row) {
  const tables = [...document.querySelectorAll("table.db-grid")].filter((t) => t.dataset.tableId === tableId);
  for (const table of tables) {
    for (const tr of table.querySelectorAll("tbody tr[data-row-id]")) {
      if (tr.dataset.rowId !== rowId) continue;
      const td = [...tr.children].find((c) => c.dataset.colKey === def.key);
      if (td) td.replaceWith(renderEditableCell(row, def, tableId));
    }
  }
}

/** Recompute visible summary-footer cells from the table's full row list. */
function refreshTableSummaryCells(tableId, data) {
  if (!data) return;
  const defs = data.column_defs || [];
  const summaryConfig = normalizeSummaries(data.summaries);
  const tables = [...document.querySelectorAll("table.db-grid")].filter((t) => t.dataset.tableId === tableId);
  for (const table of tables) {
    const gridRows = table.__dbRows || [];
    for (const td of table.querySelectorAll("tfoot .db-summary-cell[data-summary-key]")) {
      const key = td.dataset.summaryKey;
      const def = defs.find((d) => d.key === key);
      if (!def) continue;
      const aggId = summaryConfig[def.key] || "";
      const result = aggId ? computeColumnSummary(gridRows, def, aggId) : null;
      const btn = td.querySelector(".db-summary-btn");
      if (!btn) continue;
      btn.classList.toggle("db-summary-active", !!result);
      btn.dataset.summaryAgg = aggId;
      if (result) btn.replaceChildren(summaryValueNode(result, def));
      else btn.replaceChildren(el("span", { class: "mi db-summary-add", "aria-hidden": "true" }, "add"));
    }
  }
}

/** Commit one table cell edit optimistically + in place; only reload the table
 *  when the changed value affects the view structure/computed display. */
async function commitTableCellValue(tableId, row, def, value) {
  const data = currentTableData(tableId);
  if (!data) return false;
  const label = def.label || def.key;
  const localRefs = setLocalTableRowValue(data, row.id, label, value, row);
  patchTableCellDom(tableId, row.id, def, row);
  refreshTableSummaryCells(tableId, data);
  const res = await dbRequest("set_cell", { rowId: row.id, key: def.key, tableId: realTableId(tableId), value });
  if (!res) {
    restoreLocalTableRowValues(localRefs);
    patchTableCellDom(tableId, row.id, def, row);
    refreshTableSummaryCells(tableId, data);
    return false;
  }
  if (currentTableData(tableId) !== data) return true;
  if (tableCellEditNeedsReload(tableId, data, def)) {
    await reloadTable(tableId);
    return true;
  }
  if ((def.key === "title" || def.key === "name") && row.page) {
    const entry = state.elements.find((e) => e.kind === "page" && e.id === row.page);
    if (entry) {
      entry.title = value == null ? "" : String(value);
      refreshSidebarItems();
    }
    const tab = state.tabs.find((t) => t.kind === "page" && t.id === row.page);
    if (tab) tab.title = value == null ? "" : String(value);
  }
  return true;
}

let dbRenderMoreObserver = null;
function observeDbRenderMore(target, load) {
  if (!target || typeof IntersectionObserver === "undefined") return;
  if (!dbRenderMoreObserver) {
    dbRenderMoreObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const fn = entry.target.__loadMore;
        if (fn) fn();
      }
    }, { rootMargin: "400px 0px" });
  }
  target.__loadMore = load;
  dbRenderMoreObserver.observe(target);
}
function resetDbRenderMoreObserver() {
  if (dbRenderMoreObserver) {
    dbRenderMoreObserver.disconnect();
    dbRenderMoreObserver = null;
  }
}

/** Typed cell editor for the database table (ADR-0010/typed columns). */
function renderEditableCell(row, def, tableId) {
  const label = def.label;
  const val = rowValue(row, def);
  const ftype = def.field_type || "scalar";
  const isTitle = def.key === "title" || def.key === "name";
  const ptype = isTitle ? "text" : propTypeForColumn(def);
  const inherited = def.read_only === true || def.inherited === true;
  const ro = currentReadonly() || inherited;
  const tableContextId = realTableId(tableId);
  const isSet = ftype === "set" || ftype === "edge_ref" || ftype === "ordered_list";
  const overflow = columnOverflow(def);
  // Mark the cell with its column's long-content mode (ellipsis | wrap | resize).
  const cell = (attrs, ...kids) => {
    const td = el("td", { "data-col-key": def.key, ...attrs, class: `${attrs.class || ""} cell-ov-${overflow}`.trim() }, ...kids);
    return td;
  };

  const commit = async (value) => {
    await commitTableCellValue(tableId, row, def, value);
  };

  // Formula: computed read-only value (evaluated by the core).
  if (ptype === "formula") return cell({ class: "rollup-cell formula-cell" }, el("span", { class: "rollup-text formula-text", title: (def.config && def.config.formula && def.config.formula.expr) || "" }, formulaValueNode(val, def)));
  // Button property: a live button in the cell runs its flow for this row.
  if (ptype === "button") {
    const bcfg = buttonConfigFromDef(def);
    const realTid = realTableId(tableId);
    const bctx = {
      ...currentButtonContext({ source: "property", tableId: realTid, pageId: row.page || "", ro }),
      pageId: row.page || "", tableId: realTid, rowId: row.id, rowPageId: row.page || "",
      source: "property", entryName: def.key, templateMode: false,
      _button: { label: bcfg.label, tableId: realTid, rowId: row.id },
    };
    return cell({ class: "button-cell" }, renderButtonControl(bcfg, bctx, { ro, source: "property", title: `Run ${def.label || def.key}` }));
  }
  // Rollup: computed read-only value (list inline or one value per line).
  const rcfg = rollupConfig(def);
  if (rcfg) {
    const f = formatRollupValue(val, rcfg);
    if (f.lines.length === 0) return cell({ class: "rollup-cell" }, el("span", { class: "prop-placeholder" }, "—"));
    if (rcfg.display === "lines" && rcfg.aggregate === "list") {
      return cell({ class: "rollup-cell cell-ov-wrap" }, el("div", { class: "rollup-lines" }, ...f.lines.map((line) => el("div", { class: "rollup-line" }, line))));
    }
    const numNode = rollupNumericDisplayNode(val, def);
    return cell({ class: "rollup-cell" }, numNode || el("span", { class: "rollup-text" }, f.text));
  }

  if (ro) {
    // Read-only cells: plain chips/text, no inputs or add buttons. Inherited
    // source columns in an extension are read-only too.
    const roAttrs = (attrs = {}) => ({ ...attrs, class: `${attrs.class || ""}${inherited ? " cell-inherited" : ""}`.trim(), title: inherited ? "Inherited from the source database — read-only here" : attrs.title });
    if (ptype === "place") return cell(roAttrs({ class: "place-cell" }), val ? placeChip(val) : el("span", { class: "prop-placeholder" }, "—"));
    if (ptype === "date") return cell(roAttrs({ class: "date-cell" }), dateEditorControl(val, dateConfigForColumn(def), true, () => {}));
    if (ptype === "checkbox") return cell(roAttrs(), val === true ? "✓" : "—");
    if (val == null || val === "") return cell(roAttrs({ class: "empty" }), "—");
    if (Array.isArray(val)) return cell(roAttrs(), el("div", { class: "cell-pills" }, ...val.map((x) => el("span", { class: "chip" }, String(x)))));
    if (isTitle) {
      const iconNode = renderIconEl(row.page_icon, row.page_icon_image, { className: "cell-page-icon", color: row.page_icon_color })
        || defaultTypeIcon("page", "cell-page-icon");
      return cell(roAttrs({ class: "cell-title" }), el("div", {
        class: "cell-title-inner",
        title: row.page ? `${PRIMARY_MOD}-click to open page` : null,
        onmousedown: (e) => {
          if ((e.ctrlKey || e.metaKey) && row.page) {
            e.preventDefault(); e.stopPropagation();
            openElement("page", row.page, { newTab: true });
          }
        },
      }, el("span", { class: "cell-title-icon" }, iconNode), el("span", { class: "cell-title-text" }, typeof val === "object" ? JSON.stringify(val) : String(val))));
    }
    return cell(roAttrs(), typeof val === "object" ? JSON.stringify(val) : String(val));
  }

  if (ptype === "checkbox") {
    const on = val === true;
    const btn = el("button", {
      class: `prop-check${on ? " checked" : ""}`, title: on ? "Checked" : "Unchecked",
      onmousedown: async (e) => {
        e.preventDefault(); e.stopPropagation();
        if (ro) return;
        await commitTableCellValue(tableId, row, def, rowValue(row, def) !== true);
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
      const members = await liveRelationMembers(row.id, def.key, tableId);
      // Display order follows the cell's titles when they match resolved ids.
      const selected = members.map((m) => ({ id: String(m.id), title: String(m.title || m.id) }));
      openRefPicker(td, {
        tableId: targetTable,
        cardinality,
        displayProperties: rel.display_properties || [],
        filter: rel.filter || null,
        selected,
        onAdd: async (targetId) => {
          const cur = (await liveRelationMembers(row.id, def.key, tableId)).map((m) => String(m.id));
          const next = cardinality === "one" ? [targetId] : [...new Set([...cur, targetId])];
          await setRelationValue(tableId, row.id, def.key, next, cardinality);
        },
        onRemove: async (targetId) => {
          const cur = (await liveRelationMembers(row.id, def.key, tableId)).map((m) => String(m.id));
          await setRelationValue(tableId, row.id, def.key, cur.filter((id) => id !== targetId), cardinality);
        },
      });
    };
    // Removal resolves the id that actually carries this title (the display
    // list comes from the table read; ids come from the read model).
    const removeByTitle = async (title) => {
      const members = await liveRelationMembers(row.id, def.key, tableId);
      const hit = members.find((m) => String(m.title) === title) || members.find((m) => m.id === title);
      if (!hit) return;
      const ids = members.map((m) => m.id).filter((id) => id !== hit.id);
      await setRelationValue(tableId, row.id, def.key, ids, cardinality);
    };
    const openChip = async (title) => {
      const members = await liveRelationMembers(row.id, def.key, tableId);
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
        const cur = (await liveSetMembers(row.id, def.key, tableId)).map(String);
        openRefPicker(td, {
          cardinality: "many",
          selected: cur.map((id) => ({ id, title: id })),
          onAdd: (targetId) => setCellMembers(tableId, row.id, def.key, targetId),
          onRemove: async (targetId) => {
            const ids = (await liveSetMembers(row.id, def.key, tableId)).map(String).filter((id) => id !== targetId);
            const res = await dbRequest("set_cell", { rowId: row.id, key: def.key, tableId: tableContextId, value: ids.length ? ids : null });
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

  if (ptype === "id") {
    const idText = val == null || val === "" ? "" : String(val);
    return cell({ class: "cell-id cell-readonly" }, el("span", {
      class: `prop-readonly prop-id${idText ? "" : " prop-placeholder"}`,
      title: "Generated ID — read-only; follows the page",
    }, idText || "—"));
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
    await commit(newVal);
  });
  if (isTitle) {
    // The title column shows the row page's icon (emoji/material/image, or the
    // default page glyph) next to the editable title. On row hover the icon
    // swaps to a larger drag handle (reorder; click for the row menu) and a
    // selection checkbox slides in; Ctrl/Cmd-clicking the name opens the row
    // page directly.
    input.title = row.page ? `${PRIMARY_MOD}-click to open page` : "";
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
          title: "Drag to reorder · click for page actions",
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
    title: on ? "Deselect page" : "Select page",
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
        } }, el("span", { class: `prop-check${on ? " checked" : ""}` }, on ? "✓" : ""), propertyPill(o, colorMap[o]));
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
  const ids = await liveSetMembers(rowId, key, tableId);
  if (!ids.includes(change)) ids.push(change);
  const res = await dbRequest("set_cell", { rowId, key, tableId: realTableId(tableId), value: ids });
  if (res) await reloadTable(tableId);
}

/** Storage field key of a column in a table context: extension columns use
 *  the reserved qualified key `__ext__/<extensionId>/<localKey>`. */
function cellStorageKey(tableId, key) {
  if (!tableId) return key;
  const real = realTableId(tableId);
  const data = currentTableData(real);
  const el = state.elements.find((e) => e.kind === "database" && e.id === real);
  const isExtension = !!(data && data.source_table_id) || !!(el && el.source_table_id);
  return isExtension ? `__ext__/${real}/${key}` : key;
}

/** Current live member ids of a set/edge_ref cell (read model query). */
async function liveSetMembers(rowId, key, tableId = null) {
  const q = (v) => String(v).replaceAll("'", "''");
  const fieldKey = cellStorageKey(tableId, key);
  const cur = await api.request("query", {
    sql: `SELECT value FROM row_field_set WHERE row_id = '${q(rowId)}' AND field_key = '${q(fieldKey)}'
          AND (tomb_hlc IS NULL OR add_hlc > tomb_hlc OR (add_hlc = tomb_hlc AND add_node > tomb_node)) ORDER BY value`,
  });
  return cur.ok ? (cur.result.rows || []).map((x) => x.value) : [];
}

/** A relation cell's live members as `{id, title}` in the same order as the
 *  resolved titles shown by `table` (value order = member id order; the
 *  title is the refs title, raw id fallback). The read-model id order is the
 *  canonical one, so removing by id is always correct. */
async function liveRelationMembers(rowId, key, tableId = null) {
  const q = (v) => String(v).replaceAll("'", "''");
  const fieldKey = cellStorageKey(tableId, key);
  const cur = await api.request("query", {
    sql: `SELECT s.value AS id, COALESCE(NULLIF(r.title, ''), s.value) AS title,
                 COALESCE(r.kind, '') AS kind,
                 (SELECT json_extract(p.value_json, '$') FROM row_field_scalar p
                   WHERE p.row_id = s.value AND p.field_key = 'page' AND p.overlay = '' AND p.deleted = 0 LIMIT 1) AS page
          FROM row_field_set s LEFT JOIN refs r ON r.entity_id = s.value AND r.overlay = ''
          WHERE s.row_id = '${q(rowId)}' AND s.field_key = '${q(fieldKey)}'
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
  const res = await dbRequest("set_cell", { rowId, key, tableId: realTableId(tableId), value: next.length ? next : null });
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

/** Fetch a fresh raw table payload (for template dialogs even when the
 *  database is not the current selection). */
async function fetchTableForTemplates(tableId) {
  const real = isInlineKey(tableId) ? realTableId(tableId) : tableId;
  const r = await api.request("table", { tableId: real, raw: true, limit: 1 });
  if (!r.ok || !r.result) { showToast(r.error || "Could not load database"); return null; }
  return r.result;
}

async function refreshTableIfOpen(tableId) {
  const sel = state.selection;
  const real = isInlineKey(tableId) ? realTableId(tableId) : tableId;
  if (sel.kind !== "database") return;
  if (sel.inlineKey === tableId || (!isInlineKey(tableId) && sel.id === real)) await reloadTable(tableId);
}

/** Create a row, optionally from a template (undefined = default template,
 *  "" = blank). Reloads the open database afterwards. */
async function addRowFromTemplate(tableId, fields, templateId = undefined) {
  const res = await dbRequest("add_row", newRowArgs(tableId, fields, templateId));
  if (res) await reloadTable(tableId);
  return res;
}

/** Create a template in the database and open its page directly — templates
 *  are edited like ordinary database row pages, with no metadata popup. */
async function createTemplateAndOpen(tableId, opts = {}) {
  const data = opts.data || await fetchTableForTemplates(tableId);
  if (!data) return null;
  if (currentReadonly() || data.locked) { showToast("This database is read-only"); return null; }
  const res = await dbRequest("create_template", { tableId, name: opts.name || "New template" });
  if (!res) return null;
  if (opts.onCreated) await opts.onCreated(res);
  await openElement("page", res.id);
  return res;
}

/** Update a template page's metadata (name/new-row title/default/preset
 *  properties) and refresh its inline property list without discarding
 *  unsaved block edits from the page editor. */
async function saveTemplateMeta(pageId, patch) {
  const r = await api.request("update_template", { id: pageId, ...patch });
  if (!r.ok) { showToast(r.error || "Could not update template"); return false; }
  const pg = await api.request("page", { id: pageId });
  const sel = state.selection;
  if (pg.ok && sel.kind === "page" && sel.id === pageId && sel.data) {
    sel.data.template = pg.result.template || null;
    sel.data.template_properties = pg.result.template_properties || [];
    const merged = { ...(sel.data.properties || {}) };
    const fresh = pg.result.properties || {};
    for (const k of ["template_for", "template_title", "template_default", "template_props"]) {
      if (fresh[k] === undefined) delete merged[k];
      else merged[k] = fresh[k];
    }
    sel.data.properties = merged;
  }
  await refresh();
  if (state.selection.kind === "page" && state.selection.id === pageId) rerenderMain();
  return true;
}

/** Manage a database's page templates: open a template page, delete one, or
 *  create a new template page. Templates themselves are edited inline on their
 *  page (title, preset properties, new-row title, default flag and blocks). */
function openTemplatesDialog(tableId, data) {
  document.querySelectorAll(".templates-manager-overlay").forEach((n) => n.remove());
  const overlay = el("div", { class: "confirm-overlay templates-manager-overlay" });
  const close = () => overlay.remove();
  const ro = currentReadonly() || !!data?.locked;
  const fresh = async () => {
    await refreshTableIfOpen(tableId);
    return (await fetchTableForTemplates(tableId)) || data;
  };
  const templates = tableTemplates(data);
  const list = el("div", { class: "templates-list" });
  if (!templates.length) {
    list.append(el("div", { class: "form-hint templates-empty" }, "No templates yet. Create one to preset a new page's title, properties and content (including inline databases)."));
  }
  for (const tpl of templates) {
    const openContent = async () => {
      close();
      closePageMenu();
      await openElement("page", tpl.id);
    };
    const remove = async () => {
      const ok = await confirmDialog({
        title: `Delete template “${tpl.name}”?`,
        message: "New pages will no longer use this template. Existing pages are unchanged.",
        confirmLabel: "Delete template",
      });
      if (!ok) return;
      const res = await dbRequest("delete_template", { id: tpl.id });
      if (!res) return;
      close();
      openTemplatesDialog(tableId, await fresh());
    };
    list.append(el("div", { class: "template-row" },
      el("div", { class: "template-row-info" },
        el("div", { class: "template-row-name" }, tpl.name, tpl.default ? el("span", { class: "template-default-badge" }, "Default") : null),
        el("div", { class: "template-row-meta" }, `New page title: ${tpl.title || "Untitled"}`, " · ", templateSummary(tpl, data?.column_defs || [])),
      ),
      el("div", { class: "template-row-actions" },
        el("button", { class: "small-btn", type: "button", onclick: openContent }, "Open"),
        ro ? null : el("button", { class: "small-btn danger-btn", type: "button", onclick: remove }, "Delete"),
      ),
    ));
  }
  const newBtn = ro ? null : el("button", { class: "small-btn primary", type: "button", onclick: () => {
    createTemplateAndOpen(tableId, { data, onCreated: async () => close() });
  } }, "+ New template");
  overlay.append(el("div", { class: "confirm-dialog templates-dialog" },
    el("h3", {}, `Templates${data?.name ? ` — ${data.name}` : ""}`),
    el("div", { class: "form-hint" }, "The default template is used by the primary New page button and all quick-add actions. Pick a template from the New page dropdown to use another one, or Blank to skip templates. Open a template to edit its properties, new-page title, default flag and content blocks."),
    list,
    el("div", { class: "form-actions" },
      newBtn,
      el("button", { class: "small-btn", type: "button", onclick: close }, "Close"),
    ),
  ));
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(); });
  overlay.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); close(); } });
  document.body.append(overlay);
}

/** Async helper used by the database ⋯ menu. */
async function openTemplatesForTable(tableId, data = null) {
  const d = data || await fetchTableForTemplates(tableId);
  if (d) openTemplatesDialog(tableId, d);
}

/** Dropdown of templates for the split New page button. */
function openAddRowMenu(anchor, tableId, data, fields) {
  document.querySelectorAll(".add-row-menu").forEach((n) => n.remove());
  const menu = el("div", { class: "add-row-menu" });
  const close = () => {
    menu.remove();
    document.removeEventListener("mousedown", onDoc, true);
    document.removeEventListener("keydown", onKey, true);
  };
  const onDoc = (e) => { if (!menu.isConnected) { close(); return; } if (menu.contains(e.target) || anchor.contains(e.target)) return; close(); };
  const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); close(); } };
  const choose = async (templateId) => {
    close();
    await addRowFromTemplate(tableId, fields, templateId);
  };
  const templates = tableTemplates(data);
  const item = (label, hint, fn) => el("button", {
    class: "add-row-menu-item", type: "button",
    onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); fn(); },
  },
    el("span", { class: "add-row-menu-label" }, label),
    hint ? el("span", { class: "add-row-menu-hint" }, hint) : null,
  );
  for (const tpl of templates) {
    menu.append(item(tpl.name + (tpl.default ? " (default)" : ""), `New page title: ${tpl.title || "Untitled"}`, () => choose(tpl.id)));
  }
  if (templates.length) menu.append(el("div", { class: "menu-sep" }));
  menu.append(item("Blank page", templates.length ? "Skip the default template" : "No template", () => choose("")));
  menu.append(el("div", { class: "menu-sep" }));
  menu.append(item("+ New template…", "Create a template page with preset content and properties", () => {
    close();
    createTemplateAndOpen(tableId, { data });
  }));
  menu.append(item("Manage templates…", "", () => { close(); openTemplatesDialog(tableId, data); }));
  document.body.append(menu);
  const r = anchor.getBoundingClientRect();
  menu.style.left = `${Math.round(r.left)}px`;
  menu.style.top = `${Math.round(r.bottom + 4)}px`;
  requestAnimationFrame(() => {
    const mr = menu.getBoundingClientRect();
    if (mr.right > window.innerWidth - 8) menu.style.left = `${Math.max(8, window.innerWidth - mr.width - 8)}px`;
    if (mr.bottom > window.innerHeight - 8) menu.style.top = `${Math.max(8, r.top - mr.height - 4)}px`;
  });
  setTimeout(() => {
    document.addEventListener("mousedown", onDoc, true);
    document.addEventListener("keydown", onKey, true);
  }, 0);
}

/** Split "+ New page" button: primary action uses the default template;
 *  the dropdown chooses a specific template, a blank page, or manages them. */
function renderAddRowSplit(tableId, data, fields) {
  const def = defaultTemplate(data);
  const primary = el("button", {
    class: "small-btn add-row-btn", type: "button",
    title: def ? `New page from template “${def.name}”` : "New page",
    onmousedown: async (e) => { e.preventDefault(); await addRowFromTemplate(tableId, fields, undefined); },
  }, el("span", { class: "mi add-row-btn-icon", "aria-hidden": "true" }, "add"), "New page");
  const caret = el("button", {
    class: "small-btn add-row-caret", type: "button", title: "New page options and templates", "aria-label": "Choose a template",
    onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); openAddRowMenu(e.currentTarget, tableId, data, fields); },
  }, "▾");
  return el("div", { class: "add-row-split" }, primary, caret);
}

/** "Go to date" overlay for calendar views: asks for a year and month and
 *  jumps the calendar to that month. */
function openCalendarGotoDialog(current, onGo) {
  document.querySelectorAll(".calendar-goto-overlay").forEach((n) => n.remove());
  const now = new Date();
  const curY = current && Number.isFinite(current.year) ? current.year : now.getFullYear();
  const curM = current && Number.isFinite(current.month) ? current.month : now.getMonth() + 1;
  const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const overlay = el("div", { class: "confirm-overlay calendar-goto-overlay" });
  const yearInput = el("input", {
    class: "form-input", type: "number", min: "1", max: "9999", step: "1",
    value: String(curY), "aria-label": "Year", placeholder: "2026",
  });
  const monthSel = el("select", { class: "form-input", "aria-label": "Month" },
    ...monthNames.map((name, i) => el("option", { value: String(i + 1), selected: i + 1 === curM ? "selected" : null }, name)));
  monthSel.value = String(curM);
  const error = el("div", { class: "form-warning", role: "alert" });
  const close = () => { overlay.remove(); document.removeEventListener("keydown", onKey, true); };
  const go = () => {
    const next = normalizeCalendarMonthInput(yearInput.value, monthSel.value);
    if (!next) {
      error.textContent = "Enter a year (1–9999) and choose a month.";
      yearInput.classList.add("invalid");
      yearInput.focus();
      return;
    }
    close();
    if (typeof onGo === "function") onGo(next);
  };
  const onKey = (e) => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); return; }
    if (e.key === "Enter" && overlay.contains(document.activeElement)) { e.preventDefault(); go(); }
  };
  yearInput.addEventListener("input", () => { error.textContent = ""; yearInput.classList.remove("invalid"); });
  overlay.append(el("div", { class: "confirm-dialog calendar-goto-dialog", role: "dialog", "aria-label": "Go to date" },
    el("div", { class: "confirm-title" }, "Go to date"),
    el("div", { class: "confirm-msg" }, "Enter the year and choose the month to jump to."),
    el("div", { class: "calendar-goto-fields" },
      el("label", { class: "form-label" }, el("span", { class: "form-label-text" }, "Year"), yearInput),
      el("label", { class: "form-label" }, el("span", { class: "form-label-text" }, "Month"), monthSel),
    ),
    error,
    el("div", { class: "confirm-actions" },
      el("button", { class: "small-btn", type: "button", onclick: close }, "Cancel"),
      el("button", { class: "small-btn primary", type: "button", onclick: go }, "Go to date"),
    ),
  ));
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(); });
  document.addEventListener("keydown", onKey, true);
  document.body.append(overlay);
  requestAnimationFrame(() => { yearInput.focus(); yearInput.select?.(); });
}

/** Add a page (database row) on an ISO day using the chosen date property.
 *  Existing new-row/template/filter/group defaults are preserved. */
async function addCalendarPage(tableId, data, iso, def, group = null) {
  if (!data || data.locked || currentReadonly() || !def) return null;
  const value = calendarDateValueForDay(iso, dateConfigForColumn(def).format);
  if (!value) return null;
  const fields = rowDefaultsFields(tableId, data, { [def.key]: value }, group);
  const res = await addRowFromTemplate(tableId, fields);
  if (!res) return null;
  return res;
}

/** Ask which shown date property to set when adding a page from a calendar
 *  day and multiple date fields are displayed. */
function openCalendarAddPropertyDialog(tableId, data, iso, dateDefs, opts = {}) {
  document.querySelectorAll(".calendar-add-overlay").forEach((n) => n.remove());
  const overlay = el("div", { class: "confirm-overlay calendar-add-overlay" });
  const close = () => { overlay.remove(); document.removeEventListener("keydown", onKey, true); };
  const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); } };
  const choose = el("div", { class: "calendar-add-props" },
    ...dateDefs.map((def) => {
      const dcfg = dateConfigForColumn(def);
      const fmt = dcfg.format === "range" ? "Date range" : dcfg.format === "datetime" ? "Date & time" : "Date";
      return el("button", {
        class: "calendar-add-prop", type: "button", "data-date-key": def.key,
        onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); },
        onclick: () => { close(); void addCalendarPage(tableId, data, iso, def, opts.group || null); },
      },
        el("span", { class: "prop-type-icon mi", "aria-hidden": "true" }, columnIcon(def)),
        el("span", { class: "calendar-add-prop-label" }, def.label || def.key),
        el("span", { class: "calendar-add-prop-type" }, fmt),
      );
    }),
  );
  overlay.append(el("div", { class: "confirm-dialog calendar-add-dialog", role: "dialog", "aria-label": "Add page on date" },
    el("div", { class: "confirm-title" }, `Add page on ${iso}`),
    el("div", { class: "confirm-msg" }, "Which date property should be set to this date?"),
    choose,
    el("div", { class: "confirm-actions" },
      el("button", { class: "small-btn", type: "button", onclick: close }, "Cancel"),
    ),
  ));
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(); });
  document.addEventListener("keydown", onKey, true);
  document.body.append(overlay);
}

let columnSummaryMenuCleanup = null;

/** Render the footer value/label for an active column summary. */
function summaryValueNode(result, def) {
  const ptype = propTypeForColumn(def);
  const val = result.value;
  let valueNode;
  if (val == null || val === "") {
    valueNode = el("span", { class: "db-summary-value db-summary-empty" }, "—");
  } else if (["sum", "avg", "median", "min", "max"].includes(result.agg) && typeof val === "number") {
    let fmt = def && def.config && def.config.number && typeof def.config.number === "object" ? def.config.number : {};
    if ((result.agg === "avg" || result.agg === "median") && fmt.decimals == null) {
      fmt = { ...fmt, decimals: Number.isInteger(val) ? 0 : 2 };
    }
    valueNode = el("span", { class: "db-summary-value" }, formatNumber(val, fmt, state.meta.regional));
  } else if (result.agg === "percent_checked" && typeof val === "number") {
    valueNode = el("span", { class: "db-summary-value" }, `${Math.round(val * 10) / 10}%`);
  } else if ((result.agg === "earliest" || result.agg === "latest") && typeof val === "string") {
    valueNode = el("span", { class: "db-summary-value" }, formatDateRegional(val, state.meta.regional));
  } else if (typeof val === "number") {
    valueNode = el("span", { class: "db-summary-value" }, formatNumber(val, { decimals: 0, thousands: true }, state.meta.regional));
  } else if (result.agg === "most_common" && ptype === "select") {
    const options = def && def.config && Array.isArray(def.config.options) ? def.config.options : [];
    valueNode = el("span", { class: "db-summary-value" }, propertyPill(String(val), optionColorMap(options)[String(val)]));
  } else {
    valueNode = el("span", { class: "db-summary-value" }, String(val));
  }
  return el("span", { class: "db-summary-content" },
    el("span", { class: "db-summary-label" }, result.shortLabel || result.label),
    valueNode,
    result.agg === "most_common" && result.count != null ? el("span", { class: "db-summary-meta" }, `(${result.count})`) : null,
  );
}

/** Save one column's summary on the active view, or database All pages. */
async function saveColumnSummary(tableId, key, agg) {
  const data = currentTableData(tableId);
  if (!data || data.locked || currentReadonly()) return;
  const st = tableViewState(tableId);
  const active = st.activeViewId ? (data.views || []).find((v) => v.id === st.activeViewId) : null;
  const next = { ...normalizeSummaries(data.summaries) };
  if (agg) next[key] = agg; else delete next[key];
  const payload = Object.keys(next).length ? next : null;
  if (active) {
    const res = await dbRequest("upsert_view", { id: active.id, name: active.name, summaries: payload });
    if (!res) return;
  } else {
    const r = await setTableViewOptions("database", tableId, { summaries: payload });
    if (!r.ok) { showToast(`Column summary failed: ${r.error}`); return; }
  }
  await reloadTable(tableId);
  rerenderMain();
}

function openColumnSummaryMenu(anchor, tableId, data, def) {
  if (columnSummaryMenuCleanup) { columnSummaryMenuCleanup(); columnSummaryMenuCleanup = null; }
  document.querySelectorAll(".column-summary-menu").forEach((n) => n.remove());
  const opts = summaryOptionsForColumn(def);
  if (!opts.length) return;
  const liveData = currentTableData(tableId) || data;
  const locked = !!liveData && (liveData.locked || currentReadonly());
  const cur = normalizeSummaries(liveData && liveData.summaries)[def.key] || "";
  const menu = el("div", { class: "page-menu column-summary-menu", role: "menu", "aria-label": `Column summary for ${def.label || def.key}` });
  const close = () => {
    document.removeEventListener("mousedown", onDown, true);
    document.removeEventListener("keydown", onKey, true);
    menu.remove();
    if (columnSummaryMenuCleanup === close) columnSummaryMenuCleanup = null;
  };
  const onDown = (e) => { if (!menu.isConnected) { close(); return; } if (e.target.closest?.(".column-summary-menu")) return; close(); };
  const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); close(); } };
  columnSummaryMenuCleanup = close;
  const item = (label, agg, icon, checked) => el("button", {
    class: `page-menu-item prop-menu-item${checked ? " checked" : ""}`,
    type: "button", role: "menuitemradio", "aria-checked": checked ? "true" : "false",
    disabled: locked ? "disabled" : null,
    onmousedown: (e) => {
      e.preventDefault(); e.stopPropagation();
      if (locked) return;
      close();
      void saveColumnSummary(tableId, def.key, agg);
    },
  },
    el("span", { class: "prop-menu-icon mi", "aria-hidden": "true" }, icon),
    el("span", { class: "prop-menu-label" }, label),
    checked ? el("span", { class: "prop-menu-check" }, "✓") : null,
  );
  menu.append(
    el("div", { class: "column-summary-head" }, `Column summary — ${def.label || def.key}`),
    item("No summary", "", "close", !cur),
    ...opts.map((o) => item(o.label, o.id, "calculate", cur === o.id)),
    el("div", { class: "column-summary-hint" }, locked ? "Read-only" : (tableViewState(tableId).activeViewId ? "Saved on this view" : "Saved on the database (All pages)")),
  );
  document.body.append(menu);
  const r = anchor.getBoundingClientRect();
  menu.style.left = `${Math.round(r.left)}px`;
  menu.style.top = `${Math.round(r.bottom + 4)}px`;
  requestAnimationFrame(() => {
    if (!menu.isConnected) return;
    const mr = menu.getBoundingClientRect();
    if (mr.right > window.innerWidth - 8) menu.style.left = `${Math.max(8, window.innerWidth - mr.width - 8)}px`;
    if (mr.bottom > window.innerHeight - 8) menu.style.top = `${Math.max(8, r.top - mr.height - 4)}px`;
  });
  setTimeout(() => {
    if (!menu.isConnected) return;
    document.addEventListener("mousedown", onDown, true);
    document.addEventListener("keydown", onKey, true);
  }, 0);
}

function renderEditableTable(tableId, data) {
  const ro = currentReadonly();
  const defs = data.column_defs || [];
  const paged = isTablePaged(data);
  const layout = data.layout === "list" ? "list" : data.layout === "board" ? "board" : data.layout === "calendar" ? "calendar" : data.layout === "dashboard" ? "dashboard" : data.layout === "timeline" ? "timeline" : "table";
  const boardMode = layout === "board";
  const columns = displayTableColumns(tableId, data);
  const rows = displayTableRows(tableId, data);
  const summaryConfig = normalizeSummaries(data.summaries);
  const summaryLocked = ro || !!data.locked;
  const rowFormatColors = (layout === "table" || layout === "list")
    ? rowFormattingColorMap(data.rows || rows, data.row_formatting, defs, { today: todayIso() })
    : new Map();
  const rowFormatFor = (row) => {
    const color = rowFormatColors.get(row.id);
    return color ? { cls: "row-formatted", style: `--row-format-bg: ${rowFormattingBackground(color)}` } : { cls: "", style: null };
  };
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
  const tempSearchQuery = String(tableViewState(tableId).tempSearch || "").trim();
  const searchActive = !!(tempSearchQuery && (layout === "table" || layout === "list"));
  const groups = groupBy ? (paged && Array.isArray(data.groups) && !searchActive ? data.groups : groupRows(rows, groupBy, defs, sorts || null)) : null;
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
      const inherited = !!(def && (def.read_only === true || def.inherited === true));
      const hs = headerSortState(tableId, data, c);
      const sorted = hs ? hs.dir : null;
      const th = el("th", { class: `th-sortable${inherited ? " col-inherited" : ""}${sorted ? " sorted" : ""}`, title: inherited ? "Inherited from the source database — read-only here" : (sorted ? `Sorted ${sorted === "asc" ? "ascending" : "descending"}` : "Column options"), "data-col-key": c, "data-col-id": def ? def.id : "", "data-inherited": inherited ? "1" : null });
      const w = columnWidth(def);
      if (w != null) th.style.width = `${w}px`;
      if (def) {
        const pt = propTypeForColumn(def);
        const tdef = PROPERTY_TYPES.find((t) => t.id === pt);
        th.append(el("span", { class: "prop-type-icon mi th-type-icon", title: tdef ? tdef.label : "" }, columnIcon(def)));
      }
      th.append(el("span", { class: "th-label" }, c));
      if (inherited) th.append(el("span", { class: "mi th-inherited-lock", title: "Inherited from source — read-only", "aria-hidden": "true" }, "lock"));
      if (sorted) th.append(el("span", { class: `th-sort-arrow${sorted === "desc" ? " desc" : ""}`, "aria-hidden": "true" }, "↑"));
      if (def && !ro && !inherited) {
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
    table.__dbRows = gridRows;
    const tbody = el("tbody", {});
    const rowCount = gridRows.length;
    let rendered = 0;
    let sentinel = null;
    const makeRow = (row) => {
      const fmt = rowFormatFor(row);
      const selectedRow = !!(state.rowSelection[tableId] && state.rowSelection[tableId].has(row.id));
      const tr = el("tr", {
        "data-row-id": row.id,
        class: `${selectedRow ? "row-selected" : ""}${fmt.cls ? ` ${fmt.cls}` : ""}`.trim(),
        style: fmt.style,
        oncontextmenu: (e) => openRowContextMenu(e, row.id, tableId),
      });
      for (const c of columns) {
        const def = columnDefByLabel(defs, c);
        if (def) tr.append(renderEditableCell(row, def, tableId));
        else tr.append(renderValue(row[c]));
      }
      if (!ro) tr.append(el("td", { class: "cell-actions" }));
      tr.append(el("td", { class: "cell-filler" }));
      return tr;
    };
    const appendUpTo = (end) => {
      const frag = document.createDocumentFragment();
      for (let i = rendered; i < end; i++) frag.append(makeRow(gridRows[i]));
      rendered = end;
      if (sentinel) sentinel.before(frag);
      else tbody.append(frag);
    };
    if (rowCount > TABLE_RENDER_CHUNK) {
      const moreBtn = el("button", { class: "small-btn db-more-rows-btn", type: "button" });
      const loadMore = () => {
        const before = rendered;
        appendUpTo(tableChunkEnd(rendered, rowCount, TABLE_RENDER_CHUNK));
        if (rendered >= rowCount) {
          if (dbRenderMoreObserver && sentinel) dbRenderMoreObserver.unobserve(sentinel);
          sentinel?.remove();
          sentinel = null;
        } else {
          moreBtn.textContent = `Show more rows (${rendered} of ${rowCount})`;
        }
        return rendered > before;
      };
      moreBtn.addEventListener("mousedown", (e) => { e.preventDefault(); e.stopPropagation(); loadMore(); });
      sentinel = el("tr", { class: "db-more-rows-row" },
        el("td", { colspan: String(columns.length + (!ro ? 1 : 0) + 1) }, moreBtn));
      tbody.append(sentinel);
      observeDbRenderMore(sentinel, loadMore);
    }
    appendUpTo(Math.min(TABLE_RENDER_CHUNK, rowCount));
    if (sentinel) sentinel.querySelector(".db-more-rows-btn").textContent = `Show more rows (${rendered} of ${rowCount})`;
    table.append(tbody);
    const summaryRow = el("tr", { class: "db-summary-row" });
    for (const c of columns) {
      const def = columnDefByLabel(defs, c);
      const opts = def ? summaryOptionsForColumn(def) : [];
      const aggId = def ? summaryConfig[def.key] || "" : "";
      const result = def && aggId ? computeColumnSummary(gridRows, def, aggId) : null;
      const hasMenu = opts.length > 0;
      const title = result
        ? `${result.label} — ${def.label || def.key} (${result.rows} row${result.rows === 1 ? "" : "s"})`
        : def ? `Column summary for ${def.label || def.key}` : "Column summary";
      const btn = hasMenu ? el("button", {
        class: `db-summary-btn${result ? " db-summary-active" : ""}`,
        type: "button",
        title: summaryLocked ? `${title} (read-only)` : `${title} — click to choose`,
        "aria-label": summaryLocked ? `${title} (read-only)` : `${title} — choose calculation`,
        "data-summary-key": def.key,
        "data-summary-agg": aggId,
        disabled: summaryLocked ? "disabled" : null,
        onmousedown: (e) => {
          e.preventDefault(); e.stopPropagation();
          if (summaryLocked) return;
          openColumnSummaryMenu(e.currentTarget, tableId, data, def);
        },
      }, result ? summaryValueNode(result, def) : el("span", { class: "mi db-summary-add", "aria-hidden": "true" }, "add")) : null;
      summaryRow.append(el("td", {
        class: `db-summary-cell${result ? " db-summary-active" : ""}${def ? "" : " db-summary-none"}`,
        "data-summary-key": def ? def.key : "",
      }, btn));
    }
    if (!ro) summaryRow.append(el("td", { class: "cell-actions db-summary-actions" }));
    summaryRow.append(el("td", { class: "cell-filler db-summary-filler" }));
    table.append(el("tfoot", { class: "db-summary-foot" }, summaryRow));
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
    const val = rowValue(row, def);
    const ptype = propTypeForColumn(def);
    if (ptype !== "button" && (val == null || val === "" || (Array.isArray(val) && val.length === 0))) return el("span", { class: "db-list-value db-list-empty" }, "—");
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
      const numNode = rollupNumericDisplayNode(val, def);
      return el("span", { class: "db-list-value" }, numNode || (rc ? formatRollupValue(val, rc).text : String(val)));
    }
    if (ptype === "formula") return el("span", { class: "db-list-value formula-text" }, formulaValueNode(val, def));
    if (ptype === "button") return el("span", { class: "db-list-value button-label-chip" }, buttonConfigFromDef(def).label);
    return el("span", { class: "db-list-value" }, typeof val === "object" ? JSON.stringify(val) : String(val));
  };
  const buildList = (listRows) => {
    if (!listRows.length) return el("div", { class: "placeholder" }, "No pages.");
    return el("div", { class: "db-list", role: "list", "data-table-id": tableId },
      ...listRows.map((row) => {
        const iconNode = renderIconEl(row.page_icon, row.page_icon_image, { className: "db-list-icon", color: row.page_icon_color })
          || defaultTypeIcon("page", "db-list-icon");
        const title = row[titleLabel] == null ? "" : String(row[titleLabel]);
        const selected = !!(state.rowSelection[tableId] && state.rowSelection[tableId].has(row.id));
        const fmt = rowFormatFor(row);
        return el("button", {
          class: `db-list-item${selected ? " row-selected" : ""}${fmt.cls ? ` ${fmt.cls}` : ""}`, type: "button", role: "listitem", "data-row-id": row.id,
          style: fmt.style,
          title: row.page ? "Open page" : title,
          onclick: () => { if (row.page) openDatabaseRow(row.page, data); },
          oncontextmenu: (e) => openRowContextMenu(e, row.id, tableId),
        },
          el("span", { class: "db-list-leading" }, iconNode, el("span", { class: "db-list-title" }, title || "Untitled")),
          ...listItems.map((it) => {
            if (it.kind === "spacer") return el("span", { class: "db-list-spacer", style: `width:${it.width}px`, "aria-hidden": "true" });
            if (it.kind === "flex") return el("span", { class: "db-list-flex", "aria-hidden": "true" });
            if (it.kind === "separator") return el("span", { class: "db-list-separator", "aria-hidden": "true" });
            const def = listDefByKey(it.key);
            return def ? el("span", { class: "db-list-prop", "data-key": it.key }, timelineValueNode(row, def)) : null;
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
        ro ? null : el("button", { class: "small-btn primary-btn", onmousedown: (e) => { e.preventDefault(); openBoardColumnsDialog(tableId, data, { layout: true }); } }, "Choose property…"));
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
        const node = timelineValueNode(row, def);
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
          if (e.button !== 0 || !row.page) return;
          if (e.target.closest?.("button, a, input, select, textarea")) return;
          openDatabaseRow(row.page, data);
        },
        oncontextmenu: (e) => openBoardCardMenu(e, row, tableId, ro2, {
          columns: visibleNames,
          current: row[baseLabel] == null || row[baseLabel] === "" ? "" : String(row[baseLabel]),
          key: boardBaseDef.key,
        }),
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
            el("span", { class: "db-board-card-title-text" }, title || "Untitled"),
          ),
          ...props,
        ),
      );
    };
    const setCardValue = async (rowId, value) => {
      if (ro2) return;
      const res = await dbRequest("set_cell", { rowId, key: boardBaseDef.key, tableId: realTableId(tableId), value: value === "" ? null : value });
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
          const res = await dbRequest("set_cell", { rowId: dragged.rowId, key: boardBaseDef.key, tableId: realTableId(tableId), value: name === "" ? null : name });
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
  // ---- Calendar layout ---------------------------------------------------
  // Month grid of the view's filtered rows: date, datetime and date-range
  // fields selected in Calendar options are placed on every covered day.
  const buildCalendar = (calRows, group = null) => {
    const dateDefs = calendarDateFields(defs);
    if (!dateDefs.length) {
      return el("div", { class: "db-calendar-empty placeholder" },
        el("div", {}, "Calendar view needs a date property — add a Date column in table view."),
      );
    }
    const selected = effectiveCalendarDates(data.calendar, defs);
    if (!selected.length) {
      return el("div", { class: "db-calendar-empty placeholder" },
        el("div", {}, "No date fields selected for this calendar."),
        ro ? null : el("button", {
          class: "small-btn primary-btn", type: "button",
          onmousedown: (e) => {
            e.preventDefault();
            openCalendarOptionsPopover(document.querySelector(".db-views-btn") || document.body, tableId, data);
          },
        }, "Calendar options…"),
      );
    }
    const stCal = tableViewState(tableId);
    const calKey = `${tableId}:${stCal.activeViewId || "all"}`;
    const today = todayIso();
    const [todayY, todayM] = (today || "2000-01-01").split("-").map(Number);
    const savedMonth = state.calendarMonth[calKey];
    const viewYM = savedMonth && Number.isFinite(savedMonth.year) && Number.isFinite(savedMonth.month)
      ? savedMonth
      : { year: todayY, month: todayM };
    const goMonth = (delta) => {
      state.calendarMonth[calKey] = shiftCalendarMonth(viewYM.year, viewYM.month, delta);
      rerenderMain();
    };
    const goToday = () => {
      state.calendarMonth[calKey] = { year: todayY, month: todayM };
      rerenderMain();
    };
    const weekStart = normalizeRegional(state.meta.regional).week_start;
    const weeks = monthGrid(viewYM.year, viewYM.month, weekStart);
    const events = buildCalendarEvents(calRows, defs, selected);
    const prevEventYM = adjacentEventMonth(events, viewYM.year, viewYM.month, -1);
    const nextEventYM = adjacentEventMonth(events, viewYM.year, viewYM.month, 1);
    const goYM = (ym) => {
      if (!ym) return;
      state.calendarMonth[calKey] = ym;
      rerenderMain();
    };
    const navBtn = (icon, title, fn, disabled = false, extraClass = "") => el("button", {
      class: `db-calendar-nav-btn mi${extraClass ? ` ${extraClass}` : ""}`, type: "button", title, "aria-label": title,
      disabled: disabled ? "disabled" : null,
      onmousedown: (e) => { e.preventDefault(); if (!disabled) fn(); },
    }, icon);
    const head = el("div", { class: "db-calendar-head" },
      el("div", { class: "db-calendar-month" },
        el("span", { class: "mi db-calendar-month-icon", "aria-hidden": "true" }, "calendar_month"),
        el("span", { class: "db-calendar-month-label" }, calendarMonthLabel(viewYM.year, viewYM.month)),
      ),
      el("div", { class: "db-calendar-nav" },
        navBtn("first_page", "Previous month with events", () => goYM(prevEventYM), !prevEventYM, "db-calendar-jump-btn db-calendar-jump-prev"),
        navBtn("chevron_left", "Previous month", () => goMonth(-1)),
        el("button", {
          class: "small-btn db-calendar-goto-btn", type: "button", title: "Go to month and year",
          onmousedown: (e) => {
            e.preventDefault();
            openCalendarGotoDialog(viewYM, (next) => goYM(next));
          },
        }, "Go to…"),
        el("button", { class: "small-btn db-calendar-today-btn", type: "button", onmousedown: (e) => { e.preventDefault(); goToday(); } }, "Today"),
        navBtn("chevron_right", "Next month", () => goMonth(1)),
        navBtn("last_page", "Next month with events", () => goYM(nextEventYM), !nextEventYM, "db-calendar-jump-btn db-calendar-jump-next"),
      ),
    );
    const weekdayRow = el("div", { class: "db-calendar-weekdays", role: "row" },
      ...calendarWeekdayLabels(weekStart).map((label) => el("div", { class: "db-calendar-weekday", role: "columnheader" }, label)));
    const calendarCardConfig = data.calendar && typeof data.calendar === "object" ? data.calendar : null;
    const cardPropertyDefs = calendarCardProperties(calendarCardConfig, defs);
    const showPropertyNames = calendarShowPropertyNames(calendarCardConfig);
    const selectedDateDefs = dateDefs.filter((d) => selected.includes(d.key));
    const canAddToDate = !ro && !data.locked && selectedDateDefs.length > 0;
    const requestCalendarAdd = (iso) => {
      if (!canAddToDate) return;
      if (selectedDateDefs.length === 1) {
        void addCalendarPage(tableId, data, iso, selectedDateDefs[0], group);
        return;
      }
      openCalendarAddPropertyDialog(tableId, data, iso, selectedDateDefs, { group });
    };
    const eventChip = (ev, iso) => {
      const before = ev.isRange && iso > ev.start;
      const after = ev.isRange && iso < ev.end;
      const cls = `db-calendar-event db-calendar-tone-${ev.fieldIndex % 6}${ev.recurring ? " db-calendar-event-recurring" : ""}${before ? " continues-before" : ""}${after ? " continues-after" : ""}`;
      const recurrenceNote = ev.recurring ? ` · repeats ${recurrenceSummary(ev.recurrence)}` : "";
      const title = `${ev.title} · ${ev.fieldLabel}${ev.time ? ` ${ev.time}` : ""}${ev.isRange ? ` (${ev.start} → ${ev.end})` : ""}${recurrenceNote}`;
      const row = ev.row && typeof ev.row === "object" ? ev.row : {};
      const props = cardPropertyDefs.map((def) => {
        const label = def.label || def.key;
        return el("span", { class: "db-calendar-event-prop", "data-key": def.key },
          showPropertyNames ? el("span", { class: "db-calendar-event-prop-name" }, label) : null,
          el("span", { class: "db-calendar-event-prop-value" }, timelineValueNode(row, def)),
        );
      });
      return el("button", {
        class: cls, type: "button", title,
        onmousedown: (e) => e.stopPropagation(),
        onclick: (e) => { e.stopPropagation(); if (ev.page) openDatabaseRow(ev.page, data); },
      },
        el("span", { class: "db-calendar-event-head" },
          ev.time ? el("span", { class: "db-calendar-event-time" }, ev.time) : null,
          ev.recurring ? el("span", { class: "db-calendar-event-recur mi", title: `Repeats ${recurrenceSummary(ev.recurrence)}`, "aria-hidden": "true" }, "repeat") : null,
          el("span", { class: "db-calendar-event-title" }, ev.title),
        ),
        showPropertyNames ? el("span", { class: "db-calendar-event-field" }, ev.fieldLabel) : null,
        ...props,
      );
    };
    const grid = el("div", { class: "db-calendar-grid", role: "grid" },
      weekdayRow,
      ...weeks.map((days, wi) => el("div", { class: "db-calendar-week", role: "row", "data-week": String(wi) },
        ...days.map((day) => {
          const dayEvents = eventsForDay(events, day.iso);
          const addBtn = canAddToDate ? el("button", {
            class: "db-calendar-day-add mi", type: "button",
            title: `Add page on ${day.iso}`, "aria-label": `Add page on ${day.iso}`,
            onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); },
            onclick: (e) => { e.preventDefault(); e.stopPropagation(); requestCalendarAdd(day.iso); },
          }, "add") : null;
          const dayEl = el("div", {
            class: `db-calendar-day${day.inMonth ? "" : " other-month"}${day.iso === today ? " today" : ""}${canAddToDate ? " can-add" : ""}`,
            role: "gridcell", "data-calendar-day": day.iso,
            onclick: canAddToDate ? (e) => {
              if (e.target.closest?.(".db-calendar-event, .db-calendar-day-add")) return;
              requestCalendarAdd(day.iso);
            } : null,
          },
            el("div", { class: "db-calendar-day-head" },
              el("span", { class: "db-calendar-day-num" }, String(day.day)),
              el("span", { class: "db-calendar-day-tools" },
                dayEvents.length ? el("span", { class: "db-calendar-day-count" }, String(dayEvents.length)) : null,
                addBtn,
              ),
            ),
            el("div", { class: "db-calendar-events" }, ...dayEvents.map((ev) => eventChip(ev, day.iso))),
          );
          return dayEl;
        }),
      )),
    );
    return el("div", { class: "db-calendar", "data-calendar-view": selected.join(",") }, head, grid);
  };
  const buildView = (viewRows, group = null) => {
    if (layout === "list") return dbScrollArea(el("div", { class: "tablewrap db-list-wrap" }, buildList(viewRows)));
    if (layout === "board") return dbScrollArea(el("div", { class: "tablewrap db-board-wrap" }, buildBoard(viewRows, group)));
    if (layout === "calendar") return dbScrollArea(el("div", { class: "tablewrap db-calendar-wrap" }, buildCalendar(viewRows, group)));
    if (layout === "dashboard") return el("div", { class: "tablewrap db-dashboard-wrap" }, renderDashboard(tableId, data, viewRows));
    if (layout === "timeline") return renderTimeline(tableId, data, viewRows);
    return dbScrollArea(el("div", { class: "tablewrap" }, buildGrid(viewRows)));
  };

  const wraps = [];
  if (layout === "dashboard") {
    wraps.push(buildView(displayRows));
  } else if (layout === "timeline") {
    const timelineGroups = groups
      ? (paged ? groups : applyGroupDisplay(groups, effectiveGroupDisplay(tableId, data)).groups)
      : null;
    const timelineRows = timelineGroups
      ? timelineGroups.filter((g) => g && g.hidden !== true).flatMap((g) => Array.isArray(g.rows) ? g.rows : [])
      : displayRows;
    wraps.push(renderTimeline(tableId, data, timelineRows, { groups: timelineGroups }));
  } else if (groups) {
    if (groups.length === 0 && !paged) {
      wraps.push(el("div", { class: "tablewrap" }, el("div", { class: "placeholder" }, "No pages.")));
    }
    const shown = paged ? { groups, hiddenCount: 0 } : applyGroupDisplay(groups, effectiveGroupDisplay(tableId, data));
    if (groups.length > 0 && shown.groups.length === 0) {
      wraps.push(el("div", { class: "placeholder db-groups-hidden" }, "All groups hidden — use Groups to show them."));
    }
    for (const g of shown.groups) {
      const fullCount = g.total_rows != null ? g.total_rows : g.rows.length;
      const countText = fullCount > g.rows.length ? `${g.rows.length} of ${fullCount} pages` : `${g.rows.length} page${g.rows.length === 1 ? "" : "s"}`;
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
  const addRow = ro ? null : renderAddRowSplit(tableId, data, rowDefaultsFields(tableId, data, {}));
  const sortBar = sortSpec && !sorts
    ? el("div", { class: "db-sort-bar" },
        el("span", { class: "db-sort-info" }, "Sorted by ", el("strong", {}, sortSpec.key), sortSpec.dir === "desc" ? " ↓" : " ↑"),
        el("button", { class: "db-sort-clear", title: "Back to the custom order (drag pages to change it)", onmousedown: (e) => { e.preventDefault(); setSort(null); } }, "↺ Custom order"),
      )
    : null;
  const viewBar = renderDbViewBar(tableId, data, addRow);
  const sel = state.rowSelection[tableId] || new Set();
  const rowIds = new Set(rows.map((r) => r.id));
  for (const id of [...sel]) if (!rowIds.has(id)) sel.delete(id);
  const selBar = !ro && (layout === "table" || layout === "list") && sel.size > 0
    ? el("div", { class: "db-sel-bar" },
        el("span", { class: "db-sel-info" }, `${sel.size} page${sel.size === 1 ? "" : "s"} selected`),
        el("button", { class: "small-btn db-bulk-properties-btn", onmousedown: (e) => { e.preventDefault(); openBulkPropertiesDialog(tableId, data); } }, "Set properties…"),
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
    displayRows.length === 0 && !groups && !paged && layout !== "dashboard" && layout !== "timeline" ? el("div", { class: "placeholder" }, searchActive ? `No pages match “${tempSearchQuery}”.` : "No pages.") : null);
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
/** Row-reference results (single ref or list) render as read-only clickable
 *  relation chips; lists show up to 8 chips plus a +N overflow marker. */
function formulaRelationNode(value) {
  const items = formulaValueItems(value);
  const nodes = [];
  const MAX = 8;
  const hidden = [];
  for (const item of items) {
    const title = item.kind === "ref" ? (item.ref.title || item.ref.id) : formatFormulaValue(item.value, null);
    if (nodes.length >= MAX) {
      hidden.push(title);
      continue;
    }
    if (item.kind === "ref") {
      const ref = item.ref;
      nodes.push(el("span", {
        class: "chip chip-link formula-ref-chip",
        title: `Open reference: ${title}`,
        onmousedown: (e) => {
          e.preventDefault();
          e.stopPropagation();
          void openRefTarget(ref.id, { kind: "row" });
        },
      }, title));
    } else {
      nodes.push(el("span", { class: "formula-ref-text" }, title));
    }
  }
  if (hidden.length) nodes.push(el("span", { class: "formula-ref-more", title: hidden.join(", ") }, `+${hidden.length}`));
  return el("span", { class: "formula-relation" }, ...nodes);
}

/** DOM node for a formula result: styled values ({$style, text}) render as a
 *  styled span (bold/italic/underline/code/strikethrough + colours /
 *  _background), relation row refs as clickable chips, everything else as
 *  plain formatted text. */
function formulaValueNode(val, def) {
  if (formulaHasRowRef(val)) return formulaRelationNode(val);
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
  if (typeof val === "string") return val;
  if (formulaHasRowRef(val)) return formulaDisplayText(val) || "—";
  if (Array.isArray(val)) return val.length ? val.map((x) => (x == null ? "" : typeof x === "object" ? (formulaRowRef(x)?.title || x.text || x.title || JSON.stringify(x)) : String(x))).join(", ") : "—";
  if (typeof val === "object") {
    const ref = formulaRowRef(val);
    if (ref) return ref.title;
    return val.text != null ? String(val.text) : val.title != null ? String(val.title) : JSON.stringify(val);
  }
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

/** Numeric rollup display node when the rollup column has a config.number
 *  format and a numeric aggregate; null for lists/empty/unformatted values. */
function rollupNumericDisplayNode(val, def) {
  const rc = rollupConfig(def);
  if (!rc || rc.aggregate === "list") return null;
  const nf = rollupNumberFormat(def);
  if (!nf) return null;
  if (val === null || val === undefined || val === "") return null;
  const n = Number(val);
  if (!Number.isFinite(n)) return null;
  return numberDisplayNode(n, nf);
}

/** Icon element for a saved view tab (material:name or emoji); a default
 *  table icon when the view has none. */
function viewIconEl(view) {
  const icon = view && view.icon ? String(view.icon) : "";
  if (icon.startsWith("material:")) return el("span", { class: "el-icon mi db-view-icon", "data-material-icon": icon.slice(9) }, icon.slice(9));
  if (icon) return el("span", { class: "db-view-icon db-view-icon-emoji" }, icon);
  const def = view && view.layout === "list" ? "format_list_bulleted" : view && view.layout === "board" ? "view_kanban" : view && view.layout === "calendar" ? "calendar_month" : view && view.layout === "dashboard" ? "dashboard" : view && view.layout === "timeline" ? "timeline" : "table_chart";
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

/** Left-side vertical tabs listing the database's views ("All pages" + saved
 *  views). Right-click (or the ⋯ on the active tab) opens the view context
 *  menu: Rename, Change icon…, Delete view. */
function renderDbViewTabs(tableId, data) {
  const st = tableViewState(tableId);
  const position = data.view_tabs_position === "top" ? "top" : "left";
  const ro = currentReadonly();
  const locked = !!data.locked || ro;
  const ro0 = currentReadonly();
  const locked0 = !!data.locked || ro0;
  const entries = viewTabItems(data, st.activeViewId);
  const tab = (entry) => {
    const view = entry.view;
    const label = entry.label;
    const active = entry.active;
    const count = entry.count;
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
  const nodes = entries.map((entry) => tab(entry));
  // Compact horizontal selector: shown by CSS only when the tab bar is
  // horizontal and the full row would overflow (syncCompactViewTabs sets
  // .is-compact after measuring). It expands into a full view list.
  const activeEntry = entries.find((entry) => entry.active) || entries[0] || { label: "All pages", count: null, view: null };
  const activeCount = data.show_view_counts !== false && activeEntry.count != null;
  const pickerBtn = el("button", {
    class: "db-view-picker-btn",
    type: "button",
    title: "Switch view",
    "aria-haspopup": "menu",
    "aria-expanded": "false",
    onclick: (e) => {
      e.preventDefault();
      e.stopPropagation();
      openViewPicker(e.currentTarget, tableId, data);
    },
  },
    viewIconEl(activeEntry.view),
    el("span", { class: "db-view-picker-label" }, activeEntry.label),
    activeCount ? el("span", { class: "db-view-picker-count" }, `(${activeEntry.count})`) : null,
    el("span", { class: "mi db-view-picker-chevron", "aria-hidden": "true" }, "expand_more"),
  );
  const picker = el("div", { class: "db-view-picker" }, pickerBtn);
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
  return el("div", { class: `db-view-tabs ${position}`, role: "tablist", "aria-label": "View list" }, picker, ...nodes, groupIndex);
}

// Compact horizontal view picker (opened from the active-view button when
// the horizontal tabs would overflow). It lists every view and keeps view
// options (rename/icon/delete) reachable from each row's ⋯ button.
let viewPicker = null;
let viewTabsResizeObserver = null;
const viewTabsObserved = new Set();
let viewTabsSyncQueued = false;

function closeViewPicker() {
  if (!viewPicker) return;
  const { trigger, close } = viewPicker;
  if (typeof close === "function") close();
  if (trigger && trigger.isConnected) trigger.setAttribute("aria-expanded", "false");
}

function openViewPicker(trigger, tableId, data) {
  if (!trigger || !trigger.isConnected) return;
  if (viewPicker && viewPicker.trigger === trigger) { closeViewPicker(); return; }
  closeViewPicker();
  const st = tableViewState(tableId);
  const entries = viewTabItems(data, st.activeViewId);
  const locked = !!(data.locked || currentReadonly());
  const menu = el("div", { class: "db-view-picker-menu", role: "menu", "aria-label": "Switch view" });
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    if (trigger.isConnected) trigger.setAttribute("aria-expanded", "false");
    menu.remove();
    document.removeEventListener("mousedown", onDoc, true);
    document.removeEventListener("keydown", onKey, true);
    window.removeEventListener("resize", close);
    window.removeEventListener("scroll", onScroll, true);
    if (viewPicker && viewPicker.menu === menu) viewPicker = null;
  };
  const onDoc = (e) => {
    if (!menu.isConnected) { close(); return; }
    if (e.target.closest?.(".db-view-picker-menu, .db-view-picker-btn, .view-menu, .view-icon-popover, .confirm-overlay")) return;
    close();
  };
  const onKey = (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
      trigger.focus?.({ preventScroll: true });
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Home" || e.key === "End") {
      const options = [...menu.querySelectorAll(".db-view-picker-option")];
      if (!options.length) return;
      e.preventDefault();
      e.stopPropagation();
      const current = options.indexOf(document.activeElement);
      let next = 0;
      if (e.key === "Home") next = 0;
      else if (e.key === "End") next = options.length - 1;
      else {
        const delta = e.key === "ArrowDown" ? 1 : -1;
        next = current < 0 ? (delta > 0 ? 0 : options.length - 1) : (current + delta + options.length) % options.length;
      }
      options[next]?.focus?.({ preventScroll: true });
    }
  };
  const onScroll = (e) => {
    if (e.target instanceof Element && e.target.closest?.(".db-view-picker-menu")) return;
    close();
  };
  const choose = async (entry) => {
    if (!entry) return;
    const wasActive = entry.active;
    close();
    if (!wasActive) await selectTableView(tableId, entry.id);
  };
  for (const entry of entries) {
    const showCount = data.show_view_counts !== false && entry.count != null;
    const optionBtn = el("button", {
      class: "db-view-picker-option",
      type: "button",
      role: "menuitemradio",
      "aria-checked": entry.active ? "true" : "false",
      title: entry.view ? `${entry.label}\nSwitch to this view` : entry.label,
      onclick: (e) => { e.preventDefault(); e.stopPropagation(); void choose(entry); },
      oncontextmenu: entry.view ? (e) => {
        e.preventDefault();
        e.stopPropagation();
        const r = e.currentTarget.getBoundingClientRect();
        close();
        openViewMenu(entry.view, r.left, r.bottom + 2, tableId, data);
      } : null,
    },
      viewIconEl(entry.view),
      el("span", { class: "db-view-picker-option-label" }, entry.label),
      showCount ? el("span", { class: "db-view-picker-count" }, `(${entry.count})`) : null,
      entry.active ? el("span", { class: "mi db-view-picker-check", "aria-hidden": "true" }, "check") : null,
    );
    menu.append(el("div", { class: `db-view-picker-item${entry.active ? " active" : ""}`, role: "none" },
      optionBtn,
      entry.view ? el("button", {
        class: "db-view-picker-dots mi",
        type: "button",
        title: "View options",
        "aria-label": "View options",
        onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); },
        onclick: (e) => {
          e.preventDefault();
          e.stopPropagation();
          const r = e.currentTarget.getBoundingClientRect();
          close();
          openViewMenu(entry.view, r.left, r.bottom + 2, tableId, data);
        },
      }, "more_horiz") : null,
    ));
  }
  if (!locked) {
    menu.append(
      el("div", { class: "menu-sep" }),
      el("button", {
        class: "db-view-picker-option db-view-picker-new",
        type: "button",
        role: "menuitem",
        onclick: (e) => { e.preventDefault(); e.stopPropagation(); close(); openNewViewDialog(tableId, data); },
      },
        el("span", { class: "mi", "aria-hidden": "true" }, "add"),
        el("span", { class: "db-view-picker-option-label" }, "New view…"),
      ),
    );
  }
  document.body.append(menu);
  trigger.setAttribute("aria-expanded", "true");
  const ar = trigger.getBoundingClientRect();
  const mr = menu.getBoundingClientRect();
  let left = ar.left;
  let top = ar.bottom + 4;
  if (left + mr.width > window.innerWidth - 8) left = Math.max(8, window.innerWidth - mr.width - 8);
  if (top + mr.height > window.innerHeight - 8) top = Math.max(8, ar.top - mr.height - 4);
  menu.style.left = `${Math.round(left)}px`;
  menu.style.top = `${Math.round(top)}px`;
  viewPicker = { trigger, menu, close };
  document.addEventListener("mousedown", onDoc, true);
  document.addEventListener("keydown", onKey, true);
  window.addEventListener("resize", close);
  window.addEventListener("scroll", onScroll, true);
  requestAnimationFrame(() => {
    if (!menu.isConnected) return;
    const activeOption = menu.querySelector(".db-view-picker-item.active .db-view-picker-option") || menu.querySelector(".db-view-picker-option");
    activeOption?.focus?.({ preventScroll: true });
  });
}

/** Measure horizontal view bars and collapse them into the compact selector
 *  when every tab/add button does not fit on one row. Vertical left tabs are
 *  left untouched. */
function syncCompactViewTabs(force = false) {
  if (typeof document === "undefined") return;
  for (const tabsEl of document.querySelectorAll(".db-view-tabs")) {
    if (!(tabsEl instanceof HTMLElement)) continue;
    const cs = getComputedStyle(tabsEl);
    const horizontal = tabsEl.classList.contains("top") || cs.flexDirection === "row";
    if (!horizontal) {
      tabsEl.classList.remove("is-compact", "db-view-tabs-measuring");
      delete tabsEl.dataset.viewTabsAvail;
      delete tabsEl.dataset.viewTabsSynced;
      if (viewPicker && viewPicker.trigger?.closest(".db-view-tabs") === tabsEl) closeViewPicker();
      continue;
    }
    const avail = tabsEl.getBoundingClientRect().width;
    if (!force && tabsEl.dataset.viewTabsSynced === "1" && tabsEl.dataset.viewTabsAvail === String(avail)) continue;
    tabsEl.dataset.viewTabsSynced = "1";
    tabsEl.dataset.viewTabsAvail = String(avail);
    const wasCompact = tabsEl.classList.contains("is-compact");
    tabsEl.classList.remove("is-compact");
    tabsEl.classList.add("db-view-tabs-measuring");
    const natural = tabsEl.getBoundingClientRect().width;
    tabsEl.classList.remove("db-view-tabs-measuring");
    const compact = shouldCollapseViewTabs({ horizontal: true, naturalWidth: natural, availableWidth: avail });
    tabsEl.classList.toggle("is-compact", compact);
    if (compact !== wasCompact) {
      const trigger = tabsEl.querySelector(".db-view-picker-btn");
      if (trigger) trigger.setAttribute("aria-expanded", compact && viewPicker && viewPicker.trigger === trigger ? "true" : "false");
    }
  }
}

function setupViewTabsResponsive() {
  if (typeof document === "undefined") return;
  const nodes = new Set(document.querySelectorAll(".db-view-tabs"));
  if (typeof ResizeObserver !== "function") { syncCompactViewTabs(true); return; }
  if (!viewTabsResizeObserver) {
    viewTabsResizeObserver = new ResizeObserver(() => syncCompactViewTabs(false));
  }
  for (const old of [...viewTabsObserved]) {
    if (!nodes.has(old)) {
      viewTabsResizeObserver.unobserve(old);
      viewTabsObserved.delete(old);
    }
  }
  for (const node of nodes) {
    if (!viewTabsObserved.has(node)) {
      viewTabsObserved.add(node);
      viewTabsResizeObserver.observe(node);
    }
  }
  syncCompactViewTabs(true);
}

function queueViewTabsResponsive() {
  // Measure synchronously after DOM insertion (layout is forced here, before
  // paint, so there is no flash of overflowing tabs) and re-check on the next
  // animation frame once any late layout/font work settles.
  setupViewTabsResponsive();
  if (viewTabsSyncQueued || typeof requestAnimationFrame !== "function") return;
  viewTabsSyncQueued = true;
  requestAnimationFrame(() => {
    viewTabsSyncQueued = false;
    setupViewTabsResponsive();
  });
}

/** "New view" dialog: name, layout (Table/List/Board + board base property),
 *  grouping and filters all in the first dialog. Sort/current group display
 *  come from the current view; the new view is created and selected. */
function openNewViewDialog(tableId, data, opts = {}) {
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
  const filterDraft = normalizeFilter(structuredClone(opts.filter || effectiveFilter(st, views)));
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
        ? `${loadedCount} of ${data.total ?? loadedCount} pages loaded`
        : `${rows.length} of ${loadedCount} loaded pages match`;
    } else {
      countEl.textContent = filterIsEmpty(filterDraft) ? `${loadedCount} pages` : `${rows.length} of ${loadedCount} pages match`;
    }
  };

  const drawLayout = () => {
    const layoutSel = el("select", { class: "form-input settings-select" },
      el("option", { value: "table" }, "Table"),
      el("option", { value: "list" }, "List"),
      el("option", { value: "board" }, "Board"),
      el("option", { value: "calendar" }, "Calendar"),
      el("option", { value: "dashboard" }, "Dashboard"),
      el("option", { value: "timeline" }, "Timeline"),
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
    if (layoutDraft === "calendar") {
      fields.push(el("div", { class: "form-hint" }, "Calendar shows the date fields chosen in View → Calendar options (date, date & time and date ranges). By default all date fields are shown."));
    }
    if (layoutDraft === "dashboard") {
      fields.push(el("div", { class: "form-hint" }, "Dashboard shows live charts and metrics of this view's rows. Choose Edit dashboard to add widgets."));
    }
    if (layoutDraft === "timeline") {
      fields.push(el("div", { class: "form-hint" }, "Timeline plots this view's rows as bars on a time axis. Choose Timeline options to pick start/end dates, zoom and colour."));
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
    s2.tempFilter = null; s2.tempSearch = ""; s2.tempSort = null; s2.tempGroupBy = null; s2.tempGroupDisplay = null;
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

/** List layout editor (per view, or the database for "All pages"): which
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
      el("div", { class: "filter-name-hint" }, locked ? "Locked — list layout is read-only" : (activeView ? "Saved on this view" : "Saved on the database (All pages)")),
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

/** Calendar layout options (per view, or the database for "All pages"):
 *  choose which date fields (date, datetime and range columns) are placed on
 *  the month grid. */
function openCalendarOptionsPopover(anchor, tableId, data) {
  document.querySelectorAll(".calendar-options-popover").forEach((n) => n.remove());
  const ro = currentReadonly();
  const locked = !!data.locked || ro;
  const defs = data.column_defs || [];
  const dateDefs = calendarDateFields(defs);
  const st = tableViewState(tableId);
  const activeView = st.activeViewId ? (data.views || []).find((v) => v.id === st.activeViewId) : null;
  let selected = new Set(effectiveCalendarDates(data.calendar, defs));
  const pop = el("div", { class: "prop-popover calendar-options-popover" });
  const close = () => { pop.remove(); document.removeEventListener("mousedown", onDoc, true); document.removeEventListener("keydown", onKey, true); };
  const onDoc = (e) => { if (!pop.isConnected) { close(); return; } if (e.target.closest?.(".calendar-options-popover, .views-calendar-settings-btn, .db-views-btn")) return; close(); };
  const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); close(); } };
  const body = el("div", { class: "calendar-options-list" });
  const save = async (next) => {
    if (locked) return;
    const dates = dateDefs.map((d) => d.key).filter((k) => next.has(k));
    const prev = [...selected];
    if (activeView) {
      const res = await dbRequest("upsert_view", { id: activeView.id, name: activeView.name, calendar: { dates } });
      if (!res) { selected = new Set(prev); redraw(); return; }
    } else {
      const r = await setTableViewOptions("database", tableId, { calendar: { dates } });
      if (!r.ok) { showToast(`Calendar options failed: ${r.error}`); selected = new Set(prev); redraw(); return; }
    }
    selected = new Set(dates);
    await loadTable(tableId);
    rerenderMain();
    redraw();
  };
  const redraw = () => {
    if (!dateDefs.length) {
      body.replaceChildren(el("div", { class: "filter-empty-hint" }, "This database has no date properties yet. Add a Date column to use the calendar."));
      return;
    }
    body.replaceChildren(...dateDefs.map((def) => {
      const cb = el("input", { type: "checkbox", checked: selected.has(def.key), disabled: locked ? "disabled" : null });
      cb.addEventListener("change", () => {
        const next = new Set(selected);
        if (cb.checked) next.add(def.key); else next.delete(def.key);
        void save(next);
      });
      const tdef = PROPERTY_TYPES.find((t) => t.id === propTypeForColumn(def));
      const dcfg = dateConfigForColumn(def);
      const fmt = dcfg.format;
      const rec = dcfg.recurrence ? ` · repeats ${recurrenceSummary(dcfg.recurrence)}` : "";
      const fmtLabel = `${fmt === "range" ? "Date range" : fmt === "datetime" ? "Date & time" : "Date"}${rec}`;
      return el("label", { class: "calendar-options-row", "data-calendar-field": def.key },
        cb,
        el("span", { class: "prop-type-icon mi calendar-options-icon", "aria-hidden": "true" }, columnIcon(def)),
        el("span", { class: "calendar-options-name" }, def.label || def.key),
        el("span", { class: "calendar-options-type" }, tdef && tdef.id === "date" ? fmtLabel : (tdef ? tdef.label : "Date")),
      );
    }));
  };
  const actions = dateDefs.length && !locked ? el("div", { class: "calendar-options-actions" },
    el("button", { class: "small-btn", type: "button", onmousedown: (e) => { e.preventDefault(); void save(new Set(dateDefs.map((d) => d.key))); } }, "All date fields"),
    el("button", { class: "small-btn", type: "button", onmousedown: (e) => { e.preventDefault(); void save(new Set()); } }, "None"),
  ) : null;
  pop.append(
    el("div", { class: "filter-pop-title" }, "Calendar options"),
    el("div", { class: "filter-name-hint" }, "Date fields shown in the calendar"),
    body,
    actions,
    el("div", { class: "filter-name-hint" }, locked ? "Locked — calendar settings are read-only" : (activeView ? "Saved on this view" : "Saved on the database (All pages)")),
  );
  redraw();
  document.body.append(pop);
  const r = anchor.getBoundingClientRect();
  pop.style.left = `${Math.round(r.left - 260)}px`;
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
}

/** Save a calendar config (date fields, card properties and property-name
 *  toggle) on the active view or, on "All pages", on the database. */
async function saveCalendarConfig(tableId, data, calendar, layout = null) {
  const st = tableViewState(tableId);
  const active = st.activeViewId ? (data.views || []).find((v) => v.id === st.activeViewId) : null;
  if (active) {
    const payload = { id: active.id, name: active.name, calendar };
    if (layout) payload.layout = layout;
    const res = await dbRequest("upsert_view", payload);
    if (!res) return false;
    await reloadTable(tableId);
    return true;
  }
  const r = await setTableViewOptions("database", tableId, { ...(layout ? { layout } : {}), calendar });
  if (!r.ok) { showToast(`Calendar setting failed: ${r.error}`); return false; }
  await reloadTable(tableId);
  return true;
}

/** Calendar card options dialog, mirroring Board "Card options": choose the
 *  properties shown on date cards (divider drag list) and whether property
 *  names/keys (and the date-field name) are shown alongside their values. */
function openCalendarCardOptionsDialog(tableId, data, opts = {}) {
  const { layout = false, onDone = null } = opts;
  const overlay = el("div", { class: "confirm-overlay" });
  const close = () => overlay.remove();
  const defs = data.column_defs || [];
  const st0 = tableViewState(tableId);
  const activeV = st0.activeViewId ? (data.views || []).find((v) => v.id === st0.activeViewId) : null;
  const cur = activeV
    ? (activeV.calendar && typeof activeV.calendar === "object" ? activeV.calendar : {})
    : (data.calendar && typeof data.calendar === "object" ? data.calendar : {});
  const propChoices = () => defs.filter((d) => d && !isTitleColumnDef(d));
  let propKeys = boardPropertyOrder(cur.properties, propChoices());
  const selectedProps = (Array.isArray(cur.properties) ? cur.properties : []).filter((k) => propChoices().some((d) => d.key === k));
  let propVisibleCount = Math.min(propKeys.length, new Set(selectedProps).size);
  const showNamesBox = el("input", { type: "checkbox", checked: cur.show_property_names !== false });

  const propsHost = el("div", { class: "board-options-props calendar-card-props columns-menu-list" });
  let dragProps = null;
  const clearPropsDrop = () => propsHost.querySelectorAll(".drag-over-top, .drag-over-bottom, .divider-drag-over").forEach((n) => n.classList.remove("drag-over-top", "drag-over-bottom", "divider-drag-over"));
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
  const dropOnPropsDivider = (e) => {
    e.preventDefault(); clearPropsDrop();
    if (!dragProps) return;
    if (dragProps.kind === "divider") {
      const r = e.currentTarget.getBoundingClientRect();
      const after = e.clientY > r.top + r.height / 2;
      dragProps = null;
      propVisibleCount = Math.max(0, Math.min(propKeys.length, propVisibleCount + (after ? 1 : -1)));
      drawProps();
      return;
    }
    const from = dragProps.from;
    dragProps = null;
    const wasVisible = from < propVisibleCount;
    const order = propKeys.slice();
    const [moved] = order.splice(from, 1);
    let nextVc = propVisibleCount;
    if (wasVisible) { nextVc = Math.max(0, propVisibleCount - 1); order.splice(nextVc, 0, moved); }
    else { order.splice(propVisibleCount, 0, moved); nextVc = Math.min(order.length, propVisibleCount + 1); }
    propKeys = order; propVisibleCount = nextVc;
    drawProps();
  };
  const propsDivider = (visibleCount, total) => dividerRowEl(visibleCount, total, "board-options-divider props-divider", false,
    (e) => { dragProps = { kind: "divider" }; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", "divider"); },
    dropOnPropsDivider,
    () => { dragProps = null; clearPropsDrop(); });

  const drawProps = () => {
    const rows = [];
    const choicesNow = propChoices();
    propKeys.forEach((key, idx) => {
      if (idx === propVisibleCount) rows.push(propsDivider(propVisibleCount, propKeys.length));
      const d = choicesNow.find((x) => x.key === key);
      if (!d) return;
      rows.push(el("div", {
        class: `columns-menu-item menu-row board-options-row ${idx < propVisibleCount ? "visible" : "hidden"} board-options-prop-row`,
        draggable: "true",
        ondragstart: (e) => { dragProps = { kind: "item", from: idx }; e.currentTarget.classList.add("dragging"); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", key); },
        ondragend: (e) => { e.currentTarget.classList.remove("dragging"); dragProps = null; clearPropsDrop(); },
        ondragover: (e) => { if (!dragProps || dragProps.kind !== "item" || dragProps.from === idx) return; e.preventDefault(); clearPropsDrop(); const r = e.currentTarget.getBoundingClientRect(); e.currentTarget.classList.add(e.clientY > r.top + r.height / 2 ? "drag-over-bottom" : "drag-over-top"); },
        ondragleave: (e) => e.currentTarget.classList.remove("drag-over-top", "drag-over-bottom"),
        ondrop: (e) => dropPropsRow(e, idx),
      },
        el("span", { class: "columns-menu-handle mi", title: "Drag to reorder / show / hide" }, "drag_indicator"),
        el("span", { class: "prop-menu-icon mi" }, columnIcon(d)),
        el("span", { class: "prop-menu-label" }, d.label || d.key),
      ));
    });
    if (propVisibleCount >= propKeys.length) rows.push(propsDivider(propVisibleCount, propKeys.length));
    if (!propKeys.length) rows.push(el("div", { class: "filter-empty-hint" }, "No properties to show"));
    propsHost.replaceChildren(...rows);
  };
  drawProps();

  const backToViewMenu = () => {
    close();
    const btn = document.querySelector(".db-views-btn");
    if (btn) openViewsSettingsPopover(btn, tableId, currentTableData(tableId) || data);
  };
  const save = async () => {
    const calendar = {
      ...cur,
      properties: propKeys.slice(0, propVisibleCount),
      show_property_names: showNamesBox.checked,
    };
    close();
    const ok = await saveCalendarConfig(tableId, data, calendar, layout ? "calendar" : null);
    if (ok && onDone) await onDone();
  };

  overlay.append(el("div", { class: "confirm-dialog board-cards-dialog calendar-card-options-dialog" },
    el("h3", {}, "Card options"),
    el("div", { class: "form-hint" }, "Choose which properties are shown on date cards. Date fields used as calendar events are configured in Calendar options."),
    el("label", { class: "form-check-row" }, showNamesBox, el("span", {}, "Show property names (keys) as well as values, including the date field name on each card")),
    el("div", { class: "form-label" }, "Visible properties (above the line: shown · below: hidden)"),
    propsHost,
    el("div", { class: "form-actions" },
      el("button", { class: "small-btn", onclick: backToViewMenu }, "Back"),
      el("button", { class: "small-btn", onclick: close }, "Cancel"),
      el("button", { class: "small-btn primary", onclick: save }, "Save"),
    ),
  ));
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(); });
  overlay.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); close(); } });
  document.body.append(overlay);
}

/** Save a board config on the active view (upsert_view) or on the database
 *  ("All pages", set_view_options). Optionally also sets the layout. */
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

/** Card options dialog for board views: card size, cover image, colored
 *  cards and visible card properties (divider drag list). The base Select
 *  property and board column visibility/order live in Column options. */
function openBoardCardsDialog(tableId, data, opts = {}) {
  const { layout = false, onDone = null } = opts;
  const overlay = el("div", { class: "confirm-overlay" });
  const close = () => overlay.remove();
  const defs = data.column_defs || [];
  const st0 = tableViewState(tableId);
  const activeV = st0.activeViewId ? (data.views || []).find((v) => v.id === st0.activeViewId) : null;
  const cur = activeV
    ? (activeV.board && typeof activeV.board === "object" ? activeV.board : {})
    : (data.board && typeof data.board === "object" ? data.board : {});
  const sizeSel = el("select", { class: "form-input" },
    ...[["small", "Small"], ["medium", "Medium (default)"], ["large", "Large"]].map(([v, l]) => el("option", { value: v, selected: (cur.card_size || "medium") === v }, l)));
  const coverBox = el("input", { type: "checkbox", checked: cur.show_cover === true });
  const coloredBox = el("input", { type: "checkbox", checked: cur.colored_cards === true });
  const propChoices = () => defs.filter((d) => d && d.key !== cur.by && !isTitleColumnDef(d));
  let propKeys = boardPropertyOrder(cur.properties, propChoices());
  const selectedProps = (Array.isArray(cur.properties) ? cur.properties : []).filter((k) => propChoices().some((d) => d.key === k));
  let propVisibleCount = Math.min(propKeys.length, new Set(selectedProps).size);

  const propsHost = el("div", { class: "board-options-props columns-menu-list" });
  let dragProps = null; // { kind:"item", from } | { kind:"divider", index }
  const clearPropsDrop = () => propsHost.querySelectorAll(".drag-over-top, .drag-over-bottom, .divider-drag-over").forEach((n) => n.classList.remove("drag-over-top", "drag-over-bottom", "divider-drag-over"));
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
  const dropOnPropsDivider = (e) => {
    e.preventDefault(); clearPropsDrop();
    if (!dragProps) return;
    if (dragProps.kind === "divider") {
      const r = e.currentTarget.getBoundingClientRect();
      const after = e.clientY > r.top + r.height / 2;
      dragProps = null;
      propVisibleCount = Math.max(0, Math.min(propKeys.length, propVisibleCount + (after ? 1 : -1)));
      drawProps();
      return;
    }
    const from = dragProps.from;
    dragProps = null;
    const wasVisible = from < propVisibleCount;
    const order = propKeys.slice();
    const [moved] = order.splice(from, 1);
    let nextVc = propVisibleCount;
    if (wasVisible) { nextVc = Math.max(0, propVisibleCount - 1); order.splice(nextVc, 0, moved); }
    else { order.splice(propVisibleCount, 0, moved); nextVc = Math.min(order.length, propVisibleCount + 1); }
    propKeys = order; propVisibleCount = nextVc;
    drawProps();
  };
  const propsDivider = (visibleCount, total) => dividerRowEl(visibleCount, total, "board-options-divider props-divider", false,
    (e) => { dragProps = { kind: "divider" }; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", "divider"); },
    dropOnPropsDivider,
    () => { dragProps = null; clearPropsDrop(); });

  const drawProps = () => {
    const rows = [];
    const choicesNow = propChoices();
    propKeys.forEach((key, idx) => {
      if (idx === propVisibleCount) rows.push(propsDivider(propVisibleCount, propKeys.length));
      const d = choicesNow.find((x) => x.key === key);
      if (!d) return;
      rows.push(el("div", {
        class: `columns-menu-item menu-row board-options-row ${idx < propVisibleCount ? "visible" : "hidden"} board-options-prop-row`,
        draggable: "true",
        ondragstart: (e) => { dragProps = { kind: "item", from: idx }; e.currentTarget.classList.add("dragging"); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", key); },
        ondragend: (e) => { e.currentTarget.classList.remove("dragging"); dragProps = null; clearPropsDrop(); },
        ondragover: (e) => { if (!dragProps || dragProps.kind !== "item" || dragProps.from === idx) return; e.preventDefault(); clearPropsDrop(); const r = e.currentTarget.getBoundingClientRect(); e.currentTarget.classList.add(e.clientY > r.top + r.height / 2 ? "drag-over-bottom" : "drag-over-top"); },
        ondragleave: (e) => e.currentTarget.classList.remove("drag-over-top", "drag-over-bottom"),
        ondrop: (e) => dropPropsRow(e, idx),
      },
        el("span", { class: "columns-menu-handle mi", title: "Drag to reorder / show / hide" }, "drag_indicator"),
        el("span", { class: "prop-menu-icon mi" }, columnIcon(d)),
        el("span", { class: "prop-menu-label" }, d.label || d.key),
      ));
    });
    if (propVisibleCount >= propKeys.length) rows.push(propsDivider(propVisibleCount, propKeys.length));
    if (!propKeys.length) rows.push(el("div", { class: "filter-empty-hint" }, "No properties to show"));
    propsHost.replaceChildren(...rows);
  };
  drawProps();

  const backToViewMenu = () => {
    close();
    const btn = document.querySelector(".db-views-btn");
    if (btn) openViewsSettingsPopover(btn, tableId, currentTableData(tableId) || data);
  };
  const save = async () => {
    const board = {
      ...cur,
      card_size: sizeSel.value,
      properties: propKeys.slice(0, propVisibleCount),
      show_cover: coverBox.checked,
      colored_cards: coloredBox.checked,
    };
    close();
    const ok = await saveBoardConfig(tableId, data, board, layout ? "board" : null);
    if (ok && onDone) await onDone();
  };

  overlay.append(el("div", { class: "confirm-dialog board-cards-dialog" },
    el("h3", {}, "Card options"),
    el("div", { class: "form-hint" }, "Choose card size, cover and the properties shown on cards. The base property and board columns are in Column options."),
    el("label", { class: "form-label" }, "Card size", sizeSel),
    el("label", { class: "form-check-row" }, coverBox, el("span", {}, "Show the page cover image on top of cards")),
    el("label", { class: "form-check-row" }, coloredBox, el("span", {}, "Use colored cards (tint each card by its Select option color)")),
    el("div", { class: "form-label" }, "Visible properties (above the line: shown · below: hidden)"),
    propsHost,
    el("div", { class: "form-actions" },
      el("button", { class: "small-btn", onclick: backToViewMenu }, "Back"),
      el("button", { class: "small-btn", onclick: close }, "Cancel"),
      el("button", { class: "small-btn primary", onclick: save }, "Save"),
    ),
  ));
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(); });
  overlay.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); close(); } });
  document.body.append(overlay);
}

/** Column options dialog for board views: the base Select property and the
 *  visibility/order of its option columns. Drag rows across the divider line
 *  to show/hide. */
function openBoardColumnsDialog(tableId, data, opts = {}) {
  const { layout = false, onDone = null } = opts;
  const overlay = el("div", { class: "confirm-overlay" });
  const close = () => overlay.remove();
  const defs = data.column_defs || [];
  const st0 = tableViewState(tableId);
  const activeV = st0.activeViewId ? (data.views || []).find((v) => v.id === st0.activeViewId) : null;
  const cur = activeV
    ? (activeV.board && typeof activeV.board === "object" ? activeV.board : {})
    : (data.board && typeof data.board === "object" ? data.board : {});
  const choices = boardBaseColumns(defs);
  const baseSel = el("select", { class: "form-input" },
    ...choices.map((d) => el("option", { value: d.key, selected: cur.by === d.key }, d.label || d.key)));
  if (cur.by && !choices.some((d) => d.key === cur.by)) {
    baseSel.append(el("option", { value: "" }, "Choose a Select property…"));
    baseSel.value = "";
  } else if (!cur.by) {
    baseSel.value = choices[0]?.key || "";
  }
  const errorEl = el("div", { class: "form-warning", role: "alert" });
  const columnNamesFor = (byKey) => {
    const base = defs.find((d) => d.key === byKey && propTypeForColumn(d) === "select" && !isTitleColumnDef(d));
    const optsList = base && base.config && Array.isArray(base.config.options) ? base.config.options : [];
    const used = [];
    for (const r of (currentTableData(tableId)?.rows || [])) {
      const v = base ? r[base.label || base.key] : null;
      const n = v == null || v === "" ? "" : String(v);
      if (n && !optsList.some((o) => String(o.name) === n) && !used.includes(n)) used.push(n);
    }
    const names = [...optsList.map((o) => String(o.name)), ...used];
    names.push("");
    return names.filter((n, i) => names.indexOf(n) === i);
  };
  const applyColumnState = (names, order, hidden) => {
    const ordered = [...order.filter((n) => names.includes(n)), ...names.filter((n) => !order.includes(n))];
    colOrder = [...ordered.filter((n) => !hidden.has(n)), ...ordered.filter((n) => hidden.has(n))];
    colVisibleCount = ordered.filter((n) => !hidden.has(n)).length;
  };
  const hiddenSet = new Set(Array.isArray(cur.hidden_options) ? cur.hidden_options.map(String) : []);
  const savedOrder = Array.isArray(cur.order) ? cur.order.map(String) : [];
  let colOrder = [];
  let colVisibleCount = 0;
  applyColumnState(columnNamesFor(baseSel.value), savedOrder, hiddenSet);

  const colsHost = el("div", { class: "board-options-cols columns-menu-list" });
  let dragCols = null;
  const clearColsDrop = () => colsHost.querySelectorAll(".drag-over-top, .drag-over-bottom, .divider-drag-over").forEach((n) => n.classList.remove("drag-over-top", "drag-over-bottom", "divider-drag-over"));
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
  const dropOnColsDivider = (e) => {
    e.preventDefault(); clearColsDrop();
    if (!dragCols) return;
    if (dragCols.kind === "divider") {
      const r = e.currentTarget.getBoundingClientRect();
      const after = e.clientY > r.top + r.height / 2;
      dragCols = null;
      colVisibleCount = Math.max(0, Math.min(colOrder.length, colVisibleCount + (after ? 1 : -1)));
      drawCols();
      return;
    }
    const from = dragCols.from;
    dragCols = null;
    const wasVisible = from < colVisibleCount;
    const order = colOrder.slice();
    const [moved] = order.splice(from, 1);
    let nextVc = colVisibleCount;
    if (wasVisible) { nextVc = Math.max(0, colVisibleCount - 1); order.splice(nextVc, 0, moved); }
    else { order.splice(colVisibleCount, 0, moved); nextVc = Math.min(order.length, colVisibleCount + 1); }
    colOrder = order; colVisibleCount = nextVc;
    drawCols();
  };
  const colsDivider = (visibleCount, total) => dividerRowEl(visibleCount, total, "board-options-divider cols-divider", false,
    (e) => { dragCols = { kind: "divider" }; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", "divider"); },
    dropOnColsDivider,
    () => { dragCols = null; clearColsDrop(); });

  const drawCols = () => {
    const rows = [];
    colOrder.forEach((name, idx) => {
      if (idx === colVisibleCount) rows.push(colsDivider(colVisibleCount, colOrder.length));
      const label = name === "" ? "No value" : name;
      rows.push(el("div", {
        class: `columns-menu-item menu-row board-options-row ${idx < colVisibleCount ? "visible" : "hidden"} board-options-col-row`,
        draggable: "true",
        ondragstart: (e) => { dragCols = { kind: "item", from: idx }; e.currentTarget.classList.add("dragging"); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", name); },
        ondragend: (e) => { e.currentTarget.classList.remove("dragging"); dragCols = null; clearColsDrop(); },
        ondragover: (e) => { if (!dragCols || dragCols.kind !== "item" || dragCols.from === idx) return; e.preventDefault(); clearColsDrop(); const r = e.currentTarget.getBoundingClientRect(); e.currentTarget.classList.add(e.clientY > r.top + r.height / 2 ? "drag-over-bottom" : "drag-over-top"); },
        ondragleave: (e) => e.currentTarget.classList.remove("drag-over-top", "drag-over-bottom"),
        ondrop: (e) => dropColsRow(e, idx),
      },
        el("span", { class: "columns-menu-handle mi", title: "Drag to reorder / show / hide" }, "drag_indicator"),
        el("span", { class: "prop-menu-label" }, label),
      ));
    });
    if (colVisibleCount >= colOrder.length) rows.push(colsDivider(colVisibleCount, colOrder.length));
    if (!colOrder.length) rows.push(el("div", { class: "filter-empty-hint" }, "No columns"));
    colsHost.replaceChildren(...rows);
  };
  baseSel.addEventListener("change", () => {
    applyColumnState(columnNamesFor(baseSel.value), [], new Set());
    drawCols();
    errorEl.textContent = "";
  });
  drawCols();

  const backToViewMenu = () => {
    close();
    const btn = document.querySelector(".db-views-btn");
    if (btn) openViewsSettingsPopover(btn, tableId, currentTableData(tableId) || data);
  };
  const save = async () => {
    errorEl.textContent = "";
    const by = baseSel.value;
    if (!by) {
      errorEl.textContent = choices.length ? "Pick a Select property." : "Add a Select property to the database first — a board is based on a single-select property.";
      return;
    }
    const board = { ...cur, by, hidden_options: colOrder.slice(colVisibleCount), order: colOrder };
    if (Array.isArray(cur.properties)) board.properties = cur.properties.filter((k) => k !== by);
    close();
    const ok = await saveBoardConfig(tableId, data, board, layout ? "board" : null);
    if (ok && onDone) await onDone();
  };

  overlay.append(el("div", { class: "confirm-dialog board-columns-dialog" },
    el("h3", {}, "Column options"),
    el("div", { class: "form-hint" }, "Choose the base Select property and drag columns to reorder or hide them: above the line is visible, below is hidden."),
    choices.length
      ? el("label", { class: "form-label" }, "Base on", baseSel)
      : el("div", { class: "form-hint" }, "This database has no Select property yet. Add one (e.g. Stage or Status) and choose its options first."),
    choices.length ? colsHost : null,
    errorEl,
    el("div", { class: "form-actions" },
      el("button", { class: "small-btn", onclick: backToViewMenu }, "Back"),
      el("button", { class: "small-btn", onclick: close }, "Cancel"),
      choices.length ? el("button", { class: "small-btn primary", onclick: save }, "Save") : null,
    ),
  ));
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(); });
  overlay.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); close(); } });
  document.body.append(overlay);
}

/** View popover: per-view layout, layout-specific options and page opening.
 *  Database-wide view-list options live in the database menu's Layout submenu. */
function openViewsSettingsPopover(anchor, tableId, data) {
  document.querySelectorAll(".views-settings-popover").forEach((n) => n.remove());
  let currentData = data;
  const initialViewState = tableViewState(tableId);
  const initialActiveView = initialViewState.activeViewId
    ? (data.views || []).find((v) => v.id === initialViewState.activeViewId)
    : null;
  let draftSorts = structuredClone(initialViewState.tempSort || (initialActiveView && initialActiveView.sort) || []);
  let draftGroupBy = normalizeGroupBy(initialViewState.tempGroupBy || (initialActiveView && initialActiveView.group_by) || null);
  const cleanDraftSorts = () => draftSorts
    .filter((s) => s.field && s.field.trim())
    .map((s) => ({ field: s.field, direction: s.direction === "desc" ? "desc" : "asc" }));
  const pop = el("div", { class: "prop-popover views-settings-popover" });
  const viewButton = () => document.querySelector(".db-views-btn") || anchor;
  const setButtonOpen = (on) => {
    const btn = viewButton();
    if (btn && btn.classList) btn.classList.toggle("open", on);
  };
  setButtonOpen(true);
  const close = () => { pop.remove(); setButtonOpen(false); document.removeEventListener("mousedown", onDoc, true); document.removeEventListener("keydown", onKey, true); };
  const onDoc = (e) => { if (!pop.isConnected) { close(); return; } if (e.target.closest?.(".views-settings-popover, .db-views-btn")) return; close(); };
  const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); close(); } };
  const positionPop = () => {
    const r = viewButton().getBoundingClientRect();
    pop.style.left = `${Math.round(r.left)}px`;
    pop.style.top = `${Math.round(r.bottom + 4)}px`;
    requestAnimationFrame(() => {
      if (!pop.isConnected) return;
      const pr = pop.getBoundingClientRect();
      if (pr.right > window.innerWidth - 8) pop.style.left = `${Math.max(8, window.innerWidth - pr.width - 8)}px`;
      if (pr.bottom > window.innerHeight - 8) pop.style.top = `${Math.max(8, r.top - pr.height - 4)}px`;
    });
  };
  const saveDatabaseOptions = async (patch) => {
    const r = await setTableViewOptions("database", tableId, patch);
    if (!r.ok) { showToast(`View list setting failed: ${r.error}`); return false; }
    const targetData = currentTableData(tableId);
    if (targetData) {
      targetData.view = r.result;
      if (r.result.open_mode !== undefined) targetData.open_mode = r.result.open_mode;
    }
    return true;
  };
  const persistViewQuery = async (patch) => {
    const d = currentData;
    if (!!d.locked || currentReadonly()) return false;
    const st = tableViewState(tableId);
    const active = st.activeViewId ? (d.views || []).find((v) => v.id === st.activeViewId) : null;
    if (active) {
      const res = await dbRequest("upsert_view", { id: active.id, name: active.name, ...patch });
      if (!res) return false;
      st.tempSort = null;
      st.tempGroupBy = null;
    } else {
      if (Object.prototype.hasOwnProperty.call(patch, "sort")) st.tempSort = patch.sort;
      if (Object.prototype.hasOwnProperty.call(patch, "group_by")) st.tempGroupBy = patch.group_by;
    }
    delete state.tablePage[tableId];
    await reloadTable(tableId);
    currentData = currentTableData(tableId) || currentData;
    redraw();
    positionPop();
    setButtonOpen(true);
    return true;
  };
  const renderViewSorts = () => {
    const defs = (currentData.column_defs || []).slice();
    const locked = !!currentData.locked || currentReadonly();
    const rows = draftSorts.map((s, i) => {
      const colSel = el("select", { class: "filter-field", disabled: locked ? "disabled" : null },
        el("option", { value: "" }, "Choose column"),
        ...defs.map((d) => el("option", { value: d.key }, d.label || d.key)),
      );
      colSel.value = s.field || "";
      if (s.field && !defs.some((d) => d.key === s.field)) {
        colSel.append(el("option", { value: s.field }, `Missing column (${s.field})`));
        colSel.value = s.field;
      }
      const dirSel = el("select", { class: "filter-op", disabled: locked ? "disabled" : null },
        el("option", { value: "asc" }, "Ascending"),
        el("option", { value: "desc" }, "Descending"),
      );
      dirSel.value = s.direction === "desc" ? "desc" : "asc";
      const saveSort = () => {
        const list = cleanDraftSorts();
        void persistViewQuery({ sort: list.length ? list : null });
      };
      colSel.addEventListener("change", () => { s.field = colSel.value; saveSort(); });
      dirSel.addEventListener("change", () => { s.direction = dirSel.value; saveSort(); });
      return el("div", { class: "filter-rule" }, colSel, dirSel,
        el("button", { class: "filter-remove mi", type: "button", title: "Move up", disabled: locked || i === 0 ? "disabled" : null, onmousedown: (e) => {
          e.preventDefault();
          if (locked || i === 0) return;
          const [x] = draftSorts.splice(i, 1);
          draftSorts.splice(i - 1, 0, x);
          saveSort();
        } }, "arrow_upward"),
        el("button", { class: "filter-remove mi", type: "button", title: "Remove sort", disabled: locked ? "disabled" : null, onmousedown: (e) => {
          e.preventDefault();
          if (locked) return;
          draftSorts.splice(i, 1);
          saveSort();
        } }, "close"),
      );
    });
    return el("div", { class: "filter-settings-sec" },
      ...rows,
      rows.length === 0 ? el("div", { class: "filter-empty-hint" }, "No sort — custom page order.") : null,
      el("div", { class: "filter-settings-actions" },
        el("button", { class: "small-btn", type: "button", disabled: locked ? "disabled" : null, onmousedown: (e) => {
          e.preventDefault();
          if (locked) return;
          draftSorts.push({ field: defs[0]?.key || "", direction: "asc" });
          const list = cleanDraftSorts();
          void persistViewQuery({ sort: list.length ? list : null });
        } }, "+ Sort column"),
      ),
    );
  };
  const renderViewGroupBy = () => {
    const defs = (currentData.column_defs || []).slice();
    const locked = !!currentData.locked || currentReadonly();
    const fieldSel = el("select", { class: "filter-field", disabled: locked ? "disabled" : null },
      el("option", { value: "" }, "No grouping"),
      ...defs.map((d) => el("option", { value: d.key }, d.label || d.key)),
    );
    fieldSel.value = draftGroupBy ? draftGroupBy.field : "";
    const def = draftGroupBy ? defs.find((d) => d.key === draftGroupBy.field) || null : null;
    const pt = def ? propTypeForColumn(def) : "";
    fieldSel.addEventListener("change", () => {
      const key = fieldSel.value;
      if (!key) draftGroupBy = null;
      else {
        const d = defs.find((x) => x.key === key);
        const t = d ? propTypeForColumn(d) : "";
        const dateDefault = t === "date" || t === "created_time" || t === "last_edited_time" ? "day" : null;
        draftGroupBy = { field: key, date: dateDefault, number: t === "number" ? { mode: "distinct" } : null };
      }
      void persistViewQuery({ group_by: draftGroupBy ? structuredClone(draftGroupBy) : null });
    });
    const extras = [];
    if (draftGroupBy && pt === "number") {
      const modeSel = el("select", { class: "filter-op", title: "Number grouping", disabled: locked ? "disabled" : null },
        el("option", { value: "distinct" }, "Each number"),
        el("option", { value: "range" }, "Range of"),
      );
      modeSel.value = draftGroupBy.number && draftGroupBy.number.mode === "range" ? "range" : "distinct";
      extras.push(el("span", { class: "filter-inline-label" }, "Numbers:"), modeSel);
      if (modeSel.value === "range") {
        const intervalInp = el("input", { class: "filter-value", type: "number", min: "1", step: "any", value: String(draftGroupBy.number?.interval ?? 10), title: "Range size", disabled: locked ? "disabled" : null });
        intervalInp.addEventListener("change", () => {
          const n = Number(intervalInp.value);
          draftGroupBy = { field: draftGroupBy.field, date: null, number: { mode: "range", interval: Number.isFinite(n) && n > 0 ? n : 10 } };
          void persistViewQuery({ group_by: structuredClone(draftGroupBy) });
        });
        extras.push(intervalInp);
      }
      modeSel.addEventListener("change", () => {
        if (modeSel.value === "range") draftGroupBy = { field: draftGroupBy.field, date: null, number: { mode: "range", interval: draftGroupBy.number?.interval || 10 } };
        else draftGroupBy = { field: draftGroupBy.field, date: null, number: { mode: "distinct" } };
        void persistViewQuery({ group_by: draftGroupBy ? structuredClone(draftGroupBy) : null });
      });
    }
    if (draftGroupBy && draftGroupBy.date) {
      const dateSel = el("select", { class: "filter-op", title: "Date bucket", disabled: locked ? "disabled" : null },
        ...DATE_BUCKETS.map((b) => el("option", { value: b.id }, b.label)),
      );
      dateSel.value = draftGroupBy.date;
      dateSel.addEventListener("change", () => {
        draftGroupBy = { ...draftGroupBy, date: dateSel.value };
        void persistViewQuery({ group_by: structuredClone(draftGroupBy) });
      });
      extras.push(el("span", { class: "filter-inline-label" }, "By:"), dateSel);
    }
    return el("div", { class: "filter-settings-sec" },
      el("div", { class: "filter-rule" }, fieldSel, ...extras),
      el("div", { class: "filter-empty-hint" }, "One sub-table per distinct value, with the value as the headline."),
    );
  };
  const redraw = () => {
    const d = currentData;
    const locked = !!d.locked || currentReadonly();
    const optBtn = (label, active, fn, icon = "") => el("button", {
      class: `views-settings-opt${active ? " on" : ""}`, type: "button", disabled: locked ? "disabled" : null, title: label,
      onmousedown: (e) => { e.preventDefault(); fn(); },
    }, icon ? el("span", { class: "mi views-opt-icon", "aria-hidden": "true" }, icon) : null, label);
    // Layout is part of the view: a saved view's layout is saved on the view
    // (upsert_view); the "All pages" tab's layout lives on the database.
    const st = tableViewState(tableId);
    const activeView = st.activeViewId ? (d.views || []).find((v) => v.id === st.activeViewId) : null;
    const layoutNow = normalizeViewLayout(d.layout);
    const setLayout = async (layout) => {
      if (locked || layout === layoutNow) return;
      if (activeView) {
        const res = await dbRequest("upsert_view", { id: activeView.id, name: activeView.name, layout });
        if (!res) return;
      } else if (!(await saveDatabaseOptions({ layout }))) {
        return;
      }
      await reloadTable(tableId);
      currentData = currentTableData(tableId) || currentData;
      redraw();
      positionPop();
      setButtonOpen(true);
    };
    const setBoardLayout = () => {
      if (locked) return;
      // An active saved view may have its own board config; the database's
      // (All pages) board config doesn't count for a different view.
      const ownBoard = activeView ? (activeView.board && typeof activeView.board === "object" ? activeView.board : null) : (d.board && typeof d.board === "object" ? d.board : null);
      const hasBase = !!(ownBoard && ownBoard.by);
      if (!hasBase) { close(); openBoardColumnsDialog(tableId, currentData, { layout: true }); return; }
      setLayout("board");
    };
    const openModeNow = resolveOpenMode(d.open_mode, layoutNow);
    const setOpenMode = async (mode) => {
      if (locked) return;
      if (activeView) {
        const res = await dbRequest("upsert_view", { id: activeView.id, name: activeView.name, open_mode: mode });
        if (!res) return;
      } else if (!(await saveDatabaseOptions({ open_mode: mode }))) {
        return;
      }
      close();
      await reloadTable(tableId);
    };
    const columnSettingsBtn = layoutNow === "table"
      ? el("button", {
          class: "views-settings-opt views-table-columns-btn", type: "button", disabled: locked ? "disabled" : null,
          title: "Table column visibility and order",
          onmousedown: (e) => {
            e.preventDefault();
            if (locked) return;
            const rect = e.currentTarget.getBoundingClientRect();
            close();
            openColumnsVisibilityMenu({ getBoundingClientRect: () => rect }, tableId, d);
          },
        }, el("span", { class: "mi views-opt-icon", "aria-hidden": "true" }, "view_column"), "Column settings")
      : null;
    const listSettingsBtn = layoutNow === "list"
      ? el("button", {
          class: "views-settings-opt views-list-settings-btn", type: "button", disabled: locked ? "disabled" : null,
          title: "List options: visible properties, spacers and separators",
          onmousedown: (e) => {
            e.preventDefault();
            if (locked) return;
            close();
            const a = document.querySelector(".db-views-btn");
            openListLayoutPopover(a || anchor, tableId, d);
          },
        }, el("span", { class: "mi views-opt-icon", "aria-hidden": "true" }, "tune"), "List options")
      : null;
    const calendarSettingsBtn = layoutNow === "calendar"
      ? el("button", {
          class: "views-settings-opt views-calendar-settings-btn", type: "button", disabled: locked ? "disabled" : null,
          title: "Calendar options: choose which date fields appear in the calendar",
          onmousedown: (e) => {
            e.preventDefault();
            if (locked) return;
            const a = document.querySelector(".db-views-btn");
            close();
            openCalendarOptionsPopover(a || anchor, tableId, d);
          },
        }, el("span", { class: "mi views-opt-icon", "aria-hidden": "true" }, "event"), "Calendar options")
      : null;
    const calendarCardSettingsBtn = layoutNow === "calendar"
      ? el("button", {
          class: "views-settings-opt views-calendar-card-settings-btn", type: "button", disabled: locked ? "disabled" : null,
          title: "Card options: properties shown on date cards and property-name display",
          onmousedown: (e) => { e.preventDefault(); if (locked) return; close(); openCalendarCardOptionsDialog(tableId, d); },
        }, el("span", { class: "mi views-opt-icon", "aria-hidden": "true" }, "cards"), "Card options")
      : null;
    const dashboardSettingsBtns = layoutNow === "dashboard"
      ? [
          el("button", {
            class: "views-settings-opt views-dashboard-edit-btn", type: "button", disabled: locked ? "disabled" : null,
            title: "Edit dashboard widgets",
            onmousedown: (e) => {
              e.preventDefault();
              if (locked) return;
              state.dashboardEdit[dashboardEditScope(tableId, d)] = true;
              close();
              rerenderMain();
            },
          }, el("span", { class: "mi views-opt-icon", "aria-hidden": "true" }, "dashboard"), "Edit dashboard"),
          el("button", {
            class: "views-settings-opt views-dashboard-add-chart-btn", type: "button", disabled: locked ? "disabled" : null,
            title: "Add a chart widget",
            onmousedown: (e) => {
              e.preventDefault();
              if (locked) return;
              close();
              const widget = createChartWidget();
              openDashboardWidgetDialog(tableId, d, {
                widget, isNew: true,
                onSave: async (nextWidget) => {
                  const cur = normalizeDashboardConfig(d.dashboard);
                  const next = normalizeDashboardConfig({ ...cur, widgets: [...cur.widgets, nextWidget] });
                  if (await saveDashboardConfig(tableId, d, next)) rerenderMain();
                },
              });
            },
          }, el("span", { class: "mi views-opt-icon", "aria-hidden": "true" }, "insert_chart"), "Add chart"),
          el("button", {
            class: "views-settings-opt views-dashboard-add-metric-btn", type: "button", disabled: locked ? "disabled" : null,
            title: "Add a metric widget",
            onmousedown: (e) => {
              e.preventDefault();
              if (locked) return;
              close();
              const widget = createMetricWidget();
              openDashboardWidgetDialog(tableId, d, {
                widget, isNew: true,
                onSave: async (nextWidget) => {
                  const cur = normalizeDashboardConfig(d.dashboard);
                  const next = normalizeDashboardConfig({ ...cur, widgets: [...cur.widgets, nextWidget] });
                  if (await saveDashboardConfig(tableId, d, next)) rerenderMain();
                },
              });
            },
          }, el("span", { class: "mi views-opt-icon", "aria-hidden": "true" }, "calculate"), "Add metric"),
        ]
      : [];
    const timelineSettingsBtn = layoutNow === "timeline"
      ? el("button", {
          class: "views-settings-opt views-timeline-options-btn", type: "button", disabled: locked ? "disabled" : null,
          title: "Timeline options: start/end dates, zoom, colour and properties",
          onmousedown: (e) => {
            e.preventDefault();
            if (locked) return;
            close();
            openTimelineOptionsDialog(tableId, d);
          },
        }, el("span", { class: "mi views-opt-icon", "aria-hidden": "true" }, "timeline"), "Timeline options")
      : null;
    const viewFormattingCount = normalizeRowFormattingConfig(d.row_formatting).rules.filter((r) => r.enabled !== false).length;
    const viewFormattingBtn = (layoutNow === "table" || layoutNow === "list")
      ? el("button", {
          class: "views-settings-opt views-formatting-btn", type: "button", disabled: locked ? "disabled" : null,
          title: "Conditional formatting: colour whole rows from property conditions",
          onmousedown: (e) => {
            e.preventDefault();
            if (locked) return;
            const rect = e.currentTarget.getBoundingClientRect();
            close();
            openRowFormattingPopover({ getBoundingClientRect: () => rect }, tableId, d);
          },
        },
          el("span", { class: "mi views-opt-icon", "aria-hidden": "true" }, "format_color_fill"),
          "Formatting",
          viewFormattingCount ? el("span", { class: "db-filter-count" }, String(viewFormattingCount)) : null,
        )
      : null;
    const boardSettingsBtns = layoutNow === "board"
      ? [
          el("button", {
            class: "views-settings-opt views-board-settings-btn", type: "button", disabled: locked ? "disabled" : null,
            title: "Card options: size, cover, colors and visible properties",
            onmousedown: (e) => { e.preventDefault(); if (locked) return; close(); openBoardCardsDialog(tableId, d); },
          }, el("span", { class: "mi views-opt-icon", "aria-hidden": "true" }, "cards"), "Card options"),
          el("button", {
            class: "views-settings-opt views-board-columns-btn", type: "button", disabled: locked ? "disabled" : null,
            title: "Column options: base property, visibility and order",
            onmousedown: (e) => { e.preventDefault(); if (locked) return; close(); openBoardColumnsDialog(tableId, d); },
          }, el("span", { class: "mi views-opt-icon", "aria-hidden": "true" }, "view_column"), "Column options"),
        ]
      : [];
    let nameRow = null;
    if (activeView) {
      if (!locked) {
        const nameInput = el("input", {
          class: "filter-name-input views-view-name-input", type: "text", value: activeView.name || "",
          placeholder: "View name", spellcheck: "false", autocomplete: "off",
        });
        const commitName = async () => {
          const name = nameInput.value.trim();
          if (!name) { nameInput.value = activeView.name || ""; return; }
          if (name === activeView.name) return;
          const res = await dbRequest("upsert_view", { id: activeView.id, name });
          if (!res) return;
          await reloadTable(tableId);
          currentData = currentTableData(tableId) || currentData;
          redraw();
          positionPop();
          setButtonOpen(true);
        };
        nameInput.addEventListener("change", () => { void commitName(); });
        nameInput.addEventListener("keydown", (e) => {
          if (e.key === "Enter") { e.preventDefault(); nameInput.blur(); }
        });
        const iconBtn = el("button", {
          class: "views-settings-icon-btn", type: "button", title: "Change view icon", "aria-label": "Change view icon",
          onmousedown: (e) => {
            e.preventDefault();
            e.stopPropagation();
            close();
            openViewIconPicker(activeView, tableId, iconBtn);
          },
        }, viewIconEl(activeView));
        nameRow = el("div", { class: "views-settings-name" },
          el("div", { class: "filter-sec-title" }, "View name"),
          el("div", { class: "views-settings-name-edit" },
            iconBtn,
            nameInput,
          ),
        );
      } else {
        nameRow = el("div", { class: "views-settings-name" },
          el("div", { class: "filter-sec-title" }, "View name"),
          el("div", { class: "views-settings-name-edit" },
            el("span", { class: "views-settings-icon-static" }, viewIconEl(activeView)),
            el("div", { class: "filter-name-hint" }, activeView.name || ""),
          ),
        );
      }
    }
    pop.replaceChildren(
      ...(nameRow ? [nameRow] : []),
      el("div", { class: "filter-sec-title" }, "View layout"),
      el("div", { class: "views-settings-row" },
        optBtn("Table", layoutNow === "table", () => setLayout("table"), "table_chart"),
        optBtn("List", layoutNow === "list", () => setLayout("list"), "format_list_bulleted"),
        optBtn("Board", layoutNow === "board", () => setBoardLayout(), "view_kanban"),
        optBtn("Calendar", layoutNow === "calendar", () => setLayout("calendar"), "calendar_month"),
        optBtn("Dashboard", layoutNow === "dashboard", () => setLayout("dashboard"), "dashboard"),
        optBtn("Timeline", layoutNow === "timeline", () => setLayout("timeline"), "timeline"),
      ),
      ...(layoutNow === "table" ? [
        el("div", { class: "filter-sec-title" }, "Table options"),
        el("div", { class: "views-settings-row" }, columnSettingsBtn),
        el("div", { class: "filter-sec-title" }, "Conditional formatting"),
        el("div", { class: "views-settings-row" }, viewFormattingBtn),
        el("div", { class: "filter-name-hint" }, viewFormattingCount ? `${viewFormattingCount} rule${viewFormattingCount === 1 ? "" : "s"} — first matching rule colours the row.` : "Colour whole rows from property conditions."),
      ] : []),
      ...(layoutNow === "list" ? [
        el("div", { class: "filter-sec-title" }, "List layout"),
        el("div", { class: "views-settings-row" }, listSettingsBtn),
        el("div", { class: "filter-sec-title" }, "Conditional formatting"),
        el("div", { class: "views-settings-row" }, viewFormattingBtn),
        el("div", { class: "filter-name-hint" }, viewFormattingCount ? `${viewFormattingCount} rule${viewFormattingCount === 1 ? "" : "s"} — first matching rule colours the row.` : "Colour whole rows from property conditions."),
      ] : []),
      ...(layoutNow === "board" ? [
        el("div", { class: "filter-sec-title" }, "Board layout"),
        el("div", { class: "views-settings-row" }, ...boardSettingsBtns),
      ] : []),
      ...(layoutNow === "calendar" ? [
        el("div", { class: "filter-sec-title" }, "Calendar layout"),
        el("div", { class: "views-settings-row" }, calendarSettingsBtn, calendarCardSettingsBtn),
        el("div", { class: "filter-name-hint" }, "Calendar options picks the date fields shown as events; Card options picks the properties shown on date cards."),
      ] : []),
      ...(layoutNow === "dashboard" ? [
        el("div", { class: "filter-sec-title" }, "Dashboard layout"),
        el("div", { class: "views-settings-row" }, ...dashboardSettingsBtns),
        el("div", { class: "filter-name-hint" }, `${normalizeDashboardConfig(activeView ? activeView.dashboard : d.dashboard).widgets.length} widget(s) — widgets compute live from this view's rows and update as the schema changes.`),
      ] : []),
      ...(layoutNow === "timeline" ? [
        el("div", { class: "filter-sec-title" }, "Timeline layout"),
        el("div", { class: "views-settings-row" }, timelineSettingsBtn),
        el("div", { class: "filter-name-hint" }, "Timeline options picks the start/end date properties, zoom, bar colour and row properties."),
      ] : []),
      el("div", { class: "filter-sec-title" }, "Sort"),
      renderViewSorts(),
      el("div", { class: "filter-sec-title" }, "Group by"),
      renderViewGroupBy(),
      el("div", { class: "filter-sec-title" }, "Open pages as"),
      el("div", { class: "views-settings-row" },
        optBtn("Page", openModeNow === "page", () => setOpenMode("page"), "description"),
        optBtn("Modal", openModeNow === "modal", () => setOpenMode("modal"), "picture_in_picture"),
        optBtn("Side panel", openModeNow === "panel", () => setOpenMode("panel"), "view_sidebar"),
      ),
      ...(locked ? [el("div", { class: "filter-name-hint" }, "Locked — view settings are read-only")] : []),
    );
  };
  redraw();
  document.body.append(pop);
  positionPop();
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
        st.tempFilter = null; st.tempSearch = ""; st.tempSort = null; st.tempGroupBy = null; st.tempGroupDisplay = null;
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

/** Icon picker for a view tab: searchable Tabler icons, an emoji/short
 *  text input, and a Default button (clears to the table icon). Saves via
 *  upsert_view icon. */
function openViewIconPicker(view, tableId, anchorEl = null) {
  document.querySelectorAll(".view-icon-popover").forEach((n) => n.remove());
  const anchor = anchorEl || document.querySelector(`.db-view-tab[data-view-id="${CSS.escape(view.id)}"]`);
  const r = anchor ? anchor.getBoundingClientRect() : { left: 200, top: 200, right: 220 };
  const pop = el("div", { class: "prop-popover view-icon-popover", style: `left:${Math.round(r.right + 6)}px; top:${Math.round(r.top)}px` });
  const current = view.icon || "";
  let tabMode = current && !current.startsWith("material:") ? "emoji" : "material";
  const search = el("input", { class: "prop-pop-input", type: "text", placeholder: "Search Tabler icons…" });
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
    const list = (q ? TABLER_ICONS.filter((n) => n.includes(q)) : TABLER_ICONS).slice(0, 240);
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
function renderDbViewBar(tableId, data, addRow = null) {
  const st = tableViewState(tableId);
  const views = data.views || [];
  const defs = data.column_defs || [];
  const layout = normalizeViewLayout(data.layout);
  const showSearch = layout === "table" || layout === "list";
  const searchValue = typeof st.tempSearch === "string" ? st.tempSearch : "";
  const filter = effectiveFilter(st, views);
  const ruleCount = countRules(filter);
  const filtered = !filterIsEmpty(filter);
  const active = st.activeViewId ? views.find((v) => v.id === st.activeViewId) : null;
  const tempFilterActive = !!(st.tempFilter && !filterIsEmpty(st.tempFilter));
  const savedFilterActive = !!(active && !filterIsEmpty(active.filter || emptyGroup()));
  const locked = !!data.locked || currentReadonly();

  const filterBtn = el("button", {
    class: `small-btn db-filter-btn${filtered ? " active" : ""}`,
    title: filtered ? describeFilter(filter, defs) : "Filter pages",
    onmousedown: (e) => {
      e.preventDefault();
      openFilterPopover(filterBtn, tableId, data);
    },
  },
    el("span", { class: "mi db-filter-icon" }, "filter_alt"),
    "Filter",
    filtered ? el("span", { class: "db-filter-count" }, String(ruleCount)) : null,
  );

  const clearFilter = async () => {
    if (st.tempFilter) {
      st.tempFilter = null;
      st.draft = null;
      st.dirty = false;
      delete state.tablePage[tableId];
      await loadTable(tableId);
      rerenderMain();
      return;
    }
    if (!active || !savedFilterActive) return;
    if (locked) { showToast("Locked — clear the filter after unlocking"); return; }
    const ok = await confirmDialog({
      title: "Clear filter from this view?",
      message: `Remove the filter from the “${active.name}” view? Pages and other views stay unchanged.`,
      confirmLabel: "Clear filter",
    });
    if (!ok) return;
    const res = await dbRequest("upsert_view", { id: active.id, name: active.name, filter: emptyGroup() });
    if (!res) return;
    st.tempFilter = null;
    st.draft = null;
    st.dirty = false;
    delete state.tablePage[tableId];
    await reloadTable(tableId);
  };

  const filterWell = filtered
    ? el("div", { class: "db-filter-well", role: "group", "aria-label": "Active filter" },
        el("button", {
          class: "db-filter-well-main", type: "button", title: "Edit filter",
          onmousedown: (e) => {
            e.preventDefault();
            openFilterPopover(filterBtn, tableId, data);
          },
        },
          el("span", { class: "mi db-filter-well-icon", "aria-hidden": "true" }, "filter_alt"),
          el("span", { class: "db-filter-well-text" }, describeFilter(filter, defs)),
          tempFilterActive ? el("span", { class: "db-temp-badge", title: "Temporary filter — not saved" }, "Temporary") : null,
        ),
        el("button", {
          class: "db-filter-well-clear db-filter-clear mi", type: "button",
          title: tempFilterActive ? "Clear temporary filter" : "Clear filter from view",
          "aria-label": tempFilterActive ? "Clear temporary filter" : "Clear filter from view",
          disabled: !tempFilterActive && locked ? "disabled" : null,
          onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); void clearFilter(); },
        }, "filter_alt_off"),
      )
    : null;

  const groupBy = effectiveGroupBy(tableId, data);
  const sorts = effectiveSorts(tableId, data);
  const tempViewActive = !!(st.tempSort || st.tempGroupBy || st.tempGroupDisplay);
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
  if (groupBy) summaryParts.push(`Grouped by ${describeGroupBy(groupBy, defs)}`);
  if (sorts) summaryParts.push(`Sorted by ${sorts.map((x) => `${labelOfKey(defs, x.field)} ${x.direction === "desc" ? "↓" : "↑"}`).join(", ")}`);
  const summary = summaryParts.length
    ? el("span", { class: "db-filter-summary" },
        tempViewActive ? el("span", { class: "db-temp-badge", title: "Temporary sort/grouping — not saved" }, "Temporary") : null,
        summaryParts.join(" · "),
      )
    : null;

  const viewsBtn = el("button", {
    class: "small-btn db-views-btn",
    title: "View options (layout and page opening)",
    onmousedown: (e) => {
      e.preventDefault();
      openViewsSettingsPopover(viewsBtn, tableId, data);
    },
  },
    el("span", { class: "mi db-filter-icon" }, "view_week"),
    "View",
  );

  let searchBox = null;
  if (showSearch) {
    const searchInput = el("input", {
      class: "db-search-input", type: "text", role: "searchbox",
      value: searchValue, placeholder: "Search visible columns…",
      "aria-label": "Search visible columns (temporary)",
      title: "Temporary search across visible columns — not saved to this view",
      spellcheck: "false", autocomplete: "off",
    });
    searchInput.value = searchValue;
    const restoreSearchFocus = () => {
      const fresh = document.querySelector(".db-search-input");
      if (!fresh) return;
      fresh.focus();
      try { fresh.setSelectionRange(fresh.value.length, fresh.value.length); } catch { /* ignore */ }
    };
    searchInput.addEventListener("input", () => {
      st.tempSearch = searchInput.value;
      rerenderMain();
      restoreSearchFocus();
    });
    searchInput.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && (st.tempSearch || searchInput.value)) {
        e.preventDefault();
        e.stopPropagation();
        st.tempSearch = "";
        rerenderMain();
        restoreSearchFocus();
      }
    });
    const clearSearch = el("button", {
      class: "db-search-clear mi", type: "button", title: "Clear search", "aria-label": "Clear search",
      hidden: searchValue ? null : "",
      onmousedown: (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!st.tempSearch) return;
        st.tempSearch = "";
        rerenderMain();
        restoreSearchFocus();
      },
    }, "close");
    searchBox = el("div", { class: "db-search-box", role: "search" },
      el("span", { class: "mi db-search-icon", "aria-hidden": "true" }, "search"),
      searchInput,
      clearSearch,
    );
  }

  return el("div", { class: "db-view-bar" },
    searchBox,
    filterWell,
    summary,
    el("div", { class: "db-view-tools" },
      groupsBtn,
      filterBtn,
      viewsBtn,
      ...(addRow ? [addRow] : []),
    ),
  );
}

/** Spreadsheet import / export UI for the active database. */
function spreadsheetTypeLabel(id) {
  return PROPERTY_TYPES.find((t) => t.id === id)?.label || id;
}

/** Load a database with every row for spreadsheet/data menu actions. */
async function fetchTableForSpreadsheet(tableId) {
  const r = await api.request("table", { tableId: realTableId(tableId), raw: true });
  if (!r.ok || !r.result) { showToast(r.error || "Could not load database"); return null; }
  return r.result;
}

/** Wait briefly for page images/fonts so PDF export includes them. */
async function waitForPagePrintAssets() {
  const pending = [...document.querySelectorAll("main.main img")].filter((img) => !img.complete).map((img) => new Promise((resolve) => {
    let done = false;
    const finish = () => { if (done) return; done = true; resolve(); };
    img.addEventListener("load", finish, { once: true });
    img.addEventListener("error", finish, { once: true });
    setTimeout(finish, 4000);
  }));
  await Promise.all(pending);
  try {
    const fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    await Promise.race([fontsReady, new Promise((resolve) => setTimeout(resolve, 2000))]);
  } catch { /* fonts are best-effort */ }
}

async function exportPagePdf(pageId, title) {
  await waitForPagePrintAssets();
  const res = await api.exportPagePdf?.({ title: title || "page" });
  if (!res) { showToast("PDF export is not available"); return; }
  if (res.canceled) return;
  if (!res.ok) { showToast(`PDF export failed: ${res.error || "unknown error"}`); return; }
  showToast(`Exported PDF to ${res.path}`);
}

async function exportDatabaseSpreadsheet(tableId, data, format) {
  const r = await api.request("table", { tableId: realTableId(tableId), raw: true });
  if (!r.ok) { showToast(`Export failed: ${r.error || "request failed"}`); return; }
  const table = r.result;
  const name = table.name || data?.name || "Database";
  const matrix = buildExportMatrix(table);
  const res = await api.exportSpreadsheet?.({
    format,
    fileName: name,
    sheets: [{ name, rows: matrix }],
  });
  if (!res) { showToast("Export is not available"); return; }
  if (res.canceled) return;
  if (!res.ok) { showToast(`Export failed: ${res.error || "unknown error"}`); return; }
  showToast(`Exported ${name} to ${res.path}`);
}

async function openSpreadsheetImport(tableId, data) {
  const res = await api.pickSpreadsheetImport?.();
  if (!res) { showToast("Import is not available"); return; }
  if (res.canceled) return;
  if (!res.ok) { showToast(`Could not read spreadsheet: ${res.error || "unknown error"}`); return; }
  if (!Array.isArray(res.sheets) || res.sheets.length === 0) { showToast("Spreadsheet contains no sheets"); return; }
  openSpreadsheetImportWizard(tableId, data, res);
}

function openSpreadsheetImportWizard(tableId, data, source) {
  const existingDefs = Array.isArray(data?.column_defs) ? data.column_defs : [];
  const existingRows = Array.isArray(data?.rows) ? data.rows : [];
  const overlay = el("div", { class: "confirm-overlay" });
  const dialog = el("div", { class: "confirm-dialog spreadsheet-import-dialog" });
  overlay.append(dialog);
  const close = () => overlay.remove();
  const st = {
    sheetIndex: 0,
    step: "configure",
    config: buildImportConfig(source.sheets[0], existingDefs),
    plan: null,
    busy: false,
    error: "",
  };
  const sheet = () => source.sheets[st.sheetIndex] || { name: "Sheet", rows: [] };
  const rebuildConfig = (opts = {}) => {
    st.config = buildImportConfig(sheet(), existingDefs, opts);
  };
  const exampleTitle = () => {
    const cfg = st.config;
    if (cfg.titleMode === "column") {
      const col = cfg.columns.find((c) => c.index === cfg.titleColumn);
      return col ? col.header : "—";
    }
    const cfgOne = { ...cfg, lastDataRow: Math.max(cfg.firstDataRow, cfg.firstDataRow) };
    const sample = { ...sheet(), rows: sheet().rows };
    const p = buildImportPlan(sample, cfgOne, existingDefs, existingRows);
    return p.rows[0]?.title || "—";
  };
  const renderConfigure = () => {
    const cfg = st.config;
    const rows = Array.isArray(sheet().rows) ? sheet().rows : [];
    const maxRow = Math.max(1, rows.length);
    const sheetSel = source.sheets.length > 1 ? el("label", { class: "form-label" }, "Sheet",
      el("select", {
        class: "form-input settings-select",
        onchange: (e) => {
          st.sheetIndex = Math.max(0, Math.min(source.sheets.length - 1, Number(e.target.value) || 0));
          rebuildConfig();
          rerender();
        },
      }, ...source.sheets.map((s, i) => el("option", { value: String(i), selected: i === st.sheetIndex }, `${s.name} (${(s.rows || []).length} rows)`))),
    ) : null;
    const rangeRow = el("div", { class: "spreadsheet-import-range" },
      el("label", { class: "form-label" }, "Header row",
        el("input", {
          class: "form-input", type: "number", min: "1", max: String(maxRow), value: String(cfg.headerRow),
          onchange: (e) => {
            const n = Math.max(1, Math.min(maxRow, Number(e.target.value) || 1));
            rebuildConfig({ headerRow: n });
            rerender();
          },
        })),
      el("label", { class: "form-label" }, "First data row",
        el("input", {
          class: "form-input", type: "number", min: "1", max: String(maxRow), value: String(cfg.firstDataRow),
          onchange: (e) => { cfg.firstDataRow = Math.max(1, Math.min(maxRow, Number(e.target.value) || cfg.headerRow + 1)); st.error = ""; },
        })),
      el("label", { class: "form-label" }, "Last data row",
        el("input", {
          class: "form-input", type: "number", min: "1", max: String(maxRow), value: String(cfg.lastDataRow),
          onchange: (e) => { cfg.lastDataRow = Math.max(1, Math.min(maxRow, Number(e.target.value) || maxRow)); st.error = ""; },
        })),
    );
    const colRows = cfg.columns.map((col) => {
      const existing = !!col.existingKey;
      return el("div", { class: `spreadsheet-import-col-row${col.include ? "" : " skipped"}` },
        el("input", {
          type: "checkbox", checked: col.include,
          onchange: (e) => { col.include = !!e.target.checked; rerender(); },
        }),
        el("input", {
          class: "form-input", type: "text", value: col.header,
          oninput: (e) => { col.header = e.target.value; },
        }),
        el("select", {
          class: "form-input settings-select", disabled: existing || cfg.titleMode === "column" && cfg.titleColumn === col.index,
          title: existing ? "Existing column — its type is kept" : "",
          onchange: (e) => { col.type = e.target.value; },
        }, ...SPREADSHEET_IMPORT_TYPES.map((t) => el("option", { value: t, selected: t === col.type }, spreadsheetTypeLabel(t)))),
        existing ? el("span", { class: "spreadsheet-import-existing" }, "Existing") : null,
      );
    });
    const included = cfg.columns.filter((c) => c.include);
    const titleValue = cfg.titleMode === "column" ? `column:${cfg.titleColumn}` : cfg.titleMode;
    const titleSel = el("select", {
      class: "form-input settings-select",
      onchange: (e) => {
        const v = e.target.value;
        if (v.startsWith("column:")) {
          cfg.titleMode = "column";
          cfg.titleColumn = Number(v.slice("column:".length));
        } else {
          cfg.titleMode = v === "concat" ? "concat" : "unique";
        }
        rerender();
      },
    },
      ...included.map((c) => el("option", { value: `column:${c.index}`, selected: titleValue === `column:${c.index}` }, `Use column: ${c.header}`)),
      el("option", { value: "concat", selected: titleValue === "concat" }, "Concatenate columns (pattern)…"),
      el("option", { value: "unique", selected: titleValue === "unique" }, "Create a unique ID"),
    );
    const titleExtra = cfg.titleMode === "concat"
      ? el("label", { class: "form-label" }, "Title pattern",
          el("input", {
            class: "form-input", type: "text", value: cfg.titlePattern || "",
            placeholder: "{First} {Last}",
            oninput: (e) => { cfg.titlePattern = e.target.value; const e2 = dialog.querySelector(".spreadsheet-title-example"); if (e2) e2.textContent = `Example: ${exampleTitle()}`; },
          }),
          el("span", { class: "form-hint spreadsheet-title-example" }, `Example: ${exampleTitle()}`),
          el("span", { class: "form-hint" }, "Use {Column header} placeholders inside the pattern."),
        )
      : cfg.titleMode === "unique"
        ? el("label", { class: "form-label" }, "Unique ID prefix",
            el("input", {
              class: "form-input", type: "text", value: cfg.idPrefix || "Page",
              oninput: (e) => { cfg.idPrefix = e.target.value; const e2 = dialog.querySelector(".spreadsheet-title-example"); if (e2) e2.textContent = `Example: ${exampleTitle()}`; },
            }),
            el("span", { class: "form-hint spreadsheet-title-example" }, `Example: ${exampleTitle()}`),
          )
        : el("div", { class: "form-hint" }, "The selected column becomes the page title.");
    const footer = el("div", { class: "form-actions" },
      el("button", { class: "small-btn", type: "button", onmousedown: (e) => { e.preventDefault(); close(); } }, "Cancel"),
      el("button", {
        class: "small-btn primary", type: "button",
        onmousedown: (e) => {
          e.preventDefault();
          const plan = buildImportPlan(sheet(), cfg, existingDefs, existingRows);
          if (!plan.rows.length) { st.error = "No data rows in the selected range."; rerender(); return; }
          st.plan = plan;
          st.step = "preview";
          st.error = "";
          rerender();
        },
      }, "Preview import"),
    );
    dialog.replaceChildren(
      el("h3", {}, "Import spreadsheet"),
      el("p", { class: "form-hint" }, `${source.fileName || source.path || "Spreadsheet"} → ${data?.name || "database"}. Choose the sheet, rows, columns, types and how page titles are made.`),
      sheetSel,
      rangeRow,
      el("div", { class: "spreadsheet-import-col-head" }, el("span", {}, "Use"), el("span", {}, "Column header"), el("span", {}, "Type"), el("span", {}, "")),
      el("div", { class: "spreadsheet-import-cols" }, ...colRows),
      el("label", { class: "form-label" }, "Page title source", titleSel, titleExtra),
      st.error ? el("div", { class: "form-warning", role: "alert" }, st.error) : null,
      footer,
    );
  };
  const renderPreview = () => {
    const plan = st.plan;
    const mapped = plan.columns.filter((c) => c.action !== "title");
    const previewCols = [{ key: "__title", label: "Title" }, ...mapped.map((c) => ({ key: c.targetKey, label: c.targetLabel || c.label || c.header }))].slice(0, 8);
    const bodyRows = plan.rows.slice(0, 6).map((row) => el("tr", {},
      ...previewCols.map((c) => {
        const v = c.key === "__title" ? row.title : row.fields[c.key];
        const text = Array.isArray(v) ? v.join(", ") : (v === true ? "TRUE" : v === false ? "FALSE" : cellString(v));
        return el("td", {}, text || "—");
      }),
    ));
    const warnings = plan.warnings.length
      ? el("div", { class: "spreadsheet-import-warnings" },
          el("div", { class: "spreadsheet-import-warn-title" }, `Dry run conflicts (${plan.warnings.length})`),
          ...plan.warnings.slice(0, 40).map((w) => el("div", { class: "spreadsheet-import-warn" },
            `${w.row ? `Row ${w.row}${w.column ? " · " : ""}` : ""}${w.column ? `${w.column}: ` : ""}${w.message}`)),
          plan.warnings.length > 40 ? el("div", { class: "form-hint" }, `…and ${plan.warnings.length - 40} more`) : null,
        )
      : el("div", { class: "form-hint" }, "Dry run: no conflicts found.");
    const mappedSummary = plan.columns.map((c) => `${c.header} (${c.action === "title" ? "title" : c.action === "existing" ? "existing" : c.type})`).join(" · ");
    const footer = el("div", { class: "form-actions" },
      el("button", { class: "small-btn", type: "button", disabled: st.busy ? "" : null, onmousedown: (e) => { e.preventDefault(); if (st.busy) return; st.step = "configure"; rerender(); } }, "Back"),
      el("button", { class: "small-btn", type: "button", disabled: st.busy ? "" : null, onmousedown: (e) => { e.preventDefault(); if (!st.busy) close(); } }, "Cancel"),
      el("button", {
        class: "small-btn primary", type: "button", disabled: st.busy ? "" : null,
        onmousedown: (e) => { e.preventDefault(); if (st.busy) return; confirmImport(); },
      }, st.busy ? "Importing…" : plan.warnings.length ? `Import anyway (${plan.rows.length} pages)` : `Import ${plan.rows.length} pages`),
    );
    dialog.replaceChildren(
      el("h3", {}, "Import preview (dry run)"),
      el("p", { class: "form-hint" }, `Sheet “${plan.sheetName}” · ${plan.summary.rowCount} rows · ${plan.summary.newColumns} new column${plan.summary.newColumns === 1 ? "" : "s"}, ${plan.summary.existingColumns} existing · Title: ${plan.summary.titleColumn || "generated ID"}`),
      el("div", { class: "spreadsheet-import-mapping" }, mappedSummary),
      el("div", { class: "spreadsheet-import-preview-wrap" },
        el("table", { class: "spreadsheet-import-preview" },
          el("thead", {}, el("tr", {}, ...previewCols.map((c) => el("th", {}, c.label)))),
          el("tbody", {}, ...bodyRows),
        ),
        plan.rows.length > 6 ? el("div", { class: "form-hint" }, `Showing 6 of ${plan.rows.length} rows`) : null,
      ),
      warnings,
      st.busy ? el("div", { class: "form-hint" }, "Writing columns and pages…") : null,
      footer,
    );
  };
  const rerender = () => {
    if (st.step === "preview") renderPreview();
    else renderConfigure();
  };
  const confirmImport = async () => {
    const plan = st.plan;
    if (!plan || st.busy) return;
    st.busy = true;
    st.error = "";
    rerender();
    const realId = realTableId(tableId);
    let columnsAdded = 0;
    let imported = 0;
    let error = "";
    try {
      for (const col of plan.columns) {
        if (col.action !== "new") continue;
        const payload = { tableId: realId, key: col.key, label: col.label, field_type: col.field_type };
        if (col.config) payload.config = col.config;
        const r = await apiTableRequest("add_column", payload);
        if (!r.ok) { error = `Could not add column “${col.label}”: ${r.error || "request failed"}`; break; }
        columnsAdded++;
      }
      if (!error) {
        for (const row of plan.rows) {
          const r = await apiTableRequest("add_row", { tableId: realId, fields: row.fields, templateId: "" });
          if (!r.ok) { error = `Imported ${imported} page${imported === 1 ? "" : "s"}, then failed: ${r.error || "request failed"}`; break; }
          imported++;
        }
      }
    } catch (e) {
      error = String((e && e.message) || e);
    }
    if (error) showToast(error);
    if (columnsAdded > 0 || imported > 0) {
      close();
      await reloadTable(tableId);
      render();
      showToast(error || `Imported ${imported} page${imported === 1 ? "" : "s"}`);
      return;
    }
    st.busy = false;
    st.error = error || "Import failed";
    rerender();
  };
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay && !st.busy) close(); });
  document.body.append(overlay);
  rerender();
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
function renderFilterEditor(defs, group, onChange, opts = {}) {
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
  const isTodaySentinel = (v) => !!v && typeof v === "object" && !Array.isArray(v) && v.today === true;
  const todayValue = isDate && isTodaySentinel(rule.value);
  const inp = el("input", {
    class: "filter-value", type: isDate ? "date" : (isNum ? "number" : "text"),
    placeholder: isNum ? "0" : isDate ? "" : "Value",
    value: todayValue ? "" : (rule.value == null ? "" : String(rule.value)),
    spellcheck: "false", autocomplete: "off",
    oninput: (e) => {
      const raw = e.target.value;
      if (isNum) rule.value = raw === "" ? "" : Number(raw);
      else rule.value = raw;
      onChange();
    },
  });
  if (isDate && opts && opts.allowToday) {
    const todayBtn = el("button", {
      class: `filter-today-btn${todayValue ? " active" : ""}`, type: "button",
      title: "Use today's date (updates every day)", "aria-pressed": todayValue ? "true" : "false",
      onmousedown: (e) => {
        e.preventDefault();
        const useToday = !isTodaySentinel(rule.value);
        rule.value = useToday ? { today: true } : "";
        inp.value = "";
        todayBtn.classList.toggle("active", useToday);
        todayBtn.setAttribute("aria-pressed", useToday ? "true" : "false");
        onChange();
      },
    }, "Today");
    inp.addEventListener("input", () => {
      todayBtn.classList.remove("active");
      todayBtn.setAttribute("aria-pressed", "false");
    });
    return el("span", { class: "filter-value-wrap filter-date-today" }, inp, todayBtn);
  }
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
    children.length === 0 ? el("div", { class: "filter-empty-hint" }, (opts && opts.emptyHint) || "No rules — shows all pages.") : null,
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

  const pop = el("div", { class: "prop-popover filter-popover" });
  let countTimer = 0;
  const body = el("div", { class: "filter-pop-body" });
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
        ? `${loadedCount} of ${data.total ?? loadedCount} pages loaded`
        : `${rows.length} of ${loadedCount} loaded pages match`;
      return;
    }
    countEl.textContent = filterIsEmpty(draft) ? `${loadedCount} pages` : `${rows.length} of ${loadedCount} pages match`;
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

  const redraw = () => {
    body.replaceChildren(renderFilterEditor(defs, draft, scheduleCount));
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

  const applyTemp = async () => {
    st.tempFilter = filterIsEmpty(draft) ? null : structuredClone(draft);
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
    if (editingView) {
      const res = await dbRequest("upsert_view", { id: active.id, name: active.name, filter });
      if (!res) return;
      st.tempFilter = null; st.draft = null; st.dirty = false;
      close();
      await reloadTable(tableId);
      return;
    }
    close();
    openNewViewDialog(tableId, data, { filter });
  };

  const footer = el("div", { class: "filter-pop-footer" },
    countEl,
    el("div", { class: "filter-pop-buttons" },
      el("button", { class: "small-btn", onmousedown: (e) => { e.preventDefault(); close(); } }, "Cancel"),
      el("button", { class: "small-btn", title: "Use this filter for this session only", onmousedown: (e) => { e.preventDefault(); applyTemp(); } }, "Apply temporarily"),
      el("button", { class: "small-btn primary-btn filter-apply", disabled: locked, onmousedown: (e) => { e.preventDefault(); applySave(); } }, editingView ? "Save view" : "New view…"),
    ),
  );

  pop.append(el("div", { class: "filter-pop-title" }, active ? `Filter: ${active.name}` : "Filter"), el("div", { class: "filter-sec-title" }, "Filter"), body, err, footer);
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

/** Conditional formatting popover for Table and List rows (ADR-0070).
 *  Rules match a filter tree over column keys and paint the whole row with
 *  the first matching rule's palette colour. Saved on the active view, or on
 *  the database for All pages. */
function openRowFormattingPopover(anchor, tableId, data) {
  document.querySelectorAll(".row-formatting-popover").forEach((n) => n.remove());
  const ro = currentReadonly();
  const locked = !!data.locked || ro;
  const defs = data.column_defs || [];
  const st = tableViewState(tableId);
  const activeView = st.activeViewId ? (data.views || []).find((v) => v.id === st.activeViewId) : null;
  let draft = normalizeRowFormattingConfig(structuredClone(data.row_formatting));
  const pop = el("div", { class: "prop-popover row-formatting-popover" });
  const body = el("div", { class: "row-formatting-body" });
  const preview = el("span", { class: "filter-pop-count" });
  const close = () => { pop.remove(); document.removeEventListener("mousedown", onDoc, true); document.removeEventListener("keydown", onKey, true); };
  const onDoc = (e) => { if (!pop.isConnected) { close(); return; } if (e.target.closest?.(".row-formatting-popover")) return; close(); };
  const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); close(); } };

  const updatePreview = () => {
    const rows = data.rows || [];
    const matched = rowFormattingColorMap(rows, draft, defs, { today: todayIso() }).size;
    if (!rows.length) preview.textContent = "No pages loaded";
    else if (matched) preview.textContent = `${matched} of ${rows.length} page${rows.length === 1 ? "" : "s"} highlighted`;
    else preview.textContent = `${rows.length} page${rows.length === 1 ? "" : "s"}`;
  };

  const redraw = () => {
    const rows = draft.rules.map((rule, idx) => {
      const enabledBox = el("input", {
        type: "checkbox", class: "row-format-enabled", title: "Enable rule",
        checked: rule.enabled !== false ? "checked" : null,
        disabled: locked ? "disabled" : null,
      });
      enabledBox.addEventListener("change", () => {
        rule.enabled = enabledBox.checked;
        ruleNode.classList.toggle("disabled", rule.enabled === false);
        updatePreview();
      });
      const moveRule = (delta) => {
        const next = idx + delta;
        if (locked || next < 0 || next >= draft.rules.length) return;
        const [moved] = draft.rules.splice(idx, 1);
        draft.rules.splice(next, 0, moved);
        redraw();
      };
      const swatches = el("div", { class: "row-format-swatches", role: "group", "aria-label": "Row background colour" },
        ...ROW_FORMAT_COLORS.map((color) => el("button", {
          class: `row-format-swatch${rule.color === color ? " selected" : ""}`,
          type: "button", title: color, "aria-label": `Colour ${color}`,
          style: `background: var(--hl-${color})`,
          disabled: locked ? "disabled" : null,
          onmousedown: (e) => {
            e.preventDefault();
            if (locked) return;
            rule.color = color;
            redraw();
          },
        })),
      );
      const filterEditor = renderFilterEditor(defs, rule.filter, updatePreview, { allowToday: true, emptyHint: "No conditions — this rule never matches." });
      const ruleNode = el("div", {
        class: `row-format-rule${rule.enabled === false ? " disabled" : ""}${locked ? " locked" : ""}`,
        "data-rule-id": rule.id,
      },
        el("div", { class: "row-format-rule-head" },
          el("span", { class: "row-format-swatch-preview", style: `background: var(--hl-${rule.color})`, "aria-hidden": "true" }),
          enabledBox,
          el("span", { class: "row-format-rule-title" }, `Rule ${idx + 1}`),
          el("button", {
            class: "row-format-move mi", type: "button", title: "Move rule up", "aria-label": "Move rule up",
            disabled: idx === 0 || locked ? "disabled" : null,
            onmousedown: (e) => { e.preventDefault(); moveRule(-1); },
          }, "arrow_upward"),
          el("button", {
            class: "row-format-move mi", type: "button", title: "Move rule down", "aria-label": "Move rule down",
            disabled: idx === draft.rules.length - 1 || locked ? "disabled" : null,
            onmousedown: (e) => { e.preventDefault(); moveRule(1); },
          }, "arrow_downward"),
          el("button", {
            class: "filter-remove mi", type: "button", title: "Remove rule", "aria-label": "Remove rule",
            disabled: locked ? "disabled" : null,
            onmousedown: (e) => {
              e.preventDefault();
              if (locked) return;
              draft.rules.splice(idx, 1);
              redraw();
            },
          }, "close"),
        ),
        swatches,
        filterEditor,
      );
      return ruleNode;
    });
    body.replaceChildren(
      ...(rows.length ? rows : [el("div", { class: "filter-empty-hint" }, "No rules yet — add a rule to colour matching rows.")]),
      el("button", {
        class: "small-btn row-format-add", type: "button",
        disabled: locked ? "disabled" : null,
        onmousedown: (e) => {
          e.preventDefault();
          if (locked) return;
          draft.rules.push(createRowFormatRule());
          redraw();
        },
      }, "+ Add rule"),
    );
    updatePreview();
  };

  const save = async () => {
    if (locked) return;
    const cleaned = normalizeRowFormattingConfig({
      ...draft,
      rules: draft.rules.map((rule) => ({ ...rule, filter: cleanFilterDraft(rule.filter) })),
    });
    const payload = cleaned.rules.length ? cleaned : null;
    if (activeView) {
      const res = await dbRequest("upsert_view", { id: activeView.id, name: activeView.name, row_formatting: payload });
      if (!res) return;
    } else {
      const r = await setTableViewOptions("database", tableId, { row_formatting: payload });
      if (!r.ok) { showToast(`Conditional formatting failed: ${r.error}`); return; }
    }
    close();
    await loadTable(tableId);
    rerenderMain();
  };

  pop.append(
    el("div", { class: "filter-pop-title" }, "Conditional formatting"),
    el("div", { class: "filter-name-hint" }, "Colour whole rows in Table and List views. First matching rule wins."),
    body,
    el("div", { class: "filter-pop-footer" },
      preview,
      el("div", { class: "filter-pop-buttons" },
        el("button", { class: "small-btn", type: "button", onmousedown: (e) => { e.preventDefault(); close(); } }, "Cancel"),
        el("button", {
          class: "small-btn primary-btn row-format-save", type: "button",
          disabled: locked ? "disabled" : null,
          onmousedown: (e) => { e.preventDefault(); void save(); },
        }, "Save"),
      ),
    ),
    el("div", { class: "filter-name-hint" }, locked ? "Locked — conditional formatting is read-only" : (activeView ? `Saved on the “${activeView.name}” view` : "Saved on the database (All pages)")),
  );
  redraw();
  document.body.append(pop);
  const r = anchor.getBoundingClientRect();
  pop.style.left = `${Math.round(r.left - 260)}px`;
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
    let measuredRows = 0;
    for (const tr of table.querySelectorAll("tbody tr[data-row-id]")) {
      if (++measuredRows > TABLE_AUTOFIT_ROW_CAP) break;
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
  if (!rows.length) return el("div", { class: "placeholder" }, "No results.");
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

const LOCKED_PROPERTIES = ["id", "title", "created_at", "updated_at", "created_by", "last_edited_by", "parent", "favorite", "full_width", "icon", "icon_image", "icon_color", "cover", "cover_pos", "order", "density", "font", "toc", "max_width", "locked", "private", "section", "types", "prop_meta", "row", "template_for", "template_title", "template_props", "template_default", "page_type", "slide_transition", "slide_theme"];

// System properties that are so internal they aren't shown in the panel at all.
const HIDDEN_SYSTEM_PROPERTIES = ["full_width", "icon", "icon_image", "icon_color", "parent", "cover", "cover_pos", "order", "favorite", "density", "font", "toc", "max_width", "locked", "section", "types", "prop_meta", "row", "template_for", "template_title", "template_props", "template_default", "page_type", "slide_transition", "slide_theme"];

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
  // Row/template pages show their database columns inline; the locked
  // built-in page attributes panel is only for ordinary pages.
  if (isRowOrTemplatePageData(sel.data)) return null;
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
  const policy = contentSettings();
  const entries = databasePropertyEntries(d).filter((entry) =>
    (entry.name !== "icon_color" || policy.allow_icon_colors)
    && (entry.name !== "cover" || policy.allow_cover_images || !!entry.value));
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
        ro || !policy.allow_cover_images ? null : el("button", { class: "prop-edit-btn", title: "Change cover", onmousedown: (e) => {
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

/** Re-render just the sidebar item list (sections, favorites, tree) while
 *  keeping its scroll position exactly where the user left it. */
function refreshSidebarItems() {
  const items = document.querySelector(".sidebar .items");
  if (!items) return;
  const scrollTop = items.scrollTop;
  const next = renderSidebarItems();
  items.replaceWith(next);
  next.scrollTop = scrollTop;
}

/** Bring an active sidebar row into view only when it is completely outside
 *  the scroller; partially/fully visible rows never move the sidebar. */
function ensureSidebarRowVisible(scroller, row) {
  if (!scroller || !row) return;
  const delta = sidebarRowScrollDelta(scroller.getBoundingClientRect(), row.getBoundingClientRect());
  if (delta) scroller.scrollTop += delta;
}

function favoriteStarButton(kind, id, favorite) {
  return el("button", {
    class: `small-btn fav-toggle${favorite ? " active" : ""}`,
    title: favorite ? "Remove from favorites" : "Add to favorites",
    onmousedown: (e) => { e.preventDefault(); toggleFavorite(kind, id); },
  }, favorite ? "★" : "☆");
}

// White monochrome icons for the page/database menu items (16px, currentColor).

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
  return inlineHtmlFromTokens(inlineTokensFor(text));
}

/** Tokenize inline markdown, converting copied baseless:// links to page refs. */
function inlineTokensFor(text) {
  const src = convertBaselessLinks(text);
  const tokens = [];
  tokenizeInline(src, tokens);
  return tokens;
}

/** Structural signature of inline tokens (formatting/links, ignoring text
 *  lengths) so plain typing inside a block does not rewrite its DOM. */
function inlineTokenSignature(tokens) {
  if (!tokens || !tokens.length) return "";
  return tokens.map((t) => {
    let s = "";
    if (t.code) s += "c";
    if (t.pageRef) s += `p:${t.pageRef};`;
    if (t.link) s += `l:${t.link};`;
    if (t.strike) s += "s";
    if (t.highlight) s += `h:${t.highlight};`;
    if (t.color) s += `f:${t.color};`;
    if (t.underline) s += "u";
    if (t.italic) s += "i";
    if (t.bold) s += "b";
    return s || "-";
  }).join("|");
}

function inlineHtmlFromTokens(tokens) {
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

/** Render inline markdown into an editable and remember its structural sig. */
function setEditableInlineHtml(editable, text) {
  const tokens = inlineTokensFor(text || "");
  editable.innerHTML = inlineHtmlFromTokens(tokens);
  editable.__inlineSig = inlineTokenSignature(tokens);
}

const PLAIN_INLINE_RE = /[*~`<\[\]]|baseless:\/\//;

/** Live inline formatting while typing: only touch the contenteditable DOM
 *  when the markdown formatting structure actually changes. Plain keystrokes
 *  keep the browser's native text editing (no innerHTML swap, no caret work). */
function syncEditableInlineRendering(editable, markdown) {
  if (!editable || !editable.isConnected) return;
  const text = markdown == null ? "" : String(markdown);
  const plainDom = editable.children.length === 0;
  if (plainDom && !PLAIN_INLINE_RE.test(text)) {
    editable.__inlineSig = text ? "-" : "";
    return;
  }
  const tokens = inlineTokensFor(text);
  const sig = inlineTokenSignature(tokens);
  if (editable.__inlineSig === sig) return;
  const structured = tokens.some((t) => t.code || t.pageRef || t.link || t.strike || t.highlight || t.color || t.underline || t.italic || t.bold);
  if (plainDom && !structured) {
    // Still plain source (e.g. typing an incomplete ** marker): leave the DOM
    // and caret untouched; the markers stay visible as typed.
    editable.__inlineSig = sig;
    return;
  }
  const caretOff = caretOffsetInEditable(editable);
  const selectedOff = caretOff == null ? selectionOffsetsInEditable(editable) : null;
  editable.innerHTML = inlineHtmlFromTokens(tokens);
  editable.__inlineSig = sig;
  const range = document.createRange();
  if (caretOff != null) {
    const pt = pointAtTextOffset(editable, caretOff);
    range.setStart(pt.node, pt.offset);
    range.collapse(true);
  } else if (selectedOff) {
    const startPt = pointAtTextOffset(editable, selectedOff.start);
    const endPt = pointAtTextOffset(editable, selectedOff.end);
    range.setStart(startPt.node, startPt.offset);
    range.setEnd(endPt.node, endPt.offset);
  } else {
    range.selectNodeContents(editable);
    range.collapse(false);
  }
  const sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(range);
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
  tokenizeInlineRange(text, 0, text.length, tokens);
}

/** Index-based recursive inline tokenizer (avoids O(n²) substring slicing). */
function tokenizeInlineRange(text, from, to, tokens) {
  let plain = "";
  const pushPlain = () => { if (plain) { tokens.push({ text: plain }); plain = ""; } };
  const nested = (start, end, apply) => {
    const tokStart = tokens.length;
    tokenizeInlineRange(text, start, end, tokens);
    for (let k = tokStart; k < tokens.length; k++) apply(tokens[k]);
  };
  let i = from;
  while (i < to) {
    const ch = text[i];
    if (ch === "`") {
      const end = text.indexOf("`", i + 1);
      if (end > i + 1 && end < to) { pushPlain(); tokens.push({ text: text.slice(i + 1, end), code: true }); i = end + 1; continue; }
    }
    if (ch === "<" && text.startsWith("<u>", i)) {
      const end = text.indexOf("</u>", i + 3);
      if (end > i + 3 && end < to) { pushPlain(); nested(i + 3, end, (t) => { t.underline = true; }); i = end + 4; continue; }
    }
    if (ch === "<" && text.startsWith("<mark data-color=\"", i)) {
      const prefixLen = "<mark data-color=\"".length;
      const q = text.indexOf("\"", i + prefixLen);
      if (q > i + prefixLen && q + 2 <= to && text.startsWith("\">", q)) {
        const color = text.slice(i + prefixLen, q);
        const innerStart = q + 2;
        const end = text.indexOf("</mark>", innerStart);
        if (end > innerStart && end < to) {
          pushPlain();
          const c = HIGHLIGHT_COLORS.includes(color) ? color : "yellow";
          nested(innerStart, end, (t) => { t.highlight = c; });
          i = end + 7;
          continue;
        }
      }
    }
    if (ch === "<" && text.startsWith("<span data-color=\"", i)) {
      const prefixLen = "<span data-color=\"".length;
      const q = text.indexOf("\"", i + prefixLen);
      if (q > i + prefixLen && q + 2 <= to && text.startsWith("\">", q)) {
        const color = text.slice(i + prefixLen, q);
        const innerStart = q + 2;
        const end = text.indexOf("</span>", innerStart);
        if (end > innerStart && end < to) {
          pushPlain();
          const c = HIGHLIGHT_COLORS.includes(color) ? color : "yellow";
          nested(innerStart, end, (t) => { t.color = c; });
          i = end + 7;
          continue;
        }
      }
    }
    if (ch === "~" && text.startsWith("~~", i)) {
      const end = text.indexOf("~~", i + 2);
      if (end > i + 2 && end < to) { pushPlain(); nested(i + 2, end, (t) => { t.strike = true; }); i = end + 2; continue; }
    }
    if (ch === "[" && text.startsWith("[[", i)) {
      const end = text.indexOf("]]", i + 2);
      if (end > i + 2 && end < to) {
        const id = text.slice(i + 2, end);
        if (/^[A-Za-z0-9_-]+$/.test(id)) {
          pushPlain(); tokens.push({ text: id, pageRef: id }); i = end + 2; continue;
        }
      }
    }
    if (ch === "[") {
      const close = text.indexOf("](", i + 1);
      if (close > i + 1 && close < to) {
        const urlEnd = text.indexOf(")", close + 2);
        if (urlEnd > close + 2 && urlEnd < to) {
          const label = text.slice(i + 1, close);
          const url = text.slice(close + 2, urlEnd);
          if (label && url && !url.includes(" ")) {
            pushPlain(); nested(i + 1, close, (tok) => { tok.link = url; }); i = urlEnd + 1; continue;
          }
        }
      }
    }
    if (ch === "*" && text.startsWith("***", i)) {
      const end = text.indexOf("***", i + 3);
      if (end > i + 3 && end < to) { pushPlain(); nested(i + 3, end, (t) => { t.bold = true; t.italic = true; }); i = end + 3; continue; }
    }
    if (ch === "*" && text.startsWith("**", i)) {
      const end = text.indexOf("**", i + 2);
      if (end > i + 2 && end < to) { pushPlain(); nested(i + 2, end, (t) => { t.bold = true; }); i = end + 2; continue; }
    }
    if (ch === "*" && !text.startsWith("**", i)) {
      const end = text.indexOf("*", i + 1);
      if (end > i + 1 && end < to) { pushPlain(); nested(i + 1, end, (t) => { t.italic = true; }); i = end + 1; continue; }
    }
    plain += ch;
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
  if (text.length >= 3 && /^\+{3,}$/.test(text)) return { type: "step", text: "", checked: false };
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
  const path = String(rel).replace(/\\/g, "/").replace(/^\/+/, "");
  return "baseless-asset://workspace/" + path.split("/").map((seg) => encodeURIComponent(seg)).join("/");
}

/** Render an element's icon (emoji or image) or an empty placeholder. */
function renderIconEl(icon, iconImage, opts = {}) {
  const extra = opts.className ? " " + opts.className : "";
  if (iconImage) {
    return el("img", { class: `el-icon el-icon-img${extra}`, src: attachmentUrl(iconImage), alt: "icon" });
  }
  if (icon && typeof icon === "string" && icon.startsWith("material:")) {
    const name = icon.slice("material:".length);
    const colorClass = contentSettings().allow_icon_colors ? (HIGHLIGHT_COLORS.includes(opts.color) ? ` ic-${opts.color}` : "") : "";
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
  const policy = contentSettings();
  let req = { ...(payload || {}) };
  if (req.image_base64) {
    if (!policy.allow_icon_images) { showToast("Image icons are disabled in this workspace"); return; }
    if (!canStoreFile(policy, "images")) { showToast("Image files are disabled in this workspace"); return; }
    const processed = await compressImageForStorage(req.filename || "icon.png", req.image_base64, req.mime || "");
    req = { ...req, image_base64: processed.base64, filename: processed.name || "icon.webp" };
  }
  if (typeof req.icon === "string" && !req.icon.startsWith("material:") && !policy.allow_emojis) {
    showToast("Emoji icons are disabled in this workspace");
    return;
  }
  if (!policy.allow_icon_colors) req.icon_color = null;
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
      resolve(base64PayloadFromDataUrl(fr.result));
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
            title: v.slice("material:".length).replace(/[-_]/g, " "),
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
  const bulkPick = typeof iconPicker.onPick === "function";
  const allowEmojis = contentSettings().allow_emojis;
  const allowIconImages = contentSettings().allow_icon_images && iconPicker.allowImage !== false;
  const allowIconColors = contentSettings().allow_icon_colors;
  const commitIcon = async (payload) => {
    if (bulkPick) {
      const cb = iconPicker?.onPick;
      const next = { ...(payload || {}) };
      if (!allowIconColors) next.icon_color = null;
      closeIconPicker();
      if (typeof cb === "function") cb(next);
      return;
    }
    await applyIcon(kind, id, payload);
  };
  let tab = iconPicker.tab || (allowEmojis ? "emoji" : "material");
  if (tab === "emoji" && !allowEmojis) tab = "material";
  if (tab === "image" && !allowIconImages) tab = "material";
  iconPicker.tab = tab;

  const pop = el("div", { class: "icon-picker", style: `left:${x}px; top:${y}px` });

  const tabBtn = (key, label) =>
    el("button", { class: `icon-tab${tab === key ? " active" : ""}`, onmousedown: (e) => { e.preventDefault(); iconPicker.tab = key; iconPicker.pending = null; renderIconPicker(); } }, label);
  const tabs = el("div", { class: "icon-tabs" },
    ...(allowEmojis ? [tabBtn("emoji", "Emoji")] : []),
    tabBtn("material", "Icons"),
    ...(allowIconImages ? [tabBtn("image", "Image")] : []),
  );

  // Search filter (emoji / icons tabs only).
  const search = el("input", {
    class: "icon-search", type: "text",
    placeholder: tab === "emoji" ? "Search emoji… (e.g. rocket, smile)" : "Search icons… (e.g. home, rocket)",
    value: iconPicker.query || "",
  });
  const grid = el("div", { class: "icon-grid" });

  const pick = (value) => {
    // Emoji are always full-colour: apply straight away, no colour step.
    // Monochrome icons still ask for a colour, unless the workspace
    // disallows coloured icons (then they use the theme default).
    if (!String(value).startsWith("material:") || !allowIconColors) {
      commitIcon({ icon: value, icon_color: null });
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
      const titleCase = (n) => n.replace(/[-_]/g, " ");
      let list;
      if (!query) list = TABLER_ICONS;
      else {
        const scored = [];
        for (const n of TABLER_ICONS) {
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
    if (!allowIconColors) return null;
    if (!iconPicker.pending) return null;
    const pendingEl = renderIconEl(iconPicker.pending, null, { className: "pending-icon", color: iconPicker.color });
    const swatches = [
      el("button", { class: "icon-color-swatch ic-default", title: "Default", onmousedown: (e) => { e.preventDefault(); commitIcon({ icon: iconPicker.pending, icon_color: null }); } }),
      ...HIGHLIGHT_COLORS.map((c) => el("button", {
        class: `icon-color-swatch ic-${c}`,
        title: c,
        onmousedown: (e) => { e.preventDefault(); commitIcon({ icon: iconPicker.pending, icon_color: c }); },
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
  const mediaIconBtn = el("button", { class: "small-btn icon-media-btn", type: "button", onmousedown: (ev) => { ev.preventDefault(); ev.stopPropagation(); closeIconPicker(); openMediaLibraryPicker({ kind: "image", title: "Choose icon image", onPick: async (path) => { await applyIcon(kind, id, { image_path: path }); } }); } }, "Choose from Media library…");
  const imageTab = el("div", { class: "icon-image-tab" },
    currentEl?.icon_image
      ? el("div", { class: "icon-image-preview" }, el("img", { src: attachmentUrl(currentEl.icon_image), alt: "" }), el("span", { class: "rootline" }, "Current image icon"))
      : null,
    drop,
    mediaIconBtn,
  );
  const imageHint = el("div", { class: "icon-image-hint" }, "Upload an image to use as the icon (stored as a content-addressed attachment).");

  const removeBtn = el("button", { class: "small-btn icon-remove", title: "Clear this icon", onmousedown: (ev) => { ev.preventDefault(); commitIcon({ icon: null }); } }, "Clear icon");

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

/** Open the shared icon picker in bulk mode; choosing an emoji/icon/colour
 *  (or Clear icon) calls `onPick` with a set_icon payload instead of writing
 *  to a single page. */
function openBulkIconPicker(anchor, onPick) {
  const r = anchor.getBoundingClientRect();
  iconPicker = {
    kind: "bulk", id: "", x: Math.round(r.left), y: Math.round(r.bottom + 6),
    tab: "emoji", query: "", color: null, pending: null, onPick, allowImage: false,
  };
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

/** Shift-click extends the current text selection from its fixed anchor to the click. */
function extendCaretSelection(e) {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return false;
  const anchorNode = sel.anchorNode;
  const anchorOffset = sel.anchorOffset;
  const anchorEl = anchorNode && (anchorNode.nodeType === Node.ELEMENT_NODE ? anchorNode : anchorNode.parentElement);
  const anchorEditable = anchorEl?.closest?.('[contenteditable="true"]');
  if (!anchorEditable) return false;
  const pos = pointToCaret(e.clientX, e.clientY);
  if (!pos) return false;
  const posEl = pos.node.nodeType === Node.ELEMENT_NODE ? pos.node : pos.node.parentElement;
  if (!posEl?.closest?.('[contenteditable="true"]')) return false;
  e.preventDefault();
  e.currentTarget?.focus?.();
  sel.setBaseAndExtent(anchorNode, anchorOffset, pos.node, pos.offset);
  return true;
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
  const caretOffset = before.toString().length + insertText.length;
  // Drop every block after the start block up to and including the end block.
  blocks.splice(startIdx + 1, endIdx - startIdx);
  startBlock.text = mergedText;
  sel.removeAllRanges();
  blocksCommit();
  rerenderMain();
  focusBlock(startBlock.__uid, "start", caretOffset);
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
  } else if (kind === "highlight" || kind === "color") {
    if (!value) add = false;
    else add = !allTokens.every((t) => t[kind] === value);
  } else if (kind === "link") {
    add = !allTokens.every((t) => t[kind] === value);
  }
  const applyTokens = (tokens) => {
    for (const t of tokens) {
      if (kind === "bold") t.bold = add;
      else if (kind === "italic") t.italic = add;
      else if (kind === "underline") t.underline = add;
      else if (kind === "strike") t.strike = add;
      else if (kind === "highlight") { if (add && value) t.highlight = value; else delete t.highlight; }
      else if (kind === "color") { if (add && value) t.color = value; else delete t.color; }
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
  selectPlainOffsets(startBlock.block.__uid, startOff, endBlock.block.__uid, endOff);
  rerenderFormatBar();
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
  const rows = [...document.querySelectorAll(".block-editor .block-row[data-block-uid]")];
  const remaining = editorBlocks().filter((b) => !groupUids.has(String(b.__uid)));
  // Map the row under the pointer back to its index in the block array so
  // hidden structural blocks (Slides divider headers, column wrappers) do not
  // throw off the insertion index.
  let insertAt = remaining.length;
  let indicatorY = null;
  for (const row of rows) {
    if (groupUids.has(String(row.dataset.blockUid))) continue;
    const r = row.getBoundingClientRect();
    if (!r.height) continue;
    if (clientY <= r.top + r.height / 2) {
      const idx = remaining.findIndex((b) => String(b.__uid) === String(row.dataset.blockUid));
      if (idx >= 0) insertAt = idx;
      indicatorY = r.top;
      break;
    }
    indicatorY = r.bottom;
  }
  if (indicatorY === null) {
    const ed = document.querySelector(".block-editor");
    indicatorY = ed ? ed.getBoundingClientRect().top : 0;
  }
  blockDrag.indicatorY = indicatorY;
  blockDrag.dropIndex = insertAt;
  return insertAt;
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

/** Sidebar page row under the pointer while dragging a block handle. */
function sidebarPageDropTarget(clientX, clientY, sourcePageId) {
  const under = document.elementFromPoint(clientX, clientY);
  const row = under?.closest?.('.sidebar-row[data-kind="page"][data-id], .compact-recent-btn[data-kind="page"][data-id]');
  if (!row) return null;
  const pageId = row.getAttribute("data-id") || row.dataset.id || "";
  if (!pageId || pageId === sourcePageId) return null;
  return { pageId, row };
}

/** Move dragged block(s) from the open source page to the end of another
 *  page (dragging onto a sidebar page row, ADR-0071). Saves the target first;
 *  if saving the source fails, restores the target before reporting. */
async function moveBlocksToSidebarPage(sourcePageId, targetPageId, movedUids) {
  const sel = state.selection;
  if (sel.kind !== "page" || !sel.data || sel.id !== sourcePageId) return false;
  if (!targetPageId || targetPageId === sourcePageId) return false;
  if (currentReadonly()) { showToast("Read-only — cannot move blocks"); return false; }
  const uids = movedUids instanceof Set ? movedUids : new Set(movedUids || []);
  if (!uids.size) return false;
  clearTimeout(bodySaveTimer);
  const targetRes = await api.request("page", { id: targetPageId });
  if (!targetRes.ok || !targetRes.result) {
    showToast(`Could not move block: ${targetRes.error || "target page not found"}`);
    return false;
  }
  const target = targetRes.result;
  const targetTitle = typeof target.title === "string" ? target.title : "";
  const targetBlocksBefore = Array.isArray(target.blocks) ? target.blocks : [];
  const plan = planBlockMoveToPage(editorBlocks(), uids, targetBlocksBefore);
  if (!plan) return false;
  const saveTarget = await savePageRequest( {
    id: targetPageId, title: targetTitle, blocks: plan.targetBlocks,
    ...(target.content_hash ? { base_hash: target.content_hash } : {}),
  });
  if (!saveTarget.ok) {
    showToast(`Could not move block: ${saveTarget.error || "target save failed"}`);
    return false;
  }
  const saveSource = await savePageRequest( {
    id: sourcePageId, title: sel.data.title || "", blocks: plan.sourceBlocks,
  });
  if (!saveSource.ok) {
    const rollback = await savePageRequest( {
      id: targetPageId, title: targetTitle, blocks: targetBlocksBefore,
    });
    showToast(rollback.ok
      ? `Could not move block: ${saveSource.error || "source save failed"}`
      : `Could not move block and could not restore the target page: ${saveSource.error || "source save failed"}`);
    return false;
  }
  const all = editorBlocks();
  all.splice(0, all.length, ...plan.sourceBlocks);
  state.selectedBlocks.clear();
  for (const key of Object.keys(state.drawingRefs || {})) {
    if (key.startsWith(`${sourcePageId}:`) || key.startsWith(`${targetPageId}:`)) delete state.drawingRefs[key];
  }
  sel.data.title = saveSource.result.title;
  sel.data.properties = saveSource.result.properties;
  sel.data.body = saveSource.result.body;
  recordPageHistory(sourcePageId, saveSource.result.title, all, 0);
  await refresh();
  rerenderMain();
  const name = target.title || "Untitled";
  showToast(`Moved ${plan.movedCount} block${plan.movedCount === 1 ? "" : "s"} to ${name}`);
  return true;
}

/** Copy block(s) from the open source page to the end of another page.
 *  The source page and its editor state are left untouched. */
async function copyBlocksToPage(sourcePageId, targetPageId, movedUids) {
  const sel = state.selection;
  if (sel.kind !== "page" || !sel.data || sel.id !== sourcePageId) return false;
  if (!targetPageId || targetPageId === sourcePageId) return false;
  if (workspaceReadonly()) { showToast("Read-only — cannot copy blocks"); return false; }
  const uids = movedUids instanceof Set ? movedUids : new Set(movedUids || []);
  if (!uids.size) return false;
  const targetRes = await api.request("page", { id: targetPageId });
  if (!targetRes.ok || !targetRes.result) {
    showToast(`Could not copy block: ${targetRes.error || "target page not found"}`);
    return false;
  }
  const target = targetRes.result;
  const targetTitle = typeof target.title === "string" ? target.title : "";
  const targetBlocksBefore = Array.isArray(target.blocks) ? target.blocks : [];
  const plan = planBlockCopyToPage(editorBlocks(), uids, targetBlocksBefore);
  if (!plan) return false;
  const saveTarget = await savePageRequest( {
    id: targetPageId, title: targetTitle, blocks: plan.targetBlocks,
    ...(target.content_hash ? { base_hash: target.content_hash } : {}),
  });
  if (!saveTarget.ok) {
    showToast(`Could not copy block: ${saveTarget.error || "target save failed"}`);
    return false;
  }
  for (const key of Object.keys(state.drawingRefs || {})) {
    if (key.startsWith(`${targetPageId}:`)) delete state.drawingRefs[key];
  }
  await refresh();
  const name = target.title || "Untitled";
  showToast(`Copied ${plan.copiedCount} block${plan.copiedCount === 1 ? "" : "s"} to ${name}`);
  return true;
}

/** Searchable page picker for moving/copying selected blocks to another page. */
function chooseBlockTargetPage({ title = "Choose page", excludeId = "" } = {}) {
  return new Promise((resolve) => {
    document.querySelectorAll(".block-page-overlay").forEach((n) => n.remove());
    const overlay = el("div", { class: "confirm-overlay block-page-overlay" });
    const close = (value) => {
      overlay.remove();
      document.removeEventListener("keydown", onKey, true);
      resolve(value);
    };
    const pages = (state.elements || []).filter((e) => e && e.kind === "page" && e.id !== excludeId);
    let filtered = pages;
    const input = el("input", { class: "form-input block-page-search", type: "search", placeholder: "Search pages…", autocomplete: "off", "aria-label": "Search pages" });
    const listEl = el("div", { class: "block-page-list", role: "listbox", "aria-label": "Pages" });
    const draw = () => {
      const q = input.value.trim().toLowerCase();
      filtered = pages.filter((p) => !q || `${p.title || ""} ${p.id}`.toLowerCase().includes(q));
      if (!filtered.length) {
        listEl.replaceChildren(el("div", { class: "block-page-empty" }, "No pages found"));
        return;
      }
      listEl.replaceChildren(...filtered.map((p) => {
        const iconEl = renderIconEl(p.icon, p.icon_image, { className: "block-page-icon", color: p.icon_color });
        return el("button", {
          class: "block-page-option", type: "button", role: "option",
          onclick: (e) => { e.preventDefault(); close(p.id); },
        },
          iconEl || defaultTypeIcon("page", "block-page-icon"),
          el("span", { class: "block-page-title" }, p.title || "Untitled"),
          isElementPrivate(p) ? el("span", { class: "block-page-private" }, "Private") : null,
        );
      }));
    };
    const onKey = (e) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(null); }
    };
    input.addEventListener("input", draw);
    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const btns = [...listEl.querySelectorAll(".block-page-option")];
        if (!btns.length) return;
        e.preventDefault();
        const idx = btns.indexOf(document.activeElement);
        const next = e.key === "ArrowDown" ? (idx + 1) % btns.length : (idx <= 0 ? btns.length - 1 : idx - 1);
        btns[next].focus();
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        if (filtered[0]) close(filtered[0].id);
      }
    });
    overlay.append(el("div", { class: "confirm-dialog block-page-picker", role: "dialog", "aria-label": title },
      el("h3", {}, title),
      input,
      listEl,
      el("div", { class: "form-actions" },
        el("button", { class: "small-btn", type: "button", onclick: () => close(null) }, "Cancel"),
      ),
    ));
    overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(null); });
    document.addEventListener("keydown", onKey, true);
    document.body.append(overlay);
    draw();
    requestAnimationFrame(() => input.focus());
  });
}

async function moveOrCopyWithBlocksToPage(mode, group) {
  const sel = state.selection;
  if (sel.kind !== "page" || !sel.id || !sel.data) return;
  const uids = new Set((group || []).map((b) => String(b.__uid)));
  if (!uids.size) return;
  const targetId = await chooseBlockTargetPage({
    title: mode === "copy" ? "Copy blocks to page" : "Move blocks to page",
    excludeId: sel.id,
  });
  if (!targetId) return;
  if (mode === "copy") await copyBlocksToPage(sel.id, targetId, uids);
  else await moveBlocksToSidebarPage(sel.id, targetId, uids);
}

function startBlockDrag(e, block, blocks) {
  const handle = e.currentTarget;
  const startX = e.clientX;
  const startY = e.clientY;
  const groupUids = dragGroupUids(block.__uid);
  blockDrag = { uid: block.__uid, groupUids, startX, startY, dragging: false, dropIndex: null, indicatorY: null, pageDrop: null, pageDropRow: null };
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
    // Sidebar page drop: dragging onto a page row moves the block(s) to the
    // end of that page's document instead of reordering the editor.
    const sourcePageId = state.selection.kind === "page" ? state.selection.id : null;
    const pageTarget = sourcePageId ? sidebarPageDropTarget(ev.clientX, ev.clientY, sourcePageId) : null;
    if (pageTarget) {
      if (blockDrag.pageDropRow !== pageTarget.row) {
        blockDrag.pageDropRow?.classList.remove("block-page-target");
        blockDrag.pageDropRow = pageTarget.row;
        blockDrag.pageDropRow.classList.add("block-page-target");
      }
      blockDrag.pageDrop = { pageId: pageTarget.pageId };
      blockDrag.columnDrop = null;
      blockDrag.columnInsert = null;
      document.querySelector(".col-drop-indicator")?.remove();
      document.querySelectorAll(".column-drop-target").forEach((r) => r.classList.remove("column-drop-target", "left", "right"));
      removeDropIndicator();
      return;
    }
    if (blockDrag.pageDropRow) {
      blockDrag.pageDropRow.classList.remove("block-page-target");
      blockDrag.pageDropRow = null;
    }
    blockDrag.pageDrop = null;
    // Over the sidebar but not on another page (e.g. a database row or the
    // current page): cancel the editor drop instead of using a stale index.
    if (document.elementFromPoint(ev.clientX, ev.clientY)?.closest?.(".sidebar, .sidebar-hover-panel")) {
      blockDrag.columnDrop = null;
      blockDrag.columnInsert = null;
      blockDrag.dropIndex = null;
      document.querySelector(".col-drop-indicator")?.remove();
      document.querySelectorAll(".column-drop-target").forEach((r) => r.classList.remove("column-drop-target", "left", "right"));
      removeDropIndicator();
      return;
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

  const onUp = async () => {
    document.removeEventListener("mousemove", onMove);
    document.removeEventListener("mouseup", onUp);
    const d = blockDrag;
    blockDrag = null;
    document.body.classList.remove("dragging-block");
    document.querySelectorAll(".block-dragging").forEach((r) => r.classList.remove("block-dragging"));
    document.querySelectorAll(".sidebar-row.block-page-target, .compact-recent-btn.block-page-target").forEach((r) => r.classList.remove("block-page-target"));
    document.querySelector(".col-drop-indicator")?.remove();
    document.querySelectorAll(".column-drop-target").forEach((r) => r.classList.remove("column-drop-target", "left", "right"));
    removeDropIndicator();
    if (!d) return;
    if (d.dragging && d.pageDrop) {
      const sourcePageId = state.selection.kind === "page" ? state.selection.id : null;
      if (sourcePageId) await moveBlocksToSidebarPage(sourcePageId, d.pageDrop.pageId, d.groupUids);
      return;
    }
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

function clearBlockSelection(opts = {}) {
  if (state.selectedBlocks.size === 0) return;
  const selected = [...state.selectedBlocks];
  const active = state.activeBlockUid;
  state.selectedBlocks.clear();
  document.querySelectorAll(".block-row.block-selected").forEach((r) => r.classList.remove("block-selected"));
  // Escape / clicking empty space should leave the caret in a block so
  // keyboard navigation keeps working without reaching for the mouse.
  if (opts.restoreFocus) {
    const uid = selectionEscapeFocusUid(editorBlocks(), selected, active);
    if (uid) focusBlock(uid, "end");
  }
}

function selectedBlockUidsInOrder() {
  return editorBlocks().filter((b) => state.selectedBlocks.has(String(b.__uid))).map((b) => String(b.__uid));
}

/** Delete all marquee-selected blocks (keeps one empty paragraph if all go). */
function deleteSelectedBlocks() {
  const uids = new Set(selectedBlockUidsInOrder());
  if (uids.size === 0) return;
  const all = editorBlocks();
  const indices = [];
  all.forEach((b, i) => { if (uids.has(String(b.__uid))) indices.push(i); });
  const { blocks: next, focus } = deleteBlocksAt(all, indices);
  all.splice(0, all.length, ...next);
  state.selectedBlocks.clear();
  blocksCommit();
  rerenderMain();
  if (focus) {
    const target = next[focus.index];
    if (target && navKind(target.type) === "text") focusBlock(target.__uid, focus.caret);
    else if (target) selectBlockForKeyboard(target.__uid);
  }
}

// ---- Clipboard for block selections: copy / cut / paste -------------------
let appClipboard = null; // { blocks: [{type,text,checked,depth}], text: "markdown" }

/** Markdown-ish text for a block (for the system clipboard). */
function blockMarkdownForClipboard(b) {
  const t = b.text || "";
  const md = (() => {
    switch (b.type) {
      case "h1": return `# ${t}`;
      case "h2": return `## ${t}`;
      case "h3": return `### ${t}`;
      case "h4": return `#### ${t}`;
      case "bullet": return `${"  ".repeat(b.depth || 0)}- ${t}`;
      case "numbered": return `${"  ".repeat(b.depth || 0)}1. ${t}`;
      case "todo": return `${"  ".repeat(b.depth || 0)}- [${b.checked ? "x" : " "}] ${t}`;
      case "quote": return `> ${t}`;
      case "spoiler": return "```spoiler\n" + t + "\n```";
      case "code": {
        const info = [b.lang || "", b.line_numbers ? "linenos" : "", b.preview_only ? "preview" : ""].filter(Boolean).join(" ");
        return "```" + info + "\n" + t + "\n```";
      }
      case "divider": return "---";
      case "step": return "+++";
      case "raw": return t;
      case "table": return "```table\n" + t + "\n```";
      case "paragraph": return t === "" ? EMPTY_PARAGRAPH_MARKER : t;
      default: return t;
    }
  })();
  const caption = captionMarkdown(b);
  return caption ? `${md}\n${caption}` : md;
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
      if (b.preview_only) c.preview_only = true;
    }
    if (b.caption) c.caption = b.caption;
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
  const indices = [];
  all.forEach((b, i) => { if (set.has(String(b.__uid))) indices.push(i); });
  const { blocks: next, focus } = deleteBlocksAt(all, indices);
  all.splice(0, all.length, ...next);
  state.selectedBlocks.clear();
  blocksCommit();
  rerenderMain();
  if (focus) {
    const target = next[focus.index];
    if (target && navKind(target.type) === "text") focusBlock(target.__uid, focus.caret);
    else if (target) selectBlockForKeyboard(target.__uid);
  }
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
      if (b.preview_only) nb.preview_only = true;
    }
    if (b.caption) nb.caption = b.caption;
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
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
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
      // A plain click on empty space clears the block selection and returns
      // keyboard focus to the page.
      clearBlockSelection({ restoreFocus: true });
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
  if (t.closest('[contenteditable="true"], button, input, textarea, select, a, .props-panel, .icon-btn, .block-menu, .page-menu, .fmt-bar, .icon-picker, .slash-menu, .linkpage-picker, .sidebar, .topstrip, .slide-section-head')) return;
  startMarquee(e);
}, true);

// Dragging on a database table row/background or a list row draws a
// row-selection rectangle. Interactive controls are excluded so editing and
// drag-reordering keep working normally; list rows are buttons, so their drag
// gesture is pending until movement starts and the follow-up click is
// suppressed after a real drag.
document.addEventListener("mousedown", (e) => {
  if (e.button !== 0 || rowMarquee) return;
  if (state.selection.kind !== "database" || !state.selection.data || state.revision) return;
  const t = e.target;
  if (!(t instanceof Element)) return;
  let editor = t.closest(".db-table-editor");
  if (!editor) {
    if (!t.closest("main.main")) return;
    editor = document.querySelector("main.main .db-table-editor");
    if (!editor) return;
  }
  const list = t.closest(".db-list[data-table-id]");
  if (list) {
    const tableId = list.dataset.tableId;
    const listItem = t.closest(".db-list-item[data-row-id]");
    if (listItem) {
      const innerControl = t.closest('input, textarea, select, a, [contenteditable="true"]');
      if (innerControl) return;
      const innerButton = t.closest("button");
      if (innerButton && innerButton !== listItem) return;
      startRowMarquee(e, tableId, { fromRowClick: true });
      return;
    }
    if (t.closest('button, input, textarea, select, a, [contenteditable="true"]')) return;
    startRowMarquee(e, tableId);
    return;
  }
  const grid = t.closest("table.db-grid[data-table-id]");
  if (grid) {
    const tr = t.closest("tbody tr[data-row-id]");
    if (!tr) return;
    if (t.closest('input, textarea, select, button, a, [contenteditable="true"], .cell-row-handle, .cell-row-check, .cell-title-inner, .cell-pills-btn, .place-btn, .prop-check, .cell-relation-edit, .cell-add-btn')) return;
    startRowMarquee(e, grid.dataset.tableId);
    return;
  }
  // Blank table/list/view area (below rows, the right-hand filler, scroll
  // wrapper, or the main margin around the database) starts a selection square.
  if (t.closest('button, input, textarea, select, a, [contenteditable="true"], thead, .db-view-bar, .db-sort-bar, .db-sel-bar, .db-view-tabs, .db-group-head, .db-load-more-row, .db-add-row, .placeholder, .view-title-row, .cover, .page-cover, .props-panel, .icon-btn, .page-menu, .fmt-bar')) return;
  const anyGrid = editor.querySelector("table.db-grid[data-table-id]");
  const anyList = editor.querySelector(".db-list[data-table-id]");
  const scope = anyGrid || anyList;
  if (!scope) return;
  startRowMarquee(e, scope.dataset.tableId);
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
    if (isMermaidLang(block.lang)) {
      menu.append(item(`${block.preview_only ? "✓ " : ""}Hide code`, () => {
        if (block.preview_only) delete block.preview_only;
        else block.preview_only = true;
        closeBlockMenu();
        blocksCommit();
        rerenderMain();
      }));
    }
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

  if (!multi && block.type === "drawing") {
    menu.append(
      item(`${blockIsFullWidth(block) ? "✓ " : ""}Full width`, () => {
        closeBlockMenu();
        toggleBlockFullWidth(block, blocks);
        blocksCommit();
        rerenderMain();
      }),
      el("div", { class: "menu-sep" }),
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

  if (!multi && block.type === "spoiler") {
    const spoilerShown = state.revealedSpoilers.has(String(block.__uid));
    menu.append(
      item(spoilerShown ? "Hide spoiler" : "Show spoiler", () => {
        closeBlockMenu();
        setSpoilerRevealed(block, !spoilerShown, { focus: !spoilerShown, select: spoilerShown });
      }),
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

  const moveBlocked = currentReadonly();
  const copyBlocked = workspaceReadonly();
  menu.append(
    item("Move to page…", () => {
      if (moveBlocked) return;
      closeBlockMenu();
      void moveOrCopyWithBlocksToPage("move", group);
    }, moveBlocked ? "disabled" : ""),
    item("Copy to page…", () => {
      if (copyBlocked) return;
      closeBlockMenu();
      void moveOrCopyWithBlocksToPage("copy", group);
    }, copyBlocked ? "disabled" : ""),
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
    const turnTypes = ["paragraph", "h1", "h2", "h3", "h4", "bullet", "numbered", "todo", "quote", "spoiler", "code", "math", "graph", "divider", "step", "table"];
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
    if (type === "spoiler") state.revealedSpoilers.add(String(block.__uid));
    if (type === "divider" || type === "step") block.text = "";
    if (type === "table") block.text = serializeTable(createTable(3, 3));
    if (type === "todo") block.checked = !!block.checked;
    if (type !== "paragraph" && type !== "divider" && type !== "step" && block.depth) block.depth = block.depth;
    if (wasTable && type !== "table") block.text = "";
  }
  closeBlockMenu();
  blocksCommit();
  rerenderMain();
  if (type !== "divider" && type !== "step" && type !== "table") focusBlock(blocks[0].__uid, "end");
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
  state.slidesHeaderIndex = null;
  if (state.activeBlockUid === uid) return;
  state.activeBlockUid = uid;
  for (const row of document.querySelectorAll(".block-row")) {
    row.classList.toggle("block-active", row.dataset.blockUid === String(uid));
  }
  if (isSlidesPageData(state.selection && state.selection.data)) scheduleSlidesPreviewUpdate();
}

/** Recompute numbered-list markers in place after inserting/splitting items. */
function refreshNumberedMarkers(blocks) {
  const list = Array.isArray(blocks) ? blocks : editorBlocks();
  for (const row of document.querySelectorAll(".block-editor .block-row.block-numbered")) {
    const block = list.find((b) => String(b && b.__uid) === String(row.dataset.blockUid));
    if (!block) continue;
    const index = list.indexOf(block);
    const depth = block.depth || 0;
    let n = 1;
    for (let i = index - 1; i >= 0 && list[i].type === "numbered"; i--) {
      const d = list[i].depth || 0;
      if (d < depth) break;
      if (d === depth) n++;
    }
    const marker = row.querySelector(".block-marker");
    if (marker) marker.textContent = `${n}.`;
  }
}

/** Replace one block row in place (no page rebuild, so scroll/async blocks stay put). */
function replaceBlockRowInPlace(block, blocks) {
  const row = document.querySelector(`.block-row[data-block-uid="${block.__uid}"]`);
  if (!row) return false;
  const fresh = renderBlockRow(block, blocks.indexOf(block), blocks);
  markMainStale(row);
  row.replaceWith(fresh);
  refreshNumberedMarkers(blocks);
  return true;
}

/** Insert a new block row directly after its sibling without rerendering the page. */
function insertBlockRowInPlace(block, next, blocks) {
  const row = document.querySelector(`.block-row[data-block-uid="${block.__uid}"]`);
  if (!row || (block.columns || 0) >= 2) return false;
  const nextRow = renderBlockRow(next, blocks.indexOf(next), blocks);
  row.after(nextRow);
  refreshNumberedMarkers(blocks);
  return true;
}

/** Show/hide a spoiler row in place (session-only reveal state) and move
 *  focus into its text when shown, or select the block when hidden. */
function setSpoilerRevealed(block, revealed, opts = {}) {
  const uid = String(block.__uid);
  if (revealed) state.revealedSpoilers.add(uid);
  else state.revealedSpoilers.delete(uid);
  if (!replaceBlockRowInPlace(block, editorBlocks())) rerenderMain();
  if (revealed) {
    if (opts.focus !== false) focusBlock(block.__uid, opts.caret || "end");
  } else if (opts.select) {
    selectBlockForKeyboard(block.__uid);
  }
}

/** Append a block row at the end of the editor, before the "+ New block" /
 *  "+ New slide" affordance row. */
function appendBlockRowToEditor(block, blocks) {
  const add = document.querySelector(".block-editor > .block-add-row, .block-editor > .block-add");
  if (!add) return false;
  if (add.closest(".slides-accordion")) {
    const sections = document.querySelectorAll(".slides-accordion .slide-section");
    const last = sections[sections.length - 1];
    if (!last) return false;
    const idx = Math.trunc(Number(last.dataset.slideIndex)) || 0;
    if (slidesCollapsedSet().delete(idx)) {
      last.classList.remove("collapsed");
      const btn = last.querySelector(".slide-collapse-btn");
      if (btn) {
        btn.setAttribute("aria-expanded", "true");
        btn.title = "Collapse slide";
        btn.setAttribute("aria-label", "Collapse slide");
      }
    }
    const body = last.querySelector(".slide-section-body");
    if (!body) return false;
    body.querySelector(".slide-section-empty")?.remove();
    body.append(renderBlockRow(block, blocks.indexOf(block), blocks));
    refreshNumberedMarkers(blocks);
    return true;
  }
  const row = renderBlockRow(block, blocks.indexOf(block), blocks);
  add.before(row);
  refreshNumberedMarkers(blocks);
  return true;
}

/** Add a new slide to a Slides page: separator (when needed) + empty paragraph. */
function appendNewSlideToEditor() {
  if (currentReadonly()) return;
  const data = blockEditorData();
  if (!data) return;
  const plan = newSlideAppendPlan(data.blocks);
  if (!plan.length) return;
  const accordion = !!document.querySelector(".block-editor.slides-accordion");
  let inPlace = true;
  let focusTarget = null;
  for (const spec of plan) {
    const b = newBlock(spec.type, spec.text || "");
    b.__uid = data.__uid.next++;
    data.blocks.push(b);
    if (spec.type === "paragraph") focusTarget = b;
    if (!accordion && !appendBlockRowToEditor(b, data.blocks)) inPlace = false;
  }
  if (accordion) {
    const newIndex = splitSlides(data.blocks).length - 1;
    slidesCollapsedSet().delete(newIndex);
    state.slidesHeaderIndex = null;
  }
  blocksCommit();
  if (!inPlace || accordion) rerenderMain();
  if (focusTarget) focusBlock(focusTarget.__uid, "end");
  else updateSlidesPreview();
}

function insertBlockBelow(block, blocks) {
  const idx = blocks.indexOf(block);
  const nb = newBlock("paragraph", "");
  nb.__uid = blockEditorData().__uid.next++;
  blocks.splice(idx + 1, 0, nb);
  blocksCommit();
  if (insertBlockRowInPlace(block, nb, blocks)) {
    focusBlock(nb.__uid, "end");
    return;
  }
  rerenderMain();
  focusBlock(nb.__uid, "end");
}




/** Render the code block component: language picker (top-left), copy (top-right),
 *  optional line-number gutter, highlighted <pre> behind a transparent textarea,
 *  and Mermaid actions (hide code, save SVG, fullscreen viewer). */
function renderCodeBlock(block, uid, blocks) {
  const text = block.text || "";
  const lang = block.lang || "";
  const isMermaid = isMermaidLang(lang);
  const isChart = isChartLang(lang);
  const previewOnly = isMermaid && block.preview_only === true;
  const chartHidden = isChart && block.__chartShowCode !== true;
  const codeBlockEl = el("div", {
    class: `code-block${isMermaid ? " is-mermaid" : ""}${isChart ? " is-chart" : ""}${previewOnly || chartHidden ? " code-hidden" : ""}${isChart && block.__chartShowCode === true ? " chart-code-visible" : ""}`,
  });
  const chartHost = el("div", { class: "chart-preview", "data-chart-preview": "", "aria-label": "Chart preview" });
  chartHost.hidden = !isChart;

  // Top-left: language selector.
  const select = el("select", { class: "code-lang", title: "Language" },
    ...CODE_LANGUAGES.map(([val, label]) => el("option", { value: val, selected: val === lang ? "selected" : null }, label)),
  );
  select.addEventListener("change", () => {
    block.lang = select.value || undefined;
    if (!block.lang) delete block.lang;
    if (!isMermaidLang(block.lang)) {
      delete block.preview_only;
      delete block.line_numbers;
      delete block.__mermaidBg;
    }
    updateCodeHighlight(codeBlockEl, block.text || "", block.lang);
    if (isMermaidLang(block.lang)) {
      codeBlockEl.classList.add("is-mermaid");
      const host = codeBlockEl.querySelector(".mermaid-preview");
      if (host) { host.hidden = false; scheduleMermaidRender(host, block.text || "", true); }
    }
    syncMermaidControls();
    if (isChartLang(block.lang)) scheduleChartRender(chartHost, block.text || "", true);
    syncChartControls();
    blocksCommit();
    codeInput.focus();
  });

  // Top-right: copy to clipboard.
  const copyBtn = el("button", {
    class: "code-copy mi", type: "button", title: "Copy code", "aria-label": "Copy code",
    onmousedown: (e) => {
      e.preventDefault();
      try { navigator.clipboard.writeText(block.text || "").catch(() => {}); } catch { /* ignore */ }
      showToast("Copied code");
    },
  }, "content_copy");

  // Mermaid-only buttons: hide source, save SVG, fullscreen viewer.
  const toggleCodeBtn = el("button", {
    class: "code-mermaid-btn mi code-mermaid-toggle", type: "button",
    title: "Hide code and show only the diagram", "aria-label": "Hide code and show only the diagram",
    "aria-pressed": "false",
    onmousedown: (e) => {
      e.preventDefault();
      if (!isMermaidLang(block.lang)) return;
      if (block.preview_only) delete block.preview_only;
      else block.preview_only = true;
      syncMermaidControls();
      blocksCommit();
      if (!block.preview_only) codeInput.focus();
    },
  }, "code_off");
  const bgBtn = el("button", {
    class: "code-mermaid-btn mi code-mermaid-bg", type: "button",
    title: "Background color", "aria-label": "Background color",
    "aria-haspopup": "menu", "aria-expanded": "false",
    onmousedown: (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!isMermaidLang(block.lang)) return;
      openMermaidBgMenu(e.currentTarget, block.__mermaidBg || "default", (mode) => setMermaidBg(mode));
    },
  }, "format_color_fill");
  const saveSvgBtn = el("button", {
    class: "code-mermaid-btn mi code-mermaid-save", type: "button",
    title: "Save diagram as SVG", "aria-label": "Save diagram as SVG",
    onmousedown: (e) => {
      e.preventDefault();
      const host = codeBlockEl.querySelector(".mermaid-preview");
      void exportMermaidSvg(host, mermaidDiagramTitle());
    },
  }, "download");
  const fullBtn = el("button", {
    class: "code-mermaid-btn mi code-mermaid-fullscreen", type: "button",
    title: "View diagram full screen", "aria-label": "View diagram full screen",
    onmousedown: (e) => {
      e.preventDefault();
      openMermaidFullscreen(codeBlockEl.querySelector(".mermaid-preview"));
    },
  }, "fullscreen");

  const chartJsonBtn = el("button", {
    class: "code-mermaid-btn mi code-chart-json", type: "button",
    title: "Show JSON", "aria-label": "Show JSON", hidden: !isChart ? "" : null,
    onmousedown: (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!isChartLang(block.lang)) return;
      block.__chartShowCode = block.__chartShowCode !== true;
      syncChartControls();
      if (block.__chartShowCode) codeInput.focus();
    },
  }, "code");
  const chartBtn = el("button", {
    class: "code-mermaid-btn mi code-chart-settings", type: "button",
    title: "Configure chart", "aria-label": "Configure chart", hidden: !isChart ? "" : null,
    onmousedown: (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!isChartLang(block.lang)) return;
      void openChartConfigDialog(block.text || "", (newText) => {
        block.text = newText;
        const input = codeBlockEl.querySelector("textarea.code-input");
        if (input) input.value = newText;
        updateCodeHighlight(codeBlockEl, newText, block.lang);
        scheduleChartRender(chartHost, newText, true);
        syncChartControls();
        blocksCommit();
      });
    },
  }, "chart-bar");

  const toolbar = el("div", { class: "code-toolbar" },
    select, el("span", { class: "code-spacer" }), toggleCodeBtn, bgBtn, saveSvgBtn, fullBtn, chartBtn, chartJsonBtn, copyBtn);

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

  codeInput.addEventListener("input", () => {
    const newText = codeInput.value;
    block.text = newText;
    scheduleCodeHighlight(codeBlockEl, newText, block.lang);
    scheduleCodeAutoSize(codeInput);
    blocksCommit();
  });
  codeInput.addEventListener("scroll", () => {
    // Sync horizontal scroll with the highlight layer behind the textarea.
    pre.style.transform = `translateX(${-codeInput.scrollLeft}px)`;
  });
  codeInput.addEventListener("focus", () => setActiveBlock(uid));
  codeInput.addEventListener("keydown", (e) => onCodeKeydown(e, block, uid, blocks, codeInput));
  codeInput.addEventListener("blur", () => {
    if (codeInput.__stale || !codeInput.isConnected) return;
    block.text = codeInput.value;
    blocksCommit();
  });

  const mermaidHost = el("div", { class: "mermaid-preview", "aria-label": "Mermaid diagram preview" });
  mermaidHost.hidden = !isMermaid;
  const body = el("div", { class: "code-body" }, gutter, el("div", { class: "code-layers" }, pre, codeInput));
  codeBlockEl.append(toolbar, chartHost, body, mermaidHost);
  function syncChartControls() {
    const active = isChartLang(block.lang);
    chartBtn.hidden = !active;
    chartJsonBtn.hidden = !active;
    chartHost.hidden = !active;
    codeBlockEl.classList.toggle("is-chart", active);
    if (active) {
      const showCode = block.__chartShowCode === true;
      codeBlockEl.classList.toggle("code-hidden", !showCode);
      codeBlockEl.classList.toggle("chart-code-visible", showCode);
      setTablerIcon(chartJsonBtn, showCode ? "code_off" : "code");
      chartJsonBtn.title = showCode ? "Hide JSON" : "Show JSON";
      chartJsonBtn.setAttribute("aria-label", chartJsonBtn.title);
      chartJsonBtn.setAttribute("aria-pressed", showCode ? "true" : "false");
      if (showCode) scheduleCodeAutoSize(codeInput);
    } else {
      codeBlockEl.classList.remove("chart-code-visible");
    }
  }

  function setMermaidBg(mode) {
    const clean = mode === "light" || mode === "dark" ? mode : "";
    if (clean) block.__mermaidBg = clean;
    else delete block.__mermaidBg;
    syncMermaidControls();
  }
  mermaidHost.__setMermaidBg = setMermaidBg;

  function syncMermaidControls() {
    const active = isMermaidLang(block.lang);
    toggleCodeBtn.hidden = !active;
    bgBtn.hidden = !active;
    saveSvgBtn.hidden = !active;
    fullBtn.hidden = !active;
    const hidden = active && block.preview_only === true;
    codeBlockEl.classList.toggle("code-hidden", hidden);
    setTablerIcon(toggleCodeBtn, hidden ? "code" : "code_off");
    toggleCodeBtn.title = hidden ? "Show diagram code" : "Hide code and show only the diagram";
    toggleCodeBtn.setAttribute("aria-label", toggleCodeBtn.title);
    toggleCodeBtn.setAttribute("aria-pressed", hidden ? "true" : "false");
    const bgMode = block.__mermaidBg === "light" || block.__mermaidBg === "dark" ? block.__mermaidBg : "";
    bgBtn.classList.toggle("active", active && bgMode !== "");
    if (active && bgMode) mermaidHost.dataset.mermaidBg = bgMode;
    else delete mermaidHost.dataset.mermaidBg;
    if (!active) closeMermaidBgMenu();
  }
  syncMermaidControls();
  syncChartControls();
  if (isMermaid) scheduleMermaidRender(mermaidHost, text, true);
  if (isChart) scheduleChartRender(chartHost, text, true);
  scheduleCodeAutoSize(codeInput);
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
    if (cb) scheduleCodeHighlight(cb, input.value, block.lang);
    scheduleCodeAutoSize(input);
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

  const idx = blocks.indexOf(block);
  if (e.key === "ArrowUp" && start === 0 && end === 0) {
    const r = moveBlock(blocks, idx, "up");
    if (r) { e.preventDefault(); applyBlockNav(blocks, r); }
    return;
  }
  if (e.key === "ArrowDown" && start === value.length && end === value.length) {
    const r = moveBlock(blocks, idx, "down");
    if (r) { e.preventDefault(); applyBlockNav(blocks, r); return; }
    if (arrowDownCreatesBlock(blocks, idx)) {
      e.preventDefault();
      insertBlockBelow(block, blocks);
    }
    return;
  }
  if (e.key === "ArrowLeft" && start === 0 && end === 0) {
    const r = moveBlockSideways(blocks, idx, "left");
    if (r) { e.preventDefault(); applyBlockNav(blocks, r); }
    return;
  }
  if (e.key === "ArrowRight" && start === value.length && end === value.length) {
    const r = moveBlockSideways(blocks, idx, "right");
    if (r) { e.preventDefault(); applyBlockNav(blocks, r); }
    return;
  }
  if (e.key === "Backspace" && start === 0 && end === 0) {
    // At the very start of the code block: merge the code into a previous text
    // block, keeping the caret at the join point.
    const prev = idx > 0 ? blocks[idx - 1] : null;
    if (prev && navKind(prev.type) === "text") {
      e.preventDefault();
      const prevInput = document.querySelector(`[data-block-uid="${prev.__uid}"] .code-input`);
      const prevEditable = prevInput || document.querySelector(`[data-block-uid="${prev.__uid}"] [contenteditable="true"]`);
      const prevLen = prevInput ? prevInput.value.length : (prevEditable ? editableTextLength(prevEditable) : (prev.text || "").length);
      prev.text = (prev.text || "") + (block.text || "");
      delete block.text;
      blocks.splice(idx, 1);
      blocksCommit();
      rerenderMain();
      focusBlock(prev.__uid, "start", prevLen);
    }
  }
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
  if (!canAddImages()) { showToast("Images are disabled in this workspace"); return; }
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
  if (looksImage && canAddImages()) addImageOption();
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
      if (res.isImage && canAddImages()) addImageOption();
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

/** Active Baseless highlight palette used by drawing stroke/fill swatches. */
// ---- Formula summary blocks and sparklines --------------------------------
function summarySparklineSvg(series, color = "accent") {
  const nums = Array.isArray(series) ? series.filter((n) => Number.isFinite(n)) : [];
  const w = 180, h = 46, pad = 4;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", `summary-sparkline summary-color-${color}`);
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "Sparkline");
  if (!nums.length) return svg;
  const min = Math.min(...nums), max = Math.max(...nums);
  const span = max - min || 1;
  const pts = nums.map((v, i) => {
    const x = nums.length === 1 ? w / 2 : pad + (i / (nums.length - 1)) * (w - pad * 2);
    const y = h - pad - ((v - min) / span) * (h - pad * 2);
    return [x, y];
  });
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" "));
  path.setAttribute("class", "summary-sparkline-line");
  path.setAttribute("fill", "none");
  path.setAttribute("stroke-width", "2");
  path.setAttribute("stroke-linecap", "round");
  path.setAttribute("stroke-linejoin", "round");
  svg.append(path);
  if (pts.length === 1) {
    const dot = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    dot.setAttribute("cx", String(pts[0][0]));
    dot.setAttribute("cy", String(pts[0][1]));
    dot.setAttribute("r", "2.5");
    dot.setAttribute("class", "summary-sparkline-dot");
    svg.append(dot);
  }
  return svg;
}

async function loadSummaryTable(tableId) {
  if (!tableId) return null;
  // Reuse the chart table cache, but allow summaries to read fresh data after reload.
  const cached = getCachedChartTable(tableId);
  if (cached && cached.__summaryOnly !== true) return cached;
  return fetchChartTable(tableId);
}

async function renderSummaryPreview(host, text) {
  if (!host) return;
  const parsed = parseSummaryConfig(text);
  if (!parsed.ok) {
    host.replaceChildren(el("div", { class: "summary-empty summary-error", role: "status" }, parsed.error));
    return;
  }
  const cfg = parsed.config;
  if (!cfg.tableId || !cfg.column) {
    host.replaceChildren(el("div", { class: "summary-empty" }, "Choose a database and numeric/formula property in Formula summary settings."));
    return;
  }
  host.replaceChildren(el("div", { class: "summary-empty" }, "Loading summary…"));
  const table = await loadSummaryTable(cfg.tableId);
  if (!host.isConnected) return;
  if (!table) {
    host.replaceChildren(el("div", { class: "summary-empty summary-error", role: "status" }, "Could not load that database."));
    return;
  }
  const data = buildSummaryData(cfg, table);
  if (!data.ok) {
    host.replaceChildren(el("div", { class: "summary-empty summary-error", role: "status" }, data.error || "No summary data."));
    return;
  }
  const agg = SUMMARY_AGGREGATIONS.find((a) => a.id === cfg.aggregation);
  const title = cfg.title || data.columnLabel || "Summary";
  const subtitle = `${data.columnLabel || cfg.column} · ${agg?.label || cfg.aggregation} · ${data.tableName}`;
  const card = el("div", { class: `summary-card summary-kind-${cfg.kind} summary-color-${cfg.color}` },
    el("div", { class: "summary-card-head" },
      el("div", { class: "summary-card-title" }, title),
      el("div", { class: "summary-card-sub" }, subtitle),
    ),
    cfg.kind === "sparkline"
      ? el("div", { class: "summary-sparkline-row" },
          summarySparklineSvg(data.series, cfg.color),
          el("div", { class: "summary-sparkline-value" }, data.display),
        )
      : el("div", { class: "summary-metric" }, data.display),
  );
  host.replaceChildren(card);
}

function renderSummaryBlock(block, uid) {
  const host = el("div", { class: "summary-block-host", "data-summary-preview": "" });
  const wrap = el("div", { class: "summary-block" },
    host,
    el("button", {
      class: "small-btn summary-block-settings", type: "button",
      title: "Formula summary settings", "aria-label": "Formula summary settings",
      onmousedown: (e) => {
        e.preventDefault(); e.stopPropagation();
        openSummaryConfigDialog(block.text || "", (newText) => {
          block.text = newText;
          blocksCommit();
          rerenderMain();
        });
      },
    }, el("span", { class: "mi", "aria-hidden": "true" }, "tune"), "Settings"),
  );
  void renderSummaryPreview(host, block.text || "");
  return wrap;
}

async function openSummaryConfigDialog(sourceText, onSave) {
  document.querySelectorAll(".summary-config-overlay").forEach((n) => n.remove());
  const parsed = parseSummaryConfig(sourceText);
  const cfg = parsed.ok ? parsed.config : defaultSummaryConfig();
  let defs = [];
  const numericTypes = new Set(["number", "formula", "rollup"]);
  const colsFor = (all) => {
    const numeric = all.filter((d) => numericTypes.has(propTypeForColumn(d)));
    return (numeric.length ? numeric : all).map((d) => ({ id: d.key, label: d.label || d.key }));
  };
  let defsOpts = [];
  if (cfg.tableId) {
    const t = await fetchChartTable(cfg.tableId);
    defs = t?.column_defs || [];
    defsOpts = colsFor(defs);
  }
  const titleInput = el("input", { class: "form-input", type: "text", value: cfg.title, placeholder: "Optional summary title", "aria-label": "Summary title" });
  const dbSelect = el("select", { class: "form-input", "aria-label": "Database" },
    el("option", { value: "" }, "Choose database…"),
    ...state.elements.filter((e) => e.kind === "database").map((e) => el("option", { value: e.id, selected: e.id === cfg.tableId ? "selected" : null }, e.title || e.id)),
  );
  dbSelect.value = cfg.tableId || "";
  const kindSel = el("select", { class: "form-input", "aria-label": "Summary kind" },
    el("option", { value: "metric", selected: cfg.kind === "metric" ? "selected" : null }, "Metric"),
    el("option", { value: "sparkline", selected: cfg.kind === "sparkline" ? "selected" : null }, "Sparkline"),
  );
  const colSel = el("select", { class: "form-input", "aria-label": "Value property" },
    el("option", { value: "" }, "Choose property…"),
    ...defsOpts.map((o) => el("option", { value: String(o.id), selected: String(o.id) === cfg.column ? "selected" : null }, o.label)),
  );
  colSel.value = cfg.column || "";
  const aggSel = el("select", { class: "form-input", "aria-label": "Aggregation" },
    ...SUMMARY_AGGREGATIONS.map((a) => el("option", { value: a.id, selected: a.id === cfg.aggregation ? "selected" : null }, a.label)),
  );
  aggSel.value = cfg.aggregation;
  const prefixInput = el("input", { class: "form-input", type: "text", value: cfg.prefix, placeholder: "e.g. $" });
  const suffixInput = el("input", { class: "form-input", type: "text", value: cfg.suffix, placeholder: "e.g. pts" });
  const decimalsSel = el("select", { class: "form-input" },
    el("option", { value: "" }, "Auto"),
    ...[0, 1, 2, 3, 4, 5, 6].map((n) => el("option", { value: String(n), selected: cfg.decimals === n ? "selected" : null }, String(n))),
  );
  decimalsSel.value = cfg.decimals == null ? "" : String(cfg.decimals);
  const colorSel = el("select", { class: "form-input" },
    ...["accent", "green", "blue", "orange", "red", "purple", "gray"].map((c) => el("option", { value: c, selected: c === cfg.color ? "selected" : null }, c.charAt(0).toUpperCase() + c.slice(1))),
  );
  colorSel.value = cfg.color || "accent";
  const refreshCols = () => {
    colSel.replaceChildren(el("option", { value: "" }, "Choose property…"),
      ...defsOpts.map((o) => el("option", { value: String(o.id), selected: String(o.id) === colSel.value ? "selected" : null }, o.label)));
  };
  dbSelect.addEventListener("change", async () => {
    dbSelect.disabled = true;
    const t = dbSelect.value ? await fetchChartTable(dbSelect.value) : null;
    dbSelect.disabled = false;
    defs = t?.column_defs || [];
    defsOpts = colsFor(defs);
    refreshCols();
  });
  const overlay = el("div", { class: "confirm-overlay summary-config-overlay" });
  const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); } };
  const close = () => { overlay.remove(); document.removeEventListener("keydown", onKey, true); };
  const save = () => {
    const cfgOut = normalizeSummaryConfig({
      ...cfg,
      title: titleInput.value,
      tableId: dbSelect.value,
      kind: kindSel.value,
      column: colSel.value,
      aggregation: aggSel.value,
      prefix: prefixInput.value,
      suffix: suffixInput.value,
      decimals: decimalsSel.value === "" ? null : Number(decimalsSel.value),
      color: colorSel.value,
    });
    close();
    onSave(serializeSummaryConfig(cfgOut));
  };
  overlay.append(el("div", { class: "confirm-dialog summary-config-dialog", role: "dialog", "aria-label": "Formula summary settings" },
    el("h3", { class: "confirm-title" }, "Formula summary / sparkline"),
    el("div", { class: "chart-config-grid" },
      el("label", { class: "form-label chart-field chart-wide" }, el("span", { class: "form-label-text" }, "Title"), titleInput),
      el("label", { class: "form-label chart-field chart-wide" }, el("span", { class: "form-label-text" }, "Database"), dbSelect),
      el("label", { class: "form-label chart-field" }, el("span", { class: "form-label-text" }, "Display"), kindSel),
      el("label", { class: "form-label chart-field" }, el("span", { class: "form-label-text" }, "Value property (number / formula / rollup)"), colSel),
      el("label", { class: "form-label chart-field" }, el("span", { class: "form-label-text" }, "Aggregation"), aggSel),
      el("label", { class: "form-label chart-field" }, el("span", { class: "form-label-text" }, "Decimals"), decimalsSel),
      el("label", { class: "form-label chart-field" }, el("span", { class: "form-label-text" }, "Prefix"), prefixInput),
      el("label", { class: "form-label chart-field" }, el("span", { class: "form-label-text" }, "Suffix"), suffixInput),
      el("label", { class: "form-label chart-field" }, el("span", { class: "form-label-text" }, "Color"), colorSel),
    ),
    el("div", { class: "form-hint" }, "Metric shows one aggregate; Sparkline plots the numeric/formula values in row order. Stored read-only on the page; input data is unchanged."),
    el("div", { class: "form-actions" },
      el("button", { class: "small-btn", type: "button", onclick: close }, "Cancel"),
      el("button", { class: "small-btn primary-btn", type: "button", onclick: save }, "Save summary settings"),
    ),
  ));
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(); });
  document.addEventListener("keydown", onKey, true);
  document.body.append(overlay);
}

function renderBlockCaption(block, uid) {
  if (!isCaptionableBlock(block)) return null;
  const readonly = currentReadonly();
  const caption = normalizeCaption(block.caption);
  if (readonly && !caption) return null;
  const wrap = el("div", { class: `block-caption${caption ? " has-caption" : ""}`, "data-caption-for": String(uid) });
  const text = el("div", {
    class: "block-caption-text",
    contenteditable: readonly ? "false" : "true",
    spellcheck: "true",
    role: "textbox",
    "aria-label": "Caption",
    "data-placeholder": "Add a caption…",
    onmousedown: (e) => { e.stopPropagation(); },
    onkeydown: (e) => {
      e.stopPropagation();
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); e.currentTarget.blur(); }
      if (e.key === "Escape") { e.preventDefault(); e.currentTarget.blur(); }
    },
    onpaste: (e) => {
      e.preventDefault();
      const plain = normalizeCaption((e.clipboardData || window.clipboardData)?.getData("text/plain") || "");
      if (plain) document.execCommand("insertText", false, plain);
    },
    oninput: (e) => {
      const raw = String(e.currentTarget.textContent || "").replace(/[\r\n]/g, " ");
      const text = raw.trim() ? raw : "";
      if (text) block.caption = text;
      else delete block.caption;
      wrap.classList.toggle("has-caption", !!text);
      blocksCommit();
    },
    onblur: (e) => {
      if (e.target.__stale || !e.target.isConnected) return;
      const clean = normalizeCaption(e.target.textContent || block.caption || "");
      if (clean) {
        block.caption = clean;
        if (e.target.textContent !== clean) e.target.textContent = clean;
      } else {
        delete block.caption;
        e.target.textContent = "";
      }
      wrap.classList.toggle("has-caption", !!clean);
      blocksCommit();
    },
  }, caption);
  wrap.append(text);
  return wrap;
}

function renderCaptionStack(block, uid, content) {
  if (!isCaptionableBlock(block)) return content;
  const typeClass = block.type === "image" ? " block-caption-stack-image" : "";
  return el("div", { class: `block-caption-stack${typeClass}` }, content, renderBlockCaption(block, uid));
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
      if (t instanceof Element && t !== e.currentTarget && t.closest?.("input, textarea, select, button, a, [contenteditable='true'], .db-table-editor, .table-block, .drawing-block")) return;
      onBlockKeydown(e, block, blocks.indexOf(block), blocks);
    },
    onfocus: () => setActiveBlock(uid),
  });
  const audioRecorder = getAudioRecording();
  if (audioRecorder && audioRecorder.insertUid != null && String(audioRecorder.insertUid) === String(uid) && onRecordingPage(audioRecorder)) {
    const attrs = rowAttrs();
    attrs.class = `${attrs.class} block-audio audio-recording-row`;
    return el("div", attrs, renderAudioRecordingBlock(audioRecorder));
  }
  const videoRecorder = getVideoRecording();
  if (videoRecorder && videoRecorder.insertUid != null && String(videoRecorder.insertUid) === String(uid) && onRecordingPage(videoRecorder)) {
    const attrs = rowAttrs();
    attrs.class = `${attrs.class} block-video video-recording-row`;
    return el("div", attrs, renderVideoRecordingBlock(videoRecorder));
  }
  if (type === "divider") {
    const attrs = rowAttrs();
    // Clicking a divider previews the slide that starts after it.
    attrs.onmousedown = (ev) => { if (!ev.target.closest?.(".block-controls")) setActiveBlock(uid); };
    return el("div", attrs, controls(), marker(), el("hr", { class: "block-divider" }));
  }
  if (type === "step") {
    const attrs = rowAttrs();
    attrs.onmousedown = (ev) => { if (!ev.target.closest?.(".block-controls")) setActiveBlock(uid); };
    return el("div", attrs, controls(), marker(), el("div", { class: "block-step-break", role: "separator", "aria-label": "Step break" },
      el("span", { class: "block-step-break-line", "aria-hidden": "true" }),
      el("span", { class: "block-step-break-label" }, "Step break"),
      el("span", { class: "block-step-break-line", "aria-hidden": "true" }),
    ));
  }
  if (type === "image") {
    // Image blocks have no text editable, so the marker/placeholder is skipped.
    return el("div", selectableAttrs(), controls(), renderCaptionStack(block, uid, renderImageBlock(block, uid, blocks)));
  }
  if (type === "audio") {
    return el("div", selectableAttrs(), controls(), renderAudioBlock(block, uid, blocks));
  }
  if (type === "video") {
    return el("div", selectableAttrs(), controls(), renderCaptionStack(block, uid, renderVideoBlock(block, uid, blocks)));
  }
  if (type === "math") {
    return el("div", selectableAttrs(), controls(), renderMathBlock(block, uid, blocks));
  }
  if (type === "graph") {
    return el("div", selectableAttrs(), controls(), renderGraphBlock(block, uid, blocks));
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
  if (type === "drawing") {
    return el("div", selectableAttrs(), controls(), renderCaptionStack(block, uid, renderDrawingBlock(block, uid, blocks)));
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
    if (isSummaryLang(block.lang)) return el("div", selectableAttrs(), controls(), renderSummaryBlock(block, uid));
    if (isButtonBlockLang(block.lang)) return el("div", selectableAttrs(), controls(), renderButtonBlock(block, uid, blocks));
    const codeEl = renderCodeBlock(block, uid, blocks);
    const captionable = isChartLang(block.lang) || isMermaidLang(block.lang);
    return el("div", rowAttrs(), controls(), marker(), captionable ? renderCaptionStack(block, uid, codeEl) : codeEl);
  }

  const isCode = type === "raw";
  const isSpoiler = type === "spoiler";
  const revealed = isSpoiler && state.revealedSpoilers.has(String(uid));
  const spoilerActions = isSpoiler ? el("div", { class: "spoiler-actions" },
    el("button", {
      class: "spoiler-btn mi", type: "button",
      title: revealed ? "Hide spoiler" : "Show spoiler",
      "aria-label": revealed ? "Hide spoiler" : "Show spoiler",
      onmousedown: (e) => {
        e.preventDefault();
        e.stopPropagation();
        setSpoilerRevealed(block, !revealed, { focus: !revealed, select: revealed });
      },
    }, revealed ? "visibility_off" : "visibility"),
    revealed ? el("button", {
      class: "spoiler-btn mi", type: "button", title: "Copy spoiler text", "aria-label": "Copy spoiler text",
      onmousedown: async (e) => {
        e.preventDefault();
        e.stopPropagation();
        try {
          await navigator.clipboard.writeText(plainTextOfMarkdown(block.text || ""));
          showToast("Copied spoiler text");
        } catch { showToast("Could not copy spoiler text"); }
      },
    }, "content_copy") : null,
  ) : null;
  const editable = el("div", {
    class: `block-editable${isSpoiler ? (revealed ? " spoiler-revealed" : " spoiler-hidden") : ""}`,
    contenteditable: currentReadonly() || (isSpoiler && !revealed) ? "false" : "true",
    "data-placeholder": isCode ? "Code…" : isSpoiler ? "Spoiler text" : "Press / to insert blocks",
    "data-always-placeholder": index === 0 && type === "paragraph" ? "1" : null,
    oninput: (e) => {
      const target = e.target;
      const text = isCode
        ? target.innerText.replace(/\n$/, "")
        : (target.children.length === 0 ? target.textContent : domToMarkdown(target));
      target.__raw = text;
      onBlockInput(block, text, target, blocks);
      // Live inline formatting only re-renders when the markdown structure
      // changes; plain typing stays on the browser's native fast path.
      if (!isCode && block.type !== "divider" && target.isConnected) {
        syncEditableInlineRendering(target, block.text || "");
      }
      if (isSlidesPageData(state.selection && state.selection.data)) scheduleSlidesPreviewUpdate();
    },
    onkeydown: (e) => onBlockKeydown(e, block, blocks.indexOf(block), blocks),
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
        // Shift-click extends from the existing selection anchor instead of
        // collapsing the selection at the click point.
        if (e.shiftKey && extendCaretSelection(e)) return;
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
      // turned this block into a table/image/heading), the editable was
      // detached, or this is an older DOM node for the same block, its stale
      // text must not overwrite the current block content.
      const liveEditable = document.querySelector(`[data-block-uid="${uid}"] [contenteditable="true"]`);
      if (e.target.__stale || !e.target.isConnected || e.target !== liveEditable || block.type !== type) {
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
  else if (isSpoiler && !revealed) {
    const lines = spoilerRedactionLines(block.text || "");
    editable.replaceChildren(el("div", { class: "spoiler-redacted", "aria-label": "Hidden spoiler" },
      ...lines.map((bars) => el("div", { class: "spoiler-redact-line" },
        ...bars.map((width) => el("span", { class: "spoiler-redact-bar", style: `width:${width}ch` })),
      )),
    ));
  } else setEditableInlineHtml(editable, block.text || "");

  if (isSpoiler) {
    const attrs = selectableAttrs();
    if (!revealed) {
      attrs.onmousedown = (e) => {
        if (e.button !== 0) return;
        if (e.target.closest?.(".spoiler-btn, .block-controls")) return;
        e.preventDefault();
        e.stopPropagation();
        selectBlockForKeyboard(uid);
      };
    }
    return el("div", attrs, controls(), marker(), editable, spoilerActions);
  }
  return el("div", rowAttrs(), controls(), marker(), editable);
}

function slashQueryAtEnd(text) {
  // A slash trigger starts at the beginning of the block or after whitespace,
  // and runs to the end of the text (no spaces inside the query). Scan only
  // the final token instead of regex-matching the whole block.
  let i = text.length - 1;
  while (i >= 0 && !/\s/.test(text[i])) i--;
  const token = text.slice(i + 1);
  return token.startsWith("/") ? token.slice(1) : null;
}

function onBlockInput(block, text, editable, blocks) {
  // A typed/pasted `baseless://page|database/<id>` link converts into a page
  // reference (`[[id]]`; whole-block link becomes a page-link block).
  if (block.type !== "code" && block.type !== "raw" && block.type !== "divider" && block.type !== "step" && text.includes("baseless://")) {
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
  if (block.type !== "code" && block.type !== "raw" && block.type !== "divider" && block.type !== "step") {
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
  // Fast path for ordinary character typing: with a collapsed caret and no
  // block selection/slash menu there is nothing for keydown to do, so return
  // before selection/range work on the hot path.
  if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && !slash && state.selectedBlocks.size === 0) {
    const sel = window.getSelection();
    if (sel && sel.rangeCount && sel.isCollapsed) {
      ctrlAllState = null;
      return;
    }
  }
  // A non-text block (page-link, image, link) selected by keyboard: arrow keys
  // keep moving through blocks; text blocks get the caret again.
  const keyboardSelected = state.selectedBlocks.has(String(block.__uid)) && !(editable?.closest?.('[contenteditable="true"], .code-input'));
  if (keyboardSelected && (e.key === "ArrowUp" || e.key === "ArrowDown") && !e.shiftKey) {
    e.preventDefault();
    const r = moveBlock(blocks, index, e.key === "ArrowUp" ? "up" : "down");
    if (r) { applyBlockNav(blocks, r); return; }
    if (e.key === "ArrowDown" && arrowDownCreatesBlock(blocks, index)) {
      insertBlockBelow(block, blocks);
    }
    return;
  }
  if (keyboardSelected && e.key === "Escape") {
    e.preventDefault();
    clearBlockSelection({ restoreFocus: true });
    return;
  }
  if (keyboardSelected && block.type === "spoiler" && !state.revealedSpoilers.has(String(block.__uid))
    && (e.key === "Enter" || e.key === " ")) {
    e.preventDefault();
    setSpoilerRevealed(block, true, { focus: true });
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
  const caretAtStart = () => caretOffsetInEditable(editable) === 0;
  const caretAtEnd = () => {
    const off = caretOffsetInEditable(editable);
    return off != null && off === editableTextLength(editable);
  };

  // Slash menu navigation.
  if (slash && slash.blockUid === block.__uid) {
    const items = filteredCommands();
    if (e.key === "ArrowDown") { e.preventDefault(); slash.index = (slash.index + 1) % Math.max(items.length, 1); renderSlashMenu(); return; }
    if (e.key === "ArrowUp") { e.preventDefault(); slash.index = (slash.index - 1 + Math.max(items.length, 1)) % Math.max(items.length, 1); renderSlashMenu(); return; }
    if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); if (items[slash.index]) applyCommand(items[slash.index].type); return; }
    if (e.key === "Escape") { e.preventDefault(); closeSlash(); return; }
  }

  // Tab / Shift+Tab indent and outdent list items; never let Tab move focus
  // out of the writing surface from a paragraph/heading block.
  if (e.key === "Tab") {
    e.preventDefault();
    if (!LIST_TYPES.has(block.type)) return;
    const caretOff = caretOffsetInEditable(editable);
    const changed = e.shiftKey ? outdentBlock(block) : indentBlock(block, blocks);
    if (changed) {
      blocksCommit();
      rerenderMain();
      if (caretOff != null) focusBlock(block.__uid, "start", caretOff);
      else focusBlock(block.__uid, "end");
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
        const r = moveBlockSideways(blocks, index, "left");
        if (r) { e.preventDefault(); applyBlockNav(blocks, r); return; }
      }
      if (e.key === "ArrowRight" && atEnd) {
        const r = moveBlockSideways(blocks, index, "right");
        if (r) { e.preventDefault(); applyBlockNav(blocks, r); return; }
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
  // move to the previous/next block.
  if ((e.key === "ArrowUp" || e.key === "ArrowDown") && !e.shiftKey) {
    const sel = window.getSelection();
    if (sel.rangeCount && sel.isCollapsed) {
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
        if (arrowDownCreatesBlock(blocks, index)) {
          e.preventDefault();
          insertBlockBelow(block, blocks);
          return;
        }
      }
    }
  }

  if (e.key === "Enter" && !e.shiftKey) {
    if (block.type === "code" || block.type === "raw") return; // allow newlines inside code/raw blocks
    e.preventDefault();
    const text = block.text || "";
    // Enter on an empty list item: an indented item outdents first; a root item
    // turns back into a paragraph.
    if (LIST_TYPES.has(block.type) && text.trim() === "") {
      if ((block.depth || 0) > 0) {
        outdentBlock(block);
      } else {
        block.type = "paragraph";
      }
      blocksCommit();
      if ((block.columns || 0) >= 2 || !replaceBlockRowInPlace(block, blocks)) rerenderMain();
      focusBlock(block.__uid, "end");
      return;
    }
    // Split at caret: keep left side in this block, put the right side in a new
    // block, keeping inline markdown formatting on both sides.
    const sel = window.getSelection();
    let left = text, right = "";
    if (sel && sel.rangeCount) {
      const range = sel.getRangeAt(0);
      if (editable.contains(range.startContainer) && editable.contains(range.endContainer)) {
        const before = document.createRange();
        before.selectNodeContents(editable);
        before.setEnd(range.startContainer, range.startOffset);
        left = rangeFragmentMarkdown(before);
        const after = document.createRange();
        after.selectNodeContents(editable);
        after.setStart(range.endContainer, range.endOffset);
        right = rangeFragmentMarkdown(after);
      }
    }
    const prevText = block.text || "";
    block.text = left;
    const nextType = ["h1", "h2", "h3", "h4", "quote"].includes(block.type) ? "paragraph" : block.type;
    const next = newBlock(nextType === "todo" ? "todo" : nextType, right, false, LIST_TYPES.has(nextType) ? (block.depth || 0) : 0);
    const data = blockEditorData();
    next.__uid = data.__uid.next++;
    if (next.type === "spoiler") state.revealedSpoilers.add(String(next.__uid));
    blocks.splice(index + 1, 0, next);
    blocksCommit();
    // Patch only the affected rows when possible so the page DOM (and async
    // blocks like charts/images) is not rebuilt and cannot blink/stutter.
    if ((block.columns || 0) < 2) {
      if (left !== prevText) replaceBlockRowInPlace(block, blocks);
      if (insertBlockRowInPlace(block, next, blocks)) {
        focusBlock(next.__uid, "start");
        return;
      }
    }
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
      const prevEditable = document.querySelector(`[data-block-uid="${prev.__uid}"] [contenteditable="true"]`);
      const prevLen = prevEditable ? editableTextLength(prevEditable) : (prev.text || "").length;
      prev.text = (prev.text || "") + (block.text || "");
      blocks.splice(index, 1);
      blocksCommit();
      rerenderMain();
      focusBlock(prev.__uid, "start", prevLen);
      return;
    }
    if (intent === "merge-next") {
      e.preventDefault();
      const next = blocks[index + 1];
      const junction = editableTextLength(editable);
      block.text = (block.text || "") + (next.text || "");
      blocks.splice(index + 1, 1);
      blocksCommit();
      rerenderMain();
      focusBlock(block.__uid, "start", junction);
      return;
    }
  }
}

async function toggleFullWidth(id) {
  const sel = state.selection;
  if (sel.kind !== "page" || !sel.data) return;
  const full = !(sel.data.properties && sel.data.properties.full_width);
  const r = await savePageRequest( {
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
let editorFileDropLine = null;

function renderPageEditor(d, sel) {
  const focus = state.drawingFocus;
  if (focus && focus.pageId === sel.id) {
    const blocks = editorBlocks();
    let idx = blocks.findIndex((b) => String(b.__uid) === String(focus.blockUid));
    if (idx < 0 && Number.isInteger(focus.blockIndex) && blocks[focus.blockIndex]?.type === "drawing") idx = focus.blockIndex;
    const block = idx >= 0 ? blocks[idx] : null;
    if (block && block.type === "drawing") {
      focus.blockUid = block.__uid;
      focus.blockIndex = idx;
      return el("main", { class: "main drawing-focus-main" },
        el("div", { class: "drawing-focus-bar" },
          el("button", {
            class: "small-btn drawing-focus-back", type: "button", title: "Back to page",
            onmousedown: (ev) => { ev.preventDefault(); closeDrawingFocus(); },
          }, el("span", { class: "mi" }, "arrow_back"), "Back to page"),
          el("span", { class: "drawing-focus-title" }, d.title || "Drawing"),
        ),
        el("div", { class: "drawing-focus-body" }, renderDrawingBlock(block, block.__uid, blocks)),
      );
    }
    state.drawingFocus = null;
  }
  const fullWidth = !!(d.properties && d.properties.full_width);
  const editor = el(
    "div",
    {
      class: `block-editor${isSlidesPageData(d) ? " slides-accordion" : ""}`,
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
        const blocks = editorBlocks();
        const nextBlock = blocks[idx];
        const prevBlock = blocks[idx - 1];
        const nextRow = nextBlock ? document.querySelector(`.block-row[data-block-uid="${nextBlock.__uid}"]`) : null;
        const prevRow = prevBlock ? document.querySelector(`.block-row[data-block-uid="${prevBlock.__uid}"]`) : null;
        const nextRect = nextRow?.getBoundingClientRect?.();
        const prevRect = prevRow?.getBoundingClientRect?.();
        const lineY = nextRect ? nextRect.top : (prevRect ? prevRect.bottom : ev.currentTarget.getBoundingClientRect().top);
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
    el("div", { class: "block-add-row" },
      el("div", {
        class: "block-add",
        role: "button",
        tabindex: "0",
        onclick: () => {
          const data = blockEditorData();
          const nb = newBlock("paragraph", "");
          nb.__uid = data.__uid.next++;
          data.blocks.push(nb);
          blocksCommit();
          if (!appendBlockRowToEditor(nb, data.blocks)) rerenderMain();
          focusBlock(nb.__uid, "end");
        },
        onkeydown: (e) => {
          if (e.key !== "Enter" && e.key !== " ") return;
          e.preventDefault();
          e.currentTarget.click();
        },
      }, "+ New block"),
      isSlidesPageData(d) && !currentReadonly() ? el("div", {
        class: "block-add block-add-slide",
        role: "button",
        tabindex: "0",
        title: "Add a new slide (standalone --- separator)",
        onclick: () => { appendNewSlideToEditor(); },
        onkeydown: (e) => {
          if (e.key !== "Enter" && e.key !== " ") return;
          e.preventDefault();
          e.currentTarget.click();
        },
      }, "+ New slide") : null,
    ),
  );
  const ro = currentReadonly();
  const templateFor = d.properties && typeof d.properties.template_for === "string" ? d.properties.template_for : "";
  let templateBanner = null;
  if (templateFor) {
    const dbName = state.elements.find((e) => e.kind === "database" && e.id === templateFor)?.title || "database";
    const curTitleOverride = d.properties?.template_title == null ? "" : String(d.properties.template_title);
    const newTitleInput = el("input", {
      class: "form-input template-meta-input",
      type: "text",
      placeholder: `Same as template name (${d.title || "Untitled"})`,
      value: curTitleOverride,
      disabled: ro ? "" : null,
      title: "Title given to each new page created from this template (supports @prop.…, @date.… and @page.title)",
    });
    let lastOverride = curTitleOverride;
    const commitNewTitle = async () => {
      if (ro) return;
      const next = newTitleInput.value.trim();
      if (next === lastOverride) return;
      lastOverride = next;
      const ok = await saveTemplateMeta(sel.id, { title: next ? next : null });
      if (!ok) { lastOverride = curTitleOverride; newTitleInput.value = curTitleOverride; }
    };
    newTitleInput.addEventListener("blur", commitNewTitle);
    newTitleInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); newTitleInput.blur(); }
      if (e.key === "Escape") { e.preventDefault(); newTitleInput.value = lastOverride; newTitleInput.blur(); }
    });
    const defaultBox = el("input", { type: "checkbox", checked: !!(d.template && d.template.default), disabled: ro ? "" : null });
    defaultBox.addEventListener("change", async () => {
      if (ro) return;
      const ok = await saveTemplateMeta(sel.id, { default: defaultBox.checked });
      if (!ok) defaultBox.checked = !defaultBox.checked;
    });
    templateBanner = el("div", { class: "template-banner" },
      el("div", { class: "template-banner-head" },
        el("span", { class: "mi template-banner-icon" }, "dashboard_customize"),
        el("div", { class: "template-banner-text" },
          el("strong", {}, `Template for ${dbName}`),
          el("span", {}, " — props and blocks here are copied into each new page. Dynamic references: @prop.Status, @page.title, @date.today, @date.yesterday, @date.tomorrow, @date.now, @date.now.hour, @date.now.timezone."),
        ),
        el("div", { class: "template-banner-actions" },
          el("button", { class: "small-btn", type: "button", onmousedown: (e) => { e.preventDefault(); openElement("database", templateFor); } }, "Open database"),
        ),
      ),
      el("div", { class: "template-page-meta" },
        el("label", { class: "template-meta-row" },
          el("span", { class: "template-meta-label" }, "New page title"),
          newTitleInput,
        ),
        el("label", { class: "template-meta-row template-meta-check" },
          defaultBox,
          el("span", {}, "Default template for new pages"),
        ),
      ),
    );
  }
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
        if ((d.row || d.properties?.template_for) && t.trim() === "") {
          // Row pages and template pages need a title/name: restore the previous one.
          showToast(d.properties?.template_for ? "Template name cannot be empty" : "The title cannot be empty");
          e.target.value = d.title || "";
          return;
        }
        saveTitle(sel.id, t);
      },
      onkeydown: (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          e.target.blur();
          if (!ro) {
            const blocks = editorBlocks();
            applyBlockNav(blocks, moveBlock(blocks, -1, "down"));
          }
          return;
        }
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
    renderPrivateBadge(d),
    ro ? el("span", { class: "lock-badge", title: "Read-only" }, "🔒 Locked") : null,
  );
  const slidesPage = isSlidesPageData(d);
  let pageContent = templateBanner ? el("div", { class: "template-page-content" }, templateBanner, editor) : editor;
  if (slidesPage) {
    const previewPane = el("aside", { class: "slides-preview-pane", "data-slides-preview": "", "aria-label": "Slide preview" });
    renderSlidesPreviewPanel(previewPane, editorBlocks(), activeSlideIndexForPage(), d);
    pageContent = el("div", { class: "slides-editor-layout" },
      el("div", { class: "slides-editor-pane" }, templateBanner ? el("div", { class: "template-page-content" }, templateBanner, editor) : editor),
      previewPane,
    );
  }
  const chrome = renderViewChrome(sel, {
    kind: "page", id: sel.id, data: d,
    fullWidth: fullWidth || slidesPage,
    hasCover: !!d.properties?.cover,
    titleNode,
    content: pageContent,
  });
  const view = viewOptionsOf(d, "page");
  // Dynamic width: a manual max-width (Layout → Max width…) or the default
  // narrow (920px) / full width toggle.
  const pageMaxW = containerMaxWidth("page", view, fullWidth);
  const pageMaxStyle = slidesPage ? "max-width:none" : (pageMaxW != null ? `max-width:${pageMaxW}px` : "max-width:none");
  // The TOC rail sits below the cover (so it starts under it) and sticks to
  // the top of the scroll viewport once the page scrolls past the cover.
  return el("main", { class: `main ${viewClasses(view).join(" ")}${slidesPage ? " slides-page" : ""}`.trim() },
    el("div", { class: "view-cover-slot" }, renderViewCoverSlot()),
    !slidesPage && view.toc ? renderPageToc(editorBlocks()) : null,
    el("div", { class: "page-container", style: pageMaxStyle }, renderPageStatusSlot(sel), chrome),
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
    if (!wrap.isConnected) return;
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
    const sourceTableId = d.source_table_id || null;
    const sourceEl = sourceTableId ? state.elements.find((e) => e.kind === "database" && e.id === sourceTableId) : null;
    const sourceName = sourceEl?.title || sourceTableId || "source database";
    const dbRo = currentReadonly();
    const extensionLocked = dbRo || !!d.locked || !!(sourceEl && (sourceEl.locked === true || sourceEl.locked === 1));
    const extensionBanner = sourceTableId
      ? el("div", { class: "extension-banner", role: "note" },
          el("span", { class: "mi extension-banner-icon", "aria-hidden": "true" }, "extension"),
          el("div", { class: "extension-banner-text" },
            el("strong", {}, "Extension"),
            " of ",
            el("button", { class: "link-btn extension-source-link", type: "button", onclick: () => openElement("database", sourceTableId) }, sourceName),
            " — inherited source columns are read-only here; source edits and row additions appear immediately.",
          ),
          el("div", { class: "extension-banner-actions" },
            el("button", { class: "small-btn", type: "button", disabled: extensionLocked ? "" : null, onclick: () => openMergeExtensionDialog(sel.id, d) }, "Merge into source…"),
            el("button", { class: "small-btn danger-btn", type: "button", disabled: extensionLocked ? "" : null, onclick: () => confirmDiscardExtension(sel.id, d) }, "Discard extension"),
          ),
        )
      : null;
    const viewTabs = renderDbViewTabs(viewKey, d);
    const topTabs = viewTabs && viewTabs.classList.contains("top");
    const content = topTabs
      ? el("div", { class: "view-content db-with-views top" },
          el("div", { class: "db-top-tabs" }, viewTabs),
          el("div", { class: "db-main-col" }, extensionBanner, dbMain),
        )
      : el("div", { class: `view-content db-with-views${viewTabs ? " has-left-tabs" : ""}` },
          viewTabs,
          el("div", { class: "db-main-col" }, extensionBanner, dbMain),
        );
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
      renderPrivateBadge(d),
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

  if (sel.kind === "home") {
    return renderHomeView({
      el,
      renderIconEl,
      state,
      workspaceReadonly,
      createElement,
      openFuzzyFinder,
      loadHome,
      openWorkspaceView,
      toggleHomePinEntry,
      openElement,
    });
  }

  if (sel.kind === "library") {
    return renderLibraryView({
      el, state, render, workspaceReadonly, api, showToast, confirmDialog,
      renderIconEl, defaultTypeIcon, openElement,
    });
  }

  if (sel.kind === "media") {
    return renderMediaView();
  }

  if (sel.kind === "calendar") {
    return renderOverallCalendarView({ el, state, render, openElement, openCalendarGotoDialog });
  }

  if (sel.kind === "workspace") {
    return renderWorkspaceView();
  }

  if (sel.kind === "settings") {
    return renderSettingsView();
  }

  if (sel.kind === "credits") {
    return renderCreditsView({
      el,
      brandSvg,
      openExternal: (url) => { if (typeof api.openExternal === "function") api.openExternal(url); },
      onBack: () => { state.selection = creditsBackSelection(); render(); },
    });
  }

  return renderWelcomeView();
}

/** Choose a workspace folder, then reload the app with it. */
async function chooseWorkspaceFolder() {
  const res = await api.chooseWorkspace?.();
  if (!res || !res.root) return;
  await applyWorkspaceInfo(res);
}




async function refreshWorkspaceMeta() {
  const info = await api.workspaceInfo?.();
  if (info && info.root) adoptMeta(info);
}

// ---------------------------------------------------------------------------
// Super tool menu (Ctrl/Cmd+Shift+P): a context-aware palette of app actions.
// ---------------------------------------------------------------------------

async function buildButtonAiContext(ctxSnapshot = {}) {
  const [tablesRes, libRes] = await Promise.all([
    api.request("tables", { exclude_private: true }).catch(() => null),
    api.request("library", { exclude_private: true }).catch(() => null),
  ]);
  const typeOf = (c) => propTypeForColumn(c || {});
  const tables = (tablesRes && tablesRes.ok && tablesRes.result ? tablesRes.result.tables || [] : [])
    .filter((t) => t && !t.private && !isElementPrivate(t))
    .slice(0, 80)
    .map((t) => ({
      id: t.id,
      name: t.name || t.id,
      columns: (Array.isArray(t.columns) ? t.columns : [])
        .filter((c) => c && !c.private)
        .slice(0, 120)
        .map((c) => ({ key: c.key, label: c.label || c.key, type: typeOf(c) })),
    }));
  const libEls = libRes && libRes.ok && libRes.result && Array.isArray(libRes.result.elements) ? libRes.result.elements : [];
  const seen = new Set();
  const pages = [];
  const pushEl = (e) => {
    if (!e || e.kind !== "page" || !e.id || seen.has(e.id) || isElementPrivate(e)) return;
    seen.add(e.id);
    pages.push({ id: e.id, title: e.title || e.id });
  };
  for (const e of libEls) pushEl(e);
  for (const e of state.elements || []) pushEl(e);
  const currentTableId = String((ctxSnapshot && ctxSnapshot.tableId) || "").trim();
  const currentPageId = String((ctxSnapshot && ctxSnapshot.pageId) || "").trim();
  const curTable = tables.find((t) => t.id === currentTableId) || null;
  let currentColumns = curTable ? curTable.columns : [];
  if (!currentColumns.length && currentTableId) {
    const defs = getButtonColumnDefs(currentTableId);
    currentColumns = defs.map((d) => ({ key: d.key, label: d.label || d.key, type: typeOf(d) }));
  }
  return {
    currentTableId,
    currentTableName: curTable ? curTable.name : (currentTableId ? buttonTableName(currentTableId) : ""),
    currentPageId,
    currentPageTitle: (ctxSnapshot && ctxSnapshot.title) || "",
    currentColumns,
    currentProperties: buttonMappingSources(ctxSnapshot || {}).map((s) => ({ key: s.id, label: s.label })),
    databases: tables,
    pages: pages.slice(0, 250),
  };
}

function buildFormulaAiContext({ tableId, def = null, defs = [], sel = null, openTableData = null, sampleTable = "", sampleRow = "" } = {}) {
  const columns = (Array.isArray(defs) ? defs : []).filter(Boolean).map((d) => {
    const pt = propTypeForColumn(d);
    const out = { key: d.key, label: d.label || d.key, type: pt };
    if (d.config && Array.isArray(d.config.options)) out.options = optionNames(d.config.options);
    if (pt === "relation" && d.config && d.config.relation && d.config.relation.target_table) out.targetTableId = d.config.relation.target_table;
    return out;
  });
  const currentColumn = def ? { key: def.key || null, label: def.label || def.key || "Formula", type: propTypeForColumn(def) } : null;
  const sampleValues = {};
  const data = sel && sel.kind === "page" && sel.data ? sel.data : null;
  if (data && data.row && Array.isArray(data.row_properties)) {
    for (const e of rowPropertyEntries(data.row_properties)) {
      if (!e || !e.name || e.type === "button") continue;
      sampleValues[e.label || e.name] = e.value;
    }
  } else if (openTableData && Array.isArray(openTableData.rows) && openTableData.rows.length) {
    const row = openTableData.rows[0] || {};
    for (const d of defs || []) {
      const label = d.label || d.key;
      if (row && Object.prototype.hasOwnProperty.call(row, label)) sampleValues[label] = rowValue(row, d);
    }
  }
  const tid = sampleTable || realTableId(tableId) || "";
  return {
    tableId: tid,
    tableName: tid ? buttonTableName(tid) : "",
    currentColumn,
    columns,
    sampleValues,
    sampleRowId: sampleRow || null,
  };
}

function createAiAssistBox({ kind, hint, placeholder, buttonLabel, context, getCurrent, onApply }) {
  if (!aiInlineAssistEnabled()) return null;
  const configured = aiConfigured();
  const input = el("textarea", {
    class: "ai-assist-input", rows: "2", placeholder,
    "aria-label": kind === "button" ? "Describe the button flow" : "Describe the formula",
  });
  const runBtn = el("button", {
    class: "small-btn ai-assist-run", type: "button",
    disabled: !configured ? "" : null,
    title: configured ? "Generate with AI" : "Configure AI in Settings → AI",
  }, el("span", { class: "mi", "aria-hidden": "true" }, "auto_awesome"), buttonLabel);
  const status = el("div", { class: "ai-assist-status", role: "status" });
  if (!configured) status.textContent = "Configure AI in Settings → AI to use this.";
  const run = async () => {
    if (!aiConfigured()) { status.textContent = "Configure AI in Settings → AI first."; status.classList.add("is-error"); return; }
    const description = input.value.trim();
    if (!description) {
      status.textContent = "Describe what you want first.";
      status.classList.add("is-error");
      input.focus();
      return;
    }
    if (runBtn.classList.contains("is-loading")) return;
    runBtn.classList.add("is-loading");
    runBtn.disabled = true;
    input.disabled = true;
    status.classList.remove("is-error");
    status.textContent = "Asking the assistant…";
    try {
      const ctx = typeof context === "function" ? await context() : context;
      const current = typeof getCurrent === "function" ? getCurrent() : getCurrent;
      const r = await api.aiGenerate?.({ kind, description, current, context: ctx });
      if (!r || !r.ok) throw new Error((r && r.error) || "AI request failed");
      await onApply(r.content || "", { description, context: ctx });
      status.textContent = "AI updated this editor — review the changes, then Save.";
    } catch (e) {
      status.textContent = (e && e.message) || "AI request failed";
      status.classList.add("is-error");
    } finally {
      runBtn.classList.remove("is-loading");
      runBtn.disabled = !aiConfigured();
      input.disabled = false;
    }
  };
  runBtn.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); void run(); });
  input.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); e.stopPropagation(); void run(); }
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); }
  });
  return el("div", { class: "ai-assist-box", "data-ai-assist": kind },
    el("div", { class: "ai-assist-head" },
      el("span", { class: "mi ai-assist-icon", "aria-hidden": "true" }, "auto_awesome"),
      el("span", { class: "ai-assist-title" }, "AI assist"),
      el("span", { class: "ai-assist-hint" }, hint),
    ),
    el("div", { class: "ai-assist-row" }, input, runBtn),
    status,
  );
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
  if (isElementPrivate(state.selection && state.selection.data)) return;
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
  if (isElementPrivate(state.selection && state.selection.data)) return;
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
  if (isElementPrivate(state.selection && state.selection.data)) aiCapturedText = "";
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

async function deleteAiChat(id) {
  const chat = state.ai.chats.find((c) => c.id === id);
  if (!chat) return;
  state.ai.chatsMenuOpen = false;
  render();
  const ok = await confirmDialog({
    title: "Delete this chat?",
    message: "Chats are saved on this computer and never synced to Git; messages are sent to your selected AI provider while you chat. This deletes the conversation.",
    confirmLabel: "Delete chat",
  });
  if (!ok) return;
  state.ai.chats = state.ai.chats.filter((c) => c.id !== id);
  if (state.ai.activeChatId === id) {
    state.ai.activeChatId = null;
    state.ai.error = "";
  }
  persistAiChats();
  render();
}

async function clearAllAiChats() {
  if (!state.ai.chats.length) return;
  state.ai.chatsMenuOpen = false;
  render();
  const ok = await confirmDialog({
    title: "Delete all chats?",
    message: "Chats are saved on this computer and never synced to Git; messages are sent to your selected AI provider while you chat. This deletes every conversation.",
    confirmLabel: "Delete all chats",
  });
  if (!ok) return;
  state.ai.chats = [];
  state.ai.activeChatId = null;
  state.ai.error = "";
  persistAiChats();
  render();
}

function focusAiComposer() {
  requestAnimationFrame(() => document.querySelector(".ai-input")?.focus({ preventScroll: true }));
}

function openAiChat() {
  if (!state.ai.prefs.enabled) {
    openSettings({ tab: "ai" });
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
    openSettings({ tab: "ai" });
    return;
  }
  state.ai.activeChatId = null;
  state.ai.error = "";
  state.ai.chatsMenuOpen = false;
  state.ai.open = true;
  render();
  focusAiComposer();
}

function toggleAiPanel(next = !state.ai.open) {
  if (next && !state.ai.prefs.enabled) {
    openSettings({ tab: "ai" });
    return;
  }
  if (!next && state.ai.pendingConfirm) {
    const pending = state.ai.pendingConfirm;
    state.ai.pendingConfirm = null;
    pending.resolve(false);
  }
  state.ai.open = !!next;
  if (!next) { state.ai.modeMenuOpen = false; state.ai.chatsMenuOpen = false; }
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

function setAiMode(mode) {
  state.ai.mode = normalizeAiMode(mode);
  state.ai.modeMenuOpen = false;
  try { localStorage.setItem("baseless.aiMode", state.ai.mode); } catch { /* ignore */ }
  render();
}

function cycleAiMode() {
  setAiMode(nextAiMode(state.ai.mode, 1));
}

function aiModeCycleFromKeyboard() {
  if (!state.ai.prefs.enabled || !state.ai.open) return false;
  const ae = document.activeElement;
  if (ae && typeof ae.closest === "function" && ae.closest(".ai-panel")) return true;
  if (ae && (ae.matches?.("input, textarea, select, [contenteditable=\"true\"]") || ae.isContentEditable)) return false;
  return true;
}

function renderAiModeControl(modeInfo) {
  const menuOpen = state.ai.modeMenuOpen === true;
  const trigger = el("button", {
    class: "ai-mode-trigger",
    type: "button",
    title: `${modeInfo.label} mode — ${modeInfo.hint} (Shift+Tab cycles modes)`,
    "aria-haspopup": "menu",
    "aria-expanded": menuOpen ? "true" : "false",
    "aria-label": `Assistant mode: ${modeInfo.label}`,
    onclick: (e) => {
      e.stopPropagation();
      state.ai.chatsMenuOpen = false;
      state.ai.modeMenuOpen = !menuOpen;
      render();
    },
  },
    el("span", { class: "mi", "aria-hidden": "true" }, modeInfo.icon),
    el("span", { class: "ai-mode-name" }, modeInfo.label),
    el("span", { class: "mi ai-mode-caret", "aria-hidden": "true" }, "expand_more"),
  );
  const menu = menuOpen
    ? el("div", { class: "ai-mode-menu", role: "menu", "aria-label": "Assistant mode" },
        ...AI_MODES.map((m) => el("button", {
          class: `ai-mode-option${modeInfo.id === m.id ? " active" : ""}`,
          type: "button",
          role: "menuitemradio",
          "aria-checked": modeInfo.id === m.id ? "true" : "false",
          onclick: (e) => { e.stopPropagation(); setAiMode(m.id); },
        },
          el("span", { class: "mi", "aria-hidden": "true" }, m.icon),
          el("span", { class: "ai-mode-option-text" },
            el("span", { class: "ai-mode-option-label" }, m.label),
            el("span", { class: "ai-mode-option-hint" }, m.hint),
          ),
          modeInfo.id === m.id ? el("span", { class: "mi ai-mode-check", "aria-hidden": "true" }, "check") : null,
        )),
      )
    : null;
  return el("div", { class: "ai-mode-select" }, trigger, menu);
}

function renderAiChatHistoryControl() {
  const menuOpen = state.ai.chatsMenuOpen === true;
  const chats = state.ai.chats.slice().sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
  const trigger = el("button", {
    class: "ai-chats-trigger",
    type: "button",
    title: "Previous chats — saved on this computer, never synced to Git",
    "aria-haspopup": "menu",
    "aria-expanded": menuOpen ? "true" : "false",
    "aria-label": "Previous chats",
    onclick: (e) => {
      e.stopPropagation();
      state.ai.modeMenuOpen = false;
      state.ai.chatsMenuOpen = !menuOpen;
      render();
    },
  },
    el("span", { class: "mi", "aria-hidden": "true" }, "history"),
    el("span", { class: "ai-chats-name" }, "Chats"),
    el("span", { class: "mi ai-chats-caret", "aria-hidden": "true" }, "expand_more"),
  );
  const rows = chats.map((c) => {
    const title = String(c.title || "").trim() || "New chat";
    const active = state.ai.activeChatId === c.id;
    return el("div", { class: `ai-chats-row${active ? " active" : ""}` },
      el("button", {
        class: `ai-chats-option${active ? " active" : ""}`,
        type: "button",
        role: "menuitemradio",
        "aria-checked": active ? "true" : "false",
        title,
        onclick: (e) => {
          e.stopPropagation();
          state.ai.activeChatId = c.id;
          state.ai.error = "";
          state.ai.chatsMenuOpen = false;
          render();
        },
      },
        el("span", { class: "ai-chats-option-title" }, title),
        active ? el("span", { class: "mi ai-chats-check", "aria-hidden": "true" }, "check") : null,
      ),
      el("button", {
        class: "ai-chat-delete ai-icon-btn",
        type: "button",
        title: `Delete chat: ${title}`,
        "aria-label": `Delete chat: ${title}`,
        onclick: (e) => { e.stopPropagation(); void deleteAiChat(c.id); },
      }, el("span", { class: "mi", "aria-hidden": "true" }, "delete")),
    );
  });
  const menu = menuOpen
    ? el("div", { class: "ai-chats-menu", role: "menu", "aria-label": "Previous chats" },
        rows.length
          ? el("div", { class: "ai-chats-list" }, ...rows)
          : el("div", { class: "ai-chats-empty" }, "No previous chats"),
        chats.length
          ? el("div", { class: "ai-chats-foot" },
              el("button", { class: "ai-chats-clear", type: "button", onclick: (e) => { e.stopPropagation(); void clearAllAiChats(); } }, "Delete all chats"),
            )
          : null,
      )
    : null;
  return el("div", { class: "ai-chats-select" }, trigger, menu);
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
    const body = el("div", { class: "ai-msg-body ai-md" });
    body.innerHTML = renderAiMarkdown(content);
    body.addEventListener("click", (e) => {
      const a = e.target.closest?.("a");
      if (!a) return;
      const m = /^baseless:\/\/(page|database)\/([A-Za-z0-9_-]+)$/i.exec(a.getAttribute("href") || "");
      if (!m) return;
      e.preventDefault();
      openElement(m[1].toLowerCase(), m[2]);
    });
    return el("div", { class: "ai-msg assistant" },
      el("div", { class: "ai-msg-label" }, el("span", { class: "mi" }, "auto_awesome"), "Assistant"),
      body,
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

function aiPanelWidth() {
  return clampAiPanelWidth(state.ai.panelWidth, window.innerWidth);
}

/** Keep the CSS width variable on :root so both the assistant panel and the
 *  docked page side panel can align to the same edge. */
function syncAiPanelWidth(width = aiPanelWidth()) {
  document.documentElement.style.setProperty("--ai-panel-width", `${width}px`);
}

function refreshAiPlacement() {
  const appEl = document.querySelector("#app");
  if (appEl) appEl.dataset.aiPlacement = aiPanelPlacement();
  const width = aiPanelWidth();
  syncAiPanelWidth(width);
  const panel = document.querySelector(".ai-panel");
  if (panel) panel.style.setProperty("--ai-panel-width", `${width}px`);
}

function persistAiPanelWidth(panel, width) {
  const next = clampAiPanelWidth(width, window.innerWidth);
  state.ai.panelWidth = next;
  if (panel) panel.style.setProperty("--ai-panel-width", `${next}px`);
  syncAiPanelWidth(next);
  try { localStorage.setItem("baseless.aiPanelWidth", String(next)); } catch { /* ignore */ }
  return next;
}

function startAiPanelResize(panel, handle, down) {
  if (!panel || !handle || aiPanelPlacement() !== "right") return;
  if (down.pointerType === "mouse" && down.button !== 0) return;
  down.preventDefault();
  const startX = down.clientX;
  const startWidth = panel.getBoundingClientRect().width;
  panel.classList.add("resizing");
  try { handle.setPointerCapture(down.pointerId); } catch { /* pointer capture optional */ }
  const move = (ev) => {
    if (ev.pointerId !== down.pointerId) return;
    const next = clampAiPanelWidth(startWidth + (startX - ev.clientX), window.innerWidth);
    state.ai.panelWidth = next;
    panel.style.setProperty("--ai-panel-width", `${next}px`);
    syncAiPanelWidth(next);
  };
  const finish = (ev) => {
    if (ev.pointerId !== down.pointerId) return;
    handle.removeEventListener("pointermove", move);
    handle.removeEventListener("pointerup", finish);
    handle.removeEventListener("pointercancel", finish);
    try { handle.releasePointerCapture(down.pointerId); } catch { /* already released */ }
    panel.classList.remove("resizing");
    persistAiPanelWidth(panel, panel.getBoundingClientRect().width);
  };
  handle.addEventListener("pointermove", move);
  handle.addEventListener("pointerup", finish);
  handle.addEventListener("pointercancel", finish);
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
  const modeInfo = aiModeInfo(state.ai.mode);
  const msgHost = el("div", { class: "ai-messages", role: "log", "aria-live": "polite" });
  if (!messages.length && !state.ai.busy) {
    msgHost.append(el("div", { class: "ai-empty" },
      el("div", { class: "ai-empty-icon mi" }, "auto_awesome"),
      el("p", {}, "Ask me to find, create or update anything in this workspace. Use Plan to explore, Build to make changes, or Web to research the internet (Shift+Tab cycles modes)."),
      el("p", { class: "form-hint" }, "Chats are saved on this computer and never synced to Git; messages are sent to your selected AI provider while you chat."),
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
      el("button", { class: "small-btn", type: "button", onclick: () => { state.ai.open = false; openSettings({ tab: "ai" }); } }, "Open AI settings"),
    ) : null,
    input,
    el("div", { class: "ai-composer-actions" },
      el("div", { class: "ai-composer-left" },
        renderAiModeControl(modeInfo),
        renderAiChatHistoryControl(),
        el("span", { class: "form-hint ai-composer-hint" }, "Enter sends · Shift+Enter new line"),
      ),
      sendBtn,
    ),
  );
  const sheetHeight = Number.isFinite(state.ai.sheetHeight) ? state.ai.sheetHeight : AI_SHEET_DEFAULT_FRACTION;
  const panelWidth = aiPanelWidth();
  syncAiPanelWidth(panelWidth);
  const resizeHandle = el("div", {
    class: "ai-panel-resizer",
    role: "separator",
    "aria-orientation": "vertical",
    "aria-label": "Drag to resize assistant",
    tabindex: "0",
    title: "Drag to resize · double-click to reset",
  });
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
    style: `--ai-panel-width: ${panelWidth}px; --ai-sheet-height: ${(sheetHeight * 100).toFixed(2)}vh`,
  },
    resizeHandle,
    dragHandle,
    header,
    el("div", { class: "ai-context-bar" }, el("span", { class: "mi" }, "my_location"), `Context: ${aiContextLabel(aiContextSnapshot())}`),
    isElementPrivate(state.selection.data) ? el("div", { class: "ai-private-note" }, el("span", { class: "mi" }, "visibility_off"), "Private item — hidden from the assistant and not included in context.") : null,
    msgHost,
    composer,
  );
  resizeHandle.addEventListener("pointerdown", (e) => startAiPanelResize(panel, resizeHandle, e));
  resizeHandle.addEventListener("dblclick", () => persistAiPanelWidth(panel, AI_PANEL_DEFAULT_WIDTH));
  resizeHandle.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    if (aiPanelPlacement() !== "right") return;
    e.preventDefault();
    const delta = e.key === "ArrowLeft" ? 24 : -24;
    const next = clampAiPanelWidth(panel.getBoundingClientRect().width + delta, window.innerWidth);
    persistAiPanelWidth(panel, next);
  });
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
    openSettings({ tab: "ai" });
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
  const maxSteps = 24;
  const mode = normalizeAiMode(state.ai.mode);
  for (let step = 0; step < maxSteps; step++) {
    const context = aiContextSnapshot();
    let r = null;
    try {
      r = await api.aiChat?.({ messages: aiProviderMessages(chat), context, mode });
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
      let blocked = "";
      if (!aiModeAllowsTool(mode, tc.name)) {
        if (tc.name === "web_search" || tc.name === "web_fetch") {
          blocked = `${aiModeInfo(mode).label} mode does not include web access; ${tc.name} is not allowed. Switch to Web mode (Shift+Tab) for internet research.`;
        } else if (mode === "plan" || mode === "web") {
          blocked = `${aiModeInfo(mode).label} mode is read-only; ${tc.name} is not allowed. Switch to Build mode (Shift+Tab) to make changes.`;
        } else {
          blocked = `Tool ${tc.name} is not allowed in ${aiModeInfo(mode).label} mode.`;
        }
      } else if (mode === "web" && tc.name === "update_page" && !aiWebPageWriteAllowed(tc.arguments, context)) {
        blocked = "Web mode can only update the currently open page. Open the target page first, or switch to Build mode (Shift+Tab) for other changes.";
      } else if (mode === "web" && ["create_database", "add_column", "add_row"].includes(tc.name) && !aiWebDatabaseWriteAllowed(tc.name, tc.arguments)) {
        blocked = "Web mode can only add columns and rows to a database it just created in this chat. Use create_database with columns and rows for a new database, or switch to Build mode (Shift+Tab) for existing databases.";
      } else if (mode === "web" && tc.name === "create_drawing" && !aiWebDrawingAllowed(tc.arguments, context)) {
        blocked = "Web mode can only add a drawing to the currently open page. Open the target page first, or switch to Build mode (Shift+Tab) for other pages.";
      }
      if (blocked) {
        chat.messages.push({
          role: "tool", toolCallId: tc.id, name: tc.name, arguments: tc.arguments,
          content: JSON.stringify({ ok: false, denied: true, error: blocked }),
          ok: false, denied: true,
        });
        chat.updatedAt = new Date().toISOString();
        persistAiChats();
        render();
        continue;
      }
      let allowed = true;
      if (toolRequiresConfirmation(tc.name, tc.arguments)) {
        allowed = await requestAiConfirmation(tc);
      }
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
        result = await executeAiTool(tc.name, tc.arguments, mode);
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
  state.ai.error = `Stopped after ${maxSteps} assistant steps to avoid an endless loop.`;
}

/** Web mode: update_page is limited to the page that is open right now. */
function aiWebPageWriteAllowed(args = {}, context = null) {
  const a = args && typeof args === "object" ? args : {};
  const cur = (context || aiContextSnapshot())?.current;
  return !!cur && cur.kind === "page" && !!cur.id && String(a.id || "") === String(cur.id);
}

const aiWebImageCache = new Map();
const aiWebCreatedDatabaseKeys = new Set();

function aiWebDatabaseKey(id) {
  return `${state.root || ""}::${String(id || "")}`;
}

function rememberAiWebDatabase(id) {
  if (!id) return;
  if (aiWebCreatedDatabaseKeys.size >= 200) aiWebCreatedDatabaseKeys.clear();
  aiWebCreatedDatabaseKeys.add(aiWebDatabaseKey(id));
}

/** Web mode may add an inline drawing only to the page that is open right now. */
function aiWebDrawingAllowed(args = {}, context = null) {
  const a = args && typeof args === "object" ? args : {};
  const cur = (context || aiContextSnapshot())?.current;
  if (!cur || cur.kind !== "page" || !cur.id) return false;
  const pageId = String(a.pageId || cur.id);
  return pageId === String(cur.id);
}

/** Web mode may create a new database and then add columns/rows to that new database only. */
function aiWebDatabaseWriteAllowed(name, args = {}) {
  if (name === "create_database") return true;
  if (name !== "add_column" && name !== "add_row") return false;
  const a = args && typeof args === "object" ? args : {};
  const tableId = String(a.tableId || "");
  return !!tableId && aiWebCreatedDatabaseKeys.has(aiWebDatabaseKey(tableId));
}

/** Download remote markdown image lines into workspace assets for Web mode page writes. */
async function materializeAiPageImages(markdown, { max = 12, fetchImage = null } = {}) {
  const source = String(markdown ?? "");
  const images = extractRemoteImageLines(source, { max });
  if (!images.length) return { markdown: source, saved: [], failed: [] };
  const imageFetch = fetchImage || ((payload) => api.aiWebImage?.(payload));
  const replacements = [];
  const saved = [];
  const failed = [];
  const imagesAllowed = canAddImages();
  for (const image of images) {
    const alt = String(image.alt || "image").replace(/[\[\]\r\n]+/g, " ").replace(/\s+/g, " ").trim() || "image";
    try {
      if (!imagesAllowed) throw new Error("Images are disabled in this workspace");
      const cacheKey = `${state.root || ""}::${image.url}`;
      const cached = aiWebImageCache.get(cacheKey);
      if (cached) {
        replacements.push({ line: image.line, markdown: formatImageLine({ alt, path: cached.path }) });
        saved.push({ line: image.line, alt, url: image.url, path: cached.path, cached: true });
        continue;
      }
      let r = null;
      try { r = await imageFetch?.({ url: image.url }); } catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
      if (!r || !r.ok) throw new Error((r && r.error) || "Image download failed");
      const img = r.image || r;
      if (!img || !img.base64) throw new Error("Image download returned no data");
      const processed = await compressImageForStorage(img.name || "image.png", img.base64, img.contentType || "");
      const st = await aiRequest("store_asset", { filename: processed.name || "image.webp", data_base64: processed.base64 });
      if (!st.ok) throw new Error(st.error || "Could not store image");
      if (aiWebImageCache.size >= 120) aiWebImageCache.clear();
      aiWebImageCache.set(cacheKey, { path: st.result.path });
      replacements.push({ line: image.line, markdown: formatImageLine({ alt, path: st.result.path }) });
      saved.push({ line: image.line, alt, url: image.url, path: st.result.path });
    } catch (e) {
      failed.push({ url: image.url, error: String((e && e.message) || e) });
      replacements.push({ line: image.line, markdown: `[${alt}](${image.url})` });
    }
  }
  return { markdown: replaceRemoteImageLines(source, replacements), saved, failed };
}

function openArticleClarifyDialog(page) {
  return new Promise((resolve) => {
    const overlay = el("div", { class: "confirm-overlay article-clarify-overlay" });
    const close = (v) => { overlay.remove(); resolve(v); };
    const titleInput = el("input", { class: "form-input", type: "text", value: page && page.title ? String(page.title) : articleTitle(page) });
    const textArea = el("textarea", { class: "form-input article-clarify-text", rows: "12" });
    textArea.value = page && page.content ? String(page.content) : "";
    const error = el("div", { class: "form-warning", role: "alert" });
    const confirm = () => {
      if (!textArea.value.trim()) { error.textContent = "Enter the text to pull from the page."; textArea.focus(); return; }
      close({ title: titleInput.value.trim() || articleTitle(page), content: textArea.value });
    };
    overlay.append(el("div", { class: "confirm-dialog article-clarify-dialog", role: "dialog", "aria-label": "What to pull from the website" },
      el("h3", {}, "What should we pull?"),
      el("p", { class: "form-hint" }, "Baseless could not clearly identify the article on this page. Edit or choose the text to pull from the website."),
      el("label", { class: "form-label" }, "Page title", titleInput),
      el("label", { class: "form-label" }, "Article text", textArea),
      error,
      el("div", { class: "form-actions" },
        el("button", { class: "small-btn", type: "button", onclick: () => close(null) }, "Cancel"),
        el("button", { class: "small-btn primary", type: "button", onclick: confirm }, "Pull article"),
      ),
    ));
    overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(null); });
    document.body.append(overlay);
    requestAnimationFrame(() => titleInput.focus());
  });
}

async function pullArticlePage(page, { titleOverride = "", contentOverride = null } = {}) {
  const title = String(titleOverride || articleTitle(page)).trim() || "Web article";
  const data = { ...(page || {}), content: contentOverride != null ? contentOverride : (page && page.content) || "" };
  const initial = convertMarkdownTables(articleMarkdown(data)).markdown;
  const mat = await materializeAiPageImages(initial, { max: 20, fetchImage: (payload) => api.webArticleImage?.(payload) });
  const cr = await api.request("create", { kind: "page", title });
  if (!cr || !cr.ok) throw new Error((cr && cr.error) || "Could not create page");
  const id = cr.result.id;
  const sv = await savePageRequest( { id, title, body: mat.markdown });
  if (!sv || !sv.ok) throw new Error((sv && sv.error) || "Could not save article page");
  await reload();
  await openElement("page", id);
  const imgNote = mat.saved.length
    ? ` with ${mat.saved.length} image${mat.saved.length === 1 ? "" : "s"}`
    : "";
  const failNote = mat.failed.length ? ` (${mat.failed.length} image${mat.failed.length === 1 ? "" : "s"} failed)` : "";
  showToast(`Pulled article${imgNote}${failNote}`);
}

/** Power-menu action: ask for a URL, fetch the article page and pull it (with images). */
function openPullArticleDialog() {
  if (workspaceReadonly()) { showToast("Workspace is read-only"); return; }
  const overlay = el("div", { class: "confirm-overlay article-pull-overlay" });
  const urlInput = el("input", { class: "form-input article-url-input", type: "url", placeholder: "https://example.com/article", autocomplete: "off" });
  const error = el("div", { class: "form-warning", role: "alert" });
  const status = el("div", { class: "form-hint article-pull-status", role: "status" });
  const close = () => overlay.remove();
  const submitBtn = el("button", { class: "small-btn primary", type: "button" }, "Fetch article");
  const submit = async () => {
    error.textContent = "";
    const url = normalizeArticleUrl(urlInput.value);
    if (!url) { error.textContent = "Enter an http(s) URL."; urlInput.focus(); return; }
    submitBtn.disabled = true;
    status.textContent = "Fetching article…";
    let r = null;
    try { r = await api.webArticleFetch?.({ url, maxChars: 50000 }); } catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
    if (!r || !r.ok) {
      error.textContent = (r && r.error) || "Could not fetch that page.";
      status.textContent = "";
      submitBtn.disabled = false;
      return;
    }
    const page = r.page || {};
    close();
    // Ask what to pull when the fetched page is not clearly a single article.
    let titleOverride = "";
    let contentOverride = null;
    if (articleNeedsClarification(page)) {
      const clarified = await openArticleClarifyDialog(page);
      if (!clarified) return;
      titleOverride = clarified.title;
      contentOverride = clarified.content;
    }
    try {
      await pullArticlePage(page, { titleOverride, contentOverride });
    } catch (e) {
      showToast(String((e && e.message) || e));
    }
  };
  submitBtn.addEventListener("click", () => { void submit(); });
  urlInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); void submit(); }
    if (e.key === "Escape") { e.preventDefault(); close(); }
  });
  overlay.append(el("div", { class: "confirm-dialog article-pull-dialog", role: "dialog", "aria-label": "Pull article from URL" },
    el("h3", {}, "Pull article from URL"),
    el("p", { class: "form-hint" }, "Paste the URL of an article. Baseless fetches only that page (not the whole site), keeps the article text and downloads its images."),
    el("label", { class: "form-label" }, "Article URL", urlInput),
    status,
    error,
    el("div", { class: "form-actions" },
      el("button", { class: "small-btn", type: "button", onclick: close }, "Cancel"),
      submitBtn,
    ),
  ));
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(); });
  document.body.append(overlay);
  requestAnimationFrame(() => urlInput.focus());
}

/** Every request made on behalf of the built-in assistant excludes private items. */
function aiRequest(cmd, args = {}) {
  return api.request(cmd, { ...(args && typeof args === "object" ? args : {}), exclude_private: true });
}

async function aiCoreMutate(cmd, args = {}) {
  const r = await aiRequest(cmd, args || {});
  if (!r || !r.ok) return { ok: false, error: (r && r.error) || `${cmd} failed` };
  await reload();
  return { ok: true, result: r.result };
}

async function executeAiTool(name, args = {}, mode = "") {
  const a = args && typeof args === "object" ? args : {};
  switch (name) {
    case "read_feature_guide": {
      const topics = Array.isArray(a.topics) ? a.topics : (typeof a.topic === "string" ? [a.topic] : []);
      if (!topics.length) {
        return {
          ok: true,
          available_topics: AI_FEATURE_GUIDE_TOPICS.map((t) => ({ id: t.id, title: t.title, summary: t.summary })),
        };
      }
      const guide = featureGuideFor(topics);
      if (!guide.sections.length) {
        return {
          ok: false,
          error: `Unknown feature guide topic${guide.unknown.length === 1 ? "" : "s"}: ${guide.unknown.join(", ")}.`,
          available_topics: AI_FEATURE_GUIDE_TOPICS.map((t) => t.id),
        };
      }
      return {
        ok: true,
        guides: guide.sections.map((s) => ({ id: s.id, title: s.title, content: s.content })),
        ...(guide.unknown.length ? { unknown: guide.unknown } : {}),
      };
    }
    case "list_workspace": {
      const [w, s, l, t] = await Promise.all([
        aiRequest("workspace_info", {}),
        aiRequest("sidebar", {}),
        aiRequest("library", {}),
        aiRequest("tables", {}),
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
      const r = await aiRequest("page", { id: a.id });
      return r.ok ? { ok: true, page: r.result } : { ok: false, error: r.error };
    }
    case "read_database": {
      const limit = Math.min(200, Math.max(1, Number(a.limit) || 100));
      const params = a.viewId
        ? { tableId: a.tableId, viewId: a.viewId, limit }
        : { tableId: a.tableId, raw: true, limit };
      const r = await aiRequest("table", params);
      return r.ok ? { ok: true, database: r.result } : { ok: false, error: r.error };
    }
    case "search_workspace": {
      const r = await aiRequest("search", { query: String(a.query || ""), limit: Math.min(100, Math.max(1, Number(a.limit) || 20)) });
      return r.ok ? { ok: true, results: r.result.results || [] } : { ok: false, error: r.error };
    }
    case "query_sql": {
      const sql = String(a.sql || "").trim();
      if (!/^(select|with|explain)\b/i.test(sql)) return { ok: false, error: "Only read-only SELECT, WITH or EXPLAIN queries are allowed." };
      const r = await aiRequest("query", { sql });
      return r.ok ? { ok: true, ...r.result } : { ok: false, error: r.error };
    }
    case "web_search": {
      let r = null;
      try { r = await api.aiWebSearch?.({ query: String(a.query || ""), limit: a.limit }); } catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
      if (!r || !r.ok) return { ok: false, error: (r && r.error) || "Web search failed" };
      return { ok: true, query: r.query || String(a.query || ""), results: Array.isArray(r.results) ? r.results : [] };
    }
    case "web_fetch": {
      let r = null;
      try { r = await api.aiWebFetch?.({ url: String(a.url || ""), maxChars: a.maxChars }); } catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
      if (!r || !r.ok) return { ok: false, error: (r && r.error) || "Could not fetch page" };
      return { ok: true, page: r.page || null };
    }
    case "open_item": {
      if (a.kind === "page" || a.kind === "database") {
        if (!a.id) return { ok: false, error: "id is required for page/database" };
        const check = a.kind === "page"
          ? await aiRequest("page", { id: a.id })
          : await aiRequest("table", { tableId: a.id, raw: true, limit: 1 });
        if (!check.ok) return { ok: false, error: check.error };
        await openElement(a.kind, a.id, { newTab: false });
        return { ok: true, opened: { kind: a.kind, id: a.id } };
      }
      if (a.kind === "library") { await openLibrary(); return { ok: true, opened: { kind: "library" } }; }
      if (a.kind === "settings") {
        openSettings({ tab: a.tab ? String(a.tab) : null });
        return { ok: true, opened: { kind: "settings", tab: state.settingsTab } };
      }
      if (a.kind === "workspace") {
        openWorkspaceView();
        return { ok: true, opened: { kind: "workspace" } };
      }
      return { ok: false, error: "Unknown view kind." };
    }
    case "create_page": {
      const cr = await aiRequest("create", { kind: "page", title: String(a.title || "Untitled"), parent_id: a.parentId || null });
      if (!cr.ok) return { ok: false, error: cr.error };
      const id = cr.result.id;
      if (typeof a.markdown === "string" || (a.properties && typeof a.properties === "object")) {
        const pageMarkdown = typeof a.markdown === "string" ? convertMarkdownTables(a.markdown).markdown : "";
        const save = await aiRequest("save_page", {
          id, title: String(a.title || "Untitled"), body: pageMarkdown,
          ...(a.properties && typeof a.properties === "object" ? { properties: a.properties } : {}),
        });
        if (!save.ok) return { ok: false, error: save.error, id };
      }
      if (a.section) await aiRequest("set_element_section", { kind: "page", id, section: String(a.section) });
      await reload();
      return { ok: true, id, title: a.title, path: cr.result.path };
    }
    case "update_page": {
      const pr = await aiRequest("page", { id: a.id });
      if (!pr.ok) return { ok: false, error: pr.error };
      const cur = pr.result;
      const updateMode = a.mode === "replace" ? "replace" : "append";
      let markdown = typeof a.markdown === "string" ? a.markdown : null;
      if (markdown !== null) markdown = convertMarkdownTables(markdown).markdown;
      let imageResult = null;
      if (markdown !== null && mode === "web") {
        imageResult = await materializeAiPageImages(markdown);
        markdown = imageResult.markdown;
      }
      let body = String(cur.body || "");
      if (markdown !== null) {
        if (updateMode === "replace") body = markdown;
        else if (markdown.trim()) body = body.trim() ? `${body.replace(/\s+$/, "")}\n\n${markdown.replace(/^\s+/, "")}` : markdown;
      }
      const title = a.title != null ? String(a.title) : String(cur.title || "");
      const sp = await aiRequest("save_page", {
        id: a.id, title, body,
        ...(a.properties && typeof a.properties === "object" ? { properties: a.properties } : {}),
      });
      if (!sp.ok) return { ok: false, error: sp.error };
      await reload();
      return {
        ok: true, id: a.id, title, mode: updateMode,
        ...(imageResult ? { images: { saved: imageResult.saved, failed: imageResult.failed } } : {}),
      };
    }
    case "create_drawing": {
      const context = aiContextSnapshot();
      const pageId = String(a.pageId || (context?.current?.kind === "page" ? context.current.id : "")).trim();
      if (!pageId) return { ok: false, error: "pageId is required (or open a page to draw on)" };
      const pr = await aiRequest("page", { id: pageId });
      if (!pr.ok) return { ok: false, error: pr.error };
      const cur = pr.result;
      const built = buildAiDrawing({
        title: a.title,
        nodes: a.nodes,
        connections: a.connections,
        fullWidth: a.fullWidth,
        grid: a.grid,
      });
      if (!built.nodeCount) return { ok: false, error: "at least one node is required" };
      const block = "```baseless-drawing\n" + serializeDrawingBlock(built.scene) + "\n```";
      const existing = String(cur.body || "").replace(/\s+$/, "");
      const body = existing ? `${existing}\n\n${block}\n` : `${block}\n`;
      const sp = await aiRequest("save_page", { id: pageId, title: String(cur.title || ""), body });
      if (!sp.ok) return { ok: false, error: sp.error };
      await reload();
      return {
        ok: true,
        id: pageId,
        pageId,
        title: cur.title || "",
        drawing: {
          nodes: built.nodeCount,
          connections: built.connectionCount,
          elements: built.scene.elements.length,
          fullWidth: built.scene.full_width === true,
        },
        ...(built.skippedConnections.length ? { skipped_connections: built.skippedConnections } : {}),
      };
    }
    case "create_database": {
      const plan = normalizeDatabasePlan({
        titleColumnLabel: a.titleColumnLabel,
        columns: a.columns,
        rows: a.rows,
      });
      const dbTitle = String(a.title || "Untitled database");
      const cr = await aiRequest("create", { kind: "database", title: dbTitle, parent_id: a.parentId || null });
      if (!cr.ok) return { ok: false, error: cr.error };
      const tableId = cr.result.id;
      if (mode === "web") rememberAiWebDatabase(tableId);
      // `create` writes the table segment; ingest it before querying the title
      // column and adding columns/rows through the live read model.
      await aiRequest("ingest", {});
      const warnings = [];
      if (plan.titleColumnLabel) {
        const t = await aiRequest("table", { tableId, raw: true, limit: 1 });
        const defs = t.ok && t.result ? (t.result.column_defs || []) : [];
        const titleCol = defs.find((c) => c.key === "title");
        if (titleCol && titleCol.id) {
          const ur = await aiRequest("update_column", { columnId: titleCol.id, label: plan.titleColumnLabel });
          if (!ur.ok) warnings.push(`title column label: ${ur.error}`);
        } else {
          warnings.push("could not find title column");
        }
      }
      const createdColumns = [];
      const failedColumns = [];
      for (const col of plan.columns) {
        const r = await aiRequest("add_column", {
          tableId, key: col.key, label: col.label, field_type: col.field_type, config: col.config,
        });
        if (!r.ok) {
          failedColumns.push({ key: col.key, label: col.label, error: r.error });
          continue;
        }
        createdColumns.push({ id: r.result?.id || null, key: col.key, label: col.label, type: col.type, config: col.config });
      }
      const createdRows = [];
      const failedRows = [];
      for (const fields of plan.rows) {
        const r = await aiRequest("add_row", { tableId, fields });
        if (!r.ok) {
          failedRows.push({ title: fields.title || "", error: r.error });
          continue;
        }
        createdRows.push({ id: r.result?.id || null, page: r.result?.page || null, title: fields.title || "" });
      }
      await reload();
      return {
        ok: true,
        id: tableId,
        tableId,
        title: dbTitle,
        path: cr.result.path,
        titleColumnLabel: plan.titleColumnLabel || "Name",
        columns: [{ key: "title", label: plan.titleColumnLabel || "Name", type: "text" }, ...createdColumns],
        rows: createdRows,
        ...(warnings.length ? { warnings } : {}),
        ...(failedColumns.length ? { failed_columns: failedColumns } : {}),
        ...(failedRows.length ? { failed_rows: failedRows } : {}),
      };
    }
    case "update_workspace": {
      if (typeof a.name === "string" && a.name.trim()) {
        const r = await aiRequest("workspace_set_name", { name: a.name.trim() });
        if (!r.ok) return { ok: false, error: r.error };
      }
      if (a.regional && typeof a.regional === "object") {
        const r = await aiRequest("workspace_set_regional", a.regional);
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
      return aiCoreMutate(name, normalizeAddColumnArgs(a));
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
      el("p", { class: "welcome-p" }, "Optional and off by default. When enabled, the assistant knows what you are looking at and can read and act across the entire workspace. Destructive actions always stop for your confirmation first. Chats are saved on this computer and never synced to Git; messages are sent to your selected AI provider while you chat."),
      el("label", { class: "settings-check" }, enableBox, el("span", {}, "Enable AI assistant")),
      el("label", { class: "form-label" }, "Provider",
        el("div", { class: "git-field-row" },
          providerSel,
          el("button", {
            class: "small-btn", type: "button",
            onclick: async () => { state.ai.open = false; state.library.tab = "ai"; await openLibrary(); },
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
            el("div", { class: "welcome-section-head" },
              el("h2", { class: "welcome-h2" }, "Keyboard shortcuts"),
              el("button", { class: "welcome-btn", type: "button", onclick: openKeyboardShortcuts }, "View all…"),
            ),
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
async function openDatabaseRow(pageId, data = null) {
  if (!pageId) return;
  const sel = state.selection;
  const tableData = data || (sel.kind === "database" ? sel.data : null);
  const mode = resolveOpenMode(tableData && tableData.open_mode, tableData && tableData.layout);
  if (mode === "page") { await openElement("page", pageId); return; }
  await openBoardCard(pageId, mode);
}

/** Open a row page in the modal or side-panel overlay. */
async function openBoardCard(pageId, mode = "modal") {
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

/** Leave the board modal and open the same page in the normal full page view. */
async function openCardAsPage() {
  const modal = state.cardModal;
  if (!modal) return;
  if (bodySaveTimer) {
    clearTimeout(bodySaveTimer);
    bodySaveTimer = null;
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
    onmousedown: (e) => openElementMenu(e, "page", sel.id),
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
  let overlay = document.querySelector(".card-modal-overlay");
  const freshOverlay = !overlay;
  if (!overlay) {
    overlay = el("div", { class: "card-modal-overlay" });
    overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) closeCardModal(); });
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

function render() {
  hideChartTooltip();
  closeDbRowMenu();
  closeViewPicker();
  resetDbRenderMoreObserver();
  teardownPageToc();
  const prevSidebarSections = document.querySelector(".sidebar .sidebar-sections, .sidebar-hover-panel .sidebar-sections");
  const prevSidebarScroll = prevSidebarSections ? prevSidebarSections.scrollTop : 0;
  const modal = state.cardModal;
  const modalSelection = modal ? state.selection : null;
  if (modal) state.selection = modal.previous.selection;
  const app = document.querySelector("#app");
  app.style.setProperty("--sidebar-width", `${state.sidebarWidth}px`);
  app.dataset.aiPlacement = aiPanelPlacement();
  syncAiPanelWidth();
  const drawingFocusActive = !!(state.drawingFocus && state.selection.kind === "page" && state.selection.id === state.drawingFocus.pageId && !modal);
  const customTopBarActive = state.uiPrefs.customTopBarActive === true;
  app.classList.toggle("drawing-focus-active", drawingFocusActive);
  app.classList.toggle("has-custom-topbar", customTopBarActive);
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
  markMainStale(app);
  app.replaceChildren(
    ...(customTopBarActive ? [renderCustomTopBar()] : []),
    ...(sidebar ? [sidebar] : []),
    el(
      "div",
      { class: "content" },
      renderTopStrip(),
      contentBody,
      renderAudioBar(),
      renderVideoBar(),
      renderGitProgressDock(),
    ),
  );
  syncAiPanel(contentBody, oldPanel, oldOpen);
  if (modal) {
    state.selection = modalSelection;
    renderCardModal();
  }
  syncAudioUi();
  queueViewTabsResponsive();
  syncWindowPresence();
  // Preserve the sidebar's exact scroll position across rebuilds, then only
  // scroll if the active row is completely outside the viewport (e.g. opened
  // via search/link/history). Clicking a visible row must never move it.
  for (const sc of document.querySelectorAll(".sidebar .sidebar-sections, .sidebar-hover-panel .sidebar-sections")) {
    if (sc.scrollTop !== prevSidebarScroll) sc.scrollTop = prevSidebarScroll;
  }
  requestAnimationFrame(() => {
    const scroller = document.querySelector(".sidebar .sidebar-sections, .sidebar-hover-panel .sidebar-sections");
    const active = document.querySelector(".sidebar .sidebar-row.active, .sidebar-hover-panel .sidebar-row.active");
    if (active && scroller) ensureSidebarRowVisible(scroller, active);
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
  const allowCover = contentSettings().allow_cover_images;
  return el("div", { class: "view-cover" },
    img,
    el("div", { class: "view-cover-actions" },
      allowCover ? el("button", { class: "view-cover-btn", title: "Change cover", onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); openCoverPopover(e.currentTarget, kind, id, cover, "upload"); } }, "Change image") : null,
      allowCover ? el("button", { class: "view-cover-btn", title: "Choose a color gradient", onmousedown: (e) => { e.preventDefault(); e.stopPropagation(); openCoverPopover(e.currentTarget, kind, id, cover, "gradient"); } }, "Gradient") : null,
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
  if (compactSidebarNeedsRender()) render();
  refreshAiPlacement();
  queueViewTabsResponsive();
});
document.addEventListener("mousedown", (e) => {
  if (state.sidebarOverlayOpen && !e.target.closest?.(".sidebar-hover-panel") && !e.target.closest?.(".compact-overlay-btn")) closeSidebarOverlay();
  if (blockMenu && !e.target.closest?.(".block-menu") && !e.target.closest?.(".block-handle")) closeBlockMenu();
  if (slash && !e.target.closest?.(".slash-menu") && !e.target.closest?.(".block-editable")) closeSlash();
  if (iconPicker && !e.target.closest?.(".icon-picker") && !e.target.closest?.(".icon-btn") && !e.target.closest?.(".icon-picker-anchor")) closeIconPicker();
  if (sidebarMenu && !e.target.closest?.(".sidebar-menu") && !e.target.closest?.(".sidebar-dots")) closeSidebarMenu();
  if (state.pageMenu && !e.target.closest?.(".page-menu") && !e.target.closest?.(".page-more-btn")) closePageMenu();
  closeWorkspaceMenuIfOutside(e.target);
  if (state.overallCalendar.sourcesOpen && !e.target.closest?.(".overall-calendar-source-drawer, .overall-calendar-sources-btn")) {
    state.overallCalendar.sourcesOpen = false;
    if (state.selection.kind === "calendar") render();
  }
  closeTableCtxMenuIfOutside(e.target);
  if (linkPagePicker && !e.target.closest?.(".linkpage-picker") && !e.target.closest?.(".slash-menu")) closeLinkPagePicker();
  if (sidebarRename && !e.target.closest?.(".sidebar-rename")) closeSidebarRename();
  if (state.ai.modeMenuOpen && !e.target.closest?.(".ai-mode-select")) {
    state.ai.modeMenuOpen = false;
    const menu = document.querySelector(".ai-mode-menu");
    if (menu) menu.remove();
    const trigger = document.querySelector(".ai-mode-trigger");
    if (trigger) trigger.setAttribute("aria-expanded", "false");
  }
  if (state.ai.chatsMenuOpen && !e.target.closest?.(".ai-chats-select")) {
    state.ai.chatsMenuOpen = false;
    const menu = document.querySelector(".ai-chats-menu");
    if (menu) menu.remove();
    const trigger = document.querySelector(".ai-chats-trigger");
    if (trigger) trigger.setAttribute("aria-expanded", "false");
  }
});
document.addEventListener("keydown", (e) => {
  if (isShortcutsOverlayOpen()) {
    if (e.key === "Escape") { e.preventDefault(); closeKeyboardShortcuts(); }
    return;
  }
  if (isSuperMenuOpen()) {
    if (e.key === "Escape") { e.preventDefault(); closeSuperMenu(); }
    return;
  }
  if (isSuperMenuShortcut(e)) {
    e.preventDefault();
    openSuperMenu("main");
    return;
  }
  if (isFuzzyOpen()) {
    if (e.key === "Escape") { e.preventDefault(); closeFuzzyFinder(); }
    return;
  }
  if (newPageMenu) { newPageMenu.onKey(e); if (!newPageMenu) return; return; }
  if ((state.ai.modeMenuOpen || state.ai.chatsMenuOpen) && e.key === "Escape") {
    e.preventDefault();
    state.ai.modeMenuOpen = false;
    state.ai.chatsMenuOpen = false;
    render();
    return;
  }
  // Inline text formatting shortcuts while page text is selected.
  if (handleInlineFormatShortcut(e)) return;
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
  // Shift+Tab cycles assistant modes while the assistant is open.
  if (isAiModeCycleShortcut(e) && aiModeCycleFromKeyboard()) {
    e.preventDefault();
    cycleAiMode();
    return;
  }
  // Ctrl/Cmd+, opens Settings.
  if (isSettingsShortcut(e)) {
    e.preventDefault();
    openSettings();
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
  // Ctrl/Cmd+Shift+B (any layout): cycle sidebar modes.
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
  if (e.key === "Escape") {
    if (state.overallCalendar.sourcesOpen) {
      state.overallCalendar.sourcesOpen = false;
      if (state.selection.kind === "calendar") render();
    }
    closeNewPageMenu(); closeBlockMenu(); closeSlash(); closeIconPicker(); closeSidebarMenu(); closeSidebarRename(); hideFormatBar(); closePageMenu(); closeLinkPagePicker(); closeWorkspaceMenu(); closeTableCtxMenu(); closeSidebarOverlay(); clearBlockSelection({ restoreFocus: true });
  }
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

  const hlSplit = el("div", { class: "fmt-split" },
    B(el("span", { class: "mi", "aria-hidden": "true" }, "ink_highlighter"), `Highlight (${state.theme.highlightColor}) (${formatShortcut("Shift+H", APP_PLATFORM)})`, () => applyInlineFormat("highlight", state.theme.highlightColor), "fmt-hl"),
    B("▾", "Choose highlight color", () => toggleHighlightPalette(bar, "highlight"), "fmt-hl-more"),
  );
  bar.append(
    B("B", `Bold (${formatShortcut("B", APP_PLATFORM)})`, () => applyInlineFormat("bold"), "fmt-bold"),
    B("I", `Italic (${formatShortcut("I", APP_PLATFORM)})`, () => applyInlineFormat("italic"), "fmt-italic"),
    B("U", `Underline (${formatShortcut("U", APP_PLATFORM)})`, () => applyInlineFormat("underline"), "fmt-underline"),
    B("S", `Strikethrough (${formatShortcut("Shift+X", APP_PLATFORM)})`, () => applyInlineFormat("strike"), "fmt-strike"),
    B("</>", "Code", () => applyInlineFormat("code"), "fmt-code"),
    B(el("span", { class: "mi", "aria-hidden": "true" }, "link"), "Link", () => {
      const s = window.getSelection();
      fmtSavedRange = s.rangeCount ? s.getRangeAt(0).cloneRange() : null;
      fmtLinkInput = true;
      renderFormatBar(rect);
    }, "fmt-link"),
    hlSplit,
    B(el("span", { class: "mi", "aria-hidden": "true" }, "format_color_text"), `Text color (${formatShortcut("Shift+C", APP_PLATFORM)})`, () => toggleHighlightPalette(bar, "color"), "fmt-color"),
    B("✕", `Clear formatting (${formatShortcut("Shift+E", APP_PLATFORM)})`, () => applyInlineFormat("clear"), "fmt-clear"),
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
  pal.append(
    el("button", {
      class: "hl-default",
      title: mode === "color" ? "Default text color" : "No highlight (default)",
      onmousedown: (e) => {
        e.preventDefault();
        applyInlineFormat(mode, "");
        pal.remove();
        activePalette = null;
      },
    }, "Default"),
  );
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
  editable.__inlineSig = inlineTokenSignature(inlineTokensFor(md));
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

const INLINE_FORMAT_TAGS = "strong,em,u,s,strike,del,code,mark,a,b,i,span[data-color],span[style]";

/** Strip inline formatting wrappers inside a cloned/extracted DOM fragment. */
function unwrapInlineFormatting(root) {
  for (const node of [...root.querySelectorAll(INLINE_FORMAT_TAGS)]) {
    const parent = node.parentNode;
    if (!parent) continue;
    while (node.firstChild) parent.insertBefore(node.firstChild, node);
    node.remove();
  }
}

/** Split any formatting ancestors around an inserted node so it is plain text. */
function liftOutOfFormatting(node, editable) {
  while (node.parentNode && node.parentNode !== editable && node.parentNode.matches?.(INLINE_FORMAT_TAGS)) {
    const parent = node.parentNode;
    const grand = parent.parentNode;
    if (!grand) break;
    const after = parent.cloneNode(false);
    let hasAfter = false;
    while (node.nextSibling) { after.appendChild(node.nextSibling); hasAfter = true; }
    if (hasAfter) grand.insertBefore(after, parent.nextSibling);
    grand.insertBefore(node, parent.nextSibling);
    if (!parent.firstChild) parent.remove();
  }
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
    // Extract only the selected range, strip every inline wrapper from that
    // fragment, then lift the plain text out of any enclosing formatting
    // wrappers so partial selections inside bold/link/mark become plain too.
    const frag = range.extractContents();
    unwrapInlineFormatting(frag);
    const inserted = [...frag.childNodes];
    range.insertNode(frag);
    for (const node of inserted) liftOutOfFormatting(node, editable);
    if (inserted.length && inserted[0].parentNode) {
      const r = document.createRange();
      r.setStartBefore(inserted[0]);
      r.setEndAfter(inserted[inserted.length - 1]);
      sel.removeAllRanges();
      sel.addRange(r);
    }
    commitEditable(editable);
    rerenderFormatBar();
    return;
  }
  if (kind === "bold" || kind === "italic" || kind === "underline" || kind === "strike") {
    const selOff = selectionOffsetsInEditable(editable);
    document.execCommand("styleWithCSS", false, false);
    const cmd = { bold: "bold", italic: "italic", underline: "underline", strike: "strikeThrough" }[kind];
    document.execCommand(cmd, false, null);
    if (selOff) selectEditableOffsets(editable, selOff.start, selOff.end);
    commitEditable(editable);
    rerenderFormatBar();
    return;
  }
  if (kind === "code" || kind === "highlight" || kind === "link" || kind === "color") {
    // If the selection is already inside a mark / color span, recolor it or
    // unwrap it when returning to the default appearance.
    if (kind === "highlight" || kind === "color") {
      const selector = kind === "highlight" ? "mark" : "span[data-color]";
      const n = range.commonAncestorContainer;
      const pe = n.nodeType === Node.ELEMENT_NODE ? n : n.parentElement;
      const existing = pe?.closest?.(selector);
      if (!value) {
        const targets = [...editable.querySelectorAll(selector)].filter((node) => range.intersectsNode(node));
        if (targets.length) {
          for (const node of targets) {
            const parent = node.parentNode;
            if (!parent) continue;
            const frag = document.createDocumentFragment();
            while (node.firstChild) frag.appendChild(node.firstChild);
            node.replaceWith(frag);
          }
          commitEditable(editable);
          rerenderFormatBar();
          return;
        }
        return;
      }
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

/** Ensure the selection formatting toolbar exists for the active selection. */
function ensureFormatBarForSelection() {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
  if (isMultiBlockSelection()) {
    if (!fmtBar || !fmtBar.multi || !document.querySelector(".fmt-bar")) {
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      if (!rect || (rect.width === 0 && rect.height === 0)) return null;
      fmtBar = { multi: true };
      renderFormatBar(rect);
    }
    return fmtBar;
  }
  const editable = editableFromSelection();
  if (!editable) return null;
  if (!fmtBar || fmtBar.editable !== editable || !document.querySelector(".fmt-bar")) showFormatBar(editable);
  return fmtBar;
}

/** Apply an inline-formatting keyboard shortcut to the selected page text. */
function handleInlineFormatShortcut(e) {
  const action = inlineFormatAction(e);
  if (!action) return false;
  const ae = document.activeElement;
  if (ae?.matches?.("input, textarea, select")) return false;
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return false;
  const multi = isMultiBlockSelection();
  const editable = multi ? null : editableFromSelection();
  if (!multi && !editable) return false;
  e.preventDefault();
  e.stopPropagation();
  if (action === "color") {
    const barInfo = ensureFormatBarForSelection();
    const bar = document.querySelector(".fmt-bar");
    if (barInfo && bar) {
      if (activePalette && activePalette.mode === "color") {
        bar.querySelector(".hl-palette")?.remove();
        activePalette = null;
      } else {
        toggleHighlightPalette(bar, "color");
      }
    }
    return true;
  }
  if (editable) ensureFormatBarForSelection();
  const kind = action === "highlight" ? "highlight" : action;
  const value = action === "highlight" ? (state.theme.highlightColor || "yellow") : undefined;
  applyInlineFormat(kind, value);
  return true;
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

/** Mark editables in a DOM tree that is about to be replaced so their blur
 *  handlers cannot write stale text back into the block model. */
function markMainStale(root) {
  root?.querySelectorAll('[contenteditable="true"], .code-input').forEach((node) => { node.__stale = true; });
}

/** First block row visible in the main panel, used as a scroll anchor across
 *  rerenders when async blocks change height after the DOM swap. */
function captureMainScrollAnchor(main) {
  if (!main) return null;
  const mainRect = main.getBoundingClientRect();
  const rows = [...main.querySelectorAll(".block-row[data-block-uid]")].map((row) => {
    const r = row.getBoundingClientRect();
    return { uid: row.dataset.blockUid, top: r.top, bottom: r.bottom };
  });
  return pickScrollAnchor(rows, mainRect.top, mainRect.bottom);
}

/** Restore main-panel scroll after a DOM swap. Keeps the captured block
 *  anchor at the same viewport offset while async content settles via
 *  ResizeObserver; a user wheel/touch gesture cancels the adjustment so it can
 *  never fight intentional scrolling. */
function restoreMainScroll(fresh, scrollTop, anchor) {
  if (!fresh) return;
  fresh.scrollTop = scrollTop;
  if (!anchor || anchor.uid == null) return;
  const baselineOffset = anchor.offset;
  let cancelled = false;
  let raf = 0;
  let timer = 0;
  let ro = null;
  let cleanup = () => {};
  const anchorOffsetNow = () => {
    const row = [...fresh.querySelectorAll(".block-row[data-block-uid]")]
      .find((r) => r.dataset.blockUid === String(anchor.uid));
    if (!row) return null;
    return row.getBoundingClientRect().top - fresh.getBoundingClientRect().top;
  };
  const apply = () => {
    if (cancelled) return;
    if (!fresh.isConnected) { cleanup(); return; }
    const rel = anchorOffsetNow();
    if (rel == null) return;
    const max = Math.max(0, fresh.scrollHeight - fresh.clientHeight);
    const next = scrollTopForAnchor({
      scrollTop: fresh.scrollTop, currentOffset: rel, anchorOffset: baselineOffset, maxScroll: max,
    });
    if (Math.abs(next - fresh.scrollTop) > 0.5) fresh.scrollTop = next;
  };
  const schedule = () => {
    if (cancelled || raf) return;
    raf = requestAnimationFrame(() => { raf = 0; apply(); });
  };
  cleanup = () => {
    if (cancelled) return;
    cancelled = true;
    clearTimeout(timer);
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    ro?.disconnect();
    fresh.removeEventListener("wheel", cleanup, true);
    fresh.removeEventListener("touchstart", cleanup, true);
    fresh.removeEventListener("touchmove", cleanup, true);
  };
  apply();
  if (typeof ResizeObserver !== "undefined") {
    ro = new ResizeObserver(schedule);
    const pageContent = fresh.querySelector(".page-container");
    if (pageContent) ro.observe(pageContent);
    const coverSlot = fresh.querySelector(".view-cover-slot");
    if (coverSlot) ro.observe(coverSlot);
    ro.observe(fresh);
  }
  fresh.addEventListener("wheel", cleanup, { capture: true, passive: true });
  fresh.addEventListener("touchstart", cleanup, { capture: true, passive: true });
  fresh.addEventListener("touchmove", cleanup, { capture: true, passive: true });
  timer = setTimeout(cleanup, 5000);
  schedule();
}

/** Replace only the <main> panel (editor interactions keep the sidebar intact). */
function rerenderMain() {
  teardownPageToc();
  closeDbRowMenu();
  closeViewPicker();
  resetDbRenderMoreObserver();
  if (state.cardModal) {
    const oldModalMain = document.querySelector(".card-modal-body > main.main");
    if (!oldModalMain) { render(); return; }
    const scrollModal = oldModalMain.scrollTop;
    const modalAnchor = captureMainScrollAnchor(oldModalMain);
    const freshModal = renderMain();
    markMainStale(oldModalMain);
    oldModalMain.replaceWith(freshModal);
    restoreMainScroll(freshModal, scrollModal, modalAnchor);
    const oldToolbar = document.querySelector(".card-modal-toolbar");
    if (oldToolbar) oldToolbar.replaceWith(renderCardModalToolbar());
    syncAudioUi();
    queueViewTabsResponsive();
    return;
  }
  const old = document.querySelector("main.main");
  if (!old) { render(); return; }
  const scroll = old.scrollTop;
  const anchor = captureMainScrollAnchor(old);
  // Keep the database tables' horizontal scroll positions across the rebuild.
  const hscroll = [...old.querySelectorAll(".db-table-editor .tablewrap")].map((w) => w.scrollLeft);
  const fresh = renderMain();
  markMainStale(old);
  old.replaceWith(fresh);
  restoreMainScroll(fresh, scroll, anchor);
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
  syncAudioUi();
  queueViewTabsResponsive();
}



(async () => {
  const loadFonts = async () => { try { return await api.systemFonts?.(); } catch { return null; } };
  const loadOmarchy = async () => { try { return await api.omarchyTheme?.(); } catch { return null; } };
  const [installed, omarchy] = await Promise.all([loadFonts(), loadOmarchy()]);
  if (installed && installed.groups) {
    state.fontOptions = normalizeFontOptions(installed.groups);
    state.fontSource = installed.source || "system";
  }
  adoptOmarchyTheme(omarchy, { initial: true });
  state.theme = normalizeThemeForApp(state.theme);
  applyTheme();
  api.onOmarchyThemeChanged?.((info) => adoptOmarchyTheme(info));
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
    adoptUiPrefs(prefs);
    if (state.uiPrefs.customTopBarActive) render();
    else if (state.selection?.kind === "settings") render();
  });
  api.onWindowMaximized?.((maximized) => {
    state.windowMaximized = !!maximized;
    updateCustomTopBarMaxButton();
  });

  api.onGitLocalChange?.((info) => {
    if (info && info.path) scheduleGitSyncOnChange();
  });
  api.onWorkspaceFileChanged?.((info) => {
    if (info && info.path) handleWorkspaceFileChange(info.path);
  });
  api.onOtherWindowPages?.((pages) => {
    state.otherWindowPages = new Set(Array.isArray(pages) ? pages : []);
    updatePagePresenceBanners();
  });
  api.onSlidesPresenterCommand?.((cmd) => handleSlidesPresenterCommand(cmd));
  api.onSlidesPresenterClosed?.(() => handleSlidesPresenterClosed());
  state.embedOrigin = (await api.embedOrigin?.()) || "";
  const uiPrefs = await api.uiPrefs?.();
  if (uiPrefs) adoptUiPrefs(uiPrefs);
  try { state.windowMaximized = !!(await api.windowIsMaximized?.()); } catch { /* optional */ }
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
  if (!initial && homeConfig().enabled) initial = { kind: "home", id: "home" };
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
        if (!sortWarned) { sortWarned = true; showToast("Sorted view — clear the sort (↺ Custom order) to reorder pages"); }
        return;
      }
      {
        const sel = state.selection;
        if (sel.kind === "database" && sel.data) {
          const filtered = !filterIsEmpty(effectiveFilter(tableViewState(tableId), sel.data.views || []));
          const grouped = !!effectiveGroupBy(tableId, sel.data);
          if (filtered || grouped) {
            if (!sortWarned) { sortWarned = true; showToast("Filtered, grouped or sorted view — clear it to reorder pages"); }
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

