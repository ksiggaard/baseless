# ADR-0080: Formula summary blocks and sparklines

- **Status:** accepted
- **Date:** 2026-12-27
- **Deciders:** Baseless maintainers

## Context

Users want a drop-in page block that summarizes numeric/formula outputs from a
database — either as a metric or a compact sparkline — without creating a full
chart or dashboard.

## Decision

- Add a fenced ```summary code block (also accepted as `formula-summary`)
  configured by JSON through `openSummaryConfigDialog` and normalized in
  `summary-block-model.js`.
- Config: `{v, kind: "metric"|"sparkline", tableId, column, aggregation:
  sum|avg|min|max|count|last|first, title, prefix, suffix, decimals?, color}`;
  unknown keys are preserved.
- `buildSummaryData` reads a database's rows (number, formula or rollup
  column), parses numeric values including percent/formula text prefixes,
  aggregates the metric and preserves the value series for sparklines. Missing
  database/column and empty values render friendly empty/error states.
- The slash command **Formula summary / sparkline** inserts a block and opens
  settings; the block renders a metric card or SVG sparkline plus a Settings
  button. Data is read-only and updates on reload/re-render.

## Consequences

- Positive: fast, lightweight KPI/sparkline blocks on any page with no new
  core schema or protocol commands; formulas/rollups stay the source of truth.
- Negative / costs: summary config lives as JSON in a code fence (hidden from
  the rich editor except Settings); no interactive zoom/tooltips (unlike chart
  blocks) in the first version.
- Invariants/tests: `test/summary-block.test.ts` covers normalization,
  aggregation/series construction and UI/guide wiring.

## Alternatives considered

- **Extend chart blocks with a sparkline type.** Rejected: metric blocks have
  a different compact presentation and no axes/legend/zoom; a separate summary
  block keeps chart config simpler.
- **Compute summaries in the core.** Rejected: values are already present in
  table rows (including computed formula/rollup read models); client-side
  aggregation keeps the feature local and immediate.
