---
title: Relations, rollups & formulas
order: 4
summary: Once you have more than one database, connect them and let Baseless calculate the rest.
image: app-formula
---
# Relations, rollups & formulas

As soon as you have two or three databases, they start to refer to each other: a task belongs to a project, a project belongs to a client, a client has people. These three features make that easy — and none of them is required to get value out of Baseless.

## Relations: linking pages

A relation column holds links to pages in another database.

1. Click **+ Add column** and choose **Relation**.
2. Pick the **related database**, such as *Projects*.
3. Choose whether a page can link to **one** item or **many**.
4. Keep **Show on the linked item** ticked to add the reverse column on the other database (for example *Tasks* on Projects).

In a cell, linked pages appear as clickable chips; click a chip to open that page. Click the pencil or an empty cell to open the picker: a search box and a list of candidates. Editing either side of a paired relation updates both automatically. **Relation options…** let you show extra details under candidates and filter which pages can be chosen.

## Rollups: summarising linked pages

A rollup is a read-only column that calculates a value from pages linked through a relation — like *sum of all points of the tasks in this project*.

1. Add a **Rollup** column.
2. Pick the **relation** to follow — either a relation in this database (forward) or one in the other database that points back at this one (inbound).
3. Pick the **property** to get and an **aggregate**: **List** (show the values), **Count**, **Sum**, **Min**, **Max** or **Avg**.
4. Name it and save. Change it later with **Configure rollup…**.

Rollups update automatically when linked pages, links or values change. Numeric rollups can use the same number formats as ordinary number columns — decimals, separators, prefixes, bars and colour rules.

## Formulas: calculated columns

A formula column computes a value from each page's properties (and optionally related pages). Add a **Formula** column and type an expression — the editor gives live preview, syntax highlighting and autocomplete.

> **Examples:** `Price * Quantity` · `if(Done, 0, Points)` (remaining points) · `upper(Status) + " project"` · `join(Tags, ", ")` · `round((Revenue - Cost) / Revenue * 100, 1)`

You can use property names directly, or `prop("Property name")` when a name contains spaces. Useful building blocks:

- **Math**: `+ - * / % ^`, `round`, `floor`, `ceil`, `abs`, `min`, `max`, `sum`, `mean`
- **Logic**: `if(condition, then, else)`, `and`, `or`, `not`, `==`, `!=`, `>`, `<`
- **Text**: `upper`, `lower`, `trim`, `contains`, `replace`, `substring`, `join`, `format`
- **Lists**: `length`, `first`, `last`, `map`, `filter`, `sort`, `unique`
- **Dates**: `today()`, `now()`, `parseDate`, `formatDate`, `dateAdd`, `dateBetween`

- **More logic**: `ifs(...)`, `let(name, value, expr)`, `empty`, `length`, the ternary `condition ? a : b`
- **More math**: `median`, `sqrt`, `ln`, `log10`, `pow`, `sign`, `pi()`, `e()`
- **More text**: `test` and `match` (regex), `replaceAll`, `split`, `repeat`, `name`, `email`, `id(page)`
- **More lists**: `slice`, `concat`, `reverse`, `flat`, `at`, `includes`, `some`, `every`, `find`
- **Dates**: date arithmetic with `+`/`-` in days, `dateSubtract`, date parts `year`, `month`, `day`, `hour`, `minute`
- **Styled text**: `style(value, "bold", "red_background")` renders bold or coloured text in tables and callouts

Formulas can follow relations too: `prop("Lead").first()` gives the first linked page, `prop("Tasks").filter(not current.Done)` gives the open tasks, and `map(Tasks, current.Points)` collects one value from each. Callbacks use `current` for the item being visited. Results that are page links show as read-only chips you can click. Formulas can be used in filters and sorts like any other column. Divide by zero shows an error rather than crashing; empty sums and averages show blank.

When the optional AI assistant is on, the formula editor includes an **AI assist** box: describe what you want to calculate and click **Write with AI** to draft the expression for review.

## A worked example

In the **Demos** workspace bundled with the app:

- **Clients** has a relation to **People** as primary contact, and rollups summing **Projects** budgets and counting projects.
- **Projects** links to a Client and a Lead, and rolls up **Tasks** points.
- **Tasks** links to a Project and assignees, and a formula column shows **remaining points** with `if(Done, 0, Points)`.

It's the fastest way to see how the pieces fit together — open the **Documentation** workspace from the workspace menu and look under **Demos**.
