# ADR-0157: AI downloads internet images with per-image permission

- **Status:** accepted
- **Date:** 2027-01-01
- **Deciders:** Kasper (project owner), implementation agent
- **Relates:** ADR-0053/0054 (AI Web mode), ADR-0095 (feature playbook), ADR-0156 (AI images)

## Context

Web mode could research the web and write the currently open page, including
automatically downloading remote `![alt](https://…)` image lines into
workspace assets. Users want the assistant to also pull images from the
internet into pages, page/database covers, slides and quiz questions — but
only with the user's permission, because downloading arbitrary URLs fetches
third-party content into the workspace on the request of an LLM.

## Decision

- **`web_image` tool** (`electron/ai-tools.js`): `{ url, alt? }` downloads a
  public http(s) image into the workspace (through the existing SSRF-safe
  `aiWebImage` / `fetchWebImage`), compresses it with
  `compressImageForStorage`, stores it with `store_asset`, and returns the
  local `assets/…` path (cached per chat for repeated URLs). Available in
  **Build** and **Web** modes (not Plan), via `IMAGE_TOOLS` in
  `electron/ai-modes.js`.
- **Per-image confirmation**: `toolRequiresConfirmation("web_image")` is
  always true. The confirmation card is image-specific (URL + preview, **Deny**,
  **Allow once**, **Allow this site**); "Allow this site" remembers the
  hostname in the chat (`chat.imageAllowedHosts`, capped at 40) so further
  images from that site in the same chat do not ask again. Inline remote
  `![alt](https://…)` images that Web mode `update_page` materializes
  (`materializeAiPageImages`) go through the same permission check; denied
  images stay links and are reported as failed. A denied `web_image` tool call
  returns `{ ok:false, denied:true }` to the assistant.
- **`set_cover` tool**: `{ kind: "page"|"database", id, cover: "assets/…" |
  "gradient:<name>" | null, cover_pos? }` wraps the core `set_cover` command so
  the assistant can set page and database covers (row covers are page covers
  on row pages); page covers also work through `update_page`
  `properties.cover`. Slides use the slide settings `background` asset path or
  image blocks; quiz questions use image blocks, memory show images and
  `backgroundImage` — all via the local `assets/…` path returned by
  `web_image`.
- **Guidance**: Build/Web mode prompts, the `web_image`/`set_cover` tool
  descriptions, the `quizzes`/`slides`/`pages-blocks` feature guide, the
  shared MCP guide JSON and `docs/guide/docs/09-ai.md` tell the assistant to
  download with `web_image` first (asking permission), use the returned path,
  and never write a remote `https://` URL into an image block.

## Consequences

- Positive: the assistant can add internet images to pages, covers, slides
  and quiz questions; every download is user-approved per image (or per site
  for the chat); images become ordinary workspace assets that render offline
  and work with covers/backgrounds/quiz.
- Negative / costs: one more confirmation for each image (by design); the
  assistant needs a download round-trip before embedding an image; images are
  fetched only from public URLs (private-network URLs are blocked by
  `fetchWebImage`).
- Invariants: `web_image` and remote-image materialization never download
  without a user decision; SVG is rejected by attachments but web_image may
  store any image content type accepted by `fetchWebImage`; remote image URLs
  are never embedded in image blocks.

## Alternatives considered

- **Let Build mode `update_page` auto-download remote markdown images (as Web
  mode did):** rejected — no permission prompt and Build mode has no web
  tools.
- **One confirmation per request/task instead of per image:** rejected by the
  owner in favour of per-image confirmation with a per-site shortcut.
- **Allow remote `https://` image URLs in Baseless image blocks:** rejected —
  image blocks render workspace assets only; caching/offline behavior would
  be lost.
