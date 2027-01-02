# ADR-0162: Configurable window controls side on Linux

- **Status:** accepted (left-side layout and button looks amended by ADR-0169)
- **Date:** 2027-01-01
- **Deciders:** Kasper (project owner)

## Context

Linux distributions disagree on where window title-bar controls belong: most
put minimize/maximize/close on the right, but several (notably GNOME on
Ubuntu and some Omarchy/KDE setups) put them on the left. The optional custom
top bar (ADR-0041) draws its own controls on the right, so users coming from
left-control distributions see the buttons on the "wrong" side. Windows always
uses right-hand controls and macOS keeps native traffic lights, so only Linux
needs a choice.

## Decision

- **Preference:** add `windowControlsSide: "right"` to `DEFAULT_UI_PREFS` /
  `normalizeUiPrefs` (`"left"` or `"right"`, anything else becomes
  `"right"`), stored per installation in `ui-prefs.json`.
- **Pure resolution:** `resolveWindowControlsSide(value, platform)` in
  `electron/renderer/window-controls.js` returns `"left"`/`"right"` on Linux,
  `"right"` on Windows, and `null` on macOS (native traffic lights). The
  renderer derives `state.uiPrefs.windowControlsSide`,
  `controlsSideLeft` and `canChooseWindowControlsSide` from it via
  `adoptUiPrefs`; `main.js` also reports `canChooseWindowControlsSide`
  (`process.platform === "linux"`).
- **Renderer:** `renderCustomTopBar` keeps the button order (minimize,
  maximize, close) and moves the whole `.custom-topbar-controls` group before
  the brand when the side is left (`.controls-left` on the bar and controls),
  adding `.controls-left` to `#app.has-custom-topbar` so the sidebar clears the
  3×44px buttons (`padding-left: 132px`). The change is live — the
  custom bar is already rendered by the renderer, so no restart is needed.
- **Settings:** Settings → Application → **Window top bar** gains a
  **Window controls** select (Left / Right) that saves `windowControlsSide`
  via `setUiPrefs` and re-renders. It is disabled on non-Linux platforms with
  a hint that the choice is Linux-only; Windows stays right and macOS keeps
  native traffic lights.
- **Docs/tests:** update the bundled workspace guide and pin the behaviour in
  `test/window-controls-side.test.ts`.

## Consequences

- Positive: Linux users on either control layout get consistent placement;
  choice is per installation and immediate; button order is unchanged and the
  native title bar (custom top bar off) is untouched.
- Negative / costs: the setting only affects the custom top bar (the OS title
  bar is owned by the desktop environment); Windows/macOS cannot change side
  in-app.
- Invariants/tests: default is `"right"`; non-Linux resolution ignores the
  stored value; left controls precede the brand without reordering buttons;
  CSS reserves space so the controls do not overlap the sidebar.
