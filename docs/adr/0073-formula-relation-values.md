# ADR-0073: Formula columns keep row references for relation results

- **Status:** accepted
- **Date:** 2026-12-27
- **Deciders:** Baseless maintainers

## Context

Formula expressions can already traverse relations (`prop("Lead")` returns a
list of row values, `.first()` returns one row, `map`/`filter` operate on
rows). However `Val::to_json` flattened `Val::Row` to its title string, so a
formula column returning a row or relation list lost the row id/table and
rendered as plain text. Users want formulas to return real relation values
that display as clickable chips like relation cells.

## Decision

- **Stored/indexed shape:** formula values serialize row references as
  `{"$row": {"id": "<row id>", "table_id": "<table id>", "title": "<title>"}}`.
  Lists containing rows become arrays of these refs (mixed lists keep their
  other values unchanged). The shape lives only in the `row_field_formula`
  read model and `eval_formula` responses; no workspace/op-log schema changes.
- **Formula traversal:** `json_to_val` recognises `$row` objects and restores
  `Val::Row`, so another formula reading a formula column can still follow
  the relation and read properties (`prop("Lead Ref").Level`).
- **Filtering:** `filters.rs` normalises `$row` values (and arrays of them) to
  their title strings before matching, matching existing relation-column
  filter semantics; styled values keep matching by `.text`.
- **Renderer:** `formula-value-model.js` recognises single refs and lists
  containing refs. `formulaValueNode` renders them as read-only clickable
  `.formula-ref-chip` chips inside `.formula-relation` (up to 8 plus a `+N`
  overflow); clicking calls `openRefTarget(rowId, {kind:"row"})`. Plain-text
  fallbacks use target titles.
- **Scope:** formula relation values are computed, read-only and clickable;
  they are not editable relation cells and are not currently offered as
  rollup sources.

## Consequences

- Positive: a formula can substitute/filter/combine relations and still
  produce clickable relation chips; formulas can chain through formula
  relations; filters keep working by title.
- Negative / costs: stored formula values are objects rather than strings
  when they contain row refs; consumers that expect the old flattened text
  should use `to_text()`/`formulaDisplayText`. Old cached formula rows refresh
  on recompute.
- Invariants/tests: `core/tests/formulas.rs` pins `$row` JSON, traversal,
  row-page exposure and title filtering; `test/formula-relation-values.test.ts`
  pins detection/rendering model and UI/guide/ADR wiring.

## Alternatives considered

- **Keep titles only and resolve chips by title lookup.** Rejected: titles are
  not unique and disappear after renames; row ids preserve identity.
- **Add a new relation-formula field type.** Rejected: formulas remain
  `field_type: formula`; the result value carries relation refs, avoiding a
  new column type and schema migration.
