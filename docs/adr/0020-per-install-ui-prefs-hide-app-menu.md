# ADR-0020: Per-install UI preferences and hiding the application menu bar

- **Status:** accepted
- **Date:** 2026-12-21
- **Deciders:** owner (product) + implementer

## Context

On Linux tiling desktops (Omarchy/Hyprland) Electron's in-window native
application menu bar looks alien, and the owner wants an option to hide it.
The preference is per installation, not per workspace: it must not live in
`workspace.json` (which is shared with the workspace and synced/read-only
rules) and must apply before the first window is shown and to every window.
Hiding the menu bar must not remove the menu's keyboard accelerators
(Ctrl/Cmd+N, Ctrl/Cmd+P, Ctrl/Cmd+W). On macOS the application menu lives in
the system menu bar and cannot be hidden.

## Decision

- Store install-wide UI preferences in `<userData>/baseless/ui-prefs.json`
  through `electron/ui-prefs.js`: `DEFAULT_UI_PREFS = { hideAppMenu: false }`,
  `normalizeUiPrefs` (strict booleans, unknown fields dropped),
  `readUiPrefs` (missing/corrupt → defaults) and `writeUiPrefs` (merge patch +
  atomic tmp/rename write).
- Main process owns the state (`getUiPrefs`/`uiPrefsInfo`). The menu stays
  installed with `Menu.setApplicationMenu`; `applyMenuBarVisibility(win, prefs)`
  calls `win.setMenuBarVisibility(!hideAppMenu)` on Linux/Windows and is a
  no-op on macOS. `createWindow` applies it immediately, and the
  `ui:set-prefs` IPC handler persists then applies to every open window.
- The View menu has **Toggle application menu bar** with accelerator
  `CmdOrCtrl+Shift+M` on Linux/Windows (omitted on macOS). It toggles the
  persisted `hideAppMenu` preference through `toggleAppMenuPrefs`, applies it
  to all windows, and pushes `ui:prefs-changed` so the Settings checkbox stays
  in sync; the accelerator keeps working while the bar is hidden.
- IPC surface: `ui:prefs` → `{ hideAppMenu, canHideAppMenu }`,
  `ui:set-prefs` → `{ ok, prefs }` or `{ ok: false, error }`, and
  `ui:prefs-changed` push; preload exposes `uiPrefs()` / `setUiPrefs(patch)` /
  `onUiPrefsChanged(cb)`.
- Renderer: Settings gains an **Application** tab with a checkbox
  **Hide the application menu bar** (disabled on macOS with a note). The
  bundled docs workspace shows About and Application only. The setting is per
  install, so it is not stored in the workspace and works in read-only
  workspaces.

## Consequences

- Positive: the menu bar disappears completely (no Alt reveal), yet
  accelerators and in-app commands keep working, and `Ctrl/Cmd+Shift+M`
  toggles the bar from any window; the preference survives restart, applies
  before renderer work and applies to all windows.
- Negative / costs: a per-install preference is not carried between machines
  or workspaces; the menu bar is not revealed by Alt, only by the shortcut or
  the Settings checkbox.
- Invariants: `hideAppMenu` defaults to false; corrupt prefs fall back to
  defaults; macOS never calls `setMenuBarVisibility`; the application menu is
  never removed while hidden.

## Alternatives considered

- **Renderer `localStorage`**: main cannot read it before creating windows
  (menu-bar flash on startup), and it only reaches one window/renderer.
- **`Menu.setApplicationMenu(null)`**: drops menu accelerators, breaking the
  shortcuts for New page / Go to page / Close tab.
- **`autoHideMenuBar: true`**: only auto-hides and still appears on Alt,
  which is not the fully hidden menu the owner asked for.
- **Store in `workspace.json`**: wrong scope — a display preference would
  travel with workspace data and be blocked/unavailable for read-only
  workspaces.
