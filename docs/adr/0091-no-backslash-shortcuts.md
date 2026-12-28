# ADR-0091: Never use the backslash key for keyboard shortcuts

- **Status:** accepted
- **Date:** 2026-12-28
- **Deciders:** Kasper (project owner)
- **Extends:** ADR-0022 (sidebar modes), ADR-0090 (inline formatting shortcuts)

## Context

The backslash key is difficult or impossible to press comfortably on Nordic
keyboard layouts (and sometimes requires AltGr or produces different
characters). Baseless had a `Ctrl/Cmd + \` alias for cycling the sidebar and
the inline-formatting clear-formatting shortcut also briefly used it. Shortcuts
must work with simple letter keys on Nordic keyboards.

## Decision

- The sidebar toggle shortcut is only `Ctrl/Cmd + Shift + B`;
  `Ctrl/Cmd + \` is removed from `isSidebarToggleShortcut` and its docs/ADRs.
  `Ctrl/Cmd + B` remains bold on selected page text.
- Clear formatting uses `Ctrl/Cmd + Shift + E` (E for erase) in
  `inline-format-shortcuts.js`, the format bar hover title, the keyboard
  shortcut overlay and the guides.
- No new keyboard shortcut may use the backslash key; use ordinary letters or
  digits from the main keyboard instead.
- `test/sidebar-model.test.ts` and `test/inline-format-shortcuts.test.ts` pin
  that backslash is rejected/not advertised.

## Consequences

- Positive: all shortcuts are comfortable on Nordic keyboards; no AltGr or
  special-character requirements; the sidebar and text formatting keep a
  single unambiguous shortcut each.
- Negative / costs: the old `Ctrl/Cmd + \` sidebar alias is gone; users who
  relied on it must use `Ctrl/Cmd + Shift + B`. Historical release notes and
  older ADRs remain as history.
- Invariants: `isSidebarToggleShortcut` accepts only primary+Shift+B; the
  inline shortcut map never returns an action for backslash.

## Alternatives considered

- **Keep the backslash alias for sidebar and only change clear formatting:**
  rejected — the user explicitly asked never to use backslash for keyboard
  shortcuts.
- **Use `Ctrl/Cmd + Shift + 0` or symbols for clear formatting:** rejected —
  shifted digits and symbols vary across Nordic layouts; a letter is safer.
