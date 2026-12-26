# ADR-0067: Database-backed chart blocks stored as `chart` code fences

- **Status:** accepted
- **Date:** 2026-12-25
- **Deciders:** Kasper (project owner)
- **Relates to:** ADR-0038 (Mermaid previews in code blocks), ADR-0017 (views and filters)

## Context

The Ideas Board Next card "Chart support" asks for a `/chart` block that
references a database, lets the user choose properties, aggregates values
(sum/avg/median/etc.), applies filters/groups, offers color palettes and
legend controls, and renders line, bar, radar, pie/donut, scatter, bubble,
stacked and mixed charts.

## Decision

- **Storage:** chart blocks are ordinary fenced `chart` code blocks (`lang:
  "chart"`) just like Mermaid previews, so no core block type or protocol
  command is required. The fence body is normalized JSON chart settings,
  edited in the code block or through the Chart settings dialog.
- **Pure model (`electron/renderer/chart-model.js`):**
  - `CHART_TYPES` (bar, line, stacked, pie, donut, radar, scatter, bubble,
    mixed), `CHART_AGGREGATIONS` (sum, avg, median, count, min, max),
    `CHART_LEGEND_POSITIONS` and `CHART_PALETTES` (default, warm, cool,
    pastel, colorblind, mono, theme).
  - `defaultChartConfig`/`normalizeChartConfig`/`parseChartConfig`/
    `serializeChartConfig` validate the optional `v`, `type`, `tableId`, `x`,
    `y`, `value2`, `size`, `aggregation`, `groupBy`, `filter`, `palette`,
    `legend`, `legendPosition`, `stacked` and `title` fields.
  - `aggregateChartValues` computes numeric aggregates; `buildChartData`
    filters rows with the existing filter model, groups categories and
    series, builds category series for bar/line/stacked/pie/donut/radar/
    mixed, and XY point series (with optional size) for scatter/bubble.
  - `chartPaletteColors` resolves named palettes (theme-based uses the active
    graph theme highlight hues).
- **Pure renderer (`electron/renderer/chart-svg.js`):** `renderChartSvg`
  draws responsive standalone SVG with axes/grid, bar/line/stacked bars,
  pie/donut slices, radar rings/areas/vertices, scatter/bubble points, mixed
  bar+line, titles and a legend (top/right/bottom/left or hidden). Marks carry
  escaped JSON `data-chart-tip` metadata and `data-chart-series` index (no bare
  native `<title>` popups); palette/theme colors are passed in by the renderer.
- **Renderer UI:** `/chart` inserts a `chart` code block with default settings
  and opens **Chart settings**: database picker, chart type, title, category/X
  and value/Y properties, aggregation, group-by series, comparison value
  (mixed), size property (bubble), palette, legend on/off and position, stack
  bars, and an AND filter builder (Add filter rows). The code block toolbar
  adds **Configure chart** and **Show JSON** / **Hide JSON** buttons (chart
  blocks default to showing the graph only), and a `.chart-preview` host loads the
  referenced table with `table { raw: true }`, builds data and renders SVG
  live as JSON changes (ignoring stale renders). Database responses are cached
  until workspace reload. Chart previews install delegated pointer
  interactivity: hovering/tapping a mark shows a styled fixed `.chart-tooltip`
  popover with a color swatch, title/subtitle and key/value rows; hovering a
  mark or legend entry highlights that series (`.chart-series-active`) and dims
  the others (`.chart-series-dim`). Cartesian charts (bar/line/stacked/mixed
  and scatter/bubble) also support drag-to-zoom on the plot: an SVG selection
  rectangle is mapped through the chart's plot metadata to a category index or
  XY value range, the chart re-renders from the full model with that zoom (and
  clipped marks / explicit axes), and **Reset zoom** clears it; zooming again
  composes inside the current range. Pie/donut/radar do not expose zoom.
- **Docs:** `docs/guide/docs/02-pages.md` documents `/chart`, settings and
  chart types; `07-commands.md` notes the fenced storage format.

## Consequences

- Positive: charts are local, offline, editable, diff-friendly JSON in the
  page markdown, need no new core parser/protocol or dependency, follow the
  active theme, and cover all requested chart families and aggregations.
- Negative / costs: table data is fetched per chart block (cached until
  reload, so external database changes need a workspace reload to refresh);
  each chart reads a `raw` table response; legend/labels are SVG-only (no
  interactive tooltips beyond native `<title>`); charts are read-only views
  and do not write back to the database.
- Invariants/tests: `test/chart-support.test.ts` pins config validation,
  aggregation/group/filter/mixed/XY data building, all SVG chart types and
  legend/palette behavior, `/chart`/settings/preview wiring, CSS, guide and
  ADR references.

## Alternatives considered

- **Add a native `chart` block type in core:** rejected as unnecessary — a
  fenced code block already round-trips through markdown and matches Mermaid.
- **Bundle a charting library:** rejected; a small pure SVG renderer avoids a
  runtime dependency and keeps offline/theme control.
- **Only one chart type per block:** rejected; the card explicitly requests
  line, bar, radar, pie/donut, scatter, bubble, stacked and mixed charts.
