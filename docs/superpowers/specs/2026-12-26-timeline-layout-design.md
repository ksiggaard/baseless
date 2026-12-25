# Database Timeline layout — Design

**Date:** 2026-12-26
**Size:** project (core layout/config validation + projection, pure timeline/date-axis model, timeline renderer with zoom/grouping/tooltips/options dialog, inline database support, guide, ADR-0069)
**Deciders:** Kasper (project owner), implementation agent

## Intent

Add **Timeline** as a first-class database view layout (`table`, `list`,
`board`, `calendar`, `dashboard`, `timeline`). A timeline view plots the rows
of its database as horizontal bars on a continuous time axis — a
Gantt-style schedule for projects, milestones, phases and date ranges.

The layout must fit Baseless's dynamic databases:

- It stores only semantic bindings to **column keys** and display options —
  never labels, field types, computed positions, or snapshot dates.
- Every render resolves the selected start/end/colour/property columns against
  the live `column_defs` and the current view rows.
- Rows whose dates are missing or invalid are shown in a dedicated **No
  date** lane instead of being silently dropped.
- Missing required date configuration produces a clear, recoverable notice
  with a Timeline options action; deleted optional bindings degrade safely.

Timeline is view-oriented like Calendar and Board: it inherits the view's
filter, sort, grouping, row limit/paging, open mode, lock/read-only rules and
inline database support.

## What exists today

- `VIEW_LAYOUTS = ["table", "list", "board", "calendar", "dashboard"]` in
  `core/src/create.rs`. Per-layout configs live in
  `views.query_json.ast.<layout>` for saved views and in
  `tables.<layout>_json` for the All pages tab (`set_view_options`, with the
  disposable SQLite column added in `db::open`). `table` returns the active
  view's layout/config (or the database's for All pages); `views` lists them.
- `core/src/protocol.rs` widens the projection when a view has
  `visible_columns` so layout-referenced keys (board properties, calendar
  dates/properties, dashboard widget fields) are returned even when hidden in
  the table grid.
- `electron/renderer/calendar-model.js` parses every supported date format via
  `parseCalendarDateValue` (`YYYY-MM-DD`, `YYYY-MM-DDTHH:MM`, inclusive
  `YYYY-MM-DD/YYYY-MM-DD` ranges including open and reversed ranges) and
  discovers date-like columns via `calendarDateFields(def)`. Date display and
  option colour helpers exist in `properties-model.js`.
- The renderer's `renderEditableTable` computes effective view rows
  (`displayTableRows`/`displaySortedRows`), effective grouping and group
  display, and dispatches List / Board / Calendar / Dashboard layouts. Board
  and Calendar options dialogs already provide the per-view save patterns
  (`upsert_view` for a saved view, `set_view_options` for All pages, inline
  database page-local config).
- Board cards and Calendar date cards use option colours and property display
  lists; the existing shared fixed `.chart-tooltip` pattern is available for
  rich hover tooltips.
- ADR-0060 (calendar layout), ADR-0018 (board layout), ADR-0068 (dashboard
  layout) establish the config/projection/lock conventions reused here.

## Decisions

### 1. Layout ownership and persistence

- `VIEW_LAYOUTS = ["table", "list", "board", "calendar", "dashboard", "timeline"]`.
  Error strings become
  `unknown view layout '<x>' (expected table|list|board|calendar|dashboard|timeline)`
  and `unknown layout '<x>' (...)` in `upsert_view` / `set_view_options`.
- Timeline config is stored:
  - on a saved view in `views.query_json.ast.timeline` (`upsert_view`
    accepts/returns `timeline`; `views` and `table.views` include it);
  - on the database for the All pages tab in `tables.timeline_json`
    (`set_view_options` accepts `timeline`; disposable SQLite column
    `timeline_json TEXT` added in `db::open`'s ensure pass, with the same
    insert/update/clear/replay handling as `dashboard_json`).
- `timeline: null` clears, absent keeps, object replaces — identical to
  board/calendar/dashboard.
- `table` returns `timeline`: the selected view's own config when a view is
  active (never the database's or another view's), else the database's
  All-pages config. `table.layout` may be `"timeline"`; `views` reports the
  layout and config.
- Switching a view's layout to/from Timeline never deletes its timeline
  config. Deleting a saved view deletes its config with the view.
- Inline databases accept `layout: "timeline"` and `timeline` config in their
  page-local views/database config exactly like board/calendar/dashboard
  (`inline-database.js` normalizes/stores it).
- No new protocol commands and no workspace migration: optional JSON in the
  existing view/table op fields and a disposable SQLite index column; older
  clients ignore the config and SQLite can rebuild it from `log/`.

### 2. Config shape

```json
{
  "v": 1,
  "start": "start_date",
  "end": "end_date",
  "zoom": "month",
  "color_by": "status",
  "properties": ["owner", "budget"],
  "show_property_names": true
}
```

All fields are optional; defaults apply when absent.

- `start`: column key of any date-like property (`date`, datetime, date range,
  created/last-edited time). When absent/null, the effective start is the
  **first date-like column** in `column_defs` order (matching Calendar's
  default discovery). Explicitly configured empty values are not stored; the
  UI writes a concrete key when the user chooses one.
- `end`: optional column key of a date-like property used as the bar's end when
  `start` is a single date/datetime. `null`/absent means "no separate end
  column": single-day values render as milestones and range values use their
  own end.
- `zoom`: one of `day | week | month | quarter | year` (default `month`).
  Persisted on the view/database when writable; read-only/locked sessions use
  a session-only zoom override.
- `color_by`: optional column key; when it is a Select/Multi-select column the
  bar uses the option colour(s) from that column's configured options (first
  selected option for multi-select; first matching colour if several). Missing
  or non-select columns fall back to the theme accent.
- `properties`: ordered array of column keys shown under the row title in the
  left label column and as rows in the hover tooltip (like Calendar card
  properties). Missing keys are skipped.
- `show_property_names`: boolean (default true) controlling whether property
  labels are shown alongside values on row labels/tooltips and whether the
  date property labels appear in tooltips.
- Unknown top-level keys and unknown `zoom` values are tolerated by the
  renderer (unknown zoom falls back to `month`); only unknown future config
  keys are preserved. No derived day offsets, dates, colours or row snapshots
  are stored.

### 3. Date model and pure `timeline-model.js`

New pure, DOM-free module `electron/renderer/timeline-model.js` (with `.d.ts`),
unit-tested with node:test:

- **Constants:** `TIMELINE_ZOOMS` with `{id, label, pxPerDay, tickUnit,
  minLabelPx}` for day/week/month/quarter/year; `TIMELINE_DEFAULT_ZOOM =
  "month"`.
- **Config:** `defaultTimelineConfig(patch?)`, `normalizeTimelineConfig(raw)`
  (tolerant; preserves unknown keys; normalizes `zoom` to a known value,
  de-dupes `properties`, trims keys, coerces `show_property_names`), and
  `effectiveTimelineStart/End(config, defs)` resolving against live date-like
  column definitions via `calendarDateFields` / `propTypeForColumn`.
- **UTC day arithmetic:** `isoToDay(iso)`, `dayToIso(day)`,
  `addDays(iso, n)`, `daysBetween(startIso, endIso)`, month/quarter/year
  boundaries computed in UTC (no local-time DST drift). Dates remain the
  display granularity (like Calendar); the time part of datetimes is shown in
  tooltips, never used for sub-day positioning in v1.
- **Item building:** `buildTimelineItems(rows, defs, config)` returns
  `{ items, undated, warnings, startDef, endDef }`:
  - Each row yields at most **one bar** in v1.
  - Start value is parsed with `parseCalendarDateValue`. If the start column
    is a range, its normalized range end supplies the end. Otherwise the
    configured end column is parsed (a range end value uses its end); if the
    end column is empty/invalid the item is a **milestone** at the start day
    (or an open-ended range keeps its start day with `openEnded: true`).
  - Reversed `end < start` values are normalized by swapping (same rule as
    calendar ranges); invalid/unparseable start values put the row into
    `undated` with a reason, never dropped.
  - `item = { rowId, page, title, startIso, endIso, startDay, endDay,
    startTime, isMilestone, openEnded, days, row, color }`; `days` is the
    inclusive day count (`endDay - startDay + 1` at minimum 1).
  - `color` is the resolved option colour (CSS colour/token from the
    properties-model option helpers) or `null` for the default accent.
  - `warnings` records missing/changed optional bindings (`end`, `color_by`,
    and `properties` keys skipped) so the UI can show a subtle notice without
    rewriting config. A missing **start** binding is surfaced as
    `startDef: null` so the view shows the configuration notice.
- **Axis and ticks:** `timelineRange(items, opts?)` computes
  `{ startDay, endDay }` as the min/max of all item bars plus zoom-dependent
  padding (at least 2 days for day zoom, 1 week for week, ~1 week–1 month for
  month/quarter/year) and a minimum visible span (e.g. one month on month
  zoom) so a single milestone still gets a readable axis. `timelineAxis(range,
  zoom)` returns `{ startDay, endDay, pxPerDay, widthPx, ticks, majors }`:
  - `majors`: higher-level period labels (month names under a year header on
    day/week zoom; quarters/months under year; years on long spans).
  - `ticks`: minor date ticks with `day`, `leftPx`, `widthPx`, `label`,
    `isWeekend` where relevant. Tick/label generation thins labels to respect
    the zoom's `minLabelPx` and caps the number of DOM ticks for very long
    spans (CSS repeating background can draw day/week grid lines when needed),
    so a 20-year range at day zoom does not create tens of thousands of nodes.
- **Geometry:** `timelineBarGeometry(item, axis)` returns `{ left, width,
  milestone }`. Bars use inclusive spans: `left = (startDay - axis.startDay) *
  pxPerDay`, `width = days * pxPerDay`; milestones get a fixed diamond size
  centered on the start day. `timelineTodayX(iso, axis)` returns the x
  position of today when it lies within the axis (otherwise `null`).
- **Labels:** `formatTimelineSpan(item)` produces tooltip/summary strings
  (e.g. `12 Jan – 28 Feb 2026 · 48 days`, `Milestone · 12 Jan 2026`,
  `from 12 Jan 2026 (ongoing)`), and axis labels use short English month/day
  labels consistent with `calendarMonthLabel`.

### 4. Dynamic binding and drift rules

The resolver never mutates stored config; all drift handling is derived at
render time:

| Change in the database / view | Timeline behaviour |
| --- | --- |
| Date column label renamed | Seamless — binding is by key; axis/tooltips/labels use live labels. |
| New date or select column added | Immediately offered in Timeline options pickers; existing config unchanged. |
| Explicit `start` key deleted or changed away from a date type | No effective start: the timeline body shows a clear configuration notice (“Start property ‘start_date’ is missing or not a date — choose a Start date”) with a **Timeline options** action. Config is preserved; choosing a new start or restoring the key recovers. |
| `start` absent and no date-like columns exist | Empty-state notice “Timeline view needs a date property — add a Date column in table view” (same spirit as Calendar). |
| Optional `end` key deleted/invalid | Degrade to range-end when the start value is a range, otherwise milestones; subtle notice + Timeline options action; config untouched. |
| `color_by` key deleted or no longer Select | Fall back to the theme accent; subtle notice; config untouched. |
| `properties` key deleted | Skip that property in labels/tooltips; other properties still show; notice in options, config untouched. |
| Row start missing / invalid / empty | Row appears in the **No date** lane at the bottom (title + configured properties, clickable); never dropped or plotted at today. |
| Row end missing/invalid | Milestone at start (or open-ended range start) with tooltip explaining no end date; never stretches to today. |
| Date format changed (date ↔ datetime ↔ range) | Live parsing uses `parseCalendarDateValue`; range value supplies end, datetime shows time in tooltip, single date becomes milestone unless explicit end column has a value. |
| View filter/sort/grouping/row limit changes | Rows are recomputed from the same view query like Board/Calendar; sort orders rows within lanes; grouping controls lanes (§5); paging/load-more works as in other row layouts. |
| Workspace reload / row edits | Timeline recomputes from current rows; no snapshot/cache survives reload. |
| Unknown `zoom`/future config keys | Unknown zoom falls back to month; unknown keys are preserved. |

### 5. Lanes and grouping

- **No grouping:** one timeline section containing every dated row in view
  order.
- **View Group by active:** the timeline uses the view's existing grouping
  (single-level, already computed by the renderer from `group_by` +
  `hidden_groups`/`hide_ungrouped`/`group_order`). Each visible group becomes
  a lane section with a full-width group heading (label + row count) followed
  by its dated rows. Hidden groups are omitted; group order follows the view's
  order. Grouping is a visual lane split only — every section shares the same
  time axis and horizontal scroll position.
- **No date lane:** all undated rows (from any group) are collected in one
  bottom section labelled **No date (N)** after the dated lanes, shown only
  when non-empty. Rows keep their title/properties and open their row page on
  click. If a group has only undated rows, its dated lane is omitted (its rows
  still appear in No date).
- Every lane shares the compact row height used by Board cards/list lines;
  each row is a label cell (sticky left) aligned with one bar track.

### 6. Renderer UI

- **View dispatch:** `renderEditableTable` treats `layout === "timeline"`
  like Dashboard: bypass the generic per-group wrapper and call a top-level
  `renderTimeline(tableId, data, rows, opts)` with the view's effective
  filtered/ordered rows plus effective group-by/group-display information.
  The timeline is a `.db-timeline-wrap` inside the database scroll area.
- **Toolbar (`.timeline-toolbar`):** range summary (earliest → latest date and
  row count), **zoom selector** (segmented buttons or select: Day / Week /
  Month / Quarter / Year), **Today** button (scrolls the today marker into
  view when present), and a **Timeline options** button when editable (or
  notice state). Zoom changes persist `timeline.zoom` on the active view
  (`upsert_view`) or database All pages (`set_view_options`); in a
  locked/read-only workspace zoom is a session-only override stored in
  `state.timelineZoom[scope]` (never writes). Clicking zoom does not reset the
  horizontal scroll if the current date remains visible where practical.
- **Grid layout (`.db-timeline-scroll` / `.db-timeline`):**
  - Horizontal scrolling with a sticky top axis header and a sticky left row
    label column (theme surfaces/lines, selected row hover).
  - Axis header: two rows of labels (`majors` above tick labels), today line
    in the accent colour extending down all tracks, subtle weekend/vacation
    shading only where meaningful (day/week zoom), and vertical tick lines at
    the zoom's tick boundaries.
  - Each row: `.timeline-row` with `.timeline-row-label` (title, optional
    properties line respecting `show_property_names`) and
    `.timeline-row-track` containing the absolutely positioned
    `.timeline-bar` (rounded gradient/fill using the item colour or accent,
    clipped at track bounds) or `.timeline-milestone` diamond (fixed size,
    centred on the day). Bars wide enough show an ellipsized title; narrow
    bars/milestones rely on the sticky label and tooltip. Open-ended ranges
    get a faded/chevron right cap.
  - Group headings are `.timeline-group-head` rows spanning the label and
    track columns; sticky label column remains aligned when scrolling
    horizontally.
  - Initial scroll starts at the beginning of the axis; the **Today** button
    scrolls the today marker into view when it lies within the axis.
  - Row count is bounded by the loaded view rows; the existing **Load more**
    footer continues to work when the database has a row limit.
- **Hover/focus tooltip:** a fixed `.timeline-tooltip` (same visual language
  as `.chart-tooltip`: colour swatch, title, date range/duration line,
  property rows with live labels/values, “No end date” / milestone hints).
  Bars, milestones and labels are keyboard-focusable (`tabindex="0"`,
  `aria-label` with title + span); pointer move/focus shows, leave/blur hides;
  scroll/resize hides. Clicking/Enter on a row label, bar or milestone opens
  the row page via `openDatabaseRow(page, data)`, following the view's Open
  pages as mode (page/modal/panel), including from inline databases.
- **Empty / notice states:**
  - No date-like columns: `.timeline-empty` “Timeline view needs a date
    property — add a Date column in table view.”
  - Configured/effective start unavailable: `.timeline-empty` configuration
    notice with **Timeline options** button (when editable).
  - No dated rows but date fields exist: show the empty axis/placeholder with
    “No dated rows match this view” (and the No date lane if there are
    undated rows); no crash from empty ranges.
  - Optional missing bindings render a slim `.timeline-notice` above the grid
    (“End property ‘end_date’ is missing — showing milestones”; colour
    property missing; etc.) with a Timeline options action.
- **Timeline options dialog** (reached from View popover **Timeline layout**
  or the toolbar/notices): 
  - **Start date property** select (live `calendarDateFields(defs)`;
    includes a currently-missing configured key as a marked option so the
    user can see or clear/replace it; default first date field when config
    absent).
  - **End date property** select: None + live date-like columns (excluding
    start); explains range columns already provide their own end.
  - **Zoom** select: Day / Week / Month / Quarter / Year.
  - **Colour by** select: None + select/multi-select columns.
  - **Properties** divider drag list (reuse the Calendar card/Board options
    pattern: above line visible/order, below hidden) plus **Show property
    names** checkbox; picks the properties shown under row labels and in
    tooltips.
  - Save persists the whole `timeline` config via `saveTimelineConfig`:
    `upsert_view` for the active saved view, `set_view_options` for All pages,
    page-local inline paths for inline databases. Cancel discards; Escape and
    backdrop close. Locked/read-only hides/disabled edit controls and core
    still rejects writes.
- **View chrome:** View layout picker and New-view dialog include **Timeline**
  (default icon `calendar_range`/timeline icon via the Tabler mapping); the
  View popover gains a **Timeline layout** section with **Timeline options**
  and a short hint summarizing the start/end/zoom. View tab icons fall back to
  the timeline icon when no icon is set. Inline databases render and edit the
  same way.

### 7. Core validation and protocol specifics

- `core/src/create.rs`:
  - `VIEW_LAYOUTS` gains `"timeline"`; `upsert_view` and `set_view_options`
    accept/validate/store/return `timeline` (null clears, absent keeps,
    object replaces); view AST `timeline` round-trips through `list_views`,
    upsert/del/replay/compaction and table_view/dashboard-style storage.
  - `validate_timeline_config(v)` (structural, forward-compatible):
    - must be an object;
    - optional `start`, `end`, `color_by`: null or non-empty string (trimmed);
    - optional `zoom`: null or one of `day|week|month|quarter|year`
      (`unknown timeline.zoom '<x>' (expected day|week|month|quarter|year)`);
    - optional `properties`: array of non-empty strings (max e.g. 64);
    - optional `show_property_names`: boolean;
    - unknown keys are accepted/preserved (forward compatibility), null
      optional fields allowed.
- `core/src/protocol.rs`:
  - `table` returns `timeline` config (selected view's own when active, never
    the database's; else database All-pages config) and recognizes layout
    `"timeline"`.
  - When a view has `visible_columns`, add timeline-referenced keys to the
    projection: `start`, `end`, `color_by`, every key in `properties`, plus
    the view's grouping field if present (so grouping and timeline bindings
    survive hidden columns); other hidden columns stay hidden.
- `core/src/db.rs`: `timeline_json` column in schema/ensure pass and table
  op apply/replay/clear handling matching `dashboard_json`.
- Locks/read-only: existing `upsert_view`/`set_view_options` lock and
  read-only checks apply; no new mutation commands.
- No migration: optional JSON fields + disposable SQLite column; new views
  default to empty timeline config and render with effective defaults.

### 8. Documentation, tests and verification

- Guide: `docs/guide/docs/03-databases.md` (view types heading/list, new
  **Timeline view** section: dates/ranges/milestones, ranges, open/reversed
  ranges, zoom, grouping lanes, No date lane, colour by, properties,
  Timeline options, dynamic missing-field behaviour, locked/read-only,
  inline databases), `02-pages.md` (layout list mention), `07-commands.md`
  (`layout` enum, `timeline` config on `upsert_view`/`set_view_options`,
  `table` response/projection), ADR-0069 + `docs/adr/README.md` entry.
- Rust tests: new `core/tests/timeline_views.rs`: layout/config round-trip on
  saved view and All pages, config validation accept/reject matrix, unknown
  keys preserved, switching layout preserves config, null clears/absent
  keeps, view-vs-database config isolation, hidden-field projection
  (start/end/color_by/properties/group_by), lock/read-only rejection, fresh
  replay.
- TS tests: new `test/timeline-view.test.ts` pinning config normalization,
  date day arithmetic across month/year/leap boundaries, parsing of date,
  datetime, range, open/reversed ranges, separate start/end precedence,
  milestone/open-ended/undated classification, drift rules (missing start,
  missing end fallback, missing colour/property), range/axis ticks per zoom,
  bar geometry/today x, lane grouping with hidden groups, tooltip/span
  formatting, inline database normalization, renderer/CSS/guide/ADR wiring.
  Existing layout/config tests stay green.
- Verification: `npm run test:ts`, `npm run typecheck`,
  `~/.cargo/bin/cargo test --manifest-path core/Cargo.toml`, `node --check
  electron/renderer/app.js`; rebuild release core, run the app on
  `samples/acme` and manually verify a timeline view (e.g. Projects Portfolio
  Start date → End date grouped by Status).

## Non-goals (v1)

- Drag-to-reschedule/resize bars (moving start/end by dragging). Moving a bar
  with separate start/end columns needs atomic multi-cell date updates and
  undo semantics; deferred as a follow-up once the view and date model are in
  place.
- Dependency arrows/links, critical path, baselines/snapshots, auto-scheduling.
- Nested hierarchy/WBS lanes beyond the existing single-level view grouping;
  multiple bars per row from multiple date properties.
- Time-of-day (hour/minute) axis granularity; dates are day-based like
  Calendar (times appear in tooltips only).
- Resource allocation/capacity/overallocation views, export to image/PDF.
- Cross-database timelines or page-level timeline blocks.

## Alternatives considered

- **Reuse Calendar for schedules:** rejected — a month grid cannot show
  continuous spans, durations across months, milestones on a continuous axis
  or zoom levels.
- **Canvas/SVG-only renderer:** rejected for v1; absolutely positioned DOM
  bars/labels give native focus, tooltips, sticky labels, theming and
  scrolling without a layout engine, and database views load bounded rows.
- **Store computed bar day offsets or snapshots:** rejected — every date
  edit/schema change would stale them, violating derived-data rules.
- **Auto-pair two date columns as start/end:** rejected as a silent default;
  only the first date column is auto-selected as start, and end remains
  explicit (range values supply their own end). The options dialog makes the
  pairing one click.
- **Bind by date labels/indices:** rejected — renames/reordering would
  corrupt the schedule; stable column keys + live label lookup is required.
- **Drop rows with invalid/missing dates:** rejected — a **No date** lane
  keeps every row reachable and honest about incomplete data.
- **Store drag edits as a new date format or raw cell mutations without
  atomicity:** rejected/deferred — keep v1 read-and-open; add a dedicated
  atomic date-range update path later if drag scheduling is wanted.
- **Custom horizontal pan gestures instead of native scrolling:** rejected —
  native scroll + sticky labels + **Today** is simpler, accessible and works
  on trackpads/touch.

## Implementation slices

1. **Core:** add layout/config validation/storage/return, `timeline_json`,
   projection keys, Rust tests.
2. **Pure model:** `timeline-model.js` + `.d.ts`: date day math, parsing/items,
   axis/ticks/geometry, grouping helpers, formatting; TS model tests.
3. **Render:** `renderTimeline`, toolbar/zoom/Today, axis header, sticky
   lanes/rows, bars/milestones/open-ended caps, today line, tooltips, empty/
   notices, click-to-open; wire into `renderEditableTable` and inline
   databases.
4. **Options + chrome:** View/New-view layout entries/icon, Timeline layout
   section, `openTimelineOptionsDialog` with start/end/zoom/color/properties,
   persistence + locked/read-only handling, inline config normalization.
5. **Docs + verify:** guide pages, ADR-0069/index, full TS/Rust suites,
   typecheck, app run on `samples/acme` with a demo Timeline view.
