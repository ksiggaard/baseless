# ADR-0017: Database filters and named views

- **Status:** accepted (popover scope split by ADR-0048; clear-filter well in ADR-0050)
- **Date:** 2026-12-20
- **Deciders:** Kasper (project owner), implementation agent

## Context

Users need SQL-like filtering of a database table over **all columns**, with
rules combined by **AND / OR** and nested **query groups**, plus saved
**named views** of the database (e.g. "People under 18" and "People over 18")
and temporary filters. Filters are part of the database's structure and must
persist in the workspace; a filter only changes which rows the view shows —
rows remain real data (searchable, editable on their row pages).

The core already had an AST executor (`execute_ast`) with a flat implicit-AND
`filters` array and a `views` table (replayable through `db::apply_op`) with no
write path, no table ownership, and no UI. Database layout options are saved
as `table` upsert fields via `create::write_table_fields_segment`.

## Decision

**Filter tree** (`args.filter`, `views.query_json.ast.filter`):

```json
{ "combinator": "and" | "or",
  "children": [ { "field": "<column key>", "op": "<op>", "value": <json> }, <group> ] }
```

- Empty group matches every row; combinator defaults to `and`. A legacy flat
  rule is accepted as a one-child AND group.
- Rules on unknown fields or with unknown ops are **inert** (dropped before
  evaluating the group; an empty group matches all). `validate_filter` (used
  by `upsert_view`) rejects unknown ops (`unknown filter op '<op>'`), unknown
  combinators, empty fields and nesting deeper than 16.
- Operators: `=`, `!=`, `contains`, `not_contains`, `starts_with`,
  `ends_with`, `>`, `>=`, `<`, `<=`, `is_empty`, `is_not_empty`, `in`,
  `not_in`. Strings are case-sensitive for equality and case-insensitive for
  substring/prefix/suffix; numbers and numeric strings compare numerically
  (`"007" == 7`); booleans coerce `"true"`/`"false"`; set and relation columns
  (relation values are resolved titles/ids, as `execute_ast` already projects)
  match when any element matches. Negated ops treat NULL/empty SQL-like: an
  empty field never matches `!=`, `not_contains`, `not_in`, `>`, …;
  `is_empty` treats null, `""`, whitespace-only and `[]` as empty (`0`/`false`
  are not empty).
- Evaluator lives in `core/src/filters.rs` (`matches_filter`,
  `validate_filter`); `execute_ast` evaluates `filter` (and legacy `filters`)
  against rows keyed by column key **before** label projection.

**Saved views** are `views` entities scoped to a table:

- `views.table_id` (SQLite column; filled from the `view` upsert op's
  `table_id`, or derived from `query.ast.source.table_id` for legacy ops; old
  rows backfilled in `db::open`).
- `query_json.ast = {source: {kind: "table", table_id}, filter?, select?,
  sort?}`. `visible_columns` is the authoritative projection (written to both
  `visible_columns_json`, which `view` projects, and `ast.select`). `sort` is
  stored, not applied by `table` (the renderer's session sort stays).
- Commands (mutating, op-log via `write_segment_ops`, overlay-gated, reject
  the readonly workspace):
  - `upsert_view {id?, tableId, name, filter?, visible_columns?, sort?}` —
    server id `VIEW-<hex>` when omitted; validates name/filter/sort; a view
    belongs to one table (`view <id> belongs to table <other>`).
  - `delete_view {id}` — del op; when it was the table's `active_view_id`,
    that is cleared in the same segment.
  - `set_view {tableId, viewId|null}` — persists `tables.active_view_id`
    (null/"" = all rows; a given view must be live and of that table).
  - A **locked** database rejects all three with
    `database <id> is locked: unlock it first`; missing targets error
    `view <id> not found` / `database <id> not found`.
- `views` lists live views (optional `tableId` filter) with
  `{id, table_id, name, layout, filter, visible_columns, sort, query}`.
- `table` returns `views` and `active_view_id`. Args: `viewId` (per-call view;
  must belong to the table — `view <id> does not belong to table <tableId>`),
  `filter` (ad-hoc tree overriding the view's filter for this call; does not
  bypass visible columns), `raw: true` (all rows, all columns). Without
  `viewId`, the persisted `active_view_id` is applied. With `visible_columns`
  the projection keeps `id`, `page`, `page_icon*` on every row so rows stay
  editable; `column_defs` still lists every column.

**Renderer:**

- `electron/renderer/filter-model.js` (pure, tested): `normalizeFilter`,
  `filterIsEmpty`, `countRules`, `describeFilter`/`describeRule`,
  `opsForColumn`, `applyFilter(rows, filter, defs)` (mirror of the core
  evaluator for label-keyed rows), `applyViewColumns`, `effectiveFilter`
  (precedence: temp filter > dirty draft > active view > empty group).
- `loadTable` calls `table` with `raw: true` and the renderer applies the
  active view locally (so preview/clear/switch never double-filter).
- View bar above the table: view `<select>` (`All rows` + saved views), Filter
  button (rule count) opening the popover, Clear filters, Rename / Delete
  view, filter summary with a Temporary badge.
- Filter popover: recursive group editor (Match all/any toggle, add
  rule/group, remove, per-type operators and value inputs, live match count);
  **Apply** saves a view (`upsert_view`, and `set_view` for a new one);
  **Apply temporarily** sets a session-only filter; **Cancel**. On a locked
  database only temporary filtering is available. Row drag-reorder is gated
  while a non-empty filter applies.

**Group-by and multi-sort** (view query group, spec §6):

- `views.query_json.ast` gains `sort: [{field, direction: "asc"|"desc"}]` (multi-column, applied to
  rows before grouping) and `group_by: {field, date?: "hour"|"day"|"month"|"year"|"decade"|"century",
  number?: {mode: "distinct"|"range", interval?: number}}` (optional). `upsert_view` validates
  `group_by` (`group_by requires field`, `unknown group_by date bucket '<x>'`,
  `unknown group_by number mode '<x>'`, `group_by.number.interval must be a positive number`).
- Grouping semantics (`filters::group_rows` / `filter-model.js::groupRows`): one group per distinct
  value, "No value" last; date buckets in UTC (`YYYY-MM-DD HH:00`, `YYYY-MM-DD`, `YYYY-MM`,
  `YYYY`, `YYYY0s` decade, `YYYY00s` century via `(y/100)*100` floor); numbers group by distinct
  value by default, or by fixed interval range (`floor(v/interval)*interval`, label `a–b`);
  sets/relations put the row in each member's group; groups sorted (date/number ascending,
  text case-insensitive, "No value" last). Sort applies within each group.
- `table` applies the view's sort to rows and returns `groups: [{key, label, rows}]` when the
  applied view (or `args.group_by`) has group_by. The renderer groups locally (`raw: true`)
  for instant updates and renders one `db-grid` sub-table per group with the value as a
  headline.
- The popover is now **View settings**: Filter (as before) + Sort (ordered `[column][asc/desc]`
  list, add/remove/reorder) + Group by (column picker; date bucket picker; number Distinct /
  Range with interval). Apply / Apply temporarily / Cancel apply filter + sort + group-by
  together. Column-menu Sort edits the active view's sort (persisted) when a view is
  active, otherwise the session sort. Drag-reorder is gated by filter, grouping or session
  sort.

**Group display** (spec §7, saved per view in `views.query_json.ast`):
`hidden_groups: ["<group key>", ...]` (kinds: the group key stringified — bucket
label for date/number groups, lowercase key for text, `""` for "No value"),
`hide_ungrouped: true` (hides the "No value" group), `group_order: ["<key>",
...]` (listed keys first, then the default order). `upsert_view` accepts and
validates them (`hidden_groups must be an array of strings`, etc.; absent keeps,
null/[] clears); `views`/`table.views` expose them; `table` marks groups
`hidden: true` and emits `group_order` first. Hidden groups are display-only —
rows stay searchable and in `raw` output. Renderer: larger group headline
(19px) with more top margin; when grouping is active a **Groups** button opens
an overlay with per-group show/hide checkboxes, the **Hide ungrouped (No
value) items** toggle, **Show all**, and a drag-and-drop order list (⋮⋮ handle;
drop line via border highlight); changes persist on the active view via
`upsert_view`, or stay temporary (Temporary badge) when no view is active or
the database is locked. An all-hidden result shows a hint.

**Row limit and Load more** (spec §8): `tables.row_limit` (nullable integer;
`set_view_options` accepts `row_limit: 50|200|null|custom positive int`;
invalid → `invalid row_limit '<n>' (expected a positive integer or null)`) is
the per-database page size (default null = unlimited; exposed by `table_view`).
`table` accepts `limit`/`offset` applied to the **displayed** set (after the
active/selected view's filter + sort + group by, in display order; `raw: true`
ignores the database `row_limit` and returns all rows unless `limit` is
passed) and returns `total`, `loaded`, `has_more`, `row_limit`; grouped
responses include `group_counts: [{key,label,total_rows,hidden}]` for every
group and per-group `total_rows`, with `groups` carrying only the page rows.
The renderer loads through the core (`table` with the active view / temporary
state) so the payload is bounded; when `has_more` is set it renders the server
rows/groups directly, shows **Load more (N of M)** and appends pages keeping
scroll; view/filter/sort/group changes reset to page 1. The database `⋯` menu
has **Row limit ▸ 50 / 200 / Unlimited / Custom…**. Hidden groups and group
order are honoured server-side too (temp group display args `hidden_groups`,
`hide_ungrouped`, `group_order` on `table`). Also fixed: `filters::group_rows`
expands array (set/relation) values into one group per member, matching the JS
helper, and segment filenames are strictly monotonic so rapid writes replay in
order (LWW).

**View tabs, toolbar, icon** (UI): views are rendered as a vertical tab list
on the left of the database table (`All rows` + saved views, each with its
icon); Filter, Groups, Clear filters and the summary sit right-aligned in a
toolbar above the table. View actions live in a context menu on the tab
(right-click, or the ⋯ button on the tab): Rename, Change icon…, Delete view.
Views carry an optional `icon` string (`"material:<name>"` or an emoji;
stored as `views.icon`, written by `upsert_view` with `icon` — absent keeps,
null/"" clears; returned by `views`/`table.views`).

**View list presentation** (per database, `set_view_options`):
`view_tabs_position` `"left"` (default, vertical list beside the table) or
`"top"` (horizontal tab row above the table). `view_tabs_visibility` was
introduced (`visible`/`auto`/`hidden`) but the auto-hide/hidden UI was
removed: the view list is always visible (`visible` is the only rendered
state; the field is still accepted for compatibility). Invalid values
rejected (`invalid view_tabs_position '<x>'`, `invalid view_tabs_visibility
'<x>'`); exposed on `table_view` and the `table` response. A **Views** button in the toolbar opens a popover to change both;
top tabs include a **+** that saves the current filter/sort/group as a new
view. Tabs sit on a subtle raised panel with an accent bar on the active tab.

**Tab order, All rows tab and default tab:** `tables.view_order_json` stores
the view tab order via `reorder_views {tableId, ids}` (validated to live views
of the table; `list_views`/`table.views` return listed ids first, then name
order). `tables.hide_all_rows` (via `set_view_options`, exposed on `table_view`
and `table`) hides the "All rows" tab when other views exist (ignored when the
database has no views). `active_view_id` semantics: stored `"__all__"` =
explicit All rows (`set_view` with null/"" writes it, so it is distinct from
"never chosen"); NULL = never chosen → the **first tab** is the default (All
rows unless it is hidden and views exist, in which case the first view);
stale view ids fall back to the first tab. The renderer never passes a viewId
to `table` — the core resolves the active view. Tabs are drag-reorderable;
the Views popover has **Show/Hide "All rows" tab** and **Show/Hide row counts**.
`tables.show_view_counts` (default true, `set_view_options`) controls the
counts shown next to each tab (`Name (N)`): `table` computes each view's count
by evaluating its filter over all table rows once (plus `all_rows_count` for
the All rows tab) and returns `views[].count` and `all_rows_count`.

**View layouts.** A view's `layout` is `"table"` (default) or `"list"`
(`upsert_view` accepts `layout`, validated `unknown view layout '<x>'
(expected table|list)`; the `views` table already had the `layout` column).
The `All rows` tab layout lives on the database: `tables.layout` via
`set_view_options` (validated `unknown layout '<x>' (expected table|list)`),
exposed on `table_view`. `table` returns `layout` — the active/selected view's
layout, else the table's. Renderer: the **Views** popover has a **Layout** section (Table / List)
setting the active view's layout via `upsert_view`, or the database layout
for `All rows` via `set_view_options`; a tab with no explicit icon
defaults to a list icon for list views. List layout renders a simple list of
row titles (page icon + title; clicking opens the row's page) — filters, sort,
grouping (a heading per group + list), row limit/Load more and view tabs
apply the same way. Future layouts (calendar, board, timeline, map, gallery,
feed) add values to the same `layout` field.

**List layout settings** (`list_items`). Each List view has its own per-row
display config: `views.query_json.ast.list_items` — an ordered array of
`{kind:"column", key, hidden?}` (property items; the title is always shown
first), `{kind:"spacer", width}` (fixed px), `{kind:"flex"}` (flexible spacer
taking remaining space) and `{kind:"separator"}` (vertical divider between
properties). `upsert_view` validates (`list_items must be an array`, `column
requires key`, `spacer requires a positive width`, `unknown list_items kind
'<x>'`; null clears, absent keeps); the `All rows` config lives on the
database (`tables.list_items_json` via `set_view_options`); `table` returns
`list_items` (active view's, else database's) and `views[]` expose it too.
Renderer: the Views popover's Layout section shows **List layout…** when the
layout is List, opening an editor popover with every property (drag handle to
reorder, eye toggle show/hide, hidden columns listed) plus **+ Spacer**,
**+ Flexible spacer**, **+ Separator** items (spacer width input, × remove).
Changes save immediately (`upsert_view` / `set_view_options`). Row rendering:
title leading + visible columns in order (select/status as pills, arrays as
chips/titles, rollups formatted), spacers/flex/separator between them.

**Number formatting and regional settings.** Number columns carry an
optional display format in `config.number = {decimals: null|0..6,
thousands?: bool, style?: "plain"|"percent", prefix?: string, suffix?:
string}` (validated on add/update column; `style: "percent"` renders value×100
with `%`; prefix/suffix wrap the formatted number; decimals fixed with
`toFixed`). Regional settings live in `workspace.json` under `regional`:
`decimal` (`.`|`,`), `thousands` (`,`|`.`|`" "`|`"'`|`""`), `date_format`
(`iso`|`euro`|`us`|`friendly`), `week_start` (0=Sunday|1=Monday), `time24`
(bool) — defaults `.`, `,`, `iso`, `1`, `true`; read via `workspace_info`
(and Electron's `workspaceInfo`) and updated with `workspace_set_regional`
(partial, validated, separators must differ). Settings → **Regional
formatting** edits them; the renderer formats numbers/dates in list values
with `number-format.js` (`formatNumber`, `formatDateRegional`). List values
use `config.number` + regional separators; date values use the regional date
format/time format. Column `⋯` → **Number format…** dialog edits
`config.number` with a live preview.

**Search cache and maintenance.** The local SQLite index gains
`search_docs(kind, entity_id, title, body, icon, icon_image, icon_color, path,
parent_id, parent_title)` (plus indexes `idx_rows_table`, `idx_columns_table`,
`idx_docref_title`): `core/src/search.rs::collect_search_docs` builds the same
searchable text as before (page body + row-page properties, database
name/columns/row values) and `rebuild_search_index` replaces the table; it runs
on `ingest`, at the end of `create::write_and_ingest` (mutations), and lazily in
`search_elements` when the table is empty. `search_elements` evaluates the same
substring/token/score/snippet logic against `search_docs` instead of reading
and parsing every markdown file per query. Commands `optimize_database`
(`PRAGMA optimize` + `ANALYZE` + `VACUUM`, returns sizes/elapsed) and
`rebuild_search_index` (`{indexed}`) are workspace commands (allowed in a
read-only workspace; they only touch the derived index). Settings is
restructured into tabs (General, Regional, Maintenance, About); Maintenance
holds Stats, **Optimize database** and **Rebuild search index**.

**Number display styles and conditional formatting.** `config.number`
extends to `style: "plain"|"percent"|"bar"|"donut"`, `max` (positive number,
default 1, fraction = value/max clamped 0..1 for bar/donut) and `rules`
(`[{op: ">",">=","<","<=","=","!=", value: number, color: string}]` — the first
matching rule colors the number/bar/donut; empty/unknown values unaffected).
`number-format.js` gains `numberFraction`, `numberRuleColor`,
`NUMBER_STYLES/NUMBER_RULE_OPS/NUMBER_RULE_COLORS`; app renders a shared
`numberDisplayNode` (formatted text, percent, bar, donut, rule color) used in
list rows, table cells and row-page number properties. Table number cells and
row-page numbers show the formatted display when not editing and switch to a
raw-number input on click (Enter/blur commits, Escape cancels). The Number
format dialog edits style, max and the conditional rule list with a live
preview. Row-page property submenus (Edit property, Change type, visibility)
now align to the clicked item.

**Column order, visibility divider and the title lock.** A view's column
layout is an ordered key list with a divider: keys above it are visible (in
that order) and keys below it are hidden (in that order). Persisted as
`visible_columns` (visible keys, in order — also the view's `ast.select`
projection, so the table's columns come back in that order) plus
`hidden_columns` (the hidden keys, in order; stored in `ast.hidden_columns`,
returned by `views`/`table.views`; a key in both lists is visible). The
renderer model lives in filter-model.js: `columnLayout` → `{keys,
visibleCount}`, `layoutDisplayKeys`/`layoutHiddenKeys`, `moveColumnInLayout`
(drag a property: reorder within a side, hide/show when crossing the line),
`setLayoutDivider` (drag the line), `layoutToView`, `toggleVisibleColumn`
(drop on the line toggles, drop on the "hide" tail hides). The title column
(`title` / `name` key) is locked visible: it can be reordered above the line
but never moved below it (`clampLayoutDivider`). On the unsaved "All rows"
tab the layout is session state (`tempColumnLayout`). The table header's `+`
add-column button and the horizontal `⋯` (more_horiz) Show / hide & order
properties menu live in one actions cell that widens to 84px in wide
(horizontally scrolling) tables and collapses to 60px when the table fits
the frame; in wide tables the actions cell (header and row action cells) is
`position: sticky` at the right edge so `+` and `⋯` stay reachable without
scrolling the table. The menu stays open while editing (closes on click
outside, Escape or ⋯ again). Every non-title column menu has Hide column.

## Consequences

- Views are workspace data (op-log persisted, portable); filtered-out rows
  remain findable through `search`/the fuzzy finder and editable via row pages.
- The filter tree is the same shape a future view `QueryDef` grouping/sort
  work will extend; grouping/aggregates and a hidden-properties UI are not
  built yet (`visible_columns` is accepted/stored/applied).
- Invariants pinned by `core/tests/filters.rs`, `core/tests/table_views.rs`,
  `core/tests/view_crud.rs`, and `test/filter-model.test.ts` (operator
  semantics, inert rules, SQL-like NULL negation, visible columns keeping row
  ids, locking/readonly, legacy view backfill, search still finds filtered
  rows, temp/draft/view precedence).
- The renderer evaluator duplicates the core evaluator in JS for live
  previews; both must stay in sync (tests pin the same expectations).

## Alternatives considered

- **A single filter tree on the table only (no views)** — rejected by the
  owner: multiple named views ("under 18" / "over 18") were requested.
- **Filters only in local UI state** — rejected: filters are part of the
  database structure and must persist.
- **Render-side only filtering via `args.filter` on every change** — kept
  for API callers (`table` applies the active view by default), but the
  renderer uses `raw: true` + local filtering so previews are instant and
  edits to the active view are not computed over already-filtered rows.
- **Store `visible_columns` only in `ast.select`** — rejected: `render_view`
  already projects from `visible_columns_json`, so both are written.
