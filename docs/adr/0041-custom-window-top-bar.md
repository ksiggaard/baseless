# ADR-0041: Optional custom window top bar

- **Status:** accepted (window controls side on Linux added by ADR-0162)
- **Date:** 2026-12-23
- **Deciders:** Kasper (project owner)

## Context

Baseless currently uses the OS-native window title bar (plus an optional hidden
application menu bar). Some desktop environments make the native title bar look
out of place with Baseless's themed UI, so users should be able to opt into a
polished custom window top bar instead. The setting must be optional (default
off), install-wide (not stored in workspace data), work on Linux, Windows and
macOS, and must not break window dragging, resizing, maximizing or closing.

Electron cannot change a BrowserWindow's native frame after creation, so the
window frame is chosen when the window is created from the persisted
preference.

## Decision

- **Preference:** add `customTopBar: false` to `DEFAULT_UI_PREFS` /
  `normalizeUiPrefs` in `electron/ui-prefs.js` (per-install, in
  `<userData>/baseless/ui-prefs.json`). `customTopBarWindowOptions(prefs,
  platform)` returns `{}` when off, `{ frame: false }` on Linux/Windows when
  on, and `{ titleBarStyle: "hiddenInset", trafficLightPosition: { x: 14,
  y: 11 } }` on macOS so native traffic lights remain available.
- **Main process:** `createWindow` spreads those options into `BrowserWindow`
  and records `win.__customTopBar`. `uiPrefsInfo(window)` reports
  `customTopBarActive` for that window and
  `customTopBarRestartRequired = pref !== active`; changing the preference
  persists immediately and requires a restart to swap the OS frame.
  Added IPC handlers: `window:minimize`, `window:toggle-maximize`,
  `window:close`, `window:is-maximized`, and `app:relaunch`; maximize state
  changes push `window:maximized`. Preload exposes safe wrappers for these.
- **Renderer:** when `state.uiPrefs.customTopBarActive` is true, `render()`
  adds a fixed 36px `.custom-topbar` spanning the window width with a drag
  region (`-webkit-app-region: drag`), brand mark, and custom
  minimize/maximize/close buttons on Linux/Windows. The custom bar takes over
  the tabs (with drag reordering), sidebar/history navigation, search button,
  workspace reload/refresh button and the AI assistant toggle (when enabled);
  the inline `.topstrip` and the sidebar logo/search row are omitted so those
  controls are not duplicated. On macOS the window controls are omitted and
  left padding leaves room for the native traffic lights.
  `#app.has-custom-topbar` pads the app content below the bar. Interactive
  bar regions are `no-drag`; the maximize/restore glyph follows
  `window:maximized`.
- **Settings:** Settings → Application gains a **Window top bar** card with
  **Use custom top bar**, off by default, explaining that it replaces the OS
  title bar and takes effect after restarting Baseless. When the saved pref
  differs from the live window, the card shows a restart note and a
  **Restart Baseless** button (`app:relaunch`).
- **Docs/tests:** update the bundled workspace guide; add
  `test/custom-top-bar.test.ts` and extend `test/ui-prefs.test.ts`.

## Consequences

- Positive: users can opt into a themed, drag-friendly custom top bar that
  matches Baseless themes; default remains the familiar OS title bar; macOS
  keeps native traffic lights; setting is per installation and works in
  read-only workspaces.
- Negative / costs: toggling requires a restart (Electron frames cannot be
  changed live); custom window controls are platform-specific (Linux/Windows)
  and macOS relies on inset native controls; custom drag regions must exclude
  buttons to keep clicks working.
- Invariants/tests: `customTopBar` defaults false; `customTopBarWindowOptions`
  picks frameless vs hiddenInset; main/preload IPC names and restart state are
  pinned by tests; CSS pins drag/no-drag regions, 36px bar height and content
  padding.
