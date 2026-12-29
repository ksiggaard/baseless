---
id: DOC-GUIDE-DATABASES
title: Databases
order: 3
icon: "material:table_chart"
section: SEC-DOCS
---
# Databases

A database is a collection of pages with the same columns — like a spreadsheet
that knows about dates, tags, people, places and links to other databases.
Use databases for projects, tasks, books, clients, recipes, inventory or
anything else you want to sort, filter and update.

The bundled guide's **Demos** section includes read-only **Clients**,
**People**, **Projects** and **Tasks** databases so you can
see everything on this page in action. Every demo page has a page of its own:
hover a page and open its drag handle menu to choose **Open page**, hold
`Ctrl/Cmd` and click the page name, or click a relation chip, to open it.
## ID properties

Add an **ID** property to give every page in a database a unique, generated
identifier. Choose **Prefix** and/or **Suffix** in the ID property options —
for example prefix `PRE-` and suffix `-APP` produces values like
`PRE-{ID}-APP`. The ID is generated when the page (row) is created, is unique
within the database, and follows the document: it cannot be edited manually
and stays the same if you later change the prefix/suffix or rename the page.
Adding an ID property to a database with existing rows fills in IDs for them;
new rows use the current affixes.


## Database capabilities at a glance

Baseless databases are more than a grid. Beyond typed columns you can:

- build **Table, List, Board, Calendar, Dashboard and Timeline** views with
  multiple sorts, nested AND/OR filters, date/number grouping, group
  visibility/order, temporary view search, conditional row backgrounds,
  custom tabs/icons and **Open pages as** page/modal/side-panel modes;
- organise each page's properties with shared **sections, tabs, sizes and
  display modes** (cards, stat tiles, callouts, meters, linked-record
  galleries), pin key properties above tabs, and copy or import/export the
  layout as JSON;
- add **page templates** with preset properties, default title and content,
  including dynamic `@prop`, `@date` and `@page` references;
- create **relations, forward/inbound rollups and formulas** (including
  formula results that stay clickable relation links);
- embed **inline databases** with page-local views, and add **buttons**,
  **formula summary/sparkline blocks** and **chart blocks** to any page;
- create throw-away **extended databases** for review or campaign-specific
  columns that share the source pages without changing the source schema;
- use **locking, privacy and read-only** controls, plus export/import to
  Excel (`.xlsx`) and OpenDocument (`.ods`) spreadsheets.

## Selecting many pages

You can select several pages at once in **Table** and **List** views: drag
diagonally across rows to draw a selection box. In Table view start on a cell's
background, a non-editable cell, its empty right-hand area or the empty space
around/below the table; in List view start on any list row or the empty space
below the list. Every page touched by the box is selected, and a bar appears
for bulk actions. Hold `Ctrl/Cmd` while dragging to add pages to the existing
selection. Hold `Shift` while dragging to invert (toggle) the touched pages
against the current selection — selected pages are removed and unselected
pages are added. In Table view you can also click a page's checkbox to toggle
a single page; use **Clear** in the selection bar to clear the selection.

With pages selected, click **Set properties…** in the selection bar to apply
values to all selected pages at once. Tick the properties you want to change
and enter a value for each (empty text clears the value; date, number,
checkbox, select and multi-select fields use type-aware inputs). The dialog
also includes **Page icon** — use **Choose icon…** to set the same icon (and
optional icon colour) on every selected page, or **Clear icon** to remove
their icons. Only ticked properties and a chosen icon are changed.

## Pages in databases

Every item in a database is a page. That gives you the best of both
worlds: a compact table for scanning and a full page for notes about one
item.

- Hover a page's title cell: its page icon turns into a larger drag handle.
  Drag it to reorder pages, or click it for page actions (**Open page**, insert
  above/below, select, delete). **Open page** follows the view's **Open pages
  as** setting (page, modal or right side panel). You can also hold `Ctrl/Cmd`
  and click a page's name to open the page directly in a new tab.
- Right-click a page in **Table** or **List** view for its context menu:
  **Open page**, **Open in new tab**, **Pull out of database…**, **Insert page
  above/below**, **Select page**, **Copy link** and **Delete page**. Right-click
  inside an editable cell keeps the normal text editing menu.
- On a database page, the database columns appear as editable properties under
  the title. The title itself appears once at the top; it is not repeated in
  the properties list. Editing a property there updates the cell in the
  database, and editing the cell updates the page.
- The **Name** (title) column is the page's title: editing the table cell
  or the page title keeps both in sync. It is required and cannot be
  empty; new pages start as *Untitled* until you give them a name. You can
  rename the property, but it cannot be deleted, hidden or changed to another
  type.
- Deleting a page also deletes its content. Deleting a database in orphan
  mode keeps other child pages but removes the database's pages.
- To keep a database page as an ordinary page, use **Pull out of database…**
  from the page `⋯` menu or the page's row/card menu. Choose **Sidebar (top
  level)** or **Inside a page** as its new home. The page content is kept, but
  its database properties and values are lost and it disappears from the
  database (and any extension siblings).
- **Locked page properties** (the built-in id, timestamps, author and
  favourite fields) are only offered in the page properties panel on ordinary
  pages. Database pages and template pages derive their attributes from the
  database columns, so that panel and its menu toggle are not shown there.

## Creating a database

The database's top bar `⋯` menu includes **Delete database**. Deleting asks
for confirmation and permanently removes the database together with its pages.

1. Press `Ctrl/Cmd + N` and choose **Database**.
2. Click **+ Add column** in the header row to add columns. Start with a
   **Name** column and add the columns you need.
3. Click **+ New page** to add pages.
4. Click a cell to edit it, then press `Enter` or click away to save.
5. Resize columns by dragging the right edge of a header; drag a header to
   reorder columns.

## Extended databases (throw-away extra columns)

An **extended database** (extension) is a disposable set of extra properties
attached to an existing source database without changing the source schema or
values. The classic example is an **Employees** database with yearly
**Performance Review 2025** and **Performance Review 2026** extensions: each
review adds its own fields (performance descriptor, growth potential, impact of
loss, retention risk) while sharing the same employee pages.

1. Open the source database and choose **Create extension…** from its `⋯`
   menu. Give it a name such as **Performance Review 2025**.
2. The extension opens with an **Extension of …** banner and appears nested
   under its source in the sidebar. Click the source name in the banner to
   jump back to the source database.
3. Add columns to the extension with **+ Add column** as usual, then edit the
   extra cells. The source's own columns appear first with a lock badge and
   are **read-only** here.
4. Add pages from either database. A page added in the extension is the same
   canonical source page, so it appears in the source and every sibling
   extension immediately. Source edits and new pages also appear in every
   extension.

How extensions behave:

- Extend a database from its `⋯` menu or via the `create_extension` command
  (`sourceTableId`, `title`). Only one level is allowed: you cannot extend an
  extension.
- Multiple sibling extensions of the same source are independent: each owns its
  own extra columns and values, and siblings may reuse the same extra
  key/label. Extra columns cannot collide with source columns (key exact;
  label case-insensitive/trimmed), and source columns cannot collide with live
  extension columns.
- The extension shows the source columns first as inherited, **read-only**
  properties, followed by its own editable columns. Source page additions,
  edits and deletions appear immediately in every extension.
- Editing a source page's cell from an extension is rejected as read-only.
  Edit inherited values from the source database; edit extra values in the
  extension.
- Extension extra columns do not support **Formula** or **Rollup** types and
  cannot create reverse relation columns. A relation from an extension to a
  normal database is allowed; a relation targeting an extension is rejected.
- Deleting a page from an extension warns first: it deletes the single
  canonical source page (also used by every sibling and the source). Deleting
  a source page that carries extension data also warns first and lists the
  affected extensions. Confirm the warning to proceed.
- **Discard extension** (banner button or `⋯` menu) deletes only the
  extension's extra columns, values, saved views and table metadata. Source
  pages, source columns and sibling extensions are untouched. Deleting the
  source database discards all of its extensions too. A locked extension (or
  locked source) blocks edits, discard and merge.
- **Merge into source…** is the explicit escape hatch that folds the
  extension's columns and values into its source. A preview dialog shows the
  columns, how many pages carry values, and any column key/label collisions;
  collisions block the merge. Confirming moves the extension columns to the
  source (keeping column ids), copies live values into normal source cells,
  removes the qualified extension values, deletes extension views and deletes
  the extension itself. Once merged, those properties are permanent source
  columns. Extension cells are edited from the extension view; source page
  property panels show source properties.
- Technical storage: extension extra columns live with the extension table in
  the change log, and their values are stored on the canonical source page
  under reserved `__ext__/<extensionId>/<key>` field keys. User column keys
  beginning with `__ext__/` are reserved and rejected. The source schema and
  values remain clean; replaying the log recreates the same extension and
  discard/merge state.

## Importing and exporting spreadsheets

Databases can import from and export to Excel (`.xlsx`) and OpenDocument
spreadsheets (`.ods`). Open the database's `⋯` menu and choose **Import data…**
or **Export data**.

Importing never changes anything until you confirm the dry run:

1. Choose a spreadsheet file. If it has multiple sheets, choose which sheet to
   import.
2. Choose the header row, the first and last data rows, which columns to
   include, and the Baseless type for each column. Columns that already exist
   in the database are matched by name and keep their existing type.
3. Choose how each page gets its required title: use one column, build a title
   from a pattern such as `{First} {Last}`, or create a unique ID with a
   prefix. If no title/name column exists, pick one of these options.
4. Review the **dry run** preview. It shows the pages, new/existing columns and
   any conflicting cells or duplicate titles; go back to adjust choices or
   confirm to import anyway.

Export writes the full database (all columns and pages, not just the current
filtered view) to a single-sheet `.xlsx` or `.ods` workbook.

## Column types

Choose a type when you add a column, or change it later from the column
menu's **Change type…** option. Baseless converts existing values where it
can.

| Type | Best for |
| --- | --- |
| **Text** | Short names, codes, one-line notes |
| **Long text** | Paragraphs, descriptions, bullet points |
| **Number** | Scores, budgets, quantities, percentages |
| **Select** | Status, priority, category — one choice from a list |
| **Multi-select** | Tags or categories — several choices from a list |
| **Checkbox** | Done / not done, yes / no |
| **Date** | Due dates, deadlines, appointments, date ranges |
| **URL**, **Email**, **Phone** | Contact and link fields, with validation |
| **Files & media** | Attachments and files |
| **Relation** | A link to pages in another database (or the same database) |
| **Rollup** | A calculated summary of values over a relation |
| **Formula** | A calculated value from the other columns in the page |
| **Button** | Runs an action flow (dialog inputs, variables, branches, database actions) |
| **Place** | A location with an optional map pin |

There is no separate Status type: a status is simply a **Select** column with
options such as *Planned*, *Active* and *Done*.

### Select and multi-select options

Select and multi-select columns keep their own option list, so all options
are available even when no page currently uses them.

- Click the column header menu and choose **Edit options…**.
- Add options, rename them (every page updates automatically), delete them or
  drag to reorder.
- Pick a background colour for each option from the palette. New options
  automatically get the first unused colour, or the least-used colour when
  all colours are in use. Colours can be shared.
- If old pages contain a value that is not in the option list, it appears
  under **Used in pages but not in the list** with an **Add** button.

In a multi-select cell, the selected options show as coloured pills. Click
the pills or an empty cell to open the checkbox option picker; you can search
or create a new option there too. In a select cell, click the value to choose
an existing option or type a new one. Option pickers show each option name once
in its configured pill colour, and the selected value above (on a page or
card) uses that same option colour.

### Numbers

Number columns can be formatted from the column menu's **Number format…**
dialog:

- decimal places (auto or 0–6);
- thousands separators;
- Number or **Percentage** style;
- an optional prefix or suffix, such as `$` or ` DKK`;
- optional **bar** or **donut** display with a maximum value and colour
  rules (for example, turn red when a number is below a threshold).

Formatting only changes how the value looks; the stored number stays the
same. The demo Tasks database uses a bar display for **Points**.

### Dates

Date columns support three formats:

- **Date** — `2026-12-19`
- **Date & time** — `2026-12-19T14:30`
- **Date range** — a start and end date

Open the column menu → **Date options…** to choose the format, how values are
displayed and whether new pages get a default date. **Date display** can be:

- **Human readable** — `Dec 19, 2026`
- **ISO** — `2026-12-19`
- **Custom pattern** — for example `DD/MM/YYYY` or `YYYY-MM-DD HH:mm`

With a custom pattern, typing a date follows the same order as the pattern
(for example `19-12-2026` for `DD-MM-YYYY`). New pages can have no default,
a fixed date, or a **dynamic** date relative to today: Today, Tomorrow,
Yesterday, in one week, in one month or in one year. The date popover for
cells and page properties uses the same format and shows a familiar calendar
picker for human-readable and ISO displays.

**Recurring dates** are an optional setting in **Date options…**: tick
**Recurring** and choose **Every** N days, weeks, months or years (for example
every year for a birthday, or every 2 weeks for a repeating event). The stored
date is the starting point; the calendar view repeats occurrences from that
date onward every X days, weeks, months or years. Months and years clamp to
shorter months (Jan 31 repeats on Feb 28; a Feb 29 birthday appears on Feb 28
in non-leap years). Date ranges repeat with the same span, datetimes keep
their time, and no occurrence appears before the stored date. This setting
affects the calendar view (including the Overall calendar) only — stored
values and other views stay unchanged. Leave **Recurring** unticked for a
normal single date.

### Column summaries

Table layout has a slim summary line under the table. It is inactive by
default; hover a footer cell (or open a column's menu → **Summary below
table**) to choose a calculation for that column. Choices are saved on the
active view, or on the database for the **All pages** view, and inline
databases support the same footer.

Calculations adapt to the column type:

- **Number / numeric formula / rollup** — **Sum**, **Average**, **Median**,
  **Min**, **Max**, **Count filled**, **Count empty**, **Count unique**.
- **Text, URL, email, phone, long text, place, files, relation** — **Count
  filled**, **Count empty**, **Count unique** (files and relations also
  **Total items**).
- **Select** — count filled/empty/unique and **Most common**.
- **Multi-select** — count filled/empty/unique, **Unique items**, **Total
  items** and **Most common**.
- **Checkbox** — **Checked**, **Unchecked** and **Percent checked**.
- **Date / created / last edited** — **Earliest**, **Latest**, count
  filled/empty/unique.
- **Button** columns have no summary options.

Numeric summaries follow the column's number format, dates follow the
workspace regional date format, and active footer cells show the calculation
name and value. Empty cells are ignored for sums, averages, min/max, dates and
unique counts (zero is a real value). In grouped tables the footer appears
below **each group** and counts only that group's rows. If a filter or search
is active, only the rows visible in the table are counted (including the
current **Load more** page), and hidden groups are excluded. Choose **No
summary** in the footer menu to turn a cell off again.

### Long text display

Long text columns can be displayed as:

- **Paragraph** — normal block of text;
- **Bullets** — each line becomes a bullet;
- **One-liner** — compact single line.

Choose the display shape in the column menu or from the page property menu.
The text itself is unchanged; only its display changes.

### Places

A **Place** value stores a location with an optional label, such as
`Copenhagen @ 55.6761,12.5683`. Click a place cell or property to open a map
picker: drag to pan, scroll or use the +/− buttons to zoom, click the map to
drop a pin, or search for an address or place. You can also type coordinates
in decimal, directional or degrees/minutes/seconds formats. An internet
connection is needed for map tiles and search; you can still type coordinates
offline.

### Links, contacts and date ranges

- **URL**, **Email** and **Phone** values show as clickable links on page
  properties. URLs open in your browser; `mailto:` and `tel:` links open your
  mail app or phone handler. Use the pencil button beside a link to edit it.
- **Date range** properties show the start and end dates as `start → end` and
  edit in a single two-date popover.

## Working with columns

Click a column header (or its `⋯`) to open the column menu. From there you
can:

- rename the column with an inline name field;
- change its type;
- choose its type icon (or reset to the default icon);
- configure type-specific options such as number formats, select options,
  date options, relation options or rollup/formula settings;
- sort ascending or descending;
- choose **Long content** behaviour: **Ellipsis** (default), **Wrap** (text
  wraps and cells grow taller) or **Resize to fit** (column grows to its
  widest cell);
- duplicate the column — either just the property/settings or with all cell
  values copied as well;
- delete the column, after confirmation. Deleting a column removes its
  values from every page.

Column width can be changed by dragging the header edge (60–1600 px);
double-click the resize handle to reset it. The `⋯`/hide menu after the `+`
column button shows all properties with a divider: properties above the
line are visible and in order, properties below are hidden. Drag properties
across the line to show or hide them, or click **Show all properties** to
reset. On the unsaved **All pages** tab, visibility changes are temporary for
the session; save a view to keep them.

The title column is the page's title. It can be renamed, moved and
resized, but it cannot be deleted, hidden or changed to another type. On a
page the title appears once at the top and is not repeated in the
properties list.

## Pages and cells

- Click a cell to edit it. For long text cells, `Shift + Enter` adds a line.
- Click a checkbox to toggle it.
- Select and multi-select cells open an option picker.
- Date cells open a date picker; place cells open the map picker; relation
  cells open a relation picker.
- Hover a page to see its drag handle `⋮⋮`; drag pages to reorder them, and
  use the page menu for actions such as opening the page or deleting the
  page.
- The database's accented `+ New page` split button sits above the database at the upper right (in the view toolbar) and adds a page directly.

### Organizing page properties

Every page in a database shares one property layout. On a database page, click
**Organize properties** above the properties list to arrange the columns for
all pages of that database.

- **Sections** group related properties under a heading. Add named sections,
  reorder them, and move properties between sections or up/down within a
  section.
- **Tabs** place sections inside page tabs. Add tabs, assign each section to
  a tab (or leave it untabled so it stays visible above the tabs), and switch
  tabs directly on the page.
- **Property size** can be **Normal**, **Large** (bigger value and emphasis),
  or **Full width** (label above a full-width value).
- **Display mode** can be **Default**, **Compact** (denser rows), **Card**
  (a bordered card block), **Stat tile** (a big KPI-style number or result),
  **Callout** (an accented side-bar block for formula text and warnings),
  **Meter** (a progress bar derived from a number, percentage or formula
  result), or **Linked records** (a responsive card gallery for relation
  properties and formula relation values; click a card to open the linked
  page).
- **Drag-and-drop organizer** — drag tabs, sections and property rows by their
  handles to reorder them or move properties between sections; arrows and
  **Move to…** remain as keyboard-accessible fallbacks.
- **Section columns and collapse** — a section can use **2 columns** for
  compact fields (full-width properties and callouts span both columns;
  narrow screens fall back to one column). **Collapsed** saves a section as
  collapsed by default; clicking a section's chevron on a page toggles it for
  the session.
- **Add property into a section** — each visible section header has a `+`
  action that adds a database column directly at the end of that section and
  saves the layout. The global **+ Add property** still appends to the first
  section.
- **Pinned properties** — the **Pin above tabs** button on a property row
  pins it above the tabs so it stays visible on every tab and page in the
  database. Pinned
  properties are removed from their normal section while pinned; use **Unpin
  property** to return them.
- **Conditional styling** — the palette button on a property row opens style
  rules (`>=`, `>`, `<=`, `<`, `=`, `!=`, `contains`) with a themed colour.
  The first matching rule colours Stat tiles, Callouts and Meters (and
  accents Cards); the theme accent is the fallback. Rules are saved in the
  database page layout.
- **Copy layout and JSON** — **Copy from database…** copies tabs, sections,
  sizes, modes and style rules from another database for matching columns;
  **Export JSON** / **Import JSON** share the layout through a clipboard
  modal. Save is always explicit and the source database is unchanged.
- **Rollup number formatting** — numeric rollups (Count, Sum, Min, Max, Avg)
  can use **Number format…** with decimals, separators, prefix/suffix,
  percentage, bar/donut display and colour rules. Raw values remain numeric
  for sorting, filtering and formulas; List rollups stay text.
- The layout is saved on the database — every page in it uses the same
  sections, tabs, sizes, styles and display modes. **Reset to default**
  returns to the original flat property list in column order. New columns are
  appended automatically; deleted columns are dropped. The default with no
  saved layout is unchanged from the classic property list.

## Page templates

Any database can have **0 or more page templates**. A template stores a new
page's initial **content** (all block types, including inline databases),
**title**, and **preset properties**.

- Open **Templates…** from the database `⋯` menu, or choose **Manage
  templates…** from the `+ New page` dropdown. Click **+ New template** (or
  **+ New template…** in the `+ New page` dropdown) to create and open the
  template page directly — there is no separate creation popup. The template
  page looks and works like a database page: edit its title (the template
  name), set preset values on the database's properties, and use the page
  block editor to define its content blocks (all block types, including inline
  databases and tables). Use the banner at the top to set the **New page title**
  and whether the template is the **Default template for new pages**.
- One template can be marked **Default**. New pages created from the primary
  `+ New page` button — and from quick-add actions such as board column `+`,
  group `+` and board card creation — use the default template automatically.
- The `+ New page` button is a split button: the main action uses the default
  template (or a blank page when no default exists), and its `▾` dropdown lets
  you create a page from a specific template or choose **Blank page** to skip
  every template.
- Template pages are hidden from the sidebar, Library and search; they are
  managed from their database. Editing a template page directly changes the
  properties, new-page title, default flag and content blocks copied into
  future pages, not existing pages.

### Dynamic references

Inside a template's title, preset properties or content you can use
references that resolve when a new page is created:

| Reference | Resolved value |
| --- | --- |
| `@prop.Status` | the value of a property by column key or label (case-insensitive; labels with spaces work too) |
| `@page.title` | the new page's resolved title |
| `@date.today`, `@date.yesterday`, `@date.tomorrow` | date as `YYYY-MM-DD` (UTC) |
| `@date.now` | date and time as `YYYY-MM-DD HH:MM:SS` (UTC) |
| `@date.<today\|now…>.year`, `.month`, `.day`, `.hour`, `.minute`, `.second` | that date/time component (e.g. `@date.today.year`) |
| `@date.now.timezone` | `UTC` |

`@@` writes a literal `@`. Unknown `@prop.…` names are left untouched so
typos stay visible. New-page values passed by the database context (for
example the board column being added to) override preset properties.

## Adding pages in filtered and grouped views

When you add a page with **+ New page** while a filter is active, Baseless fills
in matching values automatically where it can — for example a **Select**,
**Multi-select** or **Checkbox** column, or simple number/text rules. Adding a
page from a board column or a group's **+** button also sets that group's value,
and inserting a page next to another page in a grouped view copies the group
value.

Rules that depend on dates or timestamps, formulas or rollups are left alone
because they cannot be chosen reliably; the new page then follows the normal
empty/default values for those columns.

## Inline databases

Pages can embed a database directly: type `/inline-database` on an empty line
and choose whether to **use an existing database** or **create a new one** as
a child of the page.

- An inline database supports the same six view layouts (**Table**, **List**,
  **Board**, **Calendar**, **Dashboard** and **Timeline**), filters, grouping,
  conditional row formatting, open-page modes and editing as a full database.
- Its **views belong to that page only** — creating, renaming or changing an
  inline view does not add it to the actual database. The pages and columns are
  still the database's real data, so edits show up everywhere.
- Use the **Open** button above an inline database to open the database in its
  full view.
- Open the block handle menu and choose **Full width** to let an inline
  database use almost the full page width (with room for the block controls);
  the setting is remembered on that block.
- In the sidebar, an inline database appears under its page like a subpage,
  with its page-local views listed beneath it like a database's views.
  Clicking the database or one of those view links opens the database and
  view outside the page.

## View types: table, list, board, calendar, dashboard and timeline

A database can have several **views** — different ways of looking at the
same pages. The tabs at the top of a database show the saved views, starting
with **All pages** (the default raw table). You can switch between views even
in a read-only workspace or a locked database; the view choice is then
temporary for the session rather than saved to the database.

Click **+** next to the view tabs (or the new-view action) to create a view.
The dialog lets you choose:

- a **name**;
- a **layout**: **Table**, **List**, **Board**, **Calendar**, **Dashboard** or **Timeline**;
- **grouping** — group pages by a Select column, a date bucket or a number
  range;
- **filters** — show only pages matching conditions.

In **Table** and **List** views, a **Search visible columns…** box at the top
of the view does a quick case-insensitive text search across the title and all
currently visible columns (hidden columns are not searched). The search is
**temporary**: it is not saved to the view, clears when you switch views, and
can be cleared with Escape or the × button.

The **Filter** button opens a popover for filter rules only. You can apply a
filter temporarily with **Apply temporarily** to preview it without changing
anything; on **All pages** **New view…** opens the new-view dialog with those
rules so you can name and save the view. If you apply a temporary filter while
an existing saved view is selected, open **Filter** and choose **Save view**
to add those changes to that view. View name, **Sort** and **Group by** live
in the **View** popover, not in **Filter**.

The same pages appear in every view; changing a cell in one view changes it
everywhere.

### Table view

The classic grid. Click a cell to edit inline, drag column edges to resize,
drag column headers to reorder, and drag a page's title handle to reorder
pages in the database's custom order. Sorting by a column temporarily
overrides custom drag order; clear the sort (or choose **Custom order**) to
drag freely again. Use **Column settings** under **Table options** in the
**View** popover to show, hide and reorder columns; the **Search visible
columns…** box searches the title and visible cells without changing the
view. New pages inherit matching filters, groups and templates as described
above. Good for editing lots of data at once.
Editing a cell in Table view updates just that cell and the summary footer in
place when the view's filter/sort/grouping does not depend on that column;
views that depend on the edited column, or tables with computed columns or
conditional row formatting, reload to stay accurate. Large tables render their
rows in chunks: only the first chunk is created initially, and more rows load
automatically as you scroll near the bottom (or click **Show more rows** in the
table). This keeps opening, scrolling and editing large databases responsive.
The database **Page limit** setting and its **Load more** paging continue to
work alongside this.

When the table is wider than its frame, subtle fades and arrow buttons appear
on the sides that still have more columns; click an arrow to scroll that way.
Drag diagonally to select pages for bulk editing (see **Selecting many
pages**), or open **Formatting → Conditional formatting** to colour whole
page backgrounds from filter rules.

### List view

A compact list layout that shows each page as a tidy line with selected
properties. Open **List options** under **List layout** in the **View** popover
to arrange properties, spacers, flexible spacers and separators with drag
handles. Everything above the divider line is visible and everything below is
hidden; drag items across the line (or drag the line) to show or hide them.
List view supports the same temporary visible-column search, grouping,
sorting, filters, row-marquee selection/bulk editing, conditional row
formatting and **Open pages as** modes as Table view; clicking a page opens
its page.

### Board view

A kanban-style board groups cards into columns by a **Select** column (for
example Status: Planned, Active, Done).

- Open **Column options** under **Board layout** in the **View** popover to
  pick the base Select property (the board columns) and control their
  visibility and order. Open **Card options** in the same section to choose
  card size (Small, Medium, Large), whether cards show the page cover image,
  colored cards, and which properties are visible on cards. Choosing Board in
  the new-view dialog also asks for the base Select property.
- Right-click a card for its context menu: **Open page**, **Open in new tab**,
  **Move card to column** (opens a side submenu listing the board's columns;
  picking one sets the card's Select value), and **Delete card** (deleted pages
  are removed). Move and delete are hidden when the
  database is locked or read-only.
- Click a card to open its page according to the view's **Open pages as**
  setting (see View tabs and view options below): a normal **Page**, a centered
  **Modal**, or a **Side panel** that slides in from the right edge and stays
  locked to the right side at about half the screen width. When the AI
  assistant sidebar is open on the right, the page side panel is pushed in and
  stays stuck to the AI sidebar's side, so both sidebars remain visible
  beside each other. With the custom window top bar enabled, side panels and
  the AI sidebar start below the top bar so its tabs and controls stay clear.
  Modal and side panel share the same toolbar controls in the upper right:
  favourite star, page `⋯` menu, **Open as full page** (the open-in-full
  icon) and close. In both presentations the controls float transparently over
  the top of the page, so a cover image starts flush at the very top; the side
  panel has square corners while the centered modal keeps rounded corners. The
  page keeps its cover and icon
  controls (also available from the page `⋯` menu), and clicking outside the
  overlay dismisses it. **Open as full page** leaves the overlay and opens the
  page in the normal full page view (with sidebar and tabs).
- Drag cards up and down within a column to reorder them, or drag a card to
  another column to change its Select value. When the board is wider than its
  frame, drag a card over the left or right edge fade/arrow to auto-scroll
  the board.
- **Card options** manages card size, cover image, colored cards and visible
  card properties. **Column options** manages the base Select property and
  board column visibility and order. Both use drag handles with a divider
  line: everything above the line is shown/visible, everything below is
  hidden. Drag items across the line (or drag the line) to show or hide them;
  there are no checkboxes or arrow buttons. Both overlays have **Back** to
  return to the **View** menu.
- The **Projects** database has a **Board** view you can click to see
  this in action.

### Calendar view

A month calendar that places each page on day cells according to its date
properties. **Every date format and range is supported**:

- **Date** values appear on that day.
- **Date & time** values appear on their day with their time shown on the event.
- **Date range** values span every day from the start date to the end date
  (an open-ended range appears on its start date). Multi-day events show
  continuation styling across the days they cover.
- **Recurring dates** repeat from their stored date according to the date
  column's optional **Recurring** setting — for example a yearly birthday or
  every X days, weeks, months or years. Recurring events show a repeat icon,
  and previous/next month jumps take their occurrences into account.

Open **Calendar options** under **Calendar layout** in the **View** popover to
choose **which date fields appear in the calendar**. All date properties
(Date, Date & time, date ranges, and any created/edited time date properties)
are shown by default; tick or untick them to control the events. The choice is
saved on the active view, or on the database for the All pages tab, and
inline databases support the same calendar layout and options.

Open **Card options** in the same **Calendar layout** section to choose
**which properties are shown on the date cards**. It uses the same divider
drag list as **Board → Card options**: drag properties above the line to show
them on cards and below the line to hide them, and drag to reorder. The
checkbox **Show property names (keys) as well as values, including the date
field name on each card** controls whether each card property shows its
property name/key beside the value and whether the event's source date field
name appears on the card. Turn it off for compact value-only cards. This is
useful when a database has many date properties and one row produces several
calendar cards. Card options are saved per view (or per database for the All
pages tab) just like the date-field selection.

Hover a day cell and click its **+** button (or click the day cell itself) to
**add a page on that date**. If multiple date fields are shown as calendar
events, a chooser asks **which date property** should be set; if only one date
field is shown, that field is set automatically. The date value follows the
property's format: **Date** gets the day, **Date & time** gets that day at
00:00, and **Date range** becomes a single-day range. New pages also use the
normal template, filter and group defaults. When the database has no date
properties — or no date fields are selected for the calendar — the calendar is
empty and does **not** allow adding rows through day clicks; use the normal
**+ New page** button instead.

Use the calendar navigation arrows and **Today** to move around: **|<** and
**>|** jump to the previous/next non-empty month (the next month that has
events), while **<** and **>** move one month at a time; they are disabled
when there is no earlier/later month with events. Click **Go to…** to open
the **Go to date** overlay and enter a year and month to jump straight there.
The first day of the week follows the workspace's regional setting. Click an
event card to open its page using the view's **Open pages as** setting.
Filters, sorts and row limits still apply to the pages included in the
calendar. If a database has no date properties, the calendar shows a hint to
add a Date column.

### Dashboard view

A **Dashboard** view shows a responsive grid of live **widgets** — charts and
single-value **metrics** — computed from the rows of its database. Widgets are
not snapshots: every render resolves them against the database's current
columns and rows, so edits to cells, filters and schema changes are reflected
immediately.

- Open **Edit dashboard** (in the dashboard toolbar, or under **Dashboard
  layout** in the **View** popover) to add, configure, reorder, duplicate or
  remove widgets and to choose a 2-, 3- or 4-column grid. **Done** leaves edit
  mode. Save actions apply immediately to the active saved view (or to the
  database for the All pages tab); inline databases support the same
  dashboard layout and editing in their page-local config.
- **Chart widgets** reuse the chart block types and settings: bar, line,
  stacked bar, pie, donut, radar, scatter, bubble and mixed, with aggregation,
  grouping (series), comparison/size properties, palette, legend, stacking and
  their own AND filters. Charts support hover tooltips, series highlighting
  and drag-to-zoom like chart blocks. Click the **View larger** expand button
  on a chart widget to peek at it at a bigger scale in a modal — tooltips and
  drag-to-zoom work there too; press Escape, click outside or use the close
  button to return to the dashboard.
- **Metric widgets** show a single aggregate (count, sum, average, median,
  minimum or maximum) of a property, or a row count when no property is
  needed, with an optional title, span and filter.
- Each widget can have its own **filter** which is combined with the view's
  filter for that widget. Dashboard widgets always reflect the view's filtered
  rows; the view's page limit is bypassed for the dashboard so summaries cover
  the whole filtered result.
- **Dynamic behaviour:** widgets bind to column keys, not labels or stored
  types. Renaming a property updates widget titles, axes and tooltips
  immediately. A deleted optional chart role (grouping, comparison, size) is
  dropped with a warning; a deleted required property shows a **Needs
  attention** card with a **Configure** button instead of disappearing (the
  widget recovers if the property returns). Changing a number column to text
  shows “No numeric values” rather than a wrong number. Widgets saved by a
  newer version with an unknown kind appear as **Unsupported widget** cards
  and are preserved untouched.
- An empty dashboard offers **Add chart**, **Add metric** and **Add suggested
  widgets** (a starter set derived from the current schema: row count, the
  first numeric total, and charts by the first select property). Nothing is
  saved until you add a widget. In a locked database or read-only workspace,
  dashboards render normally (hover tooltips and drag-to-zoom still work) but
  all edit controls are hidden.

### Timeline view

A **Timeline** view plots each row as a horizontal bar on a continuous time
axis — useful for roadmaps, project schedules, milestones and date ranges.

- **Start date property** is the column placing rows on the axis; when unset,
  the timeline uses the first date-like property in the database. An optional
  **End date property** extends single-date rows into spans. A date-range
  value on the start property supplies its own end, even if an end property is
  also configured. Date formats work as in the calendar: dates, date & times
  (times appear in tooltips) and ranges, including open-ended (`start/`) and
  reversed ranges (normalized).
- A row with a start date but no usable end date renders as a **milestone**
  diamond at its start day. Open-ended ranges show an ongoing cap on their
  right edge.
- Rows with a missing or invalid start date are never dropped: they appear in
  the **No date** lane at the bottom with their title and properties, and open
  their page on click.
- Use the toolbar **Day / Week / Month / Quarter / Year** zoom buttons to change
  the axis scale. Zoom is saved on the active view (or the database for All
  pages); in a locked or read-only workspace it is a temporary session change.
  **Today** scrolls the accent today line into view; the axis header shows
  period and tick labels, with weekend shading at day/week zoom.
- **View Group by** turns visible groups into lanes sharing one time axis
  (group order and hidden groups follow the view's existing grouping settings).
- **Timeline options** under **Timeline layout** in the **View** popover (or
  the toolbar) opens the settings: start/end date properties, zoom, **Colour
  by** (an optional Select or Multi-select property whose option colours tint
  bars), and the **properties** shown under row labels and in tooltips (drag
  across the divider to show/hide and reorder, plus **Show property names**).
  Settings are saved per view (or per database for All pages) and inline
  databases support the same timeline layout and options.
- Hover or focus a bar, milestone or row label for a detail tooltip with the
  title, formatted date span/duration and properties; click or press Enter to
  open the database page using the view's **Open pages as** mode.
- **Dynamic behaviour:** timeline bindings use column keys, so renaming a
  property updates labels immediately. A missing or retyped start property
  shows a configuration notice with a **Timeline options** action instead of
  silently plotting wrong dates. A deleted optional end property falls back to
  range ends/milestones, a missing colour property uses the theme accent and
  missing display properties are skipped — each with a subtle notice. Filters,
  sorts, grouping and the view's page limit apply to the underlying rows; use
  **Load more** when the database is paged.
- In a locked database or read-only workspace the timeline still renders,
  scrolls, shows tooltips and opens pages, but options cannot be saved.

### Sorting, grouping and filtering

- **View name** — open the **View** popover and edit **View name** (or use the
  view tab menu's **Rename**) to rename the current saved view.
- **Sort** — click a column menu → **Sort**, or use the **Sort** section in
  the **View** popover. Add, remove or reorder multiple sort columns; sorted
  views show a hint when drag ordering is disabled. Sort changes in the
  **View** popover are saved to the active saved view immediately (on
  **All pages** they are temporary for the session).
- **Group by** — use **Group by** in the **View** popover to group pages into
  sections by a Select column, by date buckets (hour, day, month, year,
  decade, century) or by number ranges. Groups can be collapsed, hidden or
  reordered; an empty *No value* group appears last when some pages have no
  value. Grouping changes are saved to the active saved view immediately (on
  **All pages** they are temporary).
- **Filter** — open **Filter** and build rules with **Match all** (AND) or
  **Match any** (OR) and nest groups for more complex logic. Operators include
  equals, not equals, contains, starts/ends with, greater/less than, is empty,
  is not empty, in and not in. Filters work on select options, numbers, dates,
  checkboxes, relations and formulas too. **Save view** updates the active
  saved view; **Apply temporarily** previews for the session; **New view…**
  opens the new-view dialog with the current rules.

When a filter is active, it appears in a small **filter well** above the pages,
with its description and a **clear filter** icon. Click the well to edit the
filter. Clearing a temporary filter happens immediately; clearing a filter
saved in the current view asks for confirmation first. Temporary sort/group
changes show a marker in the view bar until you save or clear them in the
**View** popover.

### Conditional formatting

Table and List views can colour a whole **row background** from the row's
property values. Open **Formatting** under **Conditional formatting** in the
**View** popover to add rules.

- Each rule picks a palette colour and an AND/OR filter tree over the
  database's properties — the same rule editor as **Filter**, including
  nested Match all / Match any groups, equals / not equals, contains,
  greater / less than, is empty / is not empty, and multi-select membership.
- Rules are checked top to bottom and **first matching rule wins**. Enable or
  disable a rule with its checkbox, reorder rules with the arrow buttons, or
  remove a rule with ×. Rows that match no enabled rule keep the normal theme
  background.
- Date rules can use **Today** instead of a fixed date (for example Deadline
  is after Today). The condition is evaluated against the current day every
  time the view renders, so it keeps working as days pass.
- Numbers and formula results compare numerically, including a formula that
  returns empty/`null` — for example `FTE is not 1` matches rows whose formula
  is empty and rows whose value is not 1. Multi-select rules such as `Type is
  bug` match when the option is present in the list. Rules over a missing or
  deleted property stay in the editor, flagged as a missing column, but are
  inert until the property returns.
- Formatting is saved on the active saved view, or on the database for **All
  pages**, and switches with the view just like other view options. Inline
  databases keep it in their page-local view config. In a locked database or
  read-only workspace the rules still render, but the editor is read-only.
- Formatting applies to full row backgrounds in **Table** and **List** views
  (including grouped and searched results). Other layouts ignore the rules
  and keep it saved for when you return to Table or List.

### View tabs and view options

- Open the **View** popover to change the view icon (the button before the
  view name), edit the **View name**, **Sort** and **Group by**, choose the
  **View layout** (Table, List, Board, Calendar, Dashboard or Timeline), configure the options for
  that layout (Table options, List layout, Board layout, Calendar options, Dashboard layout or Timeline options),
  and set **Open pages as**.
- Drag view tabs to reorder them, or double-click/use the view menu to
  rename a view or pick its icon.
- Open the database `⋯` menu → **Layout** and use **View list position** to
  choose **Left tabs** or **Top tabs** to suit your window shape. When the
  window is narrow, left view tabs automatically turn into a horizontal bar
  above the database so they never squeeze the content; they return to the
  left side when there is room again. When horizontal view tabs (Top tabs,
  the narrow horizontal bar, or an inline database) would overflow the
  available width, they take one compact row instead of wrapping: the active
  view becomes an expandable view selector button with a chevron. Click it to
  open a menu listing every view (with icons, counts and a checkmark) and pick
  another view; each row also has a `⋯` button for rename/icon/delete, and
  the menu offers **New view…**. The same Layout submenu has a
  **Show page counts** toggle for the counts next to each view tab.
- Use **Open pages as** in the **View** popover to choose how opening a page or
  card presents its page: **Page** (normal full page), **Modal** (centered
  over the current view) or **Side panel** (slides in from the right, locked
  to the right edge at roughly half the window width). This works for every
  view layout — Table, List, Board, Calendar, Dashboard and Timeline, including inline databases — and is
  saved per view (or on the database for the All pages tab). When a view has no
  explicit mode it inherits the database setting; Table and List default to
  Page and Board defaults to Modal.
- Use **Page limit** to load a limited number of pages at a time with **Load more**
  for very large databases.
- Toggle **Show "All pages" tab** in the database `⋯` menu to hide the
  **All pages** tab when you have saved views you use more often.
- Deleting a view removes only that view, never the pages.

## Locking, privacy and read-only databases

- **Lock database** in the database `⋯` menu makes its schema and data
  read-only while you can still browse views, search, filter, export and use
  copy-link actions. Unlock from the same menu. A lock blocks cell edits,
  adding/deleting pages and columns, view/template/layout/button changes and
  extension discard/merge; buttons render disabled in a locked database.
- **Keep private from AI & MCP** hides the database and all its pages from the
  built-in AI assistant and MCP clients while staying fully usable and
  editable for you. A private badge appears by the title and an eye-off mark
  in the sidebar.
- **Workspace read-only** (Workspace view) blocks every edit for the whole
  workspace; read, search, export and view switching still work. In a
  read-only or locked view, temporary view/filter/sort/zoom choices work for
  the session without saving.
- For an **extended database**, both the source and extension locks matter:
  shared-page edits, adds and deletes require both to be unlocked, and a
  locked source or extension blocks discard and merge. Private/read-only rules
  apply to extensions just like ordinary databases.
- Inline databases use the same underlying database permissions and locks;
  page-local view settings still follow the host page.

## Database page properties

A database itself can have a name, icon, icon colour and cover. Open the
database `⋯` menu → **Show properties panel** to edit these. Internal
settings are never shown in the properties panel. A locked database makes
the panel read-only and blocks cell, page and column edits until you unlock
it.

## Database tips

- Start simple: one database with a Name, Status and Date column is enough
  for many projects.
- Use a **Select** column for statuses and a **Board** view to see work move
  across stages.
- Use **Tags** (multi-select) for cross-cutting labels such as *design*,
  *urgent* or *home*.
- Save a filtered view for the pages you look at every day, such as **Open
  tasks**, so you do not need to rebuild the filter each time.
- Connect databases when one page naturally belongs to another — see
  **Relations, rollups & formulas**.

[[DOC-GUIDE-RELATIONS]]

[[DOC-GUIDE-ARCHITECTURE]]


## Button properties and blocks

A **Button** runs a small action flow. There are two placements:

- **Button property** — add a **Button** column to a database. Its definition
  and actions live with the database (column `config.button`), and each row
  page shows the button in its properties (and in table cells) to act on that
  row. Open **Configure button…** from the column menu or the property menu.
- **Button block** — type `/button` in a page to insert a block button. Its
  definition lives on that page as a fenced ```button code block (JSON), and
  its **Configure** gear opens the editor.

Both use the same editor: set the **label**, **size** (Small, Medium or Large)
and **colour**, then build the flow from ordered, draggable action blocks.
Actions run top to bottom, with disabled/loading feedback on the button while
running. Drag an action's handle to reorder it or move it into an **If / else
branch**; arrow buttons provide the same reordering from the keyboard.

- **Temporary variables** — each press starts a fresh flow scope. **Dialog /
  modal** action prompts with typed inputs (text, long text, number, checkbox,
  date, select, URL, email, required fields and defaults) and stores each
  answer in a temporary variable. **Set variable** evaluates a formula (the
  same expression language as Formula columns) and stores the result. Formulas
  can read flow variables, the current row's properties and variables defined
  earlier in the flow; use **Preview** beside any formula field (with
  autocomplete suggestions for flow variables).
- **If / else branch** — evaluates a formula condition and runs the Then or
  Else branch actions. Branches can be nested.
- **Open page / database** — opens a target page or database in **Navigate
  to**, **New tab**, **Modal** or **Side panel** mode. A database target can
  instead open the current page (`Open current page`), and the **Current
  page** target always opens the page the button lives on.
- **Create database entry** — adds a row to the chosen database (or current
  database) with mapped fields whose values are formulas from flow variables.
- **Set page properties** — writes properties on the current page or row
  (property buttons can read and write the current page's other properties,
  including using them in formulas).
- **Query rows** — filters rows from the current or another database (all
  filter rules match; operators `=`, `!=`, `contains`, `not_contains`, `>`,
  `>=`, `<`, `<=`, `is_empty`, `is_not_empty`). The matched rows are stored in
  a temporary variable and can optionally open in a read-only **Query
  results** modal.
- **Batch update rows / Batch delete rows** — apply mapped set formulas (with
  row context) to every matched row, or delete every matched row after a
  destructive confirmation dialog. Cancel on the confirmation stops the flow.
- **Append blocks / Prepend blocks** — add blocks to the current page or
  another page. Block text supports `{{formula}}` placeholders or a leading
  `=formula`; available block types are paragraph, headings, bulleted and
  numbered lists, to-do, quote and divider.

When the AI assistant is enabled, the Button editor shows an **AI assist**
box where you can describe the flow in plain language and click **Configure
with AI** to fill the label, style and action blocks for review before saving.
Buttons respect read-only pages/workspaces and locked databases: they render
disabled and mutations are rejected by the core. Button column configs are
validated by the core (sizes, colours, action types, dialog field types and
targets/modes, plus formula syntax for expressions and conditions), while
unknown extra keys are preserved for forward compatibility.

## Formula summary blocks and sparklines

Insert a **Formula summary / sparkline** block from the slash menu (`/summary`)
to show a numeric metric or a compact sparkline driven by a Number, Formula or
Rollup property from any database. Choose the database, value property,
aggregation (Sum, Average, Minimum, Maximum, Count, Last or First), display
kind (**Metric** or **Sparkline**), title/prefix/suffix/decimals and color.
The block is read-only and updates from live rows; use **Settings** on the
block to change it. It shows a friendly empty state when no numeric values
exist and an explanatory message when its database or column is missing; the
configuration lives as JSON in a `summary` code fence in the page. Unlike
chart blocks it has no axes, tooltips or zoom — use a chart block or
Dashboard widget for interactive exploration.
