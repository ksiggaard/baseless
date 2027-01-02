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
import { createQuizPagesFeature } from "./features/quiz-pages.js";
import { createTableBlockViewFeature } from "./features/table-block-view.js";
import { createPropertyPopoversFeature } from "./features/property-popovers.js";
import { createDrawingBlockViewFeature } from "./features/drawing-block-view.js";
import { createPropertyEditorsFeature } from "./features/property-editors.js";
import { createViewCoverChromeFeature } from "./features/view-cover-chrome.js";
import { createSuperMenuFeature } from "./features/super-menu-view.js";
import { createPageEditorFeature } from "./features/page-editor-view.js";
import { createLinkBlockFeature } from "./features/link-block-view.js";
import { createSummaryBlockFeature } from "./features/summary-block-view.js";
import { createFormatBarFeature } from "./features/format-bar.js";
import { createBlockControlsFeature } from "./features/block-controls.js";
import { createAiPanelFeature } from "./features/ai-panel.js";
import { createInlineMarkdownFeature } from "./features/inline-markdown.js";
import { createIconPickerFeature } from "./features/icon-picker.js";
import { createBlockInteractionsFeature } from "./features/block-interactions.js";
import { createWelcomeCardModalFeature } from "./features/welcome-card-modal.js";
import { createDiagnosticsFeature } from "./features/diagnostics.js";
import { createAppShellFeature } from "./features/app-shell.js";
import { createSidebarFeature } from "./features/sidebar-feature.js";
import { createBlockRowViewFeature } from "./features/block-row-view.js";
import { createColumnDialogsFeature } from "./features/column-dialogs.js";
import { createDatabaseRowEditFeature } from "./features/database-row-edit.js";
import { createDatabaseRowMenusFeature } from "./features/database-row-menus.js";
import { createAppRuntimeFeature } from "./features/app-runtime.js";
import { createEditorCommandsFeature } from "./features/editor-commands.js";
import { createNewPageCommandsFeature } from "./features/new-page-commands.js";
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
import { calendarDateFields, effectiveCalendarDates, calendarCardProperties, calendarShowPropertyNames, buildCalendarEvents, eventsForDay, agendaDaysForMonth, monthGrid, calendarMonthLabel, calendarWeekdayLabels, shiftCalendarMonth, adjacentEventMonth, normalizeCalendarMonthInput, calendarDateValueForDay, todayIso } from "./calendar-model.js";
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
const HIGHLIGHT_COLORS = ["yellow", "orange", "red", "pink", "purple", "blue", "cyan", "green", "gray", "brown"];
const pageHistories = new Map();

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
  calendarAgenda: {},    // `${tableId}:${viewId|all}` / "overall" -> true when agenda list view is active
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
  uiPrefs: { hideAppMenu: false, customTopBar: false, customTopBarActive: false, customTopBarRestartRequired: false, windowControlsSide: "right", controlsSideLeft: false, windowControlsStyle: "baseless", drawsWindowControls: true, canChooseWindowControlsSide: false, author: "", defaultAuthor: "", imageQuality: 80, mcpEnabled: false, mcpWritesEnabled: false, canHideAppMenu: true }, // per-install UI preferences (from main process)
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
    prefs: { enabled: false, provider: "anthropic", model: "", effectiveModel: "", baseUrl: "", hasApiKey: false, needsKey: true, needsBaseUrl: false, isCli: false, claudeCliAvailable: false, providers: [], panelPosition: "auto", capabilities: null },
    workspace: { instructions: "", memory: "", skills: [], clientMemory: "", readonly: false },
    chats: [], activeChatId: null, open: false, busy: false, draft: "", error: "", pendingConfirm: null, modeMenuOpen: false, chatsMenuOpen: false, pendingAttachments: [],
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

const chartFeature = createChartFeature({ el: (...args) => appRuntimeFeature.el(...args), state, api });
const { fetchChartTable, renderChartPreview, scheduleChartRender, openChartConfigDialog, hideChartTooltip, clearChartTableCache, getCachedChartTable } = chartFeature;

const dashboardFeature = createDashboardFeature({
  el: (...args) => appRuntimeFeature.el(...args), state, showToast: (...args) => sidebarFeature.showToast(...args), rerenderMain: (...args) => appShellFeature.rerenderMain(...args), currentReadonly: (...args) => appRuntimeFeature.currentReadonly(...args), tableViewState: (...args) => appRuntimeFeature.tableViewState(...args), dbRequest: (...args) => newPageCommandsFeature.dbRequest(...args), reloadTable: (...args) => newPageCommandsFeature.reloadTable(...args),
  setTableViewOptions: (...args) => newPageCommandsFeature.setTableViewOptions(...args), realTableId: (...args) => appRuntimeFeature.realTableId(...args), paintChartHost: chartFeature.paintChartHost,
  installChartInteractivity: chartFeature.installChartInteractivity, hideChartTooltip: chartFeature.hideChartTooltip,
});
const { dashboardEditScope, saveDashboardConfig, renderDashboard, openDashboardWidgetDialog } = dashboardFeature;

const timelineFeature = createTimelineFeature({
  el: (...args) => appRuntimeFeature.el(...args), state, showToast: (...args) => sidebarFeature.showToast(...args), rerenderMain: (...args) => appShellFeature.rerenderMain(...args), currentReadonly: (...args) => appRuntimeFeature.currentReadonly(...args), tableViewState: (...args) => appRuntimeFeature.tableViewState(...args), dbRequest: (...args) => newPageCommandsFeature.dbRequest(...args), reloadTable: (...args) => newPageCommandsFeature.reloadTable(...args),
  setTableViewOptions: (...args) => newPageCommandsFeature.setTableViewOptions(...args), openDatabaseRow: (...args) => welcomeCardModalFeature.openDatabaseRow(...args), numberDisplayNode: (...args) => appRuntimeFeature.numberDisplayNode(...args), rollupNumericDisplayNode: (...args) => appRuntimeFeature.rollupNumericDisplayNode(...args),
  formulaValueNode: (...args) => appRuntimeFeature.formulaValueNode(...args), buttonConfigFromDef: (...args) => buttonRuntimeFeature.buttonConfigFromDef(...args),
  propertyPill: (...args) => propertyEditorsFeature.propertyPill(...args), moveAcrossDivider: (...args) => appRuntimeFeature.moveAcrossDivider(...args), dividerRowEl: (...args) => appRuntimeFeature.dividerRowEl(...args),
});
const { renderTimeline, openTimelineOptionsDialog, timelineValueNode } = timelineFeature;

const workspaceSwitchFeature = createWorkspaceSwitchFeature({
  el: (...args) => appRuntimeFeature.el(...args), state, api, render: (...args) => appShellFeature.render(...args), renderIconEl: (...args) => iconPickerFeature.renderIconEl(...args), showToast: (...args) => sidebarFeature.showToast(...args), workspaceReadonly: (...args) => appRuntimeFeature.workspaceReadonly(...args), adoptMeta: (...args) => appRuntimeFeature.adoptMeta(...args),
  closePageConflictDialogs: (...args) => appRuntimeFeature.closePageConflictDialogs(...args), closePageMergeDialogs: (...args) => appRuntimeFeature.closePageMergeDialogs(...args), homeConfig: (...args) => appRuntimeFeature.homeConfig(...args), loadElement: (...args) => appRuntimeFeature.loadElement(...args), loadHome: (...args) => appRuntimeFeature.loadHome(...args), pushHistory: (...args) => appRuntimeFeature.pushHistory(...args),
  refresh: (...args) => appRuntimeFeature.refresh(...args), refreshAiChats: (...args) => appRuntimeFeature.refreshAiChats(...args), refreshAiPrefs: (...args) => appRuntimeFeature.refreshAiPrefs(...args), refreshAiWorkspace: (...args) => appRuntimeFeature.refreshAiWorkspace(...args), refreshGitStatus: (...args) => appRuntimeFeature.refreshGitStatus(...args),
  clearChartTableCache, clearButtonColumnDefsCache: () => buttonRuntimeFeature.clearButtonColumnDefsCache(),
});
const {
  ensureWorkspaceMigrations, resetWorkspaceCaches, applyWorkspaceInfo, closeSwitchDialog,
  openSwitchWorkspaceDialog, promptText, getWindowPresenceKey, setWindowPresenceKey,
} = workspaceSwitchFeature;

const sidebarViewFeature = createSidebarViewFeature({
  el: (...args) => appRuntimeFeature.el(...args), state, api, platform: APP_PLATFORM, brandSvg: (...args) => appRuntimeFeature.brandSvg(...args), defaultTypeIcon: (...args) => sidebarFeature.defaultTypeIcon(...args), renderIconEl: (...args) => iconPickerFeature.renderIconEl(...args), showToast: (...args) => sidebarFeature.showToast(...args),
  workspaceReadonly: (...args) => appRuntimeFeature.workspaceReadonly(...args), homeConfig: (...args) => appRuntimeFeature.homeConfig(...args), setSidebarMode: (...args) => appRuntimeFeature.setSidebarMode(...args), toggleSidebar: (...args) => appRuntimeFeature.toggleSidebar(...args), closeSidebarOverlay: (...args) => appRuntimeFeature.closeSidebarOverlay(...args),
  toggleSidebarOverlay: (...args) => appRuntimeFeature.toggleSidebarOverlay(...args), openElement: (...args) => appRuntimeFeature.openElement(...args), openHome: (...args) => appRuntimeFeature.openHome(...args), openLibrary: (...args) => appRuntimeFeature.openLibrary(...args), openMediaLibrary: (...args) => appRuntimeFeature.openMediaLibrary(...args), openOverallCalendar: (...args) => appRuntimeFeature.openOverallCalendar(...args),
  openSettings: (...args) => appRuntimeFeature.openSettings(...args), openNewPageMenu: (...args) => newPageCommandsFeature.openNewPageMenu(...args), openSwitchWorkspaceDialog, openWorkspaceView: (...args) => appRuntimeFeature.openWorkspaceView(...args), applyWorkspaceInfo,
  promptText, refresh: (...args) => appRuntimeFeature.refresh(...args), refreshSidebarItems: (...args) => appRuntimeFeature.refreshSidebarItems(...args), refreshWorkspaceMeta: (...args) => pageEditorFeature.refreshWorkspaceMeta(...args), render: (...args) => appShellFeature.render(...args), reload: (...args) => appRuntimeFeature.reload(...args),
  renderSidebarItems: (...args) => sidebarFeature.renderSidebarItems(...args), openFuzzyFinder: (...args) => fuzzyFeature.openFuzzyFinder(...args),
  confirmDialog: (...args) => sidebarFeature.confirmDialog(...args), triggerGitSync: (...args) => gitViewFeature.triggerGitSync(...args),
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
  el: (...args) => appRuntimeFeature.el(...args), state, api, render: (...args) => appShellFeature.render(...args), renderIconEl: (...args) => iconPickerFeature.renderIconEl(...args), showToast: (...args) => sidebarFeature.showToast(...args), confirmDialog: (...args) => sidebarFeature.confirmDialog(...args), currentReadonly: (...args) => appRuntimeFeature.currentReadonly(...args),
  defaultTypeIcon: (...args) => sidebarFeature.defaultTypeIcon(...args), reload: (...args) => appRuntimeFeature.reload(...args), renderInlineHtml: (...args) => inlineMarkdownFeature.renderInlineHtml(...args),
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
  el: (...args) => appRuntimeFeature.el(...args), state, api, platform: APP_PLATFORM, showToast: (...args) => sidebarFeature.showToast(...args), workspaceReadonly: (...args) => appRuntimeFeature.workspaceReadonly(...args), applyViewOption: (...args) => appRuntimeFeature.applyViewOption(...args),
  confirmAndDeleteElement: (...args) => sidebarFeature.confirmAndDeleteElement(...args), confirmAndDeleteRowPage: (...args) => sidebarFeature.confirmAndDeleteRowPage(...args), confirmDiscardExtension: (...args) => sidebarFeature.confirmDiscardExtension(...args), contentSettings: (...args) => appRuntimeFeature.contentSettings(...args),
  exitRevisionMode, exportDatabaseSpreadsheet: (...args) => appRuntimeFeature.exportDatabaseSpreadsheet(...args), exportPagePdf: (...args) => appRuntimeFeature.exportPagePdf(...args), fetchTableForSpreadsheet: (...args) => appRuntimeFeature.fetchTableForSpreadsheet(...args),
  isRowOrTemplatePageData, openCoverPopover: (...args) => viewCoverChromeFeature.openCoverPopover(...args), openCreateExtensionDialog: (...args) => sidebarFeature.openCreateExtensionDialog(...args), openIconPicker: (...args) => iconPickerFeature.openIconPicker(...args),
  openMergeExtensionDialog: (...args) => sidebarFeature.openMergeExtensionDialog(...args), openPullOutOfDatabaseDialog: (...args) => sidebarFeature.openPullOutOfDatabaseDialog(...args), openRevisionMode, openSpreadsheetImport: (...args) => appRuntimeFeature.openSpreadsheetImport(...args),
  openTemplatesForTable: (...args) => appRuntimeFeature.openTemplatesForTable(...args), pageHistories, redoPage: (...args) => appRuntimeFeature.redoPage(...args), reloadTable: (...args) => newPageCommandsFeature.reloadTable(...args), reloadTableData: (...args) => appRuntimeFeature.reloadTableData(...args), setPageType: (...args) => newPageCommandsFeature.setPageType(...args),
  setTableViewOptions: (...args) => newPageCommandsFeature.setTableViewOptions(...args), setViewCover: (...args) => viewCoverChromeFeature.setViewCover(...args),
  toggleFullWidth: (...args) => appRuntimeFeature.toggleFullWidth(...args), toggleLocked: (...args) => appRuntimeFeature.toggleLocked(...args), togglePrivate: (...args) => appRuntimeFeature.togglePrivate(...args), togglePropsPanel: (...args) => appRuntimeFeature.togglePropsPanel(...args),
  undoPage: (...args) => appRuntimeFeature.undoPage(...args), viewOptionsOf: (...args) => appRuntimeFeature.viewOptionsOf(...args), PAGE_ICONS,
  openShareOnLanDialog: (...args) => workspaceFeature.openShareOnLanDialog(...args),
});
const { renderPageMenu, closePageMenu } = pageMenuFeature;

const slidesAccordionFeature = createSlidesAccordionFeature({
  el: (...args) => appRuntimeFeature.el(...args), state, blockEditorData: (...args) => appRuntimeFeature.blockEditorData(...args), blocksCommit: (...args) => appRuntimeFeature.blocksCommit(...args),
  columnRowOf: (...args) => blockControlsFeature.columnRowOf(...args), currentReadonly: (...args) => appRuntimeFeature.currentReadonly(...args), editorBlocks: (...args) => appRuntimeFeature.editorBlocks(...args),
  newColumnGroupId: (...args) => blockControlsFeature.newColumnGroupId(...args),
  newEmptyBlock: (...args) => blockControlsFeature.newEmptyBlock(...args),
  openSlideSettingsPopover: (...args) => slidesPagesFeature.openSlideSettingsPopover(...args),
  renderBlockRow: (...args) => blockRowViewFeature.renderBlockRow(...args), rerenderMain: (...args) => appShellFeature.rerenderMain(...args),
  setSlideSpeakerNotes: (...args) => slidesPagesFeature.setSlideSpeakerNotes(...args),
  updateSlidesPreview: (...args) => slidesPagesFeature.updateSlidesPreview(...args),
  updateQuizPreview: (...args) => quizPagesFeature.updateQuizPreview(...args),
});
const { renderBlockRowsForList, renderSlidesAccordion, renderBlocksForEditor, columnsOp, boxOp, slidesCollapsedSet } = slidesAccordionFeature;

const topbarViewFeature = createTopbarViewFeature({
  el: (...args) => appRuntimeFeature.el(...args), state, api, platform: APP_PLATFORM, brandSvg: (...args) => appRuntimeFeature.brandSvg(...args),
  chevronIcon: (...args) => pageEditorFeature.chevronIcon(...args), closeTab: (...args) => appRuntimeFeature.closeTab(...args), defaultTypeIcon: (...args) => sidebarFeature.defaultTypeIcon(...args), goHistory: (...args) => appRuntimeFeature.goHistory(...args),
  hideTabTitlePop: (...args) => pageEditorFeature.hideTabTitlePop(...args), render: (...args) => appShellFeature.render(...args), renderAiToggleButton: (...args) => aiPanelFeature.renderAiToggleButton(...args), renderIconEl: (...args) => iconPickerFeature.renderIconEl(...args),
  renderMainContent: (...args) => pageEditorFeature.renderMainContent(...args), setTablerIcon: (...args) => appRuntimeFeature.setTablerIcon(...args),
  showTabTitlePop: (...args) => pageEditorFeature.showTabTitlePop(...args), switchTab: (...args) => appRuntimeFeature.switchTab(...args), toggleSidebar: (...args) => appRuntimeFeature.toggleSidebar(...args),
  renderSidebarSearchButton, renderWorkspaceReloadButton,
  openFuzzyFinder: (...args) => fuzzyFeature.openFuzzyFinder(...args),
});
const {
  startTabDrag, updateCustomTopBarMaxButton, renderCustomTopBar, renderStripNav, renderHistoryNav,
  renderTabBar, renderTopStrip, refreshTopChrome, renderMain,
} = topbarViewFeature;

const buttonRuntimeFeature = createButtonRuntimeFeature({
  el: (...args) => appRuntimeFeature.el(...args), state, api, blocksCommit: (...args) => appRuntimeFeature.blocksCommit(...args),
  buildButtonAiContext: (...args) => aiPanelFeature.buildButtonAiContext(...args), confirmDialog: (...args) => sidebarFeature.confirmDialog(...args),
  createAiAssistBox: (...args) => aiPanelFeature.createAiAssistBox(...args),
  currentReadonly: (...args) => appRuntimeFeature.currentReadonly(...args), dbRequest: (...args) => newPageCommandsFeature.dbRequest(...args), editorBlocks: (...args) => appRuntimeFeature.editorBlocks(...args), loadPage: (...args) => appRuntimeFeature.loadPage(...args), loadTable: (...args) => appRuntimeFeature.loadTable(...args), openBoardCard: (...args) => welcomeCardModalFeature.openBoardCard(...args), openElement: (...args) => appRuntimeFeature.openElement(...args),
  pagePropertyEntries: (...args) => propertyEditorsFeature.pagePropertyEntries(...args), realTableId: (...args) => appRuntimeFeature.realTableId(...args), refresh: (...args) => appRuntimeFeature.refresh(...args), refreshSidebarItems: (...args) => appRuntimeFeature.refreshSidebarItems(...args), refreshTopChrome, reloadRowPage: (...args) => propertyPopoversFeature.reloadRowPage(...args),
  reloadTable: (...args) => newPageCommandsFeature.reloadTable(...args), renderCardModal: (...args) => welcomeCardModalFeature.renderCardModal(...args), rerenderMain: (...args) => appShellFeature.rerenderMain(...args), savePage: (...args) => appRuntimeFeature.savePage(...args), savePageRequest: (...args) => appRuntimeFeature.savePageRequest(...args), showToast: (...args) => sidebarFeature.showToast(...args),
  clearChartTableCache, getBodySaveTimer: () => appRuntimeFeature.getBodySaveTimer(),
  clearBodySaveTimer: () => appRuntimeFeature.clearBodySaveTimer(),
});
const {
  isButtonBlockLang, buttonConfigFromDef, buttonTableDefs, fetchButtonTable, buttonTableName,
  buttonRowValue, evalButtonExpr, currentButtonContext, refreshButtonUi, runButtonFlow,
  runButtonActions, runButtonAction, renderButtonControl, renderButtonBlock,
  configureButtonColumn, openButtonEditor, previewButtonExpression, buttonMappingSources,
  clearButtonColumnDefsCache, getButtonColumnDefs,
} = buttonRuntimeFeature;

const gitViewFeature = createGitViewFeature({
  el: (...args) => appRuntimeFeature.el(...args), state, api, platform: APP_PLATFORM, applyWorkspaceInfo, confirmDialog: (...args) => sidebarFeature.confirmDialog(...args), promptText,
  refreshGitStatus: (...args) => appRuntimeFeature.refreshGitStatus(...args), reload: (...args) => appRuntimeFeature.reload(...args), render: (...args) => appShellFeature.render(...args), showToast: (...args) => sidebarFeature.showToast(...args),
});
const {
  openGitSetupDialog, openGitConflictResolver, renderGitProgressDock, updateGitBusyDom,
  setGitBusy, withGitBusy, triggerGitSync, gitSwitchBranchPrompt, gitNewBranchPrompt,
  gitMergeBranchPrompt, gitCloseBranchPrompt, drawGitHostingCard, gitOpError, finishGitChange,
  pickGitFolder, chooseGitBranchDialog, openGitManualConflictDialog, renderConflictSectionPreview,
  openGitMergeEditorDialog,
} = gitViewFeature;

const storageCardFeature = createStorageCardFeature({ el: (...args) => appRuntimeFeature.el(...args), api, confirmDialog: (...args) => sidebarFeature.confirmDialog(...args), showToast: (...args) => sidebarFeature.showToast(...args) });
const { drawStorageCard } = storageCardFeature;

const diagnosticsFeature = createDiagnosticsFeature({
  el: (...args) => appRuntimeFeature.el(...args), api, showToast: (...args) => sidebarFeature.showToast(...args), formatShortcut,
});
diagnosticsFeature.install();

const settingsFeature = createSettingsFeature({
  el: (...args) => appRuntimeFeature.el(...args), state, api, showToast: (...args) => sidebarFeature.showToast(...args), render: (...args) => appShellFeature.render(...args), renderIconEl: (...args) => iconPickerFeature.renderIconEl(...args), brandSvg: (...args) => appRuntimeFeature.brandSvg(...args), isBundledDocs: (...args) => appRuntimeFeature.isBundledDocs(...args), workspaceReadonly: (...args) => appRuntimeFeature.workspaceReadonly(...args),
  settingsTabs, adoptUiPrefs: (...args) => appRuntimeFeature.adoptUiPrefs(...args), updateTheme: (...args) => appRuntimeFeature.updateTheme(...args), persistThemePresets: (...args) => appRuntimeFeature.persistThemePresets(...args), renderAiSettingsCard: (...args) => aiPanelFeature.renderAiSettingsCard(...args), creditsSelection,
  formatShortcut, platform: APP_PLATFORM, openLogs: diagnosticsFeature.openLogs,
});
const { renderSettingsView, checkForUpdatesNow, applyUpdateProgress } = settingsFeature;

const workspaceFeature = createWorkspaceFeature({
  el: (...args) => appRuntimeFeature.el(...args), state, api, showToast: (...args) => sidebarFeature.showToast(...args), render: (...args) => appShellFeature.render(...args), renderIconEl: (...args) => iconPickerFeature.renderIconEl(...args), brandSvg: (...args) => appRuntimeFeature.brandSvg(...args), isBundledDocs: (...args) => appRuntimeFeature.isBundledDocs(...args), workspaceReadonly: (...args) => appRuntimeFeature.workspaceReadonly(...args),
  openIconPicker: (...args) => iconPickerFeature.openIconPicker(...args), adoptMeta: (...args) => appRuntimeFeature.adoptMeta(...args), applyWorkspaceInfo, promptText,
  refreshWorkspaceMeta: (...args) => pageEditorFeature.refreshWorkspaceMeta(...args), homeConfig: (...args) => appRuntimeFeature.homeConfig(...args),
  updateHomeConfig: (...args) => appRuntimeFeature.updateHomeConfig(...args), toggleHomePinEntry: (...args) => appRuntimeFeature.toggleHomePinEntry(...args), contentSettings: (...args) => appRuntimeFeature.contentSettings(...args),
  chooseWorkspaceFolder: (...args) => pageEditorFeature.chooseWorkspaceFolder(...args),
  drawGitHostingCard, drawStorageCard,
});
const { renderWorkspaceView, immediateOpenDocs, openShareOnLanDialog } = workspaceFeature;

const fuzzyFeature = createFuzzyFeature({
  el: (...args) => appRuntimeFeature.el(...args), renderIconEl: (...args) => iconPickerFeature.renderIconEl(...args), defaultTypeIcon: (...args) => sidebarFeature.defaultTypeIcon(...args), state, api, showToast: (...args) => sidebarFeature.showToast(...args), openElement: (...args) => appRuntimeFeature.openElement(...args), reload: (...args) => appRuntimeFeature.reload(...args),
  platform: APP_PLATFORM, renderInlineHtml: (...args) => inlineMarkdownFeature.renderInlineHtml(...args),
  drawingHighlightPalette: (...args) => drawingBlockViewFeature.drawingHighlightPalette(...args),
  drawingLinkResolver: (...args) => drawingBlockViewFeature.drawingLinkResolver(...args),
  loadDrawingRef: (...args) => drawingBlockViewFeature.loadDrawingRef(...args),
  propertyPill: (...args) => propertyEditorsFeature.propertyPill(...args), attachmentUrl: (...args) => iconPickerFeature.attachmentUrl(...args),
});
const { openFuzzyFinder, closeFuzzyFinder, isFuzzyOpen } = fuzzyFeature;

let mediaFeature;
let imageAnnotatorFeature;

const imageBlockFeature = createImageBlockFeature({
  el: (...args) => appRuntimeFeature.el(...args), state, api, attachmentUrl: (...args) => iconPickerFeature.attachmentUrl(...args), blockEditorData: (...args) => appRuntimeFeature.blockEditorData(...args), blocksCommit: (...args) => appRuntimeFeature.blocksCommit(...args), canAddImages: (...args) => appRuntimeFeature.canAddImages(...args), editorBlocks: (...args) => appRuntimeFeature.editorBlocks(...args),
  newBlock: (...args) => appRuntimeFeature.newBlock(...args), openMediaLibraryPicker: (...args) => mediaFeature.openMediaLibraryPicker(...args),
  render: (...args) => appShellFeature.render(...args), rerenderMain: (...args) => appShellFeature.rerenderMain(...args), showToast: (...args) => sidebarFeature.showToast(...args), selectBlockForKeyboard: (...args) => editorCommandsFeature.selectBlockForKeyboard(...args),
  openImageAnnotator: (...args) => imageAnnotatorFeature.openImageAnnotator(...args),
});
const {
  renderImageBlock, assetFileUrl, fileToBase64NoPrefix, imageSizeFromBase64, compressImageForStorage,
  insertImageBlockFromPath, openImageChooserForBlock, insertImageFromBase64, insertImageFromFile,
  pickImageForBlock, blockDropIndexAtY, editorHasFiles,
} = imageBlockFeature;

imageAnnotatorFeature = createImageAnnotatorFeature({
  el: (...args) => appRuntimeFeature.el(...args), api, assetFileUrl: imageBlockFeature.assetFileUrl, blockEditorData: (...args) => appRuntimeFeature.blockEditorData(...args), blocksCommit: (...args) => appRuntimeFeature.blocksCommit(...args), canAddImages: (...args) => appRuntimeFeature.canAddImages(...args),
  confirmDialog: (...args) => sidebarFeature.confirmDialog(...args), createElement: (...args) => newPageCommandsFeature.createElement(...args), editorBlocks: (...args) => appRuntimeFeature.editorBlocks(...args), rerenderMain: (...args) => appShellFeature.rerenderMain(...args), showToast: (...args) => sidebarFeature.showToast(...args), platform: APP_PLATFORM,
  compressImageForStorage: imageBlockFeature.compressImageForStorage,
});
const { openImageAnnotator, closeAnnotator, applyAnnotator, enterImageCrop } = imageAnnotatorFeature;

mediaFeature = createMediaFeature({
  el: (...args) => appRuntimeFeature.el(...args), state, api, showToast: (...args) => sidebarFeature.showToast(...args), render: (...args) => appShellFeature.render(...args), currentReadonly: (...args) => appRuntimeFeature.currentReadonly(...args), openWorkspaceView: (...args) => appRuntimeFeature.openWorkspaceView(...args), openElement: (...args) => appRuntimeFeature.openElement(...args),
  loadMediaLibrary: (...args) => appRuntimeFeature.loadMediaLibrary(...args), adoptMeta: (...args) => appRuntimeFeature.adoptMeta(...args), attachmentUrl: (...args) => iconPickerFeature.attachmentUrl(...args), compressImageForStorage: imageBlockFeature.compressImageForStorage,
});
const {
  renderMediaView, openMediaLibraryPicker, closeMediaLibraryPicker,
  pickMediaUpload, deleteMediaItem, deleteOrphanMedia, toggleMediaGitExcluded,
  setMediaView, mediaStorageAction,
} = mediaFeature;

const audioVideoFeature = createAudioVideoBlockFeature({
  el: (...args) => appRuntimeFeature.el(...args), state, api, attachmentUrl: (...args) => iconPickerFeature.attachmentUrl(...args), blockEditorData: (...args) => appRuntimeFeature.blockEditorData(...args), blocksCommit: (...args) => appRuntimeFeature.blocksCommit(...args), canAddAudio: (...args) => appRuntimeFeature.canAddAudio(...args), canAddVideo: (...args) => appRuntimeFeature.canAddVideo(...args),
  editorBlocks: (...args) => appRuntimeFeature.editorBlocks(...args), fileToBase64NoPrefix, focusBlock: (...args) => editorCommandsFeature.focusBlock(...args), newBlock: (...args) => appRuntimeFeature.newBlock(...args), openElement: (...args) => appRuntimeFeature.openElement(...args), render: (...args) => appShellFeature.render(...args), renderIconEl: (...args) => iconPickerFeature.renderIconEl(...args),
  rerenderMain: (...args) => appShellFeature.rerenderMain(...args), savePageRequest: (...args) => appRuntimeFeature.savePageRequest(...args), setTablerIcon: (...args) => appRuntimeFeature.setTablerIcon(...args), showToast: (...args) => sidebarFeature.showToast(...args), openMediaLibraryPicker,
});
const {
  renderAudioBlock, renderAudioBar, renderAudioRecordingBlock, startAudioRecording, stopAudioRecording,
  renderVideoBlock, renderVideoBar, renderVideoRecordingBlock, openVideoChooser, pickVideoFileForBlock,
  startVideoRecording, stopVideoRecording, audioPlayer, isRecordingPage: onRecordingPage,
  openAudioChooser, syncAudioUi, getAudioRecording, getVideoRecording,
} = audioVideoFeature;

const diagramBlockFeature = createDiagramBlockFeature({
  el: (...args) => appRuntimeFeature.el(...args), state, api, showToast: (...args) => sidebarFeature.showToast(...args), escapeHtml: (...args) => inlineMarkdownFeature.escapeHtml(...args), setTablerIcon: (...args) => appRuntimeFeature.setTablerIcon(...args), setActiveBlock: (...args) => blockControlsFeature.setActiveBlock(...args), blocksCommit: (...args) => appRuntimeFeature.blocksCommit(...args),
});
const {
  scheduleMermaidRender, renderMermaidPreview, mermaidDiagramTitle, closeMermaidBgMenu,
  exportMermaidSvg, openMermaidFullscreen, openMermaidBgMenu, scheduleMathRender, renderMathPreview,
  renderMathBlock, renderGraphPreview, renderGraphBlock,
} = diagramBlockFeature;

const codeBlockFeature = createCodeBlockFeature({
  escapeHtml: (...args) => inlineMarkdownFeature.escapeHtml(...args),
  scheduleMermaidRender: diagramBlockFeature.scheduleMermaidRender,
  scheduleChartRender: chartFeature.scheduleChartRender,
});
const {
  CODE_LANGUAGES, highlightCode, updateCodeHighlight, scheduleCodeAutoSize,
  scheduleCodeHighlight, autosizeBlockSource,
} = codeBlockFeature;
const slidesPagesFeature = createSlidesPagesFeature({
  el: (...args) => appRuntimeFeature.el(...args), state, api, assetFileUrl, attachmentUrl: (...args) => iconPickerFeature.attachmentUrl(...args), blockEditorData: (...args) => appRuntimeFeature.blockEditorData(...args), blocksCommit: (...args) => appRuntimeFeature.blocksCommit(...args), currentReadonly: (...args) => appRuntimeFeature.currentReadonly(...args),
  drawingHighlightPalette: (...args) => drawingBlockViewFeature.drawingHighlightPalette(...args),
  drawingLinkResolver: (...args) => drawingBlockViewFeature.drawingLinkResolver(...args),
  editorBlocks: (...args) => appRuntimeFeature.editorBlocks(...args), ensureInlineScope: (...args) => appRuntimeFeature.ensureInlineScope(...args),
  highlightCode: (...args) => codeBlockFeature.highlightCode(...args),
  inlineKeyFor: (...args) => appRuntimeFeature.inlineKeyFor(...args), loadDrawingRef: (...args) => drawingBlockViewFeature.loadDrawingRef(...args), loadInlineTable: (...args) => appRuntimeFeature.loadInlineTable(...args), newBlock: (...args) => appRuntimeFeature.newBlock(...args), openMediaLibraryPicker, openQuizPlayer: (...args) => quizPagesFeature.openQuizPlayer(...args), refresh: (...args) => appRuntimeFeature.refresh(...args),
  renderEditableTable: (...args) => appRuntimeFeature.renderEditableTable(...args), renderGraphPreview: (...args) => diagramBlockFeature.renderGraphPreview(...args),
  renderIconEl: (...args) => iconPickerFeature.renderIconEl(...args), renderInlineHtml: (...args) => inlineMarkdownFeature.renderInlineHtml(...args), rerenderMain: (...args) => appShellFeature.rerenderMain(...args), savePageProperties: (...args) => propertyEditorsFeature.savePageProperties(...args),
  scheduleMathRender: (...args) => diagramBlockFeature.scheduleMathRender(...args),
  showToast: (...args) => sidebarFeature.showToast(...args), tableViewState: (...args) => appRuntimeFeature.tableViewState(...args), bumpForceReadonly: (delta) => appRuntimeFeature.bumpForceReadonly(delta),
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
  el: (...args) => appRuntimeFeature.el(...args), state, applyBlockNav: (...args) => editorCommandsFeature.applyBlockNav(...args), blockEditorData: (...args) => appRuntimeFeature.blockEditorData(...args), blocksCommit: (...args) => appRuntimeFeature.blocksCommit(...args), caretClientRect: (...args) => editorCommandsFeature.caretClientRect(...args), clearBlockSelection: (...args) => blockInteractionsFeature.clearBlockSelection(...args),
  currentReadonly: (...args) => appRuntimeFeature.currentReadonly(...args), domToMarkdown: (...args) => inlineMarkdownFeature.domToMarkdown(...args), editorBlocks: (...args) => appRuntimeFeature.editorBlocks(...args), focusTitleEnd: (...args) => editorCommandsFeature.focusTitleEnd(...args), newBlock: (...args) => appRuntimeFeature.newBlock(...args), openElement: (...args) => appRuntimeFeature.openElement(...args), render: (...args) => appShellFeature.render(...args),
  rerenderMain: (...args) => appShellFeature.rerenderMain(...args), selectBlockForKeyboard: (...args) => editorCommandsFeature.selectBlockForKeyboard(...args), setActiveBlock: (...args) => blockControlsFeature.setActiveBlock(...args), setEditableInlineHtml: (...args) => inlineMarkdownFeature.setEditableInlineHtml(...args),
  syncEditableInlineRendering: (...args) => inlineMarkdownFeature.syncEditableInlineRendering(...args),
});
const {
  closeTableCtxMenu, closeTableCtxMenuIfOutside, applyTableHover, openTableChooser, openTableCtxMenu, tableCommit,
  tableRerender, focusTableCell, tableMoveCell, renderTableBlock, paintTableSelection,
} = tableBlockViewFeature;
const propertyPopoversFeature = createPropertyPopoversFeature({
  el: (...args) => appRuntimeFeature.el(...args), state, api, platform: APP_PLATFORM, showToast: (...args) => sidebarFeature.showToast(...args), render: (...args) => appShellFeature.render(...args), rerenderMain: (...args) => appShellFeature.rerenderMain(...args), currentReadonly: (...args) => appRuntimeFeature.currentReadonly(...args), dbRequest: (...args) => newPageCommandsFeature.dbRequest(...args),
  promptText, propertyValueElement: (...args) => propertyEditorsFeature.propertyValueElement(...args),
  linkedRecordsNode: (...args) => propertyEditorsFeature.linkedRecordsNode(...args),
  pagePropertyEntries: (...args) => propertyEditorsFeature.pagePropertyEntries(...args),
  withPropMeta: (...args) => propertyEditorsFeature.withPropMeta(...args),
  withTypes: (...args) => propertyEditorsFeature.withTypes(...args),
  openColumnIconPicker: (...args) => columnDialogsFeature.openColumnIconPicker(...args),
  openDateOptionsDialog: (...args) => propertyEditorsFeature.openDateOptionsDialog(...args),
  openEditOptionsDialog: (...args) => columnDialogsFeature.openEditOptionsDialog(...args), openFormulaDialog: (...args) => columnDialogsFeature.openFormulaDialog(...args), openIconPicker: (...args) => iconPickerFeature.openIconPicker(...args),
  openIdSetupDialog: (...args) => propertyEditorsFeature.openIdSetupDialog(...args),
  openNumberFormatDialog: (...args) => propertyEditorsFeature.openNumberFormatDialog(...args),
  openRelationOptionsDialog: (...args) => columnDialogsFeature.openRelationOptionsDialog(...args), openRollupDialog: (...args) => columnDialogsFeature.openRollupDialog(...args),
  openRollupSetupDialog: (...args) => columnDialogsFeature.openRollupSetupDialog(...args), openMediaLibraryPicker, confirmDeleteProperty: (...args) => sidebarFeature.confirmDeleteProperty(...args), duplicatePropertyDialog: (...args) => sidebarFeature.duplicatePropertyDialog(...args),
  duplicatePropertyFlow: (...args) => sidebarFeature.duplicatePropertyFlow(...args), buttonConfigFromDef, activeSlideIndexForPage, renderSlidesPreviewPanel,
  renderBlocksForEditor, renderDrawingBlock: (...args) => drawingBlockViewFeature.renderDrawingBlock(...args), renderViewCoverSlot: (...args) => appShellFeature.renderViewCoverSlot(...args), renderPageStatusSlot: (...args) => appRuntimeFeature.renderPageStatusSlot(...args),
  compressImageForStorage, fileToBase64NoPrefix, blockDropIndexAtY, editorHasFiles,
  insertImageFromFile, setTableViewOptions: (...args) => newPageCommandsFeature.setTableViewOptions(...args), contentSettings: (...args) => appRuntimeFeature.contentSettings(...args), viewOptionsOf: (...args) => appRuntimeFeature.viewOptionsOf(...args),
  savePageProperties: (...args) => propertyEditorsFeature.savePageProperties(...args),
  propertyPill: (...args) => propertyEditorsFeature.propertyPill(...args),
  getLockedProperties: () => appRuntimeFeature.getLockedProperties(), loadPage: (...args) => appRuntimeFeature.loadPage(...args), refresh: (...args) => appRuntimeFeature.refresh(...args), currentTableData: (...args) => appRuntimeFeature.currentTableData(...args), configureButtonColumn,
  openAddColumnDialog: (...args) => newPageCommandsFeature.openAddColumnDialog(...args),
});
const {
  closePropPopover, showPropPopover, openSelectPopover, openLongTextPopover, openTextPopover,
  propertyTypeList, openAddPropertyDialog, reloadRowPage, openRowPropertyMenu, openPropertyMenu,
  savePageLayout, openPropertyStyleDialog, openPageLayoutDialog, renderProperties,
} = propertyPopoversFeature;
const drawingBlockViewFeature = createDrawingBlockViewFeature({
  el: (...args) => appRuntimeFeature.el(...args), state, api, platform: APP_PLATFORM, blockEditorData: (...args) => appRuntimeFeature.blockEditorData(...args), blocksCommit: (...args) => appRuntimeFeature.blocksCommit(...args), currentReadonly: (...args) => appRuntimeFeature.currentReadonly(...args), editorBlocks: (...args) => appRuntimeFeature.editorBlocks(...args),
  newBlock: (...args) => appRuntimeFeature.newBlock(...args), openElement: (...args) => appRuntimeFeature.openElement(...args), render: (...args) => appShellFeature.render(...args), rerenderMain: (...args) => appShellFeature.rerenderMain(...args), savePage: (...args) => appRuntimeFeature.savePage(...args), showToast: (...args) => sidebarFeature.showToast(...args),
  clearPendingBodySaveTimeout: () => clearTimeout(appRuntimeFeature.getBodySaveTimer()),
});
const {
  drawingHighlightPalette, drawingCanvasTheme, drawingLinkResolver, openDrawingLinkPicker,
  loadDrawingRef, collectExistingDrawings, openExistingDrawingChooser, insertEmbeddedDrawingBlock,
  openDrawingSourceFocus, openDrawingFocus, closeDrawingFocus, renderDrawingBlock,
} = drawingBlockViewFeature;
const propertyEditorsFeature = createPropertyEditorsFeature({
  el: (...args) => appRuntimeFeature.el(...args), state, api, currentReadonly: (...args) => appRuntimeFeature.currentReadonly(...args), rerenderMain: (...args) => appShellFeature.rerenderMain(...args), showToast: (...args) => sidebarFeature.showToast(...args), dbRequest: (...args) => newPageCommandsFeature.dbRequest(...args), apiTableRequest: (...args) => newPageCommandsFeature.apiTableRequest(...args),
  closePropPopover, showPropPopover, openSelectPopover, openLongTextPopover, openTextPopover,
  openPropertyMenu, refresh: (...args) => appRuntimeFeature.refresh(...args), reloadTable: (...args) => newPageCommandsFeature.reloadTable(...args), savePageRequest: (...args) => appRuntimeFeature.savePageRequest(...args), saveTemplateMeta: (...args) => appRuntimeFeature.saveTemplateMeta(...args), loadRelationTarget: (...args) => newPageCommandsFeature.loadRelationTarget(...args),
  openRefPicker: (...args) => newPageCommandsFeature.openRefPicker(...args), openRefTarget: (...args) => appRuntimeFeature.openRefTarget(...args), numberDisplayNode: (...args) => appRuntimeFeature.numberDisplayNode(...args), rollupNumericDisplayNode: (...args) => appRuntimeFeature.rollupNumericDisplayNode(...args), formulaValueNode: (...args) => appRuntimeFeature.formulaValueNode(...args),
  currentButtonContext, renderButtonControl, getLockedProperties: () => appRuntimeFeature.getLockedProperties(), liveSetMembers: (...args) => appRuntimeFeature.liveSetMembers(...args),
});
const {
  pagePropertyEntries, withPropMeta, withTypes, propertyPill, dateEditorControl, patternDateInput,
  openDateSinglePopover, openDateRangePopover, openNumberFormatDialog, openIdSetupDialog,
  openIdOptionsDialog, openDateOptionsDialog, placeChip, openPlacePicker, openRowRelationPicker,
  linkedRecordsNode, propertyValueElement,
} = propertyEditorsFeature;
const quizPagesFeature = createQuizPagesFeature({
  el: (...args) => appRuntimeFeature.el(...args), state, api,
  currentReadonly: (...args) => appRuntimeFeature.currentReadonly(...args),
  attachmentUrl: (...args) => iconPickerFeature.attachmentUrl(...args),
  editorBlocks: (...args) => appRuntimeFeature.editorBlocks(...args),
  blockEditorData: (...args) => appRuntimeFeature.blockEditorData(...args),
  blocksCommit: (...args) => appRuntimeFeature.blocksCommit(...args),
  rerenderMain: (...args) => appShellFeature.rerenderMain(...args),
  showToast: (...args) => sidebarFeature.showToast(...args),
  savePageProperties: (...args) => propertyEditorsFeature.savePageProperties(...args),
  openMediaLibraryPicker,
  openBulkIconPicker: (...args) => iconPickerFeature.openBulkIconPicker(...args),
  openEmojiPicker: (...args) => iconPickerFeature.openEmojiPicker(...args),
});
const { activeQuizIndexForPage, scheduleQuizPreviewUpdate, updateQuizPreview, renderQuizPreviewPanel, renderQuizLockedView, openQuizPlayer, closeQuizPlayer } = quizPagesFeature;
const viewCoverChromeFeature = createViewCoverChromeFeature({
  el: (...args) => appRuntimeFeature.el(...args), state, api, platform: APP_PLATFORM, showToast: (...args) => sidebarFeature.showToast(...args), render: (...args) => appShellFeature.render(...args), rerenderMain: (...args) => appShellFeature.rerenderMain(...args), currentReadonly: (...args) => appRuntimeFeature.currentReadonly(...args),
  contentSettings: (...args) => appRuntimeFeature.contentSettings(...args), favoriteStarButton: (...args) => appRuntimeFeature.favoriteStarButton(...args), compressImageForStorage, fileToBase64NoPrefix, openElement: (...args) => appRuntimeFeature.openElement(...args),
  openIconPicker: (...args) => iconPickerFeature.openIconPicker(...args), openMediaLibraryPicker, refresh: (...args) => appRuntimeFeature.refresh(...args), renderIconEl: (...args) => iconPickerFeature.renderIconEl(...args), renderPageMenu, renderProperties,
  closePageMenu,
});
const {
  coverKind, coverGradient, setViewCover, coverPosOf, startCoverReposition, parseCoverInput, setCoverFromBase64,
  setCoverFromUrl, handleCoverFile, openCoverPopover, openElementMenu, renderBreadcrumbs,
  renderPrivateBadge, renderViewTopbar, renderViewChrome,
} = viewCoverChromeFeature;
const superMenuFeature = createSuperMenuFeature({
  el: (...args) => appRuntimeFeature.el(...args), state, api, platform: APP_PLATFORM, showToast: (...args) => sidebarFeature.showToast(...args), render: (...args) => appShellFeature.render(...args), themeSchemeList: (...args) => appRuntimeFeature.themeSchemeList(...args), closeFuzzyFinder,
  isFuzzyOpen, openFuzzyFinder, applyTheme: (...args) => appRuntimeFeature.applyTheme(...args), applyViewOption: (...args) => appRuntimeFeature.applyViewOption(...args), applyWorkspaceInfo, checkForUpdatesNow,
  confirmAndDeleteElement: (...args) => sidebarFeature.confirmAndDeleteElement(...args), confirmAndDeleteRowPage: (...args) => sidebarFeature.confirmAndDeleteRowPage(...args), contentSettings: (...args) => appRuntimeFeature.contentSettings(...args), createElement: (...args) => newPageCommandsFeature.createElement(...args), currentTableData: (...args) => appRuntimeFeature.currentTableData(...args),
  dbRequest: (...args) => newPageCommandsFeature.dbRequest(...args), deleteMediaItem, deleteOrphanMedia, exitRevisionMode, exportDatabaseSpreadsheet: (...args) => appRuntimeFeature.exportDatabaseSpreadsheet(...args),
  exportPagePdf: (...args) => appRuntimeFeature.exportPagePdf(...args), gitCloseBranchPrompt, gitMergeBranchPrompt, gitNewBranchPrompt,
  gitSwitchBranchPrompt, homeConfig: (...args) => appRuntimeFeature.homeConfig(...args), immediateOpenDocs, loadLibrary: (...args) => appRuntimeFeature.loadLibrary(...args), loadMediaLibrary: (...args) => appRuntimeFeature.loadMediaLibrary(...args),
  mediaStorageAction, openAiChat: (...args) => aiPanelFeature.openAiChat(...args), openCalendarGotoDialog: (...args) => appRuntimeFeature.openCalendarGotoDialog(...args), openCoverPopover, openCreateExtensionDialog: (...args) => sidebarFeature.openCreateExtensionDialog(...args),
  openElement: (...args) => appRuntimeFeature.openElement(...args), openGitConflictResolver, openGitSetupDialog, openHome: (...args) => appRuntimeFeature.openHome(...args), openIconPicker: (...args) => iconPickerFeature.openIconPicker(...args), openLibrary: (...args) => appRuntimeFeature.openLibrary(...args),
  openMediaLibrary: (...args) => appRuntimeFeature.openMediaLibrary(...args), openMergeExtensionDialog: (...args) => sidebarFeature.openMergeExtensionDialog(...args), openOverallCalendar: (...args) => appRuntimeFeature.openOverallCalendar(...args), openPullArticleDialog: (...args) => aiPanelFeature.openPullArticleDialog(...args),
  openPullOutOfDatabaseDialog: (...args) => sidebarFeature.openPullOutOfDatabaseDialog(...args), openRevisionMode, openSettings: (...args) => appRuntimeFeature.openSettings(...args), openSpreadsheetImport: (...args) => appRuntimeFeature.openSpreadsheetImport(...args),
  openSwitchWorkspaceDialog, openTemplatesForTable: (...args) => appRuntimeFeature.openTemplatesForTable(...args), openWorkspaceView: (...args) => appRuntimeFeature.openWorkspaceView(...args), pickMediaUpload, promptText,
  redoPage: (...args) => appRuntimeFeature.redoPage(...args), refresh: (...args) => appRuntimeFeature.refresh(...args), reload: (...args) => appRuntimeFeature.reload(...args), reloadTable: (...args) => newPageCommandsFeature.reloadTable(...args), reloadTableData: (...args) => appRuntimeFeature.reloadTableData(...args), rowDefaultsFields: (...args) => appRuntimeFeature.rowDefaultsFields(...args), savePageRequest: (...args) => appRuntimeFeature.savePageRequest(...args),
  selectedTextOutsideAi: (...args) => aiPanelFeature.selectedTextOutsideAi(...args), sendAiMessage: (...args) => aiPanelFeature.sendAiMessage(...args), setMediaView, setPageType: (...args) => newPageCommandsFeature.setPageType(...args), setTableViewOptions: (...args) => newPageCommandsFeature.setTableViewOptions(...args), setViewCover,
  sidebarAction: (...args) => sidebarFeature.sidebarAction(...args), startNewAiChat: (...args) => aiPanelFeature.startNewAiChat(...args), toggleFullWidth: (...args) => appRuntimeFeature.toggleFullWidth(...args), toggleLocked: (...args) => appRuntimeFeature.toggleLocked(...args), toggleMediaGitExcluded, togglePrivate: (...args) => appRuntimeFeature.togglePrivate(...args),
  togglePropsPanel: (...args) => appRuntimeFeature.togglePropsPanel(...args), toggleSidebar: (...args) => appRuntimeFeature.toggleSidebar(...args), triggerGitSync, undoPage: (...args) => appRuntimeFeature.undoPage(...args), updateTheme: (...args) => appRuntimeFeature.updateTheme(...args), viewOptionsOf: (...args) => appRuntimeFeature.viewOptionsOf(...args),
  workspaceReadonly: (...args) => appRuntimeFeature.workspaceReadonly(...args),
});
const {
  openSuperMenu, closeSuperMenu, executeSuperAction, superHighlightedLabel, openKeyboardShortcuts,
  closeKeyboardShortcuts, shiftOverallCalendarMonth, openElementMaxWidthDialog,
  aiConfigured, aiInlineAssistEnabled, AI_PROVIDER_FALLBACK, isSuperMenuOpen, isShortcutsOverlayOpen,
} = superMenuFeature;
const pageEditorFeature = createPageEditorFeature({
  el: (...args) => appRuntimeFeature.el(...args), state, api, renderIconEl: (...args) => iconPickerFeature.renderIconEl(...args), showToast: (...args) => sidebarFeature.showToast(...args), render: (...args) => appShellFeature.render(...args), rerenderMain: (...args) => appShellFeature.rerenderMain(...args), currentReadonly: (...args) => appRuntimeFeature.currentReadonly(...args), workspaceReadonly: (...args) => appRuntimeFeature.workspaceReadonly(...args),
  activeSlideIndexForPage, adoptMeta: (...args) => appRuntimeFeature.adoptMeta(...args),
  appendBlockRowToEditor: (...args) => blockControlsFeature.appendBlockRowToEditor(...args),
  appendNewSlideToEditor: (...args) => blockControlsFeature.appendNewSlideToEditor(...args), applyBlockNav: (...args) => editorCommandsFeature.applyBlockNav(...args),
  applyWorkspaceInfo, getBlockDrag: () => blockInteractionsFeature.getBlockDrag(), blockDropIndexAtY, blockEditorData: (...args) => appRuntimeFeature.blockEditorData(...args), blocksCommit: (...args) => appRuntimeFeature.blocksCommit(...args), brandSvg: (...args) => appRuntimeFeature.brandSvg(...args),
  closeDrawingFocus, confirmDialog: (...args) => sidebarFeature.confirmDialog(...args), confirmDiscardExtension: (...args) => sidebarFeature.confirmDiscardExtension(...args), createElement: (...args) => newPageCommandsFeature.createElement(...args), defaultTypeIcon: (...args) => sidebarFeature.defaultTypeIcon(...args),
  editorBlocks: (...args) => appRuntimeFeature.editorBlocks(...args), editorHasFiles, focusBlock: (...args) => editorCommandsFeature.focusBlock(...args), insertImageFromFile, loadHome: (...args) => appRuntimeFeature.loadHome(...args), newBlock: (...args) => appRuntimeFeature.newBlock(...args),
  openCalendarGotoDialog: (...args) => appRuntimeFeature.openCalendarGotoDialog(...args), openElement: (...args) => appRuntimeFeature.openElement(...args), openFuzzyFinder, openMergeExtensionDialog: (...args) => sidebarFeature.openMergeExtensionDialog(...args),
  openWorkspaceView: (...args) => appRuntimeFeature.openWorkspaceView(...args), reload: (...args) => appRuntimeFeature.reload(...args), renameDatabase: (...args) => appRuntimeFeature.renameDatabase(...args), renderBlocksForEditor, renderDbViewTabs: (...args) => appRuntimeFeature.renderDbViewTabs(...args),
  renderDrawingBlock, renderEditableTable: (...args) => appRuntimeFeature.renderEditableTable(...args), renderMediaView, renderPageStatusSlot: (...args) => appRuntimeFeature.renderPageStatusSlot(...args),
  renderPrivateBadge, renderQuizLockedView, renderQuizPreviewPanel, renderRevisionView, renderSettingsView, renderSlidesPreviewPanel,
  renderTable: (...args) => appRuntimeFeature.renderTable(...args), renderViewChrome, renderViewCoverSlot: (...args) => appShellFeature.renderViewCoverSlot(...args), renderWelcomeView: (...args) => welcomeCardModalFeature.renderWelcomeView(...args), renderWorkspaceView,
  runQuery: (...args) => newPageCommandsFeature.runQuery(...args), saveTemplateMeta: (...args) => appRuntimeFeature.saveTemplateMeta(...args), saveTitle: (...args) => appRuntimeFeature.saveTitle(...args), setActiveBlock: (...args) => blockControlsFeature.setActiveBlock(...args), toggleHomePinEntry: (...args) => appRuntimeFeature.toggleHomePinEntry(...args), viewOptionsOf: (...args) => appRuntimeFeature.viewOptionsOf(...args),
});
const {
  renderPageEditor, teardownPageToc, renderPageToc, jumpToHeading, chevronIcon,
  hideTabTitlePop, showTabTitlePop, renderMainContent, chooseWorkspaceFolder, refreshWorkspaceMeta,
} = pageEditorFeature;
const linkBlockFeature = createLinkBlockFeature({
  el: (...args) => appRuntimeFeature.el(...args), state, api, attachmentUrl: (...args) => iconPickerFeature.attachmentUrl(...args), blockEditorData: (...args) => appRuntimeFeature.blockEditorData(...args), blocksCommit: (...args) => appRuntimeFeature.blocksCommit(...args), canAddImages: (...args) => appRuntimeFeature.canAddImages(...args),
  compressImageForStorage, editorBlocks: (...args) => appRuntimeFeature.editorBlocks(...args), focusBlock: (...args) => editorCommandsFeature.focusBlock(...args), newBlock: (...args) => appRuntimeFeature.newBlock(...args), rerenderMain: (...args) => appShellFeature.rerenderMain(...args), showToast: (...args) => sidebarFeature.showToast(...args),
});
const {
  closeLinkChooser, fetchLinkMeta, insertImageFromUrlBlock, applyLinkBlock,
  openLinkChooser, openLinkStyleChooser, renderLinkBlock,
} = linkBlockFeature;
const summaryBlockFeature = createSummaryBlockFeature({
  el: (...args) => appRuntimeFeature.el(...args), state, blocksCommit: (...args) => appRuntimeFeature.blocksCommit(...args), fetchChartTable, getCachedChartTable, rerenderMain: (...args) => appShellFeature.rerenderMain(...args),
});
const {
  summarySparklineSvg, loadSummaryTable, renderSummaryPreview, renderSummaryBlock,
  openSummaryConfigDialog,
} = summaryBlockFeature;
const formatBarFeature = createFormatBarFeature({
  el: (...args) => appRuntimeFeature.el(...args), state, platform: APP_PLATFORM, blocksCommit: (...args) => appRuntimeFeature.blocksCommit(...args), createElement: (...args) => newPageCommandsFeature.createElement(...args), domToMarkdown: (...args) => inlineMarkdownFeature.domToMarkdown(...args), editorBlocks: (...args) => appRuntimeFeature.editorBlocks(...args),
  getHighlightColors: () => HIGHLIGHT_COLORS, inlineTokenSignature: (...args) => inlineMarkdownFeature.inlineTokenSignature(...args), inlineTokensFor: (...args) => inlineMarkdownFeature.inlineTokensFor(...args),
  isMultiBlockSelection: (...args) => blockInteractionsFeature.isMultiBlockSelection(...args), selectEditableOffsets: (...args) => editorCommandsFeature.selectEditableOffsets(...args), selectionOffsetsInEditable: (...args) => editorCommandsFeature.selectionOffsetsInEditable(...args), setActiveBlock: (...args) => blockControlsFeature.setActiveBlock(...args),
  applyFormatToMultiBlockSelection: (...args) => blockInteractionsFeature.applyFormatToMultiBlockSelection(...args),
});
const {
  editableFromSelection, hideFormatBar, showFormatBar, renderFormatBar,
  toggleHighlightPalette, commitEditable, selectionInside, restoreSelection,
  unwrapInlineFormatting, liftOutOfFormatting, applyInlineFormat, rerenderFormatBar,
  ensureFormatBarForSelection, handleInlineFormatShortcut,
} = formatBarFeature;
const blockControlsFeature = createBlockControlsFeature({
  el: (...args) => appRuntimeFeature.el(...args), state, api, applyBlockNav: (...args) => editorCommandsFeature.applyBlockNav(...args), applyLinkBlock, blockEditorData: (...args) => appRuntimeFeature.blockEditorData(...args), blockIsFullWidth: (...args) => appRuntimeFeature.blockIsFullWidth(...args), blocksCommit: (...args) => appRuntimeFeature.blocksCommit(...args),
  closeMermaidBgMenu, columnsOp, boxOp, copyBlocks: (...args) => blockInteractionsFeature.copyBlocks(...args), currentReadonly: (...args) => appRuntimeFeature.currentReadonly(...args),
  deleteBlocksByUids: (...args) => blockInteractionsFeature.deleteBlocksByUids(...args),
  deleteSelectedBlocks: (...args) => blockInteractionsFeature.deleteSelectedBlocks(...args),
  editableTextLength: (...args) => editorCommandsFeature.editableTextLength(...args), editorBlocks: (...args) => appRuntimeFeature.editorBlocks(...args), exportMermaidSvg, focusBlock: (...args) => editorCommandsFeature.focusBlock(...args), getAppClipboard: () => blockInteractionsFeature.getAppClipboard(),
  getBlockCommands: () => appRuntimeFeature.getBlockCommands(), getListTypes: () => appRuntimeFeature.getListTypes(), highlightCode, markMainStale: (...args) => appShellFeature.markMainStale(...args),
  mermaidDiagramTitle, moveOrCopyWithBlocksToPage: (...args) => blockInteractionsFeature.moveOrCopyWithBlocksToPage(...args), newBlock: (...args) => appRuntimeFeature.newBlock(...args), openChartConfigDialog, openImageAnnotator,
  openMermaidBgMenu, openMermaidFullscreen, pasteCopiedBlocks: (...args) => blockInteractionsFeature.pasteCopiedBlocks(...args), renderBlockRow: (...args) => blockRowViewFeature.renderBlockRow(...args), rerenderMain: (...args) => appShellFeature.rerenderMain(...args),
  scheduleChartRender, scheduleCodeAutoSize, scheduleCodeHighlight, scheduleMermaidRender,
  scheduleSlidesPreviewUpdate, scheduleQuizPreviewUpdate, selectBlockForKeyboard: (...args) => editorCommandsFeature.selectBlockForKeyboard(...args), setTablerIcon: (...args) => appRuntimeFeature.setTablerIcon(...args), showToast: (...args) => sidebarFeature.showToast(...args), slidesCollapsedSet,
  tableCommit, tableRerender, toggleBlockFullWidth: (...args) => appRuntimeFeature.toggleBlockFullWidth(...args), updateCodeHighlight, updateSlidesPreview,
  workspaceReadonly: (...args) => appRuntimeFeature.workspaceReadonly(...args), CODE_LANGUAGES,
});
const {
  closeBlockMenu, blockMenuGroup, renderBlockMenu, turnBlockInto, indentBlock, outdentBlock,
  setActiveBlock, refreshNumberedMarkers, replaceBlockRowInPlace, insertBlockRowInPlace,
  setSpoilerRevealed, appendBlockRowToEditor, appendNewSlideToEditor, insertBlockBelow,
  renderCodeBlock, onCodeKeydown, newColumnGroupId, columnRowOf, newEmptyBlock, inheritContainerFields,
  getBlockMenu, setBlockMenu,
} = blockControlsFeature;
const aiPanelFeature = createAiPanelFeature({
  AI_PROVIDER_FALLBACK, platform: APP_PLATFORM, aiConfigured, aiInlineAssistEnabled, api, attachmentUrl: (...args) => iconPickerFeature.attachmentUrl(...args),
  buttonMappingSources, buttonTableName, canAddImages: (...args) => appRuntimeFeature.canAddImages(...args), compressImageForStorage, confirmDialog: (...args) => sidebarFeature.confirmDialog(...args), el: (...args) => appRuntimeFeature.el(...args),
  getButtonColumnDefs, openElement: (...args) => appRuntimeFeature.openElement(...args), openLibrary: (...args) => appRuntimeFeature.openLibrary(...args), openSettings: (...args) => appRuntimeFeature.openSettings(...args), openWorkspaceView: (...args) => appRuntimeFeature.openWorkspaceView(...args), realTableId: (...args) => appRuntimeFeature.realTableId(...args),
  refreshAiWorkspace: (...args) => appRuntimeFeature.refreshAiWorkspace(...args), refreshWorkspaceMeta, reload: (...args) => appRuntimeFeature.reload(...args), render: (...args) => appShellFeature.render(...args), savePageRequest: (...args) => appRuntimeFeature.savePageRequest(...args), showToast: (...args) => sidebarFeature.showToast(...args), state,
  workspaceReadonly: (...args) => appRuntimeFeature.workspaceReadonly(...args),
});
const {
  buildButtonAiContext, buildFormulaAiContext, createAiAssistBox, selectionTextFromElement,
  selectedTextOutsideAi, trackAiTextSelection, captureAiSelection, aiContextSnapshot, activeAiChat,
  newAiChatId, ensureActiveAiChat, persistAiChats, deleteAiChat, clearAllAiChats, focusAiComposer,
  openAiChat, toggleAiChat, startNewAiChat, toggleAiPanel, renderAiToggleButton, setAiMode,
  cycleAiMode, aiModeCycleFromKeyboard, renderAiModeControl, renderAiChatHistoryControl,
  renderAiMessage, renderAiConfirmCard, resolveAiConfirmation, requestAiConfirmation, syncAiPanel,
  aiPanelPlacement, aiPanelWidth, syncAiPanelWidth, refreshAiPlacement, persistAiPanelWidth,
  startAiPanelResize, startAiSheetDrag, renderAiPanel, aiProviderMessages, sendAiMessage,
  runAiAgent, aiWebPageWriteAllowed, aiWebDrawingAllowed, aiWebDatabaseWriteAllowed,
  materializeAiPageImages, openArticleClarifyDialog, pullArticlePage, openPullArticleDialog,
  aiRequest, aiCoreMutate, executeAiTool, renderAiSettingsCard, clearAiCapturedText, getAiPanelEl,
} = aiPanelFeature;
const inlineMarkdownFeature = createInlineMarkdownFeature({
  attachmentUrl: (...args) => iconPickerFeature.attachmentUrl(...args), caretOffsetInEditable: (...args) => editorCommandsFeature.caretOffsetInEditable(...args), pointAtTextOffset: (...args) => editorCommandsFeature.pointAtTextOffset(...args), render: (...args) => appShellFeature.render(...args), selectionOffsetsInEditable: (...args) => editorCommandsFeature.selectionOffsetsInEditable(...args), state,
  getHighlightColors: () => HIGHLIGHT_COLORS,
});
const {
  escapeHtml, renderPageRefHtml, renderInlineHtml, inlineTokensFor, inlineTokenSignature,
  inlineHtmlFromTokens, setEditableInlineHtml, PLAIN_INLINE_RE, syncEditableInlineRendering,
  inlineTokens, tokensToMarkdown, plainTextOfMarkdown, tokenizeInline, tokenizeInlineRange,
  domToMarkdown, markdownInputRule,
} = inlineMarkdownFeature;
const iconPickerFeature = createIconPickerFeature({
  api, compressImageForStorage, contentSettings: (...args) => appRuntimeFeature.contentSettings(...args), el: (...args) => appRuntimeFeature.el(...args), getHighlightColors: () => HIGHLIGHT_COLORS,
  openMediaLibraryPicker, refresh: (...args) => appRuntimeFeature.refresh(...args), render: (...args) => appShellFeature.render(...args), showToast: (...args) => sidebarFeature.showToast(...args), state,
});
const {
  attachmentUrl, renderIconEl, closeIconPicker, applyIcon, fileToBase64, uploadIconFile,
  loadRecentIcons, rememberIcon, recentIconsRow, renderIconPicker, openIconPicker,
  openBulkIconPicker, getIconPicker,
} = iconPickerFeature;
const blockInteractionsFeature = createBlockInteractionsFeature({
  el: (...args) => appRuntimeFeature.el(...args), state, api, blockEditorData: (...args) => appRuntimeFeature.blockEditorData(...args), blocksCommit: (...args) => appRuntimeFeature.blocksCommit(...args), closeBlockMenu, columnRowOf, currentReadonly: (...args) => appRuntimeFeature.currentReadonly(...args),
  defaultTypeIcon: (...args) => sidebarFeature.defaultTypeIcon(...args), domToMarkdown, editorBlocks: (...args) => appRuntimeFeature.editorBlocks(...args), focusBlock: (...args) => editorCommandsFeature.focusBlock(...args), getBlockMenu,
  getBodySaveTimer: () => appRuntimeFeature.getBodySaveTimer(), getRowMarquee: () => databaseRowEditFeature.getRowMarquee(), inlineTokens,
  insertImageFromFile, newColumnGroupId, plainTextOfMarkdown, recordPageHistory: (...args) => appRuntimeFeature.recordPageHistory(...args), refresh: (...args) => appRuntimeFeature.refresh(...args), render: (...args) => appShellFeature.render(...args),
  renderBlockMenu, renderIconEl, rerenderFormatBar, rerenderMain: (...args) => appShellFeature.rerenderMain(...args), savePageRequest: (...args) => appRuntimeFeature.savePageRequest(...args),
  selectBlockForKeyboard: (...args) => editorCommandsFeature.selectBlockForKeyboard(...args), setBlockMenu, showToast: (...args) => sidebarFeature.showToast(...args), startRowMarquee: (...args) => databaseRowEditFeature.startRowMarquee(...args), tokensToMarkdown,
  workspaceReadonly: (...args) => appRuntimeFeature.workspaceReadonly(...args),
});
const {
  pointToCaret, selectWordAtPoint, selectEditableContents, extendCaretSelection, beginCaretDrag,
  isMultiBlockSelection, rangeFragmentMarkdown, deleteMultiBlockSelection, selectPlainOffsets,
  applyFormatToMultiBlockSelection, removeDropIndicator, dragGroupUids, dropTargetIndex,
  renderDropIndicator, compactColumnRow, detachFromColumns, dropIntoColumn,
  renderColumnDropIndicator, dropIntoColumnStack, sidebarPageDropTarget, moveBlocksToSidebarPage,
  copyBlocksToPage, chooseBlockTargetPage, moveOrCopyWithBlocksToPage, startBlockDrag,
  clearBlockSelection, selectedBlockUidsInOrder, deleteSelectedBlocks, blockMarkdownForClipboard,
  multiBlockSelectionText, snapshotBlocks, copyBlocks, deleteBlocksByUids, copySelectedBlocks,
  cutSelectedBlocks, pasteCopiedBlocks, handleClipboardKeydown, updateMarquee, startMarquee,
  getBlockDrag, getMarquee, getAppClipboard,
} = blockInteractionsFeature;
const welcomeCardModalFeature = createWelcomeCardModalFeature({
  el: (...args) => appRuntimeFeature.el(...args), state, api, platform: APP_PLATFORM, brandSvg: (...args) => appRuntimeFeature.brandSvg(...args), chooseWorkspaceFolder, clearBodySaveTimer: () => appRuntimeFeature.clearBodySaveTimer(),
  createElement: (...args) => newPageCommandsFeature.createElement(...args), favoriteStarButton: (...args) => appRuntimeFeature.favoriteStarButton(...args), getBodySaveTimer: () => appRuntimeFeature.getBodySaveTimer(), openElement: (...args) => appRuntimeFeature.openElement(...args), openElementMenu,
  openKeyboardShortcuts, openSettings: (...args) => appRuntimeFeature.openSettings(...args), openWorkspaceView: (...args) => appRuntimeFeature.openWorkspaceView(...args), queueViewTabsResponsive: (...args) => appRuntimeFeature.queueViewTabsResponsive(...args), reload: (...args) => appRuntimeFeature.reload(...args),
  reloadTable: (...args) => newPageCommandsFeature.reloadTable(...args), rememberPageBase: (...args) => appRuntimeFeature.rememberPageBase(...args), render: (...args) => appShellFeature.render(...args), renderMainContent, savePage: (...args) => appRuntimeFeature.savePage(...args), showToast: (...args) => sidebarFeature.showToast(...args), syncAudioUi,
  syncWindowPresence: (...args) => appRuntimeFeature.syncWindowPresence(...args), updateTheme: (...args) => appRuntimeFeature.updateTheme(...args),
});
const {
  renderWelcomeView, openDatabaseRow, openBoardCard, closeCardModal, openCardAsPage,
  renderCardModalToolbar, renderCardModal,
} = welcomeCardModalFeature;
const appShellFeature = createAppShellFeature({
  el: (...args) => appRuntimeFeature.el(...args), state, api, adoptMeta: (...args) => appRuntimeFeature.adoptMeta(...args), adoptOmarchyTheme: (...args) => appRuntimeFeature.adoptOmarchyTheme(...args), adoptUiPrefs: (...args) => appRuntimeFeature.adoptUiPrefs(...args), aiModeCycleFromKeyboard, aiPanelPlacement,
  applyTheme: (...args) => appRuntimeFeature.applyTheme(...args), applyUpdateProgress, attachmentUrl, clearBlockSelection, closeBlockMenu, closeDbRowMenu: (...args) => databaseRowMenusFeature.closeDbRowMenu(...args),
  closeFuzzyFinder, closeIconPicker, closeKeyboardShortcuts, closeLinkPagePicker: (...args) => editorCommandsFeature.closeLinkPagePicker(...args), closeNewPageMenu: (...args) => newPageCommandsFeature.closeNewPageMenu(...args),
  closePageMenu, closeSidebarMenu: (...args) => sidebarFeature.closeSidebarMenu(...args), closeSidebarOverlay: (...args) => appRuntimeFeature.closeSidebarOverlay(...args), closeSidebarRename: (...args) => sidebarFeature.closeSidebarRename(...args), closeSlash: (...args) => editorCommandsFeature.closeSlash(...args), closeSuperMenu,
  closeTab: (...args) => appRuntimeFeature.closeTab(...args), closeTableCtxMenu, closeTableCtxMenuIfOutside, closeViewPicker: (...args) => appRuntimeFeature.closeViewPicker(...args), closeWorkspaceMenu,
  closeWorkspaceMenuIfOutside, compactRecentEntries, compactSidebarNeedsRender, contentSettings: (...args) => appRuntimeFeature.contentSettings(...args),
  coverGradient, coverKind, coverPosOf, currentReadonly: (...args) => appRuntimeFeature.currentReadonly(...args), cycleAiMode, deleteSelectedBlocks,
  ensureSidebarRowVisible: (...args) => appRuntimeFeature.ensureSidebarRowVisible(...args), ensureWorkspaceMigrations, getAiPanelEl, getBlockMenu, getIconPicker,
  getLinkPagePicker: () => editorCommandsFeature.getLinkPagePicker(), getNewPageMenu: () => newPageCommandsFeature.getNewPageMenu(),
  getSidebarMenu: () => sidebarFeature.getSidebarMenu(), getSidebarRename: () => sidebarFeature.getSidebarRename(), getSlash: () => editorCommandsFeature.getSlash(),
  handleInlineFormatShortcut, handleSlidesPresenterClosed, handleSlidesPresenterCommand,
  handleWorkspaceFileChange: (...args) => appRuntimeFeature.handleWorkspaceFileChange(...args), hideChartTooltip, hideFormatBar, homeConfig: (...args) => appRuntimeFeature.homeConfig(...args), isFuzzyOpen,
  isShortcutsOverlayOpen, isSuperMenuOpen, loadElement: (...args) => appRuntimeFeature.loadElement(...args), normalizeThemeForApp: (...args) => appRuntimeFeature.normalizeThemeForApp(...args), openCoverPopover,
  openElement: (...args) => appRuntimeFeature.openElement(...args), openFuzzyFinder, openNewPageMenu: (...args) => newPageCommandsFeature.openNewPageMenu(...args), openSettings: (...args) => appRuntimeFeature.openSettings(...args), openSuperMenu, pushHistory: (...args) => appRuntimeFeature.pushHistory(...args),
  queueViewTabsResponsive: (...args) => appRuntimeFeature.queueViewTabsResponsive(...args), redoPage: (...args) => appRuntimeFeature.redoPage(...args), refresh: (...args) => appRuntimeFeature.refresh(...args), refreshAiChats: (...args) => appRuntimeFeature.refreshAiChats(...args), refreshAiPlacement, refreshAiPrefs: (...args) => appRuntimeFeature.refreshAiPrefs(...args),
  refreshAiWorkspace: (...args) => appRuntimeFeature.refreshAiWorkspace(...args), refreshDbScrollAffordances: (...args) => appRuntimeFeature.refreshDbScrollAffordances(...args), refreshGitStatus: (...args) => appRuntimeFeature.refreshGitStatus(...args), renderAudioBar, renderCardModal,
  renderCardModalToolbar, renderCustomTopBar, renderGitProgressDock, renderMain, renderPropsPanel: (...args) => appRuntimeFeature.renderPropsPanel(...args),
  renderSidebar, renderSlashMenu: (...args) => editorCommandsFeature.renderSlashMenu(...args), renderTopStrip, renderVideoBar, renderViewTopbar,
  resetDbRenderMoreObserver: (...args) => databaseRowEditFeature.resetDbRenderMoreObserver(...args), scheduleGitSyncOnChange: (...args) => appRuntimeFeature.scheduleGitSyncOnChange(...args), setViewCover, startCoverReposition,
  startNewAiChat, syncAiPanel, syncAiPanelWidth, syncAudioUi, syncWindowPresence: (...args) => appRuntimeFeature.syncWindowPresence(...args), teardownPageToc,
  toggleAiChat, toggleSidebar: (...args) => appRuntimeFeature.toggleSidebar(...args), triggerGitSync, undoPage: (...args) => appRuntimeFeature.undoPage(...args), updateCustomTopBarMaxButton,
  updatePagePresenceBanners: (...args) => appRuntimeFeature.updatePagePresenceBanners(...args), workspaceReadonly: (...args) => appRuntimeFeature.workspaceReadonly(...args),
  renderDiagnosticsOverlay: diagnosticsFeature.renderOverlay,
});
const {
  render, renderCoverBanner, renderViewTopbarRow, renderViewCoverSlot, renderSidebarResizer,
  markMainStale, captureMainScrollAnchor, restoreMainScroll, rerenderMain,
} = appShellFeature;
const sidebarFeature = createSidebarFeature({
  el: (...args) => appRuntimeFeature.el(...args), state, api, blockEditorData: (...args) => appRuntimeFeature.blockEditorData(...args), currentReadonly: (...args) => appRuntimeFeature.currentReadonly(...args), currentTableData: (...args) => appRuntimeFeature.currentTableData(...args), dbRequest: (...args) => newPageCommandsFeature.dbRequest(...args), editorBlocks: (...args) => appRuntimeFeature.editorBlocks(...args),
  homeConfig: (...args) => appRuntimeFeature.homeConfig(...args), inlineKeyFor: (...args) => appRuntimeFeature.inlineKeyFor(...args), loadElement: (...args) => appRuntimeFeature.loadElement(...args), loadInlineDatabaseSelection: (...args) => appRuntimeFeature.loadInlineDatabaseSelection(...args), loadPage: (...args) => appRuntimeFeature.loadPage(...args), loadTable: (...args) => appRuntimeFeature.loadTable(...args), newBlock: (...args) => appRuntimeFeature.newBlock(...args),
  openElement: (...args) => appRuntimeFeature.openElement(...args), openInlineDatabase: (...args) => appRuntimeFeature.openInlineDatabase(...args), openNewPageMenu: (...args) => newPageCommandsFeature.openNewPageMenu(...args), realTableId: (...args) => appRuntimeFeature.realTableId(...args), refresh: (...args) => appRuntimeFeature.refresh(...args), refreshSidebarItems: (...args) => appRuntimeFeature.refreshSidebarItems(...args), reload: (...args) => appRuntimeFeature.reload(...args),
  reloadTable: (...args) => newPageCommandsFeature.reloadTable(...args), render, renderIconEl, rerenderMain, rowDefaultsFields: (...args) => appRuntimeFeature.rowDefaultsFields(...args), savePage: (...args) => appRuntimeFeature.savePage(...args), savePageRequest: (...args) => appRuntimeFeature.savePageRequest(...args),
  selectTableView: (...args) => appRuntimeFeature.selectTableView(...args), syncActiveTabTitle: (...args) => appRuntimeFeature.syncActiveTabTitle(...args), toggleHomePinEntry: (...args) => appRuntimeFeature.toggleHomePinEntry(...args), togglePrivate: (...args) => appRuntimeFeature.togglePrivate(...args), workspaceReadonly: (...args) => appRuntimeFeature.workspaceReadonly(...args),
  getBodySaveTimer: () => appRuntimeFeature.getBodySaveTimer(),
  clearBodySaveTimer: () => appRuntimeFeature.clearBodySaveTimer(),
});
const {
  closeSidebarMenu, closeSidebarRename, showToast, linkFor, descendantIds, confirmDialog,
  confirmDeleteDialog, duplicatePropertyDialog, confirmDeleteProperty, duplicatePropertyFlow,
  deleteElement, deleteRowWithConfirmation, openCreateExtensionDialog, confirmDiscardExtension,
  openMergeExtensionDialog, confirmAndDeleteElement, confirmAndDeleteRowPage, deleteRowPage,
  openPullOutOfDatabaseDialog, sidebarAction, openSidebarRename, renderSidebarMenu, openSidebarMenu,
  addInsideElement, appendPageReference, toggleExpanded, toggleSidebarSection, renderSidebarSection,
  defaultTypeIcon, startSidebarDrag, renderSidebarItems, getSidebarMenu, getSidebarRename,
} = sidebarFeature;
const editorCommandsFeature = createEditorCommandsFeature({
  el: (...args) => appRuntimeFeature.el(...args), state, api, blockEditorData: (...args) => appRuntimeFeature.blockEditorData(...args), blocksCommit: (...args) => appRuntimeFeature.blocksCommit(...args), canAddAudio: (...args) => appRuntimeFeature.canAddAudio(...args), canAddImages: (...args) => appRuntimeFeature.canAddImages(...args), canAddVideo: (...args) => appRuntimeFeature.canAddVideo(...args),
  clearBlockSelection, currentButtonContext, editorBlocks: (...args) => appRuntimeFeature.editorBlocks(...args), ensureInlineScope: (...args) => appRuntimeFeature.ensureInlineScope(...args), inlineKeyFor: (...args) => appRuntimeFeature.inlineKeyFor(...args),
  loadInlineTable: (...args) => appRuntimeFeature.loadInlineTable(...args), newBlock: (...args) => appRuntimeFeature.newBlock(...args), openAudioChooser, openButtonEditor, openChartConfigDialog, openElement: (...args) => appRuntimeFeature.openElement(...args),
  openExistingDrawingChooser, openImageChooserForBlock, openSummaryConfigDialog, openTableChooser,
  openVideoChooser, refresh: (...args) => appRuntimeFeature.refresh(...args), refreshSidebarItems: (...args) => appRuntimeFeature.refreshSidebarItems(...args), render, renderIconEl, rerenderMain, savePage: (...args) => appRuntimeFeature.savePage(...args),
  setActiveBlock, showToast, getBlockCommands: () => appRuntimeFeature.getBlockCommands(), getBodySaveTimer: () => appRuntimeFeature.getBodySaveTimer(),
});
const {
  openSlash, closeSlash, filteredCommands, renderSlashMenu, createChildElement,
  insertInlineDatabaseBlock, openInlineDatabaseChooser, closeLinkPagePicker, openLinkPagePicker,
  renderLinkPagePicker, chooseLinkPage, applyCommand, focusBlock, removeBlockWithKeyboard,
  selectBlockForKeyboard, textOffsetIn, editableTextLength, caretOffsetInEditable,
  selectionOffsetsInEditable, pointAtTextOffset, selectEditableOffsets, caretClientRect,
  focusTitleEnd, isSlidesStructuralBlock, applyBlockNav, editableEnd, extendSelectionAcrossBlocks,
  getSlash, getLinkPagePicker,
} = editorCommandsFeature;
const newPageCommandsFeature = createNewPageCommandsFeature({
  el: (...args) => appRuntimeFeature.el(...args), state, api, currentButtonContext, currentReadonly: (...args) => appRuntimeFeature.currentReadonly(...args), findInlineBlockInPage: (...args) => appRuntimeFeature.findInlineBlockInPage(...args), findInlineKeyForViewId: (...args) => appRuntimeFeature.findInlineKeyForViewId(...args),
  getBodySaveTimer: () => appRuntimeFeature.getBodySaveTimer(), getTypeByIdLabel: () => appRuntimeFeature.getTypeByIdLabel(), isInlineKey: (...args) => appRuntimeFeature.isInlineKey(...args),
  loadInlineTable: (...args) => appRuntimeFeature.loadInlineTable(...args), loadTable: (...args) => appRuntimeFeature.loadTable(...args), openButtonEditor, openElement: (...args) => appRuntimeFeature.openElement(...args), openFormulaDialog: (...args) => columnDialogsFeature.openFormulaDialog(...args), openIdSetupDialog,
  openRelationSetupDialog: (...args) => columnDialogsFeature.openRelationSetupDialog(...args), openRollupSetupDialog: (...args) => columnDialogsFeature.openRollupSetupDialog(...args), propertyTypeList, realTableId: (...args) => appRuntimeFeature.realTableId(...args), recordPageHistory: (...args) => appRuntimeFeature.recordPageHistory(...args),
  refresh: (...args) => appRuntimeFeature.refresh(...args), refreshSidebarItems: (...args) => appRuntimeFeature.refreshSidebarItems(...args), reload: (...args) => appRuntimeFeature.reload(...args), reloadRowPage, render, rerenderMain, savePageLayout,
  savePageRequest: (...args) => appRuntimeFeature.savePageRequest(...args), showToast,
});
const {
  closeNewPageMenu, openNewPageMenu, createElement, setPageType, runQuery, renderValue,
  columnDefByLabel, refCandidates, relationPickerCandidates, loadRelationTarget, openRefPicker,
  persistInlineConfig, inlineViewRequest, setTableViewOptions, apiTableRequest, dbRequest,
  reloadTable, openAddColumnDialog, getNewPageMenu,
} = newPageCommandsFeature;




const blockRowViewFeature = createBlockRowViewFeature({
  el: (...args) => appRuntimeFeature.el(...args), state, applyBlockNav, applyCommand, applyLinkBlock, beginCaretDrag, blockEditorData: (...args) => appRuntimeFeature.blockEditorData(...args), blockIsFullWidth: (...args) => appRuntimeFeature.blockIsFullWidth(...args),
  blocksCommit: (...args) => appRuntimeFeature.blocksCommit(...args), caretClientRect, caretOffsetInEditable, clearBlockSelection, closeBlockMenu, closeSlash,
  currentReadonly: (...args) => appRuntimeFeature.currentReadonly(...args), defaultTypeIcon, deleteMultiBlockSelection, deleteSelectedBlocks, domToMarkdown,
  editableTextLength, editorBlocks: (...args) => appRuntimeFeature.editorBlocks(...args), ensureInlineScope: (...args) => appRuntimeFeature.ensureInlineScope(...args), extendCaretSelection, extendSelectionAcrossBlocks,
  fetchLinkMeta, filteredCommands, focusBlock, getAudioRecording, getBlockMenu,
  getBodySaveTimer: () => appRuntimeFeature.getBodySaveTimer(), getListTypes: () => appRuntimeFeature.getListTypes(),
  getNonEditableBlocks: () => appRuntimeFeature.getNonEditableBlocks(), getSlash: () => editorCommandsFeature.getSlash(),
  getVideoRecording, indentBlock, inheritContainerFields, inlineKeyFor: (...args) => appRuntimeFeature.inlineKeyFor(...args), insertBlockBelow, insertBlockRowInPlace,
  insertImageFromFile, insertImageFromUrlBlock, isButtonBlockLang, isMultiBlockSelection,
  loadInlineTable: (...args) => appRuntimeFeature.loadInlineTable(...args), markdownInputRule, newBlock: (...args) => appRuntimeFeature.newBlock(...args), onRecordingPage, openElement: (...args) => appRuntimeFeature.openElement(...args), openInlineDatabase: (...args) => appRuntimeFeature.openInlineDatabase(...args),
  openLinkChooser, openSlash, outdentBlock, plainTextOfMarkdown, rangeFragmentMarkdown,
  removeBlockWithKeyboard, renderAudioBlock, renderAudioRecordingBlock, renderBlockMenu,
  renderButtonBlock, renderCodeBlock, renderDbViewTabs: (...args) => appRuntimeFeature.renderDbViewTabs(...args), renderDrawingBlock, renderEditableTable: (...args) => appRuntimeFeature.renderEditableTable(...args),
  renderGraphBlock, renderIconEl, renderImageBlock, renderLinkBlock, renderMathBlock,
  renderSlashMenu, renderSummaryBlock, renderTableBlock, renderVideoBlock,
  renderVideoRecordingBlock, replaceBlockRowInPlace, rerenderMain, scheduleSlidesPreviewUpdate, scheduleQuizPreviewUpdate,
  selectBlockForKeyboard, selectEditableContents, selectWordAtPoint, setActiveBlock, setBlockMenu,
  setEditableInlineHtml, setSpoilerRevealed, showToast, startBlockDrag, syncEditableInlineRendering,
});
const {
  renderInlineDatabaseBlock, renderBlockCaption, renderCaptionStack, renderBlockRow,
  slashQueryAtEnd, onBlockInput, selectAllBlocks, onBlockKeydown,
} = blockRowViewFeature;
const columnDialogsFeature = createColumnDialogsFeature({
  el: (...args) => appRuntimeFeature.el(...args), state, api, apiTableRequest, buildFormulaAiContext, buttonConfigFromDef, closePropPopover,
  configureButtonColumn, confirmDeleteProperty, createAiAssistBox, currentColumnLayout: (...args) => appRuntimeFeature.currentColumnLayout(...args), currentReadonly: (...args) => appRuntimeFeature.currentReadonly(...args),
  currentTableData: (...args) => appRuntimeFeature.currentTableData(...args), dbRequest, duplicatePropertyFlow, loadTable: (...args) => appRuntimeFeature.loadTable(...args), openDateOptionsDialog, openIdOptionsDialog,
  openIdSetupDialog, openNumberFormatDialog, propertyPill, propertyTypeList, realTableId: (...args) => appRuntimeFeature.realTableId(...args), reloadTable,
  renderFilterEditor: (...args) => appRuntimeFeature.renderFilterEditor(...args), rerenderMain, saveColumnLayout: (...args) => appRuntimeFeature.saveColumnLayout(...args), saveColumnSummary: (...args) => appRuntimeFeature.saveColumnSummary(...args), showToast, tableViewState: (...args) => appRuntimeFeature.tableViewState(...args),
  toggleColumnVisibility: (...args) => appRuntimeFeature.toggleColumnVisibility(...args),
});
const {
  openRelationSetupDialog, openRelationOptionsDialog, openChangeColumnTypeDialog, openColumnMenu,
  closeColumnsVisibilityMenu, openColumnsVisibilityMenu, openColumnIconPicker, openEditOptionsDialog,
  openRollupSetupDialog, openFormulaDialog, openRollupDialog,
} = columnDialogsFeature;


const databaseRowEditFeature = createDatabaseRowEditFeature({
  el: (...args) => appRuntimeFeature.el(...args), state, currentTableData: (...args) => appRuntimeFeature.currentTableData(...args), dbRequest, effectiveGroupBy: (...args) => appRuntimeFeature.effectiveGroupBy(...args), effectiveSorts: (...args) => appRuntimeFeature.effectiveSorts(...args), realTableId: (...args) => appRuntimeFeature.realTableId(...args),
  refreshSidebarItems: (...args) => appRuntimeFeature.refreshSidebarItems(...args), reload: (...args) => appRuntimeFeature.reload(...args), reloadTable, render, renderEditableCell: (...args) => appRuntimeFeature.renderEditableCell(...args), rerenderMain, rowDefaultsFields: (...args) => appRuntimeFeature.rowDefaultsFields(...args),
  rowSelectionFor: (...args) => databaseRowMenusFeature.rowSelectionFor(...args), summaryValueNode: (...args) => appRuntimeFeature.summaryValueNode(...args), tableViewState: (...args) => appRuntimeFeature.tableViewState(...args),
});
const {
  rowMarqueeNodes, rowMarqueeHits, paintRowSelection, updateRowMarquee, startRowMarquee, addRowNear,
  setLocalTableRowValue, restoreLocalTableRowValues, tableCellEditNeedsReload, patchTableCellDom,
  refreshTableSummaryCells, commitTableCellValue, observeDbRenderMore, resetDbRenderMoreObserver,
  getRowMarquee, getDbRenderMoreObserver,
} = databaseRowEditFeature;
const databaseRowMenusFeature = createDatabaseRowMenusFeature({
  el: (...args) => appRuntimeFeature.el(...args), state, api, addRowNear, closeIconPicker, confirmDialog, currentReadonly: (...args) => appRuntimeFeature.currentReadonly(...args), currentTableData: (...args) => appRuntimeFeature.currentTableData(...args), dbRequest,
  deleteRowWithConfirmation, getIconPicker, homeConfig: (...args) => appRuntimeFeature.homeConfig(...args), linkFor, openBulkIconPicker, openDatabaseRow,
  openElement: (...args) => appRuntimeFeature.openElement(...args), openPullOutOfDatabaseDialog, realTableId: (...args) => appRuntimeFeature.realTableId(...args), reloadTable, rememberIcon, renderIconEl,
  rerenderMain, showToast, toggleHomePinEntry: (...args) => appRuntimeFeature.toggleHomePinEntry(...args),
});
const {
  closeDbRowMenu, openBoardCardMenu, openRowContextMenu, openRowMenu, rowSelectionFor,
  toggleRowSelection, deleteSelectedRows, openBulkPropertiesDialog, getDbRowMenu,
} = databaseRowMenusFeature;

const appRuntimeFeature = createAppRuntimeFeature({
  tableLoadParams, currentButtonContext, calendarWeekdayLabels, DATE_BUCKETS, SPREADSHEET_IMPORT_TYPES, ROW_FORMAT_COLORS, HIGHLIGHT_COLORS,
  pageHistories,
  agendaDaysForMonth, APP_PLATFORM, DEFAULT_THEME_SETTINGS, GENERAL_SCHEMES, HOME_DATE_FUTURE_DAYS, HOME_DATE_PAST_DAYS, PRIMARY_MOD, PROPERTY_TYPES, SYSTEM_THEME_ID,
  TABLER_ICONS, TABLE_AUTOFIT_ROW_CAP, TABLE_RENDER_CHUNK, adaptShortcutText, adjacentEventMonth, api, applyFilter, applyGroupDisplay,
  boardCardTone, boardInsertIndex, boardPropertyOrder, buildCalendarEvents, buildExportMatrix, buildHomeModel, buildImportConfig, buildImportPlan,
  buildInlineTableData, calendarCardProperties, calendarDateFields, calendarDateValueForDay, calendarMonthLabel, calendarShowPropertyNames, canStoreFile, cellString,
  clampColumnWidth, cleanFilterDraft, clearChartTableCache, closePageMenu, columnIcon, columnLayout, columnOverflow, columnWidth,
  computeColumnSummary, countRules, createChartWidget, createHistory, createMetricWidget, createRowFormatRule, dashboardEditScope, databasePropertyEntries,
  dateConfigForColumn, defaultTemplate, describeFilter, describeGroupBy, editableDatabasePropsPatch, editorListItems, effectiveCalendarDates, effectiveFilter,
  emptyGroup, emptyRule, eventsForDay, filterIsEmpty, filterRowsBySearch, firstWorkspaceElement, formatDateRegional, formatNumber,
  formatRollupValue, formulaDisplayText, formulaHasRowRef, formulaRowRef, formulaValueItems, generalScheme, groupKeyString, groupRows,
  homePageSubtype, homePinKey, horizontalDragScrollVelocity, inferNewRowFields, isElementLocked, isElementPrivate, isPinnedToHome, isReadonlyMeta,
  isRowOrTemplatePageData, isTitleColumnDef, layoutDisplayKeys, layoutToView, listDisplayItems, mergePageModels, monthGrid, newRowArgs,
  nextSidebarMode, nextSort, normalizeCalendarMonthInput, normalizeContentSettings, normalizeDashboardConfig, normalizeFilter, normalizeGroupBy, normalizeGroupDisplay,
  normalizeHomeConfig, normalizeImageQuality, normalizeNumberFormat, normalizeRegional, normalizeRowFormattingConfig, normalizeSections, normalizeSidebarMode, normalizeSummaries,
  normalizeThemeSettings, normalizeViewLayout, normalizeViewOptions, numberFraction, numberParts, numberRuleColor, openDashboardWidgetDialog, openTimelineOptionsDialog,
  opsForColumn, optionColorMap, optionNames, overallCalendarSources, parseDrawingBlock, parseInlineConfig, parseMarkdownBlocks, parsePropertyValue,
  parseTable, propTypeForColumn, pushRecentElement, recurrenceSummary, relationConfig, relationSetValue, renderDashboard, renderTimeline,
  reorderGroups, resolveOpenMode, resolvePageMerge, resolveSlideshowTheme, rollupConfig, rollupNumberFormat, rowFormattingBackground, rowFormattingColorMap,
  rowValue, saveDashboardConfig, scrollAffordanceState, serializeDrawingBlock, serializeInlineConfig, serializeTable, setDrawingFullWidth, setSystemThemeSchemes,
  shiftCalendarMonth, shouldCollapseViewTabs, sidebarRowScrollDelta, sortRows, sortTableRows, state, summarizeMedia, summaryOptionsForColumn,
  tableChunkEnd, tableTemplates, tablerIconName, templateSummary, themeCssVars, timelineValueNode, titleKeyOf, todayIso,
  toggleHomePin, toggleVisibleColumn, viewSelectionMode, viewTabItems,
  apiTableRequest, attachmentUrl, buttonConfigFromDef, clearAiCapturedText, clearButtonColumnDefsCache, closeDbRowMenu, closePropPopover, columnDefByLabel,
  commitTableCellValue, confirmDialog, coverGradient, coverKind, dateEditorControl, dbRequest, defaultTypeIcon, deleteSelectedRows,
  getDbRenderMoreObserver, getDbRowMenu, getWindowPresenceKey, notifySlidesPlayer, observeDbRenderMore, openAddColumnDialog, openBoardCardMenu, openBulkPropertiesDialog,
  openColumnMenu, openColumnsVisibilityMenu, openCoverPopover, openDatabaseRow, openIconPicker, openPlacePicker, openRefPicker, openRowContextMenu,
  openRowMenu, placeChip, propertyPill, refreshTopChrome, reloadTable, render, renderButtonControl, renderIconEl,
  renderSidebarItems, renderValue, renderWorkspaceReloadButton, rerenderMain, scheduleMermaidRender, setTableViewOptions, setWindowPresenceKey, showPropPopover,
  showToast, toggleRowSelection,
});
