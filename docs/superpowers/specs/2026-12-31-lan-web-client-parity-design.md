# LAN web client parity with the desktop app — Design (idea)

**Date:** 2026-12-31
**Size:** medium (web client rewrite + shared CSS/model bundle + a few new `/api` endpoints)
**Deciders:** Kasper (project owner)
**Status:** idea (not scheduled)
**Relates:** ADR-0036 (LAN web sharing), ADR-0143 (workspace share + sidebar + permissions)

## Intent

Make a visitor on the LAN share link get the **same look and UX as the desktop
app** when reading and editing the pages/databases they have access to — instead
of the current hand-written mini-renderer (`electron/web-client/page-render.js`)
that only approximates Baseless.

This is **option 1** of the two paths considered:

1. **Polish the dedicated web client toward visual parity** using the shared
   pure models + the real CSS theme (this idea).
2. *(rejected for now, see ADR-0143 alternatives / separately if ever wanted)*
   bundle the full Electron renderer behind a `window.baseless` HTTP shim —
   much larger: ~170 `api.request` call sites, `baseless-asset://` URLs, and
   every core command would need server-side permission scoping.

## What "parity" means here

A visitor with **read** access sees a page that is visually and structurally
the same as the desktop reader: the same theme variables/fonts/sizes, sidebar
tree styling (icons/emoji, nesting, active row, hover), same block rendering,
same database views, same dialogs/chrome where relevant. With **write** access
they get the same inline editors the desktop has for the same things it can do
remotely (page text/title, database cells, adding/deleting blocks if feasible).

Out of scope for parity (desktop-only or unsafe to expose over LAN):
AI panel, git, S3 storage, window controls, settings, MCP, workspace
switching, editing app configuration.

## What already exists (can be reused)

- **Pure models** (DOM-free, browser-safe ES modules in `electron/renderer/`):
  `md-blocks.js`, `table-block.js`, `inline-database.js`,
  `filter-model.js`, `table-sort.js`, `table-summary-model.js`,
  `drawing-model.js`, `drawing-svg.js`, `chart-model.js`, `chart-svg.js`,
  `quiz-model.js`, `slides-model.js`, `link-block.js`, `image-block.js`,
  `video-block.js`, `audio-block.js`, `button-model.js`, `themes.js`,
  `view-options.js`, `row-value.js`, `properties-model.js`,
  `formula*.js`, `tabler-icons.js` (icons), `share-model.js`, etc.
- **Real CSS**: `electron/renderer/styles.css` + `styles/base.css`,
  `views.css`, `database.css`, `blocks-views.css`, `slides.css`, `quiz.css`,
  and `@tabler/icons-webfont` (node_modules). These are plain CSS; the web
  client can link them (or a small `web.css` that imports them) and get the
  same theme variables via a `/api/theme` endpoint (run `themes.js`
  `themeCssVars()` server-side for the active theme or let the client apply
  `state.theme` with the ported theme tokens).
- Current workspace endpoints: `/api/tree`, `/api/page/:id`, `/api/table/:id`,
  `/api/media`, `/api/page/save`, `/api/table/cell`, `/api/tree` (permissions).
- `qrSvgFor`, share session/CSRF/cookie plumbing.

## Gaps to close

| Need | Today | Plan |
|---|---|---|
| Theme tokens & fonts | web client hard-codes colors | add `GET /api/theme` returning `{ vars, scheme, fonts }` from `themes.js`; apply as `:root` CSS vars |
| Sidebar look | simple `<div>` rows | reuse `sidebar-model.js` partitioning + `base.css` `.sidebar-*` classes and Tabler icons/emoji icons |
| Block rendering | mini renderer in `page-render.js` | compile/import the shared block models (esbuild bundle) and port `block-row-view` rendering rules (view mode, not editable DOM) |
| Database views | plain `table` HTML | port the table renderer (columns, types, read-only cells, inline edits) using `table-block.js`, `properties-model.js`, `view-options.js`; ideally list/board too |
| Inline database | cards only | use `inline-database.js` + the table renderer; `GET /api/table/:id` already returns raw table |
| Charts | skipped | `chart-model.js` + `chart-svg.js` + `GET /api/table/:id` |
| Drawings | minimal SVG | `drawing-model.js` + `drawing-svg.js` (already used by desktop) |
| Slides | not rendered | reuse `slides-model.js` + port the `renderSlideCanvas` read path → a `<canvas>`-like 16:9 HTML slide |
| Quiz pages | rendered as raw blocks | reuse `quiz-model.js` (prompt text, options) for a read-only preview; live quiz still via `/join/:token` (quiz room) |
| Media URLs | `/api/media?path=` | keep; add `src` rewrite for `assets/…` inside blocks/images/icons |
| Page refs | clickable when target in tree | keep; unresolved refs show title/id |
| Editing | raw Markdown textarea | phase 2: inline block editing (contenteditable per block like `block-row-view`) + save via `save_page {blocks}` endpoint; cell editing already works |
| Fonts/Tabler | not loaded | serve the `@tabler/icons-webfont` CSS/fonts (copy into web-client or serve from node_modules) |
| CSP | `default-src 'self'` | allow `font-src 'self'`; keep scripts/styles self; worker/blob if esbuild emits (or pre-bundle as static JS) |

## Work slices (when picked up)

1. **Assets/CSS/theme**: `GET /api/theme`; serve `styles.css` + shared CSS (or
   a web entry CSS that imports them); serve Tabler icon font files; set
   `:root` vars from theme.
2. **Shared bundle**: add an esbuild entry (`electron/web-client/web-blocks`
   or reuse `scripts/build-*.mjs`) that bundles the pure renderer models into
   one browser ES module; import it from `page-render.js`.
3. **Sidebar + page renderer parity**: port `block-row-view` view-mode
   rendering for all block types; database table/list/board/card lite view;
   inline database + chart + drawing + slides read-only.
4. **Edit parity (phase 2)**: block-level editing (contenteditable, slash
   not needed), add/delete block, save_page with blocks; table cell edits
   (already) with the desktop's column types look; optimistic conflict
   handling stays (`base_hash`).
5. **Tests**: node tests for the shared web block renderer (DOM via existing
   test harness style), server `/api/theme` + bundle presence, CSP checks;
   E2E: open a workspace share link in the browser harness and assert page
   headings/images/charts render, sidebar navigates, edit saves.
6. **Docs**: update `docs/guide/docs/10-web-sharing.md`, release notes, and
   supersede/extend ADR-0143.

## Risks / notes

- Do **not** import `app.js`/features wholesale: they depend on
  `window.baseless` IPC (~170 call sites), `baseless-asset://`, Electron
  window APIs. Only DOM-free models + pure CSS are reused here.
- New endpoints must keep the permission checks from `share-model.js`
  (`effectivePermission`, `visibleTree`) — never expose unshared tables/pages.
- Bundle size: models + chart/drawing SVG code is modest; avoid bundling
  hljs/mermaid/math unless needed (or lazy-load them like desktop does with
  its `.bundle.js` chunks).
- Keep the share CSP strict (`script-src 'self'`, `frame-src` YouTube only).
