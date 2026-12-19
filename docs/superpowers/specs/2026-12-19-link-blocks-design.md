# Link Paste Embedding + Convertible Link Blocks — Design

**Date:** 2026-12-19
**Scope:** Renderer (`link-block.js` pure helpers + `app.js` + CSS), Electron main (`fetchLinkPreview` IPC), Rust (`BlockType::Link` markdown round-trip).

## Intent

Pasting a URL into a page asks how to embed it — an OG **card** (title, description, site name, image), a bare **URL**, or the **title** as a link — and the resulting link block can be converted between those three styles any time.

## Goals

- **Detection**: pasting text whose trimmed value is a single http/https URL (when the whole block is that URL, or pasted as text into a block with no other content besides whitespace) opens a chooser popover anchored to the block: `Card`, `URL`, `Title` (each with a short description + preview when metadata is available). Esc / clicking elsewhere cancels (link text pasted normally).
- **Metadata fetch** (main process IPC `links:preview(url)`): Node `fetch` with 6s timeout and browser-like headers; parse `<title>`, `og:title`, `og:description`, `og:image`, `og:site_name`; if `og:image` present download it (≤ 5 MB, image/*) and return base64 for the renderer to `store_asset` → local asset path. Returns `{ ok, url, title, description, site, imageBase64?, imageName? }` (failures resolve with `ok:false`, never throw across IPC).
- **Block model**: standalone markdown line `#link <style> <url> <json>`? Simpler, human-readable:
  `[link:card] https://example.com "Title" "Description" "assets/…png" "Site"` — rendered verbatim in `text` as a single line starting with `[link:` and parsed by `link-block.js`.
  - Core: (`core/src/blocks.rs`) `BlockType::Link` (`"link"`) for a line whose trimmed text matches `^\[link:(card|url|title)\] ` (any following line text); round-trips verbatim; JSON `{"type":"link","text":"..."}`.
- **Render**:
  - `card`: bordered card with optional image on the right/top, title (link), description, site name; whole card clickable → `shell.openExternal` via new IPC `links:open(url)` (validated http/https).
  - `url`: the URL as a clickable anchor.
  - `title`: the title text as a clickable link (falls back to URL if no title).
  - All styles: non-editable block; hover shows a small "Change link style" button (opens the same chooser) — plus block menu entries `Link style: Card / URL / Title`, `Open link`, `Copy link`.
- **Conversion**: changing style rewrites the `[link:<style>] …` line keeping url/meta — no refetch.
- **Paste flow**: in `onpaste`, before existing markdown/plain handling, if the clipboard text is a single URL and (the block is empty or the selection covers the whole block content) → prevent default, `fetchLinkPreview`, then show chooser. Choosing inserts the link block (replacing the current block if empty, else adding after) and focuses a paragraph after. If the user cancels, paste the URL as plain text into the block.
- Also: typing a bare URL and pressing space/Enter? Not required — paste only.
- Assets: og image stored via `store_asset` (content-addressed, cleans up by orphan logic).
- External navigation: card/anchor clicks call `api.openExternal(url)` (main validates http/https and `shell.openExternal`), not in-app navigation.

## Constraints

- No new npm deps; pure helpers tested in node; core test for markdown round-trip; Electron main uses global `fetch` (Node 22 in Electron 45).

## Approaches

- Metadata fetched in **main process** (chosen) — avoids CORS/CSP in renderer and can fetch binary images; alternative renderer fetch blocked by web security.
- Block as **single markdown line carrying metadata** (chosen) — offline-stable, portable; alternative store metadata in a side table — more machinery.

## Left to the builder

- Exact line format/escaping (quotes inside title/desc — JSON-encode metadata after the URL: `[link:card] <url> <json>`); URL containing spaces not allowed.
- Chooser popover styling, card layout.
- Timeout/limit constants.
