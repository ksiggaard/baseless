# ADR-0113: Super tool menu command registry, frequency ranking and context views

- **Status:** accepted
- **Date:** 2026-12-29
- **Deciders:** Kasper (project owner)
- **Extends:** ADR-0112 (Super tool menu expansion)

## Context

ADR-0112 expanded the Super tool menu with fuzzy ranking, recents, disabled
reasons and accessibility, but left several follow-ups: action handlers were
still a long `switch` in `executeSuperAction`, ranking did not remember how
often an action is used, aliases were ad-hoc keywords, and the page/database,
Library, Media, Calendar and workspace/Git surfaces still lacked many actions
that already existed elsewhere in the app.

## Decision

- **Handler registry:** `app.js` dispatches Super menu actions through a
  `SUPER_ACTION_HANDLERS` object keyed by action id; `executeSuperAction` only
  handles the `theme:` prefix and looks up the handler. Adding an action means
  adding its metadata in `super-menu.js` and one map entry, with no switch.
- **Frequency ranking:** running an action also increments
  `baseless.superFrequency` via pure `recordSuperFrequency(counts, id, limit)`
  (positive integer counts, capped to the most-used entries). While browsing,
  items inside a group are ordered by frequency; while searching, frequency
  adds a small bounded boost (log scale) below word-start relevance and
  recency. Aliases are normalized through an exported `SUPER_MENU_ALIASES`
  map (`prefs` → settings, `colour` → color, `trash` → delete, …).
- **Selection and fallback:** selected text offers search, **Create page from
  selected text** (pure `selectionPageDraft` derives the title/body) and AI
  help. No-results fallbacks are built by `superMenuFallbackItems`: fuzzy
  finder search plus an Ask AI fallback when AI is enabled (disabled with a
  reason until configured).
- **Context coverage:** `superMenuItems` accepts `revisionActive`,
  `propsPanelOpen`, `libraryTab`, `mediaView`, `mediaOrphans` and
  `mediaGitIgnored`. Page/database context now includes revision history,
  open file in default app, spreadsheet import/export (`.xlsx`/`.ods`), TOC,
  max width, full width, Document/Slides page type and properties panel
  toggle. Library, Media and Calendar selections get their own view actions.
  Workspace actions add reveal folder, backup and update check; Git adds
  enable/clone and conflict resolution.
- **Header and tests:** the palette shows the current workspace name and a
  Read-only badge. Guide, typings, pure module tests and renderer wiring tests
  are updated in the same change.

## Consequences

- Positive: actions are registered in one dispatch map, usage makes the
  palette faster over time, and nearly every page/database/view action is
  reachable from one keyboard surface with consistent disabled reasons.
- Negative / costs: two small localStorage keys now hold UI preference state
  (recents and frequency counts), not workspace data; new actions must keep
  metadata, handler map, guide and tests in sync.
- Invariants: frequency ranking stays a tie-breaker below strong relevance;
  disabled actions never run; theme actions are not counted; selected-text
  page creation uses the same Markdown block parser as pasting.

## Alternatives considered

- A full separate command module owning both labels and closures: still
  possible, but the metadata module plus handler map keeps pure tests fast and
  avoids importing renderer state into the pure module.
- Separate Recent and Frequent sections while browsing: rejected in favour of
  one Recent group plus within-group frequency ordering to keep the menu short.
