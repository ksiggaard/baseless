---
title: Block types
order: 10
summary: Every kind of block you can put on a page — text, lists and tables, media, math, diagrams, charts, drawings, buttons — and what each one is for.
---
# Block types

A page is a stack of **blocks**. Type `/` on an empty line to open the insert menu, or use the block handle on the left to turn a block into another kind. This page explains every block type and points to the guides that go deeper on the big ones.

## Text blocks

| Block | How to make it | What it's for |
| --- | --- | --- |
| **Paragraph** | Just type | Ordinary text. Press `Enter` twice to leave an empty line as vertical space; empty lines are kept as "empty paragraphs". |
| **Heading 1–4** | `# ` to `#### `, or `/heading` | Section structure. Headings build the page's table of contents. |
| **Bulleted list** | `- ` or `* ` | Simple lists. `Tab` / `Shift + Tab` indent and outdent. |
| **Numbered list** | `1. ` | Ordered steps. |
| **To-do list** | `[] `, `[x] `, `- [ ] ` or `- [x] ` | Checkboxes you click to tick off. |
| **Quote** | `> ` | A pull quote for emphasis. |
| **Spoiler** | `/spoiler` | A block that stays hidden until clicked — good for answers or hints in a document. |
| **Divider** | `---` on its own line, or `/divider` | A horizontal rule. On a **Slides** page it starts a new slide. |
| **Step break** | `+++` on its own line, or `/step` | Only meaningful on a **Slides** page: reveals the blocks below it on the next click. |
| **Code** | `/code` | A monospaced block with a language label and syntax highlighting. `Shift + Enter` adds a new line inside. |

Most text blocks can be turned into one another from the block handle menu: **Turn into ▸**. Right-click a block for **Copy**, **Cut**, **Paste**, **Duplicate**, **Delete**, **Move to page…** and **Copy to page…**.

## Containers: columns and boxes

Two markdown containers lay blocks out side by side or group them into cards:

- **Columns** — `::: columns` holding two to four `::: column` sections, each closed with `:::`. A column can be made wider with a weight from 1 to 4: `::: column 2` is twice as wide as a normal column. The block handle menu's **Columns ▸** can also add and remove equal columns.
- **Boxes** — `::: box variant Title` … `:::` wraps blocks in a card. Variants are `note` (default), `tip`, `warn`, `success` and `danger`; the rest of the line is the title.

```markdown
::: columns
::: column 2
A wide column.
:::
::: column
::: box tip Good to know
Boxes and columns nest freely.
:::
:::
:::
```

Containers work on ordinary pages and on slides. In the editor, the block handle menu's **Box ▸** wraps or unwraps a box, picks its colour variant and edits its title (the same `::: box` grouping), and **Columns ▸** adds or removes columns. Wrapping a list item wraps the whole list, and wrapping a block in a column row wraps the row. Pasting a `::: box` or `::: columns` block from markdown keeps its grouping; typing those lines in the editor converts them into a real box or column layout as soon as you type the closing `:::` line.

## Tables

`/table` inserts a simple grid (pick the number of rows and columns). Click a cell to edit, use `Tab` and the arrow keys to move around, drag across cells to select a range, and right-click for rows, columns, merge/split and headers. Each column can have a type (Text, Select, Multi-select, Date, Number, URL, Email) and a sort. **Full width** from the block handle makes the table span the page.

## Media blocks

- **Image** — paste, drop or use `/image`. Images are stored in the workspace's central `assets/` library, resized to a compact WebP file, and can be cropped, resized or annotated with pen strokes, arrows and text.
- **Audio** — `/audio` imports, reuses from the library, or records from the microphone. Each block has a player with a live spectrum behind the progress bar.
- **Video** — `/video` inserts a local video, reuses one from the library, or records with the webcam. Videos play inline with native controls.
- **Files** — there is no separate "file" block: attach files to a database row with the **Files & media** property, and reuse them anywhere from the Media library.

Images, videos, drawings, Mermaid diagrams and charts can have a **caption** underneath: hover the block and click **Add a caption…**.

## Links and page links

- **Link** — paste a web address to turn it into a link card with title, description and preview image. YouTube links can embed a player; hover the player and use **✂** to set a start and end clip.
- **Page link** — type `[[` to link to another page as a card that opens it. A `baseless://page/…` or `baseless://database/…` link pasted into a page becomes a page link too.

## Diagrams, math and graphs

- **Mermaid diagram** — `/mermaid` inserts a code block with the language set to Mermaid. Write `graph TD` → `A[Start] --> B[End]` and a rendered preview appears under the code. Use the toolbar to **Hide code**, choose a **Background colour**, **Save SVG** or open it **Full screen** (drag to pan, `Ctrl/Cmd` + wheel to zoom). Diagrams render offline with click handlers disabled, so untrusted diagram text cannot run scripts.
- **Math** — `/math` is a LaTeX formula block, rendered with KaTeX as you type.
- **Graphing calculator** — `/graph` plots expressions on a coordinate plane. Drag to pan, scroll or pinch to zoom.
- **Chart** — `/chart` inserts a live chart from a database: bar, line, stacked bar, pie, donut, radar, scatter, bubble or mixed. Choose the database, category and value properties, aggregation, optional grouping, filters and palette. Charts update as the data changes; drag across the plot to zoom.
- **Formula summary / sparkline** — `/summary` shows a single live metric or a small sparkline from a Number, Formula or Rollup column.

## Database blocks

- **Database** — embeds a new or existing database as its own page.
- **Inline database** — `/inline-database` embeds a database inside a page with its own page-local views. See **Databases & views**.

## Buttons

`/button` inserts a **button block** — a small action flow with prompts, formulas, branches, creating or updating pages, and appending blocks. The same button can also be a database column. See **Databases & views → Buttons**.

## Drawings

A **drawing** is a freehand and shape canvas right inside the page.

- Insert one with `/inline-drawing` (**Drawing** in the `/` menu), or create a whole **Drawing** page from **New page → Drawing**.
- Tools (with their keyboard letters): **Select** `V`, **Hand** `H`, **Rect** `R`, **Ellipse** `O`, **Diamond** `D`, **Arrow** `A`, **Line** `I`, **Text** `T`, **Pen** `P`, **Link** `L` and a **Crop** frame `C`. `Delete` removes the selection and `Esc` returns to Select.
- The side panel changes with the selection: **Stroke** and **Fill** colours, **Line width**, **Line style** (solid, dashed, dotted), **Sloppiness** (clean, sketchy, loose), **Corners**, **Arrowheads**, **Routing** (direct, arched or elbow with draggable waypoints), inline **Label** on arrows and lines, **Text size** and **Alignment**, and **Opacity**.
- Double-click a shape to type text in it; double-click an arrow or line to label it. Arrows and lines snap to shapes and follow them when moved. Right-click for **Arrange** (bring to front, send backward…).
- Wheel zooms around the pointer; `Space` + drag, middle-drag, `Alt` + drag or the Hand tool pans. The tune menu has canvas **Light / Dark / Theme**, grid and **Snap to grid**, and zoom-to-fit.
- **Existing drawing** (`/existing drawing`) embeds a live read-only view of another drawing, showing its crop frame; click **Edit drawing** to change the source. Drawings can be **Full width**.
- **Export** a drawing as SVG, or **export and import Excalidraw** (`.excalidraw`) files from the drawing toolbar.
- Drawings are saved inside the page as a compact fenced block, and can live on slides like any other block.

## Slides and quizzes

Two page types turn ordinary blocks into interactive experiences:

- **Slides** — a page with `---` between slides, presented full screen. See **Slides & presentations**.
- **Quiz** — questions with answers that players answer from their phones. See **Quizzes**.

## Page blocks in a database row

Row pages are ordinary pages: everything above works inside them, alongside the row's properties. Blocks can also be dragged onto a sidebar page row to **move** or **copy** them to another page.
