# ADR-0022: Three sidebar modes and a compact icon rail

- **Status:** accepted
- **Date:** 2026-12-21
- **Deciders:** owner (product) + implementer

> **Update 2026-12-28:** The `Ctrl/Cmd + \` alias was removed by
> ADR-0091; cycling the sidebar is only `Ctrl/Cmd + Shift + B` so no shortcut
> requires the backslash key on Nordic keyboards.

## Context

The sidebar was either expanded or fully hidden (`sidebarCollapsed`), with no
keyboard shortcut and no persisted state. The owner wants a shortcut to toggle
the sidebar and a VS Code–like compact mode that keeps navigation reachable
while reclaiming width. `Ctrl/Cmd+B` is already Bold in the editor, so the
sidebar toggle needs another chord. Nordic keyboards have no direct backslash
key (it needs AltGr), so `Ctrl/Cmd+\` alone does not work there;
`Ctrl/Cmd+Shift+B` is layout-independent.

## Decision

- Replace the boolean `sidebarCollapsed` with `state.sidebarMode`:
  `expanded | compact | hidden`, validated/persisted via
  `baseless.sidebarMode` in `localStorage` (pure helpers
  `normalizeSidebarMode`, `nextSidebarMode` in `sidebar-model.js`).
- `Ctrl/Cmd+Shift+B` and the top-bar sidebar button cycle
  `expanded → compact → hidden → expanded`; the top-bar button's glyph and
  title show the current and next state. `Ctrl/Cmd+\` remains an alias (also
  accepting AltGr-produced backslash) for layouts where it is typed directly.
  Detection lives in `isSidebarToggleShortcut` in `sidebar-model.js`.
- **Compact** renders a 52px icon rail: brand mark (click pins it expanded),
  search, new page/database, Library, then the most recently opened
  pages/databases (`pushRecentElement`, newest first, up to 5; shown count
  from `compactRecentLimit(window.innerHeight)` — 5/4/3/2/1 for heights
  ≥560/500/440/380/else, updated on resize), followed by a small chevron
  `.compact-overlay-btn`. The workspace button stays pinned at the bottom.
- Clicking `.compact-overlay-btn` toggles `state.sidebarOverlayOpen` and an
  `.overlay-open` class on the compact sidebar; `.sidebar-hover-panel` slides
  in from `left: 0` over the rail and main area (`width: --sidebar-width`,
  no layout shift, rail hidden behind it). Closing is click-driven: clicking
  outside the panel (document mousedown, excluding the trigger), clicking a
  button inside the panel (choosing a page/action), or `Escape`. No
  hover-trigger zone. The workspace menu width is clamped to at least 210px so
  it fits from the narrow rail.
- The sidebar resizer and drag/drop remain expanded-mode only. Compact mode is
  not resizable; its overlay covers the full expanded tree.
- The sidebar itself is a `min-height: 0` flex column and its navigation list
  (`.sidebar-sections`) is the independent scroll container (`flex: 1 1 auto;
  min-height: 0; overflow-y: auto`) in both the expanded sidebar and compact
  hover overlay; the header, Library row, Customize button and workspace footer
  stay pinned (`flex: 0 0 auto`). No competing spacer sits after the list.

## Consequences

- Positive: one shortcut/page keeps navigation reachable as an icon rail, a
  second press hides it; recent documents stay one click away; a small button
  gives the full tree as an overlay without shifting the main area; the mode
  survives reloads.
- Negative / costs: three states mean the shortcut cycles rather than a strict
  two-state toggle; recent items are session-only (cleared on reload) and only
  those present in the current workspace's element list are shown.
- Invariants: sidebar mode defaults to `expanded` when missing/invalid;
  cycling order is expanded → compact → hidden; recent entries are unique
  kind+id with newest first and capped at 5; the viewport height maps to 1–5
  visible recent items; `Ctrl/Cmd+Shift+B` is not bound to anything else and
  `Ctrl/Cmd+B` stays Bold (`test/sidebar-model.test.ts`); the expanded sidebar
  and compact overlay list scroll independently while their headers/footers
  stay pinned (`test/sidebar-scroll.test.ts`).

## Alternatives considered

- **`Ctrl/Cmd+B`** — conflicts with Bold in the editor.
- **Two-state collapsed boolean that shows the compact rail** — rejected:
  keeps a fully hidden mode useful for maximum canvas while making compact a
  first-class state.
- **Permanent VS Code activity bar + separate side panel** — larger layout
  change; a modal sidebar suits Baseless' existing single column model.
