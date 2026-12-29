# ADR-0124: Duskberth as a built-in color scheme

- **Status:** accepted
- **Date:** 2026-12-29
- **Deciders:** Kasper (project owner)
- **Extends:** ADR-0023 (themes and fonts), ADR-0052 (Omarchy system theme)

## Context

The active Omarchy desktop theme, **Duskberth** (dark slate canvas, cream ink,
tungsten amber accent and coastal surf blue), was being shown in Baseless only
through **System (Omarchy)**. The user wanted it selectable as its own named
color scheme in the General/Code color scheme lists, independent of whether
Omarchy is installed or which desktop theme is active.

## Decision

- Add **Duskberth** (`id: "duskberth"`, dark) to both `GENERAL_SCHEMES` and
  `CODE_SCHEMES` in `electron/renderer/themes.js`, grouped near the top beside
  the other built-in Omarchy port (Retro 82).
- Its palettes use the exact `omarchyThemeSchemes` mapping of the Duskberth
  `colors.toml` (slate surfaces, `#e0ddd5` text, `#e59557` tungsten accent and
  matching syntax colors such as keyword `#cc799d`, string `#a6b186`, function
  `#6e95d1`). Being a static built-in means it works without Omarchy and is
  available to Settings → Themes, the Super tool theme picker, drawing/graph
  slots, saved presets and slideshow locked themes automatically.
- **Docs/tests:** guide updated; `test/duskberth-theme.test.ts` pins the
  mapped general/code palettes, normalization/CSS variables/slideshow lock,
  picker placement, guide mention and ADR index entry.

## Consequences

- Positive: Duskberth is a first-class selectable theme everywhere and no
  longer depends on the System (Omarchy) option; the System option still
  follows the live desktop theme.
- Negative / costs: one more static theme pair to keep in sync if the original
  Omarchy palette changes.
- Invariants: Baseless remains the default theme and first in both lists;
  `system` continues to resolve dynamically from the live Omarchy palette.

## Alternatives considered

- **Keep relying on System (Omarchy):** rejected — it disappears on machines
  without Omarchy and changes whenever the desktop theme changes.
- **Save it only as a user theme preset:** rejected — presets are local to one
  install and not part of the color scheme selection for everyone.
