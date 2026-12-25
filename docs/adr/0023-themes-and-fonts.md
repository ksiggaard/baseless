# ADR-0023: Themes and typography settings

- **Status:** accepted (optional Omarchy system theme added by ADR-0052)
- **Date:** 2026-12-21
- **Deciders:** owner (product) + implementer

## Context

The app has a single hard-coded dark palette, hard-coded highlight.js token
colors, hard-coded code fonts and no user control over type. The owner wants a
Themes area with general color scheme, code color scheme, default highlight
color, and font family/size for monospace, serif and sans serif — with the
usual editor color schemes, a return-to-default action and named saved
configurations.

## Decision

- New pure module `electron/renderer/themes.js` (+ `.d.ts`, `test/themes.test.ts`):
  - `GENERAL_SCHEMES` (35 palettes, including Baseless, **Retro 82** (the
    built-in port of the Omarchy `retro-82` navy/amber palette), One Dark,
    Dracula, Nord, Tokyo Night, Catppuccin Mocha/Latte, Gruvbox Dark,
    Solarized Dark/Light, Monokai, GitHub Dark/Light, Rosé Pine, Everforest
    Dark, Ayu Mirage, Night Owl) each
    with `bg/panel/line/text/muted/accent/chip/hover/selected/topbar/panelAlt/
    lineStrong/input/lineSoft/bgDeep` + `dark` flag.
  - `CODE_SCHEMES` (35 matching syntax palettes with `bg/gutter/text/keyword/string/
    number/comment/func/type/tag/attr/params/operator/meta/property/deletion`),
    including a Retro 82 code palette matching the mapped Omarchy scheme.
  - `THEME_HIGHLIGHT_COLORS` (the ten default highlight colors + hex),
    `HIGHLIGHT_PALETTES` (`default` and `colorblind` — same ten ids/names,
    Okabe–Ito/Dark2 inspired hues so existing mark classes keep working),
    `themeHighlightPalette(generalId)` (theme-based palette derived in OKLCH:
    each default hue is pulled slightly toward the theme accent hue, chroma
    adapts to the accent, and lightness is solved to a contrast-safe relative
    luminance) and `FONT_OPTIONS` (`mono`/`serif`/`sans`, 12–14 curated
    fallback stacks).
  - `pickWelcomeThemes(random, schemes)` returns the default Baseless theme
    plus three random others, guaranteeing at least one light theme; the
    welcome page uses it for four clickable preview cards and a **Theme
    settings…** shortcut to Settings → Themes.
  - `normalizeFontOptions` validates dynamic installed-font lists; system font
    ids are `sys-<slug>` and survive normalization when the installed list
    contains them (otherwise fallback to `system`).
- System font enumeration: `electron/system-fonts.js` runs
  `fc-list --format "%{family}\t%{spacing}\n"` on Linux via
  `electron/main.js` IPC `fonts:list` (preload `systemFonts()`), parses/dedupes
  families, filters emoji/symbol/icon fonts, classifies monospace via
  fontconfig spacing ≥ 90 or name keywords and serif vs sans via name
  heuristics, and builds escaped CSS stacks with category fallbacks. The
  renderer loads this once at startup before `applyTheme()`; if unavailable
  (non-Linux or command failure) it falls back to `FONT_OPTIONS`.
  - `DEFAULT_THEME_SETTINGS`, `normalizeThemeSettings` (valid ids, font sizes
    clamped to 8–32 px, `contrast` clamped to 70–140 with default 100,
    `highlightPalette` default|theme|colorblind). Main theme `general` is
    resolved at startup from `generalRandom` (`""`|`all`|`light`|`dark`) via
    `resolveRandomTheme`; `code`, `drawingTheme` and `graphTheme` accept
    `"same"` to follow the main theme (or a concrete scheme), with
    `themeForSlot` resolving the drawing/graph overrides,
    `themeCssVars` (maps everything to CSS custom properties; `contrast`
    blends text/muted/accent/line and syntax tokens toward white/black on
    dark/light themes for >100 and toward the scheme background for <100,
    leaving backgrounds fixed), `generalScheme`/`codeScheme`, `normalizeSavedThemes`,
    `saveThemePreset` (case-insensitive name overwrite, newest first),
    `removeThemePreset`.
- CSS is driven by custom properties: existing surface literals were replaced
  with `--bg/--panel/--line/--text/--muted/--accent/--chip/--hover/--selected/
  --topbar/--panel-alt/--line-strong/--input/--line-soft/--bg-deep`; code
  blocks use `--code-panel/--code-gutter/--code-text/--code-*`; typography uses
  `--font-mono/--font-serif/--font-sans` and `--font-size-mono/serif/sans`.
  `main.main.font-sans/serif/mono` map to those families/sizes; headings scale
  in `em`; code UI uses the mono family/size. `.hljs` rules use the code vars.
- `applyTheme()` writes `themeCssVars(state.theme)` onto `:root` and sets
  `color-scheme`; `updateTheme()` normalizes, persists to
  `localStorage["baseless.theme"]`, and applies immediately. Saved themes live
  in `localStorage["baseless.themePresets"]`. Typography uses the installed
  font list when the IPC returns one (`fontSource`), otherwise curated stacks.
- Settings gains a **Themes** tab (shown in workspaces and bundled docs):
  general + code selects with palette/code preview, a live Contrast range
  slider (70–140%), highlight swatches for the
  default color + highlight palette (Default / Color-blind friendly), three
  font rows (family select + size input + live preview),
  save-current-as-name, saved list with Load/Delete, and **Return to default**.
- Accent-filled controls (primary/save buttons, filter counts, checked
  boxes/checkmarks, active chips) use CSS `color: contrast-color(var(--accent))`
  (with a `#fff` fallback declaration) to pick black or white text for the
  active accent; translucent accent active states use `var(--text)` instead of
  hard-coded white. This relies on Chromium's CSS Color 5 `contrast-color()`
  (verified supported in Electron 45 / Chrome 156).
- The formatting toolbar's 🖍 button applies the theme's default highlight
  color directly; the adjacent ▾ opens the ten-color palette (default gets an
  outline). Markdown/HTML fallbacks for a missing/invalid highlight color use
  `state.theme.highlightColor`; plain `<mark>` uses `--hl-default-bg`.

## Consequences

- Positive: instant live theming across app, code blocks and typography;
  independent general/code schemes; named presets; sensible defaults reset;
  theme state is renderer-only and per-install (not workspace data).
- Negative / costs: stored in renderer localStorage rather than main-process
  `ui-prefs.json`; a brief default palette before JS applies the saved theme;
  system font enumeration currently uses fontconfig on Linux only (macOS /
  Windows keep the curated stacks); serif/sans classification is heuristic,
  so unusual display fonts may land under Sans.
- Invariants: defaults round-trip; unknown ids fall back to defaults; font
  sizes are integers 8–32; contrast is 70–140 default 100; presets are unique
  case-insensitively; every scheme has all palette keys; installed font ids
  resolve only when present in the normalized font options
  (`test/themes.test.ts`, `test/system-fonts.test.ts`).

## Alternatives considered

- **Store themes in `workspace.json`** — rejected: appearance should not travel
  with/be blocked by workspace read-only rules.
- **Load web fonts from the network** — rejected for a local-first offline app;
  offer local font stacks with fallbacks instead.
- **Separate palette for highlight names vs. palette** — kept the existing ten
  named color classes and only made the default color configurable.
