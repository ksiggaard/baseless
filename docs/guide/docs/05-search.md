---
id: DOC-GUIDE-SEARCH
title: Search, sidebar & navigation
order: 5
icon: "material:search"
section: SEC-DOCS
---
# Search, sidebar & navigation

Baseless is built for large notebooks as well as small ones. These are the
ways to move around quickly and keep your workspace tidy.

## Fuzzy finder

Press `Ctrl/Cmd + P` anywhere to open the fuzzy finder. It searches:

- page titles and page content;
- database names, column names and values in database pages;
- database page titles and properties.

Every word you type must match, but the words can appear in any order. Searches
are powered by a local full-text index that updates incrementally after edits.
Title matches appear higher than matches hidden in body text; exact and prefix
titles rank first, recent and favorite pages get a boost, and multiple words
match the title even when they are out of order. While typing, title results
appear immediately and matching body snippets highlight the words you searched
for. Results show a readable snippet, avoiding internal IDs.

When the search box is empty, your most recently opened documents appear first
(newest open at the top — up to 40 remembered opens), followed by favorites and
the remaining pages.
If nothing matches, press `Enter` (or click **Create page “…”**) to create a
new page named after your query. The preview pane on the right shows the
page's blocks, a database preview or a page's properties; previews are cached
while the finder is open so moving through results is instant. Drawing blocks
render as visual diagrams in the preview (including referenced drawings), and
raw drawing payloads are kept out of search snippets. Slides pages preview as a
stack of slide-layout cards (layout badge, title, media, bullet list and a
compact code tag) and Quiz pages preview as question cards (type, timer/points,
prompt with inline Markdown, answer choices with the correct ones highlighted
and media chips) rather than raw markdown/JSON blocks.

The finder keeps keyboard focus inside the dialog, makes the rest of the app
inert while open, announces result counts to screen readers and restores focus
when closed.

- `↑` / `↓` / `Home` / `End` — move through results
- `Enter` — open the highlighted result (or create a page when there are no matches)
- `Ctrl/Cmd + Enter` — open it in a new tab
- `Shift + Enter` — open it in a new window
- `Escape` — close the finder

The search icon in the sidebar header opens the same finder.

## Tabs

Every page or database you open stays in a tab. Click a tab to switch back,
drag tabs to reorder them, or close a tab with `Ctrl/Cmd + W` or its `×`.
Opening something in a new tab is useful when you want to compare two pages
or keep a database open while reading notes beside it.

## The sidebar

The sidebar holds your workspace navigation. You can switch between three
modes with `Ctrl/Cmd + Shift + B`:

1. **Expanded** — the full tree with sections, favourites and page names.
2. **Compact** — a narrow icon rail with search, new page/database, Library
   and the workspace menu, plus your most recently opened pages. Click the
   small chevron or the brand mark to slide out the full sidebar as an
   overlay.
3. **Hidden** — the sidebar disappears and the main area uses the full
   window width.

When the workspace has more pages or sections than fit, the expanded
sidebar's navigation list scrolls on its own; the brand header, Library row,
**Customize sidebar** button and workspace footer stay visible. The compact
mode's full sidebar overlay uses the same independently scrollable list.
Clicking an item never moves the list — even a partially visible item at the
edge, or an item reached by scrolling to the bottom. Only opening an item that
is completely outside the visible list (for example from search or a link)
scrolls it minimally into view. Expanding, collapsing or re-rendering the tree
also keeps the scroll position exactly where you left it.

### Favourites

Click the star in the top bar of a page or database to add it to
**Favourites**. Favourites stay at the top of the expanded sidebar for quick
access. Click the star again to remove an item.

### Custom sections

Use **Customize sidebar** to create your own sections, such as *Projects*,
*Areas* or *Archive*. You can rename, reorder or delete sections; deleting a
section moves its items back to **Pages**. Drag a page or database onto a
section header to move it there, or drag it back to **Pages** to remove it
from a custom section. Use the **+** next to a section header to create a new
page directly inside that section.

### Page tree

Drag pages and databases in the sidebar to:

- reorder them;
- nest a page inside another page;
- move them into or out of custom sections.

The tree remembers the arrangement. Use the **reload workspace** button in
the sidebar header if you edit files outside Baseless and want the app to
re-read the folder.

## Library and orphaned items

Click **Library** in the sidebar under the brand to open a flat list of every
page and database in the workspace, regardless of where it sits in the tree.
Each result shows its name, its **Source** (parent page or database), when it
was created and when it was last edited.

The Library has tabs:

- **Pages** — the flat list of pages and databases.
- **AI workspace** — workspace instructions, memory, skills and personal
  memory. This tab only appears while the AI assistant is enabled in Settings
  → AI; with AI off, the Library shows no AI tab or AI content at all.

On the **Pages** tab, use the filter chips to focus the list:

- **All** — every page and database (database pages are hidden here; open
  them from their database).
- **Parentless** — items with no parent, such as root-level pages.
- **Unreferenced** — items the sidebar can no longer reach through a parent
  link, a page link or a database relation. This is useful for finding old
  notes after reorganising or deleting a parent page.

Deleting an item with children lets you delete the children too, or keep
them in the Library so they become parentless. Locked children are left
untouched.

## Media library

Click **Media** in the sidebar (next to Library and Calendar) to open the
centralised media library for every image, video, audio file and other file
in the workspace. New uploads are stored in the single `assets/` folder
(legacy files in `attachments/` remain supported and appear here too).

- **Browse and filter** — search media or referencing pages, filter by
  Images, Videos, Audio or Files, and open the **Orphans** view to see files
  that are not referenced anywhere in the workspace. Audio-only `.webm`/MP4
  files (and `.webm` files referenced by audio blocks) are classified as audio,
  and searching by kind/type (for example “audio”) finds every audio file even
  when it has no original filename or references. Switch between **Cards**
  (the default card-in-a-list layout with larger previews) and **List** (the
  compact row layout); the choice is remembered on this computer.
- **References** — each file lists every place it is used (page content,
  image/video/audio blocks, link previews, slide backgrounds, covers, page or
  database icons and the workspace icon) with clickable links to those pages,
  databases and workspace settings.
- **Orphan cleanup** — delete individual orphaned files or **Delete orphans**
  to clean them all at once. Referenced files are protected from deletion.
- **Add media** — **＋ Add media…** uploads an image, video, audio file or
  other file directly into the library.
- **Reuse while editing** — image, video and audio blocks, slide backgrounds,
  covers and image icons open the media picker, which lists existing library
  files (with search and upload-new) so the same media can be reused in many
  places without copying it.
- **S3 storage** — files stored in S3 show a badge and can be downloaded,
  have their local copy removed, or be removed from S3 directly from the
  library; S3-only files are still listed even when no local copy exists.
- **Keep media out of Git** — tick this option to store media locally but keep
  it out of Git commits. It adds `assets/` and `attachments/` to `.gitignore`
  and untracks already-tracked media while keeping the local files; existing
  Git history is not rewritten.

## Overall calendar

**Calendar** sits in the sidebar next to **Library** and shows one month grid
containing dates, datetimes and timespans from **all databases** in the
workspace. Use **Choose events** above the grid to open a picker listing each
database with a checkbox and, nested inside it, checkboxes for every date
property (marked as date, datetime or range). A database checkbox toggles all
its date properties and shows a partial state when only some are selected;
**Select all** and **Clear all** reset the whole selection. The picker closes
on Escape or clicking outside. The month navigation, Go to… dialog, Today
button, non-empty month jumps, regional week start and multi-day range bars
match the per-database calendar view. Click an event to open its database page;
event chips show the source database and date property. Date fields with an
optional recurring setting (every X days, weeks, months or years, such as a
yearly birthday) also show their repeating occurrences here, marked with a
repeat icon; the source picker labels recurring date properties.

## Finding your way back

- Use the **breadcrumbs** at the top of a page or database to jump to a
  parent.
- Use the **back/forward** history in the top bar to retrace your steps.
- Press `Ctrl/Cmd + P` whenever you are unsure where something lives.

[[DOC-GUIDE-WORKSPACE]]

[[DOC-GUIDE-ARCHITECTURE]]
