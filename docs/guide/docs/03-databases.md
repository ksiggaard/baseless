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
`due_date`) and pick a type — Text, Number, Select, Multi-select, Status,
Date, Person, Files & media, Checkbox, URL, Email, Phone, Long text,
Relation or Rollup (Formula shows as "soon"). Picking **Relation** opens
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

On a row page the property list is the database's columns (with a **+ Add
property** action adding a column to the database and a **Show N hidden
properties** toggle for columns hidden by their visibility setting); clicking
a property's **name** (or its icon) opens the property context menu — Rename,
Edit property ▸ (change type), Property visibility ▸ (Always show / Hide when
empty / Always hide — stored as `config.show` on the column), Duplicate
property (copies the column and the row's current value), Delete property
(removes the column) and Customize layout (opens the page's Layout submenu).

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

### Option lists (select / multi-select / status)

Select, Multi-select and Status columns keep their full **option list on
the column** (`config.options: [{name, color}]`, array order = display
order); the list is the source of truth and persists even when no row uses an
option. New select-like columns start with an empty list. **Edit options…**
in the column `⋯` menu opens the option editor: add, rename (renames the
option on every row that has it), delete (removes it from every row), pick a
background color from the palette (gray, brown, orange, yellow, green, blue,
purple, pink, red) and reorder by dragging a row or with ↑/↓. Values used by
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
  property**, **Configure rollup…**, **Delete property**. `+` in the header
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
  row, and `+` at the end of the header to add a column; clicking a header
  opens the column menu.
- **Add / delete / reorder / select rows** via the hover controls at the left
  edge of a row (like block controls on pages): **+** inserts a new row below
  (Ctrl/Cmd+click: above; placed with `move_row`); the **⋮⋮ handle** opens the
  **Delete row** popover on click and reorders on drag (a drop line shows
  where the row lands; stored as the row's `position` field); the **checkbox**
  selects rows (a bar shows "N rows selected" with **Delete selected** /
  **Clear**). `+ New row` at the bottom still appends a row.
- **Title column** — the first column showing the row pages' titles also shows
  each row page's icon (emoji, Material icon or image; a page glyph when the
  page has none), like Notion.
- **Edit a cell** inline: click and type; Enter commits, Escape cancels.
  Scalars accept text; `null` clears a value. Sets take one entry at a
  time. Relation cells open a picker listing active rows and pages.
- **Rollup columns** are read-only computed values, configured from the
  column menu (**Configure rollup…**) or created with the Rollup type; the
  value is a list by default (inline comma-joined or one value per line).
- **Sort** a view from a column header's menu: **Sort ▸** → Ascending /
  Descending / Custom order. A sorted header shows an arrow; a small bar
  reads "Sorted by <column>" with a **↺ Custom order** button to return to
  the custom order (drag rows by their handle to change it). Sorting is a
  view setting and never changes the stored row order; while a sort is active
  row dragging is disabled until you clear it.

## Relation columns

A relation is an `edge_ref` column with `config.relation =
{ target_table, cardinality: "one"|"many", paired_column? }`. It points at
rows of the **target database** (cardinality `one` holds at most one row;
`many` holds any number). The table cell and the row page property show the
linked rows as title chips: **×** removes a link, **+** opens a picker
limited to the target database (already-linked rows are hidden). Setting a
new target on a `one` column replaces the old one. Changing the target
database, the cardinality or the reverse column for an existing relation is
in the column `⋯` menu → **Relation options…**.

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

## Views

Views (`views` entities) save a `QueryDef` over a table: either a structured
AST (`source`, `filters`, `sort`, `select`) or a raw SQL string. Active
overlays (`overlay` column) are reserved for future branching; only the
default overlay `''` is writable today.
