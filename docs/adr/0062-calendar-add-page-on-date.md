# ADR-0062: Add page on a calendar date

- **Status:** accepted
- **Date:** 2026-12-25
- **Deciders:** Kasper (project owner)
- **Extends:** ADR-0060 (calendar view), ADR-0061 (calendar card config)

## Context

Users should be able to add a database page directly on a calendar day by
clicking the date cell (or its hover **+** button). A row can be shown by
multiple date fields; when several date fields are displayed in the calendar,
it is ambiguous which one should receive the clicked date. When the calendar
has no date fields (an empty calendar), adding rows through the calendar has
no meaningful date to set and must not be allowed.

## Decision

- **Day-cell affordance:** in a calendar with at least one shown date field,
  every day cell is clickable (hover shows a **+** button in the day header)
  and adds a page on that ISO day. Event cards and the **+** button stop
  propagation so clicking an event still opens its page. Read-only/locked
  databases disable the add affordance.
- **Choosing the date property:** the eligible fields are the date fields
  currently **shown** in the calendar (`effectiveCalendarDates`, i.e. the
  view's Calendar options selection; all date fields by default). If exactly
  one is shown, it is set automatically. If multiple date fields are shown,
  an overlay asks **“Which date property should be set to this date?”** and
  lists the shown date fields with their format; choosing one creates the
  page. Date fields not shown in the calendar are not offered.
- **Stored values:** a pure helper `calendarDateValueForDay(iso, format)`
  maps the clicked day to the column format: `date` -> `YYYY-MM-DD`;
  `datetime` -> `YYYY-MM-DDT00:00`; `range` -> `YYYY-MM-DD/YYYY-MM-DD`
  (single-day range). Invalid days return null.
- **Normal row creation:** the new row is created with the existing
  `rowDefaultsFields` (template/filter/group defaults) plus the chosen date
  field/value, via the same `add_row` flow (including inline databases), then
  the table reloads so the new event card appears.
- **Empty calendar:** if the database has no date properties, or no date
  fields are selected for the calendar, the calendar renders only its empty
  hint/options and exposes no cell/plus add controls. Rows can still be added
  through the normal database toolbar **+ New page** button, but not through
  the calendar.
- **Docs:** `docs/guide/docs/03-databases.md` documents adding pages on a
  date, the multiple-date-field chooser, format-specific values and the
  empty-calendar restriction.

## Consequences

- Positive: quick row creation from a date cell; unambiguous when several
  date properties are shown; inline databases and templates/filter/group
  defaults work through the shared add-row flow.
- Negative / costs: clicking anywhere in a day cell (not an event) adds a
  page, so accidental clicks need Cancel in the chooser or delete the row;
  datetime values default to midnight because a day cell has no time; a
  range becomes a same-day range.
- Invariants/tests: `test/calendar-view.test.ts` pins
  `calendarDateValueForDay`, add-dialog/UI tokens, CSS and guide/ADR wiring;
  existing calendar/core view tests remain green.

## Alternatives considered

- **Always set every shown date field** — rejected: a row could gain several
  unintended dates; asking once is clearer when multiple are displayed.
- **Offer all database date fields even if hidden from the calendar** —
  rejected: only fields actually shown are relevant to the calendar flow.
- **Open the new page immediately after adding** — rejected: day click is a
  quick add like the toolbar + New page / board column +; the user stays in
  the calendar and can click the new card to open it.
- **Default range to an open-ended range `date/`** — rejected: a clicked day
  is a single-day placement and `date/date` is an explicit valid range.
