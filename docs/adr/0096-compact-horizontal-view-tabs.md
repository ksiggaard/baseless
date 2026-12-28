# ADR-0096: Compact expandable selector when horizontal database view tabs overflow

- **Status:** accepted
- **Date:** 2026-12-28
- **Deciders:** Kasper (project owner)
- **Extends:** ADR-0017 (saved views), ADR-0029 (viewport-responsive layout), narrow horizontal view tab rules

## Context

Database view tabs can be displayed at the top or, in narrow containers and inline databases, as a horizontal bar above the database. The horizontal bar used `flex-wrap: wrap`, so a database with several views (or very little width) wrapped the tabs over two or three rows. That consumed a large amount of vertical space and pushed the actual pages/cards far down, especially in narrow page/database panes and inline databases.

## Decision

- **No wrapping:** `.db-view-tabs.top`, narrow container-query horizontal left tabs, and narrow inline-database horizontal tabs now use `flex-wrap: nowrap`.
- **Overflow measurement and collapse:** a pure model `electron/renderer/view-tabs-model.js` provides:
  - `viewTabItems(data, activeViewId)` — ordered view entries (`All pages` plus saved views, respecting `hide_all_rows`, counts and active state) shared by the normal tabs and the compact picker.
  - `shouldCollapseViewTabs({horizontal, naturalWidth, availableWidth})` — true only for horizontal bars whose natural single-row width exceeds the available width (with a small sub-pixel tolerance; vertical left tabs never collapse).
  The renderer measures each horizontal `.db-view-tabs` by temporarily using a `max-content` measuring class, then toggles `.is-compact`. A single `ResizeObserver` (re-observed after `render` / `rerenderMain` / `renderCardModal`) re-measures when layout width changes, and `queueViewTabsResponsive()` schedules measurement on the next animation frame after DOM updates.
- **Compact trigger:** in `.is-compact`, normal `.db-view-tab` nodes are hidden and `.db-view-picker` displays a single active-view button (view icon, label, optional count, chevron `expand_more`) plus the existing `+` New view button. It uses the active view's styling/theme variables and shrinks/ellipsizes the label so it fits even at very narrow widths.
- **Expandable view menu:** clicking the compact button opens a fixed-position `.db-view-picker-menu` (role `menu`) listing every view with icon, label, count, checkmark on the active view and `menuitemradio` / `aria-checked` accessibility. Choosing a row closes the menu and calls `selectTableView(tableId, id)` (same persistence/session rules as normal tabs, including read-only/locked databases). Each saved view row keeps a `⋯` view-options button (and right-click) that opens the existing rename/icon/delete menu; a footer item offers **New view…** when not locked. Escape, outside click, scrolling outside the menu and window resize close it; the trigger reflects `aria-expanded`.
- **Docs/tests:** `docs/guide/docs/03-databases.md` describes the compact expandable view selector for overflowing horizontal tabs; `test/view-tabs-compact.test.ts` pins the pure model, renderer wiring/CSS, guide and this ADR.

## Consequences

- Positive: horizontal view bars always stay one row; on narrow screens and multi-view databases a compact active-view dropdown preserves access to all views and view options without pushing content down; normal horizontal tabs still show directly whenever they fit; vertical left tabs are unchanged (including the groups index).
- Negative / costs: measuring involves a synchronous layout read on render/resize; the active view is the only tab visible in compact mode (one click opens the full list); dynamic DOM dependencies are pinned by static tests.
- Invariants: `All pages` remains available unless hidden with existing rules; group index still renders only for vertical left tabs; read-only/locked databases can switch views for the session as before; no core schema/protocol change.

## Alternatives considered

- **Allow horizontal scrolling/snap instead of wrapping:** rejected — scrollable tabs hide views without a clear affordance and still need horizontal gestures; an expandable picker makes every view explicitly selectable.
- **Always render a `<select>` on narrow screens:** rejected — it loses view icons, counts, view-options access and the app's theme/menu styling, and would collapse even when all tabs fit.
- **CSS-only container-query collapse:** rejected — deciding whether tabs fit depends on the number/length of view names, not just the container width; measuring the natural row gives a reliable trigger.
