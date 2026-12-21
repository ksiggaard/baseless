---
id: DOC-GUIDE-PAGES
title: Pages & editing
order: 2
icon: "material:description"
---
# Pages & editing

A **page** is a markdown file under `docs/` with YAML frontmatter. Its `id`
frontmatter key is its stable identity (`DOC-…`); the file name never changes
when you rename the title.

## Blocks

Every paragraph, heading, list item, quote, code block, divider, image, link
and page reference is a **block**. The editor supports:

- headings (H1–H4), paragraphs, bullets, numbered lists, nested lists (Tab /
  Shift+Tab), todos, quotes, code blocks with syntax highlighting, dividers;
- type `[] ` or `[x] ` at the start of a block (or `- [ ] `) to turn it into
  a checkbox item; click the box to toggle it;
- **columns** — drag blocks side by side into rows of equal-width columns
  (up to 4);
- **images** — paste, drop or insert; stored under `assets/` and referenced
  by path; annotate with pen/arrow/crop;
- **links** — paste a URL to get a link card with title/description/image;
  YouTube links embed a player;
- **tables** — type `/table` to insert a table: hover the grid to pick rows × columns (default 3×3, fills the block width). Click a
  cell to edit it (inline formatting and `[[page]]` refs work); Tab / Shift+Tab
  and Enter / arrows move between cells. Drag across cells to select a range;
  right-click for insert/delete row & column, merge/split cells and header
  toggles. Hover a column or row to show its blue grip handle; click it for a
  searchable actions menu (header toggle, insert left/right or above/below,
  duplicate, clear contents, delete). Drag column/row edges to resize; hover
  "+" at the bottom adds a row.
  The block `⋯` menu has Header row / Header column / Add row / Add column;
- **page references** — `[[DOC-…]]` opens the linked page; pasting a copied
  `baseless://page/<id>` (or `baseless://database/<id>`) link converts it into
  a page reference. Deleting a page (or database) removes all references to it
  from other pages (standalone link blocks are dropped, inline references
  removed; locked pages are left untouched).

## Formatting and slash menu

Select text for the format bar (bold, italic, underline, strike, code,
colors, highlight). The highlight button applies the default highlight color
chosen in Settings → Themes; the ▾ button opens the ten-color palette. A
color-blind-friendly highlight palette can also be selected in Settings →
Themes (same color names, accessible hues). Type
`/` at the start of an empty block to insert any
block type.

## Covers, icons and properties

Every page can have a **cover** image (with vertical position), an **icon**
(emoji, colored material icon or uploaded image) and arbitrary
**properties** in the frontmatter. Built-in properties: `title`,
`created_at`, `updated_at`, `created_by`, `last_edited_by`, `parent`,
`order`, `favorite`, `full_width`, `locked`. Anything else you add is a
user property.

### Typed properties

Every database row references a **row page**: adding a row also creates a
page (hidden from the sidebar tree) whose properties are the database's
columns — editing a property on the row page writes the row's cell and vice
versa, and the page title mirrors the required `title`/`name` column (it
cannot be cleared). Open a row's page with the open-page icon button in the
table's first column. Ordinary pages keep their
built-in properties only and have no editable property list.

Row page properties are Notion-style typed. Each row shows a type icon, the name
and an editable value. `+ Add property` opens a picker (property name + type):
Text, Number, Select, Multi-select, Status, Date, Person, Files & media,
Checkbox, URL, Email, Phone, Long text (display as Paragraph / Bullets /
One-liner — a per-column display shape stored in the column config),
Created time/by, Last edited time/by, Button, Place, ID (Formula is shown as
soon).

**Date** properties have options (column `⋯` menu → **Date options…**) for
the display **format** — Date (`2026-12-19`), Date & time (`2026-12-19T14:30`)
or Date range (`2026-12-19/2026-12-23`) — and a **default value** for new
rows: **None**, a **static** date (or datetime / range), or a **dynamic**
date relative to today (Today, Tomorrow, Yesterday, One week / One month /
One year from now), resolved when the row is created. The same format-aware
editor is used in the database cell and on the row page's property list: a
date/date-time value shows in the chosen display style and clicking it opens
a small popover with the native date picker; a range opens a start/end
popover. **Date display** controls how values are shown: **Human readable**
(default, e.g. `Dec 19, 2026`), **ISO** (`2026-12-19`, or
`2026-12-19 14:30:00` for date & time; ranges join with `→`), or **Custom
pattern** with tokens `YYYY YY MMMM MMM MM M DD D HH mm ss` (e.g.
`YYYY-MM-DD HH:mm:ss`, `DD/MM/YYYY`); the dialog shows a live preview.
**Custom pattern input**: when **Date display** is **Custom pattern**, date
entry follows the same order as the display — e.g. with `DD-MM-YYYY` you type
`19-12-2026` (separators like `-`, `/`, `.` or space are accepted, a single
digit day/month works, and month names work for `MMM`/`MMMM`), and the cell
popover, range start/end inputs and the static default in this dialog all use
a text input with that pattern as placeholder (with an inline error for
invalid dates). Human readable and ISO displays keep the native date picker.
Stored as `config.date = {format, display, pattern, default, value, dynamic}`.

**Place** stores a coordinate with an optional label as a plain string
(`Label @ lat,lng`, or just `lat,lng`). Clicking a place value (on a page or
in a database cell) opens a **map picker** — no API key needed: OpenStreetMap
raster tiles (pan by dragging, zoom with the wheel or +/−, click the map to
drop a pin, which reverse-geocodes a label), an address/POI search box
(OpenStreetMap Nominatim, results jump the pin) and a coordinates field that
accepts decimal (`55.6761, 12.5683`), directional (`N55.67 E012.56`) or DMS
(`55°40'34"N 12°34'06"E`) input. Labels can be typed freely; **Clear**
removes the value. Network requests go through the app's main process (tiles
need internet; offline you can still type coordinates). Hover a row and click its drag handle `⋮⋮` for the
property menu: **Rename**, **Edit property** (change type, values are coerced
where possible), **Property visibility** (Always show / Hide when empty /
Always hide), **Duplicate property**, **Delete property**, **Customize layout**.

Types are stored in the frontmatter as a hidden `types: {name: type}` map and
visibility/long-text shape as `prop_meta: {name: {show, long}}`; the value
itself stays a plain YAML value (select → string, multi-select → list, number
→ number, checkbox → boolean, …). A property without an entry in `types` is
inferred from its value (true/false → Checkbox, number → Number, list →
Multi-select, URL-like string → URL, …). Changing a select/status value lets
you type a new option or pick an existing one from other properties of the
same type.

## Layout density, font and table of contents

Every page can set, from the `⋯` menu (View section):

- **Density** — Compact, Normal (default) or Comfy;
- **Font** — Sans Serif (default), Serif or Monospace;
- **Cover / icon / properties** — above the title, **+ Add icon** and **+ Add cover**
  appear on hover when missing; **Add cover** opens a popover with three tabs: **Upload**
  (click to pick a file, drag an image onto the box, or paste from the clipboard),
  **Link** (download an image from an http(s) URL), and **Gradient** (pick a
  color gradient). On a row page the property list has a **+ Add property** action that adds a
  new column to the row's database (shown in the table too), and a **Show N
  hidden properties** toggle that reveals columns hidden by their property
  visibility setting (Always hide / Hide when empty); internal system
  properties are never listed. On a database page the same **Show properties
  panel** entry lists the database's editable properties (Name, Icon, Icon
  color, Cover) — internal bookkeeping fields are never shown.
- **Show table of contents** — on by default; the TOC rail appears when the
  page has at least two headings;
- **Max width…** — set a custom maximum content width in pixels (minimum
  320px, no upper limit; invalid input is flagged before Apply) for this page,
  or reset to the default narrow width; **Full width** removes the max width.

These are stored in the page frontmatter (`density`, `font`, `toc`,
`max_width`) and are hidden from the normal properties list. Databases share
only **Density** and **Font** in their `⋯` menu (stored on the table); a
database view is always full width and has no table of contents.

## Page tree

Pages and databases live in a tree ordered by `order`. Drag elements in the
sidebar to reparent/reorder. Duplicate a page (with its descendants)
rewrites internal `[[…]]` links to the copies.

## Library & orphans

**Library** (in the sidebar, under the brand) is a flat list of **every page and
database** in the workspace — in its own tab, regardless of where it sits in
the tree. Columns: **Name** (click to open), **Source** (parent, click to open
the parent; "—" when it has none), **Created**, **Last edited**. New pages and
databases created from the root still get a root parent and the sidebar tree is
unchanged; parentless items live in the Library.

Filter chips narrow the list:

- **All** — every page and database (row pages are hidden: they are reached
  from their row in the database).
- **Parentless** — elements with no parent (page frontmatter `parent` absent,
  database `parent_id` empty). These are the root Library elements.
- **Unreferenced** — elements the root sidebar can no longer reach by any
  reference: a page/database is referenced when something referenced links to
  it or is its parent. References are parent edges, `[[id]]` links in page
  bodies, and relation links from database rows (a row's relation counts from
  its database). The root sidebar is the seed: parentless or sectioned
  elements are always reachable; a chain that is only linked from an
  unreferenced element, or a pure link/parent cycle with no root member, is
  unreferenced too.

Deleting an element that has children asks what to do with them:

- **Delete child elements** (cascade) — removes the element, its descendants
  and links to them, as before.
- **Keep child elements in Library** (orphan) — removes only the element; its
  descendants stay and become parentless (their parent is cleared), and links
  to them are kept. Locked children are left untouched. Deleting a database
  still removes its rows and their row pages; other children are kept.

## Locked pages

A page with `locked: true` in its frontmatter is **read-only** — the editor
disables editing and the core rejects `save_page`, rename, delete, icon and
cover changes. Toggle the lock from the page `⋯` menu. Duplicating a locked
page creates an unlocked copy. Locking a page does **not** lock its child
pages.
