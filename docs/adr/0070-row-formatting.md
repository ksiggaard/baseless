# ADR-0070: Database row conditional formatting

- **Status:** accepted
- **Date:** 2026-12-26
- **Deciders:** Baseless maintainers

## Context

Table and List views need a way to scan rows by state at a glance: overdue
work, expensive items, bug reports, staffing fractions, and similar
conditions over typed properties. Existing filters hide rows; they do not
style or annotate visible rows. Column-level number formatting already styles
a single number cell, but this feature styles the entire row background and
needs to work across date, number, select, multi-select, checkbox and formula
properties, including dynamic dates relative to today.

The renderer already owns a pure filter tree (`filter-model.js`) that mirrors
the core filter semantics for client-side previews, and saved views plus the
database All-pages options are persisted through `upsert_view` and
`set_view_options`. Conditional formatting should reuse those paths rather
than introduce a parallel grouping/evaluation engine.

## Decision

Store a `row_formatting` config on saved views (`views.query_json.ast`) and on
databases (`tables.row_formatting_json`) as:

```json
{
  "v": 1,
  "rules": [
    {
      "id": "RF-1a2b3c4d",
      "color": "red",
      "enabled": true,
      "filter": { "combinator": "and", "children": [
        { "field": "deadline", "op": ">", "value": { "today": true } },
        { "field": "progress", "op": "!=", "value": "Done" }
      ] }
    }
  ]
}
```

- **Scope and persistence:** `row_formatting` is returned by `table` from the
  active view when a view is selected, and from the database when All pages is
  active. A view never inherits the database's All-pages formatting. `views`
  lists each view's own config; `upsert_view` and `set_view_options` accept
  the field (respecting locks and read-only workspaces), and `null` clears it.
  Inline databases keep their own copy in page-local view config.
- **Validation and forward compatibility:** `validate_row_formatting_config`
  requires an object with at most 100 rule objects; each rule has a unique
  non-empty string id (optional if omitted), a palette colour
  (`red|orange|yellow|green|blue|purple|pink|cyan|gray|brown`), an optional
  boolean `enabled`, and a `filter` passing `filters::validate_filter`.
  Unknown keys are preserved so newer configs survive older readers.
- **Evaluation:** pure `row-formatting-model.js` normalizes configs and
  evaluates rules on label-keyed rows in the renderer with the shared
  `filter-model` evaluator. Rules run in order and the first matching enabled
  rule supplies the row colour. `{ "today": true }` is a dynamic target
  resolved to the current ISO date on each evaluation. Formatting uses
  formatting-specific `!=` semantics where empty/`null` does not equal the
  target (so `FTE != 1` matches an empty formula result), unlike regular
  filters which are SQL-like. Multi-select `=` matches set membership.
  Missing/blank-field rules are inert and never paint every row.
- **UI and rendering:** Table and List views expose **Formatting** under
  **Conditional formatting** in the **View** popover, opening a popover that
  edits the rule list (colour, enable, reorder, delete, nested filter editor
  with a **Today** date button). Table `<tr>` and
  List `.db-list-item` nodes receive the `row-formatted` class and a
  `--row-format-bg` custom property derived from the theme highlight palette.
  The core projects columns referenced by active-view formatting rules into
  rows even when hidden, so rules still work on hidden properties.

## Consequences

- Positive: one filter tree syntax and editor serves filters, widget filters
  and row formatting; formatting is live with schema changes (bound to column
  keys), works on hidden columns, and follows view/All-pages persistence.
- Negative / costs: evaluation is client-side per rendered rows, so paged
  tables only style their loaded page until **Load more**; layouts other than
  Table/List ignore the config. The stored `today` sentinel is not evaluated
  by core `filters.rs`, which only validates/persists it.
- Invariants: first matching enabled rule wins; missing-column rules stay
  inert; a saved view never inherits All-pages formatting; locks/read-only
  block writes; core tests pin persistence/validation/projection and TS tests
  pin evaluator and UI/CSS/guide wiring.

## Alternatives considered

- **Store formatting as a formula/color per column.** Rejected: the request is
  whole-row background, and per-column metadata would not compose across
  multiple property types or AND/OR groups.
- **Extend the core view filter evaluator to evaluate formatting rules.**
  Rejected: rows are already delivered to the renderer with rule fields
  projected; client evaluation avoids per-render protocol round trips and
  keeps the live preview immediate.
- **Inherit All-pages formatting in views without their own rules.** Rejected:
  view options are independent (matching calendar/dashboard/timeline), so a
  plain view stays visually plain and can switch on formatting explicitly.
