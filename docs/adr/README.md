# Architecture Decision Records (ADRs)

This directory records **why** the codebase is the way it is. ADRs are for
decisions — not tutorials, not status reports.

## When to write an ADR

Write (or update) an ADR when you:

- choose or replace a library/dependency (e.g. `yaml-rust2`, `rusqlite`);
- change the **on-disk format** (`log/*.ndjson`, `docs/*.md`, `.baseless/`, assets);
- change the **protocol** between shell and core in a way a future reader could
  get wrong (new command semantics, overlay rules, error shapes);
- pick a non-obvious semantic (LWW tie-break, rollup relation direction,
  set vs edge_ref behaviour, compaction ordering);
- defer or reject an option that a future contributor would reasonably try.

If it is a routine bug fix or UI tweak, skip it. If someone later asks
"why is it like this?", it needs an ADR.

## Format

One file per decision: `docs/adr/NNNN-kebab-title.md` (4-digit number, zero-padded,
never reused). Copy `docs/adr/TEMPLATE.md`.

Status values: `proposed`, `accepted`, `superseded by ADR-NNNN`, `rejected`.
Never delete an ADR; supersede it with a new one and update the old record's
status line.

## Index

| ADR | Title | Status |
|-----|-------|--------|
| [0001](0001-op-log-and-disposable-index.md) | Op-log is the source of truth; SQLite is disposable | accepted |
| [0002](0002-overlay-gate.md) | Non-empty overlays rejected at the write boundary until branching exists | accepted |
| [0003](0003-frontmatter-yaml-rust2.md) | Frontmatter parsed by yaml-rust2; deterministic hand-written emitter | accepted |
| [0004](0004-refs-and-edges.md) | Unified `refs` table and `edges` materialization for `edge_ref` | accepted |
| [0005](0005-mutation-commands-and-rollups.md) | Database mutations are command→ops; rollups are read-model-only | accepted |
| [0006](0006-node-identity-and-chaining.md) | Per-install node identity, segment chaining, segment_id-keyed applied_segments | accepted |
| [0007](0007-compaction.md) | Explicit compaction per origin node; quarantine untouched | accepted |
| [0008](0008-mobile-snapshot.md) | Read-only mobile snapshot: VACUUM INTO + manifest + referenced blobs | accepted |
| [0009](0009-workspace-meta-readonly-lock-and-bundled-guide.md) | Workspace meta, read-only/lock enforcement, workspace popup, bundled guide | accepted |
| [0010](0010-database-rows-reference-pages.md) | Every database row references a page; row page properties are the database columns | accepted |
| [0011](0011-library-and-orphan-delete.md) | Flat Library view of all pages & databases; parentless/unreferenced orphans; orphan delete mode | accepted |
| [0012](0012-database-relations-and-reverse-columns.md) | Database relations: target database, one/many, paired reverse column synced on every write | accepted |
| [0013](0013-rollup-property-and-display.md) | Rollup property: forward/inbound direction, list default, inline/multi-line display, picker dialog | accepted |
| [0014](0014-attribution-and-credits.md) | Attribution: repo `CREDITS.md` + quiet in-app Credits view under Settings → About | accepted |
| [0015](0015-release-packaging-and-update-check.md) | Tag-driven releases (AppImage / unsigned dmg / NSIS), semver, in-app update check | accepted (release-notes part superseded by ADR-0016) |
| [0016](0016-local-release-notes.md) | Release notes written locally at `docs/releases/<version>.md`; no LLM in CI | accepted |
| [0017](0017-database-filters-and-views.md) | Database filters (AND/OR groups), named views, group-by and multi-sort | accepted |
| [0018](0018-board-view-and-status-removal.md) | Board view layout and removal of the status property primitive | accepted |
| [0019](0019-formula-property.md) | Formula property type (database-inspired expression language) | accepted |
| [0020](0020-per-install-ui-prefs-hide-app-menu.md) | Per-install UI preferences; hide the native application menu bar | accepted |
| [0021](0021-native-wayland-for-os-display-scaling.md) | Native Wayland backend on Wayland sessions so Electron follows OS display scaling | accepted |
| [0022](0022-sidebar-modes-and-compact-icon-rail.md) | Three sidebar modes (expanded, compact icon rail, hidden) with `Ctrl/Cmd+Shift+B` (backslash alias removed by 0091) | accepted |
| [0023](0023-themes-and-fonts.md) | Themes settings: color schemes, code schemes, default highlight, fonts, saved presets | accepted |
| [0024](0024-persisted-zoom-shortcuts.md) | In-app zoom shortcuts (50–300%) persisted per install | accepted |
| [0025](0025-workspace-database-migrations.md) | Versioned workspace database migrations with a blocking data-loss warning | accepted |
| [0026](0026-git-workspace-hosting-and-sync.md) | Opt-in Git workspace hosting, HTTPS/SSH auth (incl. RSA key path), branches and conflict resolution | accepted |
| [0027](0027-in-app-three-way-merge-editor.md) | In-app three-way merge editor for text conflicts and paused-merge safety | accepted |
| [0028](0028-local-volatile-page-timestamps.md) | Keep volatile page updated_at/last_edited_by in local metadata; migrate old frontmatter | accepted |
| [0029](0029-webp-image-compression.md) | Compress new images to WebP, cap at 4K (3840 px), quality slider in Settings | accepted (icon folder superseded by 0110) |
| [0030](0030-git-revision-mode.md) | Git revision mode: page history/diff/restore; read-only database history/diff | accepted |
| [0031](0031-optional-ai-assistant.md) | Optional AI assistant: local chats, synced workspace AI files, client memory, provider/Claude CLI and destructive-action confirmations | accepted |
| [0032](0032-inline-databases.md) | Inline database blocks with page-local views, full-view open button and sidebar view links | accepted |
| [0033](0033-block-full-width.md) | Block-level full-width flag for table and inline database blocks | accepted |
| [0034](0034-page-templates-and-dynamic-references.md) | Database page templates and dynamic references (`@prop`, `@date`, `@page.title`) | accepted |
| [0035](0035-mcp-server.md) | Read-only local MCP server with app-wide off-by-default and per-workspace deny gates | accepted |
| [0036](0036-private-items.md) | Private pages/databases hidden from built-in AI and MCP with hard blocks | accepted |
| [0037](0037-drawing-blocks.md) | Own SVG drawing blocks: compact compressed markdown, bound arrows, freehand, link cards and SVG export | accepted |
| [0038](0038-mermaid-diagram-blocks.md) | Mermaid diagram previews in Mermaid code blocks (bundled locally, strict security) | accepted |
| [0039](0039-workspace-content-settings.md) | Workspace-level content settings, file-format enforcement and Git file-format default | accepted |
| [0040](0040-inline-drawing-full-width-and-size.md) | Inline drawing opt-in full-width toggle and compact smaller-size layout | accepted |
| [0041](0041-custom-window-top-bar.md) | Optional custom window top bar replacing the OS title bar | accepted |
| [0042](0042-spoiler-block.md) | Spoiler block: hidden-by-default text revealed with an eye button and copied when shown | accepted |
| [0043](0043-spreadsheet-import-export.md) | Excel (.xlsx) / OpenDocument (.ods) database import wizard with dry run, and export | accepted |
| [0044](0044-configurable-row-open-mode.md) | Configurable row/card opening: page, centered modal or right side panel for every view layout | accepted |
| [0045](0045-resizable-ai-sidebar-and-docked-page-panel.md) | Resizable right AI sidebar and page side panel docked beside it | accepted |
| [0046](0046-empty-paragraph-marker.md) | Empty paragraph marker in page markdown | accepted |
| [0047](0047-mermaid-svg-export-code-hide-and-fullscreen-viewer.md) | Mermaid SVG export, hidden source (`preview` fence token) and fullscreen zoom/pan viewer | accepted |
| [0048](0048-filter-popover-and-view-settings-separation.md) | Filter popover owns filter rules only; view name, sort and group-by live in the View popover | accepted |
| [0049](0049-spoiler-redaction-bars.md) | Spoiler blocks render deterministic varying-width redaction bars in `ch` instead of blur | accepted |
| [0050](0050-active-filter-well-and-clear-behaviour.md) | Active filter shown in a well with inline clear (instant for temporary, confirm for saved view filters) | accepted |
| [0051](0051-view-icon-selector-in-view-popover.md) | View popover puts the view icon selector before the name input instead of a checkmark save button | accepted |
| [0052](0052-omarchy-system-theme.md) | Optional System (Omarchy) theme following the live desktop palette via main-process watcher/IPC | accepted |
| [0053](0053-ai-modes-and-web-research.md) | Compact Plan/Build/Web assistant modes cycled with Shift+Tab; keyless SSRF-safe web search/fetch with untrusted-content rules | accepted |
| [0054](0054-ai-web-mode-current-page-writes.md) | Web mode may update the currently open page with Baseless blocks and safely downloads remote images into workspace assets | accepted |
| [0055](0055-ai-page-tables.md) | AI page writes convert GitHub-flavored Markdown pipe tables into proper Baseless table blocks | accepted |
| [0056](0056-ai-database-schemas.md) | AI database creation with typed properties, normalized rows and Web-mode new-database support | accepted |
| [0057](0057-ai-inline-drawings.md) | AI assistant creates editable inline drawing blocks from grouped nodes, connections and auto-layout | accepted |
| [0058](0058-multi-elbow-connectors.md) | Multi-elbow orthogonal connectors with persisted waypoints and draggable elbow/add-elbow handles | accepted |
| [0059](0059-audio-blocks.md) | Audio blocks: `[audio](assets/...)` markdown, microphone recording (WebM/Opus 128 kbps), scrubbable player and persistent bottom bar | accepted |
| [0060](0060-calendar-view.md) | Database calendar view layout with date/datetime/range events and per-view Calendar options date-field selection | accepted |
| [0061](0061-calendar-card-properties.md) | Calendar date-card property selection (board-style Card options) and optional property-name/key display | accepted |
| [0062](0062-calendar-add-page-on-date.md) | Add a page on a calendar date by clicking a day cell, with date-property chooser when multiple are shown | accepted |
| [0063](0063-delete-row-page-deletes-row.md) | Deleting a database row page from the page menu deletes the row and returns to the originating view | accepted |
| [0064](0064-tabler-icons.md) | Replace Material Symbols with Tabler Icons via central `.mi` mapping and legacy name fallback | accepted |
| [0065](0065-curved-connector-arch-steering.md) | Draggable arch handle and persisted signed `arch` offset for curved arrows/lines | accepted |
| [0066](0066-overall-calendar.md) | Top-level Overall calendar combining date/datetime/range fields across all databases near Library | accepted |
| [0067](0067-chart-blocks.md) | Database-backed chart blocks stored as `chart` code fences with SVG chart renderer and settings dialog | accepted |
| [0068](0068-dashboard-view.md) | Database Dashboard view layout with live chart/metric widgets dynamically bound to live schema and rows | accepted |
| [0069](0069-timeline-view.md) | Database Timeline view layout with live date bars, milestones, zoom levels, grouping lanes and No date handling | accepted |
| [0070](0070-row-formatting.md) | Database Table/List row conditional formatting with first-match palette backgrounds, dynamic Today dates and per-view/All-pages persistence | accepted |
| [0071](0071-drag-block-to-sidebar-page.md) | Drag a block handle onto a sidebar page to remove it from the source page and append it to the target page end | accepted |
| [0072](0072-spoiler-creation-and-selection.md) | Newly created spoilers start revealed and focused; hidden spoilers are selectable blocks and toggle with Enter/Space, eye button or block menu | accepted |
| [0073](0073-formula-relation-values.md) | Formula values keep `$row` references for relation results, render as clickable chips, filter by title and remain traversable | accepted |
| [0074](0074-page-property-layout.md) | Database-wide row-page property layout with custom sections, tabs, sizes and display modes (default remains flat) | accepted |
| [0075](0075-person-address-book.md) | Person properties use a predefined, extensible People address-book database with default contact fields/options | superseded by 0076 |
| [0076](0076-remove-person-address-book.md) | Remove the Person property type and the predefined People address-book database | accepted |
| [0077](0077-page-layout-advanced.md) | Advanced page-property layouts (drag, columns/collapse, styles, linked records, copy/add) and numeric rollup formatting | accepted |
| [0078](0078-git-auto-sync.md) | Optional background Git auto-sync at 1/5/10/30/60 minute intervals, skipped when nothing changed | superseded by 0086 |
| [0079](0079-pinned-properties.md) | Pin page-layout properties above tabs across every page in a database | accepted |
| [0080](0080-summary-blocks-sparklines.md) | Formula summary blocks and sparkline SVG blocks driven by database numeric/formula columns | accepted |
| [0081](0081-button-property-block.md) | Button property and block with flow-scoped temporary variables, branching, dialogs and database/page actions | accepted |
| [0082](0082-ai-button-formula-assist.md) | Inline AI assistance in Button and Formula editors (describe flow/formula, AI fills the editor for review) | accepted |
| [0083](0083-s3-workspace-storage.md) | Workspace-level S3-compatible large-file storage with file selection, backup/on-demand modes, on-demand asset loading and usage overview | accepted |
| [0084](0084-extended-databases.md) | Throw-away extended databases bound to a source database share canonical rows, store extra columns/values under qualified keys, isolate siblings, warn on row deletion, support discard and dry-run merge | accepted |
| [0085](0085-pull-page-out-of-database.md) | Pull a database page out of its database into the sidebar or under another page, keeping content and dropping database properties with a clear warning | accepted |
| [0086](0086-local-git-versioning-and-branch-close.md) | Local-only Git versioning with 2-minute default auto-versioning, active branch indicators and Close branch (merge into main + delete) | accepted |
| [0087](0087-pull-article-from-url.md) | Power-menu Pull article from URL with independent web fetch IPC, clarity prompt, and local image materialization | accepted |
| [0088](0088-video-blocks.md) | Local video page blocks with native player, video file upload and webcam recording (WebM) | accepted |
| [0089](0089-recurring-date-calendar.md) | Optional recurring date settings (every N days/weeks/months/years) expanding occurrences in database and Overall calendars | accepted |
| [0090](0090-inline-format-shortcuts.md) | Keyboard shortcuts for inline text formatting (bold, italic, underline, strikethrough, highlight, color, clear formatting with Shift+E) with selection preserved | accepted |
| [0091](0091-no-backslash-shortcuts.md) | Never use the backslash key for keyboard shortcuts; remove the sidebar backslash alias and use Ctrl/Cmd+Shift+E for clear formatting | accepted |
| [0092](0092-table-column-summaries.md) | Database table footer column summaries (sum, average, count filled/empty/unique, most common, checkbox/date stats), per-group and filtered-visible rows | accepted |
| [0093](0093-page-pdf-export.md) | Page PDF export through the page and Super tool menus using Electron printToPDF with print-only styling | accepted |
| [0094](0094-slides-page-type.md) | Slides page type from markdown blocks split on `---`, live side-by-side slide preview and fullscreen player with overview cards | accepted |
| [0095](0095-ai-progressive-feature-guide.md) | Progressive-disclosure advanced feature playbook for the internal AI (`read_feature_guide`, compact prompt map, tool schema support) | accepted |
| [0096](0096-compact-horizontal-view-tabs.md) | Compact expandable view selector when horizontal database view tabs overflow (no wrapping; menu lists all views) | accepted |
| [0097](0097-license-and-community-health.md) | Apache-2.0 licence, attribution/NOTICE and Baseless name policy, plus GitHub community health files and templates | accepted |
| [0098](0098-slides-new-slide-and-fullscreen-overview.md) | Slides "+ New slide" button next to New block and full-screen overview with FLIP zoom out/in transitions | accepted |
| [0099](0099-slides-steps-settings-transitions-inline-db-controls.md) | Slides step breaks (`+++`), ```slide settings block (layout/background/transition), slide transitions, manual columns, read-only inline database views and hideable presenter controls | accepted |
| [0100](0100-slides-editor-accordion-and-reordering.md) | Slides editor accordion with step-break-style labeled headers, collapsible sections and whole-slide drag/button reordering | accepted |
| [0101](0101-slide-background-gradients-and-stable-steps.md) | Slide background dark/light gradient overlays and stable in-place step reveal that reserves layout space | accepted |
| [0102](0102-slide-layout-gallery-more-layouts.md) | More slide layouts (2/3 columns, media-left, full-image, quote) and a visual layout picker with live hover preview | accepted |
| [0103](0103-hide-raw-slide-settings-in-editor.md) | Hide the raw ```slide JSON settings block in the Slides editor; edit settings via the visual popover from the preview or slide accordion header | accepted |
| [0104](0104-more-slide-layouts-and-popover-fit.md) | More slide layouts (sidebar left/right, 4 columns, comparison, statement, center) and viewport-fitting scrollable settings popover | accepted |
| [0105](0105-smooth-page-writing-hot-path.md) | Smooth page-writing hot path: inline structural fast path, coalesced code highlighting/slide previews, cheaper autosave | accepted |
| [0106](0106-database-table-editing-and-large-database-performance.md) | Incremental in-place database table cell editing, chunked/auto-loading large-table rendering and capped autofit measurement | accepted |
| [0107](0107-sidebar-scroll-stability.md) | Keep sidebar scroll position stable across item clicks, refreshes and re-renders; only reveal completely off-screen rows minimally | accepted |
| [0108](0108-fuzzy-search-drawing-previews.md) | Render drawings visually in fuzzy search previews and strip drawing payloads from the search index/snippets | accepted |
| [0109](0109-resource-usage-hardening.md) | Pause hidden Git dock animations, release TOC/workspace caches, and stream asset responses with byte ranges and immutable caching | accepted |
| [0110](0110-central-media-library.md) | Central assets folder media library with reusable picker, reference tracking, orphan overview/cleanup, S3 visibility and optional Git exclusion | accepted |
| [0111](0111-math-and-graphing-calculator-blocks.md) | First-class LaTeX math blocks (bundled KaTeX MathML) and graphing-calculator y=f(x) SVG blocks with calculator window, zoom and legend | accepted |
| [0112](0112-super-tool-menu.md) | Expanded Super tool menu with fuzzy ranking/highlights, recent actions, context availability (read-only/locked/selection), focus/accessibility polish and theme breadcrumb | accepted |
| [0113](0113-super-menu-registry-and-context.md) | Super tool menu handler registry, usage-frequency ranking, alias map, selection page creation, AI fallback and page/database/workspace/view context actions | accepted |
| [0114](0114-super-menu-polish-and-workspace-restore.md) | Super tool menu polish: full page/database parity, inert/focus-trapped accessible overlay with live status, media selection actions, live max-width dialog, palette maintenance, calendar go-to and safe workspace restore from backup | accepted |
| [0115](0115-fuzzy-finder-fts-ranking-and-accessibility.md) | Fuzzy finder FTS5 search with incremental dirty-doc indexing, richer ranking/recents/favorites, highlighted snippets, search/preview caches, accessible modal dialog and create-page fallback | accepted |
| [0116](0116-block-context-move-copy-to-page.md) | Block handle context menu Move to page / Copy to page with searchable page picker, appending blocks in source order (copy leaves source untouched) | accepted |
| [0117](0117-mcp-read-expansion-and-write-tools.md) | MCP read expansion (library/media/views/stats/health/migrations) plus curated write tools gated by app-wide `mcpWritesEnabled` and workspace `allow_mcp_writes`, with destructive `confirm:true` and privacy/read-only guards | accepted |
| [0118](0118-concurrent-window-editing-safety.md) | Concurrent window editing safety: page content hashes with `save_page` `base_hash` conflict checks, draft-preserving conflict dialog, cross-window file-change auto-reload, per-window presence warnings and block-level three-way merge | accepted |
| [0119](0119-block-captions.md) | Block captions under image, video, drawing, chart and Mermaid blocks, stored as adjacent `<!-- baseless-caption: … -->` metadata markers | accepted |
| [0120](0120-id-property.md) | ID property type: per-database unique generated IDs from row id with configurable prefix/suffix affixes, backfill on add/convert and immutable cells | accepted |
| [0121](0121-workspace-home.md) | Dynamic Workspace Home space: configurable `home` in workspace.json, recent opened/edited items, upcoming database dates, workspace insights and right-click page/row pins | accepted |
| [0122](0122-slides-second-screen-presenter-view.md) | Slides second screen + presenter view: per-slide speaker notes in ```slide settings, synchronized presenter window with notes, navigation controls and small current/next slide previews | accepted |
| [0123](0123-slides-theme-animations-presenter-layout-notes.md) | Slides per-deck locked color theme with active-theme fallback, refined transitions/content choreography, presenter layout presets and rich Markdown speaker notes editable from the presenter window | accepted |
| [0124](0124-duskberth-built-in-theme.md) | Duskberth built-in general and code color scheme matching the Omarchy dark slate/amber/coastal-blue palette | accepted |
| [0125](0125-slide-transition-performance-and-picker-layer.md) | Smooth slide transitions via cloned live-slide ghosts, compositor-friendly motion and cleanup; media picker layered above slide settings | accepted |
| [0126](0126-slide-settings-popover-placement.md) | Slide settings popover placed outside the slide preview pane with resize repositioning and live slider previews | accepted |
| [0127](0127-row-model-namespace-and-shared-lookup.md) | Row-model namespace contract (reserved keys/labels, hidden-field projection) and shared label-keyed `rowValue` renderer lookup | accepted |
| [0128](0128-incremental-js-type-safety.md) | Incremental JS type safety: ambient preload/protocol declarations plus a strict `checkJs` allowlist for pure model modules | accepted |
| [0129](0129-code-size-and-module-boundaries.md) | Code-size guidelines (~200–300 line modules, ~40–50 line functions as review prompts, not hard caps), pragmatic SOLID lens, layer boundaries and incremental legacy extraction | accepted |
| [0130](0130-typed-typescript-feature-slices.md) | Renderer feature slices authored in strict TypeScript, compiled to gitignored JS via esbuild, wired into start/test/package workflows | accepted |
| [0131](0131-bulk-legacy-runtime-migration.md) | Bulk migration of the remaining app.js legacy runtime into a strict-TypeScript app-runtime slice with a temporary explicit-any boundary; app.js reduced to bootstrap/wiring | accepted |
| [0132](0132-dependency-free-electron-e2e-harness.md) | Dependency-free Electron E2E harness over CDP with isolated temp workspaces, npm test:e2e script, CI job and documented coverage map (sample workspace superseded by ADR-0152) | accepted |
| [0133](0133-opt-in-lan-web-sharing.md) | Opt-in session-scoped LAN web sharing over an explicit interface with password/session/CSRF policy, narrow share API, SSE live events and server-local audit | accepted |
| [0134](0134-atomic-page-writes-and-sqlite-busy-timeout.md) | Atomic temp+rename page writes and 5s SQLite busy timeout for concurrent-safety; cross-process advisory lock deferred | accepted |
| [0135](0135-quiz-page-type-and-live-lan-play.md) | Quiz page type authored as markdown questions, animated host presentation with theme lock, ephemeral LAN rooms, phone-first live player, scoring/timers and CC0 sounds | accepted |
| [0136](0136-ai-quiz-skill-and-check-tool.md) | Bundled AI quiz authoring guide topic and read-only `check_quiz` validation tool using the shared quiz parser | accepted |
| [0137](0137-quiz-presentation-clarity-and-celebration.md) | Quiz answer-expectation clarity, safe inline Markdown prompts, title on phone join, scoreboard-only results (superseded by ADR-0150), leader crowns, larger emojis, winner congratulations and confetti | accepted |
| [0138](0138-quiz-privacy-background-sound-and-transition.md) | Answer-only phone questions, crown removed from emoji choices, softer synthesized sounds, dimmed quiz background image and bottom auto-advance progress bar | accepted |
| [0139](0139-quiz-per-question-background-local-play.md) | Per-question quiz background overrides, Musikquiz video question and local single-player mode with clickable options and scoring | accepted |
| [0140](0140-youtube-clip-ranges-and-quiz-video-gating.md) | YouTube clip start/end controls in link blocks, Slides and quiz questions; quiz options wait for YouTube video end before unlock and timer start | accepted |
| [0141](0141-fuzzy-finder-recent-documents-first.md) | Fuzzy finder empty query defaults to most recently opened documents first (longer in-memory recent list, favorites after) | accepted |
| [0142](0142-quiz-launch-from-slides-presentation.md) | Launch a linked quiz from a slide presentation without leaving presentation mode; return to the same slide | accepted |
| [0143](0143-workspace-lan-share-sidebar-permissions.md) | Workspace-wide LAN share with sidebar web client, inherited page/database permissions, dedicated Share on LAN tab and page-menu sharing | accepted |
| [0144](0144-quiz-closest-number-questions.md) | Closest-number quiz question type (`type: "number"`) with configurable target, unit, increment step and min/max; closest guess wins, playful host/phone UI | accepted |
| [0145](0145-quiz-round-separators.md) | Quiz round separators: title-card sections between rounds, manual resume by default or timed `roundTime` auto-resume | accepted |
| [0146](0146-quiz-closest-number-format-slider-proximity.md) | Closest-number questions: number format controls (`thousands`, `decimals`), slider input style and proximity scoring option | accepted |
| [0147](0147-quiz-presenter-fit-and-number-prompt-clarity.md) | Quiz presenter container-query fit card, prompt headline/paragraph split in payloads, short number wording, `skip-wait` command and all-emoji phone picker | accepted |
| [0148](0148-quiz-passcode-only-and-host-join-emoji.md) | Quiz join asks only for the room passcode (no workspace sharing password) and the host lobby adds a Join as a player flow using the page-icon emoji picker | accepted |
| [0149](0149-quiz-question-type-intro-transition.md) | Question-type intro transition: `quiz_intro_animate` page setting, room `introUntil` cue + `question.kind`, animated Single/Multiple/Closest-number card on host and phones | accepted |
| [0150](0150-quiz-presentation-polish-lobby-summary-podium.md) | Quiz polish: two-column Present lobby (big title, join info + roster left, QR right), phone single emoji button + picker sheet, question answer-distribution summary, podium celebration (3rd/2nd/winner then rest), number stepper/slider fixes | accepted |
| [0151](0151-quiz-preview-panel-settings-dialogs-test-mode.md) | Quiz editing: preview-only side panel with quiz/question/round settings dialogs, test mode with simulated players, and the ordering + date question types | accepted |
| [0152](0152-committed-dev-workspace-showcase.md) | Committed generated `dev-workspace/` ("Baseless Dev") showcase covering the whole feature set; drift test + E2E sample workspace replace the uncommitted `samples/acme` | accepted |
| [0153](0153-mcp-shared-feature-guide.md) | Share the AI feature playbook (skills) with MCP: generated `core/src/ai_feature_guide.json` + read-only `read_feature_guide` MCP tool, quiz instructions and tool descriptions | accepted |
| [0154](0154-quiz-memory-questions.md) | Memory quiz question type (`type: "memory"`): show content for `showTime` seconds (host + phones), then ask any question type via `askType`; two `???` delimiters; host `skip-show` | accepted |
| [0155](0155-quiz-round-continue-vote.md) | Players vote to continue a quiz round card ("Ready to continue"); auto-continues when everyone in the room is ready; page setting `quiz_round_vote` (default on) | accepted |
| [0156](0156-ai-multimodal-images-and-capabilities.md) | AI assistant image attachments (attach/paste/drop/page images), provider image parts, model capability table and prompt/UI hints (vision vs text-only vs unknown) | accepted |
| [0157](0157-ai-internet-images-with-permission.md) | Assistant downloads internet images via `web_image` with per-image confirmation (allow-once / allow-site-per-chat), `set_cover` tool, injection into pages/covers/slides/quizzes; inline remote images also ask | accepted |
| [0158](0158-diagnostics-logs.md) | Warning/error-only diagnostics logs (NDJSON, 30-day retention) with hidden Settings → Application viewer, GitHub issue drafting, and AI `read_logs` tool | accepted |
| [0159](0159-markdown-columns-boxes-containers.md) | Markdown containers for slides/pages: `::: box [variant] [title]` cards, weighted `::: column N` widths, nested boxes/columns; slide + editor rendering | accepted |
| [0160](0160-marketing-site-github-pages.md) | Marketing site sources in `web/`, generated end-user guides, live download section from GitHub Releases, GitHub Pages autopublish workflow | accepted |
| [0161](0161-quiz-date-wheel-picker-and-single-auto-submit.md) | Quiz date questions use an animated calendar scroll-wheel picker with a live readout; single-answer questions auto-submit on pick (phone, host, room) | accepted |
| [0162](0162-linux-window-controls-side.md) | Configurable side (left/right) for the custom top bar window controls on Linux | accepted |
| [0163](0163-box-editor-controls-and-paste-containers.md) | Editor **Box ▸** menu (wrap/unwrap, variants, title) via `box-model.js`; markdown paste keeps `:::` container metadata; Cards grouping rule documented | accepted |
| [0164](0164-slide-syntax-help-popover.md) | Slide preview header **?** button opens a slide syntax help popover (dividers, steps, boxes, columns, nesting, Cards rule, example) from `slide-help-model.js` | accepted |
| [0165](0165-typed-container-markdown-in-editor.md) | Typed `::: box` / `::: columns` lines in the editor convert into containers at the closing `:::` line; wrapping a list item boxes the whole list; help popover is wide + two columns | accepted |
| [0166](0166-container-rows-use-real-blocks.md) | Column cells and boxes render from the real block objects (edits persist, `+`/Enter keep the block in the container, no merges across cells); preview stays on the right slide | accepted |
| [0167](0167-deepseek-flash-default-and-vision-capability.md) | DeepSeek default model becomes vision-capable `deepseek-flash`; capability table adds `*flash*` vision, `deepseek-v4-pro` and retired aliases text-only, other DeepSeek names unknown; user override `imageSupport` (auto/yes/no) in Settings → AI | accepted |
| [0168](0168-quiz-date-wheel-precision-and-ordering-drag-handles.md) | Quiz date wheels match the question precision (one century/decade wheel, grid-aligned ranges, `datePickerPick` keeps the rest of the pick); ordering uses ☰ drag handles + drag-and-drop instead of ↑/↓ buttons | accepted |
| [0169](0169-window-controls-styles.md) | Window controls look chooser (Baseless/Windows/GNOME/KDE/macOS) with per-side button order; left placement puts controls first, brand at the far right and aligns a bar panel with the sidebar | accepted |
