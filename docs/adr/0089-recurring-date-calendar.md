# ADR-0089: Optional recurring date settings for calendar occurrences

- **Status:** accepted
- **Date:** 2026-12-28
- **Deciders:** Kasper (project owner)
- **Extends:** ADR-0060 (calendar view layout and date-field selection), ADR-0066 (overall calendar)

## Context

Date properties can be plain dates, datetimes or ranges, but a stored date is
always a single point (or span). Users want calendar events that repeat, such
as a yearly birthday or an event that happens every N days, weeks, months or
years, without duplicating rows or values. The recurring behaviour is purely
optional and must affect the calendar view, while stored values stay
unchanged.

## Decision

- **Config shape:** `config.date.recurrence` is an optional object
  `{ every: integer 1..9999, unit: "day" | "week" | "month" | "year" }`.
  Missing/null means no recurrence. `normalizeDateConfig` in
  `electron/renderer/properties-model.js` validates/normalizes it through
  `normalizeRecurrence`; `RECURRENCE_UNITS`, `MAX_RECURRENCE_EVERY` and
  `recurrenceSummary` expose options and labels. Core validates the same shape
  in `validate_date_config` on `add_column`/`update_column` (rejecting unknown
  units, non-integer/non-positive intervals and values above 9999).
- **Date options dialog:** **Date options…** gains a **Recurring** checkbox
  with an **Every** number input and **Day / Week / Month / Year** select.
  Unchecked means no recurrence and is the default. The saved column config
  writes `date.recurrence` only when enabled; a hint states the setting
  repeats events in the calendar view only and leaves stored dates and other
  views unchanged.
- **Calendar model:** `calendarEventsFromRow` carries the normalized recurrence
  on each event. `recurrenceOccurrenceForDay(ev, iso)` in
  `calendar-model.js` computes the occurrence covering an ISO day from the
  stored date as anchor forward in time, with no occurrences before the
  anchor. Days/weeks step by whole days; months clamp the day to the target
  month's length (Jan 31 → Feb 28, Mar 31) and years clamp Feb 29 to Feb 28 in
  non-leap years. Date ranges repeat as spans (the same duration/relative
  month/year span from each occurrence start), and datetime recurrence keeps
  the stored time. `eventsForDay` substitutes each recurring event with its
  covering occurrence (`start`/`end`, `recurring: true`) so day placement and
  range continuation styling work unchanged. `adjacentEventMonth` checks
  computed occurrences, so previous/next non-empty month jumps account for
  recurring events.
- **Calendar UI:** Database calendars and the Overall calendar render
  recurring occurrences with a repeat icon and a "repeats every …" tooltip;
  Calendar options and the Overall calendar source picker show the recurrence
  summary beside the date-field type. Recurrence is read-only from the
  calendar view itself and edited through Date options.
- **Docs/tests:** `docs/guide/docs/03-databases.md` and
  `docs/guide/docs/05-search.md` document recurring dates and overall calendar
  behaviour. `core/tests/date_recurrence.rs` pins config validation/round-trip;
  `test/date-recurrence.test.ts` pins normalization, daily/weekly/monthly/
  yearly occurrence math, clamping, recurring ranges, month jumps, UI tokens,
  CSS, guide and this ADR.

## Consequences

- Positive: birthdays and repeating events appear in calendars without
  duplicated rows or stored data; no schema migration or protocol change is
  required; one optional JSON field on column config is backward compatible.
- Negative / costs: recurrence is calendar-only (not applied to timelines or
  table views); infinite series are not bounded by an end date; complex
  overlapping recurring ranges show one occurrence per date field per day.
- Invariants: only calendar-derived events expand; stored values remain
  unchanged; recurrence never produces occurrences before the stored anchor;
  invalid configs are rejected by the core and ignored by the renderer.

## Alternatives considered

- **Store each occurrence as a separate row/page** — rejected: duplicates data,
  bloats databases and complicates edits for birthdays and regular events.
- **Add an RRULE text format** — rejected: overkill for local calendar needs;
  a small structured `{every, unit}` object is easy to edit and validate.
- **Recur forever in both directions** — rejected: a birthday stored as
  1990-05-17 should not appear in 1989; forward-only from the stored anchor is
  predictable and matches how values are entered.
- **Materialize occurrences into stored events** — rejected: derived calendar
  events keep storage canonical and automatically reflect date config edits.
