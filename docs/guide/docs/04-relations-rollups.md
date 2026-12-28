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

### Advanced relation options

- **One or many** — a `one` relation holds at most one linked page and picking
  a new candidate replaces it; a `many` relation accumulates chips. Removing a
  chip removes only that link.
- **Paired reverse columns** — keeping **Show on the linked item** creates a
  second relation column on the target database and stores both column ids as
  a pair. Editing either side adds/removes the matching link on the other
  side automatically. Unpairing leaves both columns in place as independent
  relations; changing a paired column's target database is rejected until
  you unpair it first.
- **Self-relations** — a relation can target its own database (for example a
  task that depends on another task). Paired reverse columns also work for
  self-relations.
- **Picker display and filtering** — `display_properties` shows extra target
  properties under each candidate in the picker, and `filter` restricts which
  target pages are offered using the same filter tree as views. These affect
  the picker only; existing links remain valid if a page stops matching.
- **Deleted or missing targets** — links to deleted pages are ignored by
  rollups and shown with a safe raw-id fallback instead of breaking the
  column. You can always clear them from the relation picker.
- **Locks** — editing a paired relation from either side requires both
  involved databases to be unlocked, so a locked database cannot be changed
  through the other side of a relation.
- **Extensions** — relation columns in an extended database can point at
  normal databases, but relation columns cannot target an extension and
  extension columns cannot create reverse columns. See **Databases → Extended
  databases**.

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

### Forward and inbound rollups

A rollup follows a relation in one of two directions:

- **Forward** — the relation lives in this database and points at the linked
  pages (for example, a Projects rollup summing Tasks through the Projects
  database's own Tasks relation).
- **Inbound** — the relation lives in the other database and points back at
  this one (for example, a Clients rollup counting Projects through the
  Projects database's Client relation). The rollup picker lists both kinds,
  and the saved configuration records the direction so renaming or changing
  the relation is detected correctly.

### Rollup behaviour and formatting

Rollups update automatically when linked pages, links or values change. They
are calculated for display and cannot be edited directly. **List** shows the
raw values (inline or one per line); **Count** counts linked pages; **Sum**,
**Min**, **Max** and **Avg** aggregate numeric values. A **Count** needs no
target field; the other aggregates require one. A sum with no matching pages
shows `0`, an average with no pages is empty, and deleted or missing linked
pages are ignored. List values keep their display order; numeric values stay
numeric.

Numeric rollups (Count, Sum, Min, Max and Avg) support **Number format…** from
the column menu or property menu, using the same decimals, separators,
prefix/suffix, percent, bar/donut and colour rules as Number columns. The
computed value stays numeric for sort, filter and formula use; List rollups
stay text. Rollups are read-only computed values, so other formulas can read
them like ordinary properties (for example `Total points / 2`). Extended
databases do not support extra Rollup columns, though inherited source
rollups still display read-only.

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

### Formula language reference

The formula editor has a live preview and documentation column, but this is
the full language in one place. Formulas can use any property of their own
database by key or label (case-insensitive) and can follow relations into
other databases.

#### Values and property access

Values can be empty/`null`, booleans, numbers, text, dates, lists, page
references, or styled text. Empty values are falsey; numbers, text and lists
convert where a function expects another type. `true` and `false` are boolean
literals.

- `prop("Name")` reads a property by key or label; bare names work when they
  contain no spaces (for example `Done` or `Points`). `title`/`name` refer to
  the page title.
- A relation property is a list of linked page references. Follow one with
  `Rel.first().Prop` or `prop("Rel").first().Prop`; traverse many with
  `map(Rel, current.Prop)`, `Rel.filter(not current.Done)` or
  `Rel.some(current.Done)`. Inside list callbacks `current` is the item and
  `index` is its zero-based position; when the item is a page reference,
  `current.Prop` reads that page's property.
- Formula columns that return a page reference or a list of page references
  render as clickable relation chips; other formulas can read them and keep
  traversing them. They are read-only computed links, not editable relation
  cells.
- Unknown property or function names are reported as formula errors; errors
  show in the editor preview and leave the computed cell empty until fixed.
  Computed formula values are recomputed when inputs change.

#### Operators

| Syntax | Meaning |
| --- | --- |
| `+  -  *  /  %  ^` | Arithmetic; `^` raises to a power. `+` concatenates when either side is text (styled text keeps/merges styles). Date `+`/`-` a number adds/subtracts days; Date `-` Date gives the day difference. |
| `==  !=  >  >=  <  <=` | Compare numbers, dates and text. Equality with a list is true when any member matches; empty values compare equal to each other. |
| `and  or  not` | Short-circuiting boolean logic. |
| `condition ? a : b` | Ternary conditional (only the chosen branch evaluates). |
| `( ... )` | Grouping and function calls; formulas can span multiple lines. |

#### Logic and bindings

- `if(condition, then, else)` — lazy conditional; only the chosen branch is
  evaluated.
- `ifs(c1, v1, c2, v2, …, default)` — first matching condition, with an
  optional final default.
- `let(name, value, expression)` — bind one local variable.
- `lets(a, 1, b, a + 1, b * 2)` — bind several variables in order, then
  evaluate the final expression.
- `empty(value)` tests whether a value is empty (null, blank text, zero,
  empty list); `length(value)` counts list items or text characters.

#### Text functions

`upper(text)`, `lower(text)`, `trim(text)`,
`substring(text, start, end)` (end optional),
`contains(text, part)` (case-insensitive substring, or membership for lists),
`test(text, pattern)` (regex test), `match(text, pattern)` (list of regex
matches), `replace(text, pattern, replacement)` (first regex match),
`replaceAll(text, pattern, replacement)` (all matches), `repeat(text, n)`,
`format(value)`/`toText(value)` (display text), `toNumber(value)` (parse a
number), `name(value)`/`email(value)` (text helpers), and `id(page)` (page id).

#### Math functions

- Aggregates: `min(...)`, `max(...)`, `sum(...)`, `mean(...)`,
  `median(...)` accept numbers or numeric lists.
- Rounding and magnitude: `round(x, digits)`, `floor(x)`, `ceil(x)`,
  `abs(x)`, `sign(x)`.
- Powers and roots: `sqrt(x)`, `cbrt(x)`, `exp(x)`, `ln(x)`, `log10(x)`,
  `log2(x)`, `pow(x, y)`, and constants `pi()`, `e()`.
- Arithmetic helpers: `add`, `subtract`, `multiply`, `divide`, `mod`, `pow`.
- Division or modulo by zero returns an error; empty aggregates return empty.

#### List functions and callbacks

- Inspect and reshape: `length(list)`, `first(list)`, `last(list)`,
  `at(list, index)` (negative indexes count from the end),
  `slice(list, start, end)`, `concat(...)`, `sort(list)`, `reverse(list)`,
  `unique(list)`, `flat(list)`, `join(list, separator)`, `split(text, sep)`.
- Search and test: `includes(list, value)`, `equal(a, b)`, `unequal(a, b)`,
  `find(list, condition)`, `findIndex(list, condition)`,
  `some(list, condition)`, `every(list, condition)`.
- Transform: `map(list, expression)` returns the expression for each item;
  `filter(list, condition)` keeps items where the condition is truthy.
  Callbacks can be written as `map(Rel, current.Prop)` or method-style
  `Rel.map(current.Prop)`; they also work on multi-select lists.

#### Dates

Dates are stored as instants at UTC day/time precision and display as ISO
dates unless formatted.

- `today()`, `now()`, `parseDate(text)`, `timestamp(date)`,
  `fromTimestamp(number)`.
- `formatDate(date, pattern)` supports `YYYY`, `MMMM`, `MM`, `DD`, `HH` and
  `mm` tokens (for example `DD/MM/YYYY` or `YYYY-MM-DD HH:mm`).
- `dateAdd(date, amount, unit)`, `dateSubtract(date, amount, unit)` and
  `dateBetween(a, b, unit)` support units `year`, `quarter`, `month`, `week`,
  `day`, `hour` and `minute` (singular or plural). `dateBetween(a, b, unit)`
  returns whole units from `b` to `a` and truncates toward zero.
- Parts: `year(date)`, `month(date)`, `date(date)`, `day(date)` (1 = Monday
  … 7 = Sunday), `hour(date)`, `minute(date)`, `week(date)`.

#### Styled text and rich results

`style(value, "bold", "red")` wraps text with one or more styles:
`bold`/`b`, `italic`/`i`, `underline`/`u`, `code`/`c`,
`strikethrough`/`s`, and palette colours `gray`, `brown`, `orange`, `yellow`,
`green`, `blue`, `purple`, `pink`, `red`, optionally with `_background` for a
background colour (for example `style("At risk", "bold", "red_background")`).
`unstyle(value, ...styles)` removes all styles (or only the named styles).
Styles survive `+` concatenation, can be returned from formulas, and are
rendered in tables, page properties and property-layout Callouts/Cards/Meters
for visual status at a glance. `style()` keeps the text as a value, so it can
still be compared, sorted, searched and processed by other functions.

#### Limits and editor assistance

Formulas are evaluated per page with a bounded expression depth and list size;
large relation maps/filters still run in memory in the renderer/core read
model. The formula editor shows syntax highlighting, line numbers, recognised
properties, type-aware autocomplete after `.` and `Ctrl/Cmd+Space`, a live
preview, documentation of the functions above, and (when AI is enabled) a
**Write with AI** assist box. Press **Create formula**/Save only after
reviewing the preview.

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
