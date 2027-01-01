---
title: Databases & views
order: 13
summary: Turn repeating things into structured tables — every property type, every view, the page layout, buttons and templates.
image: app-board
---
# Databases & views

Databases are for things that repeat: projects, tasks, books, clients, invoices, ideas. Each row is a real page — click into it and you find its notes alongside its properties. This guide explains the **property types**, the **view types**, the **database page layout**, **buttons** and **page templates**.

## Creating a database

1. Press `Ctrl/Cmd + N` and choose **Database**.
2. Click **+ Add column** and choose a property type.
3. Click **+ New page**, type a title and fill in the cells. Press `Enter` or click away to save.
4. Hold `Ctrl/Cmd` and click a page title to open its page, or drag column edges to resize.

## Property types

Every column has a type. Pick it with **+ Add column**, or click the column header to change the type of an existing column — values are converted where possible. The title column (the page name) is always first and cannot be deleted or retyped.

| Type | What it stores |
| --- | --- |
| **Text** | A single line of text. |
| **Long text** | Multi-line text, shown as a short preview in tables; `Shift + Enter` adds a line in a cell. |
| **Number** | Numeric values with optional formatting (below). |
| **Select** | One coloured option from a list you define. |
| **Multi-select** | Any number of coloured options. |
| **Date** | Dates, date-times and date ranges, with formatting and defaults. |
| **Checkbox** | A tick box. |
| **URL**, **Email**, **Phone** | Contact and link fields that render as clickable links. URL and email are validated. |
| **Files & media** | Attachments stored in the workspace's central `assets/` library. |
| **Place** | A map location, with a label and coordinates. |
| **Relation** | A link to page(s) in another database (or this one). |
| **Rollup** | A calculated value gathered from linked pages. |
| **Formula** | A value computed from the row's properties and linked pages. |
| **Button** | An action you run on a row. |
| **ID** | A unique code generated for every page. |

There is no separate Status type — a status is simply a **Select** column. **Created time**, **Created by**, **Last edited time** and **Last edited by** are available as read-only page properties.

### Text, long text and contacts

- **Long text** has a display shape you can set from the column menu: **Paragraph**, **Bullets** or **One-liner**.
- **URL**, **Email** and **Phone** show as links you click to open; click the pencil next to one on a page to edit it.

### Number

Open **Number format…** from the column menu to choose:

- **Decimals**: auto or 0–6 places.
- **Display style**: **Number**, **Percentage**, **Progress bar** or **Donut** — bars and donuts use a maximum value so half-filled makes sense.
- A **thousands separator** and a **prefix** or **suffix**.
- **Conditional colour rules**: colour the number red when it is below zero, green when it reaches a target, and so on.

Formatting only changes how the value looks; the stored number is unchanged.

### Select and multi-select

Each option has a name and a colour from a fixed palette. **Edit options…** from the column menu lets you add, rename, reorder and recolour options, and delete ones you no longer need — every page updates. Values used in pages but missing from the list appear under **Used in pages but not in the list** with an **Add** button. Select cells open a picker where typing a new name creates an option.

### Date

Open **Date options…** to choose:

- **Format**: **Date**, **Date & time** or **Date range** (`start → end`).
- **Default**: **None**, a **static date**, or **dynamic relative to today** — Today, Tomorrow, Yesterday, one week, one month or one year from now.
- **Display**: human readable (`Dec 19, 2026`), ISO, or a custom pattern built from `YYYY`, `MM`, `DD`, `HH`, `mm`, `ss` and friends.
- **Recurring**: repeat every N days, weeks, months or years — used by the calendar view to show repeating events. Recurrence never creates new rows; it only repeats the event in the calendar.

### Place

A place stores a label and coordinates, for example `Copenhagen @ 55.6761,12.5683`. Clicking it opens a map picker: pan and zoom, search for a place by name, or type coordinates. Map tiles and search need an internet connection; typing coordinates works offline.

### Relation, rollup and formula

These three connect and calculate across databases. See **Relations, rollups & formulas** for the full language and options.

- **Relation** links to another database: choose the related database, limit it to one item or allow many, show extra properties in the picker, filter what can be picked, and optionally add a reverse column on the linked item.
- **Rollup** gathers values across a relation: list, count, sum, min, max or average of a chosen property.
- **Formula** computes a value from the row's properties. The **Edit formula…** dialog has syntax highlighting, autocomplete, live preview and an optional AI assist.

### ID

An ID column generates a unique code when a page is created, built from the row's internal ID with your own **prefix** and **suffix** — for example `PRE-` and `-APP` give `PRE-42-APP`. Open **ID options…** to change the affixes; existing IDs stay the same and are read-only. Adding an ID column to a database with existing rows fills them in.

### Column options

From the column menu you can also: rename the column, change its icon, set **Long content** overflow (ellipsis, wrap or resize), add a **summary** below the table, **hide** or **duplicate** the column, sort, and delete it (removing its values from every page).

### Summaries below the table

The table footer can show a per-column summary: Sum, Average, Median, Min, Max, Count filled / empty / unique, for numbers; Most common and unique values for select columns; Checked, Unchecked and Percent checked for checkboxes; Earliest and Latest for dates. Pick it from **Summary** in the column menu.

## View types

A database can have many named **views** — saved combinations of layout, filters, sorts, grouping and visible columns. Use **+** on the tab bar to add one, and click a tab to switch. The default **All pages** tab shows everything.

| View | Best for |
| --- | --- |
| **Table** | Editing many rows quickly |
| **List** | A compact feed of cards with just the fields you need |
| **Board** | Projects by status, grouped into columns you drag between |
| **Calendar** | Anything with dates |
| **Dashboard** | Charts, metrics and summaries side by side |
| **Timeline** | Seeing when work starts and ends on a horizontal time axis |

### Table

A spreadsheet-like grid. Drag columns to reorder or resize, edit cells inline, and use the checkboxes for selection. **Table options** hides or arranges columns; a temporary **search** filters visible columns. Drag a row's handle to reorder when no sort is applied. Select many rows with the drag marquee, `Ctrl/Cmd`-click or `Shift`-click, then **Set properties…** to edit them in bulk. The footer shows column summaries.

### List

Each row is a compact line showing just the properties you choose (and spacers and separators) via **List options** under **List layout**. It shares selection, bulk edit, filtering, grouping and layout options with the table.

### Board

A kanban board grouped by one **Select** column. Drag cards between columns to change their value, and reorder within a column. **Board layout** chooses the grouping property and which columns appear; **Card options** set card size, cover image, coloured cards and which properties show on each card.

### Calendar

A month view of pages with dates. **Calendar options** choose which date columns appear (all date fields by default); **Card options** pick what shows on each day's cards. Navigate with the arrows, **Today**, and **Go to…**; the first day of the week follows your regional setting. Clicking a day's **+** adds a page on that date. Recurring dates repeat across the calendar.

### Dashboard

A grid of live widgets. Click **Edit dashboard** to add, configure, reorder and remove widgets, and choose a 2-, 3- or 4-column grid:

- **Chart widgets** are the same charts you can add to a page — bar, line, stacked bar, pie, donut, radar, scatter, bubble and mixed — with aggregation, grouping, series, comparison values, palette and their own filters. **View larger** opens a chart in a modal.
- **Metric widgets** show one aggregate — count, sum, average, median, minimum or maximum — of a property or row count, with an optional title and filter.

Each widget can have its own filter combined with the view filter. Dashboards ignore the page limit and show every row.

### Timeline

Rows plotted against a horizontal time axis. **Timeline options** choose the **start** and optional **end** date property, the zoom (**Day**, **Week**, **Month**, **Quarter**, **Year**), a **Colour by** select column, and the properties shown on labels and tooltips. Single dates appear as milestones, ranges as bars, and rows without a date sit in the **No date** lane. Grouping turns into lanes on the same axis.

### Sorting, grouping and filtering

Every view can have a filter built from nested AND/OR rules — for example *Status is not Done* **and** *Due date is before today* — plus one or more sorts and grouping by a Select, Date or Number column. Grouped rows can be collapsed, hidden or reordered per view; date grouping uses hour, day, month, year, decade or century, and number grouping uses distinct values or ranges.

### Conditional formatting

Colour a whole row or a single value based on rules — for example a task row turns red when it is overdue and not done. Rules are set from **Formatting → Conditional formatting** in Table and List views and travel with the view. Date rules can use **Today**, and numeric or formula comparisons are supported.

### View options

The database `⋯` menu → **Layout** controls the **view list position** (left or top tabs), whether **page counts** show, the **page limit** (50, 200, unlimited or custom) and whether the **All pages** tab is shown. Each view also has **Open pages as**: **Page**, **Modal** or **Side panel**.

## Database page layout

A database page is itself a page. Its `⋯` menu → **Show properties** edits its name, icon, icon colour and cover; its **Layout** menu sets **Density** (Compact, Normal, Comfy) and **Font** (Sans Serif, Serif, Monospace). Databases are always full width — no max-width setting or table of contents.

### Arranging the row page

Each row opens as a page whose properties can be laid out however you like. **Organize properties** (from the database `⋯` menu) opens a drag-and-drop organizer shared by every row:

- **Sections** — named headings you can create and reorder; drag properties between them. A section can use **two columns** or start **collapsed**.
- **Tabs** — group sections into tabs (for example *Details* and *Files*); sections not on a tab show above the tabs. Up to 20 tabs, 100 sections and 500 properties.
- **Size** — **Normal**, **Large** or **Full width** for each property.
- **Display** — **Default**, **Compact**, **Card**, **Stat** tile, **Callout**, **Meter** (a progress bar from a number or percentage) or **Linked records** (a card gallery of a relation).
- **Pin** — keep a property **pinned above the tabs** so it's always visible.
- **Conditional styling** — colour a Stat, Callout or Meter by rule, for example green when a score is above 80.
- **Copy from database…**, **Export JSON** / **Import JSON**, or **Reset to default** to return to a flat list.

Rows can also be kept beside the table: **Open pages as → Side panel** slides a row in from the right, and **Modal** opens it over the database — both have an **Open as full page** button for when you need room. The database menu's **Show page counts** and **View list position** settings live here too.

### Inline databases

Type `/inline-database` on any page to embed a database inside it, with its own page-local views (same six layouts, filters, grouping and options) that don't clutter the real database's tabs. An **Open** button jumps to the full database, and **Full width** spans the page.

## Buttons

A **Button** runs a small action flow. It can be a **Button property** — a column whose button appears in each row — or a page-local **Button block** (`/button`). Both use the same editor: set the **label**, **size** and **colour**, then add ordered, draggable actions.

| Action | What it does |
| --- | --- |
| **Open page / database** | Navigate to, open in a new tab, modal or side panel — including the current database or current page |
| **Dialog / modal** | Ask for typed inputs (text, long text, number, checkbox, date, select, URL, email) and store the answers as temporary variables |
| **Set variable** | Evaluate a formula and store the result in a temporary variable |
| **If / else branch** | Run Then or Else actions based on a formula condition; branches nest |
| **Create database entry** | Add a row to a chosen or the current database, with fields filled from formulas |
| **Set page properties** | Write properties on the current page or row |
| **Query rows** | Filter rows from the current or another database, optionally showing the matches in a **Query results** modal |
| **Batch update rows** | Apply formulas to every matched row |
| **Batch delete rows** | Delete every matched row, after a confirmation dialog |
| **Append blocks / Prepend blocks** | Add blocks to the current or another page; text can include `{{formula}}` placeholders |

Flow variables from a dialog or **Set variable** are available to every later action and in formulas. Each press starts fresh. **Preview** beside a formula shows the result, and an **AI assist** box can draft the whole flow from a plain-language description. Buttons respect read-only pages and locked databases: they appear disabled and can't change anything.

## Page templates

A database can have **templates**: starting points for new pages that carry a title, preset property values and any content blocks (including inline databases).

1. Open the database `⋯` menu → **Templates…** (or the `+ New page` dropdown → **Manage templates…**) and click **+ New template**.
2. The template opens like a row page. Edit its title, set preset values on the properties, and build the content blocks you want new pages to start with.
3. Use the banner to set the **New page title** and mark it the **Default template for new pages**.
4. Click **+ New page** to create a page from the default template, or use its `▾` dropdown to pick a specific template or **Blank page**.

Templates are hidden from the sidebar, search and Library, and editing a template changes only future pages. Inside a template you can use references that resolve when a page is created:

| Reference | Value |
| --- | --- |
| `@prop.Status` | A property's value by column key or label |
| `@page.title` | The new page's full title |
| `@date.today`, `@date.yesterday`, `@date.tomorrow` | Today's date as `YYYY-MM-DD` |
| `@date.now` | Date and time as `YYYY-MM-DD HH:MM:SS` |
| `@date.today.year`, `.month`, `.day` and similar | A component of that date |
| `@@` | A literal `@` |
