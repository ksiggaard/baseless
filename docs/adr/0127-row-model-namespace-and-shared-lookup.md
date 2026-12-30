# ADR-0127: Row-model namespace contract and shared label-keyed row lookup

- **Status:** accepted
- **Date:** 2026-12-29
- **Deciders:** Kasper (project owner), implementation agent
- **Related:** ADR-0010 (rows reference pages), ADR-0017 (views/projections), ADR-0120 (ID property), ADR-0118 (concurrent edits)

## Context

Database rows cross four representations: op-log fields keyed by column key,
SQLite `row_field_scalar` keyed by column key (which also stores hidden row
fields `page`, `position`, `table_id`), `table` responses keyed by column
**label** plus fixed metadata keys (`id`, `page`, `page_icon*`, `page_cover`,
`private`), and renderer helpers that read those rows.

Adding the ID property type exposed collisions in this untyped map namespace:
a column keyed `id` overwrote row metadata `id` during projection, breaking
board drag/`set_cell`/`move_row`; column keys `page`/`position`/`table_id`
could overwrite hidden row fields; labels matching metadata keys hid user
cells; grouping/filter/sort/AI-privacy/legacy-view/calendar helpers each
reimplemented key/label fallback differently; and saved-view projections
omitted hidden fields needed by renderer-side filter/sort/group/layout logic.

## Decision

- **One core owner for reserved names:** `core/src/row_model.rs` defines the
  reserved row-field keys (`page`, `position`, `table_id`), reserved response
  metadata labels (`id`, `page`, `page_icon`, `page_icon_image`,
  `page_icon_color`, `page_cover`, `private`), and the internal working-row
  metadata prefix (`__ext__/baseless/row_meta/`). All mutation validation and
  `execute_ast` projection use these helpers; `column_key_for` and its renderer
  mirror `columnKeyFor` skip reserved keys, and generated reverse-relation
  labels are made safe.
- **Reserved names are rejected, not silently reinterpreted:** `add_column`,
  `update_column`, `add_row`, and `set_cell` reject reserved keys/labels with
  clear errors; exact metadata labels are rejected while display labels such
  as uppercase `ID` remain valid. Internal working-row metadata is inserted
  under reserved internal keys and moved to the fixed response keys only at
  final projection, with metadata immune to shadowing.
- **Response projection contract:** `table` rows are label-keyed user values
  plus row metadata; visible-column projections always carry metadata, hidden
  fields required by the active view's filter/sort/group_by, board `by`,
  calendar default date fields, timeline default start dates, dashboard
  fields, row-formatting fields, and the title column. The legacy `view`
  command maps `visible_columns` keys to labels before projecting.
- **One renderer lookup:** `electron/renderer/row-value.js` (`rowValue(row,
  def)`) prefers an own label property (including explicit `null`) and only
  falls back to the key when the label property is absent. Chart, dashboard,
  summary, timeline, calendar, relation, spreadsheet export, filter/group/
  sort, database search, table summary, home, table sort and `app.js` use the
  shared helper. A static test prevents new duplicate implementations.
- **Contract/property tests:** `core/tests/row_contract.rs` exercises a
  hostile schema across every layout, legacy `view`, mutations and fresh
  replay; `core/tests/row_property.rs` runs deterministic generated
  schema/view/mutation scenarios with invariants; TS `row-value` and
  `row-property` tests cover the shared lookup and filter/sort/group behavior:
  CI (`.github/workflows/test.yml`) runs typecheck, JS tests, syntax checks
  and Rust tests on push/PR, and the release workflow gates builds on the same
  test job.

## Consequences

- Positive: row identity/page metadata and user cells can no longer shadow
  each other; label/key lookup behavior is uniform across the renderer; hidden
  layout/filter fields stay available without exposing unrelated metadata;
  regressions in this cross-cutting area are caught by contract/property tests
  and CI before release.
- Negative / costs: existing workspaces with legacy columns keyed `page`,
  `position`, or `table_id`, or labelled exactly as reserved metadata names,
  are blocked from new writes/renames rather than migrated; those names were
  already unsafe. One extra core module and renderer helper must be kept in
  sync with reserved-name lists (renderer only mirrors reserved keys for
  key derivation; core remains authoritative).
- Invariants: `row.id` is always `ROW-…`, `row.page` is `DOC-…`/null, every
  user cell is read through `rowValue` by label first, no mutation path writes
  a reserved key, and hidden fields needed by every view layout/filter/sort/
  group are projected. Tests: `row_contract`, `row_property`, `row-value`,
  `row-property`, plus existing layout/ID/privacy tests.
