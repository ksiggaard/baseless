# ADR-0054: Web mode may write research findings (and downloadable images) to the currently open page

- **Status:** accepted (Web mode database creation extended by ADR-0056)
- **Date:** 2026-12-25
- **Deciders:** Kasper (project owner)
- **Supersedes:** the read-only Web mode restriction in ADR-0053 (web tools, SSRF guards and mode cycling stay in force)

## Context

The Web mode definition of done is: open a new page, ask the assistant to
research a ranked list (for example top phones with an image and a link per
item), and have it write the result into that page using proper Baseless
blocks. ADR-0053 made Web mode strictly read-only, so the assistant could only
answer in chat, and existing image blocks require local `assets/...` files
rather than remote Markdown image URLs.

## Decision

- **Current-page writes only:** `update_page` joins Web mode's allowlist, but
  the renderer gates it to `context.current.kind === "page"` with the tool's
  `id` equal to the currently open page id. Creating/deleting pages or
  databases, touching other pages, settings, memories or skills stays blocked
  in Web mode; Build keeps unrestricted workspace authoring without web tools.
- **Relevant block usage:** the Web mode prompt tells the model to write
  Baseless Markdown blocks via `update_page` — headings (`##`), numbered or
  bulleted lists, inline `[label](url)` links, standalone remote image lines
  `![alt](https://...)` separated by blank lines, and a fitting title for a
  new/Untitled page. `web_fetch` now also returns extracted absolute page
  `images` (`{url, alt}`) and `links` (`{url, text}`) so the model can pick
  real product images and review/product URLs.
- **Remote images become local assets:** `electron/renderer/ai-page-images.js`
  finds standalone remote image lines (max 12 per update) and
  `materializeAiPageImages` downloads each via the AI-guarded
  `ai:web-image` IPC (`fetchWebImage` in `electron/ai-web.js`), compresses and
  stores it with `store_asset`, and rewrites the line to
  `![alt](assets/...)` so core parses it as an `image` block. The same
  SSRF/private-network/redirect/content-type/size/timeout guards as web fetch
  apply, `canAddImages()` is respected, failed images become `[alt](url)` links
  and are reported in the `update_page` tool result for the model to report or
  retry.
- **Confirmation unchanged:** appending to the current page needs no
  confirmation; `update_page` with `mode: "replace"` still pauses for
  confirmation because it overwrites content.

## Consequences

- Positive: the Web mode can complete the research-to-page workflow with real
  images, clickable links, headings and list blocks; other workspace data
  remains protected by the current-page gate; images are safe local assets.
- Negative / costs: a single `update_page` can download up to 12 images
  sequentially, so it may take several seconds; extraction of page images/links
  is heuristic and may miss JS-rendered content; remote images are stored as
  workspace assets (size grows with the page).
- Invariants/tests: `test/ai-page-images.test.ts`,
  `test/ai-web.test.ts`, `test/ai-modes.test.ts`, `test/ai-ui.test.ts` and
  `test/ai-tools.test.ts` pin line extraction/rewrite, markdown block parsing,
  image URL validation/download, Web mode allowlist and current-page gate,
  IPC/preload wiring, prompt and guide wording.

## Alternatives considered

- **Make Web mode a full workspace authoring mode:** rejected; research tasks
  should not let a web page trigger broad workspace mutations. Users can
  switch to Build for wider changes while keeping the chat history.
- **Separate `save_web_image` tool called once per image:** rejected for the
  common case because it multiplies model turns and makes ordering images in a
  list error-prone; automatic localisation inside `update_page` is simpler and
  still reports per-image failures.
- **Store remote image URLs directly in image blocks:** rejected because
  Baseless image blocks reference workspace `assets/...` files (offline,
  privacy, image operations/cropping/compression), and letting the renderer
  load arbitrary remote images into pages would bypass the SSRF guard.
- **Link cards via `[link]` syntax:** rejected; inline Markdown links inside
  list items give the requested review/product link per phone without
  requiring a separate block per link.
