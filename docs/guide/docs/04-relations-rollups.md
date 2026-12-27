---
id: DOC-GUIDE-RELATIONS
title: Relations, rollups & formulas
order: 4
icon: "material:hub"
section: SEC-DOCS
---
# Relations, rollups & formulas

Once you have more than one database, you often want them to talk to each
other. A **relation** links a page to pages in another database, a **rollup**
summarises values across that link, and a **formula** calculates a value
inside a page. All three are optional — start with plain pages and databases
and add these when they save you time.

The bundled **Demos** section shows all three across **Clients**,
**People**, **Projects** and **Tasks**: clients have
projects, projects have clients and leads, tasks have projects and assignees,
and people are linked as primary contacts and assignees.

## Relations: linking pages

A relation column holds links to pages in another database — for
example, each Task belongs to a Project.

To create one:

1. Click **+ Add column** in the database and choose **Relation**.
2. Pick the **related database**, such as *Projects*.
3. Choose whether a page can link to **one** item or **many**.
4. Keep **Show on the linked item** ticked if you also want a reverse column
   on the other database (for example, *Tasks* on Projects). You can give
   that column its own name and choose whether it is limited to one item.

In a relation cell:

- Linked items show as clickable chips. Click a chip to open that page or
  database page.
- Click the pencil/edit button next to the chips (or click an empty cell) to
  open the picker. The current links appear at the top with an `×` to remove
  each one; below is a search box and a list of candidates.
- Picking a candidate adds it; a one-item relation replaces the previous
  choice, while a many-item relation lets you pick several.
- When a relation is paired with a reverse column, editing either side
  updates both sides automatically.
- A relation can also link pages in the same database (for example, a task
  that blocks another task).

Relation options (column menu → **Relation options…**) let you choose which
properties appear beneath candidate titles and optionally filter which pages
can be picked.

## Rollups: summarising linked pages

A rollup is a read-only column that calculates a value from pages linked
through a relation. For example, *Total points* on Projects sums the
**Points** of all related Tasks.

To add a rollup:

1. Click **+ Add column** and choose **Rollup**.
2. Pick the **relation** to follow — either a relation column in this
   database, or a relation in another database that points at this one.
3. Pick the **property to get** from the related pages.
4. Choose an aggregate:
   - **List** — show the values (inline or on multiple lines);
   - **Count** — how many related pages;
   - **Sum**, **Min**, **Max** or **Avg** — numeric summaries.
5. Give it a name and save. You can change the setup later from the column
   menu's **Configure rollup…**.

Rollups update automatically when linked pages or values change. They are
calculated for display and cannot be edited directly. A sum with no matching
pages shows `0`; an average with no pages is empty; deleted or missing linked
pages are ignored.

Numeric rollups (Count, Sum, Min, Max and Avg) support **Number format…** from
the column menu or property menu, using the same decimals, separators,
prefix/suffix, percent, bar/donut and colour rules as Number columns. The
computed value stays numeric for sort, filter and formula use; List rollups
stay text.

## Formulas: calculated columns

A formula column computes a value for each page from that page's properties
(and optionally related pages). It is read-only, like a rollup, and updates
automatically when inputs change.

Add a **Formula** column and enter an expression. Examples:

- `Price * Quantity` — multiply two number columns.
- `if(Done, 0, Points)` — a task's remaining points (used in the demo).
- `upper(Status) + " project"` — combine text and a status.
- `join(Tags, ", ")` — display a multi-select as a comma-separated list.
- `round((Revenue - Cost) / Revenue * 100, 1)` — a margin percentage.

You can use property names directly (for example `Done` or `Points`) or
`prop("Property name")`. Useful building blocks include:

- **Math**: `+ - * / % ^`, `round`, `floor`, `ceil`, `abs`, `min`, `max`,
  `sum`, `mean`
- **Logic**: `if(condition, then, else)`, `and`, `or`, `not`, `==`, `!=`,
  `>`, `<`
- **Text**: `upper`, `lower`, `trim`, `contains`, `replace`, `substring`,
  `join`, `format`
- **Lists**: `length`, `first`, `last`, `map`, `filter`, `sort`, `unique`
- **Dates**: `today()`, `now()`, `parseDate`, `formatDate`, `dateAdd`,
  `dateBetween`

A formula can also return a relation value: a single linked row
(`prop("Lead").first()`) or a list of linked rows
(`prop("Tasks").filter(not current.Done)`). Formula relation results render as
read-only clickable chips that open the referenced page, can be used in filters
by their target titles, and can be traversed by other formulas (for example
`prop("Open tasks").first().Points`). They are computed display values, not
editable relation cells.

The formula editor has a tall code-style expression area with syntax
highlighting and line numbers, and recognised database properties are
highlighted in the expression (both bare property names and names inside
`prop("…")`). Indentation is respected: `Tab` inserts two spaces,
`Shift+Tab` outdents, and `Enter` keeps the current indentation and adds a
level inside open brackets or lists. Autocomplete appears while typing:
after a dot it lists methods for the inferred receiver type (for example
number methods after a numeric property, text methods after text, date
methods after a date, and list methods after a multi-select or relation);
`Ctrl/Cmd+Space` opens all properties, functions and keywords. Use the arrow
keys and `Enter` or `Tab` to accept a suggestion. The Properties panel
expands to the available height, and hovering a property shows its type. On
wider screens a Documentation column beside the editor summarises operators,
properties, logic, text, math, list, date and styling functions. The editor
shows a live preview and explains syntax errors. When the AI assistant is
enabled, the formula editor also has an **AI assist** box: describe the
calculation and click **Write with AI** to generate an expression for review
before saving. Formulas can be used in filters and sorts just like normal
columns.

## Button flow variables in formulas

When a formula runs inside a **Button** flow (`eval_formula` with `vars`),
temporary flow variables are added to the expression scope alongside the
current row's properties. A variable shadows a property of the same name for
that evaluation only; variables are per press, never persisted, and are
available to Set variable, If / else branches, dialog/query mappings, batch
actions and block text placeholders. See **Databases → Button properties and
blocks** for the available actions.

## A recipe: Projects and Tasks

The demo workspace uses this simple structure, and you can copy it:

1. Create a **Projects** database with a Name, **Status** (Select: Planned,
   Active, Done), **Tags** (Multi-select), **Due** (Date) and maybe an icon.
2. Create a **Tasks** database with a Name, **Done** (Checkbox), **Points**
   (Number), **Project** (Relation → Projects, many-to-one with a reverse
   *Tasks* column), **Tags** (Multi-select) and **Due** (Date).
3. On Projects, add a **Total points** rollup over the Tasks relation,
   summing **Points**.
4. On Tasks, add a **Remaining** formula: `if(Done, 0, Points)`.
5. Save a **Board** view on Projects grouped by Status, and an **Open tasks**
   view on Tasks filtered to `Done is not checked`.
6. Add a page or two with meeting notes and link to projects with `[[`.

That is enough to run a small project system without a spreadsheet. Open the
**Workspace tour** to see this structure in the bundled workspace.

[[DOC-GUIDE-ARCHITECTURE]]

[[DOC-GUIDE-WORKSPACE]]
