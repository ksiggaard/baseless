# ADR-0112: Super tool menu expansion, fuzzy ranking, recents and context rules

- **Status:** accepted
- **Date:** 2026-12-29
- **Deciders:** Kasper (project owner)
- **Extends:** ADR-0093 (page PDF export), ADR-0108 (fuzzy search)

## Context

The Super tool menu (`Ctrl/Cmd+Shift+P`) is the app's command palette. It
started as a short static list filtered by AND-token substring matching. That
made common actions hard to find, failed on typos and abbreviations, ignored
shortcut text, had no memory of frequently used actions, and offered no way
to reach many everyday page, database, view and Settings actions. It also
showed mutating actions in read-only workspaces and on locked pages without
explaining why they could not run.

## Decision

- **Search and ranking:** `electron/renderer/super-menu.js` reuses
  `fuzzyScore` from `fuzzy.js` across labels, keywords, shortcuts, groups and
  hints with field weights (label highest). All query tokens must match; ties
  keep menu order. Results carry label `matchPositions` which the renderer
  highlights with `<mark class="fuzzy-mark">`.
- **Recents:** running an action stores its id in `localStorage` under
  `baseless.superRecent` (deduped, newest first, capped at 6 via
  `rememberSuperAction`). While browsing with no query, recent ids move into
  a `Recent` group; while searching they add a fixed tie-break boost. Theme
  picks are not stored.
- **Context and availability:** `superMenuItems` accepts `readonly`, `locked`
  and `selectedText` from the open selection. Mutating actions are still
  listed when unavailable but marked `disabled` with a human `reason`
  (read-only workspace or locked page/database) shown in the hint; running a
  disabled item keeps the menu open and toasts the reason. Selection actions
  appear only when text is selected; AI actions respect setup state.
- **Expanded command set:** the menu adds create (new page/database), Go
  (search, Library, Media, Calendar), page undo/redo, generic element actions
  (rename, duplicate, favorite, copy link, lock, private/AI access, delete),
  settings-tab jumps, sidebar cycling, icons and a no-results fallback item
  that opens the fuzzy finder with the query.
- **UI behaviour:** the palette uses combobox/listbox semantics with
  `aria-activedescendant`, highlights matches, renders icons and disabled
  states, remembers and restores focus on close, caches its item list while
  open, and updates hover selection in place instead of re-rendering. The
  theme picker gets a breadcrumb and accepts `Backspace` on an empty query (or
  the right arrow on **Change color theme…**) to enter the sub-palette.

## Consequences

- Positive: one fast keyboard surface for nearly every common action, with
  typo tolerance, ranked results, recents, clearer disabled reasons and better
  screen-reader/focus behaviour.
- Negative / costs: the palette now owns a localStorage key (UI preference
  only, not workspace data) and more action ids in `executeSuperAction`;
  expanding the command list requires keeping guide/action tests in sync.
- Invariants: search stays pure and unit-tested in `super-menu.js`;
  read-only/locked actions must never run while disabled; theme preview still
  never persists until committed; the menu never blocks keyboard shortcuts.

## Alternatives considered

- Keep the simple substring filter: predictable but fails on typos and doesn't
  surface shortcuts or rank matches.
- Hide unavailable actions entirely: cleaner list but hides discoverability and
  gives no explanation for read-only/locked state.
- A separate global command registry module: deferred to avoid a large
  renderer refactor; action ids remain centralized in `super-menu.js` metadata
  and `executeSuperAction`, which can be extracted later.
