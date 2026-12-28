# ADR-0019: Formula property type (database-inspired expression language)

- **Status:** accepted
- **Date:** 2026-12-20
- **Deciders:** owner (product) + implementer

## Context

The owner wants formula properties: per-row expressions that can read the
row's properties, fetch properties from related rows, merge outputs,
calculate numbers and evaluate conditions — inspired by database formulas.
The owner is a developer and accepts a technical syntax for advanced use.

## Decision

- **Property type `formula`**: columns with `field_type: "formula"` and
  `config: { prop_type: "formula", formula: { expr } }`, validated by
  `formula::validate_formula_config` (non-empty `expr`, parseable). Added to
  `COLUMN_PROPERTY_TYPES` (core) and `PROPERTY_TYPES` (renderer; the old
  disabled "soon" stub is gone).
- **Engine** in `core/src/formula.rs` (only implementation; the renderer
  never parses formulas): lexer + Pratt parser (`^` right-assoc, unary,
  postfix member/method calls, ternary, `and`/`or`/`not` + `&&`/`||`/`!`,
  lists `[...]`) and an evaluator over values
  `Null | Bool | Num | Text | Date(ms) | List | Row{id,table_id,title}`.
  Standard built-ins: `if/ifs`, `let/lets`, `empty`, `length`,
  `substring`, `contains`, `test/match/replace/replaceAll` (Rust `regex`
  crate), `lower/upper/trim/repeat/format/toNumber`, arithmetic + math
  functions, date functions (`now/today/parseDate/dateAdd/dateSubtract/
  dateBetween/year/month/date/day/week/hour/minute/timestamp/fromTimestamp/
  formatDate`), list functions (`at/first/last/slice/concat/sort/reverse/
  join/split/unique/includes/flat`), callbacks `map/filter/find/findIndex/
  some/every` with `current`/`index`, `equal/unequal`. Properties are read
  via `prop("Label")` (key or label, case-insensitive) or bare identifiers;
  a relation property is a list of `Row` values; `.prop("X")` / `.X` reads
  a related row's property (resolved through the row's table columns);
  `title`/`name`/`current.title` give the row title.
- **Computed storage**: `row_field_formula(row_id, overlay, field_key,
  value_json, computed_at)` read model, recomputed on ingest alongside
  rollups (`recompute_all_formulas` whenever any formula column exists and
  rows/columns changed). The value JSON is exposed in `table` rows, in
  `page` `row_properties` (`type: "formula"`) and is used by filters/sorts.
- **Preview**: protocol command `eval_formula {expr, tableId?, rowId?}` →
  `{value, display, type}` evaluated with `DbCtx` for the row. The formula
  dialog (`openFormulaDialog`, column menu **Edit formula…**, add-column
  Formula, row-page Edit property) shows a debounced live preview for the
  row page's row or the first table row, the properties to insert, and the
  function list.
- **Display**: read-only in table cells, list rows, board cards and row
  pages (`formatFormulaValue`: numbers with the column's number format +
  regional separators, booleans ✓/—, lists comma-joined, empty → —).

## Consequences

- Positive: formulas computed once in core (consistent in UI and API),
  relations traversable, filters/sorts work on formula values.
- Negative / costs: `regex` added to core dependencies; recompute on every
  ingest pass when formulas exist (same class as rollups); date math in
  UTC; months/years approximated (30.4375 / 365 days like JS).
- Invariants: `core/tests/formulas.rs` (engine semantics, dates, lists,
  lambdas, validation, table/row page/eval_formula, relation traversal,
  recompute on change, filter on formula column).

## Alternatives considered

- **Evaluate formulas in the renderer only** — rejected: lists, boards,
  filters/sorts and API consumers all need the value; the core already
  computes rollups the same way.
- **A general JS/Python expression sandbox** — rejected: heavy, unsafe and
  not database-like; a small purpose-built language is enough for the common
  cases and stays deterministic.
- **Store formula results as ordinary cell values** — rejected: derived
  data in the op-log would go stale; read-model storage matches rollups.

## Update (0.2.45): `style()` / `unstyle()` and multi-hop relation jumps

- `Val::Styled(text, styles)` — `style(text, style1, …)` validates names
  (`b i u c s`, colours `gray brown orange yellow green blue purple pink red`,
  plus aliases bold/italic(s)/underline/code/strikethrough and the
  `_background` suffix); `unstyle(text, …)` drops all or listed styles.
  Styled values behave as text everywhere (`==`, `length`, `format`,
  filters); `+` concatenation unions styles. JSON: `{"$style": [...],
  "text": "..."}`; `filters.rs::match_rule` unwraps styled objects to text so
  filtering works. The renderer renders styled values as spans
  (`formulaValueNode`; classes `fst-b/i/u/c/s` + colours/background).
- Multi-hop relation traversal (`prop("Project").first().Client.first().Name`)
  works with the existing Row access; pinned by
  `formula_related_row_jumps_and_formatting` (Booking → Project → Client,
  formatting with `upper`/`format`, restyled text, filtering on styled text,
  recompute when the third-hop value changes).
