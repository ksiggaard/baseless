# ADR-0060: Database calendar view layout and date-field selection

- **Status:** accepted
- **Date:** 2026-12-25
- **Deciders:** Kasper (project owner)
- **Extends:** ADR-0017 (saved views), ADR-0018 (board layout pattern)
- **Extended by:** ADR-0061 (calendar date-card properties and property-name toggle), ADR-0062 (add a page on a calendar date)

## Context

Saved database views have `table`, `list` and `board` layouts. A calendar view
is wanted: pages should appear on a month grid by their date properties. Every
date format already supported by the date property must appear — plain dates,
dates with times and date ranges (including open ranges) — and users must be
able to choose which date fields are shown in the calendar from the view
settings.

## Decision

**View layout.** `VIEW_LAYOUTS = ["table", "list", "board", "calendar"]`
(error `unknown view layout '<x>' (expected table|list|board|calendar)`; the
`set_view_options` error says `unknown layout ...`). A view (or the database
for the All pages tab) carries an optional `calendar` config object validated
by `validate_calendar_config`:

    calendar = {
      dates?: [column keys]   // absent/null = all date fields; [] = none
    }

Saved on views in `query_json.ast.calendar` (returned by `upsert_view`,
`views`, and `table.views`), and on the database row in `tables.calendar_json`
via `set_view_options`. `table` returns `calendar`: the selected view's own
config when a view is active (never the database's), else the database's for
All rows. When a view has `visible_columns`, keys listed in `calendar.dates`
are added to the projection even if hidden in the table grid, matching the
board-properties/list-items rule. `calendar: null` clears the config; absent
keeps it. Inline databases accept the same layout and `calendar` config in
their page-local views/database config.

**Renderer model.** `electron/renderer/calendar-model.js` (pure, tested)
provides date-field discovery (`date`, `created_time`, `last_edited_time`),
config normalization and effective selection, date parsing for
`YYYY-MM-DD`, `YYYY-MM-DDTHH:MM` and `YYYY-MM-DD/YYYY-MM-DD` (open and
reversed ranges normalized), inclusive day matching, month grids honoring the
regional first day of week (minimum five weeks), navigation helpers and event
sorting (all-day first, then time/title/field).

**Renderer UI.** The view layout buttons and new-view dialog include
**Calendar**. A calendar layout renders a month grid with month navigation
(**|<** previous non-empty month, **<** previous month, **Go to…**, **Today**,
**>** next month, **>|** next non-empty month; the jump buttons use
`adjacentEventMonth` over event-covered months and disable when none exists)
and a month label; each day cell lists every event covering it across all
selected date fields. Date ranges cover each inclusive day with
continuation styling; datetime events show their time. Event chips open the
row page via the view's configured open mode. Grouping, filters, sorts and
paging apply to the underlying rows. **Calendar options** under **Calendar
layout** in the View popover opens a checked list of the database's date
fields; toggling saves `calendar.dates` on the active saved view
(`upsert_view`) or on the database for All pages (`set_view_options`).
Default when no config exists: all date fields. The default calendar view icon
is `calendar_month`.

**Docs.** `docs/guide/docs/03-databases.md` documents the calendar layout,
all date formats/ranges, navigation and Calendar options.

## Consequences

- Positive: databases can present their dates as a calendar without touching
  row data; every date format and range is shown; date fields are selectable
  per view; no workspace migration is needed (optional `calendar_json` SQLite
  column added by the disposable-index ensure pass, plus an optional view AST
  field).
- Negative / costs: the calendar is month-only (no week/day/agenda views);
  overlapping events in a day scroll within the cell; events are derived from
  the loaded/paged row set, so a row limit still limits calendar rows.
- Invariants/tests: `core/tests/calendar_views.rs` pins view layout/config
  round trip, validation, All-rows config, hidden date-field projection and
  fresh replay; `test/calendar-view.test.ts` pins the pure date/range/range
  grid/event model, inline database support, normalizeViewLayout, CSS, guide
  and this ADR.

## Alternatives considered

- **Calendar as a page block or separate database type** — rejected: a view
  layout keeps the same pages, filters, sorts and row editing as other views.
- **Store selected date fields in localStorage** — rejected: view settings
  belong to the saved view/database so they sync across installs and replays.
- **Single date property only** — rejected: the requirement is to decide
  which date fields show in the calendar; rows can contribute events from
  several date properties (each rendered with its field colour/label).
- **Expand ranges into separate stored events** — rejected: ranges stay one
  row value; the renderer computes inclusive day coverage at display time.
