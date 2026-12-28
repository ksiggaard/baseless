# ADR-0094: Slides page type with split editor, live preview and fullscreen player

- **Status:** accepted
- **Date:** 2026-12-28
- **Deciders:** Kasper (project owner)
- **Extends:** page block editor, ADR-0093 (page PDF export)

## Context

Users want a presentation page type that is still based on ordinary markdown
blocks. A standalone `---` line (the existing divider block) should start each
new slide. Slides should adapt their layout to content: title/section slides,
text/images, multiple images as a grid, cards, lists, code, tables and embeds.
While editing, the slide containing the cursor must be previewed beside the
editor. Playing slides should go fullscreen with bottom controls, arrow-key and
mouse navigation, Esc to exit, and an animated overview/card view in the lower
right corner where clicking a slide navigates to it.

## Decision

- **Page type:** stored in page frontmatter as `page_type: "slides"`. A new
  **Slides** item in the New page menu (`S`) creates a slides page with starter
  blocks separated by `---`. The page `⋯` menu gains **Page type** with
  **Document** / **Slides**, saving the frontmatter property through `save_page`
  (respecting locks/read-only). `page_type` is a hidden locked page property.
- **Pure model:** `electron/renderer/slides-model.js` exports
  `SLIDES_PAGE_TYPE`, `isSlidesPageData`, `defaultSlidesBlocks`,
  `splitSlides` (ignores leading/trailing/consecutive dividers), `slideIndexForBlock`
  (a divider previews the next slide), `groupSlideBlocks` (consecutive images
  become an image group; consecutive list items become a list group) and
  `slideLayoutFor` (`title`, `section`, `image-grid`, `cards`, `media`,
  `content`, `empty`).
- **Renderer editing:** slides pages render a two-column `.slides-editor-layout`:
  the normal block editor on the left (including divider blocks as slide
  separators) and a sticky `.slides-preview-pane` on the right showing the
  current slide in a 16:9 `.slide-canvas`. The active block (`setActiveBlock`)
  and inline text input update the preview live. The preview has a **Present**
  button. The canvas renders headings, paragraphs, lists (bullet/numbered/to-do,
  indentation), quotes, code, tables, images, videos, audio, drawings, link/page
  cards, and automatic grids/cards layouts. Consecutive images become
  `.slide-image-grid`; multiple independent body blocks use `.slide-cards-grid`
  and `.slide-card`; title/section slides center automatically. Typography uses
  container units to scale with the slide.
- **Fullscreen player:** `openSlidesPlayer` appends `.slides-player-overlay`,
  requests fullscreen (`requestFullscreen`, best-effort), and renders the
  current slide in `.slides-player-stage`. Bottom `.slides-player-controls`
  include previous/next, counter, **All slides** button and Exit. Arrow
  keys/Space/PageDown advance, ArrowLeft/Up/PageUp go back, Home/End jump,
  `G` toggles overview, Esc exits. Clicking the stage advances, right-click
  goes back; stage media/buttons keep their native interaction. The lower-right
  All slides button animates open `.slides-player-overview` with clickable
  `.slides-player-thumb` cards; clicking a card zooms/navigates to that slide.
- **Docs/tests:** `docs/guide/docs/02-pages.md` documents slides pages and the
  player. `test/slides.test.ts` pins slide splitting, index mapping, image/list
  grouping, adaptive layouts, renderer/player wiring, CSS, guide and this ADR.

## Consequences

- Positive: presentations stay plain markdown files; `---` is both divider and
  slide break; live preview and fullscreen presentation work offline; images
  and cards adapt automatically.
- Negative / costs: slides is a single-user view (no collaborative presenter
  notes/transitions timeline yet); divider-only markdown cannot express
  layouts beyond the automatic adaptive rules; slide media not loaded locally
  follows normal workspace asset behavior.
- Invariants: slide bodies never include divider blocks; only meaningful blocks
  create slides; page type is preserved on ordinary saves; read-only/locked
  pages can preview/play but not change page type.

## Alternatives considered

- **Separate slides file format or JSON pages** — rejected: keeps pages plain
  markdown and reuses every existing block, image and formatting feature.
- **A dedicated modal-only editor** — rejected: the markdown editor must stay
  normal and editable, with the slide preview beside the cursor's slide.
- **Browser print/fullscreen only without overlay controls** — rejected:
  presentation needs explicit controls, overview navigation and Esc exit.
