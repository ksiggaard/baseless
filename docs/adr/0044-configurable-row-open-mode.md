# ADR-0044: Configurable row/card open mode (page, modal, side panel)

- **Status:** accepted
- **Date:** 2026-12-24
- **Deciders:** Kasper (project owner)

## Context

Opening a row or card behaved differently by layout: Table and List opened the
row page in the normal page view, while Board cards opened a centered modal on
wide windows (and navigated to a page on narrow windows). Users need one
consistent option for every database view layout: open the row page as a full
page, in a centered modal, or in a right-side panel locked to the right edge
of the screen at a substantial share of the window width.

## Decision

- **`open_mode` values:** `"page"` (normal full page view), `"modal"`
  (centered overlay) and `"panel"` (right-side overlay panel, fixed to the
  right edge, width `clamp(440px, 50vw, 960px)` with `max-width: 94vw`,
  full-height, sliding in from the right).
- **Persistence**
  - Saved views store `open_mode` in `views.query_json.ast.open_mode`
    (`upsert_view` accepts `open_mode`: string sets, null clears, absent keeps;
    validation error `unknown open_mode '<x>' (expected page|modal|panel)`).
  - The database's All rows setting lives in `tables.open_mode` (via
    `set_view_options`, same values; null clears; validation error
    `invalid open_mode '<x>' (expected page|modal|panel)`).
  - `table` returns the effective `open_mode`: active view's explicit mode,
    else the database All-rows setting, else null. `views[].open_mode` and
    `view.open_mode` expose the raw per-view/database value.
  - Inline databases carry the same fields on the page-local config/view
    (`inline-database.js`); saved inline views override the All rows value.
- **Defaults:** when no mode is stored, Table and List open pages (`"page"`)
  and Board opens the modal (`"modal"`), preserving prior behavior until a
  view/database explicitly sets another mode.
- **Renderer:** a pure helper (`row-open-mode.js`) resolves the effective mode;
  all layouts (Table row menu, List items, Board cards and context menu) open
  through one `openDatabaseRow(pageId, data)` path. `"page"` navigates to the
  page; `"modal"`/`"panel"` use the shared page overlay (`state.cardModal`
  carries `mode`) with the same toolbar (favorite, page menu, Open as full
  page, close) and overlay popover z-index layering. Views popover adds an
  **Open rows as** section with Page / Modal / Side panel for every layout;
  it updates the active view via `upsert_view` or All rows via
  `set_view_options`.

## Consequences

- Positive: consistent per-view control across Table, List, Board and inline
  databases; modal and side panel keep the current database state underneath;
  side panel gives more horizontal content than a centered modal while leaving
  part of the view visible.
- Negative / costs: `tables` gains an `open_mode` column (migration via
  `ALTER TABLE`); one extra `open_mode` field in view query AST and inline
  config JSON.
- Invariants/tests: `core/tests/view_open_mode.rs` covers storage, validation,
  fallback and clearing; `test/open-mode.test.ts` covers helpers, inline
  round-trip, UI wiring and panel styling; `test/board-card-ux.test.ts` covers
  the shared overlay behavior.

## Alternatives considered

- **A global app preference** — rejected: different databases/views need
  different presentation (e.g. quick triage board in a side panel, long pages
  as full pages).
- **Separate modal code for Board only** — rejected: duplicate overlays and
  toolbar logic; the existing board modal is generalized for all layouts.
- **A separate "drawer" layout or route** — rejected: the row page is the same
  page content; only its container presentation changes.
