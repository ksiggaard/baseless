# ADR-0169: Window control styles and left-side placement on the custom top bar

- **Status:** accepted
- **Date:** 2027-01-02
- **Deciders:** Kasper (project owner), implementation agent
- **Relates:** ADR-0041 (custom top bar), ADR-0162 (configurable window controls side)

## Context

ADR-0162 put the minimize/maximize/close buttons on the left or right on
Linux, but the left placement padded the whole bar and the content by 132px
to reserve space for the buttons, pushing the brand, navigation and tabs
misaligned with the sidebar below. Users also wanted the button look to match
their desktop (Windows, GNOME, KDE, macOS) or a neutral Baseless look.

## Decision

- **Left placement layout:** `.custom-topbar-controls.controls-left` is
  ordered first in the bar (no bar padding). A bar-top panel the width of the
  sidebar (`#app.has-custom-topbar.controls-left::before`) sits behind the
  strip so it lines up with the sidebar, and the brand moves to the far right
  (`brand-right`, order 10) so the left strip holds only the buttons.
  GNOME/KDE put close at the outer left edge (`close, max, min`); macOS
  traffic lights are `close, min, max`; Windows/Baseless keep
  `min, max, close`. On the right side all looks are `min, max, close`.
- **Styles** (`window-controls-style: "baseless" | "windows" | "gnome" |
  "kde" | "mac"`, default `baseless`; `electron/renderer/window-controls.js`
  exports `WINDOW_CONTROL_STYLES`, `normalizeWindowControlsStyle`,
  `windowControlsOrder`, `drawsWindowControls`):
  - Baseless: flat square buttons in theme colours; Windows: square caption
    buttons with a red close; GNOME: round 24px dots in a cluster; KDE: round
    buttons with an accent ring on hover; macOS: 12px traffic-light dots with
    the glyph shown inside the dot on hover.
  - On macOS the native traffic lights stay unless a style is chosen;
    `drawsWindowControls("darwin", "baseless")` is false.
- **Settings → Application:** the existing Left/Right select now also has a
  **Window controls look** chooser with five preview cards; both save via
  `setUiPrefs` and apply live (no restart).

## Consequences

- Positive: the bar reads naturally in both sides and all five looks;
  controls never pad or misalign the content; the macOS look hovers cleanly.
- Negative / costs: another UI pref to maintain; the macOS emulation is
  cosmetic only (the window is not a native macOS frame).
- Invariants: pinned in `test/window-controls-side.test.ts` (order per look
  and side, no 132px padding hacks, style CSS and Settings chooser, brand on
  the far right when left).

## Alternatives considered

- **Only remove the brand when left-aligned:** rejected — the brand is a
  workspace anchor; moving it to the far right keeps it while freeing the
  left strip.
- **Per-platform automatic style:** rejected — users asked to choose a look;
  the default stays Baseless.
