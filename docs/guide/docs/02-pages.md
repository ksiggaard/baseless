---
id: DOC-GUIDE-PAGES
title: Pages & writing
order: 2
icon: "material:description"
section: SEC-DOCS
---
# Pages & writing

Pages are where you write. A page can be a quick note, a long document, a
meeting record, a checklist, a recipe or a hub that links to other pages.
Baseless saves every change automatically, so there is no Save button to
remember.

## Creating and organising pages

- Press `Ctrl/Cmd + N` and choose **Page**, or use the **+ New page** button
  in the sidebar.
- Click a title to rename it. The title and everything you write are saved
  automatically.
- Pages live in a tree in the sidebar. Drag a page onto another page to make
  it a child page, or drag it between siblings to reorder it. Dropping a page,
  database, quiz, drawing or slides page directly on top of a page row (its
  middle band) does both: it becomes a child of that page in the tree and a
  page link is appended to that page's document content, so the link shows up
  at the end of the page.
- Click the star in the top bar to add a page to **Favourites**.
- Right-click a page or use the sidebar `⋯` menu for actions such as
  **Duplicate**, **Add to favourite**, **Open in new tab**, **Lock** and
  **Delete**. The page's top bar `⋯` menu also includes **Delete page** (and
  **Delete database** on a database page); it asks for confirmation, and if the
  item has child pages you can delete them too or keep them in the Library.
- **Duplicate** copies a page together with its child pages and updates the
  links inside the copy to point at the new pages.

When you delete a page that has child pages, Baseless asks what you want to
do: delete the children too, or keep them in the **Library** as parentless
pages. Deleting a page also removes links to it from other pages. If the page
is a database row's page, **Delete page** also deletes that database row (so
it disappears from table, list, board, calendar, dashboard and timeline views) and returns you to
the view you came from — for example the calendar you opened it from.

To keep a database page as a normal page instead, open its `⋯` menu (or the
row/card menu in the database) and choose **Pull out of database…**. Pick
**Sidebar (top level)** or **Inside a page**. The page title and content are
kept, but its database properties and values will be lost and it disappears
from the database.

## Pull article from URL

From the **Super tool menu** (`Ctrl/Cmd + Shift + P`) choose **Pull article from
URL…** and paste a web address. Baseless asks for the URL, fetches only that
page (not the whole site) and extracts the readable article part. If the page
is not clearly a single article, it asks **what to pull** so you can edit or
choose the text before saving. Images on the page are downloaded into the
workspace and embedded in the new page, along with a source link. The article
opens as a normal page you can edit. If a site challenges an automated fetch
with HTTP 403, Baseless retries through its browser network stack (and a
generic preview user agent); no site-specific rules are used.

## The block editor

Every paragraph, heading, list, quote, code block, divider, image, link and
table in a page is a **block**. Blocks make it easy to mix text and rich
content in one document.

Write normally, then use these blocks:

- **Headings (H1–H4)** — type `# ` or use the `/` menu to give a page clear
  structure. Headings also build the page's table of contents.
- **Bullet and numbered lists** — press `Tab` / `Shift + Tab` to indent and
  outdent list items.
- **Checkboxes** — type `[] `, `[x] ` or `- [ ] ` at the start of a line; click
  the box to tick it off.
- **Quotes and dividers** — for emphasis and visual breaks.
- **Empty paragraphs** — leave a line empty (press `Enter` twice) to add
  vertical space between blocks. Empty paragraphs are kept when you leave and
  return to the page.
- **Code blocks** — with language labels and syntax highlighting; use
  `Shift + Enter` for a new line inside a block.
- **Mermaid diagrams** — add a code block and choose **Mermaid** as its
  language (or type `/mermaid` for a starter diagram), then write a fenced
  Mermaid diagram such as `graph TD` → `A[Start] --> B[End]`. A rendered
  preview appears under the code and updates as you type, with a clear error
  message for invalid syntax. Use the Mermaid block's icon buttons (hover for
  tooltips): **Hide code** (show only the chart; the choice is saved in the
  page with the `preview` fence flag) / **Show code**, open the **Background
  color** menu to choose **Light**, **Dark** or **Default** (a checkmark marks
  the current setting; the choice is also used when saving the SVG),
  **Save SVG** to export the chart as a standalone SVG file, and **Full
  screen** to open the chart in a viewer whose icon buttons zoom out/in,
  **Fit**, reset to **100%**, choose the background, save SVG or close. In
  full screen, drag to pan,
  scroll to pan and use `Ctrl/Cmd` + wheel (or the +/− keys) to zoom; press
  `Esc` or **Close** to leave. Diagrams render locally and offline through
  Mermaid in strict security mode (click handlers and HTML in labels are
  disabled, so untrusted diagram text cannot run scripts). Diagram colours
  follow the active theme and use its highlight colours from Settings →
  Themes. Mermaid blocks also
  render in revision history.
- **Charts** — type `/chart` to insert a database-backed chart block and open
  **Chart settings**. Choose a database, chart type, **Category / X property**,
  **Value / Y property**, aggregation (sum, average, median, count, minimum,
  maximum), optional **Group by** series, filters, palette, legend visibility
  and position, and optional title. Supported chart types are **bar**, **line**,
  **stacked bar**, **pie**, **donut**, **radar**, **scatter**, **bubble** and
  **mixed** (bar + line with an optional comparison value). The settings are
  stored as JSON in the `chart` code fence and update live as the chart block
  re-renders; chart blocks show only the graph by default, with **Show JSON** /
  **Hide JSON** on the block toolbar when you want to edit the settings as
  text. Use the chart button on the toolbar to reopen **Chart settings** later.
  Hover (or tap) bars, points, slices and radar vertices to see a styled detail
  tooltip with the series and values; hovering a series or legend entry also
  highlights its marks and dims the others. On bar, line, stacked, mixed,
  scatter and bubble charts, **drag across the plot area** to zoom into that
  portion; use **Reset zoom** to return to the full chart (drag again while
  zoomed to zoom further).
- **Formula summary / sparkline** — type `/summary` to insert a compact live
  metric or SVG sparkline from a Number, Formula or Rollup column. Choose the
  database, value property, aggregation (Sum, Average, Minimum, Maximum,
  Count, Last or First), Metric or Sparkline display, title/prefix/suffix/
  decimals and colour. The block shows friendly empty/error states when its
  database or column is missing and updates with the live data. See
  **Databases → Formula summary blocks and sparklines**.
- **Button** — type `/button` to insert a page-local button and open the flow
  editor. A button can prompt for typed inputs, derive temporary variables
  with formulas, branch with If / else, open pages/databases, create or query
  database pages, set page properties, run batch update/delete actions, and
  append or prepend blocks. See **Databases → Button properties and blocks**.
- **Inline database** — type `/inline-database` to embed an existing or new
  database in the page with its own page-local views and layouts. See
  **Databases → Inline databases**.
- **Columns** — drag blocks side by side into equal-width columns (up to
  four) for cards, comparisons or side-by-side notes. In markdown a column row
  is a `::: columns` block with `::: column` sections (each closed by `:::`),
  and a column can be made wider with a weight: `::: column 2` takes twice the
  width of a normal `::: column` (weights 1–4).
- **Boxes** — wrap blocks in a bordered card with `::: box`, closed by `:::`
  on its own line:

  ```markdown
  ::: box tip Good to know
  **Boxes** group blocks into one card.
  :::
  ```

  The optional variant after `box` sets its accent colour: `note` (the
  default), `tip`, `warn`, `success` or `danger`; the remaining words on the
  `::: box` line are the box title (for example `::: box warn Watch out`).
  Containers nest: a box can sit inside a `::: column`, and a `::: columns`
  row can sit inside a box, so you can put side-by-side boxes in columns, or
  frame a two-column comparison in one box. On slides each box renders as a
  card (in the Cards layout a box is one card) and inside cards groups its
  blocks. The same containers work on ordinary pages.
  In the editor, open a block's handle menu and choose **Box ▸** to **Wrap in
  box** / **Remove box**, pick a variant colour, or type a **Title** — it is
  the same `::: box` metadata. Wrapping a list item wraps its whole list (a
  list is one group), and wrapping a block in a column row wraps the row.
  Boxes render as tinted cards in the editor with an inline title field;
  pasting `:::` markdown keeps the grouping, and typing the `::: box` /
  `::: columns` lines in the editor converts them into real containers as
  soon as you type the closing `:::` line. The **?** button in the slide
  preview header shows a short syntax cheat sheet.
  **How slides group blocks:** the Cards layout puts every *group* of body
  blocks in its own card, where a group is one list, a run of consecutive
  images, a single block (a paragraph, heading, table, code block…) or one
  `::: box`. So a slide with a bullet list followed by three paragraphs shows
  four cards; wrap the paragraphs in one `::: box` (or pick the **Content**
  layout) to get a single card with those blocks grouped together. In markdown
  the same slide is:

  ```markdown
  ::: box tip One card
  Hej

  - Hej
  - Hej

  He
  :::
  ```
- **Move or copy a block to another page** — drag the block's handle (the
  dotted grip on its left) onto a page row in the sidebar, or open the block
  handle menu and choose **Move to page…** or **Copy to page…** and pick a
  page in the searchable list. The block is appended to the end of the target
  page's document. Moving removes it from the current page; copying leaves the
  source page untouched. If the source page had only that block, moving leaves
  an empty paragraph. Several selected blocks move or copy together in source
  order. Read-only workspaces and locked pages cannot be changed.
- **Block context menu** — right-click a block (or click its dotted handle) for
  block actions such as **Copy**, **Cut**, **Paste**, **Duplicate**, **Delete**,
  **Turn into ▸**, **Columns ▸** and **Box ▸** (wrap/unwrap a `::: box`, pick
  its variant colour, edit its title). Every action shows a small icon, like the
  sidebar page menu. Link blocks also offer **Copy link**, which copies the
  URL to the system clipboard.
- **Tables** — type `/table` and pick the grid size (default 3 × 3). Click a
  cell to edit. Use `Tab` / `Shift + Tab` and the arrow keys to move between
  cells. Drag across cells to select a range; right-click for insert/delete
  rows and columns, merge/split cells and header toggles. Drag column and row
  edges to resize. Hover a row or column and use the blue grip for a
  searchable actions menu.
  - Each column can have a **column type**, chosen from the **Column type**
    submenu in the right-click cell menu or the column grip handle menu:
    **Text** (freeform, default), **Select** and **Multi-select**
    (semicolon-separated options, e.g. `Open; Done`), **Date**, **Number**
    (choose how many decimals are allowed), **URL** or **Email**. When the
    first row or column is a header, its cells stay plain text.
  - Every column can be sorted from the **Sort** submenu (Custom order,
    Ascending or Descending) in the same menus. Switching back to custom
    restores the original row order. A header row stays first while sorting.
  - **Header row** and **Header column** are only offered on the first row and
    first column respectively; other rows and columns cannot be headers.
  - Use the table's block handle menu and choose **Full width** to let it span
    almost the full page width; this is remembered on the block.
- **Images** — paste, drop or insert an image from the `/` menu or cover
  controls. Inserting or changing an image opens the Media library picker,
  where you can reuse an existing workspace image or upload a new one from
  your computer. Images are stored in the central `assets/` media folder, so
  they stay with your notes and can be reused on other pages. New pictures
  are resized to 4K and saved as compact WebP files; change **Image quality**
  in **Settings → Application → Images** if you want smaller files or more
  detail. You can crop, resize or open the image annotator to add pen
  strokes, arrows and text.
- **Audio** — type `/audio` (or choose **Audio** from the `/` menu) to import
  an audio file, reuse one from the Media library, or record from the
  microphone. Recordings are compressed to compact WebM/Opus
  (128 kbps) files and stored in the workspace alongside your pages. Each
  audio block has a player with play/pause, an elapsed-time timer, its total
  length shown before you press play (read from the asset metadata, including
  recorded WebM files that omit a duration header), a live **spectrum analyser**
  styled behind the progress bar that reacts to the audio while it plays, and
  a progress bar you can scrub. While you stay on the page, the player and
  recorder controls stay inside the page itself (the recording card is red
  and shows a live incoming waveform and timer). If you change pages while
  audio is playing or recording, the controls move into a thin bottom bar:
  the recording bar is red with waveform and timer, and the playback bar has
  the player controls, a scrubber and a button to jump back to the page the
  audio came from. The bar leaves room for the floating AI assistant button.
  Return to that page and the controls move back inline.
  Use the stop button to finish and save a recording (it is added to the page
  where you started), or discard it. Audio respects the workspace's allowed
  file formats in Settings → Content.
- **Video** — type `/video` (or choose **Video** from the `/` menu) to insert
  a local video block. Choose **Choose video file** to upload a video from this
  computer, **Media library** to reuse an existing library video, or
  **Record with webcam** on a computer with a webcam and
  microphone (recording is disabled when the device cannot capture video).
  Recordings use WebM, show a live preview with an elapsed timer while
  recording, and can be saved or discarded; stopping saves the video into the
  workspace and inserts the block on the page. Videos play inline with native
  controls and respect the workspace's allowed file formats. If you navigate
  away while recording, the controls move to a thin bottom bar so you can
  return, stop or discard.
- **Captions** — images, videos, drawings, Mermaid diagrams and charts can have
  a small caption underneath. Hover or focus the block and click
  **Add a caption…** below it; type the caption and press `Enter` to finish
  (`Esc` also finishes editing). Captions always show once written; clear the
  caption text to remove it. Captions move and save with their block.
- **Links** — paste a web address to turn it into a tidy link card with
  title, description and preview image. YouTube links can embed a player
  (hover the player and use **✂** to set an optional start/end clip in seconds
  or `m:ss`; this range is respected in page blocks and Slides)
  right in the page.
- **Page links** — type `[[` and choose a page to create a card that opens
  that page. Pasting a `baseless://page/…` or `baseless://database/…` link
  also converts it into a page link.

## Math blocks

Type `/math` (or use **Turn into → Math**) to insert an advanced math block.
Write LaTeX in the source field; the rendered equation appears above it live
using the bundled offline KaTeX renderer (MathML), with a copy button for the
LaTeX source and a hide/show formula toggle (to show only the rendered result).
The hidden state is stored on the block as ` ```math preview ` and persists
across reloads. Fractions, roots, powers, subscripts, Greek letters, matrices,
sums/integrals, delimiters and other standard LaTeX math are supported. Invalid
syntax shows a short inline math error while keeping your source editable. The
block is stored as a ` ```math ` fence in the page markdown and also renders in
Slides and column layouts.

## Graphing calculator blocks

Type `/graph` (or **Turn into → Graphing calculator**) to insert a TI-style
function graph block. Write one or more functions, one per line:

```
y = sin(x)
y = x^2 - 3
```

Calculator-style expressions support `+ - * / ^`, parentheses, implicit
multiplication (`2x`, `2(x+1)`), `pi`/`e`, and functions such as `sin`, `cos`,
`tan`, `sqrt`, `abs`, `ln`, `log` (base 10), `exp`, `min` and `max`. Use `#`
or `//` for comments. Optionally set the graph window with `xmin = -10`,
`xmax = 10`, `ymin = -10`, `ymax = 10`, and disable the grid with `grid = off`
(default window is -10..10 on both axes). The preview draws labeled axes,
grid lines and colored curves with a legend; use **−**, **+** and **Reset** to
zoom the window, and the hide/show formula toggle to show only the rendered
graph (` ```graph preview ` persists the hidden state). Invalid lines show
readable errors without blocking valid curves. Graphs are stored as
` ```graph ` fences and render in Slides too.

## Formatting text

Select text to open the formatting bar:

- **Bold**, **italic**, **underline**, **strikethrough** and **inline code**;
- **Text colours** and **highlights**.

Insert a **Spoiler** block from the `/` menu (or turn an existing block into
one). A newly created spoiler starts **visible with focus inside it** so you
can type straight away. Once you hide it, its text is replaced by redaction
bars (varying widths in the same colour as the text) but keeps roughly the
same space on the page.

- Click the eye button — or use **Hide spoiler** / **Show spoiler** in the
  block menu — to hide or unhide the text. Showing a spoiler moves focus inside
  it for editing and lets you select its text normally; hiding it selects the
  block.
- Click a hidden spoiler (or move onto it with the arrow keys) to select the
  block. Press **Enter** or **Space** on a selected hidden spoiler to reveal it
  and put the caret inside it.
- While shown, use the copy button to copy the revealed text to the clipboard.
  Spoilers are a visual convenience, not encryption — the text is still stored
  in the page file.

The highlight button applies your default highlight colour; the small arrow
next to it opens the full palette. Both the highlight and text colour palettes
start with **Default** to remove the highlight or custom text colour. You can
choose a **Theme-based** or **Color-blind friendly** highlight palette in
**Settings → Themes**.

Press `/` on an empty line to insert any block type, or type continuously and
use `Ctrl/Cmd + B / I / U` for bold, italic and underline. With text selected
you can also press `Ctrl/Cmd + Shift + X` for strikethrough,
`Ctrl/Cmd + Shift + H` for the default highlight, `Ctrl/Cmd + Shift + C` to
open the text colour palette, and `Ctrl/Cmd + Shift + E` to clear formatting. Applying
a style from a shortcut or the formatting bar keeps your selection active, so
you can stack formatting without selecting the text again.

## Keyboard shortcuts overview

Open the **Super tool menu** (`Ctrl/Cmd + Shift + P`) and choose **Keyboard
shortcuts** (or **View all…** in the Keyboard shortcuts card on the welcome
screen) to open a searchable overlay of every shortcut. Type to filter by key
or action; press `Esc` or click outside to close it.

## Slides pages

Create a **Slides** page from the New page menu (press `S` in the menu) or
switch any normal page with the page `⋯` menu → **Page type** → **Slides**.
New Slides pages get the **Slideshow** (`slideshow`) icon by default.
Slides pages are still ordinary markdown blocks: a standalone `---` line on its
own starts a new slide. For example:

```
---

# Welcome to my presentation

---

![Photo](assets/photo.png)

- List item 1
- List item 2

---
```

While you edit, the right side shows a live preview of the slide containing
the cursor, with a **?** slide syntax help button (dividers `---`, steps
`+++`, boxes, columns, nesting and the Cards grouping rule, with an
example), a slide settings button, **Second screen** and **Present**. Use
**+ New slide** next to **+ New block** at the end of the editor to add a
slide — it inserts the standalone `---` divider when needed plus a fresh empty
paragraph and focuses it for typing.

**Slide accordion and reordering.** The editor groups each slide into a
collapsible accordion section. Each slide header is styled like a step break —
a dashed rule with a **Slide N** pill (plus a short content summary).
Click the header or its chevron to collapse/expand the slide. Drag the handle
on the right of the header to reorder the entire slide (including its
settings, steps, columns and blocks), or use the up/down buttons for the same
move without dragging.

**Steps inside a slide.** A standalone `+++` line (3+ plus signs) starts the
next step within the same slide (it also formats instantly when typed, or
insert **Step break** from the `/` menu):

```
## Why Baseless?

- Notes are plain files

+++

- Databases live beside them

+++

- Works offline
```

Next/Right/Space/click reveals the next step before moving to the next slide;
Previous/Left reverses steps and enters a previous slide at its last step. The
presenter counter shows `Slide 2 / 6 · Step 1 / 3` when a slide has steps. The
editor preview and overview always show the complete slide. While presenting,
future steps reserve their layout space (hidden until revealed), so text that
is already on screen does not jump or reflow when the next step enters.

**Slide settings.** Settings are stored as a fenced `slide` JSON block at the
top of a slide, but that block is hidden from the Slides editor so you never
have to look at JSON. Use the tune/settings button on a slide's accordion
header (or the settings gear in the preview header) to edit the slide
visually; a small accent dot on the header button shows the slide has
settings, and hovering it summarizes them. Hand-writing the block in the
markdown file still works:

```slide
{
  "background": "assets/photo.webp",
  "backgroundFit": "cover",
  "backgroundPosition": "center",
  "backgroundDim": 45,
  "backgroundGradient": "dark",
  "backgroundGradientStrength": 65,
  "layout": "cover",
  "align": "center",
  "transition": "zoom",
  "notes": "Welcome the audience and pause after the title."
}
```

Speaker notes for each slide are stored in the same ` ```slide ` settings block
as `"notes": "…"`. Every slide in the editor accordion has a **Speaker notes**
box underneath its blocks; type notes there and they appear in the Presenter
view on the second screen. Notes are never shown on the slide itself. Speaker
notes support Markdown styling and bullets — `**bold**`, `*italic*`, `` `code` ``
and `- bullet` or `1. numbered` lines render with formatting in the presenter
view, and the speaker notes box has compact **B**, **I**, **•** and **1.**
formatting buttons.

Click the settings gear in the preview header or the tune button on a slide
accordion header to change the same fields without writing JSON. **Layout** is
a visual picker with a small wireframe
preview for every layout — hover or focus an option to preview it live on the
slide beside the editor, then click to apply it. The popover is placed outside
the slide preview pane (to its left on wide split layouts, or below/above it
when the layout is stacked) so it never covers the preview while you configure
a slide; background darkening and gradient strength sliders also preview live
while dragging. The popover always fits inside the program window and scrolls
when its settings/layouts are taller than the window. Available layouts are **Auto** (chooses from content), **Title**,
**Section**, **Content**, **Media** (large media under the heading), **Text +
media** (`split`), **Media + text** (`media-left`), **Sidebar left**
(`sidebar-left`), **Sidebar right** (`sidebar-right`), **2 columns**
(`columns-2`), **3 columns** (`columns-3`), **4 columns** (`columns-4`),
**Comparison** (`comparison` — two columns split at their headings), **Cards**,
**Image grid**, **Full image** (`full-image` — edge-to-edge image with a caption
overlay), **Quote** (`quote` — centered pull quote), **Statement** (`statement`
— large centered statement), **Center** (`center` — centered content) and
**Cover** — great over a background image. Other settings: **Alignment** (left/center),
**Background image** (choose/change/remove an asset; fit `cover`/`contain`,
position presets, and a 0–100% darkening scrim), **Gradient overlay** (`None`,
`Darker gradient` or `Lighter gradient`, with a 0–100% strength), this slide's
**Transition**, and the **All slides transition** page default. **Slideshow color
theme** locks a color theme to the whole slideshow, independent of the active
app theme; **Follow active theme** is the default. The locked theme is used in
the editor preview, presentation, overview and presenter previews. If the
chosen theme is unavailable (for example a removed theme or System without
Omarchy), slides safely fall back to the active app theme. Gradients sit
on top of the background image to keep text readable; the lighter gradient
switches slide text to a dark ink. Auto layouts adapt to their content: single
headings become title/section slides, consecutive images become an image
grid, multiple independent body groups become cards (one card per list,
per image run, per block, or per `::: box` — wrap blocks in a `::: box` to
make them one card), and lists, quotes, code,
tables, links, drawings, video, audio and **inline database views** are
rendered in the slide. YouTube link embeds render as players on slides and
respect the link block’s start/end clip range. Manual side-by-side layouts can
also use the regular `::: columns` blocks.

**Second screen / Presenter view.** Click **Second screen** beside **Present**
to open the presenter window on another display (or as a floating window on a
single display) and start the slides presentation in sync. The presenter view
shows the current slide's **speaker notes** with Markdown formatting and
bullets in large type, a smaller preview of the current and next slide,
slide/step counters, a clock and elapsed timer, and controls to go to the
start, previous, next, end, jump to a slide, or exit. The current slide gets
the largest preview area, with speaker notes beside it and the next slide
preview showing its title underneath. While presenter mode is active the
presentation screen hides its bottom controls and overview button, leaving the
slide clean for the audience. Arrow keys, Space/PageUp/PageDown, Home/End and
`Esc` work in the presenter window too. Closing the presenter window or leaving
the presentation closes the linked window.

The presenter top bar has a layout picker so you can choose how much space
each panel takes: **Slides focus** (large current slide with compact notes),
**Balanced** (equal space), **Notes focus** (large speaker notes with compact
previews) and **Stacked** (slide previews across the top, notes below). The
choice is remembered between presentations.

Speaker notes are read-only in the presenter view by default. Click **Edit
notes** to unlock the rich Markdown editor, use the **B**, **I**, **Code**,
**• List**, **1. List** and **H** toolbar buttons (or `Ctrl/Cmd+B` /
`Ctrl/Cmd+I`) to format styling and bullets, then click **Done** to lock the
notes again. Edits are saved back into the slide's ` ```slide ` settings block
and appear in the editor's speaker notes box as well. If the page is read-only
or locked, the edit button is disabled.

**Presentation.** Click **Present** to open the fullscreen presentation;
arrow keys (or Space/PageDown, Home/End), on-screen buttons, clicking the
stage and right-click navigate steps and slides. Slides animate with a
direction-aware `slide` push by default, or `push`, `fade`, `zoom`, `cover`,
`flip`, `blur`, `rise`, `wipe` or `none` per slide (overriding the page default).
Transitions use spring-like easing with the live slide moved into an outgoing
layer (no cloning or re-rendering) and the next slide pre-rendered while idle,
so media-heavy slides transition smoothly; slide content choreographs in with
a short stagger, revealed steps enter with a subtle rise/scale stagger, and
overview cards cascade in. Reduced-motion settings skip animations. Press
`Esc` or use the Exit button to leave. Press `H` (or the visibility button in
the control bar) to hide/show the bottom presenter controls and overview
button; moving the mouse to the bottom edge reveals them again. The
lower-right **All slides** button opens a **full-screen** overview grid of
every slide: the current slide zooms out into its card, and clicking another
slide smoothly zooms it back into the presenter stage. Use the grid button,
the overview close button or `G` to return to the current slide (zooming it
back in), and `Esc` to exit the presentation. Videos on a slide autoplay
(muted) when the slide is shown in the editor preview or presentation, with
controls to unmute; overview thumbnails stay paused until selected. Drawings on
a slide render live and fit the slide area, including embedded **existing
drawing** references (their source drawings load automatically and use the
referenced crop frame when set). Inline databases on slides show a compact,
read-only snapshot of the block's active view (table, list, board, calendar,
dashboard or timeline) and never change data during presentation.

**Launch a quiz from a slide.** Put a **Button** block on the slide (slash
menu → Button) and set its **Open page / database** action to the Quiz page
(the button renders in the slide content, styled by its size/color; clicking it
during presentation starts the quiz);
give it any label such as "Start quiz". During presentation the button appears
in the slide content and clicking it opens the full quiz presentation on top
of the slides without leaving presentation mode — LAN rooms and QR codes work
exactly as when presenting from the quiz page. A `[[Quiz page]]` page-link
block on a slide also gets a **Start quiz** button, and either way closing the
quiz returns you to the same slide with the presentation state and controls
intact.

## Exporting pages

Open a page's `⋯` menu and choose **Export as PDF…** (or use the Super tool
menu `Ctrl/Cmd + Shift + P` → **Export … as PDF…**) to save the page as a PDF
file. The export includes the page title, formatted text, lists, tables,
code blocks, drawings, checkboxes and loaded images; it uses a print-friendly
white layout without the app sidebar or editing controls. Images are allowed to
finish loading before the PDF is generated.

## Editing the same page in two windows

Each page save carries a content hash from when the page was loaded. If the
same page is edited in **another window** (or by an external editor), the
other window's changes are detected:

- If this window has no unsaved edits, the page reloads automatically and
  shows a notice.
- If both windows have edits, autosave pauses and a conflict dialog opens. Your
  local edits are kept as a draft. Choose **Reload from disk**, **Save as
  conflict copy** (writes your version to a new page and loads the disk
  version), **Overwrite with my version**, or **Merge…** to combine
  non-overlapping block changes and resolve only conflicting blocks.
- While a page is open in another window, a banner warns that the page is also
  open elsewhere.

Pages are saved with optimistic concurrency: a stale save is rejected with
the current page contents instead of silently overwriting the newer version.

## Editing and deleting blocks with the keyboard

Press `Enter` to add a block below; pressing `Enter` in the page title moves
the caret into the first block. Arrow keys move between blocks; pressing
`ArrowDown` on the last line of the last block adds a new empty paragraph below
and moves the caret into it. Pressing `ArrowDown` again in that empty block
does nothing — press `Enter` when you want another block. When the caret
reaches a table, image, link, inline database or divider, that block is
selected as a whole. Select a block this way (or click an image/table border or
press `Esc` inside a table) and press `Backspace` or `Delete` to remove it.
Pressing `Esc` to clear a multi-block selection returns the caret to a block so
you can keep navigating with the keyboard.
`Backspace` on an empty block — including an empty list item or the first
block — deletes it directly; `Delete` at the end of a text block merges the
next text block into it. `Tab` / `Shift+Tab` indent and outdent list items
without moving focus out of the editor. Merging blocks keeps the caret at the
join point, and changing a list’s indent keeps the caret in place. `Esc`
clears a keyboard block selection.

## Covers and icons

You can make important pages easy to recognise:

- Hover near the top of the page and click **+ Add cover** to upload an
  image, paste from the clipboard, paste an image URL or pick a colour
  gradient. Drag the cover to adjust its vertical position.
- Click **+ Add icon** to choose an emoji, a Tabler icon or upload an image
  icon. Icons are always available; depending on the workspace's
  **Content settings**, emojis, image icons or icon colours may be hidden, in
  which case icons keep the theme default colour.
- Page icons show in the sidebar, tabs, search results and page links.

## Page layout

Open the `⋯` menu on a page to change how it looks:

- **Density** — Compact, Normal or Comfy spacing.
- **Font** — Sans Serif, Serif or Monospace.
- **Show table of contents** — adds a scrollspy rail on pages with at least
  two headings.
- **Max width…** — choose a reading width for the page, or use **Full width**
  to let content use the whole window.

These settings belong to the individual page, so a dashboard page can be full
width while a long article stays comfortably narrow.

## Locking a page

Open the page `⋯` menu and choose **Lock page** to make it read-only. A locked
page can still be viewed, searched and duplicated, but editing, renaming,
deleting, icon changes and cover changes are blocked until you unlock it.
Locking a page does not automatically lock its child pages.

## Try it

Create a page called **My first note**, add a heading, a checklist and a
highlighted sentence. Then press `Ctrl/Cmd + P` and search for a word you
wrote — you should see the page in the fuzzy finder.

[[DOC-GUIDE-DATABASES]]

[[DOC-GUIDE-SEARCH]]

## Private pages and databases

Use the page or database `⋯` menu → **Keep private from AI & MCP** to hide it
from the built-in AI assistant and MCP clients. Private applies to child pages
and (for a database) all pages; a **Private** badge appears by the title and an
eye-off icon in the sidebar. Private items stay fully visible and editable to
you, and sync with Git. This is separate from **Lock page**, which only blocks
edits. See **AI assistant → Private items** for details.

## Drawings

Use the **Drawing** block to sketch diagrams directly in a page. Type
`/inline-drawing` on an empty block for a new canvas, or create a standalone
drawing from the **+ New page** menu → **Drawing** (a page whose main content
is a drawing).

To **inline an existing drawing** into a page, type `/existing drawing` (the
**Existing drawing** slash command) and pick a drawing from the workspace.
This inserts a live linked reference to the source drawing block: edits made
to the source drawing update the inline preview, and the source drawing's crop
frame controls what is shown in the page. The inline preview is read-only;
click **Edit drawing** or double-click it to open the source drawing in drawing
mode.

Drawings can also have a small caption underneath (see **Captions** above).
Drawings are stored inside the markdown page as a fenced `baseless-drawing`
block containing our own compact, compressed JSON scene — no external app or
service is involved. The canvas background and default ink follow the active
app theme, so the drawing blends into the app frame in both light and dark
themes.

Inline drawings use the normal page content width by default, not the full
width. They scale down to fit smaller spaces such as columns or narrow windows,
with compact controls when the drawing is narrow. To make one span the page,
open the block handle menu and choose **Full width** (the same toggle as
tables and inline databases); choose it again to return to normal width. The
choice is saved inside the drawing's `full_width` payload flag.

Tools and shortcuts (when the drawing is focused):

- **Crop** (`C`) — drag a rectangle to set the **crop frame**: the part of
  the drawing shown when the drawing block is inlined into a page. The inline
  block frames only that region; open the drawing in full view (or pick Crop
  again) to see the whole drawing, where the area outside the crop is dimmed
  with a dashed frame. The Crop panel lets you redraw the frame or **Clear
  crop**. The crop frame is saved inside the drawing payload; the full editing
  view and SVG export still include the whole drawing.
- **Hand** (`H`) — drag the canvas to pan around. The cursor shows a grab
  hand; the canvas keeps the Hand tool active until you switch tools. Hold
  `Space` while dragging in any drawing tool for a temporary hand pan.
  Two-finger trackpad scrolling also pans the canvas, while pinch-to-zoom (or
  `Ctrl`+wheel) zooms around the pointer. Alt-drag/middle-drag panning still
  works from other tools.
- **Select** (`V`) — click to select and drag to move. **Shift-click** any
  shape, line, arrow, text or link to toggle it in or out of a multi-selection
  (deselect with Shift-click too). Dragging on empty canvas draws a **selection square**
  (marquee) that selects every element it overlaps; hold `Shift` while
  dragging to add the marquee hits to the current selection. Dragging any
  selected element moves the whole selection, and `Delete` removes all selected
  elements. With one element selected, the blue selection box has eight resize
  handles plus a rotate handle above it (hold `Shift` while rotating to snap to
  15°); arrows bound to a shape follow its move, resize and rotation.
- **Arrange (right-click)** — right-click a shape, line, arrow, text, pen
  stroke or link card to open the drawing context menu. Under **Arrange**,
  **Bring to Front** and **Send to Back** move the selection to the top or
  bottom of the z-axis, while **Bring Forward** and **Send Backward** move it
  one layer up or down. Z-order is saved with the drawing; when several elements
  are selected they move together and keep their relative stacking order.
- **Rect** (`R`), **Ellipse** (`O`), **Diamond** (`D`) — drag to draw a shape.
- **Arrow** (`A`) — drag from a shape to another shape to bind the arrow; when
  you move either shape the arrow endpoint follows it. Arrows can also be free.
  Arrowheads are hand-drawn sketch strokes.
- **Line** (`I`) — a plain hand-drawn connector line; it binds to shapes and
  follows moves/rotations just like an arrow, but has no arrowhead.
- Selecting an arrow or line shows round **endpoint handles**. Drag either
  endpoint to a shape to link/bind it, or drag it to empty canvas to detach it
  into a free endpoint. Bound arrows and lines follow their shapes as they
  move, resize or rotate.
- **Elbow arrows and lines** (routing set to **Elbow**) can have as many elbows
  as you need. Select one to see a draggable **elbow handle** at every corner
  plus a small **add-elbow handle** at the midpoint of every segment: drag an
  elbow handle to reshape the route around it (extra bends are added
  automatically to keep segments horizontal/vertical), or drag a segment's
  midpoint handle to insert another elbow and move it wherever you want. Use
  **Reset elbows** in the properties panel to return to automatic routing;
  elbow positions are saved with the drawing and still follow bound shapes
  when they move.
- **Arched arrows and lines** (routing set to **Arched**) have a draggable
  **arch handle** at the middle of the curve. Drag it to make the arch taller
  or shallower, or drag it across the chord to flip the arch to the other side.
  **Reset arch** in the properties panel restores the default arch; the custom
  arch is saved with the drawing and follows bound shapes when they move.
- **Text** (`T`) — click the canvas, type, `Enter` to save, `Shift+Enter` for
  a new line, `Esc` to cancel. `S`/`M`/`L` and `B` set text size/bold.
- **Pen** (`P`) — freehand drawing stroke. No selection bounding box is shown
  while the Pen tool is active; switch to **Select** (`V`) and click the stroke
  to move, resize or style it.
- **Link** (`L`) — place a link card to any page or database; the card shows
  the target's live title and opens it when double-clicked (single click opens
  in read-only views). Links are navigational only.
- **Delete** removes the selected element (arrows bound to a deleted shape are
  removed too). `Esc` clears the selection / returns to Select.
- In drawing mode, **hold `Space` and drag** for a temporary Hand/pan tool
  without switching tools; release `Space` to return to your tool. **Two-finger
  trackpad scroll** (or **Hand** tool drag, **Alt-drag** or middle-button drag)
  also pans the canvas; **pinch-to-zoom** or `Ctrl`+wheel zooms around the
  pointer. Embedded previews outside drawing mode do not pan or zoom, so normal
  page scrolling works over them.
- The top bar is tools-only and uses compact icons, each with a small
  **shortcut letter badge** in the corner (hover for the tool name too). While
  a drawing tool is active the canvas shows a **crosshair cursor** (an I-beam
  for Text) so it is clear where to start drawing. Export and **Open** live as
  small floating action buttons at the top-right of the canvas.
- Selecting an element opens the **properties panel** on the left side of the
  canvas. It stays contextual to the selection and includes a delete button.
- **Drawing mode** is the full-screen editing view opened with the expand
  icon (**Edit drawing**, or double-click the embedded preview). The drawing
  takes over the entire app frame — the sidebar, tab strip and page topbar are
  hidden and the canvas fills the whole window. Use **Back to page** to restore
  the normal app frame. Embedded drawings outside drawing mode are
  read-only previews: they cannot be panned, zoomed or edited; they show the
  crop frame when one is set.
- **Zoom controls** sit in the lower-left corner of the drawing canvas (drawing
  mode only): click the percentage button to open Zoom in, Zoom out,
  **Zoom to fit**, **Zoom to selection** (enabled when elements are selected)
  and **Reset zoom to 100%**.

**Canvas options (top-right tune icon, drawing mode):**

- **Canvas color** — choose **Light**, **Dark**, or **Theme**. **Theme** is the
  default and follows the active Baseless app theme; Light and Dark keep a
  fixed canvas background/ink for this drawing. The chosen mode applies to the
  inline preview, drawing mode, and SVG export.
- **Grid** — toggle a subtle fine 20-unit blueprint-style grid with light line
  work and small intersection marks. It stays aligned to drawing coordinates
  as you pan and zoom, and is saved with the drawing.
- **Snap to grid** — toggle snapping for shapes, lines, arrows and text (when
  creating, moving, resizing and dragging connector endpoints). Snap can be
  enabled independently and is saved with the drawing.

**Element properties (left panel):**

- **Stroke / Fill colors** reuse the same highlight color palette as the rest
  of Baseless (Settings → Appearance → Highlight palette). Changing palette
  restyles existing drawings: strokes use the palette color and fills use a
  substantially lighter tint so text and outlines stay readable. Shape fills
  default to **transparent**, and fill can be reset to transparent at any time;
  colored fills are always slightly transparent (55% opacity) so grid and
  background lines stay visible through them.
- **Line width** has three levels (thin, medium, thick) for shapes, arrows,
  lines and pen strokes.
- **Line style** supports solid, **dashed** and **dotted** strokes.
- **Sloppiness** (roughness/slant) has three hand-drawn levels: Clean,
  Sketchy and Loose; the hand-drawn double stroke stays deterministic.
- **Corners** for rectangles can be hard or **rounded**; rounded corners use
  true curved corner arcs matching the rounded fill.
- **Arrowheads** on arrows can be None, End (one end) or Both ends.
- **Routing** on arrows and lines can be Direct, **Arched** (curved) or
  **Elbow** (orthogonal horizontal/vertical segments). Arched connectors get an
  **Arch** section with a hint and **Reset arch** when a custom arch is set.
- **Label** adds text to an arrow or line; double-click the connector to edit
  its edge label directly, and the label stays visible in the inline editor.
  The label sits on a canvas-colored mask so the arrow or line is hidden behind
  the text instead of crossing through it. **Text size** S/M/L and **B** bold
  style labels, standalone text and shape text.
- **Text alignment** inside shapes can be left, center or right; wrapped lines
  align together and text rotates with the shape.
- **Opacity** is a 0–100% range slider available for every element (shapes,
  text, arrows, lines, pen strokes and link cards).

Shapes, arrows and connector lines are drawn with sketchy hand-drawn double
strokes rather than perfect geometry (arrow/line shafts are wobbly polylines,
not ruler-straight segments), with a configurable sloppiness level and line
style (solid/dashed/dotted). Drawing text uses the embedded hand-drawn
**Architects Daughter** font (SIL Open Font License 1.1, credited in Settings →
About → Credits); exported SVGs include the font inline so they keep the style
when shared.

**Text inside a shape:** double-click inside a rectangle, ellipse or diamond
and type. The text belongs to the shape: `Enter` saves, `Shift+Enter` adds a new
line and `Esc` cancels. Text is centered, wraps to fit the shape's width, and
rotates with the shape. Its font size stays fixed when you resize the shape;
if the wrapped text needs more room the shape grows downwards automatically.
The properties panel's S/M/L **Text size**, **B** bold and left/center/right
**Text alignment** controls also style the selected shape's text.

**Export SVG** downloads the drawing as a standalone SVG file that can be
opened in any browser without Baseless. Selected outlines and handles are not
included in the export.

See also [[DOC-GUIDE-COMMANDS]] for where drawing data is stored.
