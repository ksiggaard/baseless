# Database filters and named views — Design

**Date:** 2026-12-20
**Size:** project (core filter engine, view commands/storage, renderer filter bar + popover + view picker, guide, ADR-0017)
**Deciders:** Kasper (project owner), implementation agent

## Intent

Let a user filter a database table with SQL-like logic over **every column**, with
rules combined by **AND / OR** and nesting via **query groups**, and save filters
as **named views** of the database so a database can keep e.g. "People under 18"
and "People over 18" side by side. A view is a **query group**: filter, sort
(multi-column) and group-by travel together and are saved as one view. Filters
may also be used **temporarily** (a draft that is not saved) and there is
always a **Clear filters** control.

**Group-by** splits the rendered table into one sub-table per distinct value of
the chosen property, each with that value as a headline above its rows. Date
columns bucket by hour / day / month / year / decade / century; number columns
group by distinct value by default, or by a fixed interval range. Sort applies
within each group.

A filter only changes what rows the table shows. Rows remain real data: they are
still found by the fuzzy finder, still editable via their row pages, and every
other read path is unaffected.

## What exists today

- Core `execute_ast` (`core/src/protocol.rs`) supports `filters: [{field, op,
  value}]` combined by implicit AND, ops `=`, `!=`, `is_null`, `not_null`,
  `contains`, `in`, `not_in`. `table` runs a bare AST (`source.kind = table`)
  and ignores any filter/sort/select.
- Saved views exist in SQLite (`views` table: `id, name, layout, query_json,
  visible_columns_json, active_overlays_json`) and via `views`/`view` commands,
  but there is **no write command**, no table ownership, no UI, and the renderer
  never reads them. Rows are keyed by `entity_id` + `entity_type: "view"` in the
  op-log (so upserts/deletes already replay in `db::apply_op`).
- Database layout options (density/font/toc/max_width) are saved as `table`
  upsert fields via `create::write_table_fields_segment` (used by
  `set_view_options`).
- Renderer: `loadTable` → `table` command into `state.selection.data`;
  `renderEditableTable` renders `data.rows` with a client-side session sort
  (`state.tableSort`); existing popover pattern (`prop-popover`), `db-sort-bar`
  bar; `setViewOptions` exists for pages/databases.

## Decisions

### 1. Filter tree (stored shape)

A filter is a **group** node:

```json
{ "combinator": "and" | "or", "children": [ <rule> | <group> ] }
```

A **rule** is:

```json
{ "field": "<column key>", "op": "<op>", "value": <json>, "value2": <json> }
```

- An empty group (`children: []`) matches every row (equivalent to no filter).
- Empty/unknown **fields are inert** (the rule is skipped / does not hide rows)
  so a rule on a deleted or legacy column never hides data silently; the UI
  shows the rule as "missing column". Inert rules are removed before
  evaluating a group (they are neither true nor false): if that leaves the
  group empty, the group matches every row — for both AND and OR.
- `combinator` defaults to `"and"`; unknown combinators are rejected by
  validation on the view commands (and treated as AND by the evaluator).
- A legacy flat rule `{field, op, value}` (no `children`) is accepted by the
  evaluator as a one-child AND group (compat with the existing AST shape).
- An unknown **op** in an evaluator input (AST filters are not validated on
  the `query`/`view` path) is inert like an unknown field.

Operators (negated ops treat NULL as SQL does: a NULL/empty field never
matches `!=`, `not_contains`, `not_in`; it matches only `is_empty`):

| Op | Semantics |
| --- | --- |
| `=` / `!=` | equality; numbers compared numerically; number vs numeric-string coerced (`"7"` == `7`, `"007"` == `7`); booleans vs `"true"`/`"false"` coerced; other strings case-sensitive exact; relation (`edge_ref`) values are resolved titles/ids and compare against `value` (case-sensitive); set columns match when **any** element equals (and for `!=` when no element equals, and the set is non-empty) |
| `contains` / `not_contains` | substring (case-insensitive) for strings; membership for sets and edge_ref targets; `not_contains` requires non-empty field |
| `starts_with` / `ends_with` | case-insensitive string prefix/suffix; empty `value` matches non-empty strings; NULL never matches |
| `>` `>=` `<` `<=` | numeric if both sides parse as numbers, else lexicographic strings; NULL never matches; set columns: true if any element satisfies |
| `is_empty` / `is_not_empty` | empty = null, missing, `""`, `[]`, or whitespace-only string (ignores `value`); `false` and `0` are not empty |
| `in` / `not_in` | `value` is an array; any element equals (`=` comparison); `not_in` requires non-empty field; `in []` matches nothing, `not_in []` matches every non-empty field |

### 2. Evaluation (core)

Evaluation lives in a new pure module `core/src/filters.rs` (unit-tested), used
by `execute_ast`:

- `validate_filter(v) -> Result<(), String>` — structural validation: group has
  `children` array of rules/groups; rule has non-empty `field` and a known
  `op`; group combinator is `and`/`or`; depth limit 16 (error
  `"filter group nesting too deep"`); unknown op error `"unknown filter op
  '<op>'"`.
- `matches_filter(row: &Value, filter: &Value, known_fields: &HashSet<String>)
  -> bool` — `row` is the assembled row object keyed by **column key**
  (relations are the resolved title/id strings, same values `execute_ast`
  already projects; raw ids are not added). Recursive:
  - group: drop inert children (unknown field / unknown op); AND = all
    remaining children match (empty = true), OR = any child matches (empty =
    true).
- `table` applies the filter **before** projecting labels (against the
  keyed rows), and `filter-model.js`'s `applyFilter(rows, filter, columns)`
  takes `column_defs` and maps field key → column label for the renderer's
  label-keyed rows. Both evaluators implement the same table above;
  `test/filter-model.test.ts` pins the TS cases and `core/tests/filters.rs`
  the Rust ones with the same expectations.
- `execute_ast` accepts either `filters` (array = implicit AND group, for
  existing callers) **or** `filter` (a group object) in the AST; both can be
  combined (AND).
- `table` command:
  - `args.viewId` optional; when absent the table's persisted
    `active_view_id` is used (if it still names a live view of this table,
    else no view). The view must belong to the table (else error
    `"view <id> does not belong to table <tableId>"`). Its
    `query.ast.filter` filters the rows and its `visible_columns` (stored in
    `visible_columns_json`, the authoritative field `render_view` already
    reads; `upsert_view` writes both `visible_columns_json` and
    `ast.select`) projects the **display columns** when non-empty — while
    `id`, `page`, `page_icon*` stay on every row (they are always projected
    when a view has `visible_columns`, so a saved view's rows remain
    editable) and `column_defs` still lists every column.
  - `args.filter` optional: an ad-hoc filter tree overriding the view's
    filter for this call only (temporary filtering; not persisted). It
    does **not** bypass the view's `visible_columns` projection.
  - `args.raw = true`: skip the active view's filter and projection entirely
    (all rows, all columns); `views` and `active_view_id` are still returned.
  - The response gains `"views": [...]` (live views of this database, ordered
    by name: `{id, name, filter, visible_columns, sort}` where `filter` is
    the group object or an empty AND group, `visible_columns` is an array or
    null, `sort` an array or null) and `"active_view_id"` (string or null;
    null when the persisted id is not a live view of this table).
- The **selected view is persisted on the database** as a `table` field
  `active_view_id` (null / "" = all rows; stored normalized to NULL). `table`
  returns it; `set_view` sets it.

### 3. Views: storage and commands

A view belongs to one database. We store it in the existing `views` table with
the `query_json` containing:

```json
{"ast": {"source": {"kind": "table", "table_id": "<table id>"},
         "filter": { <group> },
         "select": ["<key>", ...],        // optional; visible columns (hidden props)
         "sort": [{"field": "<key>", "direction": "asc"|"desc"}]  // optional
}}
```

- Add `table_id` to the `views` SQLite table (`views.table_id TEXT` column,
  and the `db::apply_op` "view" upsert fills it from `fields.table_id`, or
  derives it from `query.ast.source.table_id` when absent — legacy view ops
  like the `VIEW-1` fixture in `core/tests/protocol.rs` still attach to their
  table). Migration in `db::open` backfills old rows from `query_json` when
  parseable. Views without a resolvable table are ignored by `table` but
  still render via `view`.
- View writes are allowed/blocked by lock like other database mutations: a
  view belongs to its table, so `upsert_view`, `delete_view` and `set_view`
  on a **locked** database are rejected with `database <id> is locked: unlock
  it first` (`delete_view` rejects if its table is locked). `upsert_view`
  updating an existing view resolves `table_id` from the stored view (a
  `tableId` arg, if given, must match or the call errors
  `"view <id> belongs to table <other>"`); `delete_view`/`set_view` of a
  missing view/table error `"view <id> not found"` / `"database <id> not
  found"`.
- New commands (all mutating → go through the overlay gate, respect
  `readonly`):
  - `upsert_view` `{id?, tableId, name, filter?, visible_columns?, sort?}` —
    creates (server-generated `VIEW-<hex>` id when omitted) or updates a view;
    validates `name` non-empty, `filter` with `validate_filter`, `sort`
    entries `{field, direction}` ∈ `asc|desc`; writes a `view` upsert op via
    `create::write_segment_ops` and ingests. `filter` defaults to an empty
    AND group; `visible_columns`/`sort` default null. Returns the stored view
    (`{id, table_id, name, filter, visible_columns, sort}`).
  - `delete_view` `{id}` — soft-deletes the view; when it was the table's
    `active_view_id`, clears that in the same segment (table upsert with
    `active_view_id: null` + view del op).
  - `set_view` `{tableId, viewId|null}` — persists `active_view_id` on the
    table (null/empty = all rows; a given `viewId` must be a live view of the
    table). Returns `{"active_view_id": <id|null>}`.
  - `views` command gains an optional `tableId` arg (filters by table) and
    returns each view's `table_id` and parsed `query`.
- `view` (render a saved view) keeps its `visible_columns` projection (it is
  the escape hatch; rows are read-only there), and works unchanged for legacy
  views.
- The "All rows" option is not a stored view: `viewId = null` means no filter;
  `table` returns all rows. A named view with an empty filter is still a
  view and counts as "filter applied" for drag/reorder gating only when a
  filter is non-empty (empty filter = no filter for that check).

### 4. Renderer

Pure helpers in `electron/renderer/filter-model.js` (+ `.d.ts`, tests in
`test/filter-model.test.ts`):

- `emptyGroup()`, `emptyRule()`, `normalizeFilter(f)` (fill defaults, drop
  invalid nodes), `filterIsEmpty(f)`, `countRules(f)`, `describeFilter(f,
  columns)` → human summary string ("Status is Open and Priority is High"),
  `describeRule(rule, columns)`, `opsForColumn(def)` → list of operator ids
  for the column's property type.
- `applyFilter(rows, filter, columnDefs)` — client-side evaluator with the same
  semantics as core, for live preview in the popover; rows are label-keyed
  (as `table` returns them), `applyFilter` maps rule field key → label via
  `columnDefs`.

Data source & state (ruling on preview):
- `table` accepts `raw: true`, which skips the saved active view's filter and
  projection and returns all rows plus the `views` metadata and
  `active_view_id`. The renderer's `loadTable` calls `table` with `raw: true`
  and derives the displayed rows from the full set with `applyFilter` /
  `applyViewColumns`, so previews/apply/clear are instantaneous and never
  double-filter. Server-side `table` without `raw` still applies the active
  view (for API callers); the persisted `active_view_id` remains the shared
  truth.
- Session state: `state.tableView[tableId] = { activeViewId, draft: filter
  tree | null, tempFilter: filter tree | null, dirty: boolean }` seeded from
  the `table` response (`active_view_id`, `views`); a temp filter overrides the
  active view's filter until cleared. `filter-model.js` gains
  `effectiveFilter(state, views)` → the tree that should be shown (temp →
  draft-dirty → active view → empty) and `applyViewColumns(rows, view)`.
- **View bar above the table** (above `db-sort-bar`): a view `<select>`
  ("All rows" + saved views by name; picking one calls `set_view` and updates
  state), a **Filter** button opening the popover (shows rule count when
  non-empty), **Clear filters** button shown when the effective filter is
  non-empty or a temp filter is set (clears temp/draft; if a saved view is
  active, calls `set_view` with null → "All rows"), and when a saved view is
  active: **Rename** / **Delete view** (inline prompt/confirm).
- **Filter popover** (`prop-popover` styled, anchored to the Filter button,
  fixed/positioned like `openColumnMenu`): recursive group editor — each group
  shows a **Match all (AND) / Match any (OR)** toggle and its children; rows
  are `[field select][op select][value input(s)][×]`, nested groups indented
  with their own toggle/remove. **+ Add rule**, **+ Add group**. Operator list
  from `opsForColumn`; value input by column type (number input for numbers,
  true/false select for checkbox, date input for dates, text otherwise; a
  select-like column offers its option names via `<datalist>`). Footer:
  **Apply** (saves: if an active saved view is being edited → `upsert_view`
  with the new filter; else prompts for a name in the popover and calls
  `upsert_view`, then selects it via `set_view`), **Apply temporarily**
  (sets the temp filter for this session only), **Cancel**. Editing shows a
  live preview of matching row count.
- **Clear filters** always visible when a filter is active (saved or temp).
- Row reordering via drag is disabled while a non-empty effective filter
  applies (toast "Filtered view — clear the filter to reorder rows"); sorts
  remain client-side session state (unchanged).
- Locked/readonly database: the view bar/view select and popover's save
  actions are disabled; **Apply temporarily** still works (draft overlays
  only, session state); attempting a core write shows the core error toast.

### 5. Guide + ADR + version

- Guide `03-databases.md`: Filters & views section (filter bar, AND/OR groups,
  operators, saved views, temporary filter, Clear filters, rows remain real).
- Guide `07-commands.md`: `upsert_view`, `delete_view`, `set_view`, `table`
  gains `viewId`, `filter`, `views`, `active_view_id`; `views` gains
  `tableId`; filter tree shape and operators.
- ADR `0017-database-filters-and-views.md` + index row.
- Version bump `0.2.1` → `0.2.2` in `package.json` and `docs/guide/workspace.json`.

### 6. Group-by and multi-sort (view query group)

A view's definition (`views.query_json.ast`) is a query group:

```json
{
  "source": {"kind": "table", "table_id": "<id>"},
  "filter": { <group> },
  "select": ["<key>", ...],
  "sort": [{"field": "<key>", "direction": "asc"|"desc"}],
  "group_by": {
    "field": "<column key>",
    "date": "hour"|"day"|"month"|"year"|"decade"|"century",   // date columns
    "number": {"mode": "distinct"|"range", "interval": <number>} // number columns
  }
}
```

- `group_by` is optional/null (no grouping). `date` defaults to `"day"` when
  absent on a date column; `number.mode` defaults to `"distinct"`; `range`
  requires a positive `interval` (error `"group_by.number.interval must be a
  positive number"`). A `field` on a grid/unsupported column groups by the
  stringified value (distinct). Unknown fields group all rows under "No value"
  (inert, never hide rows).
- **Date buckets** (value in the row is `YYYY-MM-DD` or ISO datetime; parsed
  in UTC): hour `YYYY-MM-DD HH:00`, day `YYYY-MM-DD`, month `YYYY-MM`,
  year `YYYY`, decade `YYYY0s` (e.g. `1990s`), century `YYYYc` (e.g.
  `1900s`/`2000s`); missing/unparseable → "No value".
- **Number buckets**: distinct → the number as the label (sorted
  numerically); range → `floor(v / interval) * interval` as the lower bound,
  labelled `<a>–<b>` where `b = a + interval` (integers shown without
  decimals when integral); non-numeric/missing → "No value".
- Other column types (text/select/status/checkbox/relation/set/person): one
  group per distinct value (sets/relations: a row appears in each of its
  distinct member values; empty → "No value").
- **Order of groups**: date buckets and number buckets sorted ascending by
  bucket; text-like values sorted case-insensitively; "No value" last.
- **Rows within a group**: the view's `sort` list (multi-column, `asc`/`desc`)
  applies within each group; no sort → the table's custom row order.
- **Core**: `filters::group_rows(rows, group_by, defs)` and
  `filters::sort_rows(rows, sort, defs)` produce
  `groups: [{key, label, rows}]`; `table` returns `groups` (and `rows` = the
  flattened filtered rows) when the active/selected view has `group_by`;
  `execute_ast` applies `sort` (multi-column) server-side too. `upsert_view`
  accepts and validates `group_by`; `views`/`table.views` include `group_by`.
- **Renderer**: `filter-model.js` gains `groupRows(rows, groupBy, defs)` and
  `sortRows(rows, sorts, defs)` mirroring core (used with `raw: true` data so
  grouping is instant), plus `normalizeGroupBy(g)` and
  `describeGroupBy(g, defs)`. The table renders one section per group:
  headline (`<label> · <n> rows`) above an editable `db-grid` sub-table
  sharing the column headers/widths; empty label group headlines show
  "No value". A grouped view disables row drag-reorder (like a filter).
- **View settings popover** (replaces/extents the filter popover): *Filter*
  (existing group editor) + **Sort** list (add/remove/reorder rows of
  `[column][asc/desc]`, multi-column) + **Group by** (column select, date
  bucket select, number mode Distinct/Range + interval input). Apply saves the
  view's filter + sorts + group_by; Apply temporarily applies all three for the
  session. The view bar summary shows the group-by column too.
- **Header sort**: clicking a column header with a view active edits that
  view's sort (replacing the session-only `state.tableSort`); with no view
  active it remains a session sort as today. Multi-sort in the view replaces
  the single session sort.

### 7. Group display: hide groups, hide ungrouped, drag-drop group order

- Styling: group headline larger (18px, 650 weight) with more space above each
  group section (`.db-group` top margin ~22px, headline padding up). Row count
  stays small/muted beside the label.
- Saved per view (in `views.query_json.ast`, written by `upsert_view`, returned
  in `views`/`table.views` and applied by `table` server-side too):
  - `hidden_groups: [<group key string>, ...]` — groups hidden in the
    rendered table. Matched by the group's **key** stringified (for date/number
    buckets that is the bucket label; for text it is the lowercase compare
    key; the no-value group's key is `""`). Rows stay real data (searchable,
    `raw: true`, editable via row pages).
  - `hide_ungrouped: true` — convenience flag hiding the "No value" group (it
    is equivalent to including the no-value key in `hidden_groups`, but is a
    dedicated toggle in the overlay; stored separately so the overlay reads
    clearly).
  - `group_order: [<group key string>, ...]` — saved display order of groups;
    groups not listed follow the default ordering (date/number ascending,
    text case-insensitive, "No value" last).
- `groups` returned by `table`: each group still `{key, label, rows}`; also
  `hidden: true` when the group is hidden by the applied view's
  `hidden_groups`/`hide_ungrouped` (the group stays in `groups` so API callers
  can see it; the renderer filters hidden ones out of the sections). Groups are
  emitted in the view's `group_order` first, then defaults.
- Renderer:
  - `filter-model.js`: `normalizeGroupDisplay(view)` → `{hidden: Set<string>,
    hideUngrouped: boolean, order: string[]}`, `groupKeyString(g)` (key →
    string key: `""` for null), `applyGroupDisplay(groups, display)` → visible
    ordered groups + hidden count, `reorderGroups(order, fromKey, toKey)` →
    new order array (pure, tested). `groupRows` output keys are unchanged.
  - View bar: when grouping is active, a **Groups** button (shows hidden count
    badge) opens the Groups popover:
    - checklist of every group (checkbox = shown; unticking hides), built from
      the *unhidden full group list* (groups are still computed from all rows);
    - **Hide ungrouped (No value) items** checkbox;
    - **Show all** button;
    - **Order** list: each group row has a ⋮⋮ drag handle; dragging reorders
      (drop line, same pattern as row/column drag); reordering updates the
      local order immediately.
    - Changes are applied to the active view via `upsert_view` (immediately on
      toggle/reorder when a saved view is active; temporary session state
      when no view is active or locked), then the table re-renders. A
      temporary state is shown with the Temporary badge; Clear filters clears
      it too.
  - Hidden groups are not rendered; if all groups are hidden the table shows
    "All groups hidden — use Groups to show them."

### 8. Row limit and Load more (large databases)

Large workspaces need a bound on how many rows a table materialises and
renders. A per-database **row limit** controls the page size.

- **Setting**: `tables.row_limit` (nullable integer) — default `null`
  (unlimited; existing behaviour). `set_view_options` accepts
  `row_limit`: `50`, `200`, `null` (unlimited) or a custom positive integer
  (`invalid row_limit '<n>' (expected a positive integer or null)` otherwise).
  `table_view` returns `row_limit`. The database `⋯` menu has
  **Row limit ▸** 50 / 200 / Unlimited / **Custom…** (prompt for a positive
  integer).
- **`table` paging args** (applied to the **displayed** set, i.e. after the
  active/selected view's filter + sort + group by, in display order — a
  grouped table cuts 50 rows total, not 50 per group):
  - `limit`: positive integer page size (overrides the database `row_limit`
    for this call; `raw: true` still returns every row unless `limit` is
    passed).
  - `offset`: non-negative page offset (default 0).
  - Response gains `total` (all rows in the table after filtering, before
    paging), `loaded` (rows returned in this response), `has_more` (boolean),
    and `row_limit` (the effective database setting).
  - Without `raw`, the default page size is the table's `row_limit` (null =
    all rows); with `raw: true` and no `limit` everything is returned (the
    renderer asks raw only when unlimited, see below).
  - `groups` (when grouping) contains only the rows of the page; each group's
    `rows` are page rows and `total_rows` is the group's full count; the
    response also carries `group_counts: [{key,label,total_rows}]` for the
    Groups overlay so hidden/empty groups remain listed.
  - Filtering `total`/`has_more`: `total` is the number of rows matching the
    applied filter (not just the page).
- **Renderer**:
  - Session state `state.tablePage[tableId]` = `{limit}` (the current loaded
    page size; starts at the table's `row_limit` or null = all).
  - When the dataset is small or `limit` is null, behaviour is unchanged
    (local filter/sort/group over all rows). When a limit applies and the
    filter/sort/group are **saved view (or temporary state) driven**, the
    renderer asks the core for a page (`table` with `raw: false` + the active
    view, or `filter`/`sort`/`group_by` args for temporary state, plus
    `limit`/`offset`), and renders the returned `rows`/`groups` directly;
    **Load more** requests the next page (`offset = loaded`) and appends
    (rows or group rows; group `total_rows` drives the counts), keeping the
    scroll position. A filter/sort/group change while paginated resets to
    page 1 (re-fetch).
  - **Load more** button: shown below the table whenever `has_more` is true —
    "Load more (N of M)" (N loaded of M total). Loading appends in pages of
    `limit` (default 50/200 per the database setting; custom value honoured).
  - Filter popover preview count: when paginated, the count shown is
    "x of loaded" (the local preview), with a note that counts cover loaded
    rows until Load more.
  - Rows still remain real data: `search`, `raw` table, views, and row pages
    see everything.
- **Core perf**: `ordered_row_ids` and `execute_ast` stay as they are but the
  response payload and DOM are bounded by `limit`; `table` is only asked for
  a page in the paginated path.

### 9. View list presentation: left/right tabs, auto-hide, hidden, view button

- Per-database table fields (in `tables`, via `set_view_options`, returned by
  `table_view` and `table`): `view_tabs_position`: `"left"` (default) or
  `"top"` (horizontal tabs above the table, database-style); `view_tabs_visibility`:
  `"visible"` (default), `"auto"` (auto-hide: revealed on hover) or `"hidden"`.
  Validation: unknown values rejected (`invalid view_tabs_position '<x>'`,
  `invalid view_tabs_visibility '<x>'`).
- **View button** in the right-aligned toolbar above the table (next to
  Filter/Groups) opens a **Views** popover: Position — Left tabs / Top tabs;
  Visibility — Visible / Auto-hide / Hidden. Changes call `set_view_options`.
- **Left tabs** (current): vertical list; with `auto` it collapses to a thin
  hover strip on the left edge of the database area and slides/appears on
  hover (and stays while the pointer is over the strip/tabs); with `hidden`
  it is not rendered (the Views button still opens the popover to restore it).
- **Top tabs**: horizontal tab row above the toolbar/table, each tab showing
  icon + name; a **+** at the end opens the view settings popover to save the
  current filter/sort/group as a new named view. Same context menu on tabs.
  With `auto`, the tab row is collapsed to a thin hover strip above the table
  and appears on hover; with `hidden` it is not rendered.
- **Visual weight** (modest): tab list on a slightly raised panel
  (`background`, hairline border, radius); active tab gets an accent bar
  (left edge for vertical tabs, bottom edge for top tabs) and stronger label;
  hover states unchanged.
- A "+" button for new views (horizontal mode) is optional in vertical mode
  (the Filter popover Apply already creates them); adding it in both is fine
  if simple — it opens the view settings popover in "new view" mode.

## Tests

- Rust `core/tests/filters.rs` (new):
  1. `filters` evaluator: `=`, `!=`, `contains`, `not_contains`,
     `starts_with`, `ends_with`, `>`, `>=`, `<`, `<=`, `is_empty`,
     `is_not_empty`, `in`, `not_in` across text/number/boolean/set/relation
     columns.
  2. nested groups: AND/OR precedence, empty group matches all, empty OR group
     matches all, unknown/missing field inert, legacy flat rule compat.
  3. `table` with `args.filter` returns only matching rows; `viewId` applies the
     saved view's filter + visible columns; `args.filter` overrides saved.
  4. `upsert_view` / `set_view` / `delete_view` persistence: fresh replay sees
     views; `active_view_id` persisted on the table op-log; validation errors
     (empty name, unknown op, deep nesting); locked/readonly reject; deleting
     the active view clears `active_view_id`.
  5. fuzzy finder / `search` still finds filtered-out rows (they are real
     data): create rows, apply a filter view, `search` for a hidden row finds
     it; `view`/`query` unaffected.
  6. guide docs test remains green; `views` table migration (`table_id`
     column added to an old DB).
- TS `test/filter-model.test.ts`: `normalizeFilter`, `filterIsEmpty`,
  `countRules`, `describeFilter`, `applyFilter` parity with the Rust semantics
  (including nested AND/OR groups, relation titles, sets, empties), operator
  list per column type.

## Approaches considered

- **A. Filter saved on the `tables` record + views as `QueryDef` rows**
  (chosen): the active view id is a simple table field (survives restart, syncs
  with the workspace), views are `views` entities with `table_id` (already
  replayable through `db::apply_op` and reusable by the future views work).
- B. Store a single filter tree on the table only (no views) — rejected by the
  owner: multiple named views wanted ("under 18" / "over 18").
- C. Filters only in local UI state — rejected: filters are part of the
  database structure and must persist.

## Out of scope

- Aggregate group-by (SQL `GROUP BY` with count/sum/avg) and nested/multi-level
  grouping (one level for now); named numeric buckets (fixed interval only);
  hiding columns UI (`visible_columns` is accepted/stored/applied, no UI yet).
- Reordering rows across groups by drag (only group *order* is draggable).
- Filtering via raw SQL in the UI (the SQL console remains).
- Column-level formulas (`Formula` type).
- Client-side re-implementation of sort; the existing session sort stays.
