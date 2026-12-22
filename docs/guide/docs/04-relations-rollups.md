---
id: DOC-GUIDE-RELATIONS
title: Relations, rollups & formulas
order: 4
icon: "material:hub"
section: SEC-DOCS
---
# Relations, rollups & formulas

Once you have more than one database, you often want them to talk to each
other. A **relation** links a row to rows in another database, a **rollup**
summarises values across that link, and a **formula** calculates a value
inside a row. All three are optional — start with plain pages and databases
and add these when they save you time.

The bundled **Demos** section shows all three across **Demo: Clients**,
**Demo: People**, **Demo: Projects** and **Demo: Tasks**: clients have
projects, projects have clients and leads, tasks have projects and assignees,
and people are linked as primary contacts and assignees.

## Relations: linking rows

A relation column holds links to rows (or pages) in another database — for
example, each Task belongs to a Project.

To create one:

1. Click **+ Add column** in the database and choose **Relation**.
2. Pick the **related database**, such as *Projects*.
3. Choose whether a row can link to **one** item or **many**.
4. Keep **Show on the linked item** ticked if you also want a reverse column
   on the other database (for example, *Tasks* on Projects). You can give
   that column its own name and choose whether it is limited to one item.

In a relation cell:

- Linked items show as clickable chips. Click a chip to open that page or
  row page.
- Click the pencil/edit button next to the chips (or click an empty cell) to
  open the picker. The current links appear at the top with an `×` to remove
  each one; below is a search box and a list of candidates.
- Picking a candidate adds it; a one-item relation replaces the previous
  choice, while a many-item relation lets you pick several.
- When a relation is paired with a reverse column, editing either side
  updates both sides automatically.
- A relation can also link rows in the same database (for example, a task
  that blocks another task).

Relation options (column menu → **Relation options…**) let you choose which
properties appear beneath candidate titles and optionally filter which rows
can be picked.

## Rollups: summarising linked rows

A rollup is a read-only column that calculates a value from rows linked
through a relation. For example, *Total points* on Projects sums the
**Points** of all related Tasks.

To add a rollup:

1. Click **+ Add column** and choose **Rollup**.
2. Pick the **relation** to follow — either a relation column in this
   database, or a relation in another database that points at this one.
3. Pick the **property to get** from the related rows.
4. Choose an aggregate:
   - **List** — show the values (inline or on multiple lines);
   - **Count** — how many related rows;
   - **Sum**, **Min**, **Max** or **Avg** — numeric summaries.
5. Give it a name and save. You can change the setup later from the column
   menu's **Configure rollup…**.

Rollups update automatically when linked rows or values change. They are
calculated for display and cannot be edited directly. A sum with no matching
rows shows `0`; an average with no rows is empty; deleted or missing linked
rows are ignored.

## Formulas: calculated columns

A formula column computes a value for each row from that row's properties
(and optionally related rows). It is read-only, like a rollup, and updates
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

The formula editor shows a preview and explains syntax errors. Formulas can
be used in filters and sorts just like normal columns.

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
**Demo workspace tour** to see this structure in the bundled workspace.

[[DOC-GUIDE-ARCHITECTURE]]

[[DOC-GUIDE-WORKSPACE]]
