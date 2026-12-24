---
id: DOC-GUIDE-ARCHITECTURE
title: Workspace tour
order: 8
icon: "material:explore"
section: SEC-DEMOS
---
# Demo workspace tour

This bundled Documentation workspace is a small, well-set-up Baseless
workspace you can explore safely. It is read-only, so you cannot break
anything while clicking around. Use it as a source of ideas for your own
workspace.

## How this workspace is organised

Look at the sidebar sections:

- **Welcome** — this guide's start page.
- **Documentation** — the pages that teach you how to use Baseless.
- **Demos** — this tour page plus four working databases showing a realistic
  client → project → task workflow:

  - **Clients** — client companies with industry, website, location,
    contract value, a primary contact and rollups for their projects.
  - **People** — designers, developers, project managers and client
    contacts, with roles, rates, locations and a count of assigned tasks.
  - **Projects** — client projects with a client relation, a lead
    relation, status, tags, due dates, budgets, a points rollup and saved
    **Board** and **Active projects** views.
  - **Tasks** — tasks connected to projects and people, with points
    shown as a bar, due dates, done checkboxes, a remaining-points formula
    and an **Open tasks** view.

Every demo page has a page of its own with short notes. Hover a page and use its drag
handle menu to choose **Open page**, hold `Ctrl/Cmd` and click the page name,
or click any relation chip, to enter that page; its properties mirror the
database page and the body shows the notes. This works everywhere in the readable demo so you can see how database
pages and relations fit together.

## Tour: Clients

Open **Clients** from the Demos section.

- **Industry** is a Select column with coloured options: Technology, Design,
  Retail and Finance.
- **Website** is a URL column; click a value to open it.
- **Location** is a Place column storing a label and coordinates. Click a
  location cell to open the map picker and see the pin around Copenhagen,
  Aarhus or Malmö.
- **Contract value** is a Number column formatted with thousands separators
  and a `$` prefix.
- **Primary contact** is a Relation to **People**.
- **Project value** and **Projects** are Rollup columns that follow the
  projects linked to the client: they sum project budgets and count projects.
  Northwind Retail has two projects worth 27,000 in total.

Click the **Industries** view tab to see clients as a coloured board grouped
by Industry.

## Tour: People

Open **People**.

- **Role** is a Select column with options for Designer, Developer, Project
  manager and Client contact.
- **Email** is validated as an email address.
- **Location** is another Place column.
- **Hourly rate** is a Number column with a `$` prefix and `/h` suffix.
- **Assigned tasks** is a Rollup that counts the tasks linked to each person
  through the Task Assignee relation. Maya has two tasks, Jonas has three and
  Sofia has two.

The database has 16 people across four roles so you can see grouping in
action. Click the **Team** view tab to see the list layout grouped by
**Role**: four sections cover Designers, Developers, Project managers and
Client contacts, with a compact entry per person showing their role, task
count and location.

## Tour: Projects

Open **Projects**.

- **Client** is a one-item Relation to **Clients**.
- **Lead** is a one-item Relation to **People**.
- **Status** is a Select column with coloured options: Active, Planned and
  Done.
- **Tags** is a Multi-select column with coloured pills such as *design*,
  *web*, *sync* and *mobile*.
- **Due** is a Date column.
- **Budget** is a Number column with currency formatting.
- **Total points** is a Rollup that sums the **Points** of the related tasks.
  Website redesign shows 8 points (3 + 5), Mobile sync shows 21 (8 + 13),
  Client portal shows 5, and Brand refresh shows 6 (2 + 4).

Click the **Board** tab to see projects grouped into columns by Status with
coloured cards and card details. Click **Active projects** to see a saved
filtered and sorted table showing only active work, highest budget first.

## Tour: Tasks

Open **Tasks**.

- **Project** is a Relation to **Projects** — click a project chip to
  jump to that project's page.
- **Assignee** is a Relation to **People**.
- **Done** is a Checkbox column.
- **Points** is a Number column styled as a bar so effort is easy to compare.
- **Due** is a Date column.
- **Tags** is a Multi-select column.
- **Remaining** is a Formula column using `if(Done, 0, Points)`: it shows
  the task's points until the task is ticked off, then 0.

Click the **Open tasks** view tab to see a saved view filtered to tasks that
are not done, sorted by due date. Use the hover drag handle menu → **Open
page** (or `Ctrl/Cmd`-click the task name) to see its page with the same
properties and space for longer notes.

## Why this is a good workspace layout

A well set-up Baseless workspace makes everyday work easy to find and keeps
related information connected:

1. **Start with a few clear sidebar sections.** Welcome, Documentation and
   Demos separate guidance from working data, and the same pattern works for
   *Notes*, *Planning* or *Archive* in your own workspace.
2. **Use separate databases for each kind of thing.** Clients, People,
   Projects and Tasks each have their own typed columns instead of mixing
   everything into one giant table.
3. **Connect databases instead of duplicating information.** A project knows
   its client and lead; a task knows its project and assignee; a client knows
   its primary contact. Change a link once and the related views update.
4. **Use rollups and formulas for the numbers you would otherwise add by
   hand.** Project value, Projects, Assigned tasks, Total points and Remaining
   are always current.
5. **Save views for different situations.** Boards are good for planning and
   scanning by status; filtered tables like Active projects and Open tasks are
   good for focusing; the Team list is good for quick reading.
6. **Use place columns for geography, number formats for money and progress,
   and select/multi-select colours for quick visual scanning.**

## Build your own version

Try creating a new workspace from **Workspace → New workspace…**, then:

1. Create custom sidebar sections such as *Notes* and *Demos* from
   **Customize sidebar**.
2. Create a **Clients** database with Name, Industry (Select), Website (URL),
   Location (Place), Contract value (Number) and a Primary contact relation
   to People.
3. Create a **People** database with Name, Role (Select), Email, Location,
   Hourly rate (Number) and an Assigned tasks rollup.
4. Create a **Projects** database with Name, Client (Relation), Lead
   (Relation), Status (Select), Tags (Multi-select), Due (Date), Budget
   (Number) and a Total points rollup over tasks.
5. Create a **Tasks** database with Name, Project (Relation), Assignee
   (Relation), Done (Checkbox), Points (Number, bar style), Tags, Due (Date)
   and a Remaining formula `if(Done, 0, Points)`.
6. Add a **Board** view on Projects grouped by Status, an **Active projects**
   filtered view, and an **Open tasks** view on Tasks filtered to unchecked
   Done.
7. Add a **Home** or welcome page with `[[` links to your most important
   pages, star your daily pages and keep regular folder backups.

With that setup you have a friendly home page, a place for notes, a client
list, a team directory and a connected project tracker — all stored in one
folder you own.

[[DOC-GUIDE-GETTING-STARTED]]

[[DOC-GUIDE-DATABASES]]

[[DOC-GUIDE-RELATIONS]]
