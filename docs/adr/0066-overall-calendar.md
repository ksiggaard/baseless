# ADR-0066: Overall calendar across all databases

- **Status:** accepted
- **Date:** 2026-12-25
- **Deciders:** Kasper (project owner)
- **Extends:** ADR-0060 (database calendar view)

## Context

Calendar views are scoped to one database. The Ideas Board Next card
"Overall calendar" asks for a top-level calendar near the Library that can pull
dates and timespans from every database in the workspace, using the same
month-grid format as the database calendar view.

## Decision

- **Pure model:** `electron/renderer/overall-calendar-model.js` exposes
  `overallCalendarSources(tables)` (databases that have at least one calendar
  date/datetime/range field), `buildOverallCalendarEvents(sources)` (reuses
  `buildCalendarEvents` per database and tags every event with
  `sourceIndex`, `sourceTableId`, `sourceTableName`) and
  `filterOverallCalendarEvents(events, hiddenSourceIds, hiddenDateFields)`
  (the third arg is a `Map`/record of database id → hidden date-property keys).
- **Sidebar entry:** an expanded sidebar **Calendar** row sits immediately
  below **Library**; the compact icon rail gets the matching `calendar_month`
  button. It opens a special `calendar` selection/tab (`id: "calendar"`) and
  participates in normal tab/history navigation.
- **Data loading and UI:** `loadOverallCalendar` fetches every database with
  `table { tableId, raw: true }`, combines their date fields, and renders the
  shared month grid (`monthGrid`, `eventsForDay`, `adjacentEventMonth`,
  `openCalendarGotoDialog`, regional week start, Today, Go to…, jump months).
  A **Choose events** button above the grid opens a picker tree: each
  date-bearing database has a checkbox (all/none/indeterminate) and nested
  checkboxes for each date property (label + date/datetime/range type), with
  **Select all** / **Clear all** actions. Selection is stored as
  `state.overallCalendar.fieldHidden` (`Map` database id → hidden date keys,
  default all visible, pruned to still-existing ids/keys on reload); outside
  clicks and Escape close the picker. Event chips show title/time, source
  database and date-field name, and open the row page. The calendar month is
  kept in `state.calendarMonth["overall"]`.
- **Docs:** `docs/guide/docs/05-search.md` documents the Overall calendar near
  Library and per-database source toggles.

## Consequences

- Positive: one month view sees dates and ranges across all databases,
  including multi-day spans; no database data is duplicated and no schema or
  protocol change is required; the UI reuses the existing calendar model and
  styling.
- Negative / costs: loading uses `raw: true` for every database, so very large
  workspaces fetch all rows for this view; per-field choices are session state
  (not persisted across app restarts), and choosing no date properties leaves
  the month grid empty until one is re-enabled.
- Invariants/tests: `test/overall-calendar.test.ts` pins source discovery,
  combined date/datetime/range events, source hiding and per-date-property
  filtering, nested source-picker/indeterminate checkbox/sidebar/loading/month-grid
  wiring, CSS, guide and ADR references.

## Alternatives considered

- **A database grouped across date columns only:** rejected; the requirement is
  a top-level sidebar calendar spanning all databases.
- **Persisting a separate overall calendar database:** rejected; dates already
  live in their source databases and must follow their values live.
- **Only showing one selected database at a time:** rejected as a linear tab
  switcher; multi-select source chips let users combine and isolate databases
  without losing the all-databases view.
