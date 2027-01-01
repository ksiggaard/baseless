---
title: Slides & presentations
order: 11
summary: Turn a page into presentation slides — layouts, backgrounds, steps, speaker notes, transitions, second-screen presenter view, and advanced layouts with columns and boxes.
image: app-blocks
---
# Slides & presentations

A **Slides** page is an ordinary page read as a deck. You write markdown blocks as usual, split slides with `---`, and present them full screen. While you edit, a live preview of the slide containing the cursor sits beside the editor. Click the **?** button in the preview header for a quick syntax cheat sheet — slide dividers, steps, boxes, columns, nesting and the Cards grouping rule, with an example you can paste.

## Creating a slideshow

1. **New page → Slides** (press `S` in the menu), or from an existing page's `⋯` menu choose **Page type → Slides**. New slide pages get the Slideshow icon.
2. Write blocks. A standalone `---` line starts a new slide — or click **+ New slide** at the end of the editor.
3. Click **Present** in the preview header to go full screen.

Slides split only at `---` lines that sit between real content, so stray dividers never create blank slides. Each slide is a collapsible section in the editor with a **Slide N** pill; drag its handle or use the up/down buttons to reorder a whole slide with its settings, steps and columns intact.

## Steps inside a slide

Put a standalone `+++` line (or `/step` → **Step break**) wherever you want the audience to receive the next click:

```markdown
## Why Baseless?

- Notes are plain files

+++

- Databases live beside them

+++

- Works offline
```

Next / `→` / `Space` / click reveals the next step before advancing the slide; Previous / `←` steps back. Future steps reserve their space, so text already on screen doesn't jump when the next step appears. The editor preview and the overview always show the complete slide.

## Slide layouts

Open **Slide settings** (the gear in the preview or the tune button on a slide header) and pick **Layout** from a grid of wireframes — hover one to preview it live on the slide, click to apply.

| Layout | What it does |
| --- | --- |
| **Auto** | Chooses a layout from the content (see below) |
| **Title** | Large centred title — a slide with just one `# ` heading |
| **Section** | Centred section heading |
| **Content** | Heading with top-aligned body |
| **Media** | Heading with a large image, video or drawing below it |
| **Text + media** | Text on the left, media on the right |
| **Media + text** | Media on the left, text on the right |
| **Sidebar left** | Narrow sidebar on the left, main content on the right |
| **Sidebar right** | Narrow sidebar on the right |
| **2, 3 or 4 columns** | Body groups distributed into equal columns; headings stay full width |
| **Comparison** | Two side-by-side columns split at the second heading |
| **Cards** | Each body block becomes a card in a grid |
| **Image grid** | Consecutive images arranged in a grid |
| **Full image** | Edge-to-edge media with any text as a caption overlay |
| **Quote** | Centred pull quote; the heading becomes the attribution |
| **Statement** | One large centred statement |
| **Center** | Content centred horizontally and vertically |
| **Cover** | Centred cover title — great over a background image |

With **Auto**, a single `h1` becomes a title slide, a single `h2`–`h4` becomes a section slide, two or more consecutive images become an image grid, any slide with media gets the media layout, multiple independent body groups become cards, and everything else is plain content.

**Controlling what becomes a card.** The Cards layout makes one card per *group* of body blocks — a list, a run of consecutive images, a single block, or a `::: box`. So a slide with a bullet list followed by three separate paragraphs shows four cards. To make those paragraphs share one card, wrap them in a `::: box`: right-click a block → **Box ▸ → Wrap in box** (wrapping a list item wraps the whole list; select several blocks first to box them together), or type `::: box` on one line, the content, and `:::` on its own line — the typed lines convert into a real box as soon as you type the closing `:::` — or choose the **Content** layout instead. The **?** button in the preview header shows a syntax cheat sheet with a copyable example.

## Backgrounds, theme and transitions

Each slide has its own settings: **Alignment** (Auto, Left, Center), a **Background image** with **fit** (cover or contain), a position preset, a **darken** scrim and a **gradient overlay** (darker or lighter, with strength) so text stays readable over photos. **Transition for this slide** picks one of Slide, Push, Fade, Zoom, Cover, Flip, Blur, Rise, Wipe or None — and **All slides transition** sets the page default.

**Slideshow colour theme** locks the whole deck to one colour theme, independent of the app theme; the default **Follow active theme** uses whatever theme you are in. Settings are stored as a hidden ```` ```slide ```` JSON block at the top of each slide, so you never have to look at JSON — edit it through the popover:

```slide
{
  "background": "assets/photo.webp",
  "backgroundFit": "cover",
  "backgroundDim": 45,
  "backgroundGradient": "dark",
  "layout": "cover",
  "transition": "zoom",
  "notes": "Welcome the audience and pause after the title."
}
```

## Speaker notes and the presenter view

Every slide section has a **Speaker notes** box underneath; its text is stored in the same `slide` block. Notes support Markdown and bullets and are never shown on the audience slide.

Click **Second screen** next to **Present** to open a presenter window on another display (or floating on a single one) that stays in sync with the show. It shows the current slide's notes in large type, previews of the current and next slide, slide and step counters, a clock and timer, controls to jump to any slide, and a layout picker (**Slides focus**, **Balanced**, **Notes focus**, **Stacked**). Notes can be unlocked with **Edit notes** and edited in place; changes round-trip to the editor.

## Presenting

| Key | Action |
| --- | --- |
| `→` / `↓` / `Space` / `PageDown` | Next step or slide |
| `←` / `↑` / `PageUp` | Previous step or slide |
| `Home` / `End` | First / last slide |
| `G` | Show or hide the overview of all slides |
| `H` | Hide or show the controls (move the mouse to the bottom edge to bring them back) |
| `Esc` | Exit the presentation |

Clicking the stage advances and right-click goes back. Videos autoplay muted with controls to unmute, and drawings and inline databases render live. Animations are skipped when your system asks for reduced motion.

**Launch a quiz from a slide**: add a **Button** block whose **Open page / database** action targets a Quiz page, or a `[[Quiz page]]` page link, and give it a **Start quiz** label. During presentation it opens the quiz on top of the slides; closing the quiz returns to the same slide.

## Advanced slide layouts

Real presentation layouts come from combining three tools: **containers**, **settings**, and **rich blocks**.

### Columns with weights

Use `::: columns` with `::: column` sections and give a column a weight from 1 to 4 to make it wider. The example below is a narrow heading column beside a double-width text column:

```markdown
::: columns
::: column
## Key idea

A short label column.

:::
::: column 2

- A longer point that needs more room
- Another point that would wrap badly in an even column

:::
:::
```

Each `::: column` is its own block group, and the weights decide how the widths are shared — a weight-2 column takes twice the space of a normal one.

### Boxes and coloured cards

`::: box` groups blocks into a card. Variants give it an accent colour: `note` (default), `tip`, `warn`, `success` and `danger`. Put a title after the variant.

```markdown
::: box warn Watch out
Never present without notes.
:::

::: box tip
Variants colour the left border and background.
:::
```

In the **Cards** layout each box is already one card, so you don't get a card inside a card. Columns of boxes make a tidy three-up comparison:

```markdown
::: columns
::: column
::: box success Cheap
- Fast to start
:::
:::
::: column
::: box note Balanced
- Best all-rounder
:::
:::
::: column
::: box danger Expensive
- Overkill for one person
:::
:::
:::
```

### Nesting

Containers nest freely: a box inside a column, a columns row inside a box, side-by-side boxes in columns. On an ordinary page the same rules apply.

The block handle menu's **Box ▸** does the same grouping without typing markdown: **Wrap in box** / **Remove box**, a colour variant, and an editable box title. A box around the blocks of a slide is one group, so in the Cards layout it becomes one card holding all of them.

### Combining with settings and rich blocks

- Use the **Comparison**, **Sidebar left / right**, **Media**, **Full image** or **Cover** layouts for the overall arrangement, then use columns and boxes inside the content for detail.
- Add a **background image** with a dark gradient overlay for cover and section slides.
- Put **images, video, drawings, tables, Mermaid diagrams, charts, math, graphing calculators and inline databases** on slides — inline databases show a compact read-only snapshot of their active view, never changing data.
- Use `+++` inside any layout to reveal a column, a box or a bullet point on cue.

## Slides on disk

A slides page is ordinary markdown with `page_type: slides` in its settings header. Slides are separated by `---`, steps by `+++`, and each slide's layout, background and notes live in its `slide` code block. Everything exports and syncs like any other page.
