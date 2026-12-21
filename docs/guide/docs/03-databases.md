---
id: DOC-GUIDE-DATABASES
title: Databases
order: 3
icon: "material:table_chart"
---
# Databases

> This workspace includes a read-only **Demo: Projects** and **Demo: Tasks**
> database (in the sidebar) so you can see columns, tag sets, relations and a
> rollup in action.

Every row references a page (hidden from the sidebar): hovering a row shows
an **OPEN** button over its title cell (which also carries the row page's
icon) that opens the page, and its properties are the database's columns
with that row's values (editing them edits the cells). Every database starts with a `title` column (labelled **Name**) that
is required — it cannot be cleared; new rows start as "Untitled". Deleting a row deletes its page (deleting the database in **orphan** mode also removes its rows and their row pages; other children of the database are kept in the Library);
adding a row creates one.

A **database** is a table of rows. Its schema is a list of columns; each
row stores values per column key. Databases are stored as opaque operation
segments in `log/` and materialized into SQLite for fast reading and
querying.

## Column types

**+ Add column** opens the Notion-style property picker: enter a property
name (the column label; its key is derived from it, e.g. `Due date` →
`due_date`) and pick a type — Text, Number, Select, Multi-select, Date,
Person, Files & media, Checkbox, URL, Email, Phone, Long text, Relation,
Rollup or **Formula** (see *Formula properties* below). There is no separate Status type — a
status is just a **Select** with its options (e.g. Planned / Active / Done);
existing columns created as Status are read as Select. Picking **Relation** opens
the relation setup: choose the **related database**, tick **Limit to one
item** for a one-cardinality relation (otherwise many), and keep **Show on
the linked item** ticked to add a reverse column on the related database
(with its name, default = this database's name, and an optional one-item
limit). Picking **Rollup** opens the rollup setup: pick the **relation
property** to source from, the **property to get** on the related table,
an **aggregate** (**List** by default; also Count, Sum, Min, Max, Avg) and,
for List, the display (**Inline** or **Multiple lines**). The type is stored as `config.prop_type` on the column, and the table cell editor and the
row page property panel both render by it: checkbox toggles, select/status
are coloured pills with an option popover (options come from the other rows'
values; type to create a new one), dates use a date input, numbers validate,
URL/email validate, multi-select/person/files are tag sets. **Change type…**
in the column `⋯` menu switches an existing column's property type, and the
same menu has **Duplicate column**.

On a row page the property list is the database's columns: each row shows the
property's **icon + name** and the value (with a **+ Add property** action
adding a column to the database and a **Show N hidden properties** toggle for
columns hidden by their visibility setting). Clicking the **icon + name** (or
right-clicking the row) opens the property context menu. Its header has a
clickable **icon** (opens the icon picker), an inline-editable **property
name** (Enter commits, Escape cancels) and the property **type** (e.g.
`Level  Select`). Items: **Edit property ▸** (type-specific settings — Number
format…, Edit options…, Date options…, Relation options… or Configure
rollup…), **Change type ▸**, **Property visibility ▸** (Always show / Hide
when empty / Always hide — stored as `config.show` on the column),
**Duplicate property** (asks whether to copy **just the property** — same
type/settings, empty cells — or **the property with content** — also the
values of every row; creates a new `<key>_copy` column, label `<label> copy`
/ `copy 2`, in one batched write) and **Delete property** (asks for
confirmation — the values in every row are removed; this cannot be undone).

A database page itself has editable, non-system properties in the **properties
panel** (`⋯` menu → **Show properties panel**, also on pages): **Name** (rename
the database), **Icon** (icon picker), **Icon color** (palette) and **Cover**
(cover picker / remove). Internal bookkeeping fields (id, locked, favorite,
section, density, font, toc, max width, …) are system properties and are never
listed. When the database is locked the panel is read-only.

Storage-level `field_type`:

| `field_type` | Meaning |
| --- | --- |
| `scalar` | one value per cell: text, number, boolean (or null) |
| `set` | a set of tags/strings; add and remove independently |
| `edge_ref` | a relation: a set of ids pointing at rows or pages |
| `ordered_list` | ordered members with fractional positions |

The typed properties map to storage as: text/number/select/status/date/url/
email/phone/long_text/checkbox → `scalar`; multi-select/person/files → `set`;
relation → `edge_ref`. Columns created before this keep inferring the type
from their values. Column headers show the type icon next to the label.

Columns carry a `key` (stable identifier), a `label` (display name) and
optional `config` JSON (used by rollups and relation settings).

### Option lists (select / multi-select)

Select and Multi-select columns keep their full **option list on
the column** (`config.options: [{name, color}]`, array order = display
order); the list is the source of truth and persists even when no row uses an
option. New select-like columns start with an empty list. **Edit options…**
in the column `⋯` menu opens the option editor: add, rename (renames the
option on every row that has it), delete (removes it from every row), pick a
background color from the palette (gray, brown, orange, yellow, green, blue,
purple, pink, red) and reorder by dragging a row or with ↑/↓. Colors can be
reused on multiple options. New options default to the first unused palette
color, or — when every color is already used — the least-used color (first in
palette order on ties); you can also pick a specific color before adding. Values used by
rows that are missing from the list show under "Used in rows but not in the
list" with an **Add** button. Multi-select cells in the table show the selected options as pills; clicking
the pills (or the empty cell) opens the same checkbox option popover as row
pages (search, create) — there is no trailing "+" button. Creating an option
there or in the row page popover also stores it on the column. Commands:
`add_column_option`, `rename_column_option`, `delete_column_option`,
`set_column_option_color`, `reorder_column_options`.

## Editing

- **Column menu** — clicking a column header (or its `⋯`) opens the property
  menu: an inline name input (rename), **Change type ▸** (pick the Notion
  style property type), **Sort ▸** (Ascending / Descending / Custom order),
  **Edit options…** for select-like columns, **icon next to the name** (click
  it to pick a Material icon for the column — defaults to the type's standard
  icon; "Default icon" resets it; stored as `config.icon`), **Duplicate
  property**, **Delete property** — and for a Rollup column only,
  **Configure rollup…**. `+` in the header
  row adds a column. Drag a column header to reorder columns (a drop line
  shows where it lands; stored as `sort_order` via `reorder_columns` — row
  pages and queries follow the same order). Drag the right edge of a header
  to resize the column (60–1600 px, stored as `config.width`; double-click
  the handle to reset to the default width). **Long content ▸** in the
  column menu picks how a column handles content that does not fit:
  **Ellipsis** (default — single line, clipped with …), **Wrap** (text wraps
  within the column width; the row grows taller; Shift+Enter adds a line) or
  **Resize to fit** (the column widens to fit its widest cell). Stored as
  `config.overflow` (`ellipsis` | `wrap` | `resize`). A database table does
  not stretch to fill the view: columns without a saved width are sized to
  their content; the table spans the full width so the header and row lines
  continue all the way to the right (the columns stay content-sized — the
  remaining space is an empty filler column), and a table wider than the
  content area scrolls horizontally. The table re-fits the frame when the
  window or sidebar is resized, so maximizing from a small window makes the
  rows span the full width again without leaving the page. The table is flat — no outer frame or header block, hairline
  row separators, a page icon per row to open its page, `+ New page` to add a
  row, and `+` at the end of the header to add a column (in wide, horizontally
  scrolling tables the add-column / dots area takes a bit more room); the
  `⋮` button next to it opens the **Show / hide properties** menu and clicking
  a header opens the column menu.
- **Show / hide & order columns** — the `⋯` button after `+` in the table
  header lists the database's properties in order with a **divider line**:
  everything above the line is visible in the table (in that order),
  everything below it is hidden. Drag a property across the line to hide or
  show it, drag properties (or the line itself) to reorder them for this
  view, or drop a property on "drop here to hide" — **Show all properties**
  shows everything again. Stored on the view as `visible_columns` (the
  visible keys in order) and `hidden_columns` (the hidden keys in order); on
  the unsaved "All rows" tab it is session-only. The menu stays open while
  editing; it closes on a click outside, Escape, or clicking `⋯` again.
  Every column's menu also has **Hide column** (except the title column —
  **locked**: it is always shown, but can still be dragged to another
  position / reordered above the line).
- **Add / delete / reorder / select rows** — on row hover the title cell's
  leading page icon swaps to a **⋮⋮ drag handle** and a **selection checkbox**
  slides in (no floating controls outside the table):
  - the **⋮⋮ handle** opens the row menu on click — **Open page**, **Insert
    row above**, **Insert row below** (placed with `move_row`), **Select /
    Deselect row**, **Delete row** — and reorders on drag (a drop line shows
    where the row lands; stored as the row's `position` field);
  - the **checkbox** selects rows (it stays visible on selected rows; a bar
    shows "N rows selected" with **Delete selected** / **Clear**).
  `+ New page` at the bottom still appends a row.
- **Title column** — the first column showing the row pages' titles also shows
  each row page's icon (emoji, Material icon or image; a page glyph when the
  page has none), like Notion.
- **Edit a cell** inline: click and type; Enter commits, Escape cancels.
  Checkbox cells toggle **optimistically** (the tick appears immediately and
  saves in the background; the table is only reloaded if the active view's
  filter/sort/grouping depends on that column). Re-rendering a table keeps
  its horizontal scroll position.
  Scalars accept text; `null` clears a value. Sets take one entry at a
  time. Relation cells open a picker listing active rows and pages.
- **Rollup columns** are read-only computed values, created with the Rollup
  type (Add property → Rollup, or Change type → Rollup) and configured
  afterwards from the column menu's **Configure rollup…** (shown only on
  Rollup columns); the value is a list by default (inline comma-joined or
  one value per line).
- **Sort** a view from a column header's menu: **Sort ▸** → Ascending /
  Descending / Custom order. A sorted header shows an arrow; a small bar
  reads "Sorted by <column>" with a **↺ Custom order** button to return to
  the custom order (drag rows by their handle to change it). Sorting is a
  view setting and never changes the stored row order; while a sort is active
  row dragging is disabled until you clear it.

## Relation columns

A relation is an `edge_ref` column with `config.relation =
{ target_table, cardinality: "one"|"many", paired_column?,
display_properties?: [column keys], filter?: filter tree }`. It points at
rows of the **target database** (cardinality `one` holds at most one row;
`many` holds any number). The table cell and the row page property show the
linked rows as title chips (click a chip to open the linked page); the pencil
button (or the empty cell) opens the picker limited to the target database
(already-linked rows are hidden). Picking a candidate adds it; a `one`
relation replaces the selection. Setting a new target on a `one` column
replaces the old one. Changing the target database, the cardinality, the
reverse column or the **picker display / filter** for a relation is in the
column `⋯` menu → **Relation options…**:

- **Show in picker** — tick target properties (e.g. Employee Level and Title)
  to show them under each candidate's title in the picker
  (`display_properties`); the title is always shown. Search matches those
  values too. The same extra properties are shown on the row page of the
  linked row: under the relation's chips, one muted line per linked row
  (e.g. `FTE demand: 1.25 · Status: Done`, with the linked row's title first
  when several rows are linked).
- **Filter** — build an advanced filter over the target's columns with
  AND/OR groups (the same editor as the view filter), e.g. Soft delete =
  No, so soft-deleted rows never appear as picker candidates (`filter`,
  evaluated with the same filter rules as view filters).

**Show on the linked item** creates a regular second column on the related
database (for example `Projects` on Employees when `Projects.team` points at
Employees). Both columns stay in sync: editing the cell on either side adds
or removes the link on the other side. Removing the pair in **Relation
options…** leaves both columns' values in place as independent data.
Deleting a column unlinks its partner; duplicating a relation column gives an
unpaired copy.

Legacy `edge_ref` columns without a `relation` config keep the old
behaviour: the picker lists every active row and page. Stale targets (deleted
rows/pages) still show their raw id in API responses; the UI shows them as a
missing reference.

## Formula properties

A **Formula** property is a read-only value computed per row from an
expression in the core (Notion-style syntax). Add one via **+ Add column** →
Formula (or change an existing column's type to Formula): the editor has the
expression box with a **live preview** for a sample row (the row page's row,
or the first row of the table), the database's properties to insert into the
formula (`prop("Name")`) and the list of functions below. The column menu
(and a row page's Edit property menu) has **Edit formula…** to change it.
Formula columns work in filters/sorts like any column and show their value
in table cells, list rows, board cards and row pages. Values recompute when
rows (or related rows) change. Errors in the expression are shown in the
editor (`invalid formula: …`) and an expression that fails at runtime shows
an empty cell.

**Syntax.** Numbers, `"text"`, `true`/`false`; properties as `prop("Label")`
(label or key, case-insensitive) or the bare column key/label (`Reach *
Impact`); operators `+ - * / % ^`, comparisons `== != > >= < <=`, `and` /
`or` / `not` (or `&&`, `||`, `!`), ternary `cond ? a : b`, lists `[1, 2, 3]`.
A relation property is a **list of related rows**: `.first()`,
`.length()`, `map(Rel, current.title)`, `Rel.first().prop("Level")` /
`Rel.first().Level`, `Rel.filter(current.Stage == "Done")`,
`some(Rel, current.Active)`, `every(Rel, …)`; inside callbacks `current` is
the item (`index` is the position). Dates are date values (`parseDate`,
`now()`, `today()`, date properties); numbers, text, booleans, dates and
lists are the result types.

**Functions:** `if(cond, a, b)`, `ifs(c1, v1, c2, v2, …, default)`,
`empty(x)`, `length(t)`, `substring(t, start, end?)`, `contains(t, s)`,
`test(t, regex)`, `match(t, regex)`, `replace(t, regex, rep)`,
`replaceAll(t, regex, rep)`, `lower`, `upper`, `trim`, `repeat(t, n)`,
`format(x)`, `toNumber(x)`, `add/subtract/multiply/divide/mod/pow(a, b)`
(also `+ - * / % ^`), `min`, `max`, `sum`, `median`, `mean` (variadic or a
list), `abs`, `round(n, digits?)`, `ceil`, `floor`, `sqrt`, `cbrt`, `exp`,
`ln`, `log10`, `log2`, `sign`, `pi()`, `e()`, `now()`, `today()`,
`parseDate(text)`, `dateAdd(d, n, unit)`, `dateSubtract(d, n, unit)`,
`dateBetween(a, b, unit)` (`years|quarters|months|weeks|days|hours|minutes`),
`year/month/date/day/week/hour/minute(d)`, `timestamp(d)`,
`fromTimestamp(ms)`, `formatDate(d, "DD/MM/YYYY")`, `at(list, i)`,
`first`, `last`, `slice(l, start, end?)`, `concat`, `sort`, `reverse`,
`join(l, sep)`, `split(t, sep)`, `unique`, `includes(l, v)`,
`find/findIndex/filter/some/every/map(l, expr)` (with `current`),
`flat`, `equal(a, b)`, `unequal(a, b)`, `let(name, value, expr)`,
`lets(n1, v1, n2, v2, …, expr)`, `style(text, style…)` and
`unstyle(text, style…)`. **Styles** for `style()`: `"b"` (bold), `"i"`
(italic), `"u"` (underline), `"c"` (code), `"s"` (strikethrough) and colours
`"gray"`, `"brown"`, `"orange"`, `"yellow"`, `"green"`, `"blue"`,
`"purple"`, `"pink"`, `"red"` — add `"_background"` for a background colour
(e.g. `style("Overdue", "b", "red")`, `style("ok", "green_background")`).
Styled text keeps its styles when concatenated with `+` or restyled with
`style()`, and compares/filters as its plain text. Examples:
`upper(Stage) + ": " + format(Amount * 2)`,
`if(and(Due date < now(), Stage != "Done"), style("Overdue", "red", "b"), "")`,
`join(map(Tasks, current.title), ", ")`,
`round(Reach * Impact * Confidence / Effort, 2)` — and **jumping through
relations**: `prop("Project").first().Client.first().Name` (booking → project
→ client), `format(prop("Project").first().Budget / 1000) + "k"`,
`style(upper(prop("Project").first().Client.first().Name), "b", "blue")`.

## Locking a database

Toggle **Lock database** from the database `⋯` menu (`set_locked`). While
locked, `set_cell`, `add_row`, `delete_row`, `add_column`, `update_column`,
`delete_column`, rename, delete, icon, cover and favorite are rejected by
the core. Read commands (`table`, `query`, `search`) keep working.
Duplicating a locked database yields an unlocked copy.

## Layout options

From the database `⋯` menu pick **Density** (Compact / Normal / Comfy) and
**Font** (Sans Serif / Serif / Monospace); they are stored on the table
(`density`, `font`) and returned as `view` by `table`. A database view is
always full width — there is no max width, full-width toggle or table of
contents for databases (those are page layout options).

## Filters & views

A database can be filtered with SQL-like rules over **every column**, combined
with **AND** / **OR** and nested **query groups**. A filter only changes which
rows the table shows — filtered rows are still real data (found by the fuzzy
finder / search, editable via their row pages, present in `table` raw output).

**Views are tabs on the left of the table** (a vertical list): `All rows`, or
any saved view of the database (e.g. `People under 18` / `People over 18`),
each with its icon and name. In the sidebar a database that has saved views
shows a chevron on hover (in place of its icon, like pages with subpages);
expanding it lists its views under the database — clicking a view row opens
the database with that view selected. The selected view is saved on the database
(`active_view_id` in the op-log), so it is on the next time the database is
opened. A named view can also carry **visible columns** (hidden properties)
and a sort. When the left sidebar tabs are used and the active view is
grouped, a **Groups** index appears under the view tabs: each group row shows
an icon and its name, and clicking it scrolls to that group's section in the
table.

**Right-click a view tab** (or click the **⋯** button on the tab) for its
context menu: **Rename**, **Change icon…** (searchable Material icons, an
emoji, or Default to reset) and **Delete view**. A view's icon is saved on the
view and shown on its tab.

The **+ New view** button opens one **New view** dialog where you pick the
**view name**, **view layout** (Table / List / Board — plus the Select property
for board columns), **grouping** (column, date bucket or number range) and
**filters** (the full AND/OR rule editor) right away. The current sort order
is copied to the new view, and current group visibility/order is preserved
when grouping is unchanged.

The **Views** button in the toolbar controls the view list per database:
**View list position** — **Left tabs** (vertical list beside the table) or
**Top tabs** (horizontal tab row above the table, with a **+** to create a
view); **All rows tab** — show or hide the `All rows` tab (only offered when
the database has other views); **View list extras** — show or hide row counts
next to the tabs (e.g. `By Company (273)`; each view's count is the number of
rows matching that view's filter; `All rows` shows the table's total). **Drag a saved view tab** to reorder the tabs
(the order is saved); the **first tab** is the default view when the database
is opened (until you pick a tab, which is remembered).

**View layouts.** Each view has a layout — **Table** (the default grid),
**List** (a simple list of row titles; clicking a title opens that row's
page) or **Board** (columns per option of a single-select property; see
below). Pick it in the **Views** popover → **Layout** (Table / List /
Board): it is saved on the active view (the `All rows` tab's layout is
stored on the database). Filters, sort, grouping, row limit and the view
tabs all apply in any layout: grouped table/list views show a heading per
group with a grid/list under it, and grouped board views show **one board per
group stacked under each other** (each board's columns are the options of its
base select property).

**Board layout.** A board is based on one **Select** property (e.g. Stage or
Status — multi-select isn't offered): choosing **Board** asks which Select
property to base the boards on (**Board view** dialog → **Base on**), and
saves `board.by` on the view. If the view also has a **Group by**, the rows
are split into groups and a separate board is rendered for each group, stacked
vertically under its headline (with the group hide button and sidebar Groups
index working as in table/list views). Each option of that property becomes a column
(in the property's option order), plus a **No value** column for rows
without an option; cards show the row title (click to open the row page) and
the row page's cover image on top when enabled. Drag a card **up/down inside
its column** to reorder cards (persisted via the custom row order; a sorted
view shows a hint to clear the sort first), or drag it to another column to
set that row's property. Dropping between cards inserts it at that position;
`+` in a column header adds a new card already set to that option. **Board property…** changes the base property;
**Board options…** edits the layout settings:

- **Card size** — Small / Medium / Large (card and column width);
- **Show the page cover image on top of cards** (the row page's cover);
- **Use colored cards** — tints each card background and border from the
  color of its Select option (the board base property's option color);
  unchecked cards use the neutral panel style;
- **Properties on cards** — property checkboxes plus ↑/↓ buttons to control
  the order they appear under the card title (e.g. Client, FTE demand); the
  chosen order is saved on the board config;
- **Columns** — uncheck to hide an option's column, and reorder with ↑/↓
  (`board.hidden_options` and `board.order`; `""` is the No value column).

**List layout settings** (Views popover → **Layout** → **List layout…**):
choose which properties show in each list row and in what order. The editor
lists every property with a drag handle (⋮⋮ drag to reorder) and an eye
toggle (show/hide in the list); the title always shows first. Add
**Spacer** (fixed width in px), **Flexible spacer** (takes the remaining
space, pushing following items) or **Separator** (a divider between
properties) from the buttons at the bottom; remove them with ×. The row then
shows the title followed by the visible properties in order (select/status
as coloured pills, multi-value as chips, relation titles, etc.). Number
columns display with their column **Number format…** and the workspace
regional separators: **decimals**, **thousands separator**, **prefix/suffix**
(e.g. `$1,234.50 DKK`), **display style** — Number, Percentage (%), **Progress
bar** (value / max; a max of 10 makes 5 half) or **Donut** (small ring + the
number) — and **conditional formatting** rules (e.g. ≥ 8 red, ≥ 5 orange,
< 5 green; the first matching rule colors the number/bar/donut). The formatted
value is shown in list rows, **table cells** and **row pages**; clicking a
number cell opens the raw number for editing. Prefix and suffix render as
smaller, dimmer affixes around the number (which itself is a bit smaller and
dimmer than body text) and follow the conditional-formatting color. Dates use the regional default
date format and time format. Like the
layout, these settings are saved per view (on the database for `All rows`).

The toolbar above the table is right-aligned:
- **Filter** — opens the filter popover: each group picks **Match all (AND)**
  or **Match any (OR)**; **+ Rule** adds `[column] [operator] [value]`;
  **+ Group** adds a nested group; × removes a rule or group. Operators depend
  on the column type (text: `=`, `!=`, `contains`, `not contains`,
  `starts with`, `ends with`, `is empty`, `is not empty`; number/date: `=`,
  `!=`, `>`, `>=`, `<`, `<=`, empty/not; checkbox: `=`, `!=`; select/status:
  `=`, `!=`, empty/not; multi-select/relation: `contains`, `not contains`,
  `=`, `!=`, empty/not; `in` / `not in` for saved filters via the protocol).
  A rule on a missing/deleted column is inert (it never hides rows).
- **Apply** saves the filter as a named view (updates the active view when
  editing one; otherwise asks for a name and selects the new view) — persisted
  in the workspace op-log.
- **Apply temporarily** uses the filter for this session only (a **Temporary**
  badge shows; nothing is saved).
- **Clear filters** drops the temporary filter and returns to `All rows`.
- **Rename** / **Delete view** manage the active view; deleting the active
  view returns to `All rows`.

Negated operators never match empty cells (an empty value does not satisfy
`!=`, `not contains` or `not in`); `is empty` matches null, `""` and `[]`.
While a filter is applied, dragging rows to reorder is disabled.

## Sorting and grouping (views)

A view is a query group: **filter + sort + group by** are saved together.

- **Sort**: in the Filter popover (now the view settings popover) add one or
  more **Sort** rows (column + Ascending/Descending; reorder with ↑, remove
  with ×). Sorting a saved view applies within each group. Choosing
  **Ascending**/**Descending** in a column's `⋯` menu edits the active view's
  sort when a view is active (otherwise it is a session-only sort, as before).
- **Group by**: pick a column in the popover. The table is split into one
  sub-table per distinct value, with the value as a **headline** above its
  rows (plus a row count); missing values group under **No value**. Date
  columns let you choose the bucket — Hour, Day, Month, Year, Decade or
  Century. Number columns group by each distinct number by default, or pick
  **Range of** and enter an interval (e.g. 10 → `10–20`, `20–30`). A set or
  relation column puts a row in each member's group.
- **Grouping display**: each group appears as a section with a large headline
  (the value) and a row count. While grouping is active, the **Groups** button
  (shows a badge with the hidden count) opens an overlay: tick/untick a group
  to show/hide it (the **eye** button beside each group headline hides that
  group too), toggle **Hide ungrouped (No value) elements**, use **Show
  all** to reset, and drag a group's ⋮⋮ handle to change the order of the
  group sections. These settings are **saved per view** (on the active saved
  view; without an active view or on a locked database they apply temporarily
  for the session). Hidden groups only hide rows from the table — the rows are
  still found by search and remain in the raw table data.
- **Apply** saves the filter, sorts and group-by as one named view; **Apply
  temporarily** applies all three for the session; **Clear filters** (active
  when any of the three is set) returns to `All rows` with no sort or
  grouping. The view bar summary shows filter, grouping and sort.

## Row limit (large databases)

A database can cap how many rows it loads at a time so large tables stay fast.
Database `⋯` menu → **Row limit ▸** **50 rows**, **200 rows**, **Unlimited**
(default) or **Custom…** (any positive whole number); stored on the database
in the workspace. When not all rows are loaded a **Load more (N of M)** button
appears below the table — pressing it appends the next page (keeping your
scroll position) until everything is loaded. In a grouped view a group that is
cut off shows "x of y rows" until loaded. The limit only affects what is
shown: the fuzzy finder, search, views and row pages still see every row. The
filter popover's preview count covers loaded rows while paged ("x of loaded
rows match").

## Views

Views (`views` entities, scoped to a table via `table_id`) save a `QueryDef`
over a table: either a structured AST (`source`, `filter`, `sort`, `select`)
or a raw SQL string. Active overlays (`overlay` column) are reserved for
future branching; only the default overlay `''` is writable today.
