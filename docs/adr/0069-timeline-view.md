# ADR-0069: Database Timeline view layout with live date bars and milestones

- **Status:** accepted
- **Date:** 2026-12-26
- **Deciders:** Kasper (project owner)
- **Extends:** ADR-0017 (saved views), ADR-0018 (board layout pattern), ADR-0060 (calendar layout pattern), ADR-0068 (dashboard layout pattern)

## Context

Databases support Table, List, Board, Calendar and Dashboard layouts. A
Timeline layout is requested: rows appear as horizontal bars on a continuous
time axis, with milestones, date ranges, zoom levels, grouping lanes and
`No date` handling for rows whose dates are missing or invalid.

Baseless databases are dynamic: columns and date formats change, labels are
renamed, rows/filters change and workspaces replay from the op-log. Timeline
must store only semantic bindings (column keys and display options), resolve
them against the live `column_defs` and rows on every render, and degrade
safely without dropping rows.

## Decision

- **Layout and storage.** `VIEW_LAYOUTS = ["table", "list", "board",
  "calendar", "dashboard", "timeline"]` (errors list all six layouts).
  Timeline config is stored on saved views in `query_json.ast.timeline`
  (`upsert_view` accepts/returns `timeline`; `views`/`table.views` include it)
  and for All pages in `tables.timeline_json` (`set_view_options` accepts
  `timeline`; disposable SQLite column added in `db::open` ensure pass).
  `timeline: null` clears, absent keeps, object replaces. `table` returns the
  selected view's own config when active (never the database's), else the
  database's All-pages config. Switching layout preserves config; no migration
  or new command is required.
- **Config shape.** `{ v: 1, start?, end?, zoom?, color_by?, properties?,
  show_property_names? }`; defaults `zoom: "month"`, empty start/end/color,
  empty properties, `show_property_names: true`. `start` defaults to the first
  date-like column (Calendar date discovery). `end` is an optional separate
  date column; a range value on `start` supplies its own end regardless of
  `end`. `color_by` is an optional Select/Multi-select column whose configured
  option colour colours bars (fallback theme accent). `properties` are shown
  under row labels and in tooltips.
- **Core validation.** `validate_timeline_config` is structural and
  forward-compatible: object; optional `start`/`end`/`color_by` null or
  non-empty strings; optional `zoom` null or day/week/month/quarter/year
  (`unknown timeline.zoom '<x>' (expected day|week|month|quarter|year)`);
  optional `properties` array of ≤64 non-empty strings; optional
  `show_property_names` boolean; unknown keys preserved.
- **Projection.** When a view has `visible_columns`, `table` adds timeline
  keys (`start`, `end`, `color_by`, every `properties` key) and the view's
  `group_by` field when the layout is timeline, matching board/calendar/
  dashboard projection exceptions.
- **Pure model (`electron/renderer/timeline-model.js`).**
  `TIMELINE_ZOOMS` (day/week/month/quarter/year with pxPerDay, tick unit,
  major unit, label width, padding/min span), `normalizeTimelineConfig`/
  `defaultTimelineConfig`, UTC day arithmetic (`isoToDay`, `dayToIso`,
  `addDays`, `daysBetween`), `resolveTimelineBindings`,
  `buildTimelineItems`, `timelineRange`, `timelineAxis` (ticks + majors,
  label thinning and tick cap), `timelineBarGeometry`, `timelineTodayX`,
  `buildTimelineLanes`, `formatTimelineSpan`.
- **Item semantics.** One bar per row. Parsing reuses
  `parseCalendarDateValue` (date, datetime, inclusive range, open/reversed
  ranges). Start range supplies end; separate end combines/normalizes reversed
  spans; no end (or empty/invalid end) becomes a milestone at start; open-ended
  range sets `openEnded`; datetime time is retained for tooltips. Missing/
  invalid start rows go to the `No date` lane with reason; never dropped.
- **Dynamic drift.** Label renames seamless; new columns available in
  pickers; explicit missing/non-date `start` shows a configuration notice
  (config preserved); deleted optional `end`/`color_by`/`properties` degrade
  (range/milestone, accent, skipped property) with a subtle notice; date
  format changes reparse live; unknown zoom falls back to month.
- **Renderer UI.** `renderTimeline` renders a `.db-timeline-wrap` with
  toolbar (range summary, zoom buttons, Today, Timeline options), notice
  strip, and horizontally scrollable `.db-timeline` with sticky label column
  and sticky axis header (majors + ticks + today line). Bars are absolutely
  positioned buttons with optional labels; milestones are diamonds; open-ended
  ranges get a cap; grouped views become `.timeline-group-head` lanes sharing
  one axis; undated rows form a **No date (N)** lane. Rich fixed
  `.timeline-tooltip` on hover/focus shows colour swatch, title, formatted
  span and live property rows. Clicking/Enter opens the row page via the
  view's open mode. Zoom persists on the active view/database when writable
  and is session-only when locked/read-only; Today scrolls the today marker
  into view. Empty states cover no date columns, missing/changed start,
  no dated rows, and show notices for degraded optional bindings.
- **Timeline options dialog.** `openTimelineOptionsDialog` with live
  start/end pickers (missing configured key shown for repair), zoom, colour-by
  select, property divider drag list + Show property names; saves through
  `saveTimelineConfig` (`upsert_view` / `set_view_options` / inline paths).
- **Inline databases** normalize/store timeline config on both root and
  page-local views and render/edit through the same paths.
- **Docs/tests.** Guide `03-databases.md`, `02-pages.md`, `07-commands.md`
  updated. `core/tests/timeline_views.rs` pins round-trip, validation,
  All-pages isolation, projection and lock/readonly writes; fresh replay.
  `test/timeline-view.test.ts` pins config, day arithmetic, bindings/items,
  drift, axis/geometry/lanes/formatting, inline config and renderer/CSS/
  guide/ADR wiring.

## Consequences

- Positive: databases gain a Gantt-like schedule with milestones, ranges,
  zoom, grouping lanes and hover/click interaction using only live rows;
  dynamic schema changes degrade honestly; no dependency, command or
  migration; reuses Calendar date parsing and existing view patterns.
- Negative / costs: v1 is day-granularity (no hours), one bar per row, no
  drag-to-reschedule or dependency arrows; long spans at fine zoom create
  wide horizontal scroll areas (ticks are capped/thinned, not virtualized);
  rows respect view row limit/paging like Board/Calendar.
- Invariants: stored config holds no computed day offsets/dates; resolver is
  pure; invalid/missing row dates never disappear silently.

## Alternatives considered

- **Extend Calendar:** rejected — month grid cannot show continuous spans,
  durations or milestones on a continuous axis.
- **Canvas renderer:** rejected for v1 — DOM bars give focus, sticky labels,
  tooltips, theming and native scroll without a layout engine.
- **Store computed bar positions / snapshots:** rejected (stale, derived data).
- **Auto-pair two date columns:** rejected; explicit end selection avoids
  wrong defaults; range columns already carry their own end.
- **Drop undated rows:** rejected — the No date lane keeps them reachable.
- **Drag-to-reschedule in v1:** deferred until an atomic multi-cell date update
  and undo story exists.
- **Custom pan gestures:** rejected — native scrolling + sticky labels + Today
  works on trackpads/touch and with keyboard.
