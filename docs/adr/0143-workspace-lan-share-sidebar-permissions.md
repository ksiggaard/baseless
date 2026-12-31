# ADR-0143: Workspace-wide LAN sharing with a sidebar tree and inherited page permissions

- **Status:** accepted
- **Date:** 2026-12-30
- **Deciders:** Kasper (project owner)
- **Relates:** ADR-0036 (LAN web sharing), ADR-0135 (quiz page type), ADR-0142 (quiz from slides)

## Context

LAN web sharing (ADR-0036) exposed exactly one page or database per share link;
visitors saw a single page and could not browse related pages, and sharing a
whole workspace required creating one share per item. There was no concept of
inherited access through the sidebar tree (a database and the pages inside it),
and the Share on LAN UI lived in a modal dialog rather than a dedicated place.

## Decision

- Add a **`workspace` share kind** in `ShareRegistry`/`createWebShareServer`
  with a `workspace` boolean, a `workspacePermission` (`read` | `write`, default
  `read`) for whole-workspace access, and an `items` map of explicit per-item
  rules (`read` | `write` | `none`). Whole-workspace editing requires workspace
  web writes and a sharing password; per-item overrides still win. Existing
  `page`, `database` and `quiz` shares remain unchanged.
- Permissions are computed by the pure `electron/renderer/share-model.js`:
  `effectivePermission` walks the sidebar parent chain (database extension
  inherits its source database), `visibleTree` returns only visible items with
  effective permission, and `setSharePermission` / `describeItemShare` drive
  the desktop UI. Child pages inherit the parent's rule unless overridden;
  explicit **No access** hides that item and its subtree; with
  `workspace: true`, unspecified items default to read-only.
- The LAN server exposes workspace endpoints after joining the share link:
  `GET /api/tree`, `GET /api/page/:id`, `GET /api/table/:id`, `GET /api/media?path=`,
  and reuses `/api/page/save` and `/api/table/cell` with a workspace permission
  check (and `tableId`/`id` in the body). Private pages are always withheld.
  `GET /api/media` serves allowed `assets/` files (images, video, audio) for
  the web client.
- **Share on LAN is a workspace tab** (`Workspace → Share on LAN`) with start/stop
  controls, interface/port/password, firewall helper, whole-workspace switch,
  an indented page/database tree with per-item permission selects, and the
  share link + QR code. The page `⋯` menu of every page and database gains
  **Share on LAN…**, which sets that item's permission on the workspace share
  (creating/starting it as needed).
- The web client (`electron/web-client/client.js`, `page-render.js`,
  `index.html`, `style.css`) shows a **sidebar tree** of the accessible pages
  and databases. Pages are rendered from their block list with the same
  content as the desktop app: headings, paragraphs with inline Markdown/page
  refs, lists/todos, quotes, code, tables, images, audio/video, link cards and
  YouTube embeds, page links, drawings (SVG), inline databases, columns,
  spoilers and disabled buttons. Database rows with a row page link to that
  page; cell editing works when the permission is write. The share CSP allows
  YouTube frames and media from the share origin.
- Docs (`docs/guide/docs/10-web-sharing.md`) and release notes describe the
  new flow.

## Consequences

- Positive: hosts can share the whole workspace or pick exact pages/databases,
  with inheritance matching the sidebar hierarchy; visitors can browse the
  shared tree and read pages rendered like the app; buttons and QR codes are
  in one dedicated tab; per-page control is available from the page menu.
- Negative / costs: the web client is still read-mostly (buttons inert, page
  editing is raw Markdown) and the workspace share state is in memory per
  server run; drawings use a compact SVG renderer that may be simpler than the
  desktop canvas for advanced scenes.
- Invariants: private items are never served; child/extension inheritance and
  explicit **No access** hiding are pinned by `test/share-workspace.test.ts`.

## Alternatives considered

- **One share token per page (previous model):** rejected — no sidebar and no
  whole-workspace option.
- **Flat per-page ACL without inheritance:** rejected — sharing a database or
  parent page would require ticking every descendant.
- **Serving the desktop renderer bundle to the web client:** rejected — it is
  Electron-specific; a shared block renderer reusing pure models keeps the web
  client small and CSP-safe.
