# ADR-0092: Database table column summaries footer

- **Status:** accepted
- **Date:** 2026-12-28
- **Deciders:** Kasper (project owner)
- **Extends:** ADR-0017 (saved views), ADR-0018 (board view pattern), ADR-0060 (calendar view)

## Context

Database tables show rows, filters, sorts, grouping and row formatting, but no
footer calculations. Users want a footer line under tables (inactive by
default) where each column can compute a relevant summary — sums/averages for
numbers, unique/filled/empty counts generally, most common values, checkbox
counts and earliest/latest dates. In grouped tables the summary should appear
under each group and only count that group's visible rows; filters must narrow
the counted rows. Summary choices belong to the view (or All pages) and inline
databases should support them too.

## Decision

- **Config shape:** `summaries` is an optional object mapping column keys to
  an aggregation id: `filled`, `empty`, `unique`, `sum`, `avg`, `median`,
  `min`, `max`, `most_common`, `checked`, `unchecked`, `percent_checked`,
  `earliest`, `latest`, `total_items`, `unique_items`. Absent/null means no
  active summaries; an empty object is valid. Saved on a view in
  `views.query_json.ast.summaries` and on the database All pages config in the
  new `tables.summaries_json` column (auto-added by the disposable-index
  ensure pass). `upsert_view` and `set_view_options` accept/validate
  `summaries` through `validate_summaries_config`; null clears, absent keeps.
  The table response and `views` list expose `summaries` (active view wins
  over All pages, plain views do not inherit the database config).
- **Renderer model:** `electron/renderer/table-summary-model.js` (pure, tested)
  provides `normalizeSummaries`, `summaryOptionsForColumn` (type-aware menu
  options; buttons have none), `summaryAggregation`, and
  `computeColumnSummary`. Empty cells are ignored for numeric/date/unique
  calculations; `0` is a value; multi-select arrays count as cell values for
  unique fill/empty and expose total/unique item counts; checkbox summaries
  count checked/unchecked/percent over all table rows.
- **Table UI:** table layout renders a `tfoot` `.db-summary-row` line under
  every table grid (including each group's sub-table). Cells are inactive by
  default; hovering reveals a subtle plus button. Clicking a footer cell (or
  **Summary below table** in the column menu) opens a type-aware
  `.column-summary-menu` with **No summary** and the column's allowed
  calculations. Active cells show the short label + value (number sums use
  the column's Number format; averages/medians default to up to 2 decimals;
  dates use the regional date format; most-common select values use a pill
  and occurrence count). Summaries are calculated from `gridRows` — the rows
  actually rendered after filters, search, grouping and paging/load-more — so
  each group footer counts its group's visible rows. Choices save on the
  active view (`upsert_view`) or database All pages (`set_view_options`), with
  inline databases storing them in their local view/base config.
- **Docs/tests:** `docs/guide/docs/03-databases.md` documents the footer,
  type-aware calculations, grouping and filter behaviour.
  `core/tests/table_summaries.rs` pins config round-trip, validation,
  view-vs-All-pages precedence and lock/readonly checks;
  `test/table-summaries.test.ts` pins the pure model, inline config, UI/CSS
  wiring, guide and this ADR.

## Consequences

- Positive: quick at-a-glance totals and counts without duplicating rows or
  formula-summary blocks; grouped tables get per-group subtotals; choices are
  per view; no data mutation or schema change to columns/rows.
- Negative / costs: calculations run in the renderer over loaded rows (paged
  tables summarize loaded visible rows, matching the table); only Table layout
  renders the footer; very large datasets rely on the view row limit.
- Invariants: inactive columns render blank footer cells; only allowed
  aggregations per column type are offered; hidden/non-visible columns are not
  rendered in the footer; summary writes respect locks/read-only.

## Alternatives considered

- **Store summaries on columns in the database schema:** rejected — footer
  calculations are view presentation and different table views may want
  different aggregates; per-view/All-pages config matches calendar/board
  options.
- **Compute summaries in the core over all filtered rows ignoring paging:**
  rejected for now — the requirement is to count rows visible in the table;
  renderer-side calculation keeps inline databases and live edits simple.
- **Show a summary row only after enabling a global toggle:** rejected — the
  slim inactive footer line is always present and hover reveals the picker,
  making the feature discoverable while staying visually quiet.
