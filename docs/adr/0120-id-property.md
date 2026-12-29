# ADR-0120: ID property type with configurable affixes

- **Status:** accepted
- **Date:** 2026-12-29
- **Deciders:** Kasper (project owner)
- **Extends:** ADR-0010 (row pages), ADR-0018 (status removal)

## Context

`ID` was already listed in the renderer's property type picker, but adding a
column configured as `prop_type: "id"` failed validation in the core and had
no generation behaviour. The Ideas Board asked for a unique, non-editable ID
per page/row inside a database, with optional text appended or prepended
around the generated ID (for example `PRE-{ID}-APP`).

## Decision

- Core accepts `id` as a scalar column `config.prop_type`. `config.id` is an
  optional object with string `prefix` and `suffix` fields; non-string values
  are rejected.
- On row/page creation (`add_row`), every ID column gets a generated value
  `prefix + token + suffix`, where `token` is the row id without `ROW-`,
  uppercased. Row ids are unique per database, so values are unique; caller
  or template values for ID columns are ignored.
- Existing rows are backfilled when an ID column is added to a database or
  when an existing column is converted to `id`, using the same formula.
- Generated IDs are immutable: `set_cell` / `set_row_property` (and commands
  built on them such as bulk edits) reject writes to an ID column. Later
  prefix/suffix changes affect only newly created rows; existing IDs follow
  their documents.
- Renderer exposes **ID options…** with Prefix/Suffix inputs and a live
  `PRE-{ID}-APP` preview, shows ID cells and row-page properties read-only,
  and no longer lets the type picker silently create a broken column.

## Consequences

- Positive: unique user-facing IDs without a counter or extra table; IDs are
  stable across edits, renames, sync and config changes; no corruption from
  accidental edits.
- Negative / costs: token length equals the row id's 6 hex characters; ID
  columns always generate on row creation, so manual imports cannot supply
  their own values; changing an existing column to ID backfills existing
  rows (overwriting old values) and is one-way for those values.
- Invariants: ID values are generated only on creation/backfill and never
  written through cell edits; every ID column value is unique per database.

## Alternatives considered

- **Sequential counter:** friendlier short numbers (`1, 2, 3`), but needs
  transactional counter state replicated through the op log and gets gaps on
  delete; rejected in favour of deriving from the existing unique row id.
- **Random UUID text:** longer than needed for a human-facing ID and the row
  id already provides a collision-resistant unique token.
- **Editable ID cells:** rejected by requirement — IDs follow the document.
