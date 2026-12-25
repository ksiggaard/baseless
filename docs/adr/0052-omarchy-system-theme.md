# ADR-0052: Follow the Omarchy system theme when available

- **Status:** accepted
- **Date:** 2026-12-25
- **Deciders:** Kasper (project owner)

## Context

On Omarchy desktops, the active desktop theme palette lives at
`~/.local/state/omarchy/current/theme/colors.toml` and is swapped atomically
when `omarchy theme set` runs. Baseless already drives all colors through CSS
variables from `themes.js`, so it can follow that palette without a CSS rewrite,
but theme controls must not clutter non-Omarchy installs and manual themes must
remain available.

## Decision

- **Detection only in main:** `electron/main.js` reads
  `~/.local/state/omarchy/current/theme/colors.toml` (overridable with
  `BASELESS_OMARCHY_DIR` for testing), parses it via pure
  `electron/omarchy-theme.js` (`parseOmarchyColors`,
  `omarchyThemeSchemes`), and returns `{ available, name, colors, general, code }`
  over IPC `omarchy:theme` (exposed as `preload.cjs` `omarchyTheme()`).
  `startOmarchyThemeWatch()` watches the parent `current/` directory (because
  Omarchy replaces `current/theme` wholesale), debounces changes, and pushes
  `omarchy:theme-changed` to all windows. If the path does not exist, no
  watcher runs and `{ available: false }` is returned.
- **System theme id:** `themes.js` gains `SYSTEM_THEME_ID = "system"` and
  `setSystemThemeSchemes({ general, code })`; `generalScheme("system")` and
  `codeScheme("system")` resolve the registered Omarchy-derived schemes, and
  fall back to Baseless when none is registered. `themeCssVars`, `themeForSlot`,
  Mermaid/drawing slots and theme highlight palettes all work unchanged; the
  highlight palette cache keys by scheme accent/dark and clears on registration.
  `normalizeThemeSettings` accepts `general: "system"`; all other themes remain
  selectable as before (`code`/`drawingTheme`/`graphTheme` "same" follow it).
- **Palette mapping:** `omarchyThemeSchemes` uses the Omarchy background,
  foreground, accent, muted, selection, dark/lighter backgrounds and ANSI
  palette, deriving missing surfaces/tokens with deterministic mixes. The
  resulting general scheme uses `id/name = system / System (Omarchy)` and the
  code scheme maps keyword→magenta, string→green, number→orange, comment→muted,
  func→blue, type→yellow, tag/deletion→red, attr→orange, operator/property→cyan.
- **Renderer gating:** startup loads Omarchy info alongside system fonts before
  the first `applyTheme()`. Settings → Themes adds **System (Omarchy)** to the
  General color scheme select only when `state.omarchy.available` (and the
  Super tool theme picker includes it only then); the hint shows the detected
  theme name. Live `omarchy:theme-changed` updates the CSS variables (and
  re-renders Settings if open). If Omarchy disappears while System is selected,
  Baseless falls back to its default manual theme and persists that fallback;
  saved presets containing `system` also normalize to the fallback when no
  Omarchy palette is available.
- **Docs/tests:** update the bundled guide (06-workspace) and add
  `test/omarchy-system-theme.test.ts` covering parsing, complete palette
  mapping, theme variable resolution/cache refresh/fallback, IPC/watch/preload
  wiring, conditional Settings option, guide and ADR index.

## Consequences

- Positive: Omarchy users get automatic live desktop-matched colors with one
  opt-in choice; non-Omarchy users see no new controls; all built-in themes,
  random themes and saved presets continue to work.
- Negative / costs: mapped colors are derived when Omarchy does not supply
  every Baseless-specific surface; live drawing blocks may not recolor until
  the next page render (CSS variables, code, Mermaid previews and UI update
  immediately); Omarchy font preferences are not synchronised by this ADR.
- Invariants/tests: `test/omarchy-system-theme.test.ts` pins palette parsing,
  complete scheme keys, system fallback, cache refresh, main/preload/renderer
  wiring and availability gating; `test/themes.test.ts` stays unchanged for
  static schemes.

## Alternatives considered

- **Add Omarchy to `GENERAL_SCHEMES` permanently:** rejected; would clutter
  non-Omarchy installs and require synthetic entries in list-based tests.
- **Read `colors.toml` directly in the renderer:** rejected due
  `contextIsolation`/no Node access and because the atomic directory swap is
  easiest to watch in the main process.
- **Install a `theme-set` hook to restart Baseless:** rejected; a lightweight
  directory watcher updates live without restarting or installing hooks.
- **Replace the user's manual theme automatically on first run:** rejected;
  the System option is opt-in, preserving user choice.
