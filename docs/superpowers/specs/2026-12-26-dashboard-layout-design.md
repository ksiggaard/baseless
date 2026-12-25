# Database Dashboard layout — Design

**Date:** 2026-12-26
**Size:** project (core layout/config validation + projection + row-limit option, pure renderer dashboard model, dashboard grid + widget editor, chart reuse, guide, ADR-0068)
**Deciders:** Kasper (project owner), implementation agent

## Intent

Add **Dashboard** as a fifth database view layout (`table`, `list`, `board`,
`calendar`, `dashboard`). A dashboard view shows a responsive grid of live
widgets — charts and single-value metrics — computed from the rows of the
database it belongs to. Saved dashboards live on saved views (and on the
database for the All pages tab), just like Board and Calendar layouts, so they
inherit the view's filter, tabs, icon, open mode, locking rules and inline
database support.

The defining constraint is that Baseless databases are **dynamic**: columns
are added, renamed, retyped and deleted; rows change; views are filtered and
switched; workspaces are replayed from an op-log. A dashboard must therefore
describe *what to compute*, never *computed results* or fragile copies of the
schema. Every render resolves widget bindings against the live
`column_defs` and live rows, degrades safely when the schema drifts, and never
writes derived data into the op-log.

## What exists today

- `VIEW_LAYOUTS = ["table", "list", "board", "calendar"]` in
  `core/src/create.rs`; view layouts and their per-layout configs
  (`list_items`, `board`, `calendar`) live in `views.query_json.ast.*` for
  saved views and in `tables.*_json` for All pages (`set_view_options`).
  `table` returns the active/selected view's layout and config (or the
  database's for All pages); `views` lists each view's layout and config.
- `core/src/protocol.rs` widens the projection when a view has
  `visible_columns` so keys referenced by the active layout (board properties,
  calendar dates/properties, list items) are still returned even if hidden in
  the table grid.
- Database rows are loaded from `table` with the active view's filter, sort,
  grouping and the database `row_limit` applied server-side. `raw: true` skips
  the view and row limit; explicit `limit`/`offset` page the result.
- Chart blocks (`chart-model.js`, `chart-svg.js`, ADR-0067) already provide a
  pure config normalizer, `buildChartData(config, table)` (filter, aggregation,
  grouping, mixed and XY/bubble datasets), `aggregateChartValues` and a
  theme-aware SVG renderer with styled hover tooltips and drag-to-zoom.
  Chart blocks are page fenced blocks and fetch their table themselves.
- Column keys are stable identifiers; labels are renamed independently.
  Filter trees already treat rules on missing fields as inert, and
  `chart-model.js` treats unknown config values tolerantly (falling back to
  defaults). Board/calendar configs use lazy validation patterns in
  `core/src/create.rs`.

## Decisions

### 1. Layout ownership and persistence

- `VIEW_LAYOUTS = ["table", "list", "board", "calendar", "dashboard"]`.
  Error strings become `unknown view layout '<x>' (expected table|list|board|calendar|dashboard)`
  and `unknown layout '<x>' (...)` in `upsert_view` and `set_view_options`.
- A dashboard config is stored:
  - on a saved view in `views.query_json.ast.dashboard` (`upsert_view`
    accepts `dashboard` and returns it; `views` and `table.views` include it);
  - on the database for the All pages tab in `tables.dashboard_json`
    (`set_view_options` accepts `dashboard` as `kind: "database"`; the
    disposable SQLite index gets a `dashboard_json TEXT` column in the
    `db::open` ensure pass, with the same replay/upsert handling as
    `calendar_json`).
- `dashboard: null` clears the config, an absent key keeps it, an object
  replaces it — identical to `board`/`calendar`.
- `table` returns `dashboard`: the selected view's own config when a view is
  active (never another view's or the database's), else the database's
  All-pages config. `table.layout` may be `"dashboard"`; the `views` command
  reports the layout and config as it does for board/calendar.
- Switching a view's layout to/from Dashboard never deletes the dashboard
  config (so switching back restores widgets). Deleting a saved view deletes
  its config with the view. Reserved name conflicts (`All` etc.) unchanged.
- Inline databases accept `layout: "dashboard"` and `dashboard` config in
  their page-local views/database config exactly like board/calendar.
- No new protocol commands and no workspace migration: the config is an
  optional object in the existing view AST / table op fields (older clients
  ignore it), and the SQLite column is part of the disposable index.
- **Scope is one database per dashboard.** Widgets do not carry a `tableId`;
  they are always bound to the database that owns the view. Cross-database
  dashboards and page-level dashboard blocks are deferred (see Non-goals).

### 2. Config shape (stored, structured, JSON-safe)

```json
{
  "v": 1,
  "columns": 3,
  "widgets": [
    {
      "id": "W-3f9a1c2d",
      "kind": "metric",
      "title": "Total budget",
      "aggregation": "sum",
      "field": "budget",
      "filter": null,
      "span": 1
    },
    {
      "id": "W-7b2e4f10",
      "kind": "chart",
      "title": "Budget by status",
      "type": "stacked",
      "x": "status",
      "y": "budget",
      "aggregation": "sum",
      "groupBy": "owner",
      "filter": { "combinator": "and", "children": [] },
      "palette": "theme",
      "legend": true,
      "legendPosition": "bottom",
      "stacked": true,
      "span": 2
    }
  ]
}
```

- `dashboard`: object; `v` defaults to 1; `columns` is `2 | 3 | 4` (default 3)
  and controls the desktop grid column count; `widgets` is an ordered array
  (max 64; order is display order; absent/empty renders the empty state).
- Common widget fields:
  - `id`: non-empty string, unique within the dashboard (`W-<8 hex>` generated
    by the renderer when adding a widget).
  - `kind`: non-empty string. Known kinds are `"chart"` and `"metric"`;
    **unknown kinds are accepted and preserved** (see §3/§6) so a newer
    workspace does not lose widgets on an older client.
  - `title`: optional heading. For chart widgets this is the card heading
    (and is passed as the chart title only when rendered standalone; the SVG
    title is suppressed inside the card to avoid duplication).
  - `span`: `1..4` or `"full"`; defaults to 1 for metric and 2 for chart;
    clamped to `columns` at render time. Reserved for future responsive
    layouts; stored per widget.
  - `filter`: optional filter group tree (same shape/validation as saved-view
    filters). It is **ANDed with the view's filter** for that widget; an empty
    filter is equivalent to none.
- **Chart widget** (`kind: "chart"`) uses the same fields and semantics as a
  chart block config minus `tableId` and the separate title:
  `type` (bar, line, stacked, pie, donut, radar, scatter, bubble, mixed),
  `x`, `y`, `value2`, `size`, `aggregation` (sum, avg, median, count, min,
  max), `groupBy`, `palette`, `legend`, `legendPosition`, `stacked`. Missing
  fields normalize exactly like `normalizeChartConfig`; new dashboards default
  to `type: "bar"`, `aggregation: "sum"`, `palette: "theme"`,
  `legend: true`, `legendPosition: "bottom"`.
- **Metric widget** (`kind: "metric"`):
  - `aggregation`: one of the six chart aggregations;
    `count` needs no `field` and counts the widget's filtered rows.
  - `field`: column key; required for every aggregation except `count`.
  - The displayed value is computed live; the subtitle is derived live from
    the schema and aggregation (`Sum of Budget`, `Average of Score`,
    `Count of rows`, adding `" · N rows"` where useful). There is no stored
    label, unit or field type.
- Only semantic bindings are stored: column **keys**, aggregation/type ids
  and filter rules. No labels, field types, row counts, computed values or
  cached table responses are stored anywhere in the config.

### 3. Dynamic binding and drift rules

Every render passes the dashboard config plus the current `table` response
(`column_defs` + rows) to a pure resolver. The resolver recomputes everything
and never mutates the stored config. The rules are the contract that makes
dashboards fit a changing database:

| Change in the database | Dashboard behaviour |
| --- | --- |
| Column label renamed | Seamless — binding is by key; widget headings/subtitles/axes/tooltips use the live label. |
| Column added | Immediately offered in widget pickers and in schema suggestions; existing widgets unchanged. |
| Optional chart role deleted (`groupBy`, `value2`, `size`) | Role is dropped for rendering; the chart still renders from the remaining required roles. A small hint in the card header or editor notes the missing optional property; the config is not rewritten. |
| Required field deleted (chart `x`/`y` where required by type, metric `field` for non-count, bubble `size`) | Card renders a **Needs attention** state naming the missing field(s) (key + last-known? key only, since labels are not stored) with a **Configure** button. The config keeps the key; if a column with that key is restored the widget recovers automatically. Never silently renders as zero or vanishes. |
| Field type changed (number → text/select, etc.) | No config rewrite. Numeric aggregations simply find no numeric values (`—`/“No numeric values”); count/category rendering keeps working. The card shows the existing `buildChartData` error/empty message and offers Configure. |
| Widget filter references a deleted field | Existing filter semantics: rule is inert; if the group becomes empty it matches all rows. |
| Chart `type`/`aggregation`/`palette` value unknown to this build | Chart normalizer falls back to its defaults, matching chart blocks. |
| Unknown widget `kind` (written by a newer version) | Preserved untouched; rendered as an **Unsupported widget** card with its title/kind, no computed output. Not removed on save. |
| Rows added/edited/deleted, view filter changed, workspace reload | All widgets recompute from the current rows. No dashboard-local snapshot or memoization survives a reload. |

Additional resolution rules:

- **Chart widgets** build their chart config as
  `{ ...widgetChartFields, tableId: table.id, title: "" }` and call the
  existing `buildChartData` / `renderChartSvg`. Missing roles are classified
  before/around `buildChartData` so the card can distinguish:
  - `needs-setup` — config incomplete (e.g. no category/value chosen yet),
  - `needs-attention` — required column key absent from `column_defs`,
  - `empty` — fields resolve but no rows/numeric points match (e.g. view
    filter excludes everything, or all values are non-numeric),
  - `ok` — chart data built.
  Existing chart behaviours are kept, including the title-column fallback for
  a missing `x` in category charts.
- **Metric widgets** count all rows after the widget filter for `count`;
  other aggregations apply `aggregateChartValues` to the widget-filtered
  rows' value for `field`. Non-numeric/missing values are skipped like chart
  aggregations; if no numeric values remain the value is `—` with a hint.
  Count over zero rows shows `0`. A missing required `field` is
  `needs-attention`, not `0`/`—`.
- **Data completeness:** dashboard summaries must not be silently wrong
  because of a row limit. The database page loads the dashboard layout via
  `table` with the new `ignore_row_limit: true` argument (§6), so widgets
  aggregate the full filtered result set while the table/list/board/calendar
  layouts keep paging as before. The dashboard does not show a “Load more”
  footer; `ignore_row_limit` only affects the returned rows, never the
  persisted `row_limit` setting.
- **One data load, many widgets:** all widgets share the single table
  response for the database page and are computed in the renderer. Widget
  filters are applied locally per widget with the existing pure filter model.
  No per-widget `table` request is made.
- **Freshness:** rendering happens on the normal database reload paths
  (entering the view, row/cell edits, view/filter changes, workspace reload).
  Like chart blocks, there is no polling; external workspace changes appear
  on reload.

### 4. Pure model and renderer reuse

New pure module `electron/renderer/dashboard-model.js` (types in a matching
`.d.ts`, unit-tested without DOM):

- `DASHBOARD_WIDGET_KINDS = ["chart", "metric"]`,
  `DASHBOARD_MAX_WIDGETS = 64`.
- `defaultDashboardConfig(patch?)`,
  `normalizeDashboardConfig(raw)` (tolerant: unknown keys preserved,
  unknown kinds preserved, columns/span clamped, widget order kept, filters
  normalized with `normalizeFilter`; empty filters become `null`),
  `parseDashboardConfig(text)` / `serializeDashboardConfig(config)` (useful
  for AI/protocol helpers even though saved previews use objects).
- Widget operations: `createChartWidget(patch)`, `createMetricWidget(patch)`,
  `updateDashboardWidget(config, id, patch)`, `removeDashboardWidget`,
  `moveDashboardWidget(config, id, delta)`, `duplicateDashboardWidget`,
  `generateWidgetId(existingIds)`.
- `resolveDashboardWidgets(config, table, opts)` → ordered array of
  `{ widget, status: "ok"|"empty"|"needs-setup"|"needs-attention"|"unsupported",
  missing: [{ role, key }], message?, chart? }` where `chart` is
  `{ model, svgInput }`-ready data (the renderer calls `renderChartSvg`) and
  metric resolution yields `{ value, display, subtitle, hint }`. The resolver
  is pure and takes the theme/colors separately so tests can pin it.
- `suggestDashboardWidgets(table)` derives a starter set from the **current**
  schema (never persisted automatically): always a row-count metric; a sum
  metric for the first numeric column if one exists; a count-by-bar chart for
  the first select/status-like column if one exists; optionally a sum-by-chart
  using the first numeric and first select columns. Suggestions only reference
  keys that exist now and are inserted as ordinary editable widgets when the
  user chooses **Add suggested widgets**.
- Metric number formatting helper: locale grouping with up to 2 decimals,
  trailing zeros trimmed, integers without decimals; `—` for empty non-count.
- Chart rendering reuses `chart-model.js` / `chart-svg.js` and
  `chartPaletteColors` with the active graph theme; no chart model forks and
  no new dependency. Chart widgets get the same tooltips, series highlight
  and drag-to-zoom controls as chart blocks by reusing the host-paint /
  interactivity helpers (generalized from `paintChartHost` /
  `installChartInteractivity` so the state lives on the widget host). Zoom
  state is per widget and resets when that widget's config changes or the
  page reloads.

### 5. Renderer UI

- **View chrome:** View layout picker and new-view dialog list **Dashboard**
  (default icon `dashboard`); `normalizeViewLayout` accepts `"dashboard"`.
  Changing layout keeps existing config. The View popover gains a
  **Dashboard layout** section with the widget count and actions (**Edit
  dashboard**, **Add widget**, configure columns 2/3/4). Saved views persist
  via `upsert_view`; All pages via `set_view_options` on the database. The
  layout switch uses the same disabled/locked rules as Board/Calendar.
- **Grid:** `.db-dashboard` is a responsive CSS grid using
  `--dashboard-cols` (default 3) with cards
  `.dashboard-widget.dashboard-span-1..4` / `dashboard-span-full`. It
  collapses to 2 columns below ~900px and 1 column below ~600px (spans clamp).
  Cards have a header (title, subtle kind/status, action buttons) and body;
  charts render responsive SVG (max-height agreeable with the page),
  metrics show a large tabular-nums value with a muted derived subtitle.
  Cards use `--panel`, `--line`, `--muted`, `--accent` theme tokens so every
  theme works.
- **Empty state:** no widgets renders guidance plus **Add chart**, **Add
  metric** and **Add suggested widgets** actions. Nothing is written until
  the user adds a widget.
- **Edit mode:** **Edit dashboard** toggles edit controls (also entered when
  adding the first widget, and available from the View popover): an add tile
  (+ Chart / + Metric), and per-card actions **Configure**, **Move earlier**
  / **Move later** (reorder), **Duplicate**, **Remove** and a column-count
  selector in the toolbar. Remove applies immediately to the config and is
  persisted with the dashboard update (no confirmation dialog or undo stack
  in v1; a failed save leaves the previous config intact in the workspace).
  Only one reorder approach is needed in v1 (buttons); drag reorder can be
  added later without changing the stored order model.
- **Widget editor dialog:** reuses the existing chart settings dialog for
  chart widgets with the database picker removed (the database is fixed to
  the owning database) and adds Title, Span and the existing filter builder.
  Metric widgets get a compact dialog: title, aggregation, field (hidden for
  count), filter builder, span. Pickers list live `column_defs`; any
  currently-missing referenced key is shown as a disabled “missing” option
  with a clear-field button so the user can repair the bindings. Saving
  updates the whole `dashboard` object through the view/database save path,
  rerenders optimistically, and shows a toast (reloading on failure).
- **Locked/read-only:** the dashboard renders widgets normally (including
  hover tooltips and drag zoom, both read-only), but all edit/add/remove
  controls are hidden and persist calls are disabled — matching other
  layouts; the core rejects view/database writes on locked/read-only targets
  as it already does.
- **Inline databases:** the dashboard layout renders inside inline database
  blocks and in the full page opened from them, saving to the page-local
  view/database config through the existing inline paths.

### 6. Core and protocol specifics

- `core/src/create.rs`:
  - `VIEW_LAYOUTS` gains `"dashboard"`; `upsert_view` and `set_view_options`
    accept `dashboard` (same null/absent handling as board/calendar), include
    it in `query.ast`, store it in the session/write op and return it.
  - `validate_dashboard_config(v)` (structural, forward-compatible):
    - must be an object;
    - `columns`, if present/non-null, must be an integer 2–4;
    - `widgets`, if present/non-null, must be an array of objects (max 64);
    - each widget must be an object with a non-empty string `kind`; `id`, if
      present, must be a non-empty string and unique across widgets; `title`
      string; `span` integer 1–4 or `"full"`; `filter` validated with
      `crate::filters::validate_filter`;
    - for `kind: "chart"`, known keys are type-checked (strings for
      `type/x/y/value2/size/groupBy/aggregation/palette/legendPosition`;
      booleans for `legend`/`stacked`) but enum values (chart type,
      aggregation, palette) are **not** rejected so future chart types do not
      need a core change — the renderer normalizes unknown values exactly as
      chart blocks do;
    - for `kind: "metric"`, `aggregation` is a string and `field` a string;
    - **unknown widget kinds and unknown keys are accepted and preserved**;
    - missing/incomplete widget fields are allowed (renderer shows
      `needs-setup`), keeping partial drafts and forward compatibility safe.
  - `table_view` / `db.rs` carry `dashboard_json` for All pages; view AST
    `dashboard` round-trips through `list_views`, upsert ops, replay and
    compaction unchanged.
- `core/src/protocol.rs`:
  - `table` returns `dashboard` config (selected view's own, else database's
    for All rows) and accepts `layout: "dashboard"`.
  - When a view (or database All-pages view) has `visible_columns`, the
    projection adds keys referenced by `dashboard`:
    - chart: `x`, `y`, `value2`, `size`, `groupBy`;
    - metric: `field`;
    - recursively, every field referenced by widget `filter` rules.
    These are added even if hidden in the table grid, matching the
    board/calendar/list projection exceptions.
  - `table` accepts `ignore_row_limit: true`: the database `row_limit` is not
    applied to the effective limit for that call (an explicit positive
    `limit` still applies; `raw: true` semantics unchanged). `row_limit` in
    the response still reports the configured database setting, and
    `loaded`/`has_more` reflect the returned rows. The renderer passes this
    when the active layout is `dashboard`.
- Locked database / locked row / read-only workspace handling is inherited
  from the existing mutation gate and lock checks; no new mutation commands.

### 7. Documentation, samples and tests

- `docs/guide/docs/03-databases.md`: document Dashboard in the view layouts
  section, the grid/edit flow, widget types, per-view widget filters, dynamic
  field behaviour (missing-field cards), schema suggestions and locked/read-only
  rendering. Update `02-pages.md` (inline database layout list) and
  `07-commands.md` (`upsert_view`/`set_view_options` `dashboard`, `table`
  response `dashboard`, `ignore_row_limit`). Add ADR-0068 and index it in
  `docs/adr/README.md`.
- Sample workspace (`samples/acme` data is not committed): optional manual
  demo view can be created when verifying the running app.
- Rust tests: new `core/tests/dashboard_views.rs` pinning view layout/config
  round-trip, `validate_dashboard_config` (accept/reject matrix, unknown
  kind preserved, filters), null/absent semantics, All-pages vs view config
  isolation, projection of hidden widget fields and filter fields,
  `ignore_row_limit`, lock/readonly rejection, and fresh replay/compaction.
- TS tests: new `test/dashboard-view.test.ts` pinning config normalization and
  widget ops, every dynamic drift rule (label rename, optional/required
  deletion, type change, inert filter, unknown kind, empty states),
  chart reuses `buildChartData` for every type and metric aggregation,
  suggestions from schema, chart SVG/tooltip/zoom reuse, renderer wiring
  tokens, view popover/edit mode, inline support, CSS, guide and ADR
  references. Existing chart/calendar/board tests stay green.
- Verification: `npm run test:ts`, `npm run typecheck`,
  `~/.cargo/bin/cargo test --manifest-path core/Cargo.toml`, `node --check
  electron/renderer/app.js`, and running the app on `samples/acme`.

## Non-goals

- Cross-database dashboards or page-level dashboard blocks (widgets always
  target their own database in v1).
- Stored aggregates, snapshots, background refresh or polling.
- Custom formulas/expressions as widget config (formula properties remain
  available as regular columns).
- Additional widget kinds (tables, lists, text, quick filters/drill-down
  actions) beyond chart and metric — `kind` is extensible for later work.
- Freeform canvas positioning or drag-resizing; the layout is a responsive
  ordered grid with a span per widget.
- Widget click-through filtering of other views, export to image/PDF.

## Alternatives considered

- **Only page chart blocks (existing):** rejected as the dashboard answer —
  charts would not inherit database view filters/tabs/permissions, would need
  per-block table fetches, and pages would have to be hand-authored rather
  than being a database layout.
- **Page-level dashboard block with mixed-database chart blocks:** deferred;
  useful later for cross-database overviews, but the database layout keeps
  semantics (one table, one view filter, one load) simple and dynamic.
- **Persist computed metrics/chart series in the workspace/op-log:** rejected
  — derived data goes stale on every row/schema change and violates the
  derived-data rule (ADR-0001/0005).
- **Bind widgets by column label or positional index:** rejected — renames
  and reordering would silently corrupt charts; stable column keys plus
  live label lookup is the only rename-safe binding.
- **Auto-delete widgets whose field disappears:** rejected — a transient
  schema change would destroy user layout; a visible needs-attention card
  with Configure is recoverable and honest.
- **Core enum-validate all chart options and widget kinds:** rejected —
  duplicating chart options in Rust would force core changes for every new
  chart type and make older clients drop newer configs; structural validation
  plus renderer normalization/preservation is the forward-compatible split.
- **One `table` request per widget:** rejected — N fetches for one dashboard;
  one shared view load plus existing pure chart/filter/aggregate helpers is
  simpler, faster and keeps every widget on the same row snapshot.
- **Use `raw: true` for dashboard data:** rejected — it bypasses the view's
  filter; instead the active view is applied server-side and
  `ignore_row_limit` guarantees complete aggregates without changing the
  persisted row-limit setting.

## Implementation slices

1. **Core:** add layout/config validation/storage, `dashboard_json`, `table`
   return/projection/`ignore_row_limit`, Rust tests.
2. **Pure model:** `dashboard-model.js` + `.d.ts`, normalization, widget
   operations, resolver/drift classification, metrics, suggestions, TS tests.
3. **Render:** dashboard grid/CSS, chart + metric cards, dynamic/empty/
   needs-attention/unsupported states, reuse chart tooltips/zoom, wire into
   database view dispatch and inline databases.
4. **Editor:** View popover Dashboard section, edit mode, add/configure/
   duplicate/move/remove widgets, persistence via `upsert_view` /
   `set_view_options`, locked/read-only handling.
5. **Docs + verification:** guide pages, ADR-0068/index, full test suites,
   typecheck, app run on `samples/acme`.
