# ADR-0087: Pull article from URL

- **Status:** accepted
- **Date:** 2026-12-28
- **Deciders:** Baseless maintainers

## Context

Users want to clip a web article into the workspace from the Super tool menu
without enabling the AI assistant. The existing `ai:web-fetch`/`ai:web-image`
IPC handlers are gated by the AI assistant enabled preference, and fetched
page assets are not yet converted into page content with local images.

## Decision

- **Standalone web IPC:** add `web:article-fetch` (`fetchWebPage` with bounded
  SSRF-safe fetch/extraction) and `web:article-image` (`fetchWebImage`), not
  gated on AI prefs; preload exposes `webArticleFetch`/`webArticleImage`.
- **Pure helpers** in `electron/article-clip.js`:
  `normalizeArticleUrl` (adds https, rejects non-http(s)),
  `articleNeedsClarification` (empty/short/generic-JavaScript/captcha pages;
  missing title with short text), `articleTitle` (hostname fallback) and
  `articleMarkdown` (content + deduped remote image lines + `[Source](url)`).
- **Power menu flow:** `Pull article from URL…` asks for the URL, fetches only
  that page (never crawls a site), and if extraction is unclear opens a
  clarification dialog to edit/choose the title and article text. On pull it
  creates a normal page, materializes up to 20 images into workspace assets
  through `materializeAiPageImages` with an injected article image fetcher,
  saves the page and opens it. Respects read-only workspaces and content
  image settings (failed images fall back to links).
- **Guide:** document the action and clarification behaviour in the Pages
  guide.

## Consequences

- Positive: article clipping works without AI setup; images are downloaded
  locally (compressed WebP via the normal image pipeline); only a single page
  is fetched.
- Negative: extraction is heuristic (readable-text + image candidates), so
  unusual sites need manual clarification; image order is appended rather
  than matched to inline positions.
- Invariants/tests: `test/article-clip.test.ts` covers URL normalization,
  clarity heuristic, markdown assembly and IPC/power-menu wiring.

## Alternatives considered

- **Reuse AI web fetch behind the AI enabled gate** — rejected: clipping is
  not an AI feature and should work with AI off.
- **Headless browser/full-site crawler** — rejected: heavy, unsafe and
  explicitly beyond the "only the article part" scope.
- **Always ask the user on every fetch** — rejected: clear article pages
  should pull in one step; only unclear extractions prompt.
