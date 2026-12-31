# ADR-0141: Fuzzy finder defaults to most recently opened documents

- **Status:** accepted
- **Date:** 2026-12-30
- **Deciders:** Kasper (project owner)
- **Extends:** ADR-0081 (fuzzy finder ranking/search), ADR-0121 (compact recent sidebar)

## Context

The fuzzy finder remembered only the last five opened pages/databases (the
compact sidebar shortcut list), so opening the finder listed favorites before
older recents and did not keep a longer recent history.

## Decision

- Keep up to 40 most-recently-opened page/database entries in
  `state.recentElements` (newest first, unique by kind+id) via
  `pushRecentElement(..., 40)`; the compact sidebar shortcuts still use only
  the first five.
- `fuzzyEmptyHits()` resolves recent IDs against all known elements, appends
  recent-only entries missing from the current library list, and `orderEmptyHits`
  preserves the newest-first recent ID order before favorites and remaining
  pages.
- Update the bundled Search guide and release notes.

## Consequences

- Positive: opening the finder immediately offers the documents just worked
  on, and a longer recent trail is available without changing compact sidebar
  shortcuts.
- Negative / costs: the recent list is held in renderer memory only and still
  resets on app restart (existing behavior).
- Invariants: recent order is newest first and deduplicated; favorites still
  follow recents; compact shortcut order remains the first five.

## Alternatives considered

- **Persist recent opens to disk:** rejected for this change — existing
  recent state is session-memory; syncing disk history would need a separate
  persistence decision.
- **Raise only the compact sidebar cap:** rejected — would change keyboard
  shortcut items; keeping a longer in-memory list and letting the sidebar take
  five preserves compact behavior.
