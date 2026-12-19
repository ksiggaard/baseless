# Link Paste Embedding + Convertible Link Blocks — Plan

**Spec:** `docs/superpowers/specs/2026-12-19-link-blocks-design.md`

### Task 1: `link-block.js` pure helpers
Files: `electron/renderer/link-block.js`, `.d.ts`, `test/link-block.test.ts`.
- `isSingleUrl(text) -> string|null` — trimmed text is a single `https?://` URL without whitespace; returns normalized URL.
- `parseLinkLine(text) -> { style: "card"|"url"|"title", url, meta: {title, description, site, image} } | null`
- `formatLinkLine({ style, url, meta }) -> "[link:<style>] <url> <json>"` (json of meta; compact); round-trip.
- `stripLinkSchemes(...)` not needed.
- Tests: detection (with/without paths, rejects sentences/other schemes), parse/format round-trip incl. quotes/newlines in meta, style change keeps meta.
- TDD: tests first, fail, implement, pass, typecheck.

### Task 2: Rust `BlockType::Link`
- `core/src/blocks.rs`: add `Link` (`"link"`), parse line starting with `[link:card] `/`[link:url] `/`[link:title] ` as link block (verbatim text), render verbatim, JSON round-trip.
- Test in `core/tests/image_blocks.rs` style: parse/round-trip/JSON; non-link lines stay paragraph.

### Task 3: Main-process metadata fetch + IPC
- `electron/main.js`: `links:preview` IPC — fetch with AbortController 6s, parse HTML meta via regex (og:title/og:description/og:image/og:site_name + `<title>`), optionally fetch og:image (≤5MB), return `{ok, url, title, description, site, imageBase64, imageName}`; `links:open` IPC — validate http/https → `shell.openExternal`.
- `electron/preload.cjs`: `linkPreview(url)`, `openExternal(url)`.

### Task 4: Renderer chooser, block rendering, conversion
- `app.js`: import link-block helpers; in `onpaste` detect single URL (block empty or full selection) → fetch preview → chooser popover (Card / URL / Title) → replace block with `{type:"link", text: formatLinkLine(...)}` + trailing paragraph; cancel → plain paste.
- `renderBlockRow`: `type === "link"` renders card/url/title clickable via `api.openExternal(url)`; no editable; hover "Change link style" button opens chooser; block menu items: Link style: Card/URL/Title, Open link, Copy link. Reusable `openLinkStyleChooser(block, anchorEl, meta)` with optional prefetched meta.
- CSS for `.link-card`, `.link-url`, `.link-title`, `.link-style-btn`, `.link-chooser`.
- Fuzzy preview (`renderPreviewBlocks`) handles link blocks minimally.
- Verify: tests, typecheck, node --check, relaunch.
