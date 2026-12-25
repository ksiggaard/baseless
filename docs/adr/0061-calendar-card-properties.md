# ADR-0061: Calendar date-card properties and property-name display option

- **Status:** accepted
- **Date:** 2026-12-25
- **Deciders:** Kasper (project owner)
- **Extends:** ADR-0060 (calendar view layout), ADR-0018 (board card options pattern)

## Context

Calendar events currently render as compact cards showing only the row title and
(optional) time. With several date properties selected, a row can create many
event cards, and users need to decide which other properties appear on those
cards (like Board view's Card options). They also need an option to display
property names/keys alongside values so cards with many columns or many date
fields remain identifiable.

## Decision

Extend the per-view/database `calendar` config (ADR-0060) with:

    calendar = {
      dates?: [column keys],              // existing: date fields shown as events
      properties?: [column keys],         // extra properties shown on date cards
      show_property_names?: bool          // default true
    }

- `properties` is saved and validated like Board's card properties: an array
  of non-title column keys in display order; unknown/duplicate keys are
  ignored by the renderer; an absent/empty list shows no extra properties.
- `show_property_names: true` (the default when absent) displays the property
  name/key before each card property value and shows the source date field
  name/key on each event card (useful when many date fields are selected).
  Setting it to `false` renders only the values with compact cards and hides
  the date-field name.
- **Config UI:** View → Calendar layout → **Card options** opens a dialog
  mirroring Board's Card options: a divider drag list (`Visible properties
  (above the line: shown · below: hidden)`) to order/select card properties,
  plus the checkbox "Show property names (keys) as well as values, including
  the date field name on each card". Date fields shown as events stay in the
  separate **Calendar options** button. Choices save per saved view
  (`upsert_view`) or on the database for the All pages tab
  (`set_view_options`), including inline databases.
- **Core validation/projection:** `validate_calendar_config` accepts
  `properties` (array of non-empty strings) and `show_property_names` (bool),
  rejecting other types with `calendar.*` errors. When a view has
  `visible_columns`, keys in `calendar.properties` are added to the table
  projection just like `calendar.dates` and board card properties, so hidden
  columns still render on date cards.
- **Card rendering:** each calendar card keeps its title/time and adds the
  configured properties via the same value renderer as board/list cards
  (select pills, formatted dates, numbers, checkboxes, etc.). Property values
  wrap/ellipsize within the day cell; the event field name and property names
  appear only when `show_property_names` is not false.
- **Docs:** `docs/guide/docs/03-databases.md` documents Card options, property
  names/keys and the calendar date-field name behaviour.

## Consequences

- Positive: calendar cards can surface any database property without changing
  the calendar layout or row data; card configuration matches Board's Card
  options interaction; users with many date properties can show field keys to
  tell events apart.
- Negative / costs: adding many card properties makes day cells taller and
  scroll internally; card values are derived from the currently loaded/paged
  rows. The default `show_property_names: true` adds a small date-field label
  line to cards.
- Invariants/tests: `core/tests/calendar_views.rs` pins `properties` and
  `show_property_names` persistence/validation and hidden-property projection;
  `test/calendar-view.test.ts` pins pure config/card-property helpers, inline
  config preservation, Card options dialog/UI tokens, CSS, guide and this ADR.

## Alternatives considered

- **Always show every property on cards** — rejected: day cells become
  unreadable; Board already established a per-view card-property picker.
- **Checkbox list instead of divider drag list** — rejected: the request asks
  to reuse Board's Card options configuration, including ordering/visibility
  with the divider drag list.
- **Separate calendar config columns for each display toggle** — rejected:
  keeping `properties` and `show_property_names` inside the existing
  `calendar` object follows the Board config shape and needs no schema
  migration beyond the existing `calendar_json` field.
