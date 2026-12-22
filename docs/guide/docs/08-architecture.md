---
id: DOC-GUIDE-ARCHITECTURE
title: Demo workspace tour
order: 8
icon: "material:explore"
---
# Demo workspace tour

This bundled Documentation workspace is a small, well-set-up Baseless
workspace you can explore safely. It is read-only, so you cannot break
anything while clicking around. Use it as a source of ideas for your own
workspace.

## What is in this workspace?

- **The guide pages** you are reading now — a set of nicely formatted pages
  with icons, headings, linked page cards, code blocks, tables and a table
  of contents.
- **Demo: Projects** — a database of projects with coloured status options,
  tagged categories, due dates and a rollup that totals the points of its
  tasks.
- **Demo: Tasks** — a database of tasks connected to projects by a relation,
  with a done checkbox, points shown as a bar, a due date and a formula that
  calculates remaining points.
- **Saved views** on the demo databases — a **Board** view on Projects
  grouped by Status, and an **Open tasks** view on Tasks filtered to tasks
  that are not done.

Click the demo databases in the sidebar to explore them.

## Tour: Demo: Projects

Open **Demo: Projects** from the sidebar. Notice the typed columns:

- **Title** — the required name column.
- **Status** — a Select column with the options *Active*, *Planned* and
  *Done*, each with its own colour.
- **Tags** — a Multi-select column with coloured pills for labels such as
  *design*, *web* and *sync*.
- **Due** — a Date column.
- **Total points** — a Rollup column that sums the **Points** of every task
  related to the project. Website redesign shows 8 points (3 + 5), Mobile
  sync shows 21 points (8 + 13) and Client portal shows 5 points.

Click the **Board** tab at the top of the database. Projects are grouped
into columns by their Status value, and cards show the project's tags and
total points. The card background is tinted by the status option colour.
Look at the column menu and view controls to see how you could change the
board, filter it or create another view.

## Tour: Demo: Tasks

Open **Demo: Tasks** from the sidebar.

- **Done** is a Checkbox column.
- **Points** is a Number column styled as a bar so you can compare effort at
  a glance.
- **Project** is a Relation column linking each task to a project. Click a
  project chip to jump to that project's row page.
- **Tags** is another Multi-select column.
- **Due** is a Date column.
- **Remaining** is a Formula column using `if(Done, 0, Points)`: it shows
  the task's points while the task is open and 0 once it is ticked off.

Open the **OPEN** row button on a task to see its row page. The row page is
a normal page with the database columns as properties under the title, so
you can write longer notes about a task while keeping its structured values
in the database.

Click the **Open tasks** view tab to see a saved filter that hides completed
tasks. Because the view is saved, you can return to it with one click.

## Why this is a good workspace layout

A well set-up Baseless workspace makes everyday work easy to find and keeps
related information connected:

1. **Start with pages that explain the workspace.** A short Home or Start
   Here page with links to the important pages is more welcoming than a
   folder full of untitled notes.
2. **Use a database for anything repetitive.** Projects and Tasks show how a
   few typed columns — Select, Date, Number, Checkbox — make a big
   difference over plain text.
3. **Connect related databases instead of duplicating information.** The
   Task → Project relation means you record the project once, and the
   project's total updates automatically.
4. **Use rollups and formulas for the numbers you would otherwise add by
   hand.** Total points and Remaining points are always current.
5. **Save views for different situations.** The full table is good for
   editing, the Board is good for planning, and Open tasks is good for
   focusing on what is left.
6. **Use icons, colours and sections to make the sidebar scannable**, and
   keep a backup of the workspace folder.

## Build your own version

Try creating a new workspace from **Workspace → New workspace…**, then:

1. Create a **Home** page and a few pages you need, such as meeting notes
   or a reading list. Add icons and link them with `[[`.
2. Create a **Projects** database with Name, Status (Select), Tags
   (Multi-select) and Due (Date) columns. Add a few example rows.
3. Create a **Tasks** database with Name, Done (Checkbox), Points (Number),
   Project (Relation → Projects) and Due (Date). Add rows and link each task
   to a project.
4. On Projects, add a **Total points** rollup over tasks summing Points. On
   Tasks, add a **Remaining** formula with `if(Done, 0, Points)`.
5. Create a **Board** view on Projects grouped by Status and an **Open
   tasks** view on Tasks filtered to `Done` is unchecked.
6. Add custom sidebar sections for *Notes* and *Planning*, and star (`Favourite`)
   the pages you open most.

With that setup you have a friendly home page, a place for notes, a project
tracker with visual statuses and a clear list of what is still open — all
stored in one folder you own.

[[DOC-GUIDE-GETTING-STARTED]]

[[DOC-GUIDE-DATABASES]]

[[DOC-GUIDE-RELATIONS]]
