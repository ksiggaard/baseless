# `electron/renderer/app.js` extraction map

Goal: gradually reduce the ~40k-line renderer shell into focused modules while
continuing normal work — not a big-bang rewrite. Follow
`docs/code-standards.md` and ADR-0129. Extract what you are touching; keep
`app.js` as bootstrap/state/event wiring; move feature rendering/rules into
modules with explicit context (`{ el, state, api, callbacks }`) rather than
reaching into hidden globals.

## Current shape

`app.js` is ~40k lines / ~1,000 top-level functions. Large feature markers
(with approximate line spans before extraction) are:

| Area / candidate slice | Approx. lines | Notes / dependencies | Risk | Suggested order |
|---|---:|---|---|---|
| Credits view (`renderCreditsView`) | ~35 | `el`, `brandSvg`, `api.openExternal`, `state`, `render`, `credits-data` | very low | **done first** |
| Fuzzy finder | ~163 | DOM overlay, `state`, search IPC, fuzzy model (already pure), preview pane | low–medium | 2 |
| Workspace Home view/data loader | ~250–400 | home model (pure), `state`, local activity, workspace IPC, `openElement` | low–medium | 3 |
| Code/math/Mermaid blocks | ~500 | lazy bundles, highlight helpers; some models exist | medium | 4 |
| Chart / Dashboard / Timeline layouts | ~500 each | pure models already in `chart-model`/`dashboard-model`/`timeline-model`; needs DOM context | medium | 5 |
| Slides accordion / player / settings | ~2,400 | slides models exist; player/presenter coupling, state/tabs | medium–high | after shared context helper |
| Preview pane / fuzzy preview | ~713 | pages/databases/drawings/charts previews | medium | 6 |
| Git workspace UI | ~2,160 | git IPC, conflicts modal, state tabs | medium–high | after main IPC extraction |
| Workspace / Settings views | ~1,000 | many sections/callbacks; extract after credits pattern | medium | 4–6 |
| Sidebar / navigation | ~2,000 | global state, drag/drop, recents, sections | high | later |
| Database table/board/list/calendar + row interactions | ~5,600 | row/column model, bulk actions, marquee, view state | highest | last |
| Page/block editor, typed properties, popovers, table block | ~6,000+ | contenteditable, undo, block drag, inline DB, property UI | highest | last |

Adjacent targets outside `app.js`:

- `electron/main.js` (~1.8k): extract IPC handler groups by domain
  (git/storage/updates/workspace/AI/spreadsheet) into feature modules with a
  small context; keep lifecycle/window wiring in `main.js`.
- Core giants (`core/src/create.rs`, `db.rs`, `protocol.rs`): split by domain
  (templates, views, columns, rows, extensions, relations, duplicate/delete)
  behind existing public APIs; core has strong tests and is safer to move
  before UI-editor internals.

## Extraction rules

1. Move existing behaviour first in its own commit/module; change behaviour
   separately.
2. New module gets only the dependencies it uses: e.g.
   `renderCreditsView({ el, brandSvg, openExternal, onBack })`.
3. Add a node test for the moved module (stub `el`/callbacks or pure view
   tree) and update source-grepping tests that read `app.js`.
4. Keep public registrations/wiring in `app.js`; delete the old function body
   rather than leaving dead copies.
5. Run `npm run typecheck`, `npm run test:ts`, full Rust suite when core is
   touched, and manually smoke-test the feature in the app for UI slices.

## Progress log

- **2026-12-29 — first slice:** extracted the Credits view to
  `electron/renderer/features/credits-view.js` with injected `{ el, brandSvg,
  openExternal, onBack }`; added `credits-view.d.ts`, `test/credits-view.test.ts`
  and joined `tsconfig.jscheck.json`; removed ~36 lines and the
  `CREDITS_SECTIONS` import from `app.js`. Pattern: feature directory,
  explicit context, view test with stub element builder.
- **2026-12-29 — second slice:** extracted Workspace Home overview
  (`renderHomeView` + `homeItemIcon`/`homeFormatBytes`/`openHomeTarget`) to
  `electron/renderer/features/home-view.js` with injected `{ el, renderIconEl,
  state, workspaceReadonly, createElement, openFuzzyFinder, loadHome,
  openWorkspaceView, toggleHomePinEntry, openElement }`; added `home-view.d.ts`,
  `test/home-view.test.ts`, strict `checkJs` coverage, updated workspace-home
  wiring test; removed ~170 lines from `app.js` (40,259 → 40,099). The data
  loader (`loadHome`/home config/activity) stays in app for now.
- **2026-12-29 — third slice:** extracted Library + AI workspace tab to
  `electron/renderer/features/library-view.js` (pure library-model imports;
  injected `{ el, state, render, workspaceReadonly, api, showToast,
  confirmDialog, renderIconEl, defaultTypeIcon, openElement }`); added d.ts and
  strict checkJs coverage; updated library/ai/privacy wiring tests. Removed
  ~163 lines from `app.js`.
- **2026-12-29 — fourth slice:** extracted Overall Calendar to
  `electron/renderer/features/overall-calendar-view.js` (pure calendar/
  overall-calendar/number-format/properties imports; injected `{ el, state,
  render, openElement, openCalendarGotoDialog }`); added d.ts; updated
  overall-calendar wiring tests. Removed ~210 lines from `app.js`. Running
  total: app.js 40,295 → 39,727 lines (~568 extracted).
- **2026-12-30 — TypeScript migration + fifth slice:** converted all extracted
  feature slices (`credits`, `home`, `library`, `overall-calendar`) from JS+d.ts
  to strict TypeScript under `electron/renderer/features/*.ts`; added esbuild
  compile/watch pipeline (ADR-0130, generated `.js` ignored). Extracted the
  Media library view, actions and picker into `features/media-view.ts`
  (`createMediaFeature(ctx)` factory) and bound it in app.js; updated media
  wiring tests. `app.js`: 39,727 → 39,425 lines (running total 870 extracted).
- Next candidates: **Fuzzy finder + preview** (~500 lines), **Workspace/Settings
  views** (~1,000 lines), then larger layout/editor slices — all in TypeScript.
- **2026-12-30 — sixth slice (TypeScript):** extracted Fuzzy finder, keyboard
  navigation, search caching, preview pane rendering and create-page fallback
  into `electron/renderer/features/fuzzy-view.ts` via `createFuzzyFeature(ctx)`
  (returns `openFuzzyFinder`, `closeFuzzyFinder`, `isFuzzyOpen`); app binds it
  after `el`/state and no longer references the old local `fuzzy` state. Updated
  fuzzy wiring tests to read the TS source. `app.js`: 39,425 → 38,862 lines
  (running total 1,433 extracted). The slice is one cohesive feature (~650
  lines incl. typed interfaces; reviewable, could split preview helpers later if
  it grows).
- Next candidates: **Workspace/Settings views** (~1,000 lines), then larger
  layout/editor slices — in TypeScript.
- **2026-12-30 — seventh slice (TypeScript):** extracted Workspace view
  (`renderWorkspaceView` + `immediateOpenDocs`) to
  `features/workspace-view.ts` via `createWorkspaceFeature(ctx)`, with typed
  state/meta/API/callback interfaces and pure `content-settings`/`workspace-ui`
  imports; app binds the feature and keeps only its call sites. Updated
  workspace-tabs, mcp-settings, content-settings, privacy-ui and storage-ui
  wiring tests to read the TS source. `app.js`: 38,862 → 38,567 lines (running
  total 1,728 extracted).
- Next candidate: **Settings view** (including regional/theme/application
  cards and update banner helpers) — split into typed `features/settings-*.ts`
  slices as needed to stay reviewable.
- **2026-12-30 — eighth slice (TypeScript):** extracted the Settings view into
  focused TS modules:
  - `features/settings-view.ts` — view shell (tabs, maintenance/health, About,
    panel composition) via `createSettingsFeature(ctx)`;
  - `features/settings-regional-card.ts` — Regional formatting card;
  - `features/settings-theme-panel.ts` — Themes/typography/presets panel;
  - `features/settings-application-card.ts` — Window/menu/author/images/MCP
    cards;
  - `features/settings-updates.ts` — update check/download/apply, progress
    helpers, banner and About update block;
  - `features/settings-types.ts` — shared typed state/API/context.
  App binds the assembled feature and passes `persistThemePresets`; wiring tests
  now inspect the settings TS sources where markup moved. `app.js`: 38,567 →
  37,916 lines (running total 2,379 extracted).
- Next candidates: larger layout/editor slices (sidebar/render shell, page
  editor, database views) — continue in TypeScript.
- **2026-12-30 — ninth slice (TypeScript):** extracted the Timeline database
  layout (`renderTimeline`, `openTimelineOptionsDialog`, `saveTimelineConfig`,
  value/tooltip helpers and drag-reorder options UI) to
  `features/timeline-view.ts` via `createTimelineFeature(ctx)`. The module owns
  its timeline-model/filter/properties/rollup/calendar imports and injects app
  helpers (`el`, `state`, table state/API callbacks, display nodes and drag/divider
  helpers); tooltip listeners are registered inside the factory. Updated the
  timeline wiring test to inspect the TS source. `app.js`: 37,916 → 37,392 lines
  (running total 2,903 extracted).
- Next candidates: Chart block + Dashboard view, then page editor/layout slices
  — continue in TypeScript.
- **2026-12-30 — tenth slice (TypeScript):** extracted chart rendering and the
  dashboard database view:
  - `features/chart-view.ts` — chart-block host rendering, tooltip/series/zoom
    interactivity, cached table loading, chart preview scheduler and the chart
    settings dialog (`createChartFeature(ctx)`);
  - `features/dashboard-view.ts` — dashboard config persistence, widget cards,
    large chart modal, edit toolbar, widget settings dialog and dashboard
    renderer (`createDashboardFeature(ctx)`, consuming chart host helpers).
  Updated chart-support and dashboard wiring tests to inspect the TS sources;
  app binds both features and reuses the chart host helpers for dashboards.
  `app.js`: 37,392 → 36,443 lines (running total 3,852 extracted).
- Next candidates: Mermaid/code/math/graph block helpers, sidebar/topbar, or
  page editor slices — continue in TypeScript.
- **2026-12-30 — eleventh slice (TypeScript):** extracted code/diagram block
  helpers:
  - `features/code-blocks.ts` — language list, highlight.js rendering/line
    numbers, coalesced highlight and autosize helpers;
  - `features/diagram-blocks.ts` — lazy Mermaid previews/export/fullscreen,
    KaTeX math blocks and SVG graphing-calculator blocks.
  Also removed a stale duplicate `renderApplicationSettingsCard` left in app.js
  from the settings move (dead code; feature copy is authoritative) and updated
  the wiring tests that inspected the old embedded copy. `app.js`: 36,443 →
  35,560 lines (running total 4,735 extracted).
- Next candidates: audio/video/image blocks and image annotator, then sidebar /
  topbar and page-editor slices — in TypeScript.
- **2026-12-30 — twelfth slice (TypeScript):** extracted audio and video blocks
  (inline players, persistent audio bar/spectrum, audio/video recording UI,
  pickers, choosers and shared recorder state) into
  `features/audio-video-blocks.ts` via `createAudioVideoBlockFeature(ctx)`.
  Updated audio/video/media/tabler wiring tests to inspect the TS source; also
  ordered feature bindings so dependent factories initialize after providers.
  `app.js`: 35,560 → 34,303 lines (running total 5,992 extracted).
- Next candidates: image block + annotator, then sidebar/topbar and page-editor
  slices — in TypeScript.
- **2026-12-30 — thirteenth slice (TypeScript):** extracted image block rendering
  and asset/insertion helpers into `features/image-block-view.ts` and the
  Markup-style image annotation/crop editor into `features/image-annotator.ts`
  via factories. Wiring is initialized in dependency order with lazy callbacks
  between image blocks, annotator, media library and audio/video recorders.
  `app.js`: 34,303 → 32,963 lines (running total 7,332 extracted).
- Next candidates: sidebar/navigation, Git workspace UI, slides accordion/player
  and page chrome — continue in TypeScript.
- **2026-12-30 — fourteenth slice (TypeScript):** extracted the Git workspace UI
  into `features/git-view.ts` (setup/auth dialog, branch/conflict resolvers,
  merge editor, progress dock/busy state, sync triggers and hosting card) and
  the S3 storage settings card into `features/storage-card.ts`. Also exposed the
  chart table cache API (`clearChartTableCache`/`getCachedChartTable`) so app
  reload/summary code and workspace cache resets stay functional.
- **2026-12-30 — fifteenth slice (TypeScript):** extracted workspace switching
  lifecycle into `features/workspace-switch.ts` (migrations, cache reset,
  `applyWorkspaceInfo`, switch dialog, prompt helper) and the sidebar/workspace
  menus into `features/sidebar-view.ts` (compact/expanded sidebar, reload menu,
  workspace menu/foot, customize dialog, pinned tools and sidebar actions).
  Wiring tests now read the feature sources. `app.js`: 32,963 → 31,323 lines
  (running total 8,972 extracted).
- Next candidates: slides editor accordion/player, revision view, topbar/tabs and
  page menu — continue in TypeScript.
- **2026-12-30 — sixteenth slice (TypeScript):** extracted the page/database
  context menu into `features/page-menu.ts` and the slides editor accordion
  (slide sections, drag reorder, block-row list/columns and editor block
  dispatch) into `features/slides-accordion.ts`. Updated page-menu and slide
  wiring tests to read the feature sources. `app.js`: 31,323 → 30,462 lines
  (running total 9,833 extracted).
- **2026-12-30 — seventeenth slice (TypeScript):** extracted revision history
  view/diff/restore into `features/revision-view.ts` and top chrome
  (custom top bar, strip/history nav, tab bar, top strip, responsive refresh
  and main dispatch) into `features/topbar-view.ts`. Updated revision/topbar/
  tabler/special-tabs tests. `app.js`: 30,462 → **29,853 lines** (running total
  **10,442 extracted**; below the 30K milestone).
- **2026-12-30 — runtime smoke fixes:** ran the Electron app against
  `dev-workspace` (then `samples/acme`) and fixed extracted-feature wiring gaps surfaced at runtime:
  chart tooltip hidden helper, revision function init order, page/sidebar
  cross-feature helpers (revision, audio, Mermaid menu, slides, timeline,
  compact sidebar, workspace-menu outside-close, presence key), and active
  audio/video recorder state getters. Verified Home, Library, Media, Calendar,
  fuzzy finder, Slides, Chart examples, Drawing, database views
  (board/table/dashboard/timeline), page menu, Workspace/Settings tabs and
  revision history in the running app with no renderer errors.
- **2026-12-30 — new wiring test + eighteenth slice (TypeScript):** added
  `test/renderer-wiring.test.ts` using the TypeScript AST to guard factory ctx
  keys, returned/exposed helpers, undeclared app references and top-level
  initialization order. Extracted the Button property/block runtime, flow
  engine, dialogs/queries, column cache and visual editor into
  `features/button-runtime.ts` via `createButtonRuntimeFeature(ctx)`; wired
  cache clear/get helpers, pending body-save callbacks and initialization order.
  `app.js`: 29,857 → 28,388 lines (running total 11,907 extracted).
- Next candidates: slides pages/player (~1,600 lines), table block (~1,000
  lines), property popovers/layout (~1,100 lines) — in TypeScript.
- **2026-12-30 — nineteenth slice (TypeScript):** extracted slides pages
  (slide splitting/grouping/canvas, preview panel, settings popover, presenter
  bridge, transitions and fullscreen player) into `features/slides-pages.ts` via
  `createSlidesPagesFeature(ctx)`. Wired theme/player notifications and
  slides-accordion callbacks lazily; updated slide wiring tests. `app.js`:
  28,388 → 26,815 lines (running total 13,480 extracted).
- Next candidates: table block (~1,000 lines) and property popovers/layout
  (~1,100 lines) to get below 25K.
- **2026-12-30 — twentieth slice (TypeScript):** extracted the interactive table
  block editor (grid rendering, cell editing, selection, hover/line menus,
  type/sort submenus, resizing, chooser) into `features/table-block-view.ts`
  via `createTableBlockViewFeature(ctx)`; updated table wiring tests.
  `app.js`: 26,815 → 25,907 lines (running total 14,388 extracted).
- **2026-12-30 — twenty-first slice (TypeScript):** extracted typed property
  popovers/menus, style and page-layout dialogs, row reload and
  `renderProperties` into `features/property-popovers.ts` via
  `createPropertyPopoversFeature(ctx)` with lazy wiring for shared helpers and
  locked property metadata. Updated property/select-option wiring tests.
  `app.js`: 25,907 → **24,781 lines** (running total **15,514 extracted**;
  below the 25K milestone).
- **2026-12-30 — twenty-second slice (TypeScript):** extracted the interactive
  drawing block (scene rendering/tooling, selection, connectors/text editing,
  embedded references, focus mode, source links) into
  `features/drawing-block-view.ts` via `createDrawingBlockViewFeature(ctx)`.
  Updated drawing/test wiring sources. `app.js`: 24,781 → 22,805 lines (running
  total 17,490 extracted).
- **2026-12-30 — twenty-third slice (TypeScript):** extracted typed property
  editors (value renderers/node helpers, date/number/id dialogs, place and
  relation pickers, linked-record chips) into
  `features/property-editors.ts` via `createPropertyEditorsFeature(ctx)` with
  lazy wiring for cross-feature callbacks. `app.js`: 22,805 → 21,734 lines
  (running total 18,561 extracted).
- **2026-12-30 — twenty-fourth slice (TypeScript):** extracted page/database
  view chrome (top bar, breadcrumbs, private badge, cover gradients, cover
  upload/URL/reposition popovers, element menu) into
  `features/view-cover-chrome.ts` via `createViewCoverChromeFeature(ctx)`.
  Updated privacy, property-layout and template tests. `app.js`: 21,734 →
  21,309 lines (running total 18,986 extracted).
- **2026-12-30 — twenty-fifth slice (TypeScript):** extracted the super tool
  menu, action dispatch registry, recent/frequency memory, theme live preview,
  keyboard shortcut overlay and max-width dialog into
  `features/super-menu-view.ts` via `createSuperMenuFeature(ctx)` with lazy
  wiring for cross-feature actions. Updated super-menu, shortcut, theme,
  article-clip, git, pull-out, backup and AI UI tests. `app.js`: 21,309 →
  20,352 lines (running total 19,943 extracted).
- **2026-12-30 — twenty-sixth slice (TypeScript):** extracted the page editor,
  table-of-contents rail, tab title popovers, main content router and workspace
  folder helpers into `features/page-editor-view.ts` via
  `createPageEditorFeature(ctx)` with lazy wiring for sidebar/topbar/workspace
  callbacks and a live block-drag getter. Updated page-editor, template,
  slides, extension, drawing, credits, terminology, workspace-home and TOC
  wiring tests. `app.js`: 20,352 → **19,816 lines** (running total **20,479
  extracted**; below the 20K milestone).
- **2026-12-30 — twenty-seventh slice (TypeScript):** extracted link block
  rendering, URL preview metadata, image-URL download and the paste/style
  chooser into `features/link-block-view.ts` via `createLinkBlockFeature(ctx)`.
  `app.js`: 19,816 → 19,611 lines (running total 20,684 extracted).
- **2026-12-30 — twenty-eighth slice (TypeScript):** extracted formula summary
  and sparkline blocks (preview rendering, table cache read, config dialog)
  into `features/summary-block-view.ts` via `createSummaryBlockFeature(ctx)`.
  `app.js`: 19,611 → 19,414 lines (running total 20,881 extracted).
- **2026-12-30 — twenty-ninth slice (TypeScript):** extracted the inline
  formatting toolbar, highlight/color palettes, selection formatting,
  link-input flow and formatting shortcuts into `features/format-bar.ts` via
  `createFormatBarFeature(ctx)`. Updated format-toolbar, shortcut and hot-path
  source tests. `app.js`: 19,414 → 19,059 lines (running total 21,236
  extracted).
- **2026-12-30 — thirtieth slice (TypeScript):** extracted block controls
  (hover/edit menu, turn/indent, spoiler reveal, in-place row insertion, code
  block rendering/navigation, column layouts and block-menu state) into
  `features/block-controls.ts` via `createBlockControlsFeature(ctx)` with live
  getters for commands/list types/clipboard and lazy cross-feature wiring.
  Updated block, chart, drawing, full-width, Mermaid, slides, spoiler, icon,
  keyboard and writing hot-path source tests. `app.js`: 19,059 → **18,251
  lines** (running total **22,044 extracted**).
- **2026-12-30 — thirty-first slice (TypeScript):** extracted the built-in AI
  assistant (chat panel, mode controls, selection context, tool execution and
  confirmations, article pulling, image materialization, settings card, inline
  assist boxes) into `features/ai-panel.ts` via `createAiPanelFeature(ctx)`.
  Added live getters for captured text/panel element and lazy wiring for
  existing feature callbacks; updated AI, article, library, privacy and hot-path
  source tests. `app.js`: 18,251 → **16,684 lines** (running total **23,611
  extracted**; below the 17K milestone).
- **2026-12-30 — thirty-second slice (TypeScript):** extracted inline
  markdown tokenization, safe HTML rendering and editable DOM syncing into
  `features/inline-markdown.ts` via `createInlineMarkdownFeature(ctx)`, keeping
  the shared highlight palette in app wiring. Updated inline format, writing
  hot-path and slides source tests. `app.js`: 16,684 → 16,365 lines (running
  total 23,930 extracted).
- **2026-12-30 — thirty-third slice (TypeScript):** extracted icon rendering
  (emoji/Tabler/image), icon upload and picker, recent icons and bulk picker
  into `features/icon-picker.ts` via `createIconPickerFeature(ctx)` with lazy
  wiring for earlier features; added `emoji-data.d.ts`. Updated content,
  media and storage UI source tests. `app.js`: 16,365 → 15,976 lines (running
  total 24,319 extracted).
- **2026-12-30 — thirty-fourth slice (TypeScript):** extracted cross-block
  text selection, block drag/drop and column placement, block marquee,
  clipboard snapshot/paste, database row-marquee triggers, and cross-page
  block move/copy helpers into `features/block-interactions.ts` via
  `createBlockInteractionsFeature(ctx)` with live getters for drag/marquee/
  clipboard state and lazy wiring for existing feature callbacks. Updated
  selection, drag, clipboard, marquee, caption, format and keyboard tests.
  `app.js`: 15,976 → **14,754 lines** (running total **25,541 extracted**).
- **2026-12-30 — thirty-fifth slice (TypeScript):** extracted the welcome/
  onboarding view and the shared database row card/side-panel modal into
  `features/welcome-card-modal.ts` via `createWelcomeCardModalFeature(ctx)`,
  with lazy wiring for timeline/button/settings/page-editor callbacks and a
  body-save getter/clear callback. Updated card modal, open mode, panel
  docking and shortcut source tests. `app.js`: 14,754 → 14,503 lines (running
  total 25,792 extracted).
- **2026-12-30 — thirty-sixth slice (TypeScript):** extracted the full app
  render, sidebar resizer and global dismissal/keyboard listeners, view cover
  chrome helpers, scroll-anchored main rerender and initial boot wiring into
  `features/app-shell.ts` via `createAppShellFeature(ctx)` with lazy wiring
  for all feature `render`/`rerenderMain` callbacks and live getters for
  pending UI menus/slash state. Updated shell, AI, card, sidebar, calendar,
  drawing, Git, update, TOC and performance source tests. `app.js`: 14,503 →
  **13,979 lines** (running total **26,316 extracted**).
- **2026-12-30 — thirty-seventh slice (TypeScript):** extracted the sidebar
  context menu, rename/toast dialogs, delete/extension/pull-out workflows,
  sidebar drag/reorder and sidebar item rendering into
  `features/sidebar-feature.ts` via `createSidebarFeature(ctx)` with live
  menu/rename getters, body-save getter/clear callback and lazy wiring for
  existing feature callbacks. Updated extension, inline database, page/row
  delete, privacy, pull-out and sidebar menu tests. `app.js`: 13,979 →
  **12,773 lines** (running total **27,522 extracted**).
- **2026-12-30 — thirty-eighth slice (TypeScript):** extracted block row
  rendering, inline database/caption blocks, block input/paste handling,
  Ctrl+A block selection and block keyboard navigation/shortcuts into
  `features/block-row-view.ts` via `createBlockRowViewFeature(ctx)` with live
  slash/body-save/list/constant getters and lazy wiring for existing feature
  row renderers. Updated block/arrow/caption/selection/spoiler/slides/writing
  source tests. `app.js`: 12,773 → **11,874 lines** (running total **28,421
  extracted**).
- **2026-12-30 — thirty-ninth slice (TypeScript):** extracted the slash
  command menu, child/inline-database/link-page pickers, block creation and
  insertion commands, block focus/caret helpers and keyboard navigation into
  `features/editor-commands.ts` via `createEditorCommandsFeature(ctx)` with
  live slash/link-picker getters and lazy wiring for earlier feature callbacks.
  Updated slash, drawing, math, inline database, keyboard and spoiler tests.
  `app.js`: 11,874 → **11,047 lines** (running total **29,248 extracted**).
- **2026-12-30 — fortieth slice (TypeScript):** extracted the new-page menu,
  element creation, page-type switching, SQL query, reference/relation pickers,
  inline database config mutations, table requests/reload and add-column dialog
  into `features/new-page-commands.ts` via `createNewPageCommandsFeature(ctx)`
  with live menu/body-save/type-label getters and lazy wiring. Updated drawing
  and slides source tests. `app.js`: 11,047 → **10,515 lines** (running total
  **29,780 extracted**).
- **2026-12-30 — forty-first slice (TypeScript):** extracted database row
  marquee selection and optimistic cell editing helpers (row hit testing,
  selection painting, add-row-near, local value patch/rollback, cell reload
  checks, summary refresh, cell commit and large-table observer) into
  `features/database-row-edit.ts` via `createDatabaseRowEditFeature(ctx)` with
  a live marquee getter and lazy wiring. Updated database performance and row
  marquee source tests. `app.js`: 10,515 → **10,258 lines** (running total
  **30,037 extracted**).
- **2026-12-30 — forty-second slice (TypeScript):** extracted all database
  column configuration dialogs (relation setup/options, type switching, column
  menu, visibility/reorder menu, column icon picker, edit-options editor,
  rollup setup/dialog and formula editor) into `features/column-dialogs.ts` via
  `createColumnDialogsFeature(ctx)` with lazy wiring for earlier feature
  callbacks. Updated AI assist, button, formula editor, ID, summaries, icon and
  title-column source tests. `app.js`: 10,258 → **8,959 lines** (running total
  **31,336 extracted**; below 9K).
- **2026-12-30 — forty-third slice (TypeScript):** extracted board-card and
  database row context menus, row selection actions and the bulk-properties
  edit dialog into `features/database-row-menus.ts` via
  `createDatabaseRowMenusFeature(ctx)` with live menu getter and lazy wiring.
  Updated card, bulk-edit, terminology, row-menu, open-mode, pull-out, row-open
  and workspace-home source tests. `app.js`: 8,959 → **8,548 lines** (running
  total **31,747 extracted**).
- **2026-12-30 — forty-fourth slice (TypeScript):** migrated the remaining
  legacy runtime (state navigation, loading/saving, table/database views, block
  model, view tabs/layouts/settings, properties panel and table resize) into
  `features/app-runtime.ts` via `createAppRuntimeFeature(ctx)` with strict
  `tsc`-checked explicit `any` annotations (no `@ts-nocheck`; ADR-0131).
  `app.js` is now a ~900-line bootstrap/state/feature-wiring shell only
  (`8,548 → 901 lines`; running total **39,394 extracted**, below 2,500).
  Updated the combined source helper to preserve the legacy runtime's original
  JS formatting and the build to emit UTF-8 glyphs; all 1,081 tests pass and
  runtime smoke passes.
- Next candidates: split `features/app-runtime.ts` along its internal clusters
  (safe state/navigation, page saves/conflicts, cell/ref helpers, table/board/
  calendar rendering, view menus/settings, properties panel and resize) into
  focused typed modules as those areas are touched, replacing the temporary
  `any` boundary with narrow interfaces.
