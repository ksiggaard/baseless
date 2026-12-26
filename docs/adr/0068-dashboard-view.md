# ADR-0068: Database Dashboard view layout with live dynamic widgets

- **Status:** accepted
- **Date:** 2026-12-26
- **Deciders:** Kasper (project owner)
- **Extends:** ADR-0017 (saved views), ADR-0018 (board layout pattern), ADR-0060 (calendar layout pattern), ADR-0067 (chart model/renderer)

## Context

Databases already support Table, List, Board and Calendar view layouts and
chart blocks on pages. A Dashboard layout is requested: a responsive grid of
live charts and single-value metrics computed from the owning database's rows,
with saved dashboards on views (and All pages) inheriting view filters, tabs,
locking and inline database support.

Baseless databases are dynamic — columns are added, renamed, retyped and
deleted; rows change; workspaces replay from the op-log. A dashboard must
therefore store only semantic bindings (column keys, aggregation/type ids,
filter trees), never labels, field types, computed values or cached rows, and
must resolve every widget against the live `column_defs` and rows on each
render.

## Decision

- **Layout and storage.** `VIEW_LAYOUTS = ["table", "list", "board",
  "calendar", "dashboard"]` (error strings
  `unknown view layout '<x>' (expected table|list|board|calendar|dashboard)` /
  `unknown layout ...`). A dashboard config is stored on saved views in
  `query_json.ast.dashboard` (`upsert_view` accepts/returns `dashboard`;
  `views` and `table.views` include it) and on the database for All pages in
  `tables.dashboard_json` (`set_view_options` accepts `dashboard`; the
  disposable SQLite index gets the `dashboard_json` column in the `db::open`
  ensure pass). `dashboard: null` clears, absent keeps, object replaces.
  `table` returns `dashboard`: the selected view's own config when a view is
  active (never another view's or the database's), else the database's
  All-pages config. Switching layout preserves the config; no new protocol
  commands and no workspace migration are needed (older clients ignore the
  optional JSON field; the SQLite column is disposable).
- **Config shape.** `{ v: 1, columns?: 2|3|4, widgets: Widget[] }` (max 64
  widgets, order preserved). Common widget fields: `id` (`W-<8 hex>`, unique),
  `kind` (`chart` | `metric`; unknown future kinds preserved), optional
  `title`, `span` (`1..4` or `"full"`), optional `filter` (existing filter
  tree, ANDed with the view's filter for that widget). Chart widgets reuse the
  chart block fields (`type`, `x`, `y`, `value2`, `size`, `aggregation`,
  `groupBy`, `palette`, `legend`, `legendPosition`, `stacked`) minus
  `tableId`/separate title; metrics have `aggregation` and `field` (required
  except for `count`). New dashboard charts default palette `theme`. Widgets
  never store `tableId`: they always bind to their owning database.
- **Core validation.** `validate_dashboard_config` is structural and
  forward-compatible: object; `columns` integer 2–4 when present; `widgets`
  array of objects ≤64; non-empty string `kind`; unique non-empty string `id`
  when present; string `title`; `span` integer 1–4 or `"full"`; `filter`
  validated by `filters::validate_filter`; chart string/boolean field types
  and metric string fields type-checked when present. Chart enums
  (type/aggregation/palette) are **not** enum-validated in core (renderer
  normalizes unknown values like chart blocks), incomplete widgets are allowed
  (rendered as needs-setup), and unknown widget kinds/keys are preserved.
- **Projection and complete data.** When a view has `visible_columns`,
  `table` adds keys referenced by its dashboard config (chart
  `x/y/value2/size/groupBy`, metric `field`, and recursively every widget
  filter rule field) to the projection, matching board/calendar/list
  exceptions. `table` accepts `ignore_row_limit: true`: the database
  `row_limit` is ignored for that call (explicit positive `limit` still
  applies; response `row_limit` still reports the setting) so dashboard
  summaries cover the full filtered result; the renderer loads the dashboard
  layout this way (and inline databases already fetch `raw: true`).
- **Pure model (`electron/renderer/dashboard-model.js`).**
  `DASHBOARD_WIDGET_KINDS`, `DASHBOARD_MAX_WIDGETS`,
  `defaultDashboardConfig`/`normalizeDashboardConfig`/`parseDashboardConfig`/
  `serializeDashboardConfig`, widget operations
  (`createChartWidget`, `createMetricWidget`, `updateDashboardWidget`,
  `removeDashboardWidget`, `moveDashboardWidget`, `duplicateDashboardWidget`,
  `generateWidgetId`), `resolveWidgetSpan`, `formatMetricValue`,
  `resolveDashboardWidgets(config, table)` and
  `suggestDashboardWidgets(table)`. Normalization is tolerant: clamps
  columns/spans, slices to 64, assigns missing/duplicate widget ids, preserves
  unknown kinds/keys, normalizes non-empty filters (empty → null), defaults
  invalid metric aggregation to `count` and invalid chart fields via
  `normalizeChartConfig`.
- **Dynamic drift rules.** Resolution never mutates the stored config.
  - Label rename: seamless (binding by key; live labels appear in subtitles,
    axes, tooltips).
  - Optional chart role deleted (`groupBy`, `value2`, `size`, `y` on count
    charts): drops the role from rendering and records a warning; chart still
    renders. Missing `x` falls back to the title column like chart blocks when
    one exists.
  - Required field deleted (chart `x`/`y`, bubble `size`, metric `field` for
    non-count): status `needs-attention` with `missing: [{role, key}]` and a
    message; the card offers Configure and recovers automatically if the key
    returns.
  - Incomplete config (no category/value/size, missing metric field):
    `needs-setup`.
  - Field type changed / non-numeric values: metric shows `—` with “No numeric
    values” / “No rows match this view” status `empty`; charts use existing
    `buildChartData` behaviour/messages (`empty` or `needs-setup`).
  - Filter rules on missing fields are inert via the existing filter model.
  - Unknown widget kinds: preserved untouched, status `unsupported`.
  - Empty result: charts status `empty` with the chart model message; count
    metric shows `0`, non-count shows `—`.
  - Chart widgets call `buildChartData({ ...widget, tableId: table.id,
    title: "" }, table)` and reuse `renderChartSvg`, tooltips, series
    highlight and drag-to-zoom via the existing chart host helpers; zoom state
    is per widget and resets on config change/reload. Chart cards also expose
    a **View larger** expand button (always available, including locked/read-
    only dashboards) that opens `openDashboardChartModal`: a large modal panel
    re-mounting the same resolved chart host with tooltips and drag-to-zoom;
    Escape, backdrop click or the close button dismisses it. Metric formatting is
    locale-grouped with up to 2 decimals (integers plain). All widgets share
    the one database table load; no per-widget requests.
  - `suggestDashboardWidgets` derives a starter set live from the schema
    (row count, sum of first numeric column, count-by first select column,
    sum-by chart when both exist) and only inserts editable widgets when the
    user chooses Add suggested widgets.
- **Renderer UI.** Dashboard is a first-class view layout in the View popover
  and New-view dialog (icon `dashboard`). The renderer builds a responsive
  `.db-dashboard` grid using `--dashboard-cols` (2–4; collapses on narrower
  widths), `.dashboard-widget` cards with span classes (`dashboard-span-1..4`,
  `dashboard-span-full`), metric cards and chart cards. Empty state offers Add
  chart / Add metric / Add suggested widgets. **Edit dashboard** toggles add
  tiles and per-card Configure / Move earlier / Move later / Duplicate /
  Remove actions, plus columns selector; edits save the whole `dashboard`
  config via `upsert_view` on the active view or `set_view_options` on the
  database (inline databases use the page-local config paths). Widget dialog
  reuses chart settings minus the database picker for charts; metrics get a
  compact aggregation/field/filter/span dialog. Pickers use live
  `column_defs` and surface missing bound keys for repair. Locked/read-only
  databases render widgets (tooltips/zoom remain read-only interactions) but
  hide edit controls; core rejects writes.
- **Docs and tests.** Guide `03-databases.md` documents the Dashboard layout,
  widgets, dynamic missing-field behaviour and editing; `07-commands.md`
  documents the `dashboard` config, `table.dashboard` and `ignore_row_limit`.
  `core/tests/dashboard_views.rs` pins view/all-pages round-trip, config
  validation, locking, projection and `ignore_row_limit`; fresh replay.
  `test/dashboard-view.test.ts` pins config normalization, widget ops, every
  drift rule, chart reuse, metric formatting, suggestions, inline database
  support, renderer/CSS/guide/ADR wiring.

## Consequences

- Positive: dashboards are ordinary saved views/database configs that inherit
  filters, tabs, locking and inline support; widgets are live, rename-safe and
  resilient to schema drift; chart engine/tooltips/zoom and filters are
  reused; no new dependency, command or migration.
- Negative / costs: one table payload per dashboard (ignoring row_limit), so
  huge unfiltered databases ship all rows to the renderer; widget configs are
  not rewritten automatically (missing fields need Configure); widgets bind
  only to their owning database (no cross-database dashboards); charts are
  recomputed on render without background refresh.
- Invariants: stored config contains no computed values/labels/types; resolver
  is pure; missing required fields never silently render as 0; unknown kinds
  and config keys survive normalization and core validation.

## Alternatives considered

- **Page-level dashboard block with mixed databases:** deferred; useful later
  for cross-database overviews but the database layout keeps one view filter,
  one row set and one load simple.
- **Persist computed widget values/series:** rejected — stale on every row or
  schema change and violates derived-data/op-log rules.
- **Bind widgets by label or index:** rejected — renames/reorders would
  corrupt charts.
- **Auto-delete widgets with missing fields:** rejected — transient schema
  edits would destroy layout; an explicit needs-attention card is recoverable.
- **Enum-validate chart options/widget kinds in core:** rejected — duplicates
  renderer knowledge and makes older clients reject newer configs.
- **One `table` request per widget / `raw: true` dashboard data:** rejected —
  shared filtered view load plus `ignore_row_limit` is faster, consistent and
  keeps view filters applied.
