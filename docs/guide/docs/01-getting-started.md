---
id: DOC-GUIDE-GETTING-STARTED
title: Getting started
order: 1
icon: "material:rocket_launch"
section: SEC-DOCS
---
# Getting started

This page gets you from opening Baseless for the first time to writing your
first page and creating your first database. It takes about ten minutes.

## Open the app and choose a workspace

A **workspace** is simply a folder where Baseless keeps one collection of
pages and databases. On first launch the app opens a default workspace; you
can switch or create another one at any time from the workspace menu.

1. Start Baseless.
2. Click the workspace button (with the workspace icon and name) at the
   bottom of the sidebar.
3. Choose **Workspace** to see the current folder and its settings, or
   **New workspace…** to create a fresh one in a folder of your choice.
4. Choose **Documentation** whenever you want to come back to this guide.

Tip: pick a folder you already back up, such as a documents or notes folder.
Every workspace is self-contained, so copying that folder copies your data.

## The window at a glance

- **Sidebar (left)** — your pages and databases, organised in sections and
  a page tree. Favourites appear at the top.
- **Tabs (top)** — every page, database or view you open stays in a tab so
  you can switch back quickly.
- **Main area** — where you write pages or work with databases.
- **Top bar** — breadcrumbs, favourite star, page or database menu (`⋯`) and
  view controls.
- **Workspace menu (bottom-left)** — Workspace, Settings and this
  Documentation workspace.
- **Sidebar toggle** — switch between the full sidebar, a compact icon rail
  and a hidden sidebar.

## Your first page

1. Press `Ctrl/Cmd + N` and choose **Page** (or click the new-page button).
2. Give it a title, then click below the title and start writing.
3. Press `/` on an empty line to open the insert menu: headings, bullet
   lists, checkboxes, quotes, code blocks, tables, images, links and more.
4. Select text to open the formatting bar for bold, italic, underline,
   highlight colours and text colours.
5. Everything saves automatically. You can close the tab or quit the app
   whenever you like.

Try adding a heading, a bullet list and a checkbox to your first page. If
you get stuck, press `Escape` to close any menu or popup.

## Your first database

Databases are ideal for things that repeat: projects, tasks, books, people,
invoices or ideas.

1. Press `Ctrl/Cmd + N` and choose **Database**.
2. Click **+ Add column** in the table header to add columns. Give the first
   useful column a type — for example **Select** for a status, **Date** for a
   due date or **Number** for a score.
3. Click **+ New page**, type a title and fill in the cells.
4. Click a cell to edit it. Press `Enter` to save and move on.
5. Hover a page's title cell so its page icon turns into a drag handle, click
   it and choose **Open page** — or hold `Ctrl/Cmd` and click the page name — to
   open its page: a normal page that shows the same values as properties.
6. Use the **+** in the header to add more columns, and drag column edges to
   resize them.

Want columns that update themselves or link two databases together? See
**Relations, rollups & formulas** after you are comfortable with the basics.
Once you are comfortable, open the database `⋯` menu to explore **Templates**,
**Create extension**, **Page layouts**, **Private** and **Lock**, or use the
view tabs to switch to **List**, **Board**, **Calendar**, **Dashboard** and
**Timeline** layouts.

## Find things in a hurry

Press `Ctrl/Cmd + P` to open the fuzzy finder. Start typing a title, a word
from a page, or a value from a database page. Use the arrow keys to pick a
result and press `Enter` to open it, `Ctrl/Cmd + Enter` to open it in a new
tab, or `Shift + Enter` to open it in a new window.

The sidebar search icon on Linux/Windows and the keyboard shortcut both open
the same finder.

## Useful keyboard shortcuts

| Shortcut | What it does |
| --- | --- |
| `Ctrl/Cmd + N` | Create a new page or database |
| `Ctrl/Cmd + P` | Open the fuzzy finder |
| `Ctrl/Cmd + W` | Close the current tab |
| `Ctrl/Cmd + Shift + B` | Cycle sidebar: full → compact rail → hidden |
| `Ctrl + Shift + M` | Show or hide the application menu bar (Linux/Windows) |
| `Ctrl/Cmd + ,` | Open Settings |
| `Ctrl/Cmd + Shift + P` | Open the Super tool menu (theme, AI, zoom, Git, workspace actions) |
| `Ctrl/Cmd + Shift + A` | Open or close the assistant chat (when enabled) |
| `Ctrl/Cmd + Shift + N` | Start a new assistant chat (when enabled) |
| `Ctrl/Cmd + Shift + U` / `L` / `S` | Git push / pull / sync (Git workspaces) |
| `Ctrl/Cmd + =` / `-` / `0` | Zoom in / out / reset zoom |
| `/` | Insert a block on an empty line |
| `Ctrl/Cmd + B / I / U` | Bold / italic / underline selected text |
| `Ctrl/Cmd + Shift + X` | Strikethrough selected text |
| `Ctrl/Cmd + Shift + H` | Highlight selected text with the default highlight color |
| `Ctrl/Cmd + Shift + C` | Open the text color palette for selected text |
| `Ctrl/Cmd + Shift + E` | Clear formatting from selected text |
| `Escape` | Close menus, pickers and dialogs |

When text is selected in a page block, applying a format with a shortcut or
the formatting bar keeps the selection active so you can stack styles without
selecting the text again.

## Super tool menu

Press `Ctrl/Cmd + Shift + P` anywhere to open the **Super tool menu**: a
searchable command palette of actions based on what you are looking at. A
small header shows the current workspace and a **Read-only** badge when the
workspace is read-only. Type to filter — search is fuzzy, so it tolerates
typos and unfinished words, understands common aliases (`prefs`, `colour`,
`trash`), matches action names, keywords and shortcuts (for example
`ctrl+shift+u`), highlights the matched letters and ranks the best matches
first. Actions you recently used appear in a **Recent** section while
browsing, and frequently used actions rise within their group and get a
small search boost.

From it you can create a page or database, search pages and databases, open
the Library, Media or Calendar, act on the current page or database (rename,
duplicate, favorite, copy link, lock, keep private from AI/MCP, delete, undo
or redo page edits, revision history, export as PDF, open in a new tab, open
the file in its default app, add a page to a database, pull a database page
out, change the icon or cover, clean unused assets, manage templates and
extensions, set width, toggle full width, change density/font/table of
contents, switch between Document and Slides page types, set a database page
limit or view-tab layout, or show/hide the properties panel), import or
export database data as `.xlsx` / `.ods`, cycle the sidebar, jump directly to
a Settings tab (Regional, Themes, Application, AI, Maintenance or About),
change the color theme, zoom in/out/reset, reload the workspace, optimize the
local database or rebuild the search index, open the workspace folder, back up
or restore a workspace from a backup folder, check
for updates, clear recent actions or reset action usage stats, run Git
sync/pull/push or branch actions (new/switch/merge/close), resolve Git
conflicts, enable or clone Git hosting, **Pull article from URL…**, switch
workspace, or open Documentation. **Restore workspace from backup…** asks for
a backup folder and an empty destination folder, then opens the restored
workspace.

When you are in the Library, Media or Calendar view, the palette also offers
actions for that view (switch Library tabs and focus search, add/refresh
media, switch layout, filter or delete orphans, exclude media from Git, and
act on a selected media file: copy its path, download from S3, remove the
local/S3 copy or delete an orphan; jump to today, a specific month or change
calendar sources). Click a media card or row to select it for those actions.
With text selected, selection actions appear for searching pages with that
text, creating a new page from the selected text, or asking the AI assistant
about it. The palette traps keyboard focus while open, marks the rest of the
app inert, announces result counts to screen readers and validates max-width
input live.

Actions that cannot run right now — for example editing in a read-only
workspace or changing a locked page or database — stay visible but are
disabled with the reason shown. If nothing matches what you typed, choose
**Search pages for “…”** to hand the query to the fuzzy finder, or **Ask AI
about “…”** when the assistant is enabled.

Navigate with the arrow keys, `Home` / `End`, `PageUp` / `PageDown`, or
`Ctrl/Cmd + N` / `Ctrl/Cmd + P`; press `Enter` to run the selected action and
`Escape` to close the menu (focus returns to where you were).

**Picking a color theme from the list:** choose **Change color theme…** (or
press the right arrow on it) to open the theme list; the breadcrumb and
`Backspace` on an empty search return to the main list. Use the arrow keys
(or hover) to move through themes — the whole app previews each theme live as
you select it. Press `Enter` (or click) to commit and save that theme; press
`Escape` to cancel the preview and restore your previous theme.

## What to learn next

- **Pages & writing** — make your notes look good and organise them into a
  page tree.
- **Databases** — learn every column type, all six view layouts, filters,
  grouping, conditional formatting, templates, page-property layouts,
  buttons, formula summaries, charts, tables and extended databases.
- **Relations, rollups & formulas** — connect databases, configure forward
  and inbound rollups, and master the full formula language including
  relation traversal, list callbacks, dates and styled output.
- **Workspace tour** — see a complete, well-organised example and copy
  its ideas into your own workspace.

[[DOC-GUIDE-PAGES]]

[[DOC-GUIDE-DATABASES]]

[[DOC-GUIDE-RELATIONS]]

[[DOC-GUIDE-ARCHITECTURE]]
